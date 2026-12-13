import { colors } from "../../../theme/tokens";

export const DEFAULT_MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export const DEFAULT_ATTRIBUTIONS = [
  "OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors",
  "Routing by OSRM (Project OSRM)",
];

export const DAY_ROUTE_COLORS = [
  colors.brandPrimary, // Day 1: Sky Blue
  colors.secondaryLagoon, // Day 2: Lagoon Teal
  colors.secondaryWarm, // Day 3: Sunset Orange
  "#7C3AED", // Day 4: Violet
  colors.statusDanger, // Day 5: Rose
  "#0F766E", // Day 6: Deep Teal
  "#B45309", // Day 7: Amber
];

export const CATEGORY_LABELS = {
  food: "Ẩm thực",
  cafe: "Cafe & Trà",
  attraction: "Tham quan",
  nature: "Thiên nhiên",
  entertainment: "Vui chơi",
  shopping_nightlife: "Chợ đêm",
  stay: "Lưu trú",
  stb_service: "Dịch vụ STB",
};

export const SLOT_LABELS = {
  morning: "Sáng",
  lunch: "Trưa",
  afternoon: "Chiều",
  dinner: "Tối",
  evening: "Đêm",
  stay: "Lưu trú",
};

export const PRICE_SOURCE_LABELS = {
  official_stb: { label: "Giá niêm yết STB", tone: "warm" },
  osm_fee: { label: "Giá vé niêm yết", tone: "success" },
  curated_flagship_2026: { label: "Giá vé tham khảo chuẩn", tone: "success" },
  ai_estimated: { label: "Giá tham khảo (AI)", tone: "neutral" },
  model_predicted: { label: "Giá tham khảo (AI)", tone: "neutral" },
  user_custom: { label: "Tự nhập", tone: "brand" },
};

export const QUICK_AI_PROMPTS = [
  "Đi Đà Lạt 3 ngày 2 đêm 5 triệu 2 người thích săn mây, cafe chill, tránh đông đúc",
  "Phú Quốc 3n2d gia đình 4 người 15tr thích biển đảo hải sản, mỗi ngày tối đa 4 điểm, tránh bar đêm",
  "Đà Nẵng Hội An 3 ngày 2 đêm nhóm 4 bạn 10 triệu thích ẩm thực biển và chợ đêm",
  "Lên Sa Pa 2n1d 2 người 4 triệu săn mây thiên nhiên, ăn đặc sản Tây Bắc tiết kiệm",
];

export const POPULAR_PROVINCE_CENTERS = {
  "lam-dong": { lat: 11.9404, lng: 108.4583, zoom: 12.2, name: "Tỉnh Lâm Đồng", hub: "da-lat" },
  "da-nang": { lat: 16.0544, lng: 108.2022, zoom: 11.8, name: "Thành phố Đà Nẵng", hub: "da-nang" },
  "an-giang": { lat: 10.227, lng: 103.963, zoom: 11.2, name: "Tỉnh An Giang", hub: "phu-quoc" },
  "khanh-hoa": {
    lat: 12.2388,
    lng: 109.1967,
    zoom: 12.0,
    name: "Tỉnh Khánh Hòa",
    hub: "nha-trang",
  },
  "ha-noi": { lat: 21.0285, lng: 105.8542, zoom: 12.2, name: "Thành phố Hà Nội", hub: "ha-noi" },
  "tp-ho-chi-minh": {
    lat: 10.7769,
    lng: 106.7009,
    zoom: 12.0,
    name: "Thành phố Hồ Chí Minh",
    hub: "tp-ho-chi-minh",
  },
  hue: { lat: 16.4637, lng: 107.5909, zoom: 12.2, name: "Thành phố Huế", hub: "hue" },
  "lao-cai": { lat: 22.3364, lng: 103.8438, zoom: 12.4, name: "Tỉnh Lào Cai", hub: "sa-pa" },
  "ninh-binh": {
    lat: 20.2506,
    lng: 105.9745,
    zoom: 11.8,
    name: "Tỉnh Ninh Bình",
    hub: "ninh-binh",
  },
  "quang-ninh": {
    lat: 20.9599,
    lng: 107.0425,
    zoom: 11.4,
    name: "Tỉnh Quảng Ninh",
    hub: "vinh-ha-long",
  },
  "gia-lai": {
    lat: 13.783,
    lng: 109.2197,
    zoom: 11.6,
    name: "Tỉnh Gia Lai",
    hub: "quy-nhon-ky-co",
  },
  "can-tho": { lat: 10.0452, lng: 105.7469, zoom: 12.2, name: "Thành phố Cần Thơ", hub: "can-tho" },
};

export function getDayColor(dayNumber) {
  const idx = Math.max(0, Number(dayNumber || 1) - 1) % DAY_ROUTE_COLORS.length;
  return DAY_ROUTE_COLORS[idx];
}

export function formatVnd(amount) {
  const n = Math.round(Number(amount || 0));
  if (!Number.isFinite(n) || n <= 0) return "Miễn phí";
  return `${n.toLocaleString("vi-VN")} ₫`;
}

export function formatVndShort(amount) {
  const n = Number(amount || 0);
  if (!Number.isFinite(n) || n <= 0) return "0 đ";
  if (n >= 1_000_000) {
    const tr = n / 1_000_000;
    return `${tr % 1 === 0 ? tr.toFixed(0) : tr.toFixed(1)} tr`;
  }
  if (n >= 1_000) {
    return `${Math.round(n / 1_000)}k`;
  }
  return `${Math.round(n)} đ`;
}

export function formatDurationMinutes(minutes) {
  const m = Math.round(Number(minutes || 0));
  if (!Number.isFinite(m) || m <= 0) return "0 phút";
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}g ${rem}p` : `${h} giờ`;
}

export function createEmptyDraft(provinceSlug = "lam-dong") {
  const preset = POPULAR_PROVINCE_CENTERS[provinceSlug] || POPULAR_PROVINCE_CENTERS["lam-dong"];
  return {
    id: null,
    title: `Lịch trình ${preset.name.replace(/^(Thành phố |Tỉnh )/, "")} 2N1Đ`,
    province_slug: provinceSlug,
    province_name: preset.name,
    hub_slug: preset.hub || null,
    days_count: 2,
    travelers_count: 2,
    group_type: "friends",
    budget_vnd: 5000000,
    pace: "moderate",
    preferences: { vibe_tags: ["food_local", "cafe_chill"], avoid_tags: [] },
    origin_mode: "manual",
    ai_prompt: "",
    is_public: false,
    shared_post_id: null,
    items: [],
  };
}

export function computeTripTotals(items = [], travelersCount = 2) {
  const trav = Math.max(1, Number(travelersCount || 1));
  let totalCost = 0;
  let totalKm = 0;
  let totalTravelMin = 0;
  let stbCount = 0;

  for (const item of items) {
    const cost = Math.max(0, Number(item.estimated_cost_vnd || 0));
    if (item.time_slot === "stay" || item.poi_category === "stay") {
      totalCost += cost;
    } else {
      totalCost += cost * trav;
    }
    totalKm += Number(item.distance_from_prev_km || 0);
    totalTravelMin += Number(item.travel_minutes_from_prev || 0);
    if (item.service_id) {
      stbCount += 1;
    }
  }

  return {
    totalEstimatedCostVnd: Math.round(totalCost),
    totalDistanceKm: Math.round(totalKm * 100) / 100,
    totalTravelMinutes: Math.round(totalTravelMin),
    stbCount,
  };
}

export function normalizeItemFromPoi(poi, dayNumber, sortOrder, timeSlot = "morning") {
  return {
    _localKey: `poi-${poi.id || poi.external_id || Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    id: null,
    day_number: dayNumber,
    sort_order: sortOrder,
    time_slot: timeSlot,
    start_time:
      timeSlot === "lunch"
        ? "12:00"
        : timeSlot === "dinner"
          ? "18:30"
          : timeSlot === "afternoon"
            ? "14:00"
            : "08:30",
    duration_min: Number(poi.estimated_duration_min || poi.duration_min || 60),
    poi_id: poi.id || poi.poi_id || null,
    service_id: poi.service_id || null,
    external_id: poi.external_id || null,
    custom_name: poi.name || poi.custom_name || "Địa điểm",
    address: poi.address || null,
    lat: Number(poi.lat),
    lng: Number(poi.lng),
    poi_category: poi.poi_category || "attraction",
    price_source: poi.price_source || "ai_estimated",
    estimated_cost_vnd: Math.max(0, Number(poi.estimated_cost_vnd || 0)),
    estimated_cost_low_vnd: poi.estimated_cost_low_vnd ?? null,
    estimated_cost_high_vnd: poi.estimated_cost_high_vnd ?? null,
    image_url: poi.image_url || null,
    notes: poi.notes || null,
    distance_from_prev_km: 0,
    travel_minutes_from_prev: 0,
    route_geometry: null,
    route_source: "none",
    ai_reason: poi.ai_reason || null,
    is_bookable_stb: Boolean(poi.service_id),
  };
}

export function reindexItemsByDay(items = []) {
  const byDay = new Map();
  for (const item of items) {
    const d = Math.max(1, Number(item.day_number || 1));
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(item);
  }
  const sortedDays = Array.from(byDay.keys()).sort((a, b) => a - b);
  const out = [];
  for (const d of sortedDays) {
    const arr = byDay.get(d);
    arr.forEach((it, idx) => {
      out.push({
        ...it,
        _localKey: it._localKey || `item-${it.id || d}-${idx}`,
        day_number: d,
        sort_order: idx + 1,
      });
    });
  }
  return out;
}

export function buildSavePayload(draft) {
  const cleanItems = reindexItemsByDay(draft.items || []).map((it) => ({
    day_number: Number(it.day_number),
    sort_order: Number(it.sort_order),
    time_slot: it.time_slot || "morning",
    start_time: it.start_time || null,
    duration_min: Math.max(15, Number(it.duration_min || 60)),
    poi_id: it.poi_id || null,
    service_id: it.service_id || null,
    external_id: it.external_id || null,
    custom_name: it.custom_name || "Địa điểm",
    address: it.address || null,
    lat: Number(it.lat),
    lng: Number(it.lng),
    poi_category: it.poi_category || "attraction",
    price_source: it.price_source || "user_custom",
    estimated_cost_vnd: Math.max(0, Math.round(Number(it.estimated_cost_vnd || 0))),
    estimated_cost_low_vnd: it.estimated_cost_low_vnd ?? null,
    estimated_cost_high_vnd: it.estimated_cost_high_vnd ?? null,
    image_url: it.image_url || null,
    notes: it.notes || null,
    ai_reason: it.ai_reason || null,
  }));

  return {
    title: String(draft.title || "Lịch trình du lịch Việt Nam").trim(),
    province_slug: draft.province_slug || "lam-dong",
    province_name: draft.province_name || "Tỉnh Lâm Đồng",
    hub_slug: draft.hub_slug || null,
    start_date: draft.start_date || null,
    days_count: Math.max(1, Number(draft.days_count || 2)),
    travelers_count: Math.max(1, Number(draft.travelers_count || 2)),
    group_type: draft.group_type || "friends",
    budget_vnd: draft.budget_vnd ? Math.round(Number(draft.budget_vnd)) : null,
    pace: draft.pace || "moderate",
    preferences: draft.preferences || {},
    origin_mode: draft.origin_mode || "manual",
    ai_prompt: draft.ai_prompt || null,
    items: cleanItems,
  };
}
