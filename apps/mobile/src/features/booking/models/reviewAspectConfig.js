/**
 * Shared aspect configuration synced 100% with Backend config/ai.php and ABSA 4A Production model.
 * Maps each services.type (hotel, homestay, tour, vehicle) to its valid aspects,
 * Vietnamese labels, and natural writing placeholders.
 */

export const SERVICE_TYPE_ASPECT_CONFIG = {
  hotel: {
    mainPlaceholder:
      "Chia sẻ trải nghiệm tổng quan của bạn về kỳ nghỉ tại khách sạn (cảm nhận chung, điều bạn ấn tượng hoặc mong muốn cải thiện)...",
    aspects: [
      {
        key: "FACILITIES_QUALITY",
        label: "Cơ sở vật chất & Phòng",
        placeholder: "VD: Phòng rộng rãi, sạch sẽ, điều hòa mát, hồ bơi đẹp...",
      },
      {
        key: "SERVICE",
        label: "Phục vụ",
        placeholder: "VD: Lễ tân thân thiện, hỗ trợ check-in nhanh, dọn phòng chu đáo...",
      },
      {
        key: "LOCATION",
        label: "Vị trí",
        placeholder: "VD: Gần biển, thuận tiện di chuyển ra trung tâm...",
      },
      {
        key: "PRICES",
        label: "Giá cả",
        placeholder: "VD: Giá hợp lý so với chất lượng, cuối tuần hơi cao...",
      },
      {
        key: "FOOD_EXPERIENCE",
        label: "Ẩm thực & Ăn sáng",
        placeholder: "VD: Buffet sáng đa dạng, món ăn tươi ngon...",
      },
    ],
    labelsMap: {
      FACILITIES_QUALITY: "Cơ sở vật chất & Phòng",
      SERVICE: "Phục vụ",
      LOCATION: "Vị trí",
      PRICES: "Giá cả",
      FOOD_EXPERIENCE: "Ẩm thực & Ăn sáng",
      GENERAL: "Đánh giá chung",
    },
  },
  homestay: {
    mainPlaceholder:
      "Chia sẻ trải nghiệm thực tế của bạn khi lưu trú tại homestay (không khí, sự thoải mái, có muốn quay lại không)...",
    aspects: [
      {
        key: "FACILITIES_QUALITY",
        label: "Không gian & Tiện nghi",
        placeholder: "VD: Decor ấm cúng, sạch sẽ, wifi ổn định, nước nóng tốt...",
      },
      {
        key: "SERVICE",
        label: "Chủ nhà & Phục vụ",
        placeholder: "VD: Chủ nhà dễ thương, nhiệt tình gợi ý chỗ ăn chơi...",
      },
      {
        key: "LOCATION",
        label: "Vị trí & View",
        placeholder: "VD: View đồi thông đẹp, đường vào dễ tìm hay hơi dốc...",
      },
      {
        key: "PRICES",
        label: "Giá cả",
        placeholder: "VD: Giá mềm cho nhóm bạn, tương xứng tiện nghi...",
      },
      {
        key: "FOOD_EXPERIENCE",
        label: "Ẩm thực & Tiện ích bếp",
        placeholder: "VD: Bữa sáng ngon, có sân vườn nướng BBQ đầy đủ dụng cụ...",
      },
    ],
    labelsMap: {
      FACILITIES_QUALITY: "Không gian & Tiện nghi",
      SERVICE: "Chủ nhà & Phục vụ",
      LOCATION: "Vị trí & View",
      PRICES: "Giá cả",
      FOOD_EXPERIENCE: "Ẩm thực & Tiện ích bếp",
      GENERAL: "Đánh giá chung",
    },
  },
  tour: {
    mainPlaceholder:
      "Chia sẻ cảm nhận chung của bạn về chuyến tour (trải nghiệm đáng nhớ, mức độ hài lòng tổng thể)...",
    aspects: [
      {
        key: "FACILITIES_QUALITY",
        label: "Phương tiện & Tổ chức",
        placeholder: "VD: Xe đưa đón đời mới êm ái, sắp xếp đoàn gọn gàng, đúng giờ...",
      },
      {
        key: "SERVICE",
        label: "Hướng dẫn viên & Phục vụ",
        placeholder: "VD: HDV vui tính, am hiểu điểm đến, hỗ trợ chụp ảnh nhiệt tình...",
      },
      {
        key: "LOCATION",
        label: "Điểm đến & Lịch trình",
        placeholder: "VD: Lịch trình hợp lý không bị gấp, cảnh quan đẹp...",
      },
      {
        key: "PRICES",
        label: "Giá cả",
        placeholder: "VD: Giá trọn gói hợp lý, minh bạch không phát sinh phụ phí...",
      },
      {
        key: "FOOD_EXPERIENCE",
        label: "Ẩm thực & Trải nghiệm",
        placeholder: "VD: Bữa trưa hải sản tươi ngon, hoạt động lặn ngắm san hô rất vui...",
      },
    ],
    labelsMap: {
      FACILITIES_QUALITY: "Phương tiện & Tổ chức",
      SERVICE: "Hướng dẫn viên & Phục vụ",
      LOCATION: "Điểm đến & Lịch trình",
      PRICES: "Giá cả",
      FOOD_EXPERIENCE: "Ẩm thực & Trải nghiệm",
      GENERAL: "Đánh giá chung",
    },
  },
  vehicle: {
    mainPlaceholder:
      "Chia sẻ trải nghiệm thuê xe của bạn (cảm nhận chung trong suốt hành trình, có yên tâm sử dụng lại không)...",
    aspects: [
      {
        key: "FACILITIES_QUALITY",
        label: "Chất lượng xe",
        placeholder: "VD: Xe mới chạy êm, phanh ăn, điều hòa mát, nội thất sạch...",
      },
      {
        key: "SERVICE",
        label: "Thái độ & Thủ tục",
        placeholder: "VD: Thủ tục nhận trả xe nhanh gọn, chủ xe / tài xế thân thiện...",
      },
      {
        key: "LOCATION",
        label: "Điểm giao/nhận xe",
        placeholder: "VD: Giao xe tận khách sạn / sân bay đúng giờ, dễ tìm...",
      },
      {
        key: "PRICES",
        label: "Giá thuê",
        placeholder: "VD: Giá thuê minh bạch, hợp lý so với mặt bằng chung...",
      },
    ],
    labelsMap: {
      FACILITIES_QUALITY: "Chất lượng xe",
      SERVICE: "Thái độ & Thủ tục",
      LOCATION: "Điểm giao/nhận xe",
      PRICES: "Giá thuê",
      GENERAL: "Đánh giá chung",
    },
  },
};

export function normalizeServiceType(serviceType) {
  const key = String(serviceType || "hotel")
    .trim()
    .toLowerCase();
  return SERVICE_TYPE_ASPECT_CONFIG[key] ? key : "hotel";
}

export function getReviewConfigForServiceType(serviceType) {
  return SERVICE_TYPE_ASPECT_CONFIG[normalizeServiceType(serviceType)];
}

export function getAspectLabel(aspectKey, serviceType) {
  const config = getReviewConfigForServiceType(serviceType);
  return config.labelsMap[aspectKey] || aspectKey;
}

export function getScoreTone(score) {
  const numeric = Number(score || 0);
  if (numeric >= 4.0) {
    return {
      text: "#047857",
      bg: "#ECFDF5",
      border: "#A7F3D0",
      bar: "#10B981",
      label: "Tích cực",
    };
  }
  if (numeric >= 2.8) {
    return {
      text: "#B45309",
      bg: "#FFFBEB",
      border: "#FDE68A",
      bar: "#F59E0B",
      label: "Trung lập",
    };
  }
  return {
    text: "#BE123C",
    bg: "#FFF1F2",
    border: "#FECDD3",
    bar: "#F43F5E",
    label: "Cần cải thiện",
  };
}
