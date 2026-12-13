import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../../hooks/useAuth";
import {
  buildSavePayload,
  computeTripTotals,
  createEmptyDraft,
  DEFAULT_ATTRIBUTIONS,
  DEFAULT_MAP_STYLE_URL,
  normalizeItemFromPoi,
  reindexItemsByDay,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";

export function useTripPlannerStudio(navigation) {
  const { isAuthenticated } = useAuth();

  const [meta, setMeta] = useState(null);
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [draft, setDraft] = useState(() => createEmptyDraft("lam-dong"));
  const [activeTab, setActiveTab] = useState("timeline"); // timeline | ai | search
  const [selectedDay, setSelectedDay] = useState(0); // 0 = all days, 1..N = specific day
  const [selectedStopKey, setSelectedStopKey] = useState(null);
  const [isDirty, setIsDirty] = useState(false);

  // Map & Custom pin state
  const [mapBounds, setMapBounds] = useState(null);
  const [pinModeActive, setPinModeActive] = useState(false);
  const [pendingPinCoord, setPendingPinCoord] = useState(null);
  const [mapExpanded, setMapExpanded] = useState(false);

  // AI Generate state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiForm, setAiForm] = useState({
    province_slug: "",
    days_count: 3,
    travelers_count: 2,
    budget_vnd: 5000000,
    max_pois_per_day: 4,
    group_type: "friends",
    pace: "moderate",
    vibe_tags: ["food_local", "cafe_chill"],
    avoid_tags: [],
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiLatencyMs, setAiLatencyMs] = useState(null);

  // POI Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("");
  const [searchProvince, setSearchProvince] = useState("lam-dong");
  const [searchUseViewport, setSearchUseViewport] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchingPois, setIsSearchingPois] = useState(false);

  // Modals state
  const [editingStop, setEditingStop] = useState(null);
  const [altTargetStop, setAltTargetStop] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [isLoadingAlts, setIsLoadingAlts] = useState(false);
  const [savedTripsVisible, setSavedTripsVisible] = useState(false);
  const [savedTrips, setSavedTrips] = useState([]);
  const [isLoadingSavedTrips, setIsLoadingSavedTrips] = useState(false);
  const [shareModalVisible, setShareModalVisible] = useState(false);

  // Action states & feedback
  const [isSaving, setIsSaving] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [toast, setToast] = useState(null);

  const routeTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = "info") => {
    setToast({ message, type, id: Date.now() });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3600);
  }, []);

  // 1. Load metadata (34 provinces, categories, vibes, map config & attributions)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await tripPlannerApi.getMeta();
        if (mounted && res?.data) {
          setMeta(res.data);
        }
      } catch {
        // Fallback default constants
      } finally {
        if (mounted) setIsLoadingMeta(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Recalculate polyline & km/minutes for a specific day via HybridRoutingService
  const recalculateDayPolyline = useCallback(async (itemsList, targetDay) => {
    const dayStops = itemsList
      .filter((it) => Number(it.day_number) === Number(targetDay))
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order));

    if (dayStops.length < 2) {
      return itemsList.map((it) =>
        Number(it.day_number) === Number(targetDay)
          ? {
              ...it,
              distance_from_prev_km: 0,
              travel_minutes_from_prev: 0,
              route_geometry: null,
              route_source: "none",
            }
          : it,
      );
    }

    setIsRouting(true);
    try {
      const res = await tripPlannerApi.routeMetrics(
        dayStops.map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) })),
      );
      const legs = res?.data?.legs || [];
      const keyToLeg = new Map();
      dayStops.forEach((st, idx) => {
        if (idx === 0) {
          keyToLeg.set(st._localKey, { km: 0, min: 0, geo: null, src: "none" });
        } else {
          const lg = legs[idx - 1];
          keyToLeg.set(st._localKey, {
            km: lg ? Number(lg.distance_km || 0) : 0,
            min: lg ? Number(lg.travel_minutes || 0) : 0,
            geo: lg ? lg.geometry : null,
            src: lg ? lg.source : "haversine_fallback",
          });
        }
      });

      return itemsList.map((it) => {
        const mapped = keyToLeg.get(it._localKey);
        if (!mapped) return it;
        return {
          ...it,
          distance_from_prev_km: mapped.km,
          travel_minutes_from_prev: mapped.min,
          route_geometry: mapped.geo,
          route_source: mapped.src,
        };
      });
    } catch {
      return itemsList;
    } finally {
      setIsRouting(false);
    }
  }, []);

  const scheduleRouteRecalc = useCallback(
    (nextItems, targetDay) => {
      if (routeTimerRef.current) clearTimeout(routeTimerRef.current);
      routeTimerRef.current = setTimeout(async () => {
        const updated = await recalculateDayPolyline(nextItems, targetDay);
        setDraft((prev) => ({ ...prev, items: updated }));
      }, 250);
    },
    [recalculateDayPolyline],
  );

  // 3. Search POIs across Vietnam
  const runPoiSearch = useCallback(
    async (overrides = {}) => {
      setIsSearchingPois(true);
      try {
        const qVal = overrides.q !== undefined ? overrides.q : searchQuery;
        const catVal =
          overrides.poi_category !== undefined ? overrides.poi_category : searchCategory;
        const provVal =
          overrides.province_slug !== undefined ? overrides.province_slug : searchProvince;
        const useBbox =
          overrides.useViewport !== undefined ? overrides.useViewport : searchUseViewport;

        const params = {
          q: qVal,
          poi_category: catVal,
          province_slug: useBbox ? "" : provVal,
          per_page: 25,
        };
        if (useBbox && mapBounds) {
          params.bbox = `${mapBounds.minLat.toFixed(5)},${mapBounds.minLng.toFixed(5)},${mapBounds.maxLat.toFixed(5)},${mapBounds.maxLng.toFixed(5)}`;
        }
        const res = await tripPlannerApi.searchPois(params);
        setSearchResults(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        showToast(err?.message || "Không thể tìm kiếm địa điểm.", "error");
      } finally {
        setIsSearchingPois(false);
      }
    },
    [mapBounds, searchCategory, searchProvince, searchQuery, searchUseViewport, showToast],
  );

  useEffect(() => {
    if (activeTab === "search") {
      const t = setTimeout(() => {
        runPoiSearch();
      }, 280);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [activeTab, searchQuery, searchCategory, searchProvince, searchUseViewport, runPoiSearch]);

  // 4. Generate itinerary using self-trained AI #1 + #2 + #3
  const handleAiGenerate = useCallback(async () => {
    if (!isAuthenticated) {
      showToast("Vui lòng đăng nhập để dùng AI lập lịch trình tự động.", "warning");
      navigation.navigate("Auth");
      return;
    }
    const cleanPrompt = aiPrompt.trim();
    if (!cleanPrompt && !aiForm.province_slug) {
      showToast("Hãy nhập mô tả chuyến đi hoặc chọn tỉnh/thành phố.", "warning");
      return;
    }

    setIsGenerating(true);
    try {
      const payload = { save: true };
      if (cleanPrompt) {
        payload.prompt = cleanPrompt;
      } else {
        Object.assign(payload, aiForm);
      }
      if (cleanPrompt && aiForm.province_slug) {
        payload.province_slug = aiForm.province_slug;
      }

      const res = await tripPlannerApi.aiGenerate(payload);
      const data = res?.data;
      if (data?.itinerary) {
        const itemsWithKeys = reindexItemsByDay(data.itinerary.items || []);
        setDraft({ ...data.itinerary, items: itemsWithKeys });
        setSearchProvince(data.itinerary.province_slug || "lam-dong");
        setSelectedDay(1);
        setActiveTab("timeline");
        setIsDirty(false);
        setAiLatencyMs(data.latency_breakdown_ms?.total_e2e_ms ?? null);
        showToast("AI đã dựng xong lịch trình tối ưu trên bản đồ!", "success");
      }
    } catch (err) {
      showToast(err?.message || "Không thể sinh lịch trình lúc này.", "error");
    } finally {
      setIsGenerating(false);
    }
  }, [aiForm, aiPrompt, isAuthenticated, navigation, showToast]);

  // 5. Add POI or Custom Pin to selected day
  const targetDayForAdd = selectedDay > 0 ? selectedDay : 1;

  const handleAddPoiToTrip = useCallback(
    (poi) => {
      const dayNum = targetDayForAdd;
      const existingInDay = (draft.items || []).filter((it) => Number(it.day_number) === dayNum);
      const defaultSlot =
        poi.poi_category === "food"
          ? existingInDay.some((x) => x.time_slot === "lunch")
            ? "dinner"
            : "lunch"
          : poi.poi_category === "stay"
            ? "stay"
            : existingInDay.length === 0
              ? "morning"
              : "afternoon";

      const newItem = normalizeItemFromPoi(poi, dayNum, existingInDay.length + 1, defaultSlot);
      const nextItems = reindexItemsByDay([...(draft.items || []), newItem]);
      setDraft((prev) => ({
        ...prev,
        province_slug: prev.items?.length
          ? prev.province_slug
          : poi.province_slug || prev.province_slug,
        province_name: prev.items?.length
          ? prev.province_name
          : poi.province_name || prev.province_name,
        items: nextItems,
      }));
      setSelectedDay(dayNum);
      setSelectedStopKey(newItem._localKey);
      setIsDirty(true);
      scheduleRouteRecalc(nextItems, dayNum);
      showToast(`Đã thêm "${newItem.custom_name}" vào Ngày ${dayNum}`, "success");
    },
    [draft.items, scheduleRouteRecalc, showToast, targetDayForAdd],
  );

  const handleConfirmCustomPin = useCallback(
    ({ name, poi_category, estimated_cost_vnd, notes }) => {
      if (!pendingPinCoord) return;
      const dayNum = targetDayForAdd;
      const existingInDay = (draft.items || []).filter((it) => Number(it.day_number) === dayNum);
      const newItem = normalizeItemFromPoi(
        {
          name,
          poi_category,
          estimated_cost_vnd,
          price_source: "user_custom",
          lat: pendingPinCoord.lat,
          lng: pendingPinCoord.lng,
          notes,
          ai_reason: "Ghim tùy chỉnh trên bản đồ",
        },
        dayNum,
        existingInDay.length + 1,
        poi_category === "food" ? "lunch" : "afternoon",
      );
      const nextItems = reindexItemsByDay([...(draft.items || []), newItem]);
      setDraft((prev) => ({ ...prev, items: nextItems }));
      setPendingPinCoord(null);
      setPinModeActive(false);
      setSelectedDay(dayNum);
      setSelectedStopKey(newItem._localKey);
      setActiveTab("timeline");
      setIsDirty(true);
      scheduleRouteRecalc(nextItems, dayNum);
      showToast(`Đã ghim "${name}" vào Ngày ${dayNum}`, "success");
    },
    [draft.items, pendingPinCoord, scheduleRouteRecalc, showToast, targetDayForAdd],
  );

  // 6. Edit / Move / Remove Stop
  const handleRemoveStop = useCallback(
    (stop) => {
      const nextItems = reindexItemsByDay(
        (draft.items || []).filter((it) => it._localKey !== stop._localKey),
      );
      setDraft((prev) => ({ ...prev, items: nextItems }));
      setIsDirty(true);
      scheduleRouteRecalc(nextItems, stop.day_number);
      showToast(`Đã xóa "${stop.custom_name}"`, "info");
    },
    [draft.items, scheduleRouteRecalc, showToast],
  );

  const handleMoveStop = useCallback(
    (stop, direction) => {
      const dayNum = Number(stop.day_number);
      const dayStops = (draft.items || []).filter((it) => Number(it.day_number) === dayNum);
      const otherStops = (draft.items || []).filter((it) => Number(it.day_number) !== dayNum);
      const idx = dayStops.findIndex((it) => it._localKey === stop._localKey);
      const swapIdx = direction === "up" ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= dayStops.length) return;

      const reordered = [...dayStops];
      [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
      const nextItems = reindexItemsByDay([...otherStops, ...reordered]);
      setDraft((prev) => ({ ...prev, items: nextItems }));
      setIsDirty(true);
      scheduleRouteRecalc(nextItems, dayNum);
    },
    [draft.items, scheduleRouteRecalc],
  );

  const handleSaveStopEdit = useCallback(
    (updates) => {
      if (!editingStop) return;
      const oldDay = Number(editingStop.day_number);
      const newDay = Number(updates.day_number || oldDay);
      const nextItems = reindexItemsByDay(
        (draft.items || []).map((it) =>
          it._localKey === editingStop._localKey
            ? {
                ...it,
                custom_name: updates.custom_name,
                day_number: newDay,
                time_slot: updates.time_slot,
                start_time: updates.start_time,
                duration_min: Number(updates.duration_min || 60),
                estimated_cost_vnd: Math.max(0, Number(updates.estimated_cost_vnd || 0)),
                price_source:
                  Number(updates.estimated_cost_vnd) !== Number(it.estimated_cost_vnd)
                    ? "user_custom"
                    : it.price_source,
                notes: updates.notes,
              }
            : it,
        ),
      );
      setDraft((prev) => ({
        ...prev,
        days_count: Math.max(Number(prev.days_count || 1), newDay),
        items: nextItems,
      }));
      setEditingStop(null);
      setIsDirty(true);
      if (newDay !== oldDay) {
        scheduleRouteRecalc(nextItems, newDay);
      }
      showToast("Đã cập nhật thông tin điểm dừng", "success");
    },
    [draft.items, editingStop, scheduleRouteRecalc, showToast],
  );

  // 7. Suggest & Swap Nearby Alternatives
  const handleOpenAlternatives = useCallback(
    async (stop) => {
      if (!isAuthenticated) {
        showToast("Vui lòng đăng nhập để gợi ý điểm thay thế bằng AI.", "warning");
        navigation.navigate("Auth");
        return;
      }
      setAltTargetStop(stop);
      setAlternatives([]);
      setIsLoadingAlts(true);
      try {
        const dayStops = (draft.items || []).filter(
          (it) => Number(it.day_number) === Number(stop.day_number),
        );
        const idx = dayStops.findIndex((it) => it._localKey === stop._localKey);
        const prevSt = idx > 0 ? dayStops[idx - 1] : null;
        const nextSt = idx >= 0 && idx < dayStops.length - 1 ? dayStops[idx + 1] : null;

        const res = await tripPlannerApi.suggestAlternatives({
          province_slug: draft.province_slug || "lam-dong",
          hub_slug: draft.hub_slug || null,
          poi_category: stop.poi_category || "attraction",
          time_slot: stop.time_slot || "morning",
          current_lat: Number(stop.lat),
          current_lng: Number(stop.lng),
          prev_lat: prevSt ? Number(prevSt.lat) : null,
          prev_lng: prevSt ? Number(prevSt.lng) : null,
          next_lat: nextSt ? Number(nextSt.lat) : null,
          next_lng: nextSt ? Number(nextSt.lng) : null,
          current_cost_vnd: Number(stop.estimated_cost_vnd || 0),
          exclude_external_ids: (draft.items || []).map((x) => x.external_id).filter(Boolean),
          exclude_names: (draft.items || []).map((x) => x.custom_name).filter(Boolean),
          vibe_tags: draft.preferences?.vibe_tags || [],
          avoid_tags: draft.preferences?.avoid_tags || [],
          group_type: draft.group_type || "friends",
          limit: 5,
        });
        setAlternatives(res?.data?.alternatives || []);
      } catch (err) {
        showToast(err?.message || "Không thể tải gợi ý thay thế.", "error");
      } finally {
        setIsLoadingAlts(false);
      }
    },
    [draft, isAuthenticated, navigation, showToast],
  );

  const handleApplyAlternative = useCallback(
    (alt) => {
      if (!altTargetStop) return;
      const nextItems = reindexItemsByDay(
        (draft.items || []).map((it) =>
          it._localKey === altTargetStop._localKey
            ? {
                ...it,
                poi_id: alt.poi_id || null,
                service_id: alt.service_id || null,
                external_id: alt.external_id || null,
                custom_name: alt.name,
                address: alt.address || null,
                lat: Number(alt.lat),
                lng: Number(alt.lng),
                poi_category: alt.poi_category || it.poi_category,
                price_source: alt.price_source || "ai_estimated",
                estimated_cost_vnd: Number(alt.estimated_cost_vnd || 0),
                estimated_cost_low_vnd: alt.estimated_cost_low_vnd ?? null,
                estimated_cost_high_vnd: alt.estimated_cost_high_vnd ?? null,
                duration_min: Number(alt.duration_min || it.duration_min || 60),
                image_url: alt.image_url || null,
                ai_reason: alt.ai_reason || `Đã thay thế (lệch tuyến ~${alt.detour_km} km)`,
                is_bookable_stb: Boolean(alt.service_id),
              }
            : it,
        ),
      );
      setDraft((prev) => ({ ...prev, items: nextItems }));
      setAltTargetStop(null);
      setIsDirty(true);
      scheduleRouteRecalc(nextItems, altTargetStop.day_number);
      showToast(`Đã đổi sang "${alt.name}"`, "success");
    },
    [altTargetStop, draft.items, scheduleRouteRecalc, showToast],
  );

  // 8. Save / Load / Delete / Share itineraries
  const handleSaveItinerary = useCallback(async () => {
    if (!isAuthenticated) {
      showToast("Vui lòng đăng nhập để lưu lịch trình.", "warning");
      navigation.navigate("Auth");
      return null;
    }
    setIsSaving(true);
    try {
      const payload = buildSavePayload(draft);
      const res = draft.id
        ? await tripPlannerApi.updateItinerary(draft.id, payload)
        : await tripPlannerApi.createItinerary(payload);
      const saved = res?.data;
      if (saved) {
        setDraft({ ...saved, items: reindexItemsByDay(saved.items || []) });
        setIsDirty(false);
        showToast("Đã lưu lịch trình & đồng bộ tuyến đường OSRM!", "success");
        return saved;
      }
      return null;
    } catch (err) {
      showToast(err?.message || "Lưu lịch trình thất bại.", "error");
      return null;
    } finally {
      setIsSaving(false);
    }
  }, [draft, isAuthenticated, navigation, showToast]);

  const handleOpenSavedTrips = useCallback(async () => {
    if (!isAuthenticated) {
      showToast("Vui lòng đăng nhập để xem lịch trình đã lưu.", "warning");
      navigation.navigate("Auth");
      return;
    }
    setSavedTripsVisible(true);
    setIsLoadingSavedTrips(true);
    try {
      const res = await tripPlannerApi.listItineraries();
      setSavedTrips(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setSavedTrips([]);
    } finally {
      setIsLoadingSavedTrips(false);
    }
  }, [isAuthenticated, navigation, showToast]);

  const handleSelectSavedTrip = useCallback(
    async (tripId) => {
      setSavedTripsVisible(false);
      try {
        const res = await tripPlannerApi.getItinerary(tripId);
        if (res?.data) {
          setDraft({ ...res.data, items: reindexItemsByDay(res.data.items || []) });
          setSearchProvince(res.data.province_slug || "lam-dong");
          setSelectedDay(0);
          setActiveTab("timeline");
          setIsDirty(false);
        }
      } catch (err) {
        showToast(err?.message || "Không thể tải lịch trình.", "error");
      }
    },
    [showToast],
  );

  const handleDeleteSavedTrip = useCallback(
    async (tripId) => {
      try {
        await tripPlannerApi.deleteItinerary(tripId);
        setSavedTrips((prev) => prev.filter((x) => x.id !== tripId));
        if (draft.id === tripId) {
          setDraft(createEmptyDraft("lam-dong"));
          setIsDirty(false);
        }
        showToast("Đã xóa lịch trình", "info");
      } catch (err) {
        showToast(err?.message || "Xóa lịch trình thất bại.", "error");
      }
    },
    [draft.id, showToast],
  );

  const handleCreateNewBlankTrip = useCallback(() => {
    setDraft(createEmptyDraft(searchProvince || "lam-dong"));
    setSelectedDay(1);
    setActiveTab("search");
    setIsDirty(false);
    setSavedTripsVisible(false);
  }, [searchProvince]);

  const handleShareToSocial = useCallback(
    async (caption) => {
      if (!isAuthenticated) {
        showToast("Vui lòng đăng nhập để chia sẻ lên MXH.", "warning");
        navigation.navigate("Auth");
        return;
      }
      setIsSharing(true);
      try {
        let targetId = draft.id;
        if (!targetId || isDirty) {
          const saved = await handleSaveItinerary();
          targetId = saved?.id;
        }
        if (!targetId) return;

        const res = await tripPlannerApi.shareItinerary(targetId, {
          caption,
          visibility: "public",
        });
        if (res?.data?.itinerary) {
          setDraft({
            ...res.data.itinerary,
            items: reindexItemsByDay(res.data.itinerary.items || []),
          });
        }
        setShareModalVisible(false);
        showToast("Đã chia sẻ lịch trình lên Mạng xã hội!", "success");
      } catch (err) {
        showToast(err?.message || "Không thể chia sẻ lịch trình.", "error");
      } finally {
        setIsSharing(false);
      }
    },
    [draft.id, handleSaveItinerary, isAuthenticated, isDirty, navigation, showToast],
  );

  const totals = useMemo(
    () => computeTripTotals(draft.items || [], draft.travelers_count || 2),
    [draft.items, draft.travelers_count],
  );

  const visibleItems = useMemo(() => {
    const all = draft.items || [];
    if (selectedDay === 0) return all;
    return all.filter((it) => Number(it.day_number) === Number(selectedDay));
  }, [draft.items, selectedDay]);

  const mapStyleUrl = meta?.map_config?.style_url || DEFAULT_MAP_STYLE_URL;
  const attributions = meta?.map_config?.attributions || DEFAULT_ATTRIBUTIONS;

  return {
    meta,
    isLoadingMeta,
    draft,
    setDraft,
    totals,
    visibleItems,
    activeTab,
    setActiveTab,
    selectedDay,
    setSelectedDay,
    selectedStopKey,
    setSelectedStopKey,
    isDirty,
    setIsDirty,
    mapStyleUrl,
    attributions,
    mapBounds,
    setMapBounds,
    pinModeActive,
    setPinModeActive,
    pendingPinCoord,
    setPendingPinCoord,
    mapExpanded,
    setMapExpanded,
    aiPrompt,
    setAiPrompt,
    aiForm,
    setAiForm,
    isGenerating,
    aiLatencyMs,
    searchQuery,
    setSearchQuery,
    searchCategory,
    setSearchCategory,
    searchProvince,
    setSearchProvince,
    searchUseViewport,
    setSearchUseViewport,
    searchResults,
    isSearchingPois,
    editingStop,
    setEditingStop,
    altTargetStop,
    setAltTargetStop,
    alternatives,
    isLoadingAlts,
    savedTripsVisible,
    setSavedTripsVisible,
    savedTrips,
    isLoadingSavedTrips,
    shareModalVisible,
    setShareModalVisible,
    isSaving,
    isRouting,
    isSharing,
    toast,
    setToast,
    handleAiGenerate,
    handleAddPoiToTrip,
    handleConfirmCustomPin,
    handleRemoveStop,
    handleMoveStop,
    handleSaveStopEdit,
    handleOpenAlternatives,
    handleApplyAlternative,
    handleSaveItinerary,
    handleOpenSavedTrips,
    handleSelectSavedTrip,
    handleDeleteSavedTrip,
    handleCreateNewBlankTrip,
    handleShareToSocial,
    runPoiSearch,
  };
}
