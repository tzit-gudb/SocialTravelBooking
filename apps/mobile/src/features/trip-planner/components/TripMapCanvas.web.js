import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as maplibreglNamespace from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  BedDouble,
  Camera,
  Coffee,
  Crosshair,
  Info,
  ShoppingBag,
  Sparkles,
  Star,
  Trees,
  Utensils,
  X,
} from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  CATEGORY_COLORS,
  DEFAULT_MAP_STYLE_URL,
  getDayColor,
  POPULAR_PROVINCE_CENTERS,
} from "../models/tripPlannerModel";
import { registerMapCategoryIcons, resolvePoiIconId } from "./mapCategoryIcons.web";

const LEGEND_ITEMS = [
  { key: "stb_service", label: "Đặt ngay STB", Icon: Star, color: CATEGORY_COLORS.stb_service },
  { key: "attraction", label: "Điểm đến", Icon: Camera, color: CATEGORY_COLORS.attraction },
  { key: "nature", label: "Thiên nhiên", Icon: Trees, color: CATEGORY_COLORS.nature },
  { key: "food", label: "Ăn uống", Icon: Utensils, color: CATEGORY_COLORS.food },
  { key: "cafe", label: "Cà phê", Icon: Coffee, color: CATEGORY_COLORS.cafe },
  { key: "entertainment", label: "Vui chơi", Icon: Sparkles, color: CATEGORY_COLORS.entertainment },
  { key: "stay", label: "Lưu trú", Icon: BedDouble, color: CATEGORY_COLORS.stay },
  {
    key: "shopping_nightlife",
    label: "Khác / Chợ",
    Icon: ShoppingBag,
    color: CATEGORY_COLORS.shopping_nightlife,
  },
];

const maplibregl = maplibreglNamespace?.Map
  ? maplibreglNamespace
  : maplibreglNamespace?.default || maplibreglNamespace;

if (typeof window !== "undefined" && typeof maplibregl?.setWorkerUrl === "function") {
  maplibregl.setWorkerUrl("/maplibre-gl-worker.js");
}

/**
 * Tinh chỉnh bảng màu vector OpenFreeMap Positron cho hài hòa tuyệt đối với Design System SocialTravelBooking.
 */
function applyBrandMapTheme(map) {
  try {
    const style = map.getStyle();
    if (!style || !Array.isArray(style.layers)) return;
    for (const layer of style.layers) {
      const id = String(layer.id || "").toLowerCase();
      if (layer.type === "background") {
        map.setPaintProperty(layer.id, "background-color", "#F8FAFC");
      } else if (layer.type === "fill" && (id.includes("water") || id.includes("ocean"))) {
        map.setPaintProperty(layer.id, "fill-color", "#BAE6FD");
      } else if (
        layer.type === "fill" &&
        (id.includes("park") ||
          id.includes("wood") ||
          id.includes("forest") ||
          id.includes("grass") ||
          id.includes("landcover"))
      ) {
        map.setPaintProperty(layer.id, "fill-color", "#DCFCE7");
        map.setPaintProperty(layer.id, "fill-opacity", 0.72);
      } else if (layer.type === "fill" && id.includes("building")) {
        map.setPaintProperty(layer.id, "fill-color", "#E2E8F0");
        map.setPaintProperty(layer.id, "fill-opacity", 0.55);
      } else if (layer.type === "line" && (id.includes("waterway") || id.includes("river"))) {
        map.setPaintProperty(layer.id, "line-color", "#7DD3FC");
      }
    }
  } catch {
    // An toàn nếu style layer khác tên
  }
}

export default function TripMapCanvas({
  styleUrl = DEFAULT_MAP_STYLE_URL,
  provinceSlug = "lam-dong",
  items = [],
  explorePois = [],
  selectedStopKey = null,
  focusCoord = null,
  pinModeActive = false,
  onTogglePinMode,
  onSelectStop,
  onSelectExplorePoi,
  onClickMapFeature,
  onMapPickCoord,
  onBoundsChange,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const styleReadyRef = useRef(false);
  const markersRef = useRef([]);
  const pinModeRef = useRef(pinModeActive);
  const onPickRef = useRef(onMapPickCoord);
  const onBoundsRef = useRef(onBoundsChange);
  const onExploreRef = useRef(onSelectExplorePoi);
  const onFeatureRef = useRef(onClickMapFeature);
  const exploreMapRef = useRef(new Map());
  const latestExploreFcRef = useRef({ type: "FeatureCollection", features: [] });
  const lastFittedSignatureRef = useRef("");
  const lastFlownProvinceRef = useRef(provinceSlug);
  const [mapError, setMapError] = useState(null);
  const [legendOpen, setLegendOpen] = useState(false);

  pinModeRef.current = pinModeActive;
  onPickRef.current = onMapPickCoord;
  onBoundsRef.current = onBoundsChange;
  onExploreRef.current = onSelectExplorePoi;
  onFeatureRef.current = onClickMapFeature;

  const ensureExploreLayers = (map) => {
    registerMapCategoryIcons(map);
    const fc = latestExploreFcRef.current;
    const existing = map.getSource("stb-explore-pois");
    if (existing) {
      existing.setData(fc);
      return;
    }

    map.addSource("stb-explore-pois", {
      type: "geojson",
      data: fc,
      cluster: true,
      clusterMaxZoom: 13,
      clusterRadius: 38,
    });

    // 1. Vòng tròn cụm (Cluster) khi thu nhỏ bản đồ
    map.addLayer({
      id: "stb-explore-clusters",
      type: "circle",
      source: "stb-explore-pois",
      filter: ["has", "point_count"],
      paint: {
        "circle-color": ["step", ["get", "point_count"], "#38BDF8", 15, "#0284C7", 60, "#0369A1"],
        "circle-radius": ["step", ["get", "point_count"], 16, 15, 20, 60, 24],
        "circle-stroke-width": 2.5,
        "circle-stroke-color": "#FFFFFF",
        "circle-opacity": 0.92,
      },
    });

    // 2. Số lượng địa điểm trong từng cụm
    map.addLayer({
      id: "stb-explore-cluster-count",
      type: "symbol",
      source: "stb-explore-pois",
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-size": 12,
        "text-font": ["Noto Sans Bold"],
      },
      paint: {
        "text-color": "#FFFFFF",
      },
    });

    // 3. Điểm POI riêng lẻ với icon phân loại trực quan (Retina 2x GPU WebGL)
    map.addLayer({
      id: "stb-explore-pois-icon",
      type: "symbol",
      source: "stb-explore-pois",
      filter: ["!", ["has", "point_count"]],
      layout: {
        "icon-image": ["get", "iconId"],
        "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.68, 13, 0.88, 15.5, 1.05],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "symbol-sort-key": ["case", ["==", ["get", "isStb"], 1], 0, 1],
      },
    });

    // 4. Nhãn tên địa điểm (tự ẩn nếu trùng đè để bản đồ luôn thoáng sạch)
    map.addLayer({
      id: "stb-explore-pois-label",
      type: "symbol",
      source: "stb-explore-pois",
      filter: ["!", ["has", "point_count"]],
      minzoom: 12.6,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-offset": [0, 1.65],
        "text-anchor": "top",
        "text-max-width": 12,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": "#0F172A",
        "text-halo-color": "#FFFFFF",
        "text-halo-width": 1.8,
      },
    });

    const setPointer = () => {
      if (!pinModeRef.current) map.getCanvas().style.cursor = "pointer";
    };
    const clearPointer = () => {
      if (!pinModeRef.current) map.getCanvas().style.cursor = "";
    };
    map.on("mouseenter", "stb-explore-clusters", setPointer);
    map.on("mouseleave", "stb-explore-clusters", clearPointer);
    map.on("mouseenter", "stb-explore-pois-icon", setPointer);
    map.on("mouseleave", "stb-explore-pois-icon", clearPointer);
    map.on("mouseenter", "stb-explore-pois-label", setPointer);
    map.on("mouseleave", "stb-explore-pois-label", clearPointer);
  };

  // Khởi tạo MapLibre GL JS 1 lần
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return undefined;

    if (!maplibregl?.Map) {
      setMapError("Không thể khởi tạo bản đồ.");
      return undefined;
    }

    const centerPreset =
      POPULAR_PROVINCE_CENTERS[provinceSlug] || POPULAR_PROVINCE_CENTERS["lam-dong"];
    let map;
    try {
      map = new maplibregl.Map({
        container: el,
        style: styleUrl || DEFAULT_MAP_STYLE_URL,
        center: [centerPreset.lng, centerPreset.lat],
        zoom: centerPreset.zoom || 12.2,
        attributionControl: false,
      });
    } catch (err) {
      setMapError(err?.message || "Trình duyệt chưa hỗ trợ WebGL để hiển thị bản đồ.");
      return undefined;
    }

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: "Routing by OSRM",
      }),
      "bottom-right",
    );
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    const emitBounds = () => {
      if (!onBoundsRef.current) return;
      const b = map.getBounds();
      if (!b) return;
      onBoundsRef.current({
        minLat: b.getSouth(),
        minLng: b.getWest(),
        maxLat: b.getNorth(),
        maxLng: b.getEast(),
        zoom: Number(map.getZoom().toFixed(2)),
      });
    };

    map.on("load", () => {
      styleReadyRef.current = true;
      applyBrandMapTheme(map);
      ensureExploreLayers(map);
      emitBounds();
    });
    map.on("moveend", emitBounds);

    map.on("click", (ev) => {
      if (!ev?.lngLat) return;
      const coord = {
        lat: Number(ev.lngLat.lat.toFixed(6)),
        lng: Number(ev.lngLat.lng.toFixed(6)),
      };

      // 1. Chế độ chấm ghim tự do -> ưu tiên tạo ghim tùy chỉnh
      if (pinModeRef.current && onPickRef.current) {
        onPickRef.current(coord);
        return;
      }

      // 2. Chạm vào cụm Cluster -> tự động phóng to để mở tất cả địa điểm bên trong
      if (map.getLayer("stb-explore-clusters")) {
        const clusters = map.queryRenderedFeatures(ev.point, {
          layers: ["stb-explore-clusters"],
        });
        if (clusters.length > 0) {
          const clusterId = clusters[0].properties?.cluster_id;
          const clusterCoords = clusters[0].geometry?.coordinates;
          const src = map.getSource("stb-explore-pois");
          if (src && clusterId !== undefined && clusterCoords) {
            Promise.resolve(src.getClusterExpansionZoom(clusterId))
              .then((zoom) => {
                map.easeTo({
                  center: clusterCoords,
                  zoom: Math.min(16, Number(zoom || 13.5) + 0.6),
                  duration: 420,
                });
              })
              .catch(() => {
                map.easeTo({
                  center: clusterCoords,
                  zoom: Math.min(16, map.getZoom() + 2),
                  duration: 400,
                });
              });
          }
          return;
        }
      }

      // 3. Chạm trực tiếp vào icon hoặc tên POI trong tập dữ liệu `vietnam_pois`
      if (map.getLayer("stb-explore-pois-icon")) {
        const hitPois = map.queryRenderedFeatures(ev.point, {
          layers: ["stb-explore-pois-icon", "stb-explore-pois-label"],
        });
        if (hitPois.length > 0) {
          const extId = hitPois[0].properties?.poiKey;
          const foundPoi = exploreMapRef.current.get(String(extId));
          if (foundPoi && onExploreRef.current) {
            onExploreRef.current(foundPoi);
            return;
          }
        }
      }

      // 4. Chạm vào nhãn địa danh gốc trên bản đồ vector OpenFreeMap
      const rendered = map.queryRenderedFeatures(ev.point);
      const namedFeature = rendered.find(
        (f) =>
          f?.properties?.name &&
          String(f.layer?.id || "")
            .toLowerCase()
            .match(/poi|label|place|building|park|water/),
      );
      if (namedFeature && onFeatureRef.current) {
        onFeatureRef.current({
          name: String(namedFeature.properties.name),
          lat: coord.lat,
          lng: coord.lng,
          poi_category: String(namedFeature.properties.class || "attraction"),
        });
      }
    });

    mapRef.current = map;
    return () => {
      styleReadyRef.current = false;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [styleUrl]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const canvas = map.getCanvas();
    if (canvas) {
      canvas.style.cursor = pinModeActive ? "crosshair" : "";
    }
  }, [pinModeActive]);

  // Bay tới tọa độ cụ thể khi người dùng chọn 1 địa điểm từ kết quả tìm kiếm
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoord) return;
    const lat = Number(focusCoord.lat);
    const lng = Number(focusCoord.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    map.flyTo({
      center: [lng, lat],
      zoom: Math.max(map.getZoom(), focusCoord.zoom || 14.5),
      duration: 500,
    });
  }, [focusCoord]);

  // Bay tới tâm tỉnh chỉ khi người dùng đổi tỉnh và lịch trình chưa có điểm
  useEffect(() => {
    const map = mapRef.current;
    if (!map || items.length > 0 || lastFlownProvinceRef.current === provinceSlug) return;
    lastFlownProvinceRef.current = provinceSlug;
    const preset = POPULAR_PROVINCE_CENTERS[provinceSlug];
    if (preset) {
      map.flyTo({ center: [preset.lng, preset.lat], zoom: preset.zoom || 12.0, duration: 550 });
    }
  }, [provinceSlug, items.length]);

  // Cập nhật lớp WebGL Clustering & POI tương tác trực tiếp trên bản đồ
  useEffect(() => {
    const lookup = new Map();
    const features = [];
    (explorePois || []).forEach((p) => {
      const lat = Number(p.lat);
      const lng = Number(p.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const key = String(p.id || p.external_id || `${lat},${lng}`);
      lookup.set(key, p);
      features.push({
        type: "Feature",
        properties: {
          poiKey: key,
          name: p.name || "",
          iconId: resolvePoiIconId(p),
          color: p.service_id
            ? colors.secondaryWarm
            : CATEGORY_COLORS[p.poi_category] || colors.brandPrimary,
          isStb: p.service_id ? 1 : 0,
        },
        geometry: { type: "Point", coordinates: [lng, lat] },
      });
    });
    exploreMapRef.current = lookup;
    latestExploreFcRef.current = { type: "FeatureCollection", features };

    const map = mapRef.current;
    if (!map) return;
    if (styleReadyRef.current || map.isStyleLoaded()) {
      ensureExploreLayers(map);
    }
  }, [explorePois]);

  // Vẽ Markers đánh số 1->2->3->4 và Polyline OSRM cho các điểm trong lịch trình
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const dayCounter = new Map();
    items.forEach((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const dayNum = Number(item.day_number || 1);
      const seq = (dayCounter.get(dayNum) || 0) + 1;
      dayCounter.set(dayNum, seq);

      const bgColor = getDayColor(dayNum);
      const isSelected = item._localKey === selectedStopKey;
      const isStb = Boolean(item.service_id);

      const el = document.createElement("button");
      el.type = "button";
      el.title = `${seq}. ${item.custom_name}`;
      el.style.width = isSelected ? "36px" : "30px";
      el.style.height = isSelected ? "36px" : "30px";
      el.style.borderRadius = "9999px";
      el.style.backgroundColor = isStb ? colors.secondaryWarm : bgColor;
      el.style.color = "#FFFFFF";
      el.style.border = isSelected ? "3px solid #0F172A" : "2.5px solid #FFFFFF";
      el.style.fontWeight = "700";
      el.style.fontSize = isSelected ? "14px" : "12px";
      el.style.fontFamily = "'Plus Jakarta Sans', sans-serif";
      el.style.boxShadow = "0 4px 12px rgba(15, 23, 42, 0.25)";
      el.style.cursor = "pointer";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.padding = "0";
      el.textContent = String(seq);

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectStop?.(item);
      });

      const marker = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
      markersRef.current.push(marker);
    });

    const updateRouteLayer = () => {
      const features = [];
      const byDay = new Map();
      items.forEach((it) => {
        const d = Number(it.day_number || 1);
        if (!byDay.has(d)) byDay.set(d, []);
        byDay.get(d).push(it);
      });

      byDay.forEach((dayStops, dayNum) => {
        const color = getDayColor(dayNum);
        for (let i = 1; i < dayStops.length; i += 1) {
          const prev = dayStops[i - 1];
          const curr = dayStops[i];
          const coords =
            Array.isArray(curr.route_geometry) && curr.route_geometry.length >= 2
              ? curr.route_geometry
              : [
                  [Number(prev.lng), Number(prev.lat)],
                  [Number(curr.lng), Number(curr.lat)],
                ];
          features.push({
            type: "Feature",
            properties: {
              color,
              dashed: curr.route_source === "haversine_fallback" ? 1 : 0,
            },
            geometry: { type: "LineString", coordinates: coords },
          });
        }
      });

      const fc = { type: "FeatureCollection", features };
      const existingSource = map.getSource("stb-trip-routes");
      if (existingSource) {
        existingSource.setData(fc);
      } else {
        map.addSource("stb-trip-routes", { type: "geojson", data: fc });
        map.addLayer({
          id: "stb-trip-routes-solid",
          type: "line",
          source: "stb-trip-routes",
          filter: ["==", ["get", "dashed"], 0],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": ["get", "color"], "line-width": 4.2, "line-opacity": 0.92 },
        });
        map.addLayer({
          id: "stb-trip-routes-dashed",
          type: "line",
          source: "stb-trip-routes",
          filter: ["==", ["get", "dashed"], 1],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["get", "color"],
            "line-width": 3.5,
            "line-opacity": 0.8,
            "line-dasharray": [2, 2],
          },
        });
      }
    };

    if (styleReadyRef.current || map.isStyleLoaded()) {
      updateRouteLayer();
    } else {
      map.once("load", updateRouteLayer);
    }

    const sig = items
      .map((x) => `${x.day_number}:${Number(x.lat).toFixed(4)},${Number(x.lng).toFixed(4)}`)
      .join("|");
    if (items.length > 0 && sig !== lastFittedSignatureRef.current) {
      lastFittedSignatureRef.current = sig;
      if (items.length === 1) {
        map.flyTo({
          center: [Number(items[0].lng), Number(items[0].lat)],
          zoom: 14,
          duration: 550,
        });
      } else {
        const bounds = new maplibregl.LngLatBounds();
        items.forEach((it) => bounds.extend([Number(it.lng), Number(it.lat)]));
        map.fitBounds(bounds, {
          padding: { top: 120, bottom: 90, left: 48, right: 48 },
          maxZoom: 14.5,
          duration: 600,
        });
      }
    }
  }, [items, selectedStopKey, onSelectStop]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStopKey) return;
    const found = items.find((x) => x._localKey === selectedStopKey);
    if (found) {
      map.easeTo({
        center: [Number(found.lng), Number(found.lat)],
        zoom: Math.max(map.getZoom(), 13.8),
        duration: 380,
      });
    }
  }, [selectedStopKey]);

  return (
    <View style={styles.wrapper}>
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          width: "100%",
          height: "100%",
        }}
      />

      {mapError ? (
        <View style={styles.errorBanner}>
          <AppText style={styles.errorBannerText}>{mapError}</AppText>
        </View>
      ) : null}

      {pinModeActive ? (
        <View style={styles.pinBanner}>
          <AppText style={styles.pinBannerText}>
            Chạm vào bất kỳ tọa độ nào trên bản đồ để ghim điểm tự do
          </AppText>
        </View>
      ) : null}

      <View style={styles.bottomLeftControls}>
        {legendOpen ? (
          <View style={styles.legendCard}>
            <View style={styles.legendHeader}>
              <AppText style={styles.legendTitle}>Biểu tượng địa điểm</AppText>
              <Pressable onPress={() => setLegendOpen(false)} hitSlop={8}>
                <X size={14} color={colors.inkSubtle} />
              </Pressable>
            </View>
            <View style={styles.legendGrid}>
              {LEGEND_ITEMS.map(({ key, label, Icon, color }) => (
                <View key={key} style={styles.legendItem}>
                  <View style={[styles.legendIconCircle, { backgroundColor: color }]}>
                    <Icon size={11} color="#FFFFFF" />
                  </View>
                  <AppText style={styles.legendLabel} numberOfLines={1}>
                    {label}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.controlBtnRow}>
          {onTogglePinMode ? (
            <Pressable
              onPress={onTogglePinMode}
              style={({ pressed }) => [
                styles.pinBtn,
                pinModeActive && styles.pinBtnActive,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Crosshair size={15} color={pinModeActive ? "#FFFFFF" : colors.inkPrimary} />
              <AppText style={[styles.pinBtnText, pinModeActive && { color: "#FFFFFF" }]}>
                {pinModeActive ? "Đang chọn tọa độ" : "Ghim tự do"}
              </AppText>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => setLegendOpen((v) => !v)}
            style={({ pressed }) => [
              styles.pinBtn,
              legendOpen && styles.pinBtnActive,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Info size={14} color={legendOpen ? "#FFFFFF" : colors.brandPrimary} />
            <AppText style={[styles.pinBtnText, legendOpen && { color: "#FFFFFF" }]}>
              Chú giải
            </AppText>
          </Pressable>
        </View>

        <View style={styles.attributionChip}>
          <AppText style={styles.attributionText} numberOfLines={1}>
            OpenFreeMap · OpenStreetMap · OSRM
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, position: "relative", backgroundColor: "#F1F5F9", overflow: "hidden" },
  pinBanner: {
    position: "absolute",
    top: 112,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: colors.surfaceObsidian,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  pinBannerText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "600", textAlign: "center" },
  errorBanner: {
    position: "absolute",
    top: 112,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: colors.statusDangerBg,
    borderWidth: 1,
    borderColor: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  errorBannerText: { color: colors.statusDanger, fontSize: 12.5, fontWeight: "600" },
  bottomLeftControls: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.md,
    gap: 6,
    alignItems: "flex-start",
    zIndex: 9,
  },
  controlBtnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendCard: {
    backgroundColor: "rgba(255, 255, 255, 0.97)",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 10,
    width: 244,
    gap: 8,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  legendHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  legendTitle: { fontSize: 12, fontWeight: "700", color: colors.inkPrimary },
  legendGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 6,
    columnGap: 6,
  },
  legendItem: {
    width: "48%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendIconCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  legendLabel: { fontSize: 11, fontWeight: "600", color: colors.inkBody, flexShrink: 1 },
  pinBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  pinBtnActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  pinBtnText: { fontSize: 12, fontWeight: "600", color: colors.inkPrimary },
  attributionChip: {
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  attributionText: { fontSize: 10.5, color: colors.inkSubtle, fontWeight: "500" },
});
