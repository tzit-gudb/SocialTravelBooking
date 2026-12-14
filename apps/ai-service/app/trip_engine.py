from pathlib import Path
import time
from typing import Any

from app.trip_multileg import extract_multi_legs
from app.trip_nlu import TravelNLUOnnxEngine
from app.trip_optimizer import TripRouteOptimizer
from app.trip_ranker import TripPoiRankerEngine


class TripPlannerEngine:
    """
    Facade trọn bộ pipeline AI Map Trip Planner:
    AI #1 (PhoBERT-v2 12L ONNX QUInt8) + Multi-Destination Segment Parser
    -> AI #2 v2 (CatBoost YetiRank + Pre-cap 500) -> AI #3 (TOPTW-B Stay-Anchored).
    """

    def __init__(self, trip_models_dir: Path, geo_catalog_path: Path | None = None):
        self.trip_models_dir = trip_models_dir
        self.nlu = TravelNLUOnnxEngine(trip_models_dir / "stage1", geo_catalog_path=geo_catalog_path)
        self.ranker = TripPoiRankerEngine(trip_models_dir)
        self.optimizer = TripRouteOptimizer(self.ranker)

    def parse(self, text: str) -> dict[str, Any]:
        return self.nlu.parse(text)

    def generate(
        self,
        prompt: str | None = None,
        overrides: dict[str, Any] | None = None,
        mode: str = "auto",
        legs: list[dict[str, Any]] | None = None,
        live_stb_services: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        ov = overrides or {}
        use_prompt_nlu = (mode != "form") and bool(prompt and str(prompt).strip())
        if use_prompt_nlu:
            parsed = self.nlu.parse(str(prompt).strip())
            ai1_ms = parsed["latency_breakdown_ms"]["total_ms"]
        else:
            prov = str(ov.get("province_slug") or (legs[0]["province_slug"] if legs else "da-nang"))
            hub = ov.get("hub_slug") if "hub_slug" in ov else (legs[0].get("hub_slug") if legs else None)
            days = int(ov.get("days_count") or (sum(int(x.get("days_count", 2)) for x in legs) if legs else 2))
            trav = int(ov.get("travelers_count") or 2)
            budget = int(ov.get("budget_vnd") or (days * trav * 1_500_000))
            vibes_init = list(ov.get("vibe_tags") or ["food_local", "photo_checkin"])
            parsed = {
                "raw_query": str(prompt or ""),
                "clean_query": f"du lich {prov.replace('-', ' ')} {days} ngay {trav} nguoi {' '.join(vibes_init)}",
                "province_slug": prov,
                "province_name": self.nlu.province_names.get(prov, prov),
                "hub_slug": hub,
                "destination_matched": True,
                "days_count": days,
                "travelers_count": trav,
                "budget_vnd": budget,
                "budget_inferred": ov.get("budget_vnd") is None,
                "max_pois_per_day": ov.get("max_pois_per_day"),
                "group_type": str(ov.get("group_type") or "friends"),
                "pace": str(ov.get("pace") or "moderate"),
                "vibe_tags": vibes_init,
                "avoid_tags": list(ov.get("avoid_tags") or []),
                "raw_spans": {},
                "model_variant": "structured_form" if mode == "form" else self.nlu.cfg.get("selected_variant", "teacher_12L"),
                "latency_breakdown_ms": {"total_ms": 0.0},
            }
            ai1_ms = 0.0

        # Apply explicit UI form overrides if provided
        if ov.get("province_slug"):
            parsed["province_slug"] = str(ov["province_slug"])
            parsed["province_name"] = self.nlu.province_names.get(parsed["province_slug"], parsed["province_slug"])
            if "hub_slug" in ov:
                parsed["hub_slug"] = ov.get("hub_slug")
            elif parsed.get("hub_slug") and self.ranker.hub_geo_scopes.get(parsed["hub_slug"], {}).get("province_slug") != parsed["province_slug"]:
                parsed["hub_slug"] = None
        if ov.get("hub_slug") is not None:
            parsed["hub_slug"] = ov["hub_slug"]
        if ov.get("days_count"):
            parsed["days_count"] = max(1, min(14, int(ov["days_count"])))
        if ov.get("travelers_count"):
            parsed["travelers_count"] = max(1, min(20, int(ov["travelers_count"])))
        if ov.get("budget_vnd"):
            parsed["budget_vnd"] = max(300_000, int(ov["budget_vnd"]))
            parsed["budget_inferred"] = False
        if ov.get("max_pois_per_day") is not None:
            parsed["max_pois_per_day"] = max(2, min(6, int(ov["max_pois_per_day"])))
        if ov.get("group_type"):
            parsed["group_type"] = str(ov["group_type"])
        if ov.get("pace"):
            parsed["pace"] = str(ov["pace"])
        if ov.get("vibe_tags") is not None and len(ov["vibe_tags"]) > 0:
            parsed["vibe_tags"] = list(ov["vibe_tags"])
        if ov.get("avoid_tags") is not None:
            parsed["avoid_tags"] = list(ov["avoid_tags"])

        allow_flex = float(ov.get("budget_flex_pct") or 0.0)

        # Kiểm tra chế độ đa địa điểm (từ Form legs[] hoặc tách tự động từ Prompt tiếng Việt)
        resolved_legs: list[dict[str, Any]] = []
        if legs and len(legs) >= 2:
            for lg in legs[:4]:
                p_slug = str(lg["province_slug"])
                resolved_legs.append(
                    {
                        "province_slug": p_slug,
                        "province_name": self.nlu.province_names.get(p_slug, p_slug),
                        "hub_slug": lg.get("hub_slug"),
                        "days_count": max(1, min(7, int(lg.get("days_count") or 2))),
                    }
                )
        elif use_prompt_nlu and prompt:
            resolved_legs = extract_multi_legs(
                str(prompt),
                self.nlu.alias_to_geo,
                self.nlu.province_names,
                total_days_hint=int(parsed.get("days_count") or 2),
            )

        if len(resolved_legs) >= 2:
            result = self._generate_multi_leg(
                parsed_base=parsed,
                legs=resolved_legs,
                allow_budget_flex_pct=allow_flex,
                live_stb_services=live_stb_services,
            )
        else:
            # Đảm bảo 1 chặng đơn vẫn giới hạn <= 7 ngày nếu chạy optimizer đơn
            parsed["days_count"] = max(1, min(7, int(parsed.get("days_count") or 2)))
            result = self.optimizer.build_toptw_itinerary(
                parsed,
                allow_budget_flex_pct=allow_flex,
                live_stb_services=live_stb_services,
            )

        result["latency_breakdown_ms"]["ai1_nlu_ms"] = round(ai1_ms, 2)
        result["latency_breakdown_ms"]["total_e2e_ms"] = round((time.perf_counter() - t0) * 1000.0, 2)
        return result

    def _generate_multi_leg(
        self,
        parsed_base: dict[str, Any],
        legs: list[dict[str, Any]],
        allow_budget_flex_pct: float = 0.0,
        live_stb_services: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        total_days = sum(int(lg["days_count"]) for lg in legs)
        total_budget = max(300_000 * len(legs), int(parsed_base.get("budget_vnd") or (total_days * int(parsed_base["travelers_count"]) * 1_200_000)))

        all_days: list[dict[str, Any]] = []
        stay_anchors: list[dict[str, Any]] = []
        leg_summaries: list[dict[str, Any]] = []

        day_cursor = 1
        sum_cost = 0
        sum_stay_cost = 0
        sum_activity_cost = 0
        sum_km = 0.0
        sum_travel_min = 0.0
        sum_ai2_ms = 0.0
        sum_ai3_ms = 0.0
        all_stb_included = False

        for leg_idx, leg in enumerate(legs):
            leg_days = max(1, min(7, int(leg["days_count"])))
            leg_budget = max(400_000, int(round(total_budget * (leg_days / max(total_days, 1)))))
            leg_prov = str(leg["province_slug"])
            leg_hub = leg.get("hub_slug")

            leg_req = dict(parsed_base)
            leg_req["province_slug"] = leg_prov
            leg_req["province_name"] = leg.get("province_name") or self.nlu.province_names.get(leg_prov, leg_prov)
            leg_req["hub_slug"] = leg_hub
            leg_req["days_count"] = leg_days
            leg_req["budget_vnd"] = leg_budget
            leg_req["clean_query"] = (
                f"du lich {leg_prov.replace('-', ' ')} {(leg_hub or '').replace('-', ' ')} "
                f"{leg_days} ngay {parsed_base['travelers_count']} nguoi {' '.join(parsed_base.get('vibe_tags', []))}"
            )

            # Chỉ truyền đúng dịch vụ STB thuộc tỉnh của chặng này để không bao giờ gợi ý lệch tỉnh
            leg_stb = [
                s
                for s in (live_stb_services or [])
                if str(s.get("province_slug") or "") == leg_prov
            ]

            leg_res = self.optimizer.build_toptw_itinerary(
                leg_req,
                allow_budget_flex_pct=allow_budget_flex_pct,
                live_stb_services=leg_stb,
            )

            lat_bd = leg_res.get("latency_breakdown_ms") or {}
            sum_ai2_ms += float(lat_bd.get("ai2_ranker_ms") or 0.0)
            sum_ai3_ms += float(lat_bd.get("ai3_optimizer_ms") or 0.0)

            leg_stay = leg_res.get("stay_anchor")
            if leg_stay:
                stay_anchors.append({**leg_stay, "leg_index": leg_idx + 1, "province_slug": leg_prov, "province_name": leg_req["province_name"]})

            for d_obj in leg_res.get("days", []):
                reindexed_day = dict(d_obj)
                reindexed_day["day_number"] = day_cursor
                reindexed_day["leg_province_slug"] = leg_prov
                reindexed_day["leg_province_name"] = leg_req["province_name"]
                reindexed_day["leg_hub_slug"] = leg_hub
                all_days.append(reindexed_day)
                day_cursor += 1

            s = leg_res.get("summary") or {}
            sum_cost += int(s.get("total_estimated_cost_vnd") or 0)
            sum_stay_cost += int(s.get("stay_cost_vnd") or 0)
            sum_activity_cost += int(s.get("activity_cost_vnd") or 0)
            sum_km += float(s.get("total_distance_km") or 0.0)
            sum_travel_min += float(s.get("total_travel_minutes") or 0.0)
            if s.get("stb_service_included"):
                all_stb_included = True

            leg_summaries.append(
                {
                    "leg_index": leg_idx + 1,
                    "province_slug": leg_prov,
                    "province_name": leg_req["province_name"],
                    "hub_slug": leg_hub,
                    "days_count": leg_days,
                    "allocated_budget_vnd": leg_budget,
                    "estimated_cost_vnd": int(s.get("total_estimated_cost_vnd") or 0),
                }
            )

        # Đặt tên hành trình ghép gọn đẹp (vd: "Đà Nẵng → Huế")
        short_names: list[str] = []
        for lg in leg_summaries:
            clean_n = str(lg["province_name"]).replace("Thành phố ", "").replace("Tỉnh ", "")
            if clean_n not in short_names:
                short_names.append(clean_n)

        merged_parsed = dict(parsed_base)
        merged_parsed["province_slug"] = leg_summaries[0]["province_slug"]
        merged_parsed["province_name"] = " → ".join(short_names)
        merged_parsed["hub_slug"] = leg_summaries[0]["hub_slug"]
        merged_parsed["days_count"] = total_days
        merged_parsed["budget_vnd"] = total_budget
        merged_parsed["legs"] = leg_summaries

        return {
            "parsed": merged_parsed,
            "legs": leg_summaries,
            "stay_anchor": stay_anchors[0] if stay_anchors else None,
            "stay_anchors": stay_anchors,
            "days": all_days,
            "summary": {
                "days_count": total_days,
                "travelers_count": int(parsed_base["travelers_count"]),
                "budget_vnd": total_budget,
                "total_estimated_cost_vnd": sum_cost,
                "stay_cost_vnd": sum_stay_cost,
                "activity_cost_vnd": sum_activity_cost,
                "budget_compliant": sum_cost <= int(round(total_budget * (1.0 + allow_budget_flex_pct))),
                "budget_utilization_pct": round((sum_cost / max(total_budget, 1)) * 100.0, 1),
                "total_distance_km": round(sum_km, 2),
                "total_travel_minutes": round(sum_travel_min, 1),
                "stb_service_included": all_stb_included,
                "is_multi_destination": True,
            },
            "latency_breakdown_ms": {
                "ai2_ranker_ms": round(sum_ai2_ms, 2),
                "ai3_optimizer_ms": round(sum_ai3_ms, 2),
            },
        }

    def suggest_alternatives(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self.optimizer.suggest_alternatives(
            province_slug=str(payload["province_slug"]),
            hub_slug=payload.get("hub_slug"),
            poi_category=str(payload.get("poi_category") or "attraction"),
            time_slot=str(payload.get("time_slot") or "morning"),
            current_lat=float(payload["current_lat"]),
            current_lng=float(payload["current_lng"]),
            prev_lat=payload.get("prev_lat"),
            prev_lng=payload.get("prev_lng"),
            next_lat=payload.get("next_lat"),
            next_lng=payload.get("next_lng"),
            current_cost_vnd=int(payload.get("current_cost_vnd") or 0),
            exclude_external_ids=payload.get("exclude_external_ids") or [],
            exclude_names=payload.get("exclude_names") or [],
            vibe_tags=payload.get("vibe_tags") or [],
            avoid_tags=payload.get("avoid_tags") or [],
            group_type=str(payload.get("group_type") or "friends"),
            budget_per_stop_vnd=float(payload.get("budget_per_stop_vnd") or 250_000.0),
            limit=max(1, min(10, int(payload.get("limit") or 5))),
        )
