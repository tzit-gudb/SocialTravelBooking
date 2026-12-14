import math
import re
import time
from typing import Any

import numpy as np

from app.trip_ranker import (
    HOSTEL_DORM_PATTERN,
    TripPoiRankerEngine,
    haversine_km_scalar,
    normalize_name_key,
    poi_violates_avoid,
)

SLOT_ALLOWED_CATS: dict[str, set[str]] = {
    "morning": {"nature", "attraction", "entertainment", "stb_service", "cafe"},
    "cafe_break": {"cafe"},
    "lunch": {"food"},
    "afternoon": {"nature", "attraction", "entertainment", "stb_service", "cafe"},
    "dinner": {"food"},
    "evening": {"shopping_nightlife", "cafe", "entertainment", "attraction"},
}

SLOTS_BY_TARGET_COUNT: dict[int, list[str]] = {
    2: ["morning", "lunch"],
    3: ["morning", "lunch", "afternoon"],
    4: ["morning", "lunch", "afternoon", "dinner"],
    5: ["morning", "lunch", "afternoon", "dinner", "evening"],
    6: ["morning", "cafe_break", "lunch", "afternoon", "dinner", "evening"],
}

PACE_TO_DEFAULT_STOPS: dict[str, int] = {"relaxed": 4, "moderate": 5, "packed": 6}

VIBE_LABELS_VI: dict[str, str] = {
    "food_local": "ẩm thực đặc sản",
    "cafe_chill": "cafe view đẹp",
    "beach_island": "biển đảo",
    "mountain_cloud": "núi rừng săn mây",
    "culture_history": "văn hóa di sản",
    "theme_park_fun": "khu vui chơi giải trí",
    "nightlife_market": "chợ đêm giải trí tối",
    "shopping_souvenir": "mua sắm đặc sản",
    "luxury_resort": "nghỉ dưỡng cao cấp",
    "budget_backpack": "tiết kiệm",
    "family_kid_friendly": "phù hợp gia đình",
    "photo_checkin": "check-in nổi bật",
}

SLOT_LABELS_VI: dict[str, str] = {
    "morning": "buổi sáng",
    "cafe_break": "nghỉ trưa cafe",
    "lunch": "bữa trưa",
    "afternoon": "buổi chiều",
    "dinner": "bữa tối",
    "evening": "buổi tối",
    "stay": "lưu trú",
}


def parse_opening_hours_window(raw: str | None) -> tuple[int, int] | None:
    if not raw:
        return None
    s = str(raw).strip()
    if not s:
        return None
    if "24/7" in s:
        return (0, 24 * 60)
    m = re.search(r"(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})", s)
    if not m:
        return None
    start_m = int(m.group(1)) * 60 + int(m.group(2))
    end_m = int(m.group(3)) * 60 + int(m.group(4))
    if end_m <= start_m:
        end_m += 24 * 60
    return (start_m, end_m)


def estimate_tier1_leg(lat1: float, lng1: float, lat2: float, lng2: float, road_factor: float = 1.32) -> tuple[float, float]:
    km = haversine_km_scalar(lat1, lng1, lat2, lng2) * road_factor
    if km <= 8.0:
        speed = 24.0
    elif km <= 30.0:
        speed = 38.0
    else:
        speed = 52.0
    minutes = max(3.0, (km / speed) * 60.0) if km > 0.05 else 0.0
    return round(km, 2), round(minutes, 1)


def _fmt_hhmm(mins: float) -> str:
    m = int(round(mins))
    return f"{(m // 60) % 24:02d}:{m % 60:02d}"


def _build_ai_reason(rec: dict[str, Any], slot: str, req_vibes: list[str], leg_km: float) -> str:
    parts: list[str] = []
    if rec.get("source") == "stb_service":
        parts.append("Dịch vụ đối tác SocialTravelBooking đặt trực tiếp")
    matched = [VIBE_LABELS_VI[v] for v in req_vibes if v in rec.get("vibe_set", set()) and v in VIBE_LABELS_VI]
    if matched:
        parts.append(f"Hợp gu {', '.join(matched[:2])}")
    else:
        parts.append(f"Điểm nổi bật phù hợp {SLOT_LABELS_VI.get(slot, 'khung giờ này')}")
    if leg_km > 0 and leg_km <= 3.5:
        parts.append(f"chỉ cách điểm trước ~{leg_km:.1f} km")
    elif rec.get("price_source") in {"official_stb", "osm_fee", "curated_flagship_2026"}:
        parts.append("có giá niêm yết tham khảo rõ ràng")
    return " · ".join(parts)


class TripRouteOptimizer:
    """
    AI #3 — TOPTW-B Multi-Day Route Optimizer + Hard Budget Solver + Detour-Minimizing Alternatives.
    """

    def __init__(self, ranker: TripPoiRankerEngine):
        self.ranker = ranker
        s3 = ranker.s3_cfg
        self.road_factor = float(s3.get("osrm_policy", {}).get("tier1_road_factor", 1.32))

    def _get_target_slot_template(self, parsed_req: dict[str, Any]) -> list[str]:
        mp = parsed_req.get("max_pois_per_day")
        if mp is not None:
            k = int(np.clip(int(mp), 2, 6))
        else:
            k = PACE_TO_DEFAULT_STOPS.get(str(parsed_req.get("pace", "moderate")), 5)
        return list(SLOTS_BY_TARGET_COUNT[k])

    def _select_stay_anchor(
        self,
        parsed_req: dict[str, Any],
        live_stb_services: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any] | None:
        days = max(1, int(parsed_req["days_count"]))
        nights = max(0, days - 1)
        if nights == 0:
            return None
        trav = max(1, int(parsed_req["travelers_count"]))
        rooms = max(1, math.ceil(trav / 2.0))
        max_nightly_budget = (float(parsed_req["budget_vnd"]) * 0.42) / max(nights * rooms, 1)

        prov = str(parsed_req["province_slug"])
        hub = parsed_req.get("hub_slug")
        hub_center = self.ranker.hub_geo_scopes.get(hub, {}).get("center") if hub else None
        is_family_or_co = parsed_req.get("group_type") in {"family", "company"} or (
            "family_kid_friendly" in parsed_req.get("vibe_tags", [])
        )
        vibes = set(parsed_req.get("vibe_tags", []))
        avoids = set(parsed_req.get("avoid_tags", []))
        want_lux = "luxury_resort" in vibes or parsed_req.get("group_type") == "company"
        want_bud = ("budget_backpack" in vibes) or ("avoid_expensive" in avoids)

        # Ưu tiên tuyệt đối chỗ ở sống từ PostgreSQL SocialTravelBooking (phủ đủ 34 tỉnh/thành!)
        # Kèm khiên khoảng cách địa lý (<= 65 km từ tâm hub/tỉnh) để tuyệt đối không bao giờ chọn nhầm khách sạn lệch tỉnh
        prov_center = hub_center
        if prov_center is None:
            prov_pois = [r for r in self.ranker.records if r.get("province_slug") == prov]
            if prov_pois:
                prov_center = (
                    float(np.median([r["lat"] for r in prov_pois])),
                    float(np.median([r["lng"] for r in prov_pois])),
                )

        live_stays = [
            s
            for s in (live_stb_services or [])
            if str(s.get("sub_category") or s.get("stb_type") or "").lower() in {"hotel", "homestay"}
            and s.get("lat") is not None
            and s.get("lng") is not None
            and str(s.get("province_slug") or "") == prov
            and (
                prov_center is None
                or haversine_km_scalar(prov_center[0], prov_center[1], float(s["lat"]), float(s["lng"])) <= 65.0
            )
        ]
        if live_stays:
            best_live: dict[str, Any] | None = None
            best_live_sc = -1e9
            for s in live_stays:
                c_night = float(s.get("estimated_cost_vnd") or 0)
                if c_night > max_nightly_budget * 1.2:
                    continue
                d_hub = (
                    haversine_km_scalar(hub_center[0], hub_center[1], float(s["lat"]), float(s["lng"]))
                    if hub_center
                    else 0.0
                )
                if hub_center and d_hub > 35.0:
                    continue
                rating = float(s.get("rating_score") or 4.6) / 5.0
                sc = 1.0 + 0.4 * rating - 0.03 * d_hub
                if want_lux and c_night >= 1_200_000:
                    sc += 0.25
                if want_bud and c_night <= 900_000:
                    sc += 0.25
                if sc > best_live_sc:
                    best_live_sc = sc
                    best_live = s

            if best_live is None:
                best_live = min(live_stays, key=lambda x: float(x.get("estimated_cost_vnd") or 0))

            c_night_int = int(max(0, round(float(best_live.get("estimated_cost_vnd") or 0))))
            return {
                "external_id": str(best_live.get("external_id") or f"stb:service:{best_live.get('service_id')}"),
                "service_id": best_live.get("service_id"),
                "source": "stb_service",
                "name": str(best_live["name"]),
                "address": best_live.get("address"),
                "lat": float(best_live["lat"]),
                "lng": float(best_live["lng"]),
                "image_url": best_live.get("image_url"),
                "nightly_cost_vnd": c_night_int,
                "rooms": rooms,
                "nights": nights,
                "total_stay_cost_vnd": int(c_night_int * rooms * nights),
                "price_source": "official_stb",
                "cost_confidence": "high",
            }

        hub_all = self.ranker.retrieve_candidates_for_hub(
            prov,
            hub,
            activity_only=False,
            precap=0,
        )
        recs = self.ranker.records
        is_family = is_family_or_co

        stay_cands = []
        for idx in hub_all:
            i = int(idx)
            r = recs[i]
            is_stay = r["poi_category"] == "stay" or (r["poi_category"] == "stb_service" and r["stb_type"] in {"hotel", "homestay"})
            if not is_stay:
                continue
            # Tinh chỉnh #2 sau Chặng 3: loại hostel/dorm/motel cho gia đình
            if is_family and (
                r["sub_category"] in {"hostel", "motel"}
                or HOSTEL_DORM_PATTERN.search(r["name_unaccent"])
            ):
                continue
            stay_cands.append(i)

        # Nếu lọc quá gắt không còn điểm nào -> nới lại về stay thường
        if not stay_cands:
            stay_cands = [
                int(idx)
                for idx in hub_all
                if recs[int(idx)]["poi_category"] == "stay"
                or (recs[int(idx)]["poi_category"] == "stb_service" and recs[int(idx)]["stb_type"] in {"hotel", "homestay"})
            ]
        if not stay_cands:
            return None

        vibes = set(parsed_req.get("vibe_tags", []))
        avoids = set(parsed_req.get("avoid_tags", []))
        want_lux = "luxury_resort" in vibes
        want_bud = ("budget_backpack" in vibes) or ("avoid_expensive" in avoids)

        best_idx: int | None = None
        best_sc = -1e9
        for idx_s in stay_cands:
            r = recs[idx_s]
            c_night = float(r["pred_cost_vnd"])
            if c_night > max_nightly_budget * 1.15:
                continue
            sc = r["calibrated_popularity"] + (0.45 if r["is_stb_f"] == 1.0 else 0.0) - 0.015 * r["dist_to_hub_center_km"]
            if want_lux and "luxury_resort" in r["vibe_set"]:
                sc += 0.30
            if want_bud and ("budget_backpack" in r["vibe_set"] or c_night <= 700_000):
                sc += 0.25
            if sc > best_sc:
                best_sc = sc
                best_idx = idx_s

        if best_idx is None:
            best_idx = min(stay_cands, key=lambda i: (recs[i]["pred_cost_vnd"], recs[i]["dist_to_hub_center_km"]))
        r = recs[best_idx]
        return {
            "external_id": r["external_id"],
            "service_id": r["service_id"],
            "source": r["source"],
            "name": r["name"],
            "address": r["address"],
            "lat": r["lat"],
            "lng": r["lng"],
            "image_url": r["image_url"],
            "nightly_cost_vnd": r["pred_cost_vnd"],
            "rooms": rooms,
            "nights": nights,
            "total_stay_cost_vnd": int(r["pred_cost_vnd"] * rooms * nights),
            "price_source": r["price_source"],
            "cost_confidence": r["cost_confidence"],
        }

    def _dedup_pool(self, indices: np.ndarray, scores: np.ndarray, max_keep: int = 120) -> list[tuple[int, float]]:
        if len(indices) == 0:
            return []
        order = np.argsort(-scores, kind="mergesort")
        recs = self.ranker.records
        out: list[tuple[int, float]] = []
        seen_ext: set[str] = set()
        seen_names: set[str] = set()
        coords: list[tuple[float, float, str]] = []

        for loc_i in order:
            p_idx = int(indices[loc_i])
            r = recs[p_idx]
            nk = r["name_norm_key"]
            if r["external_id"] in seen_ext or (nk and nk in seen_names):
                continue
            dup = False
            for cla, clo, cnk in coords:
                if haversine_km_scalar(r["lat"], r["lng"], cla, clo) < 0.15 and nk and cnk and (nk in cnk or cnk in nk):
                    dup = True
                    break
            if dup:
                continue
            seen_ext.add(r["external_id"])
            if nk:
                seen_names.add(nk)
            coords.append((r["lat"], r["lng"], nk))
            out.append((p_idx, float(scores[loc_i])))
            if len(out) >= max_keep:
                break
        return out

    def _cluster_pois_balanced_spatial(
        self,
        anchor_pois: list[tuple[int, float]],
        days_count: int,
        center_lat: float,
        center_lng: float,
    ) -> list[list[tuple[int, float]]]:
        if days_count <= 1 or len(anchor_pois) <= days_count:
            return [anchor_pois] + [[] for _ in range(max(0, days_count - 1))]

        recs = self.ranker.records
        with_angles = []
        for p_idx, sc in anchor_pois:
            r = recs[p_idx]
            ang = math.atan2(r["lat"] - center_lat, r["lng"] - center_lng)
            with_angles.append((ang, p_idx, sc))
        with_angles.sort(key=lambda x: x[0])

        n = len(with_angles)
        max_gap, start_pos = -1.0, 0
        for i in range(n):
            nxt = (i + 1) % n
            gap = (with_angles[nxt][0] - with_angles[i][0]) % (2.0 * math.pi)
            if gap > max_gap:
                max_gap = gap
                start_pos = nxt
        ordered = with_angles[start_pos:] + with_angles[:start_pos]

        clusters: list[list[tuple[int, float]]] = [[] for _ in range(days_count)]
        for i, (_, p_idx, sc) in enumerate(ordered):
            c_id = min(days_count - 1, int(i * days_count / n))
            clusters[c_id].append((p_idx, sc))
        return clusters

    def _two_opt_order(self, stop_idxs: list[int], start_coord: tuple[float, float]) -> list[int]:
        if len(stop_idxs) <= 2:
            return list(stop_idxs)
        recs = self.ranker.records

        def _path_len(seq: list[int]) -> float:
            tot = haversine_km_scalar(start_coord[0], start_coord[1], recs[seq[0]]["lat"], recs[seq[0]]["lng"])
            for i in range(len(seq) - 1):
                a, b = recs[seq[i]], recs[seq[i + 1]]
                tot += haversine_km_scalar(a["lat"], a["lng"], b["lat"], b["lng"])
            return tot

        best = list(stop_idxs)
        best_d = _path_len(best)
        improved = True
        while improved:
            improved = False
            for i in range(len(best) - 1):
                for j in range(i + 1, len(best)):
                    cand = best[:i] + best[i : j + 1][::-1] + best[j + 1 :]
                    cd = _path_len(cand)
                    if cd + 1e-4 < best_d:
                        best, best_d = cand, cd
                        improved = True
        return best

    def build_toptw_itinerary(
        self,
        parsed_req: dict[str, Any],
        allow_budget_flex_pct: float = 0.0,
        live_stb_services: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        t_s2_start = time.perf_counter()
        recs = self.ranker.records
        prov = str(parsed_req["province_slug"])
        hub = parsed_req.get("hub_slug")
        days_count = max(1, min(7, int(parsed_req["days_count"])))
        trav = max(1, min(12, int(parsed_req["travelers_count"])))
        budget_total = float(parsed_req["budget_vnd"])
        budget_cap = budget_total * (1.0 + max(0.0, min(0.25, float(allow_budget_flex_pct))))
        slot_template = self._get_target_slot_template(parsed_req)
        q_vibes = list(parsed_req.get("vibe_tags", []))
        q_avoids = set(parsed_req.get("avoid_tags", []))
        bud_per_stop = max(budget_total / max(days_count * trav * len(slot_template), 1.0), 80_000.0)

        # 0. Chốt chỗ ở STB neo trung tâm TRƯỚC để gom toàn bộ các ngày xoay quanh hợp lý với chỗ ở!
        stay_info = self._select_stay_anchor(parsed_req, live_stb_services=live_stb_services)

        hub_act_idxs = self.ranker.retrieve_candidates_for_hub(prov, hub, activity_only=True)
        used_province_fallback = False
        if len(hub_act_idxs) < days_count * len(slot_template):
            hub_act_idxs = self.ranker.retrieve_candidates_for_hub(prov, None, activity_only=True)
            used_province_fallback = True
        if len(hub_act_idxs) == 0:
            raise ValueError(f"Không tìm thấy địa điểm du lịch nào cho tỉnh '{prov}'.")

        # Lọc bán kính hợp lý quanh chỗ ở (tránh Ngày 2, Ngày 3 chạy quá xa chỗ ở STB!)
        if stay_info is not None:
            stay_max_km = 14.0 if "avoid_far_travel" in q_avoids else 22.0
            near_stay = np.array(
                [
                    int(i)
                    for i in hub_act_idxs
                    if haversine_km_scalar(stay_info["lat"], stay_info["lng"], recs[int(i)]["lat"], recs[int(i)]["lng"])
                    <= stay_max_km
                ],
                dtype=int,
            )
            if len(near_stay) >= days_count * len(slot_template) * 2:
                hub_act_idxs = near_stay

        safe_idxs = np.array(
            [
                int(i)
                for i in hub_act_idxs
                if not any(poi_violates_avoid(recs[int(i)], a, bud_per_stop) for a in q_avoids)
            ],
            dtype=int,
        )
        if len(safe_idxs) < days_count * 3:
            safe_idxs = hub_act_idxs

        q_text = parsed_req.get("clean_query") or parsed_req.get("raw_query") or ""
        q_emb_64, q_tfidf_row = self.ranker.encode_query_fast(q_text, safe_idxs)

        slot_scores: dict[str, dict[int, float]] = {}
        for sl in ("morning", "lunch", "afternoon", "evening"):
            sc_arr = self.ranker.score_candidates_for_slot(parsed_req, sl, q_emb_64, q_tfidf_row, safe_idxs)
            slot_scores[sl] = {int(idx): float(sc) for idx, sc in zip(safe_idxs, sc_arr)}
        slot_scores["dinner"] = slot_scores["lunch"]
        slot_scores["cafe_break"] = slot_scores["morning"]
        t_s2_ms = (time.perf_counter() - t_s2_start) * 1000.0

        # --- AI #3 TOPTW-B Optimizer ---
        t_opt_start = time.perf_counter()
        if stay_info is not None:
            center_lat, center_lng = stay_info["lat"], stay_info["lng"]
        elif hub and hub in self.ranker.hub_geo_scopes:
            center_lat, center_lng = self.ranker.hub_geo_scopes[hub]["center"]
        else:
            center_lat = float(np.mean([recs[i]["lat"] for i in safe_idxs]))
            center_lng = float(np.mean([recs[i]["lng"] for i in safe_idxs]))

        sight_cands = [int(i) for i in safe_idxs if recs[int(i)]["poi_category"] in {"nature", "attraction", "entertainment", "stb_service"}]
        cafe_cands = [int(i) for i in safe_idxs if recs[int(i)]["poi_category"] == "cafe"]
        food_cands = [int(i) for i in safe_idxs if recs[int(i)]["poi_category"] == "food"]
        eve_cands = [int(i) for i in safe_idxs if recs[int(i)]["poi_category"] in SLOT_ALLOWED_CATS["evening"]]
        if not sight_cands:
            sight_cands = [int(i) for i in safe_idxs if recs[int(i)]["poi_category"] != "food"]

        sight_pool = self._dedup_pool(
            np.array(sight_cands, dtype=int),
            np.array([0.5 * (slot_scores["morning"][i] + slot_scores["afternoon"][i]) for i in sight_cands], dtype=np.float32),
            max_keep=max(days_count * 10, 36),
        )
        cafe_pool = (
            self._dedup_pool(
                np.array(cafe_cands, dtype=int),
                np.array([slot_scores["morning"][i] for i in cafe_cands], dtype=np.float32),
                max_keep=max(days_count * 8, 25),
            )
            if cafe_cands
            else []
        )
        food_pool = (
            self._dedup_pool(
                np.array(food_cands, dtype=int),
                np.array([slot_scores["lunch"][i] for i in food_cands], dtype=np.float32),
                max_keep=max(days_count * 12, 45),
            )
            if food_cands
            else []
        )
        eve_pool = (
            self._dedup_pool(
                np.array(eve_cands, dtype=int),
                np.array([slot_scores["evening"][i] for i in eve_cands], dtype=np.float32),
                max_keep=max(days_count * 10, 35),
            )
            if eve_cands
            else sight_pool
        )

        day_clusters = self._cluster_pois_balanced_spatial(sight_pool, days_count, center_lat, center_lng)
        used_ext: set[str] = set()
        used_names: set[str] = set()

        def _is_unused(p_idx: int) -> bool:
            r = recs[p_idx]
            return (r["external_id"] not in used_ext) and (not r["name_norm_key"] or r["name_norm_key"] not in used_names)

        def _mark_used(p_idx: int) -> None:
            r = recs[p_idx]
            used_ext.add(r["external_id"])
            if r["name_norm_key"]:
                used_names.add(r["name_norm_key"])

        def _pick_best_near(
            pool: list[tuple[int, float]],
            ref_lat: float,
            ref_lng: float,
            slot_name: str,
            max_cost_person: float | None = None,
        ) -> int | None:
            best_i: int | None = None
            best_u = -1e9
            slot_mid = {"morning": 570, "cafe_break": 630, "lunch": 750, "afternoon": 900, "dinner": 1140, "evening": 1230}.get(slot_name, 720)
            for p_idx, sc in pool:
                if not _is_unused(p_idx):
                    continue
                r = recs[p_idx]
                if max_cost_person is not None and r["pred_cost_vnd"] > max_cost_person:
                    continue
                d_km = haversine_km_scalar(ref_lat, ref_lng, r["lat"], r["lng"])
                d_stay = haversine_km_scalar(center_lat, center_lng, r["lat"], r["lng"])
                oh_pen = 0.0
                oh = parse_opening_hours_window(r["opening_hours_raw"])
                if oh is not None and not (oh[0] <= slot_mid <= oh[1] - 30):
                    oh_pen = -3.0
                util = sc - 0.14 * d_km - 0.07 * d_stay - 0.08 * (r["pred_cost_vnd"] / max(bud_per_stop, 80_000.0)) + oh_pen
                if util > best_u:
                    best_u = util
                    best_i = p_idx
            return best_i

        raw_days: list[list[tuple[str, int]]] = []
        for d_idx in range(days_count):
            zone = day_clusters[d_idx]
            if zone:
                z_lat = float(np.mean([recs[i]["lat"] for i, _ in zone]))
                z_lng = float(np.mean([recs[i]["lng"] for i, _ in zone]))
            else:
                z_lat, z_lng = center_lat, center_lng

            need_morning = "morning" in slot_template
            need_cafe = "cafe_break" in slot_template
            need_lunch = "lunch" in slot_template
            need_afternoon = "afternoon" in slot_template
            need_dinner = "dinner" in slot_template
            need_evening = "evening" in slot_template

            day_sights: list[int] = []
            n_sights_needed = int(need_morning) + int(need_afternoon)
            zone_plus_global = zone + sight_pool
            cur_la, cur_lo = z_lat, z_lng
            for _ in range(n_sights_needed):
                pool_try = (cafe_pool + zone_plus_global) if ("cafe_chill" in q_vibes and len(day_sights) == 0 and cafe_pool) else zone_plus_global
                p_i = _pick_best_near(pool_try, cur_la, cur_lo, "morning" if len(day_sights) == 0 else "afternoon")
                if p_i is not None:
                    _mark_used(p_i)
                    day_sights.append(p_i)
                    cur_la, cur_lo = recs[p_i]["lat"], recs[p_i]["lng"]

            day_sights = self._two_opt_order(day_sights, (center_lat, center_lng))
            ordered_slots: list[tuple[str, int]] = []
            if need_morning and len(day_sights) >= 1:
                ordered_slots.append(("morning", day_sights[0]))
            if need_cafe and cafe_pool:
                ref_la = recs[day_sights[0]]["lat"] if day_sights else z_lat
                ref_lo = recs[day_sights[0]]["lng"] if day_sights else z_lng
                cf = _pick_best_near(cafe_pool, ref_la, ref_lo, "cafe_break")
                if cf is not None:
                    _mark_used(cf)
                    ordered_slots.append(("cafe_break", cf))
            if need_lunch and food_pool:
                if len(day_sights) >= 2:
                    m_la = 0.5 * (recs[day_sights[0]]["lat"] + recs[day_sights[1]]["lat"])
                    m_lo = 0.5 * (recs[day_sights[0]]["lng"] + recs[day_sights[1]]["lng"])
                elif len(day_sights) == 1:
                    m_la, m_lo = recs[day_sights[0]]["lat"], recs[day_sights[0]]["lng"]
                else:
                    m_la, m_lo = z_lat, z_lng
                lu = _pick_best_near(food_pool, m_la, m_lo, "lunch")
                if lu is not None:
                    _mark_used(lu)
                    ordered_slots.append(("lunch", lu))
            if need_afternoon and len(day_sights) >= 2:
                ordered_slots.append(("afternoon", day_sights[1]))
            elif need_afternoon and len(day_sights) == 1 and not need_morning:
                ordered_slots.append(("afternoon", day_sights[0]))
            if need_dinner and food_pool:
                last_la = recs[ordered_slots[-1][1]]["lat"] if ordered_slots else center_lat
                last_lo = recs[ordered_slots[-1][1]]["lng"] if ordered_slots else center_lng
                dn = _pick_best_near(food_pool, 0.5 * (last_la + center_lat), 0.5 * (last_lo + center_lng), "dinner")
                if dn is not None:
                    _mark_used(dn)
                    ordered_slots.append(("dinner", dn))
            if need_evening and eve_pool:
                last_la = recs[ordered_slots[-1][1]]["lat"] if ordered_slots else center_lat
                last_lo = recs[ordered_slots[-1][1]]["lng"] if ordered_slots else center_lng
                ev = _pick_best_near(eve_pool, last_la, last_lo, "evening")
                if ev is not None:
                    _mark_used(ev)
                    ordered_slots.append(("evening", ev))
            raw_days.append(ordered_slots)

        # Hard Budget Solver <= 100% (or budget_cap)
        def _calc_trip_cost() -> tuple[int, int, int]:
            act_c = sum(recs[p_i]["pred_cost_vnd"] * trav for day_s in raw_days for _, p_i in day_s)
            st_c = stay_info["total_stay_cost_vnd"] if stay_info else 0
            return act_c + st_c, act_c, st_c

        tot_c, _, _ = _calc_trip_cost()
        budget_repaired = False
        if tot_c > budget_cap and stay_info is not None:
            hub_all = self.ranker.retrieve_candidates_for_hub(prov, hub, activity_only=False, precap=0)
            is_family = parsed_req.get("group_type") == "family"
            stay_cands = [
                int(i)
                for i in hub_all
                if recs[int(i)]["poi_category"] == "stay"
                and (not is_family or (recs[int(i)]["sub_category"] not in {"hostel", "motel"} and not HOSTEL_DORM_PATTERN.search(recs[int(i)]["name_unaccent"])))
            ]
            if stay_cands:
                cheap_s = min(stay_cands, key=lambda i: recs[i]["pred_cost_vnd"])
                r_cs = recs[cheap_s]
                stay_info.update(
                    {
                        "external_id": r_cs["external_id"],
                        "service_id": r_cs["service_id"],
                        "source": r_cs["source"],
                        "name": r_cs["name"],
                        "address": r_cs["address"],
                        "lat": r_cs["lat"],
                        "lng": r_cs["lng"],
                        "image_url": r_cs["image_url"],
                        "nightly_cost_vnd": r_cs["pred_cost_vnd"],
                        "total_stay_cost_vnd": int(r_cs["pred_cost_vnd"] * stay_info["rooms"] * stay_info["nights"]),
                        "price_source": r_cs["price_source"],
                        "cost_confidence": r_cs["cost_confidence"],
                    }
                )
                budget_repaired = True
                tot_c, _, _ = _calc_trip_cost()

        tried_locs: set[tuple[int, int]] = set()
        for _ in range(25):
            if tot_c <= budget_cap:
                break
            best_loc = None
            max_cost_val = 0
            for di, day_s in enumerate(raw_days):
                for si, (sl, p_i) in enumerate(day_s):
                    if (di, si) in tried_locs:
                        continue
                    c_val = recs[p_i]["pred_cost_vnd"]
                    if c_val > max_cost_val:
                        max_cost_val = c_val
                        best_loc = (di, si, sl, p_i)
            if best_loc is None or max_cost_val == 0:
                break
            di, si, sl, old_idx = best_loc
            tried_locs.add((di, si))
            old_r = recs[old_idx]
            pool_rep = food_pool if sl in {"lunch", "dinner"} else (cafe_pool if sl == "cafe_break" else (eve_pool if sl == "evening" else sight_pool))
            rep_idx = _pick_best_near(pool_rep, old_r["lat"], old_r["lng"], sl, max_cost_person=max(0.0, max_cost_val * 0.55))
            if rep_idx is not None:
                _mark_used(rep_idx)
                raw_days[di][si] = (sl, rep_idx)
                budget_repaired = True
                tot_c, _, _ = _calc_trip_cost()

        # Build timeline per day using fast Tier-1 legs (Laravel HybridRoutingService upgrades with Redis+OSRM polyline)
        final_days_out = []
        for d_idx, day_slots in enumerate(raw_days):
            clock_min = 8 * 60.0
            stops_out = []
            day_km = 0.0
            day_travel_min = 0.0
            for k, (sl, p_i) in enumerate(day_slots):
                r = recs[p_i]
                if k > 0:
                    prev_r = recs[day_slots[k - 1][1]]
                    leg_km, leg_min = estimate_tier1_leg(prev_r["lat"], prev_r["lng"], r["lat"], r["lng"], self.road_factor)
                    clock_min += leg_min
                else:
                    leg_km, leg_min = 0.0, 0.0

                if sl == "lunch" and clock_min < 11 * 60 + 30:
                    clock_min = 11 * 60 + 30
                elif sl == "dinner" and clock_min < 18 * 60:
                    clock_min = 18 * 60
                elif sl == "evening" and clock_min < 19 * 60 + 30:
                    clock_min = 19 * 60 + 30

                arr_min = clock_min
                dur = int(r["pred_duration_min"])
                oh = parse_opening_hours_window(r["opening_hours_raw"])
                oh_status = "suitable_slots_heuristic"
                if oh is not None:
                    oh_status = "open_verified" if (oh[0] <= arr_min <= oh[1] - 20) else "outside_osm_hours"

                norm_slot = "morning" if sl == "cafe_break" else sl
                day_km += leg_km
                day_travel_min += leg_min
                stops_out.append(
                    {
                        "sort_order": k + 1,
                        "time_slot": norm_slot,
                        "external_id": r["external_id"],
                        "source": r["source"],
                        "service_id": r["service_id"],
                        "name": r["name"],
                        "address": r["address"],
                        "poi_category": r["poi_category"],
                        "sub_category": r["sub_category"],
                        "lat": r["lat"],
                        "lng": r["lng"],
                        "image_url": r["image_url"],
                        "start_time": _fmt_hhmm(arr_min),
                        "end_time": _fmt_hhmm(arr_min + dur),
                        "duration_min": dur,
                        "estimated_cost_vnd": r["pred_cost_vnd"],
                        "estimated_cost_low_vnd": r["pred_cost_low_vnd"],
                        "estimated_cost_high_vnd": r["pred_cost_high_vnd"],
                        "price_source": r["price_source"],
                        "cost_confidence": r["cost_confidence"],
                        "opening_hours_status": oh_status,
                        "distance_from_prev_km": leg_km,
                        "travel_minutes_from_prev": int(round(leg_min)),
                        "ai2_score": round(float(slot_scores.get(sl, slot_scores["morning"]).get(p_i, 0.0)), 3),
                        "ai_reason": _build_ai_reason(r, sl, q_vibes, leg_km),
                    }
                )
                clock_min = arr_min + dur

            final_days_out.append(
                {
                    "day_number": d_idx + 1,
                    "items": stops_out,
                    "total_km": round(day_km, 2),
                    "total_travel_minutes": int(round(day_travel_min)),
                    "day_end_time": stops_out[-1]["end_time"] if stops_out else "08:00",
                    "time_feasible": bool(clock_min <= 22 * 60 + 30),
                }
            )

        t_opt_ms = (time.perf_counter() - t_opt_start) * 1000.0

        act_cost_total = sum(st["estimated_cost_vnd"] * trav for d in final_days_out for st in d["items"])
        act_cost_low = sum(st["estimated_cost_low_vnd"] * trav for d in final_days_out for st in d["items"])
        act_cost_high = sum(st["estimated_cost_high_vnd"] * trav for d in final_days_out for st in d["items"])
        stay_cost_total = stay_info["total_stay_cost_vnd"] if stay_info else 0
        total_cost_final = act_cost_total + stay_cost_total
        total_km_all = round(sum(d["total_km"] for d in final_days_out), 2)
        total_travel_all = int(sum(d["total_travel_minutes"] for d in final_days_out))

        return {
            "parsed": parsed_req,
            "stay_anchor": stay_info,
            "days": final_days_out,
            "summary": {
                "total_days": days_count,
                "total_stops": sum(len(d["items"]) for d in final_days_out),
                "total_distance_km": total_km_all,
                "total_travel_minutes": total_travel_all,
                "total_estimated_cost_vnd": int(total_cost_final),
                "activity_cost_vnd": int(act_cost_total),
                "stay_cost_vnd": int(stay_cost_total),
                "activity_cost_range_vnd": [int(act_cost_low), int(act_cost_high)],
                "budget_vnd": int(budget_total),
                "budget_compliant": bool(total_cost_final <= budget_cap),
                "budget_repaired": budget_repaired,
                "used_province_fallback": used_province_fallback,
                "candidates_evaluated": int(len(safe_idxs)),
            },
            "latency_breakdown_ms": {
                "ai2_hub_retrieval_and_scoring_ms": round(t_s2_ms, 2),
                "ai3_toptw_optimizer_ms": round(t_opt_ms, 2),
            },
        }

    def suggest_alternatives(
        self,
        province_slug: str,
        hub_slug: str | None,
        poi_category: str,
        time_slot: str,
        current_lat: float,
        current_lng: float,
        prev_lat: float | None = None,
        prev_lng: float | None = None,
        next_lat: float | None = None,
        next_lng: float | None = None,
        current_cost_vnd: int = 0,
        exclude_external_ids: list[str] | None = None,
        exclude_names: list[str] | None = None,
        vibe_tags: list[str] | None = None,
        avoid_tags: list[str] | None = None,
        group_type: str = "friends",
        budget_per_stop_vnd: float = 250_000.0,
        limit: int = 5,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        recs = self.ranker.records
        allowed_cats = SLOT_ALLOWED_CATS.get(time_slot, {poi_category})
        if poi_category and poi_category not in allowed_cats:
            allowed_cats = {poi_category} | allowed_cats

        used_ext = set(exclude_external_ids or [])
        used_nk = {normalize_name_key(n) for n in (exclude_names or []) if n}
        q_vibes = list(vibe_tags or [])
        q_avoids = set(avoid_tags or [])

        hub_idxs = self.ranker.retrieve_candidates_for_hub(province_slug, hub_slug, activity_only=(poi_category != "stay"))
        if len(hub_idxs) < 10:
            hub_idxs = self.ranker.retrieve_candidates_for_hub(province_slug, None, activity_only=(poi_category != "stay"))

        cands = np.array(
            [
                int(i)
                for i in hub_idxs
                if recs[int(i)]["poi_category"] in allowed_cats
                and recs[int(i)]["external_id"] not in used_ext
                and (not recs[int(i)]["name_norm_key"] or recs[int(i)]["name_norm_key"] not in used_nk)
                and not any(poi_violates_avoid(recs[int(i)], a, budget_per_stop_vnd) for a in q_avoids)
            ],
            dtype=int,
        )
        if len(cands) == 0:
            return {"alternatives": [], "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2)}

        query_text = f"{poi_category} {time_slot} {' '.join(q_vibes)} {province_slug.replace('-', ' ')}"
        q_emb_64, q_tfidf_row = self.ranker.encode_query_fast(query_text, cands)
        pseudo_req = {
            "days_count": 2,
            "travelers_count": 2,
            "budget_vnd": max(1_000_000, int(budget_per_stop_vnd * 10)),
            "vibe_tags": q_vibes,
            "avoid_tags": list(q_avoids),
            "group_type": group_type,
            "clean_query": query_text,
        }
        scores = self.ranker.score_candidates_for_slot(
            pseudo_req,
            time_slot if time_slot != "cafe_break" else "morning",
            q_emb_64,
            q_tfidf_row,
            cands,
        )

        has_both = prev_lat is not None and prev_lng is not None and next_lat is not None and next_lng is not None
        ref_prev_la = prev_lat if prev_lat is not None else current_lat
        ref_prev_lo = prev_lng if prev_lng is not None else current_lng
        ref_next_la = next_lat if next_lat is not None else current_lat
        ref_next_lo = next_lng if next_lng is not None else current_lng
        base_d = haversine_km_scalar(ref_prev_la, ref_prev_lo, ref_next_la, ref_next_lo) if has_both else 0.0

        ranked = []
        for p_idx, sc in zip(cands, scores):
            r = recs[int(p_idx)]
            d_prev = haversine_km_scalar(ref_prev_la, ref_prev_lo, r["lat"], r["lng"])
            d_next = haversine_km_scalar(r["lat"], r["lng"], ref_next_la, ref_next_lo)
            if has_both:
                detour = max(0.0, (d_prev + d_next - base_d) * self.road_factor)
            else:
                detour = haversine_km_scalar(current_lat, current_lng, r["lat"], r["lng"]) * self.road_factor
            same_cat_bonus = 0.25 if r["poi_category"] == poi_category else 0.0
            util = float(sc) + same_cat_bonus - 0.35 * detour
            ranked.append((util, round(detour, 2), float(sc), int(p_idx)))

        ranked.sort(key=lambda x: x[0], reverse=True)
        out = []
        seen_n: set[str] = set()
        for _, det_km, sc, p_idx in ranked:
            r = recs[p_idx]
            if r["name_norm_key"] and r["name_norm_key"] in seen_n:
                continue
            if r["name_norm_key"]:
                seen_n.add(r["name_norm_key"])
            out.append(
                {
                    "external_id": r["external_id"],
                    "source": r["source"],
                    "service_id": r["service_id"],
                    "name": r["name"],
                    "address": r["address"],
                    "poi_category": r["poi_category"],
                    "sub_category": r["sub_category"],
                    "lat": r["lat"],
                    "lng": r["lng"],
                    "image_url": r["image_url"],
                    "duration_min": r["pred_duration_min"],
                    "estimated_cost_vnd": r["pred_cost_vnd"],
                    "estimated_cost_low_vnd": r["pred_cost_low_vnd"],
                    "estimated_cost_high_vnd": r["pred_cost_high_vnd"],
                    "price_source": r["price_source"],
                    "cost_confidence": r["cost_confidence"],
                    "detour_km": det_km,
                    "cost_diff_vnd": int(r["pred_cost_vnd"] - current_cost_vnd),
                    "ai2_score": round(sc, 3),
                    "ai_reason": f"Chỉ lệch tuyến ~{det_km:.1f} km · Điểm AI #2: {sc:.2f}",
                }
            )
            if len(out) >= limit:
                break

        return {
            "alternatives": out,
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }
