import { colors } from "../../../theme/tokens";

export const DEFAULT_MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

export const DEFAULT_ATTRIBUTIONS = [
  "OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors",
  "Routing by OSRM (Project OSRM)",
];

export const DAY_ROUTE_COLORS = [
  colors.brandPrimary, // Ngày 1: Sky Blue
  colors.secondaryLagoon, // Ngày 2: Lagoon Teal
  colors.secondaryWarm, // Ngày 3: Sunset Orange
  "#7C3AED", // Ngày 4: Violet
  colors.statusDanger, // Ngày 5: Rose
  "#0F766E", // Ngày 6: Deep Teal
  "#B45309", // Ngày 7: Amber
];

export const CATEGORY_LABELS = {
  food: "Ăn uống",
  cafe: "Cà phê",
  attraction: "Điểm đến",
  nature: "Thiên nhiên",
  entertainment: "Vui chơi",
  shopping_nightlife: "Khác",
  stay: "Lưu trú",
  stb_service: "Dịch vụ đặt ngay",
};

export const CATEGORY_COLORS = {
  food: "#EA580C",
  cafe: "#92400E",
  attraction: "#0284C7",
  nature: "#0D9488",
  entertainment: "#7C3AED",
  shopping_nightlife: "#DB2777",
  stay: "#475569",
  stb_service: "#F97316",
};

export const SMART_PLACE_GROUPS = [
  { key: "", label: "Tất cả" },
  { key: "destination", label: "Điểm đến" },
  { key: "food", label: "Ăn uống" },
  { key: "cafe", label: "Cà phê" },
  { key: "other", label: "Khác" },
  { key: "stay", label: "Lưu trú & STB" },
];

export const GROUP_TYPE_OPTIONS = [
  { key: "solo", label: "Đi một mình", defaultCount: 1 },
  { key: "couple", label: "Cặp đôi", defaultCount: 2 },
  { key: "friends", label: "Nhóm bạn", defaultCount: 4 },
  { key: "family", label: "Gia đình", defaultCount: 4 },
  { key: "company", label: "Công ty / Đoàn", defaultCount: 8 },
];

export const EXPENSE_CATEGORIES = [
  { key: "food", label: "Ăn uống", color: "#EA580C" },
  { key: "stay", label: "Lưu trú", color: "#0284C7" },
  { key: "transport", label: "Di chuyển", color: "#0D9488" },
  { key: "ticket", label: "Vé tham quan", color: "#7C3AED" },
  { key: "shopping", label: "Mua sắm", color: "#DB2777" },
  { key: "other", label: "Khác", color: "#64748B" },
];

export const MEMBER_CHART_COLORS = [
  "#0284C7",
  "#F97316",
  "#0D9488",
  "#7C3AED",
  "#DB2777",
  "#D97706",
  "#059669",
  "#475569",
];

export const SLOT_LABELS = {
  morning: "Sáng",
  lunch: "Trưa",
  afternoon: "Chiều",
  dinner: "Tối",
  evening: "Đêm",
  stay: "Lưu trú",
};

export const PRICE_SOURCE_LABELS = {
  official_stb: { label: "Giá niêm yết", tone: "warm" },
  osm_fee: { label: "Giá công khai", tone: "success" },
  curated_flagship_2026: { label: "Giá vé tham khảo", tone: "success" },
  ai_estimated: { label: "Mức giá dự tính", tone: "neutral" },
  model_predicted: { label: "Mức giá dự tính", tone: "neutral" },
  user_custom: { label: "Tự nhập", tone: "brand" },
};

export const QUICK_AI_PROMPTS = [
  "Mình muốn tạo lịch trình 1 tuần cho nhóm bạn 6 người, 3 ngày đi Đà Nẵng và 3 ngày đi Huế. Tổng chi phí dự tính là 10tr",
  "Đi Đà Lạt 3 ngày 2 đêm cho 2 người, ngân sách 5 triệu, thích săn mây và quán cà phê yên tĩnh",
  "Đi Phú Quốc 3 ngày 2 đêm cùng gia đình 4 người, ngân sách 14 triệu, tắm biển và ăn hải sản, mỗi ngày 4 điểm",
  "Lên Sa Pa 2 ngày 1 đêm 2 người ngân sách 4 triệu, ngắm núi săn mây và thưởng thức đặc sản Tây Bắc",
];

export const POPULAR_PROVINCE_CENTERS = {
  "lam-dong": {
    lat: 11.9404,
    lng: 108.4583,
    zoom: 12.2,
    name: "Lâm Đồng (Đà Lạt · Mũi Né)",
    hub: "da-lat",
  },
  "da-nang": {
    lat: 16.0544,
    lng: 108.2022,
    zoom: 11.8,
    name: "Đà Nẵng (Hội An · Bà Nà)",
    hub: "da-nang",
  },
  "an-giang": {
    lat: 10.227,
    lng: 103.963,
    zoom: 11.2,
    name: "An Giang (Phú Quốc)",
    hub: "phu-quoc",
  },
  "khanh-hoa": {
    lat: 12.2388,
    lng: 109.1967,
    zoom: 12.0,
    name: "Khánh Hòa (Nha Trang · Vĩnh Hy)",
    hub: "nha-trang",
  },
  "ha-noi": { lat: 21.0285, lng: 105.8542, zoom: 12.2, name: "Hà Nội", hub: "ha-noi" },
  "tp-ho-chi-minh": {
    lat: 10.7769,
    lng: 106.7009,
    zoom: 12.0,
    name: "TP. Hồ Chí Minh (Vũng Tàu · Côn Đảo)",
    hub: "tp-ho-chi-minh",
  },
  hue: { lat: 16.4637, lng: 107.5909, zoom: 12.2, name: "Huế", hub: "hue" },
  "lao-cai": { lat: 22.3364, lng: 103.8438, zoom: 12.4, name: "Lào Cai (Sa Pa)", hub: "sa-pa" },
  "ninh-binh": {
    lat: 20.2506,
    lng: 105.9745,
    zoom: 11.8,
    name: "Ninh Bình (Tràng An)",
    hub: "ninh-binh",
  },
  "quang-ninh": {
    lat: 20.9599,
    lng: 107.0425,
    zoom: 11.4,
    name: "Quảng Ninh (Hạ Long)",
    hub: "vinh-ha-long",
  },
  "gia-lai": {
    lat: 13.783,
    lng: 109.2197,
    zoom: 11.6,
    name: "Gia Lai (Quy Nhơn · Kỳ Co)",
    hub: "quy-nhon-ky-co",
  },
  "can-tho": { lat: 10.0452, lng: 105.7469, zoom: 12.2, name: "Cần Thơ", hub: "can-tho" },
  "hai-phong": {
    lat: 20.7278,
    lng: 107.0482,
    zoom: 11.6,
    name: "Hải Phòng (Cát Bà)",
    hub: "cat-ba",
  },
  "quang-tri": {
    lat: 17.5906,
    lng: 106.2833,
    zoom: 11.4,
    name: "Quảng Trị (Phong Nha)",
    hub: "phong-nha-ke-bang",
  },
  "quang-ngai": {
    lat: 14.596,
    lng: 108.295,
    zoom: 11.5,
    name: "Quảng Ngãi (Măng Đen · Lý Sơn)",
    hub: "mang-den",
  },
  "dak-lak": {
    lat: 12.6667,
    lng: 108.05,
    zoom: 11.6,
    name: "Đắk Lắk (Buôn Ma Thuột · Tuy Hòa)",
    hub: "buon-ma-thuot",
  },
};

export const FALLBACK_DESTINATIONS = [
  {
    slug: "da-lat",
    name: "Đà Lạt",
    type: "hub",
    province_slug: "lam-dong",
    province_name: "Tỉnh Lâm Đồng",
    hub_slug: "da-lat",
    subtitle: "Thuộc Tỉnh Lâm Đồng",
    lat: 11.9404,
    lng: 108.4583,
  },
  {
    slug: "da-nang",
    name: "Thành phố Đà Nẵng",
    type: "province",
    province_slug: "da-nang",
    province_name: "Thành phố Đà Nẵng",
    hub_slug: null,
    subtitle: "Tỉnh / Thành phố",
    lat: 16.0544,
    lng: 108.2022,
  },
  {
    slug: "hoi-an",
    name: "Hội An",
    type: "hub",
    province_slug: "da-nang",
    province_name: "Thành phố Đà Nẵng",
    hub_slug: "hoi-an",
    subtitle: "Thuộc Thành phố Đà Nẵng",
    lat: 15.8801,
    lng: 108.338,
  },
  {
    slug: "hue",
    name: "Thành phố Huế",
    type: "province",
    province_slug: "hue",
    province_name: "Thành phố Huế",
    hub_slug: null,
    subtitle: "Tỉnh / Thành phố",
    lat: 16.4637,
    lng: 107.5909,
  },
  {
    slug: "phu-quoc",
    name: "Phú Quốc",
    type: "hub",
    province_slug: "an-giang",
    province_name: "Tỉnh An Giang",
    hub_slug: "phu-quoc",
    subtitle: "Thuộc Tỉnh An Giang",
    lat: 10.227,
    lng: 103.963,
  },
  {
    slug: "nha-trang",
    name: "Nha Trang",
    type: "hub",
    province_slug: "khanh-hoa",
    province_name: "Tỉnh Khánh Hòa",
    hub_slug: "nha-trang",
    subtitle: "Thuộc Tỉnh Khánh Hòa",
    lat: 12.2388,
    lng: 109.1967,
  },
  {
    slug: "sa-pa",
    name: "Sa Pa",
    type: "hub",
    province_slug: "lao-cai",
    province_name: "Tỉnh Lào Cai",
    hub_slug: "sa-pa",
    subtitle: "Thuộc Tỉnh Lào Cai",
    lat: 22.3364,
    lng: 103.8438,
  },
  {
    slug: "ha-noi",
    name: "Thành phố Hà Nội",
    type: "province",
    province_slug: "ha-noi",
    province_name: "Thành phố Hà Nội",
    hub_slug: null,
    subtitle: "Tỉnh / Thành phố",
    lat: 21.0285,
    lng: 105.8542,
  },
  {
    slug: "tp-ho-chi-minh",
    name: "Thành phố Hồ Chí Minh",
    type: "province",
    province_slug: "tp-ho-chi-minh",
    province_name: "Thành phố Hồ Chí Minh",
    hub_slug: null,
    subtitle: "Tỉnh / Thành phố",
    lat: 10.7769,
    lng: 106.7009,
  },
  {
    slug: "vung-tau",
    name: "Vũng Tàu",
    type: "hub",
    province_slug: "tp-ho-chi-minh",
    province_name: "Thành phố Hồ Chí Minh",
    hub_slug: "vung-tau",
    subtitle: "Thuộc Thành phố Hồ Chí Minh",
    lat: 10.346,
    lng: 107.0843,
  },
];

export function stripVnAccents(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function getDayColor(dayNumber) {
  const idx = Math.max(0, Number(dayNumber || 1) - 1) % DAY_ROUTE_COLORS.length;
  return DAY_ROUTE_COLORS[idx];
}

export function parseVndDigits(raw) {
  const digits = String(raw || "").replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

export function formatBudgetInput(raw) {
  const n = parseVndDigits(raw);
  if (!n) return "";
  return n.toLocaleString("vi-VN");
}

export function formatVndWords(amount) {
  const n = Math.round(Number(amount || 0));
  if (!Number.isFinite(n) || n <= 0) return "0 đồng";
  if (n >= 1_000_000) {
    const tr = n / 1_000_000;
    const formatted = Number.isInteger(tr)
      ? String(tr)
      : tr
          .toFixed(2)
          .replace(/\.?0+$/, "")
          .replace(".", ",");
    return `${formatted} triệu đồng`;
  }
  if (n >= 1_000) {
    const k = Math.round(n / 1_000);
    return `${k.toLocaleString("vi-VN")} nghìn đồng`;
  }
  return `${n.toLocaleString("vi-VN")} đồng`;
}

export function formatVnd(amount) {
  const n = Math.round(Number(amount || 0));
  if (!Number.isFinite(n) || n <= 0) return "Miễn phí";
  return `${n.toLocaleString("vi-VN")} ₫`;
}

export function formatVndAlways(amount) {
  const n = Math.round(Number(amount || 0));
  if (!Number.isFinite(n)) return "0 ₫";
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

export function toIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoToDate(isoDate) {
  if (!isoDate) return null;
  const parts = String(isoDate).split("-").map(Number);
  if (parts.length !== 3 || parts.some((x) => !Number.isFinite(x))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function addDaysIso(isoDate, deltaDays) {
  const dt = parseIsoToDate(isoDate);
  if (!dt) return null;
  dt.setDate(dt.getDate() + Number(deltaDays || 0));
  return toIsoDate(dt);
}

export function diffDaysInclusive(startIso, endIso) {
  const d1 = parseIsoToDate(startIso);
  const d2 = parseIsoToDate(endIso);
  if (!d1 || !d2) return 1;
  const diff = Math.round((d2 - d1) / 86400000) + 1;
  return Math.max(1, Math.min(14, diff));
}

export function formatDateShortVi(isoDate) {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDayLabelWithDate(startIso, dayNumber) {
  const targetIso = startIso ? addDaysIso(startIso, Number(dayNumber || 1) - 1) : null;
  if (!targetIso) return `Ngày ${dayNumber}`;
  const parts = targetIso.split("-");
  return `Ngày ${dayNumber} · ${parts[2]}/${parts[1]}`;
}

export function formatDateRangeVi(startIso, endIso, daysCount = 1) {
  if (!startIso) return `${daysCount} ngày`;
  const effEnd = endIso || addDaysIso(startIso, Math.max(0, Number(daysCount || 1) - 1));
  return `${formatDateShortVi(startIso)} – ${formatDateShortVi(effEnd)}`;
}

/**
 * Thời lượng mặc định thông minh theo danh mục địa điểm:
 * - Điểm đến (attraction/nature/entertainment): 100 phút
 * - Ăn uống (food): 60 phút
 * - Cà phê (cafe): 100 phút
 * - Lưu trú (stay): 60 phút
 * - Khác: 90 phút
 */
export function getSmartDefaultDuration(poiCategory, timeSlot = "") {
  if (timeSlot === "stay" || poiCategory === "stay") return 60;
  if (poiCategory === "food") return 60;
  if (poiCategory === "cafe") return 100;
  if (["attraction", "nature", "entertainment"].includes(poiCategory)) return 100;
  return 90;
}

export function parseTimeToMinutes(hhmm, fallbackMin = 8 * 60) {
  const m = String(hhmm || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMin;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

export function formatMinutesToTime(totalMinutes) {
  const norm = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Tính trượt giờ thông minh cho toàn bộ lịch trình theo từng ngày:
 * - Điểm đầu tiên mỗi ngày luôn bắt đầu bằng giờ xuất phát của ngày (mặc định 08:00).
 * - Các điểm sau = Giờ kết thúc điểm trước + Thời gian di chuyển giữa 2 điểm.
 * - Nếu người dùng chủ động sửa mốc giờ 1 điểm ở giữa (`_pinnedStartTime = true`), giữ mốc đó và trượt tiếp các điểm sau nó.
 */
export function recalculateDaySchedule(items = [], dayStartTimes = {}) {
  const indexed = reindexItemsByDay(items);
  const byDay = new Map();
  for (const it of indexed) {
    const d = Number(it.day_number || 1);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(it);
  }

  const out = [];
  const sortedDays = Array.from(byDay.keys()).sort((a, b) => a - b);
  for (const d of sortedDays) {
    const arr = byDay.get(d);
    const startStr = dayStartTimes[String(d)] || dayStartTimes[d] || "08:00";
    let cursorMin = parseTimeToMinutes(startStr, 8 * 60);

    arr.forEach((it, idx) => {
      const dur = Math.max(
        15,
        Number(it.duration_min || getSmartDefaultDuration(it.poi_category, it.time_slot)),
      );
      const isStay = it.time_slot === "stay" || it.poi_category === "stay";

      if (idx === 0) {
        const startMin = parseTimeToMinutes(startStr, 8 * 60);
        out.push({
          ...it,
          start_time: formatMinutesToTime(startMin),
          duration_min: dur,
        });
        cursorMin = startMin + dur;
      } else if (isStay && idx === arr.length - 1) {
        const stayStart = Math.max(
          cursorMin + Math.max(0, Number(it.travel_minutes_from_prev || 0)),
          21 * 60,
        );
        out.push({
          ...it,
          start_time:
            it._pinnedStartTime && it.start_time ? it.start_time : formatMinutesToTime(stayStart),
          duration_min: dur,
        });
        cursorMin = stayStart + dur;
      } else {
        const travel = Math.max(0, Number(it.travel_minutes_from_prev || 0));
        let startMin = cursorMin + travel;
        if (it._pinnedStartTime && it.start_time) {
          startMin = parseTimeToMinutes(it.start_time, startMin);
        }
        out.push({
          ...it,
          start_time: formatMinutesToTime(startMin),
          duration_min: dur,
        });
        cursorMin = startMin + dur;
      }
    });
  }

  return out;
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
    if (item.service_id) stbCount += 1;
  }

  return {
    totalEstimatedCostVnd: Math.round(totalCost),
    totalDistanceKm: Math.round(totalKm * 100) / 100,
    totalTravelMinutes: Math.round(totalTravelMin),
    stbCount,
  };
}

export function normalizeItemFromPoi(poi, dayNumber, sortOrder, timeSlot = "morning") {
  const cat = poi.poi_category || "attraction";
  return {
    _localKey: `poi-${poi.id || poi.external_id || Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    id: null,
    day_number: dayNumber,
    sort_order: sortOrder,
    time_slot: timeSlot,
    start_time: "08:00",
    duration_min: getSmartDefaultDuration(cat, timeSlot),
    poi_id: poi.id || poi.poi_id || null,
    service_id: poi.service_id || null,
    external_id: poi.external_id || null,
    custom_name: poi.name || poi.custom_name || "Địa điểm",
    address: poi.address || null,
    lat: Number(poi.lat),
    lng: Number(poi.lng),
    poi_category: cat,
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
    end_date: draft.end_date || null,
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
