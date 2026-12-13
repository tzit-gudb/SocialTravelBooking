from pathlib import Path
import time
from typing import Any

from app.trip_nlu import TravelNLUOnnxEngine
from app.trip_optimizer import TripRouteOptimizer
from app.trip_ranker import TripPoiRankerEngine


class TripPlannerEngine:
    """
    Facade trọn bộ pipeline AI Map Trip Planner:
    AI #1 (PhoBERT-v2 12L ONNX QUInt8) -> AI #2 v2 (CatBoost YetiRank + Pre-cap 500) -> AI #3 (TOPTW-B).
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
        live_stb_services: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        ov = overrides or {}
        use_prompt_nlu = (mode != "form") and bool(prompt and str(prompt).strip())
        if use_prompt_nlu:
            parsed = self.nlu.parse(str(prompt).strip())
            ai1_ms = parsed["latency_breakdown_ms"]["total_ms"]
        else:
            prov = str(ov.get("province_slug") or "da-nang")
            hub = ov.get("hub_slug")
            days = int(ov.get("days_count") or 2)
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
            parsed["days_count"] = max(1, min(7, int(ov["days_count"])))
        if ov.get("travelers_count"):
            parsed["travelers_count"] = max(1, min(12, int(ov["travelers_count"])))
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
        result = self.optimizer.build_toptw_itinerary(
            parsed,
            allow_budget_flex_pct=allow_flex,
            live_stb_services=live_stb_services,
        )
        result["latency_breakdown_ms"]["ai1_nlu_ms"] = round(ai1_ms, 2)
        result["latency_breakdown_ms"]["total_e2e_ms"] = round((time.perf_counter() - t0) * 1000.0, 2)
        return result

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
