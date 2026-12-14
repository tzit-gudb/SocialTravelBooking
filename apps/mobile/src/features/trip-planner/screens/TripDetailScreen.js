import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertTriangle, ArrowLeft, Pencil, Save, Share2 } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  buildSavePayload,
  computeTripTotals,
  DEFAULT_MAP_STYLE_URL,
  FALLBACK_DESTINATIONS,
  formatDateRangeVi,
  formatVndAlways,
  normalizeItemFromPoi,
  recalculateDaySchedule,
  reindexItemsByDay,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";
import AddPlacePickerModal from "../components/AddPlacePickerModal";
import EditTripMetaModal from "../components/EditTripMetaModal";
import TripCalendarPickerModal from "../components/TripCalendarPickerModal";
import TripDiscoverTab from "../components/TripDiscoverTab";
import TripExpenseTab from "../components/TripExpenseTab";
import TripItineraryTab from "../components/TripItineraryTab";
import {
  AlternativesModal,
  CustomPinModal,
  EditStopModal,
  ShareTripModal,
} from "../components/TripPlannerModals";
import TripRouteMapTab from "../components/TripRouteMapTab";

const TABS = [
  { key: "itinerary", label: "Lịch trình" },
  { key: "expenses", label: "Chi tiêu" },
  { key: "route", label: "Lộ trình" },
  { key: "discover", label: "Khám phá" },
];

function quickHaversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function hydrateItinerary(raw) {
  if (!raw) return null;
  const flatItems = [];
  if (Array.isArray(raw.days) && raw.days.length > 0) {
    raw.days.forEach((d) => {
      (d.items || []).forEach((it, idx) => {
        flatItems.push({
          ...it,
          _localKey:
            it._localKey ||
            `it-${it.id || d.day_number}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          day_number: Number(it.day_number || d.day_number || 1),
          sort_order: Number(it.sort_order || idx + 1),
        });
      });
    });
  } else if (Array.isArray(raw.items)) {
    raw.items.forEach((it, idx) => {
      flatItems.push({
        ...it,
        _localKey: it._localKey || `it-${it.id || idx}-${Math.random().toString(36).slice(2, 6)}`,
      });
    });
  }

  return {
    ...raw,
    days_count: Math.max(1, Number(raw.days_count || 1)),
    travelers_count: Math.max(1, Number(raw.travelers_count || 2)),
    preferences: raw.preferences && typeof raw.preferences === "object" ? raw.preferences : {},
    items: reindexItemsByDay(flatItems),
  };
}

function estimateLocalLegs(items = []) {
  const indexed = reindexItemsByDay(items);
  const out = [];
  const prevByDay = {};
  for (const it of indexed) {
    const prev = prevByDay[it.day_number];
    if (!prev) {
      out.push({ ...it, distance_from_prev_km: 0, travel_minutes_from_prev: 0 });
    } else {
      const roadKm =
        Math.round(
          quickHaversineKm(Number(prev.lat), Number(prev.lng), Number(it.lat), Number(it.lng)) *
            1.32 *
            100,
        ) / 100;
      const mins = roadKm > 0 ? Math.max(3, Math.round((roadKm / 28) * 60)) : 0;
      out.push({
        ...it,
        distance_from_prev_km: it.route_source === "osrm" ? it.distance_from_prev_km : roadKm,
        travel_minutes_from_prev: it.route_source === "osrm" ? it.travel_minutes_from_prev : mins,
      });
    }
    prevByDay[it.day_number] = it;
  }
  return out;
}

/**
 * Màn hình 3: Chi tiết lịch trình (4 Tab full-height: Lịch trình · Chi tiêu · Lộ trình · Khám phá)
 */
export default function TripDetailScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const initialId = route?.params?.itineraryId || route?.params?.initialItinerary?.id || null;

  const [draft, setDraft] = useState(() => hydrateItinerary(route?.params?.initialItinerary));
  const [isLoading, setIsLoading] = useState(!route?.params?.initialItinerary);
  const [mapStyleUrl, setMapStyleUrl] = useState(DEFAULT_MAP_STYLE_URL);
  const [destinations, setDestinations] = useState(FALLBACK_DESTINATIONS);
  const [activeTab, setActiveTab] = useState("itinerary");
  const [selectedDay, setSelectedDay] = useState(1);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Tab Chi tiêu state
  const [expenseSummary, setExpenseSummary] = useState(null);
  const [isLoadingExpenses, setIsLoadingExpenses] = useState(false);

  // Modals state
  const [addPlaceOpen, setAddPlaceOpen] = useState(false);
  const [addPlaceInitialGroup, setAddPlaceInitialGroup] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [editMetaOpen, setEditMetaOpen] = useState(false);
  const [editingStop, setEditingStop] = useState(null);
  const [customPinTarget, setCustomPinTarget] = useState(null);
  const [altTargetStop, setAltTargetStop] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [isLoadingAlts, setIsLoadingAlts] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [toast, setToast] = useState(null);

  const saveTimerRef = useRef(null);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Tải metadata bản đồ & danh mục 63 địa điểm du lịch
  useEffect(() => {
    tripPlannerApi
      .getMeta()
      .then((res) => {
        if (res?.data?.map_config?.style_url) setMapStyleUrl(res.data.map_config.style_url);
        if (Array.isArray(res?.data?.destinations) && res.data.destinations.length > 0) {
          setDestinations(res.data.destinations);
        }
      })
      .catch(() => {});
  }, []);

  // Tải chi tiết lịch trình nếu chỉ có ID
  useEffect(() => {
    if (!initialId) return;
    if (draft?.id === initialId && Array.isArray(draft.items)) return;
    let mounted = true;
    setIsLoading(true);
    tripPlannerApi
      .getItinerary(initialId)
      .then((res) => {
        if (mounted && res?.data) {
          setDraft(hydrateItinerary(res.data));
        }
      })
      .catch((err) => {
        if (mounted)
          setToast({ type: "error", message: err?.message || "Không tải được lịch trình." });
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [initialId]);

  const loadExpenses = useCallback(async (itineraryId) => {
    if (!itineraryId) return;
    setIsLoadingExpenses(true);
    try {
      const res = await tripPlannerApi.listExpenses(itineraryId);
      if (res?.data) setExpenseSummary(res.data);
    } catch {
      // Giữ trạng thái hiện tại
    } finally {
      setIsLoadingExpenses(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "expenses" && draft?.id) {
      loadExpenses(draft.id);
    }
  }, [activeTab, draft?.id, loadExpenses]);

  const totals = useMemo(
    () => computeTripTotals(draft?.items || [], draft?.travelers_count || 2),
    [draft?.items, draft?.travelers_count],
  );

  const budgetVnd = Number(draft?.budget_vnd || 0);
  const overBudgetDelta = budgetVnd > 0 ? totals.totalEstimatedCostVnd - budgetVnd : 0;
  const isOverBudget = overBudgetDelta > 0;
  const budgetPct =
    budgetVnd > 0 ? Math.min(100, Math.round((totals.totalEstimatedCostVnd / budgetVnd) * 100)) : 0;

  const persistDraft = useCallback(async (targetDraft, { silent = false } = {}) => {
    if (!targetDraft) return null;
    setIsSaving(true);
    try {
      const payload = buildSavePayload(targetDraft);
      const res = targetDraft.id
        ? await tripPlannerApi.updateItinerary(targetDraft.id, payload)
        : await tripPlannerApi.createItinerary(payload);
      if (res?.data) {
        const synced = hydrateItinerary(res.data);
        setDraft(synced);
        setIsDirty(false);
        if (!silent) {
          setToast({
            type: "success",
            message: "Đã lưu lịch trình & cập nhật khoảng cách thực tế.",
          });
        }
        return synced;
      }
    } catch (err) {
      if (!silent) {
        setToast({ type: "error", message: err?.message || "Chưa thể lưu lịch trình." });
      }
    } finally {
      setIsSaving(false);
    }
    return null;
  }, []);

  const scheduleAutoSync = useCallback(
    (nextDraft) => {
      setIsDirty(true);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (!nextDraft?.id) return;
      saveTimerRef.current = setTimeout(() => {
        persistDraft(nextDraft, { silent: true });
      }, 900);
    },
    [persistDraft],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const mutateItems = useCallback(
    (updaterFn, toastMsg, nextDayStartTimes = null) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const startTimes = nextDayStartTimes || prev.preferences?.day_start_times || {};
        const rawNext = updaterFn(prev.items || []);
        const withLegs = estimateLocalLegs(rawNext);
        const withSchedule = recalculateDaySchedule(withLegs, startTimes);
        const nextDraft = {
          ...prev,
          preferences: nextDayStartTimes
            ? { ...(prev.preferences || {}), day_start_times: nextDayStartTimes }
            : prev.preferences || {},
          items: withSchedule,
        };
        scheduleAutoSync(nextDraft);
        return nextDraft;
      });
      if (toastMsg) setToast({ type: "success", message: toastMsg });
    },
    [scheduleAutoSync],
  );

  const handleChangeDayStartTime = useCallback(
    (dayNum, hhmm) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const nextStartTimes = {
          ...(prev.preferences?.day_start_times || {}),
          [String(dayNum)]: hhmm,
        };
        const withSchedule = recalculateDaySchedule(prev.items || [], nextStartTimes);
        const nextDraft = {
          ...prev,
          preferences: { ...(prev.preferences || {}), day_start_times: nextStartTimes },
          items: withSchedule,
        };
        scheduleAutoSync(nextDraft);
        return nextDraft;
      });
      setToast({
        type: "info",
        message: `Đã cập nhật giờ xuất phát Ngày ${dayNum} thành ${hhmm} và tự động trượt lịch.`,
      });
    },
    [scheduleAutoSync],
  );

  const handleAddPlace = useCallback(
    (poi, dayNum) => {
      const targetDay = Math.max(1, Number(dayNum || selectedDay || 1));
      mutateItems((items) => {
        const dayItems = items.filter((x) => Number(x.day_number) === targetDay);
        const slot =
          poi.poi_category === "stay"
            ? "stay"
            : dayItems.length === 0
              ? "morning"
              : dayItems.length === 1
                ? "lunch"
                : dayItems.length === 2
                  ? "afternoon"
                  : "dinner";
        const normalized = normalizeItemFromPoi(poi, targetDay, dayItems.length + 1, slot);
        return [...items, normalized];
      }, `Đã thêm "${poi.name}" vào Ngày ${targetDay}.`);
    },
    [mutateItems, selectedDay],
  );

  const handleMoveStop = useCallback(
    (stop, direction) => {
      mutateItems((items) => {
        const day = Number(stop.day_number);
        const dayArr = items.filter((x) => Number(x.day_number) === day);
        const others = items.filter((x) => Number(x.day_number) !== day);
        const idx = dayArr.findIndex((x) => x._localKey === stop._localKey);
        if (idx < 0) return items;
        const swapIdx = direction === "up" ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= dayArr.length) return items;
        const copy = [...dayArr];
        [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
        // Khi đổi thứ tự, bỏ ghim giờ cũ để trượt lại giờ mượt mà
        const cleared = copy.map((it) => ({ ...it, _pinnedStartTime: false }));
        return [...others, ...cleared];
      });
    },
    [mutateItems],
  );

  const handleSaveEditStop = useCallback(
    (updates) => {
      if (!editingStop) return;
      const isFirstInDay = Number(editingStop.sort_order) === 1;
      const editedTimeChanged = updates.start_time && updates.start_time !== editingStop.start_time;

      const nextStartTimes =
        isFirstInDay && editedTimeChanged
          ? {
              ...(draft?.preferences?.day_start_times || {}),
              [String(updates.day_number || editingStop.day_number)]: updates.start_time,
            }
          : null;

      mutateItems(
        (items) =>
          items.map((x) =>
            x._localKey === editingStop._localKey
              ? {
                  ...x,
                  ...updates,
                  price_source: "user_custom",
                  _pinnedStartTime: !isFirstInDay && editedTimeChanged ? true : x._pinnedStartTime,
                }
              : x,
          ),
        "Đã cập nhật điểm dừng & tự điều chỉnh lại thời gian.",
        nextStartTimes,
      );
      setEditingStop(null);
    },
    [editingStop, draft?.preferences?.day_start_times, mutateItems],
  );

  const handleRemoveStop = useCallback(
    (stop) => {
      mutateItems(
        (items) =>
          items
            .filter((x) => x._localKey !== stop._localKey)
            .map((x) =>
              Number(x.day_number) === Number(stop.day_number)
                ? { ...x, _pinnedStartTime: false }
                : x,
            ),
        `Đã xóa "${stop.custom_name}" và cập nhật lại lịch giờ.`,
      );
    },
    [mutateItems],
  );

  const handleOpenAlternatives = useCallback(
    async (stop) => {
      if (!draft || !stop) return;
      setAltTargetStop(stop);
      setAlternatives([]);
      setIsLoadingAlts(true);
      try {
        const res = await tripPlannerApi.suggestAlternatives({
          province_slug: draft.province_slug,
          current_poi_id: stop.external_id || undefined,
          lat: Number(stop.lat),
          lng: Number(stop.lng),
          poi_category: stop.poi_category || "attraction",
          exclude_ids: (draft.items || []).map((x) => x.external_id).filter(Boolean),
          top_k: 5,
        });
        setAlternatives(Array.isArray(res?.data?.alternatives) ? res.data.alternatives : []);
      } catch {
        setAlternatives([]);
      } finally {
        setIsLoadingAlts(false);
      }
    },
    [draft],
  );

  const handleSelectAlternative = useCallback(
    (alt) => {
      if (!altTargetStop) return;
      mutateItems(
        (items) =>
          items.map((x) =>
            x._localKey === altTargetStop._localKey
              ? {
                  ...x,
                  poi_id: alt.id || null,
                  service_id: alt.service_id || null,
                  external_id: alt.external_id || null,
                  custom_name: alt.name,
                  address: alt.address || null,
                  lat: Number(alt.lat),
                  lng: Number(alt.lng),
                  poi_category: alt.poi_category || x.poi_category,
                  estimated_cost_vnd: Number(alt.estimated_cost_vnd || 0),
                  price_source: alt.price_source || "ai_estimated",
                  image_url: alt.image_url || null,
                  is_bookable_stb: Boolean(alt.service_id),
                  route_source: "none",
                }
              : x,
          ),
        `Đã đổi sang "${alt.name}".`,
      );
      setAltTargetStop(null);
    },
    [altTargetStop, mutateItems],
  );

  const handleConfirmCustomPin = useCallback(
    (pinData) => {
      if (!customPinTarget?.coord) return;
      const { coord, day } = customPinTarget;
      handleAddPlace(
        {
          external_id: `pin-${Date.now()}`,
          name: pinData.name,
          address: `Tọa độ (${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)})`,
          lat: coord.lat,
          lng: coord.lng,
          poi_category: pinData.poi_category || "attraction",
          estimated_cost_vnd: pinData.estimated_cost_vnd || 0,
          price_source: "user_custom",
          notes: pinData.notes || null,
        },
        day || selectedDay,
      );
      setCustomPinTarget(null);
    },
    [customPinTarget, handleAddPlace, selectedDay],
  );

  const handleConfirmDateRange = useCallback(
    ({ start_date, end_date, days_count }) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const nextDraft = { ...prev, start_date, end_date, days_count };
        scheduleAutoSync(nextDraft);
        return nextDraft;
      });
      if (selectedDay > days_count) setSelectedDay(days_count);
      setCalendarOpen(false);
      setToast({ type: "success", message: `Đã cập nhật lịch trình ${days_count} ngày.` });
    },
    [scheduleAutoSync, selectedDay],
  );

  const handleSaveTripMeta = useCallback(
    (metaUpdates) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const nextDraft = { ...prev, ...metaUpdates };
        persistDraft(nextDraft, { silent: false });
        return nextDraft;
      });
      if (metaUpdates.days_count && selectedDay > metaUpdates.days_count) {
        setSelectedDay(metaUpdates.days_count);
      }
      setEditMetaOpen(false);
    },
    [persistDraft, selectedDay],
  );

  const handleConfirmShare = useCallback(
    async (caption) => {
      if (!draft) return;
      setIsSharing(true);
      try {
        let targetId = draft.id;
        if (!targetId || isDirty) {
          const saved = await persistDraft(draft, { silent: true });
          targetId = saved?.id || targetId;
        }
        if (!targetId) throw new Error("Cần lưu lịch trình trước khi chia sẻ.");
        await tripPlannerApi.shareItinerary(targetId, { caption, is_public: true });
        setShareModalOpen(false);
        setToast({
          type: "success",
          message: "Đã đăng lịch trình chi tiết lên Mạng xã hội và công khai tại Tab Khám phá!",
        });
      } catch (err) {
        setToast({ type: "error", message: err?.message || "Không thể chia sẻ lịch trình." });
      } finally {
        setIsSharing(false);
      }
    },
    [draft, isDirty, persistDraft],
  );

  const handleUpdateMembers = async (memberNames) => {
    if (!draft?.id) return;
    try {
      const res = await tripPlannerApi.updateMembers(draft.id, memberNames);
      if (res?.data) setExpenseSummary(res.data);
    } catch (err) {
      setToast({ type: "error", message: err?.message || "Không thể cập nhật thành viên." });
    }
  };

  const handleAddExpense = async (payload) => {
    if (!draft?.id) return;
    try {
      const res = await tripPlannerApi.addExpense(draft.id, payload);
      if (res?.data) {
        setExpenseSummary(res.data);
        setToast({ type: "success", message: "Đã ghi nhận khoản chi tiêu." });
      }
    } catch (err) {
      setToast({ type: "error", message: err?.message || "Không thể thêm khoản chi." });
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!draft?.id) return;
    try {
      const res = await tripPlannerApi.deleteExpense(draft.id, expenseId);
      if (res?.data) {
        setExpenseSummary(res.data);
        setToast({ type: "info", message: "Đã xóa khoản chi." });
      }
    } catch (err) {
      setToast({ type: "error", message: err?.message || "Không thể xóa khoản chi." });
    }
  };

  const handleCloneSuccess = (clonedRaw) => {
    const hydrated = hydrateItinerary(clonedRaw);
    if (!hydrated) return;
    setDraft(hydrated);
    setSelectedDay(1);
    setExpenseSummary(null);
    setIsDirty(false);
    setActiveTab("itinerary");
    setToast({
      type: "success",
      message: `Đã sao chép "${hydrated.title}" vào lịch trình của bạn!`,
    });
  };

  const handleBookService = (serviceId) => {
    if (!serviceId) return;
    navigation.navigate("Detail", { serviceId });
  };

  if (isLoading || !draft) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.headerBar}>
          <Pressable onPress={() => navigation.goBack()} style={styles.iconBtn}>
            <ArrowLeft size={20} color={colors.inkPrimary} />
          </Pressable>
          <AppText style={styles.headerTitle}>Chi tiết lịch trình</AppText>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ padding: spacing.base, gap: 12 }}>
          <Skeleton width="72%" height={22} borderRadius={8} />
          <Skeleton width="100%" height={54} borderRadius={12} />
          <Skeleton width="100%" height={120} borderRadius={16} />
          <Skeleton width="100%" height={120} borderRadius={16} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Header: Tiêu đề (bấm để sửa thông tin chuyến đi) + Sửa + Lưu + Chia sẻ */}
      <View style={styles.headerBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.iconBtn}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>

        <Pressable onPress={() => setEditMetaOpen(true)} style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <AppText style={styles.headerTitle} numberOfLines={1}>
              {draft.title}
            </AppText>
            <Pencil size={13} color={colors.brandPrimary} />
          </View>
          <AppText style={styles.headerSubtitle} numberOfLines={1}>
            {draft.province_name} ·{" "}
            {formatDateRangeVi(draft.start_date, draft.end_date, draft.days_count)} ·{" "}
            {draft.travelers_count} người
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => persistDraft(draft)}
          disabled={isSaving}
          style={[styles.actionIconBtn, isDirty && styles.actionIconBtnDirty]}
          accessibilityLabel="Lưu lịch trình"
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={isDirty ? "#FFFFFF" : colors.brandPrimary} />
          ) : (
            <Save size={17} color={isDirty ? "#FFFFFF" : colors.inkPrimary} />
          )}
        </Pressable>

        <Pressable
          onPress={() => setShareModalOpen(true)}
          style={styles.actionIconBtn}
          accessibilityLabel="Chia sẻ lịch trình"
        >
          <Share2 size={17} color={colors.brandPrimary} />
        </Pressable>
      </View>

      {/* Thanh ngân sách dự tính */}
      {budgetVnd > 0 ? (
        <View style={[styles.budgetStrip, isOverBudget && styles.budgetStripDanger]}>
          <View style={styles.budgetTopRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
              {isOverBudget ? <AlertTriangle size={14} color={colors.statusDanger} /> : null}
              <AppText
                style={[styles.budgetText, isOverBudget && { color: colors.statusDanger }]}
                numberOfLines={1}
              >
                {isOverBudget
                  ? `Vượt ngân sách +${formatVndAlways(overBudgetDelta)}`
                  : `Dự trù: ${formatVndAlways(totals.totalEstimatedCostVnd)} / ${formatVndAlways(budgetVnd)}`}
              </AppText>
            </View>
            <AppText style={[styles.budgetRight, isOverBudget && { color: colors.statusDanger }]}>
              {isOverBudget
                ? `${formatVndAlways(totals.totalEstimatedCostVnd)} / ${formatVndAlways(budgetVnd)}`
                : `Còn ${formatVndAlways(Math.max(0, budgetVnd - totals.totalEstimatedCostVnd))}`}
            </AppText>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${budgetPct}%`,
                  backgroundColor: isOverBudget ? colors.statusDanger : colors.brandPrimary,
                },
              ]}
            />
          </View>
        </View>
      ) : null}

      {/* 4 Tab chính */}
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setActiveTab(t.key)}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <AppText style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {t.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {/* Nội dung Tab full-height */}
      <View style={styles.tabContent}>
        {activeTab === "itinerary" ? (
          <TripItineraryTab
            draft={draft}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onChangeDayStartTime={handleChangeDayStartTime}
            onOpenDateRange={() => setCalendarOpen(true)}
            onOpenAddPlace={() => {
              setAddPlaceInitialGroup("");
              setAddPlaceOpen(true);
            }}
            onOpenAddFood={() => {
              setAddPlaceInitialGroup("food");
              setAddPlaceOpen(true);
            }}
            onMoveStop={handleMoveStop}
            onEditStop={setEditingStop}
            onSuggestAlternatives={handleOpenAlternatives}
            onRemoveStop={handleRemoveStop}
            onBookService={handleBookService}
          />
        ) : activeTab === "expenses" ? (
          <TripExpenseTab
            summary={expenseSummary}
            isLoading={isLoadingExpenses}
            onUpdateMembers={handleUpdateMembers}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        ) : activeTab === "route" ? (
          <TripRouteMapTab
            draft={draft}
            destinations={destinations}
            styleUrl={mapStyleUrl}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onAddPoi={handleAddPlace}
            onEditStop={setEditingStop}
            onSuggestAlternatives={handleOpenAlternatives}
            onRemoveStop={handleRemoveStop}
            onBookService={handleBookService}
            onMapPickCoord={(coord, day) => setCustomPinTarget({ coord, day })}
          />
        ) : (
          <TripDiscoverTab provinceSlug={draft.province_slug} onCloneSuccess={handleCloneSuccess} />
        )}
      </View>

      {/* Các Modal phụ trợ */}
      <AddPlacePickerModal
        visible={addPlaceOpen}
        provinceSlug={draft.province_slug}
        provinceName={draft.province_name}
        startDate={draft.start_date}
        targetDay={selectedDay}
        initialGroup={addPlaceInitialGroup}
        onClose={() => setAddPlaceOpen(false)}
        onAddPlace={handleAddPlace}
        onBookService={handleBookService}
      />

      <TripCalendarPickerModal
        visible={calendarOpen}
        startDateIso={draft.start_date}
        endDateIso={draft.end_date}
        daysCount={draft.days_count}
        onClose={() => setCalendarOpen(false)}
        onApply={handleConfirmDateRange}
      />

      <EditTripMetaModal
        visible={editMetaOpen}
        draft={draft}
        destinations={destinations}
        onClose={() => setEditMetaOpen(false)}
        onSave={handleSaveTripMeta}
      />

      <EditStopModal
        stop={editingStop}
        daysCount={draft.days_count}
        onClose={() => setEditingStop(null)}
        onSave={handleSaveEditStop}
      />

      <CustomPinModal
        coord={customPinTarget?.coord || null}
        onClose={() => setCustomPinTarget(null)}
        onConfirm={handleConfirmCustomPin}
      />

      <AlternativesModal
        targetStop={altTargetStop}
        alternatives={alternatives}
        isLoading={isLoadingAlts}
        onClose={() => setAltTargetStop(null)}
        onSelect={handleSelectAlternative}
      />

      <ShareTripModal
        visible={shareModalOpen}
        draft={draft}
        isSharing={isSharing}
        onClose={() => setShareModalOpen(false)}
        onConfirmShare={handleConfirmShare}
      />

      <FloatingToast
        visible={Boolean(toast)}
        tone={toast?.type || "info"}
        message={toast?.message || ""}
        onClose={() => setToast(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceBase },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 15.5, fontWeight: "700", color: colors.inkPrimary, flexShrink: 1 },
  headerSubtitle: { fontSize: 12, color: colors.inkSubtle, fontWeight: "500" },
  actionIconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  actionIconBtnDirty: { backgroundColor: colors.brandPrimary },
  budgetStrip: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.base,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  budgetStripDanger: {
    backgroundColor: colors.statusDangerBg,
    borderBottomColor: "#FECACA",
  },
  budgetTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  budgetText: { fontSize: 12, fontWeight: "700", color: colors.inkPrimary },
  budgetRight: { fontSize: 11.5, fontWeight: "600", color: colors.inkSubtle },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(15, 23, 42, 0.1)",
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 3 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2.5,
    borderBottomColor: "transparent",
  },
  tabBtnActive: { borderBottomColor: colors.brandPrimary },
  tabLabel: { fontSize: 13, fontWeight: "600", color: colors.inkSubtle },
  tabLabelActive: { color: colors.brandPrimary, fontWeight: "700" },
  tabContent: { flex: 1 },
});
