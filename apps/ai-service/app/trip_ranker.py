import json
import math
import os
from pathlib import Path
import re
from typing import Any

from catboost import CatBoostRanker
import joblib
import numpy as np
import pandas as pd

from app.trip_nlu import vn_unaccent

POI_CATEGORIES_8 = [
    "food",
    "cafe",
    "attraction",
    "nature",
    "entertainment",
    "shopping_nightlife",
    "stay",
    "stb_service",
]
CAT2ID = {c: i for i, c in enumerate(POI_CATEGORIES_8)}

# Tinh chỉnh Chặng 4 #1: Lọc nhiễu tên OSM phát hiện ở kiểm định định tính Chặng 3
NOISE_NAME_PATTERN = re.compile(
    r"\b(bai dau xe|bai giu xe|bai do xe|parking|chao dinh duong|tram xang|cay xang|nha thuoc|benh vien|truong hoc|uy ban|cong an)\b",
    re.IGNORECASE,
)
GENERIC_NOISE_EXACT = {
    "waterfall",
    "thac nuoc",
    "viewpoint",
    "park",
    "cafe",
    "restaurant",
    "hotel",
    "homestay",
    "hostel",
    "motel",
    "beach",
    "market",
}
HOSTEL_DORM_PATTERN = re.compile(r"\b(hostel|dorm|dormitory|nha nghi|motel|backpacker|capsule)\b", re.IGNORECASE)

RE_FINE = re.compile(r"\b(fine dining|steak|buffet|bistro|sky bar|rooftop|lounge|omakase|wine|sushi|sashimi|nha hang 5 sao)\b")
RE_SEAFOOD = re.compile(r"\b(hai san|seafood|oc |tom hum|cua |ghe |ca |muc |so |hau |lang chai|ben cang)\b")
RE_HOTPOT_BBQ = re.compile(r"\b(lau |nuong|bbq|de nuong|ga la e|thang co|beer|nhau)\b")
RE_STREET = re.compile(
    r"\b(pho |bun |banh mi|xoi |che |com binh dan|com tam|hu tieu|chao |banh cuon|an vat|via he|mi quang|banh canh|nem nuong|banh can|banh xeo|cao lau)\b"
)
RE_FOREIGN = re.compile(
    r"\b(mexican|taco|burrito|pizza|pinsa|pasta|italian|trattoria|sushi|sashimi|ramen|japanese|indian|tandoori|curry|burger|kebab|french|greek|russian|steakhouse|german|korean|kimchi)\b"
)
RE_BIG_PARK = re.compile(
    r"\b(vinwonders|sun world|ba na|safari|cap treo|cong vien nuoc|water park|suoi tien|dam sen|ho may|thuy cung|aquarium|skyview)\b"
)

# Bổ sung thêm danh mục vé niêm yết curated cho các danh thắng phổ biến toàn VN (Tinh chỉnh #4)
EXTENDED_CURATED_TICKETS: list[tuple[str, str, int, int]] = [
    ("van mieu", "ha-noi", 70_000, 90),
    ("hoang thanh thang long", "ha-noi", 70_000, 120),
    ("nha tu hoa lo", "ha-noi", 50_000, 90),
    ("bao tang dan toc hoc", "ha-noi", 40_000, 120),
    ("dinh doc lap", "tp-ho-chi-minh", 65_000, 90),
    ("bao tang chung tich chien tranh", "tp-ho-chi-minh", 40_000, 90),
    ("dia dao cu chi", "tp-ho-chi-minh", 70_000, 180),
    ("landmark 81 skyview", "tp-ho-chi-minh", 405_000, 90),
    ("ngu hanh son", "da-nang", 40_000, 120),
    ("pho co hoi an", "da-nang", 80_000, 150),
    ("my son", "da-nang", 150_000, 150),
    ("thung lung tinh yeu", "lam-dong", 250_000, 150),
    ("thac datanla", "lam-dong", 50_000, 120),
    ("langbiang", "lam-dong", 50_000, 150),
    ("dinh bao dai", "lam-dong", 40_000, 75),
    ("vien hai duong hoc", "khanh-hoa", 40_000, 90),
    ("thap ba ponagar", "khanh-hoa", 30_000, 75),
    ("hon chong", "khanh-hoa", 30_000, 60),
    ("ban cat cat", "lao-cai", 150_000, 150),
    ("nui ham rong", "lao-cai", 70_000, 120),
    ("hang mua", "ninh-binh", 100_000, 120),
    ("bai dinh", "ninh-binh", 100_000, 150),
    ("dong phong nha", "quang-tri", 150_000, 180),
    ("dong thien duong", "quang-tri", 250_000, 180),
    ("thac ban gioc", "cao-bang", 45_000, 120),
    ("eo gio", "gia-lai", 25_000, 90),
    ("ky co", "gia-lai", 170_000, 180),
    ("ganh da dia", "dak-lak", 40_000, 90),
    ("cho noi cai rang", "can-tho", 120_000, 120),
    ("nha tu con dao", "tp-ho-chi-minh", 50_000, 90),
]


def to_str_set(val: Any) -> set[str]:
    if val is None:
        return set()
    if isinstance(val, (list, tuple, set)):
        return {str(x).strip() for x in val if str(x).strip()}
    if isinstance(val, np.ndarray):
        return {str(x).strip() for x in val.tolist() if str(x).strip()}
    s = str(val).strip()
    if not s or s.lower() == "nan":
        return set()
    if s.startswith("["):
        try:
            parsed = json.loads(s)
            if isinstance(parsed, list):
                return {str(x).strip() for x in parsed if str(x).strip()}
        except Exception:
            pass
    return {x.strip() for x in re.split(r"[,;|]+", s) if x.strip()}


def normalize_name_key(name: str) -> str:
    s = vn_unaccent(str(name or "")).lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def haversine_km_vec(lat1: float, lng1: float, lat2: np.ndarray, lng2: np.ndarray) -> np.ndarray:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = np.radians(lat2)
    dp = np.radians(lat2 - lat1)
    dl = np.radians(lng2 - lng1)
    a = np.sin(dp / 2.0) ** 2 + math.cos(p1) * np.cos(p2) * np.sin(dl / 2.0) ** 2
    return 2.0 * r * np.arcsin(np.minimum(1.0, np.sqrt(a)))


def haversine_km_scalar(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def is_noise_poi(name: str, poi_category: str, sub_category: str, source: str) -> bool:
    if source == "stb_service":
        return False
    nk = normalize_name_key(name)
    if not nk or len(nk) < 3 or nk in GENERIC_NOISE_EXACT:
        return True
    if NOISE_NAME_PATTERN.search(nk):
        return True
    # Tinh chỉnh #1: lọc homestay / motel gán nhầm vào nhóm nature
    if poi_category == "nature" and re.search(r"\b(homestay|motel|hostel|khach san|nha nghi)\b", nk):
        return True
    return False


def poi_violates_avoid(poi_rec: dict[str, Any], avoid_tag: str, budget_per_stop: float) -> bool:
    cat = poi_rec["poi_category"]
    sub = poi_rec["sub_category"]
    vibes = poi_rec["vibe_set"]
    cost = poi_rec["pred_cost_vnd"]
    dist = poi_rec["dist_to_hub_center_km"]

    if avoid_tag == "avoid_beach":
        return ("beach_island" in vibes) or (sub in {"beach", "bay", "beach_resort", "marina"})
    if avoid_tag == "avoid_mountain":
        return ("mountain_cloud" in vibes) or (sub in {"peak", "waterfall", "cave_entrance", "cliff", "national_park"})
    if avoid_tag == "avoid_nightlife":
        return ("nightlife_market" in vibes) or (sub in {"bar", "pub", "nightclub", "lounge"})
    if avoid_tag == "avoid_expensive":
        return ("luxury_resort" in vibes) or (poi_rec["sig_fine_dining"] == 1) or (cost > max(budget_per_stop * 1.5, 400_000))
    if avoid_tag == "avoid_far_travel":
        return dist > 12.0
    if avoid_tag == "avoid_crowd":
        return (cat == "entertainment" and poi_rec["sig_big_park"] == 1) or (
            sub in {"marketplace", "mall"} and poi_rec["calibrated_popularity"] > 0.45
        )
    return False


def detect_query_cuisine_intent(query_text: str) -> str:
    qn = vn_unaccent(query_text).lower()
    if any(k in qn for k in ("hai san", "seafood", "oc ", "tom hum", "ca hoi", "ca tam")):
        return "seafood"
    if any(k in qn for k in ("dac san", "am thuc", "lau", "nuong", "pho", "bun", "thang co", "binh dan")):
        return "local_vn"
    return "none"


def compute_cuisine_intent_score(poi_rec: dict[str, Any], c_intent: str) -> float:
    if c_intent == "none" or poi_rec["poi_category"] != "food":
        return 0.0
    if c_intent == "seafood":
        if poi_rec["sig_seafood"] == 1:
            return 1.0
        if poi_rec["sig_foreign_cuisine"] == 1:
            return -1.0
        if poi_rec["sig_vietnamese_local"] == 1:
            return 0.35
        return 0.0
    if c_intent == "local_vn":
        if poi_rec["sig_vietnamese_local"] == 1:
            return 0.85
        if poi_rec["sig_foreign_cuisine"] == 1:
            return -0.75
        return 0.0
    return 0.0


class TripPoiRankerEngine:
    """
    AI #2 v2 — Hub-Scoped Candidate Retrieval (Pre-cap 500) + CatBoost YetiRank (29 features)
    + Curated Landmark Ticket Guard + Live STB Services Overlay (0 PyTorch dependency).
    """

    def __init__(self, trip_models_dir: Path):
        self.trip_models_dir = trip_models_dir
        stage2_dir = trip_models_dir / "stage2"
        parquet_path = trip_models_dir / "vietnam_pois_enriched_stage2.parquet"
        stage3_cfg_path = trip_models_dir / "trip_stage3_config.json"

        self.s2_cfg: dict[str, Any] = json.loads((stage2_dir / "stage2_config.json").read_text(encoding="utf-8"))
        self.s3_cfg: dict[str, Any] = json.loads(stage3_cfg_path.read_text(encoding="utf-8")) if stage3_cfg_path.exists() else {}

        self.hub_geo_scopes: dict[str, dict[str, Any]] = dict(self.s2_cfg["hub_geo_scopes"])
        for h_upd, r_upd in (("cao-bang", 75.0), ("phong-nha-ke-bang", 45.0), ("moc-chau", 35.0), ("mang-den", 40.0)):
            if h_upd in self.hub_geo_scopes:
                self.hub_geo_scopes[h_upd]["radius_km"] = r_upd

        self.feature_names: list[str] = self.s2_cfg["ranker"]["feature_names"]
        self.candidate_precap = int(os.getenv("TRIP_CANDIDATE_PRECAP", "500"))

        # Load enriched POI table and keep row alignment with poi_embeddings_svd64.npz
        df = pd.read_parquet(parquet_path).reset_index(drop=True)
        emb_npz = np.load(stage2_dir / self.s2_cfg["embeddings_file"], allow_pickle=False)
        self.poi_emb_64: np.ndarray = emb_npz["embeddings"].astype(np.float32)

        # Apply curated flagship & extended landmark ticket guards
        curated_tickets: list[tuple[str, str, int, int]] = []
        for item in self.s3_cfg.get("curated_flagship_tickets", []):
            curated_tickets.append((item["keyword"], item["province_slug"], int(item["cost_vnd"]), int(item["duration_min"])))
        curated_tickets.extend(EXTENDED_CURATED_TICKETS)

        for kw, prov_req, ticket_vnd, dur_m in curated_tickets:
            m = (
                df["is_activity_poi"]
                & (df["province_slug"] == prov_req)
                & (~df["price_source"].isin(["official_stb", "osm_fee", "curated_flagship_2026"]))
                & df["name_unaccent"].str.contains(re.escape(kw), regex=True, na=False)
            )
            if m.any():
                df.loc[m, "pred_cost_vnd"] = ticket_vnd
                df.loc[m, "pred_cost_low_vnd"] = ticket_vnd
                df.loc[m, "pred_cost_high_vnd"] = ticket_vnd
                df.loc[m, "pred_duration_min"] = dur_m
                df.loc[m, "price_source"] = "curated_flagship_2026"
                df.loc[m, "cost_confidence"] = "high"

        # Precompute cuisine & ranking signals matching Notebook 08/09
        names_unacc = df["name_unaccent"].fillna("").astype(str).tolist()
        subs_low = df["sub_category"].fillna("").astype(str).str.lower().tolist()
        cuis_low = df["cuisine"].fillna("").astype(str).str.lower().tolist()

        df["sig_fine_dining"] = [1 if (RE_FINE.search(nm) or "fine" in cu or "sushi" in cu) else 0 for nm, cu in zip(names_unacc, cuis_low)]
        df["sig_big_park"] = [
            1 if (RE_BIG_PARK.search(nm) or s in {"theme_park", "water_park", "zoo", "aquarium", "cable_car"}) else 0
            for nm, s in zip(names_unacc, subs_low)
        ]
        df["sig_seafood"] = [1 if (RE_SEAFOOD.search(nm) or "seafood" in cu or "fish" in cu) else 0 for nm, cu in zip(names_unacc, cuis_low)]
        df["sig_vietnamese_local"] = [
            1
            if (
                RE_STREET.search(nm)
                or RE_SEAFOOD.search(nm)
                or RE_HOTPOT_BBQ.search(nm)
                or "vietnamese" in cu
                or "local" in cu
                or "dac san" in nm
            )
            else 0
            for nm, cu in zip(names_unacc, cuis_low)
        ]
        df["sig_foreign_cuisine"] = [
            1
            if (
                RE_FOREIGN.search(nm)
                or any(
                    fc in cu
                    for fc in ("mexican", "italian", "pizza", "japanese", "sushi", "indian", "french", "russian", "korean", "burger", "american", "greek", "german")
                )
            )
            else 0
            for nm, cu in zip(names_unacc, cuis_low)
        ]
        df["poi_cat_id"] = df["poi_category"].map(CAT2ID).fillna(0).astype(np.int8)
        df["has_image_f"] = df["image_url"].notna().astype(np.int8)
        df["has_hours_f"] = df["opening_hours_raw"].notna().astype(np.int8)
        df["is_stb_f"] = (df["source"] == "stb_service").astype(np.int8)

        self.tfidf_vec = joblib.load(stage2_dir / self.s2_cfg["tfidf_file"])
        self.poi_tfidf_mat = self.tfidf_vec.transform(df["poi_semantic_text"].fillna("").map(lambda s: vn_unaccent(s).lower()))

        self.cb_ranker = CatBoostRanker()
        self.cb_ranker.load_model(str(stage2_dir / self.s2_cfg["ranker"]["model_file"]))

        # Build fast records and vectorized lookup arrays
        self.records: list[dict[str, Any]] = []
        valid_mask_list: list[bool] = []
        for row in df.to_dict("records"):
            name = str(row.get("name") or "").strip()
            cat = str(row.get("poi_category") or "attraction")
            sub = str(row.get("sub_category") or "").lower()
            src = str(row.get("source") or "osm")
            noise = is_noise_poi(name, cat, sub, src)
            valid_mask_list.append(not noise)

            absa_val = row.get("absa_rating")
            absa_norm = (float(absa_val) / 5.0) if (absa_val is not None and not pd.isna(absa_val)) else 0.0
            svc_id_raw = row.get("service_id")
            svc_id = int(svc_id_raw) if (svc_id_raw is not None and not pd.isna(svc_id_raw)) else None
            img_raw = row.get("image_url")
            img_url = str(img_raw).strip() if (img_raw is not None and not pd.isna(img_raw) and str(img_raw).strip()) else None
            addr_raw = row.get("address")
            addr = str(addr_raw).strip() if (addr_raw is not None and not pd.isna(addr_raw) and str(addr_raw).strip()) else None
            oh_raw = row.get("opening_hours_raw")
            oh = str(oh_raw).strip() if (oh_raw is not None and not pd.isna(oh_raw) and str(oh_raw).strip()) else None
            desc_raw = row.get("description")
            desc = str(desc_raw).strip() if (desc_raw is not None and not pd.isna(desc_raw) and str(desc_raw).strip()) else None

            self.records.append(
                {
                    "external_id": str(row["external_id"]),
                    "source": src,
                    "service_id": svc_id,
                    "stb_type": str(row.get("stb_type") or "").lower(),
                    "is_activity_poi": bool(row.get("is_activity_poi", True)),
                    "name": name,
                    "name_unaccent": str(row.get("name_unaccent") or ""),
                    "name_norm_key": str(row.get("name_norm_key") or normalize_name_key(name)),
                    "province_slug": str(row.get("province_slug") or ""),
                    "province_name": str(row.get("province_name") or ""),
                    "sub_location_slug": str(row.get("sub_location_slug") or "") if not pd.isna(row.get("sub_location_slug")) else None,
                    "address": addr,
                    "lat": float(row["lat"]),
                    "lng": float(row["lng"]),
                    "poi_category": cat,
                    "sub_category": sub,
                    "vibe_set": to_str_set(row.get("vibe_tags")),
                    "slot_set": to_str_set(row.get("suitable_slots")),
                    "opening_hours_raw": oh,
                    "price_source": str(row.get("price_source") or "model_predicted"),
                    "cost_confidence": str(row.get("cost_confidence") or "medium"),
                    "pred_cost_vnd": int(max(0, round(float(row.get("pred_cost_vnd") or 0)))),
                    "pred_cost_low_vnd": int(max(0, round(float(row.get("pred_cost_low_vnd") or 0)))),
                    "pred_cost_high_vnd": int(max(0, round(float(row.get("pred_cost_high_vnd") or 0)))),
                    "pred_duration_min": int(max(30, round(float(row.get("pred_duration_min") or 60)))),
                    "calibrated_popularity": float(row.get("calibrated_popularity") or 0.0),
                    "log1p_sitelinks_cal": math.log1p(max(0.0, float(row.get("wikidata_sitelinks_cal") or 0.0))),
                    "has_image_f": float(row.get("has_image_f") or 0),
                    "has_hours_f": float(row.get("has_hours_f") or 0),
                    "osm_tags_count": float(row.get("osm_tags_count") or 0),
                    "is_stb_f": float(row.get("is_stb_f") or 0),
                    "absa_rating": float(absa_val) if (absa_val is not None and not pd.isna(absa_val)) else None,
                    "absa_rating_norm": absa_norm,
                    "dist_to_hub_center_km": float(row.get("dist_to_hub_center_km") or 0.0),
                    "province_tier": float(row.get("province_tier") or 2.0),
                    "poi_cat_id": float(row.get("poi_cat_id") or 0),
                    "sig_fine_dining": int(row.get("sig_fine_dining") or 0),
                    "sig_big_park": int(row.get("sig_big_park") or 0),
                    "sig_seafood": int(row.get("sig_seafood") or 0),
                    "sig_vietnamese_local": int(row.get("sig_vietnamese_local") or 0),
                    "sig_foreign_cuisine": int(row.get("sig_foreign_cuisine") or 0),
                    "image_url": img_url,
                    "description": desc,
                }
            )

        self.poi_lats = np.array([r["lat"] for r in self.records], dtype=np.float64)
        self.poi_lngs = np.array([r["lng"] for r in self.records], dtype=np.float64)
        self.poi_provs = np.array([r["province_slug"] for r in self.records])
        self.poi_act = np.array([r["is_activity_poi"] for r in self.records], dtype=bool)
        self.poi_stb_type = np.array([r["stb_type"] for r in self.records])
        self.poi_valid = np.array(valid_mask_list, dtype=bool)
        self.poi_pop = np.array([r["calibrated_popularity"] for r in self.records], dtype=np.float32)
        self.poi_is_stb = np.array([r["is_stb_f"] > 0.5 for r in self.records], dtype=bool)
        self.poi_cat_arr = np.array([r["poi_category"] for r in self.records])

    def encode_query_fast(self, query_text: str, cand_indices: np.ndarray | None = None) -> tuple[np.ndarray, Any]:
        """
        Zero-PyTorch fast semantic query encoding (< 1 ms CPU):
        - TF-IDF vector từ `tfidf_vectorizer.joblib` (chính xác 100%).
        - `query_emb_64`: Rocchio semantic centroid từ Top-30 POI có TF-IDF similarity cao nhất
          trong không gian SVD-64 của PhoBERT-v2 -> nằm chuẩn phân phối `POI_EMB_64`.
        """
        q_clean = vn_unaccent(query_text or "").lower()
        q_tfidf = self.tfidf_vec.transform([q_clean])

        if cand_indices is not None and len(cand_indices) > 0:
            sims = self.poi_tfidf_mat[cand_indices].dot(q_tfidf.T).toarray().ravel()
            if sims.size > 0 and float(sims.max()) > 1e-6:
                k = min(30, sims.size)
                top_local = np.argpartition(-sims, k - 1)[:k]
                weights = np.maximum(sims[top_local], 0.0)
                w_sum = float(weights.sum())
                if w_sum > 1e-6:
                    real_idxs = cand_indices[top_local]
                    vec = (self.poi_emb_64[real_idxs] * weights[:, None]).sum(axis=0) / w_sum
                    norm = float(np.linalg.norm(vec))
                    if norm > 1e-8:
                        return (vec / norm).astype(np.float32), q_tfidf

        # Fallback: mean embedding of candidates or zero vector
        if cand_indices is not None and len(cand_indices) > 0:
            vec = self.poi_emb_64[cand_indices[: min(64, len(cand_indices))]].mean(axis=0)
            norm = float(np.linalg.norm(vec))
            if norm > 1e-8:
                return (vec / norm).astype(np.float32), q_tfidf
        return np.zeros((self.poi_emb_64.shape[1],), dtype=np.float32), q_tfidf

    def retrieve_candidates_for_hub(
        self,
        province_slug: str,
        hub_slug: str | None = None,
        activity_only: bool = True,
        precap: int | None = None,
    ) -> np.ndarray:
        """
        Thu hẹp ứng viên theo đúng vùng địa lý hub/đảo + áp dụng Tinh chỉnh #3 (Pre-cap Top 500
        ứng viên cân bằng theo danh mục, luôn giữ 100% dịch vụ STB trong vùng).
        """
        mask = self.poi_valid & (self.poi_provs == province_slug) & (self.poi_stb_type != "vehicle")
        if activity_only:
            mask &= self.poi_act

        if hub_slug and hub_slug in self.hub_geo_scopes:
            scope = self.hub_geo_scopes[hub_slug]
            if "bbox" in scope:
                la0, la1, lo0, lo1 = scope["bbox"]
                mask &= (self.poi_lats >= la0) & (self.poi_lats <= la1) & (self.poi_lngs >= lo0) & (self.poi_lngs <= lo1)
            else:
                c_la, c_lo = scope["center"]
                d_km = haversine_km_vec(c_la, c_lo, self.poi_lats, self.poi_lngs)
                mask &= d_km <= float(scope["radius_km"])

        idxs = np.flatnonzero(mask)
        cap = self.candidate_precap if precap is None else precap
        if not activity_only or cap <= 0 or len(idxs) <= cap:
            return idxs

        # Balanced category pre-cap: luôn giữ toàn bộ STB service, sau đó lấy top popularity mỗi danh mục
        stb_idxs = idxs[self.poi_is_stb[idxs]]
        rem_cap = max(60, cap - len(stb_idxs))
        quotas = {
            "food": int(rem_cap * 0.28),
            "cafe": int(rem_cap * 0.16),
            "attraction": int(rem_cap * 0.22),
            "nature": int(rem_cap * 0.16),
            "entertainment": int(rem_cap * 0.08),
            "shopping_nightlife": int(rem_cap * 0.10),
        }
        picked_chunks = [stb_idxs]
        used_mask = np.zeros(len(idxs), dtype=bool)
        used_mask[self.poi_is_stb[idxs]] = True

        for cat, q_lim in quotas.items():
            cat_local = np.flatnonzero((~used_mask) & (self.poi_cat_arr[idxs] == cat))
            if cat_local.size == 0:
                continue
            cat_global = idxs[cat_local]
            if cat_global.size > q_lim:
                top_k = np.argpartition(-self.poi_pop[cat_global], q_lim - 1)[:q_lim]
                picked_chunks.append(cat_global[top_k])
                used_mask[cat_local[top_k]] = True
            else:
                picked_chunks.append(cat_global)
                used_mask[cat_local] = True

        merged = np.unique(np.concatenate(picked_chunks)) if picked_chunks else idxs[:cap]
        if len(merged) < cap:
            leftover = idxs[~used_mask]
            if leftover.size > 0:
                need = cap - len(merged)
                if leftover.size > need:
                    top_l = np.argpartition(-self.poi_pop[leftover], need - 1)[:need]
                    leftover = leftover[top_l]
                merged = np.unique(np.concatenate([merged, leftover]))
        return merged

    def extract_ranker_features_batch(
        self,
        query_ctx: dict[str, Any],
        query_emb_64: np.ndarray,
        query_tfidf_row: Any,
        cand_indices: np.ndarray,
    ) -> np.ndarray:
        n = len(cand_indices)
        X = np.zeros((n, len(self.feature_names)), dtype=np.float32)
        if n == 0:
            return X

        X[:, 0] = self.poi_emb_64[cand_indices] @ query_emb_64
        X[:, 1] = self.poi_tfidf_mat[cand_indices].dot(query_tfidf_row.T).toarray().ravel()

        q_vibes = set(query_ctx.get("vibe_tags", []))
        q_avoids = set(query_ctx.get("avoid_tags", []))
        slot = str(query_ctx.get("time_slot", "morning"))
        bud_stop = max(float(query_ctx.get("budget_per_stop_vnd", 200_000.0)), 50_000.0)
        is_family_q = (query_ctx.get("group_type") == "family") or ("family_kid_friendly" in q_vibes)
        is_lux_q = "luxury_resort" in q_vibes
        is_bud_q = "budget_backpack" in q_vibes
        c_intent = detect_query_cuisine_intent(str(query_ctx.get("query_text", "")))
        len_qv = max(len(q_vibes), 1)
        is_meal_slot = slot in {"lunch", "dinner"}
        is_cafe_slot = slot in {"morning", "afternoon"}
        is_evening = slot == "evening"

        for i, idx_p in enumerate(cand_indices):
            r = self.records[int(idx_p)]
            p_vibes = r["vibe_set"]
            p_slots = r["slot_set"]
            cat = r["poi_category"]
            is_non_act = not r["is_activity_poi"]

            inter = len(q_vibes & p_vibes)
            union = len(q_vibes | p_vibes)
            X[i, 2] = inter / max(union, 1)
            X[i, 3] = float(inter)
            X[i, 4] = inter / len_qv

            av_cnt = 0
            for a in q_avoids:
                if poi_violates_avoid(r, a, bud_stop):
                    av_cnt += 1
            X[i, 5] = 1.0 if av_cnt > 0 else 0.0
            X[i, 6] = float(av_cnt)

            X[i, 7] = 1.0 if slot in p_slots else 0.0
            X[i, 8] = 1.0 if (is_non_act and slot != "stay") else 0.0
            X[i, 9] = 1.0 if (is_meal_slot and cat == "food") else 0.0
            X[i, 10] = 1.0 if (is_cafe_slot and cat == "cafe") else 0.0
            X[i, 11] = 1.0 if (is_evening and cat == "shopping_nightlife") else 0.0

            cost = float(r["pred_cost_vnd"])
            ratio = cost / bud_stop
            X[i, 12] = min(ratio, 5.0)
            X[i, 13] = math.log1p(max(cost, 0.0))
            X[i, 14] = 1.0 if ((not is_non_act) and ratio > 1.35) else 0.0

            X[i, 15] = r["calibrated_popularity"]
            X[i, 16] = r["log1p_sitelinks_cal"]
            X[i, 17] = r["has_image_f"]
            X[i, 18] = r["has_hours_f"]
            X[i, 19] = r["osm_tags_count"]
            X[i, 20] = r["is_stb_f"]
            X[i, 21] = r["absa_rating_norm"]
            X[i, 22] = r["dist_to_hub_center_km"]
            X[i, 23] = r["province_tier"]
            X[i, 24] = 1.0 if (is_family_q and "family_kid_friendly" in p_vibes) else 0.0
            X[i, 25] = 1.0 if (is_lux_q and "luxury_resort" in p_vibes) else 0.0
            X[i, 26] = 1.0 if (is_bud_q and ("budget_backpack" in p_vibes or cost <= 100_000)) else 0.0
            X[i, 27] = r["poi_cat_id"]
            X[i, 28] = compute_cuisine_intent_score(r, c_intent)
        return X

    def score_candidates_for_slot(
        self,
        parsed_req: dict[str, Any],
        slot: str,
        q_emb_64: np.ndarray,
        q_tfidf_row: Any,
        cand_indices: np.ndarray,
    ) -> np.ndarray:
        if len(cand_indices) == 0:
            return np.zeros((0,), dtype=np.float32)
        days = max(1, int(parsed_req["days_count"]))
        trav = max(1, int(parsed_req["travelers_count"]))
        bud_stop = max(float(parsed_req["budget_vnd"]) / max(days * trav * 5.0, 1.0), 80_000.0)
        q_ctx = {
            "time_slot": slot,
            "vibe_tags": parsed_req.get("vibe_tags", []),
            "avoid_tags": parsed_req.get("avoid_tags", []),
            "group_type": parsed_req.get("group_type", "friends"),
            "budget_per_stop_vnd": bud_stop,
            "query_text": parsed_req.get("clean_query") or parsed_req.get("raw_query") or "",
        }
        X = self.extract_ranker_features_batch(q_ctx, q_emb_64, q_tfidf_row, cand_indices)
        return np.asarray(self.cb_ranker.predict(X), dtype=np.float32)
