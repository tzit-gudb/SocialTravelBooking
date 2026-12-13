"""
Export vietnam_pois_enriched_stage2.parquet -> JSONL sạch (đã lọc nhiễu OSM & bảo vệ giá niêm yết curated)
để Laravel command `php artisan pois:import-vietnam` nạp thẳng vào PostgreSQL `vietnam_pois`.
"""

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.trip_ranker import TripPoiRankerEngine  # noqa: E402


def main() -> None:
    trip_models_dir = ROOT / "models" / "trip_planner"
    out_path = ROOT.parent / "api" / "storage" / "app" / "private" / "trip_planner" / "vietnam_pois_enriched.jsonl"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    ranker = TripPoiRankerEngine(trip_models_dir)
    kept = 0
    skipped_noise = 0
    with out_path.open("w", encoding="utf-8") as f:
        for idx, rec in enumerate(ranker.records):
            if not bool(ranker.poi_valid[idx]):
                skipped_noise += 1
                continue
            row = {
                "external_id": rec["external_id"],
                "source": rec["source"],
                "service_id": rec["service_id"],
                "name": rec["name"],
                "name_unaccent": rec["name_unaccent"],
                "province_slug": rec["province_slug"],
                "province_name": rec["province_name"],
                "sub_location_slug": rec["sub_location_slug"],
                "district_name": None,
                "address": rec["address"],
                "lat": rec["lat"],
                "lng": rec["lng"],
                "poi_category": rec["poi_category"],
                "sub_category": rec["sub_category"] or None,
                "vibe_tags": sorted(list(rec["vibe_set"])),
                "suitable_slots": sorted(list(rec["slot_set"])),
                "opening_hours_raw": rec["opening_hours_raw"],
                "price_source": rec["price_source"],
                "cost_confidence": rec["cost_confidence"],
                "estimated_cost_vnd": rec["pred_cost_vnd"],
                "estimated_cost_low_vnd": rec["pred_cost_low_vnd"],
                "estimated_cost_high_vnd": rec["pred_cost_high_vnd"],
                "estimated_duration_min": rec["pred_duration_min"],
                "popularity_score": round(float(rec["calibrated_popularity"]), 4),
                "rating_score": rec["absa_rating"],
                "image_url": rec["image_url"],
                "description": rec["description"],
            }
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            kept += 1

    print(f"Exported {kept:,} clean POIs (filtered {skipped_noise:,} noisy OSM entries) -> {out_path}")


if __name__ == "__main__":
    main()
