import re
from typing import Any

from app.trip_nlu import vn_unaccent

# Các từ viết tắt quá ngắn dễ trùng từ thông thường nên chỉ khớp khi đứng độc lập rõ ràng
SHORT_AMBIGUOUS_ALIASES = {"hn", "sg", "dn", "dl", "pq", "nt"}


def parse_total_days_with_week(text: str, fallback: int | None = None) -> int | None:
    s = vn_unaccent(str(text or "")).lower()
    if re.search(r"\b(?:1|mot)\s*tuan\b", s):
        return 7
    if re.search(r"\b(?:2|hai)\s*tuan\b", s):
        return 14
    m = re.search(r"\b(\d+)\s*(?:n\d*d|ngay)\b", s)
    if m:
        return max(1, min(14, int(m.group(1))))
    return fallback


def extract_multi_legs(
    raw_prompt: str,
    alias_to_geo: dict[str, tuple[str, str | None]],
    province_names: dict[str, str],
    total_days_hint: int | None = None,
) -> list[dict[str, Any]]:
    """
    Phân tách câu yêu cầu tiếng Việt có nhiều điểm đến thành danh sách chặng (legs):
    Ví dụ:
      - "1 tuần cho nhóm bạn 6 người, 3 ngày đi Đà Nẵng và 3 ngày đi Huế, tổng chi phí 10tr"
        -> [ {da-nang, 3 ngày}, {hue, 3 ngày} ]
      - "Đi Đà Lạt 2 ngày rồi sang Nha Trang 2 ngày"
        -> [ {lam-dong/da-lat, 2 ngày}, {khanh-hoa/nha-trang, 2 ngày} ]
      - "5 ngày đi Đà Nẵng, Hội An và Huế"
        -> [ {da-nang/da-nang, 2 ngày}, {da-nang/hoi-an, 1 ngày}, {hue/hue, 2 ngày} ]
    Trả về [] nếu chỉ có 0 hoặc 1 điểm đến (để luồng đơn điểm chạy như bình thường).
    """
    if not raw_prompt or not raw_prompt.strip():
        return []

    norm = vn_unaccent(raw_prompt).lower()
    norm = re.sub(r"[^\w\s]", " ", norm)
    norm = re.sub(r"\s+", " ", norm).strip()
    if not norm:
        return []

    # Tìm tất cả địa danh xuất hiện trong câu theo thứ tự xuất hiện (ưu tiên khớp cụm dài nhất trước, không chồng lấp)
    candidates: list[tuple[int, int, str, str, str | None]] = []
    aliases_sorted = sorted(alias_to_geo.keys(), key=len, reverse=True)
    occupied: list[tuple[int, int]] = []

    for alias in aliases_sorted:
        if len(alias) <= 2 and alias in SHORT_AMBIGUOUS_ALIASES:
            continue
        pattern = re.compile(rf"(?<!\w){re.escape(alias)}(?!\w)")
        for m in pattern.finditer(norm):
            start, end = m.start(), m.end()
            if any(not (end <= s or start >= e) for s, e in occupied):
                continue
            prov, hub = alias_to_geo[alias]
            occupied.append((start, end))
            candidates.append((start, end, alias, prov, hub))

    if len(candidates) < 2:
        return []

    candidates.sort(key=lambda x: x[0])

    # Rút trích số ngày đi kèm ngay trước hoặc ngay sau từng địa danh
    raw_legs: list[dict[str, Any]] = []
    for idx, (start, end, alias, prov, hub) in enumerate(candidates):
        prev_end = candidates[idx - 1][1] if idx > 0 else 0
        next_start = candidates[idx + 1][0] if idx + 1 < len(candidates) else len(norm)

        before_slice = norm[max(prev_end, start - 32) : start].strip()
        after_slice = norm[end : min(next_start, end + 24)].strip()

        leg_days: int | None = None
        # Mẫu trước địa danh: "3 ngay di", "3 ngay o", "2n1d tai", "3 ngay"
        m_before = re.search(
            r"(\d+)\s*(?:n\d*d|ngay)(?:\s+\d+\s*dem)?(?:\s+(?:di|o|tai|den|ghe|kham\s+pha|tham\s+quan|choi))?\s*$",
            before_slice,
        )
        if m_before:
            leg_days = int(m_before.group(1))
        else:
            # Mẫu sau địa danh: "da lat 2 ngay", "hue 3n2d", "nha trang khoang 2 ngay"
            m_after = re.search(r"^(?:khoang|tam)?\s*(\d+)\s*(?:n\d*d|ngay)\b", after_slice)
            if m_after:
                leg_days = int(m_after.group(1))

        raw_legs.append(
            {
                "province_slug": prov,
                "province_name": province_names.get(prov, prov),
                "hub_slug": hub,
                "alias": alias,
                "days_count": max(1, min(7, leg_days)) if leg_days is not None else None,
            }
        )

    # Gộp trùng cùng 1 (province_slug, hub_slug) hoặc tỉnh + hub con kề nhau (vd: "Lâm Đồng Đà Lạt")
    deduped: list[dict[str, Any]] = []
    for leg in raw_legs:
        if deduped:
            prev = deduped[-1]
            same_pair = (
                prev["province_slug"] == leg["province_slug"]
                and (
                    prev["hub_slug"] == leg["hub_slug"]
                    or prev["hub_slug"] is None
                    or leg["hub_slug"] is None
                )
            )
            if same_pair:
                if prev["hub_slug"] is None and leg["hub_slug"] is not None:
                    prev["hub_slug"] = leg["hub_slug"]
                if prev["days_count"] is None and leg["days_count"] is not None:
                    prev["days_count"] = leg["days_count"]
                continue
        deduped.append(leg)

    # Giữ tối đa 4 chặng và chỉ kích hoạt đa chặng nếu thực sự có >= 2 điểm khác nhau
    deduped = deduped[:4]
    if len(deduped) < 2:
        return []

    explicit_sum = sum(int(x["days_count"]) for x in deduped if x["days_count"] is not None)
    missing_indices = [i for i, x in enumerate(deduped) if x["days_count"] is None]

    if not missing_indices:
        # Người dùng đã chỉ rõ số ngày từng chặng (vd: 3 ngày Đà Nẵng + 3 ngày Huế = 6 ngày)
        pass
    else:
        week_hint = parse_total_days_with_week(raw_prompt, fallback=total_days_hint)
        target_total = max(
            explicit_sum + len(missing_indices),
            min(14, int(week_hint or (len(deduped) * 2))),
        )
        rem = max(len(missing_indices), target_total - explicit_sum)
        base = rem // len(missing_indices)
        extra = rem % len(missing_indices)
        for pos, idx in enumerate(missing_indices):
            deduped[idx]["days_count"] = max(1, min(7, base + (1 if pos < extra else 0)))

    # Kẹp tổng số ngày <= 14
    total_days = sum(int(x["days_count"]) for x in deduped)
    if total_days > 14:
        scale = 14.0 / total_days
        for leg in deduped:
            leg["days_count"] = max(1, int(round(leg["days_count"] * scale)))

    return deduped
