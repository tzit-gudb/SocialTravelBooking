import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as maplibreglNamespace from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair, Maximize2, Minimize2 } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  DEFAULT_ATTRIBUTIONS,
  DEFAULT_MAP_STYLE_URL,
  getDayColor,
  POPULAR_PROVINCE_CENTERS,
} from "../models/tripPlannerModel";

const maplibregl = maplibreglNamespace?.Map
  ? maplibreglNamespace
  : maplibreglNamespace?.default || maplibreglNamespace;

if (typeof window !== "undefined" && typeof maplibregl?.setWorkerUrl === "function") {
  maplibregl.setWorkerUrl("/maplibre-gl-worker.js");
}

export default function TripMapCanvas({
  styleUrl = DEFAULT_MAP_STYLE_URL,
  attributions = DEFAULT_ATTRIBUTIONS,
  provinceSlug = "lam-dong",
  items = [],
  selectedStopKey = null,
  pinModeActive = false,
  expanded = false,
  onToggleExpand,
  onTogglePinMode,
  onSelectStop,
  onMapPickCoord,
  onBoundsChange,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const pinModeRef = useRef(pinModeActive);
  const onPickRef = useRef(onMapPickCoord);
  const onBoundsRef = useRef(onBoundsChange);
  const lastFittedSignatureRef = useRef("");
  const [mapError, setMapError] = useState(null);

  pinModeRef.current = pinModeActive;
  onPickRef.current = onMapPickCoord;
  onBoundsRef.current = onBoundsChange;

  // Khởi tạo MapLibre GL JS 1 lần duy nhất
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return undefined;

    if (!maplibregl?.Map) {
      setMapError("Không thể khởi tạo thư viện bản đồ MapLibre GL JS.");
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
        zoom: centerPreset.zoom || 11.8,
        attributionControl: false,
      });
    } catch (err) {
      setMapError(err?.message || "Trình duyệt chưa hỗ trợ WebGL để hiển thị bản đồ vector.");
      return undefined;
    }

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: "Routing by OSRM",
      }),
      "bottom-right",
    );
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const emitBounds = () => {
      if (!onBoundsRef.current) return;
      const b = map.getBounds();
      if (!b) return;
      onBoundsRef.current({
        minLat: b.getSouth(),
        minLng: b.getWest(),
        maxLat: b.getNorth(),
        maxLng: b.getEast(),
      });
    };

    map.on("load", () => {
      emitBounds();
    });
    map.on("moveend", emitBounds);
    map.on("click", (ev) => {
      if (pinModeRef.current && onPickRef.current && ev?.lngLat) {
        onPickRef.current({
          lat: Number(ev.lngLat.lat.toFixed(6)),
          lng: Number(ev.lngLat.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [styleUrl]);

  // Resize map khi mở rộng/thu gọn khung bản đồ
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => map.resize(), 120);
    return () => clearTimeout(t);
  }, [expanded]);

  // Đổi con trỏ khi bật chế độ chấm ghim tùy chỉnh
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const canvas = map.getCanvas();
    if (canvas) {
      canvas.style.cursor = pinModeActive ? "crosshair" : "";
    }
  }, [pinModeActive]);

  // Bay tới trung tâm tỉnh khi chưa có điểm dừng nào
  useEffect(() => {
    const map = mapRef.current;
    if (!map || items.length > 0) return;
    const preset = POPULAR_PROVINCE_CENTERS[provinceSlug];
    if (preset) {
      map.flyTo({ center: [preset.lng, preset.lat], zoom: preset.zoom || 11.5, duration: 600 });
    }
  }, [provinceSlug, items.length]);

  // Cập nhật Markers đánh số 1->2->3->4 & Polyline GeoJSON theo ngày
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // 1. Vẽ lại Markers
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
      el.style.boxShadow = "0 4px 12px rgba(15, 23, 42, 0.28)";
      el.style.cursor = "pointer";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.padding = "0";
      el.textContent = String(seq);

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectStop) onSelectStop(item);
      });

      const marker = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
      markersRef.current.push(marker);
    });

    // 2. Vẽ lại Polyline theo từng ngày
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
            geometry: {
              type: "LineString",
              coordinates: coords,
            },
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
          paint: {
            "line-color": ["get", "color"],
            "line-width": 4,
            "line-opacity": 0.9,
          },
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

    if (map.isStyleLoaded()) {
      updateRouteLayer();
    } else {
      map.once("load", updateRouteLayer);
    }

    // 3. Auto fitBounds khi danh sách tọa độ thay đổi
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
        map.fitBounds(bounds, { padding: 52, maxZoom: 14.5, duration: 600 });
      }
    }
  }, [items, selectedStopKey, onSelectStop]);

  // Focus mượt vào marker khi người dùng chọn thẻ trong timeline
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStopKey) return;
    const found = items.find((x) => x._localKey === selectedStopKey);
    if (found) {
      map.easeTo({
        center: [Number(found.lng), Number(found.lat)],
        zoom: Math.max(map.getZoom(), 13.5),
        duration: 400,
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
            Chạm vào bất kỳ vị trí nào trên bản đồ để thả ghim
          </AppText>
        </View>
      ) : null}

      <View style={styles.floatingControls}>
        <Pressable
          onPress={onTogglePinMode}
          style={({ pressed }) => [
            styles.controlBtn,
            pinModeActive && styles.controlBtnActive,
            pressed && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Chấm ghim tùy chỉnh trên bản đồ"
        >
          <Crosshair size={16} color={pinModeActive ? "#FFFFFF" : colors.inkPrimary} />
          <AppText style={[styles.controlBtnText, pinModeActive && { color: "#FFFFFF" }]}>
            {pinModeActive ? "Đang ghim" : "Ghim tùy chỉnh"}
          </AppText>
        </Pressable>

        {onToggleExpand ? (
          <Pressable
            onPress={onToggleExpand}
            style={({ pressed }) => [styles.iconControlBtn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Thu gọn bản đồ" : "Mở rộng bản đồ"}
          >
            {expanded ? (
              <Minimize2 size={16} color={colors.inkPrimary} />
            ) : (
              <Maximize2 size={16} color={colors.inkPrimary} />
            )}
          </Pressable>
        ) : null}
      </View>

      <View style={styles.attributionChip}>
        <AppText style={styles.attributionText} numberOfLines={1}>
          OpenFreeMap · OpenStreetMap · OSRM
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    position: "relative",
    backgroundColor: "#E2E8F0",
    overflow: "hidden",
  },
  pinBanner: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    right: 52,
    backgroundColor: colors.surfaceObsidian,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  errorBanner: {
    position: "absolute",
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: colors.statusDangerBg,
    borderWidth: 1,
    borderColor: colors.statusDanger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  errorBannerText: {
    color: colors.statusDanger,
    fontSize: 12.5,
    fontWeight: "600",
  },
  pinBannerText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "600",
  },
  floatingControls: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm + 24,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  controlBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: spacing.md,
    minHeight: 38,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  controlBtnActive: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  controlBtnText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.inkPrimary,
  },
  iconControlBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  attributionChip: {
    position: "absolute",
    left: spacing.sm,
    bottom: 6,
    backgroundColor: "rgba(255, 255, 255, 0.88)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  attributionText: {
    fontSize: 10.5,
    color: colors.inkSubtle,
    fontWeight: "500",
  },
});
