import { CATEGORY_COLORS } from "../models/tripPlannerModel";

export const POI_ICON_IDS = {
  food: "stb-poi-icon-food",
  cafe: "stb-poi-icon-cafe",
  attraction: "stb-poi-icon-attraction",
  nature: "stb-poi-icon-nature",
  entertainment: "stb-poi-icon-entertainment",
  shopping_nightlife: "stb-poi-icon-shopping_nightlife",
  stay: "stb-poi-icon-stay",
  stb_service: "stb-poi-icon-stb_service",
};

export function resolvePoiIconId(poi) {
  if (poi?.service_id || poi?.poi_category === "stb_service") {
    return POI_ICON_IDS.stb_service;
  }
  return POI_ICON_IDS[poi?.poi_category] || POI_ICON_IDS.attraction;
}

function roundedRectPath(ctx, x, y, w, h, radii) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radii);
    return;
  }
  const r = Array.isArray(radii) ? radii[0] : Number(radii || 0);
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawGlyph(ctx, key, bgColor) {
  ctx.save();
  ctx.strokeStyle = "#FFFFFF";
  ctx.fillStyle = "#FFFFFF";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (key === "food") {
    // Nĩa (trái)
    ctx.beginPath();
    ctx.moveTo(24.5, 20);
    ctx.lineTo(24.5, 28);
    ctx.moveTo(27.5, 20);
    ctx.lineTo(27.5, 28);
    ctx.moveTo(30.5, 20);
    ctx.lineTo(30.5, 28);
    ctx.moveTo(24.5, 28);
    ctx.quadraticCurveTo(27.5, 31.5, 30.5, 28);
    ctx.moveTo(27.5, 30.2);
    ctx.lineTo(27.5, 43);
    ctx.stroke();

    // Dao (phải)
    ctx.beginPath();
    ctx.moveTo(38.5, 20);
    ctx.lineTo(38.5, 43);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(38.5, 20);
    ctx.quadraticCurveTo(43.2, 23, 41.5, 31.5);
    ctx.lineTo(38.5, 31.5);
    ctx.closePath();
    ctx.fill();
  } else if (key === "cafe") {
    // Tách cà phê + quai + đĩa
    roundedRectPath(ctx, 22.5, 26.5, 16, 12.5, [2, 2, 6, 6]);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(39, 32, 4.2, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    // Đĩa lót
    ctx.beginPath();
    ctx.moveTo(21, 42);
    ctx.lineTo(41, 42);
    ctx.stroke();

    // Khói hương cà phê
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(27.5, 22.8);
    ctx.quadraticCurveTo(26.5, 20.5, 28.2, 18.8);
    ctx.moveTo(33.5, 22.8);
    ctx.quadraticCurveTo(32.5, 20.5, 34.2, 18.8);
    ctx.stroke();
  } else if (key === "attraction") {
    // Máy ảnh check-in / tham quan
    roundedRectPath(ctx, 20.5, 24.5, 23, 16.5, 4);
    ctx.fill();

    roundedRectPath(ctx, 26.5, 20.5, 11, 5, 2);
    ctx.fill();

    // Ống kính cùng màu nền + tâm trắng nổi bật
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.arc(32, 32.8, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(32, 32.8, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === "nature") {
    // Cây thông / thiên nhiên
    ctx.beginPath();
    ctx.moveTo(32, 18.5);
    ctx.lineTo(22.5, 31);
    ctx.lineTo(27, 31);
    ctx.lineTo(20.5, 39.5);
    ctx.lineTo(43.5, 39.5);
    ctx.lineTo(37, 31);
    ctx.lineTo(41.5, 31);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(30.2, 39, 3.6, 5.5);
  } else if (key === "entertainment") {
    // Ngôi sao vui chơi giải trí
    ctx.beginPath();
    const spikes = 5;
    const outerR = 12;
    const innerR = 5.4;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const x = 32 + Math.cos(angle) * r;
      const y = 32.5 + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (key === "shopping_nightlife") {
    // Túi mua sắm / chợ đêm / khác
    roundedRectPath(ctx, 22, 26, 20, 16.5, 3.5);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(32, 26, 5.2, Math.PI, 0);
    ctx.stroke();
  } else if (key === "stay") {
    // Biểu tượng giường lưu trú
    ctx.beginPath();
    ctx.moveTo(20, 23);
    ctx.lineTo(20, 41);
    ctx.moveTo(44, 31);
    ctx.lineTo(44, 41);
    ctx.moveTo(20, 36.5);
    ctx.lineTo(44, 36.5);
    ctx.stroke();

    // Gối
    ctx.beginPath();
    ctx.arc(25.8, 30.5, 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Chăn
    roundedRectPath(ctx, 30.5, 28.5, 12.5, 6.2, [4, 4, 0, 0]);
    ctx.fill();
  } else {
    // stb_service: Huy hiệu ngôi sao nổi bật cho dịch vụ đặt ngay STB
    ctx.beginPath();
    const spikes = 5;
    const outerR = 13;
    const innerR = 6;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const x = 32 + Math.cos(angle) * r;
      const y = 32 + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function renderCategoryBadgeImageData(key, bgColor, isStb = false) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = isStb ? 25.5 : 22.5;

  // Đổ bóng mềm để nổi bật trên nền bản đồ sáng
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.restore();

  // Viền trắng sắc nét
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = isStb ? 4.2 : 3.6;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Viền nhấn vàng nhẹ cho dịch vụ đặt ngay STB
  if (isStb) {
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3.6, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(254, 240, 138, 0.85)";
    ctx.stroke();
  }

  drawGlyph(ctx, key, bgColor);

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Đăng ký trọn bộ 8 icon phân loại (Retina 2x) trực tiếp vào MapLibre WebGL sprite atlas.
 */
export function registerMapCategoryIcons(map) {
  if (!map || typeof document === "undefined") return;

  Object.entries(POI_ICON_IDS).forEach(([key, iconId]) => {
    if (map.hasImage(iconId)) return;
    const isStb = key === "stb_service";
    const bgColor = CATEGORY_COLORS[key] || "#0284C7";
    const imgData = renderCategoryBadgeImageData(key, bgColor, isStb);
    if (imgData) {
      map.addImage(iconId, imgData, { pixelRatio: 2 });
    }
  });
}
