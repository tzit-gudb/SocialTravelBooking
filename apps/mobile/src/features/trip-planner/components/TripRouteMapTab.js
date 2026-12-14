import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import {
  ChevronDown,
  ChevronUp,
  Compass,
  List,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  CATEGORY_LABELS,
  DEFAULT_MAP_STYLE_URL,
  FALLBACK_DESTINATIONS,
  formatDurationMinutes,
  formatVnd,
  getDayColor,
  PRICE_SOURCE_LABELS,
  SMART_PLACE_GROUPS,
  stripVnAccents,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";
import TripMapCanvas from "./TripMapCanvas";

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Tab 3: Lộ trình (Bản đồ tương tác toàn màn hình)
 * - Nút chọn Khu vực/Địa điểm nằm ngay cạnh ô tìm kiếm để khoanh vùng tìm kiếm chính xác (vd: chọn "Huế" -> gõ "khách sạn").
 * - Khi không khóa khu vực: tự động tải tới 1.200 điểm theo đúng vùng bản đồ đang xem (`bbox`) + WebGL Clustering.
 * - Chạm trực tiếp vào địa điểm trên bản đồ -> xem chi tiết & thêm ngay vào lịch trình.
 */
export default function TripRouteMapTab({
  draft,
  destinations = [],
  styleUrl = DEFAULT_MAP_STYLE_URL,
  selectedDay = 1,
  onSelectDay,
  onAddPoi,
  onEditStop,
  onSuggestAlternatives,
  onRemoveStop,
  onBookService,
  onMapPickCoord,
}) {
  const daysCount = Math.max(1, Number(draft.days_count || 1));
  const destList = destinations.length > 0 ? destinations : FALLBACK_DESTINATIONS;

  const [mapDayFilter, setMapDayFilter] = useState(0);
  const [targetAddDay, setTargetAddDay] = useState(selectedDay > 0 ? selectedDay : 1);

  const [searchQuery, setSearchQuery] = useState("");
  const [smartGroup, setSmartGroup] = useState("");
  const [scopedDest, setScopedDest] = useState(null); // null = tự động theo vùng bản đồ đang xem
  const [destModalOpen, setDestModalOpen] = useState(false);
  const [destSearch, setDestSearch] = useState("");

  const [bbox, setBbox] = useState(null);
  const [explorePois, setExplorePois] = useState([]);
  const [totalInBbox, setTotalInBbox] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  const [resultsSheetOpen, setResultsSheetOpen] = useState(false);
  const [selectedPoi, setSelectedPoi] = useState(null);
  const [selectedStopKey, setSelectedStopKey] = useState(null);
  const [focusCoord, setFocusCoord] = useState(null);
  const [isResolvingClick, setIsResolvingClick] = useState(false);
  const [pinModeActive, setPinModeActive] = useState(false);

  const debounceRef = useRef(null);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (selectedDay > 0 && selectedDay <= daysCount) {
      setTargetAddDay(selectedDay);
    }
  }, [selectedDay, daysCount]);

  const filteredDests = useMemo(() => {
    const q = stripVnAccents(destSearch.trim());
    if (!q) return destList;
    return destList.filter((d) => {
      const hay = [d.name, d.province_name, d.subtitle, d.slug, ...(d.aliases || [])]
        .map(stripVnAccents)
        .join(" ");
      return hay.includes(q);
    });
  }, [destList, destSearch]);

  const visibleItems = useMemo(() => {
    const all = draft.items || [];
    if (mapDayFilter === 0) return all;
    return all.filter((x) => Number(x.day_number) === mapDayFilter);
  }, [draft.items, mapDayFilter]);

  const selectedStop = useMemo(
    () => (draft.items || []).find((x) => x._localKey === selectedStopKey) || null,
    [draft.items, selectedStopKey],
  );

  const routeStats = useMemo(() => {
    let km = 0;
    let mins = 0;
    for (const it of visibleItems) {
      km += Number(it.distance_from_prev_km || 0);
      mins += Number(it.travel_minutes_from_prev || 0);
    }
    return {
      count: visibleItems.length,
      km: Math.round(km * 10) / 10,
      mins: Math.round(mins),
    };
  }, [visibleItems]);

  const lastStopOfTargetDay = useMemo(() => {
    const arr = (draft.items || [])
      .filter((x) => Number(x.day_number) === targetAddDay)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    return arr.length > 0 ? arr[arr.length - 1] : null;
  }, [draft.items, targetAddDay]);

  const fetchViewportPois = useCallback(async (bounds, queryText, groupKey, destScope) => {
    const trimmed = queryText.trim();
    if (!bounds && !trimmed && !destScope) return;

    const seq = ++reqSeqRef.current;
    setIsSearching(true);
    try {
      const params = {
        smart_group: groupKey || undefined,
        q: trimmed || undefined,
        limit: trimmed ? 250 : 1200,
      };

      if (destScope) {
        params.province_slug = destScope.province_slug;
        if (destScope.hub_slug) {
          params.sub_location_slug = destScope.hub_slug;
        }
      } else if (bounds) {
        params.bbox = `${bounds.minLat.toFixed(6)},${bounds.minLng.toFixed(6)},${bounds.maxLat.toFixed(6)},${bounds.maxLng.toFixed(6)}`;
      }

      const res = await tripPlannerApi.getMapPins(params);
      if (seq !== reqSeqRef.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setExplorePois(rows);
      setTotalInBbox(Number(res?.meta?.total_in_bbox ?? rows.length));
    } catch {
      if (seq !== reqSeqRef.current) return;
      setExplorePois([]);
      setTotalInBbox(0);
    } finally {
      if (seq === reqSeqRef.current) setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchViewportPois(bbox, searchQuery, smartGroup, scopedDest);
    }, 280);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [bbox, searchQuery, smartGroup, scopedDest, fetchViewportPois]);

  const handleBoundsChange = useCallback((nextBounds) => {
    setBbox(nextBounds);
  }, []);

  const handlePickScopedDest = (dest) => {
    setScopedDest(dest);
    setDestModalOpen(false);
    setDestSearch("");
    if (dest && Number.isFinite(Number(dest.lat)) && Number.isFinite(Number(dest.lng))) {
      setFocusCoord({
        lat: Number(dest.lat),
        lng: Number(dest.lng),
        zoom: dest.type === "hub" ? 12.8 : 11.8,
        ts: Date.now(),
      });
    }
  };

  const handleSelectExplorePoi = useCallback((poi, shouldFly = false) => {
    setSelectedStopKey(null);
    setResultsSheetOpen(false);
    setSelectedPoi(poi);
    if (shouldFly && Number.isFinite(Number(poi?.lat)) && Number.isFinite(Number(poi?.lng))) {
      setFocusCoord({ lat: Number(poi.lat), lng: Number(poi.lng), zoom: 14.8, ts: Date.now() });
    }
  }, []);

  const handleClickMapFeature = useCallback(
    async (feature) => {
      if (!feature || !Number.isFinite(feature.lat) || !Number.isFinite(feature.lng)) return;
      setSelectedStopKey(null);
      setResultsSheetOpen(false);
      setIsResolvingClick(true);
      try {
        const res = await tripPlannerApi.searchPois({
          near_lat: feature.lat,
          near_lng: feature.lng,
          radius_m: 260,
          per_page: 3,
        });
        const list = Array.isArray(res?.data) ? res.data : [];
        if (list.length > 0) {
          setSelectedPoi(list[0]);
        } else {
          setSelectedPoi({
            id: null,
            external_id: `osm-map-${feature.lat}-${feature.lng}`,
            name: feature.name || "Địa điểm trên bản đồ",
            address: `${draft.province_name || "Việt Nam"} (${feature.lat.toFixed(4)}, ${feature.lng.toFixed(4)})`,
            lat: feature.lat,
            lng: feature.lng,
            poi_category:
              feature.poi_category === "restaurant"
                ? "food"
                : feature.poi_category === "cafe"
                  ? "cafe"
                  : "attraction",
            estimated_cost_vnd: 0,
            price_source: "user_custom",
            estimated_duration_min: 100,
          });
        }
      } catch {
        setSelectedPoi({
          id: null,
          external_id: `osm-map-${feature.lat}-${feature.lng}`,
          name: feature.name || "Địa điểm trên bản đồ",
          address: `${feature.lat.toFixed(4)}, ${feature.lng.toFixed(4)}`,
          lat: feature.lat,
          lng: feature.lng,
          poi_category: "attraction",
          estimated_cost_vnd: 0,
          price_source: "user_custom",
          estimated_duration_min: 100,
        });
      } finally {
        setIsResolvingClick(false);
      }
    },
    [draft.province_name],
  );

  const handleSelectStop = useCallback((stop) => {
    setSelectedPoi(null);
    setResultsSheetOpen(false);
    setSelectedStopKey(stop._localKey);
  }, []);

  const handleAddSelectedPoi = (poi) => {
    if (!poi) return;
    onAddPoi?.(poi, targetAddDay);
    onSelectDay?.(targetAddDay);
    setSelectedPoi(null);
  };

  const distanceToSelectedPoi = useMemo(() => {
    if (!selectedPoi || !lastStopOfTargetDay) return null;
    const d = haversineKm(
      Number(lastStopOfTargetDay.lat),
      Number(lastStopOfTargetDay.lng),
      Number(selectedPoi.lat),
      Number(selectedPoi.lng),
    );
    return Number.isFinite(d) ? Math.round(d * 10) / 10 : null;
  }, [selectedPoi, lastStopOfTargetDay]);

  const scopedShortLabel = scopedDest
    ? String(scopedDest.name).replace(/^(Thành phố |Tỉnh )/, "")
    : "Khu vực";

  return (
    <View style={styles.root}>
      {/* Bản đồ toàn màn hình */}
      <TripMapCanvas
        styleUrl={styleUrl}
        provinceSlug={draft.province_slug}
        items={visibleItems}
        explorePois={explorePois}
        selectedStopKey={selectedStopKey}
        focusCoord={focusCoord}
        pinModeActive={pinModeActive}
        onTogglePinMode={() => setPinModeActive((v) => !v)}
        onSelectStop={handleSelectStop}
        onSelectExplorePoi={(poi) => handleSelectExplorePoi(poi, false)}
        onClickMapFeature={handleClickMapFeature}
        onMapPickCoord={(coord) => {
          setPinModeActive(false);
          onMapPickCoord?.(coord, targetAddDay);
        }}
        onBoundsChange={handleBoundsChange}
      />

      {/* Lớp phủ: Nút chọn địa điểm + Ô tìm kiếm + Danh sách */}
      <View style={styles.topOverlay} pointerEvents="box-none">
        <View style={styles.searchRow}>
          {/* Nút chọn khu vực/địa điểm trước khi tìm kiếm */}
          <Pressable
            onPress={() => setDestModalOpen(true)}
            style={[styles.scopeBtn, scopedDest && styles.scopeBtnActive]}
          >
            <MapPin size={14} color={scopedDest ? "#FFFFFF" : colors.brandPrimary} />
            <AppText
              style={[styles.scopeBtnText, scopedDest && { color: "#FFFFFF" }]}
              numberOfLines={1}
            >
              {scopedShortLabel}
            </AppText>
            <ChevronDown size={13} color={scopedDest ? "#FFFFFF" : colors.inkSubtle} />
          </Pressable>

          <View style={styles.searchBox}>
            <Search size={15} color={colors.inkSubtle} />
            <TextInput
              value={searchQuery}
              onChangeText={(txt) => {
                setSearchQuery(txt);
                if (txt.trim().length >= 2) {
                  setSelectedPoi(null);
                  setSelectedStopKey(null);
                  setResultsSheetOpen(true);
                }
              }}
              placeholder={
                scopedDest ? `Tìm tại ${scopedShortLabel}...` : "Tìm quán ăn, khách sạn..."
              }
              placeholderTextColor={colors.inkSubtle}
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                <X size={15} color={colors.inkSubtle} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => {
              setSelectedPoi(null);
              setSelectedStopKey(null);
              setResultsSheetOpen((v) => !v);
            }}
            style={[styles.listToggleBtn, resultsSheetOpen && styles.listToggleBtnActive]}
          >
            <List size={15} color={resultsSheetOpen ? "#FFFFFF" : colors.inkPrimary} />
            <AppText style={[styles.listToggleText, resultsSheetOpen && { color: "#FFFFFF" }]}>
              {totalInBbox}
            </AppText>
          </Pressable>
        </View>

        {/* Dải lọc danh mục thông minh + lọc theo ngày */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          <Pressable
            onPress={() => setMapDayFilter(0)}
            style={[styles.filterPill, mapDayFilter === 0 && styles.filterPillDark]}
          >
            <AppText style={[styles.filterText, mapDayFilter === 0 && { color: "#FFFFFF" }]}>
              Tất cả ngày
            </AppText>
          </Pressable>

          {Array.from({ length: daysCount }, (_, i) => i + 1).map((d) => {
            const active = mapDayFilter === d;
            const c = getDayColor(d);
            return (
              <Pressable
                key={`day-${d}`}
                onPress={() => {
                  setMapDayFilter(d);
                  setTargetAddDay(d);
                }}
                style={[styles.filterPill, active && { backgroundColor: c, borderColor: c }]}
              >
                <AppText style={[styles.filterText, active && { color: "#FFFFFF" }]}>
                  Ngày {d}
                </AppText>
              </Pressable>
            );
          })}

          <View style={styles.pillDivider} />

          {SMART_PLACE_GROUPS.map((g) => {
            const active = smartGroup === g.key;
            return (
              <Pressable
                key={g.key || "all-cat"}
                onPress={() => {
                  setSmartGroup(g.key);
                  if (g.key) {
                    setSelectedPoi(null);
                    setSelectedStopKey(null);
                    setResultsSheetOpen(true);
                  }
                }}
                style={[styles.filterPill, active && styles.filterPillBrand]}
              >
                <AppText style={[styles.filterText, active && { color: "#FFFFFF" }]}>
                  {g.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Thanh tóm tắt lộ trình nhỏ gọn khi không mở BottomSheet */}
      {!resultsSheetOpen && !selectedPoi && !selectedStop ? (
        <View style={styles.floatingBottomHint} pointerEvents="box-none">
          <View style={styles.routeSummaryChip}>
            <Navigation size={13} color={colors.brandPrimary} />
            <AppText style={styles.routeSummaryText}>
              {routeStats.count} điểm · {routeStats.km} km ·{" "}
              {formatDurationMinutes(routeStats.mins)}
            </AppText>
          </View>

          <Pressable onPress={() => setResultsSheetOpen(true)} style={styles.expandListPill}>
            <ChevronUp size={15} color={colors.inkPrimary} />
            <AppText style={styles.expandListText}>
              {isSearching
                ? "Đang cập nhật địa điểm..."
                : scopedDest
                  ? `Xem ${totalInBbox.toLocaleString("vi-VN")} địa điểm tại ${scopedShortLabel}`
                  : `Xem ${totalInBbox.toLocaleString("vi-VN")} địa điểm quanh vùng này`}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {isResolvingClick ? (
        <View style={styles.resolvingBadge}>
          <ActivityIndicator size="small" color={colors.brandPrimary} />
          <AppText style={styles.resolvingText}>Đang xem thông tin địa điểm...</AppText>
        </View>
      ) : null}

      {/* BottomSheet 1: Chi tiết địa điểm khi bấm trực tiếp trên bản đồ */}
      {selectedPoi ? (
        <View style={styles.bottomSheet}>
          <Pressable
            onPress={() => setSelectedPoi(null)}
            style={styles.handleZone}
            accessibilityLabel="Đóng"
          >
            <View style={styles.handleBar} />
          </Pressable>

          <View style={styles.sheetHeaderRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.tagRow}>
                <AppText style={styles.poiCat}>
                  {CATEGORY_LABELS[selectedPoi.poi_category] || "Địa điểm"}
                </AppText>
                {selectedPoi.service_id ? (
                  <View style={styles.stbTag}>
                    <AppText style={styles.stbTagText}>Đặt ngay STB</AppText>
                  </View>
                ) : null}
              </View>
              <AppText style={styles.sheetTitle} numberOfLines={2}>
                {selectedPoi.name}
              </AppText>
            </View>
            {selectedPoi.image_url ? (
              <Image
                source={{ uri: selectedPoi.image_url }}
                style={styles.poiThumb}
                resizeMode="cover"
              />
            ) : null}
            <Pressable onPress={() => setSelectedPoi(null)} style={styles.sheetCloseBtn}>
              <X size={18} color={colors.inkSubtle} />
            </Pressable>
          </View>

          {selectedPoi.address ? (
            <View style={styles.metaLine}>
              <MapPin size={13} color={colors.inkSubtle} />
              <AppText style={styles.metaText} numberOfLines={2}>
                {selectedPoi.address}
              </AppText>
            </View>
          ) : null}

          <View style={styles.priceDistRow}>
            <View>
              <AppText style={styles.priceText}>
                {formatVnd(selectedPoi.estimated_cost_vnd)}
              </AppText>
              <AppText style={styles.priceSub}>
                {
                  (
                    PRICE_SOURCE_LABELS[selectedPoi.price_source] ||
                    PRICE_SOURCE_LABELS.ai_estimated
                  ).label
                }
              </AppText>
            </View>
            {distanceToSelectedPoi !== null ? (
              <View style={styles.distBadge}>
                <AppText style={styles.distBadgeText}>
                  Cách điểm cuối Ngày {targetAddDay}: ~{distanceToSelectedPoi} km
                </AppText>
              </View>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayPickRow}
          >
            {Array.from({ length: daysCount }, (_, i) => i + 1).map((d) => (
              <Pressable
                key={`add-d-${d}`}
                onPress={() => setTargetAddDay(d)}
                style={[styles.dayMiniPill, targetAddDay === d && styles.dayMiniPillActive]}
              >
                <AppText style={[styles.dayMiniText, targetAddDay === d && { color: "#FFFFFF" }]}>
                  Ngày {d}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.sheetActions}>
            <Pressable
              onPress={() => handleAddSelectedPoi(selectedPoi)}
              style={styles.addPrimaryBtn}
            >
              <Plus size={16} color="#FFFFFF" />
              <AppText style={styles.addPrimaryText}>Thêm vào Ngày {targetAddDay}</AppText>
            </Pressable>
            {selectedPoi.service_id ? (
              <Pressable
                onPress={() => onBookService?.(selectedPoi.service_id)}
                style={styles.bookSecondaryBtn}
              >
                <AppText style={styles.bookSecondaryText}>Đặt ngay</AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* BottomSheet 2: Chi tiết điểm đã có trong lịch trình */}
      {selectedStop ? (
        <View style={styles.bottomSheet}>
          <Pressable
            onPress={() => setSelectedStopKey(null)}
            style={styles.handleZone}
            accessibilityLabel="Đóng"
          >
            <View style={styles.handleBar} />
          </Pressable>

          <View style={styles.sheetHeaderRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={styles.poiCat}>
                Ngày {selectedStop.day_number} · Điểm #{selectedStop.sort_order} ·{" "}
                {selectedStop.start_time || "08:00"}
              </AppText>
              <AppText style={styles.sheetTitle} numberOfLines={2}>
                {selectedStop.custom_name}
              </AppText>
              <AppText style={styles.metaText}>
                {formatVnd(selectedStop.estimated_cost_vnd)}
                {Number(selectedStop.distance_from_prev_km || 0) > 0
                  ? ` · Cách điểm trước ${Number(selectedStop.distance_from_prev_km).toFixed(1)} km (${selectedStop.travel_minutes_from_prev || 0}p)`
                  : ""}
              </AppText>
            </View>
            <Pressable onPress={() => setSelectedStopKey(null)} style={styles.sheetCloseBtn}>
              <X size={18} color={colors.inkSubtle} />
            </Pressable>
          </View>

          <View style={styles.stopBtnRow}>
            <Pressable
              onPress={() => {
                onEditStop?.(selectedStop);
                setSelectedStopKey(null);
              }}
              style={styles.stopMiniBtn}
            >
              <Pencil size={13} color={colors.inkPrimary} />
              <AppText style={styles.stopMiniText}>Sửa</AppText>
            </Pressable>
            <Pressable
              onPress={() => {
                onSuggestAlternatives?.(selectedStop);
                setSelectedStopKey(null);
              }}
              style={styles.stopMiniBtn}
            >
              <RefreshCw size={13} color={colors.brandPrimary} />
              <AppText style={[styles.stopMiniText, { color: colors.brandPrimary }]}>
                Đổi điểm
              </AppText>
            </Pressable>
            {selectedStop.service_id ? (
              <Pressable
                onPress={() => onBookService?.(selectedStop.service_id)}
                style={[styles.stopMiniBtn, { backgroundColor: colors.secondaryWarm }]}
              >
                <AppText style={[styles.stopMiniText, { color: "#FFFFFF" }]}>Đặt ngay</AppText>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                onRemoveStop?.(selectedStop);
                setSelectedStopKey(null);
              }}
              style={[styles.stopMiniBtn, { marginLeft: "auto" }]}
            >
              <Trash2 size={14} color={colors.statusDanger} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* BottomSheet 3: Danh sách địa điểm */}
      {resultsSheetOpen && !selectedPoi && !selectedStop ? (
        <View style={styles.resultsSheet}>
          <Pressable
            onPress={() => setResultsSheetOpen(false)}
            style={styles.handleZone}
            accessibilityLabel="Thu gọn danh sách"
          >
            <View style={styles.handleBar} />
          </Pressable>

          <View style={styles.resultsHeader}>
            <AppText style={styles.resultsTitle} numberOfLines={1}>
              {searchQuery.trim()
                ? `Kết quả "${searchQuery.trim()}"${scopedDest ? ` tại ${scopedShortLabel}` : ""} (${totalInBbox})`
                : scopedDest
                  ? `Địa điểm tại ${scopedShortLabel} (${totalInBbox.toLocaleString("vi-VN")})`
                  : `Địa điểm trong vùng bản đồ (${totalInBbox.toLocaleString("vi-VN")})`}
            </AppText>
            <Pressable onPress={() => setResultsSheetOpen(false)} style={styles.collapseTextBtn}>
              <AppText style={styles.collapseText}>Đóng</AppText>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.resultsBody}
            showsVerticalScrollIndicator={false}
          >
            {isSearching ? (
              <View style={{ gap: 8 }}>
                {[1, 2, 3].map((k) => (
                  <Skeleton key={k} width="100%" height={68} borderRadius={12} />
                ))}
              </View>
            ) : explorePois.length === 0 ? (
              <AppText style={styles.emptyResults}>
                Không tìm thấy địa điểm nào khớp bộ lọc. Hãy thử đổi khu vực hoặc từ khóa!
              </AppText>
            ) : (
              explorePois.slice(0, 60).map((poi) => (
                <Pressable
                  key={poi.id || poi.external_id || poi.name}
                  onPress={() => handleSelectExplorePoi(poi, true)}
                  style={styles.resultRow}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.tagRow}>
                      <AppText style={styles.poiCat}>
                        {CATEGORY_LABELS[poi.poi_category] || "Địa điểm"}
                      </AppText>
                      {poi.service_id ? (
                        <View style={styles.stbTag}>
                          <AppText style={styles.stbTagText}>STB</AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText style={styles.resultName} numberOfLines={1}>
                      {poi.name}
                    </AppText>
                    <AppText style={styles.resultMeta} numberOfLines={1}>
                      {formatVnd(poi.estimated_cost_vnd)}
                      {poi.address ? ` · ${poi.address}` : ""}
                    </AppText>
                  </View>

                  <Pressable
                    onPress={(ev) => {
                      ev?.stopPropagation?.();
                      handleAddSelectedPoi(poi);
                    }}
                    style={styles.quickAddBtn}
                  >
                    <Plus size={14} color="#FFFFFF" />
                    <AppText style={styles.quickAddText}>Ngày {targetAddDay}</AppText>
                  </Pressable>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      ) : null}

      {/* Modal chọn địa điểm/khu vực tìm kiếm trên bản đồ */}
      <Modal
        visible={destModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDestModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <AppText style={styles.modalTitle}>Chọn khu vực tìm kiếm</AppText>
              <Pressable onPress={() => setDestModalOpen(false)} style={styles.sheetCloseBtn}>
                <X size={20} color={colors.inkPrimary} />
              </Pressable>
            </View>

            <View style={styles.modalSearchWrap}>
              <Search size={15} color={colors.inkSubtle} />
              <TextInput
                value={destSearch}
                onChangeText={setDestSearch}
                placeholder="Tìm tỉnh/thành hoặc điểm du lịch (Huế, Đà Lạt, Phú Quốc...)"
                placeholderTextColor={colors.inkSubtle}
                style={styles.searchInput}
              />
            </View>

            <ScrollView contentContainerStyle={styles.modalList}>
              <Pressable
                onPress={() => handlePickScopedDest(null)}
                style={[styles.destRow, !scopedDest && styles.destRowActive]}
              >
                <View style={[styles.destIcon, { backgroundColor: colors.brandLight }]}>
                  <Compass size={15} color={colors.brandPrimary} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText style={styles.destName}>Quanh vùng bản đồ đang xem</AppText>
                  <AppText style={styles.destSub}>
                    Tự động cập nhật địa điểm khi bạn kéo hoặc phóng to bản đồ
                  </AppText>
                </View>
              </Pressable>

              {filteredDests.map((d) => {
                const active = scopedDest && scopedDest.slug === d.slug;
                return (
                  <Pressable
                    key={`${d.type}-${d.slug}`}
                    onPress={() => handlePickScopedDest(d)}
                    style={[styles.destRow, active && styles.destRowActive]}
                  >
                    <View style={styles.destIcon}>
                      <MapPin size={14} color={colors.brandPrimary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.destName}>{d.name}</AppText>
                      <AppText style={styles.destSub}>
                        {d.subtitle ||
                          (d.type === "hub" ? `Thuộc ${d.province_name}` : "Tỉnh / Thành phố")}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, position: "relative" },
  topOverlay: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    gap: 8,
    zIndex: 10,
  },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  scopeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 10,
    minHeight: 42,
    maxWidth: 118,
    elevation: 3,
  },
  scopeBtnActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  scopeBtnText: { fontSize: 12, fontWeight: "700", color: colors.inkPrimary, flexShrink: 1 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 12,
    minHeight: 42,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: colors.inkPrimary },
  listToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 10,
    minHeight: 42,
    elevation: 3,
  },
  listToggleBtnActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  listToggleText: { fontSize: 12, fontWeight: "700", color: colors.inkPrimary },
  filterStrip: { gap: 6, paddingRight: spacing.base, alignItems: "center" },
  filterPill: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  filterPillDark: { backgroundColor: colors.inkPrimary, borderColor: colors.inkPrimary },
  filterPillBrand: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  filterText: { fontSize: 12, fontWeight: "700", color: colors.inkBody },
  pillDivider: { width: 1, height: 18, backgroundColor: colors.borderStrong, marginHorizontal: 2 },
  floatingBottomHint: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: 64,
    alignItems: "center",
    gap: 8,
    zIndex: 8,
  },
  routeSummaryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  routeSummaryText: { fontSize: 12, fontWeight: "700", color: colors.inkPrimary },
  expandListPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 4,
  },
  expandListText: { fontSize: 12.5, fontWeight: "700", color: colors.inkPrimary },
  resolvingBadge: {
    position: "absolute",
    top: 106,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    elevation: 4,
  },
  resolvingText: { fontSize: 12.5, fontWeight: "600", color: colors.inkPrimary },
  bottomSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.base,
    gap: 10,
    borderTopWidth: 1,
    borderColor: colors.borderSubtle,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 10,
    zIndex: 20,
  },
  resultsSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: "56%",
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: colors.borderSubtle,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 10,
    zIndex: 20,
  },
  handleZone: { alignItems: "center", justifyContent: "center", paddingVertical: 10 },
  handleBar: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  sheetHeaderRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  poiCat: { fontSize: 11.5, fontWeight: "700", color: colors.brandPrimary },
  stbTag: {
    backgroundColor: colors.secondaryWarmLight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  stbTagText: { fontSize: 10, fontWeight: "700", color: colors.secondaryWarmHover },
  sheetTitle: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary, lineHeight: 21 },
  poiThumb: {
    width: 54,
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  sheetCloseBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  metaLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 12.5, color: colors.inkSubtle, flex: 1 },
  priceDistRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  priceText: { fontSize: 14.5, fontWeight: "700", color: colors.inkPrimary },
  priceSub: { fontSize: 11, color: colors.inkSubtle },
  distBadge: {
    backgroundColor: colors.brandSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.md,
  },
  distBadgeText: { fontSize: 11.5, fontWeight: "600", color: colors.brandDark },
  dayPickRow: { gap: 6 },
  dayMiniPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  dayMiniPillActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  dayMiniText: { fontSize: 12, fontWeight: "700", color: colors.inkBody },
  sheetActions: { flexDirection: "row", gap: 8 },
  addPrimaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.brandPrimary,
    minHeight: 44,
    borderRadius: radius.lg,
  },
  addPrimaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  bookSecondaryBtn: {
    backgroundColor: colors.secondaryWarm,
    paddingHorizontal: 16,
    minHeight: 44,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  bookSecondaryText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "700" },
  stopBtnRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 },
  stopMiniBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: radius.md,
  },
  stopMiniText: { fontSize: 12.5, fontWeight: "700", color: colors.inkPrimary },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  resultsTitle: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary, flex: 1 },
  collapseTextBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  collapseText: { fontSize: 13, fontWeight: "700", color: colors.brandPrimary },
  resultsBody: { padding: spacing.base, gap: 10, paddingBottom: 24 },
  emptyResults: { fontSize: 13, color: colors.inkSubtle, textAlign: "center", paddingVertical: 18 },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceBase,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  resultName: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  resultMeta: { fontSize: 12, color: colors.inkSubtle },
  quickAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: radius.md,
  },
  quickAddText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    height: "80%",
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary },
  modalSearchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: spacing.base,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    minHeight: 42,
    backgroundColor: colors.surfaceBase,
  },
  modalList: { paddingHorizontal: spacing.base, paddingBottom: 32 },
  destRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  destRowActive: {
    backgroundColor: colors.brandSubtle,
    marginHorizontal: -spacing.base,
    paddingHorizontal: spacing.base,
  },
  destIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  destName: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  destSub: { fontSize: 12, color: colors.inkSubtle },
});
