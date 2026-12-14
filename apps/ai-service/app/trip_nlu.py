from collections import defaultdict
import json
import os
from pathlib import Path
import re
import time
from typing import Any
import unicodedata

import numpy as np
import onnxruntime as ort
from pyvi import ViTokenizer
from transformers import AutoTokenizer

NUMERIC_K_SUFFIX_PATTERN = re.compile(r"(\d)\s+k(?![\wÀ-ỹ])", re.IGNORECASE)

# Bảng ánh xạ Địa danh chuẩn 34 Tỉnh/Thành (Nghị quyết 202/2025/QH15) + 28+ Hub du lịch
DESTINATION_ALIAS_TO_GEO: dict[str, tuple[str, str | None]] = {
    "ha noi": ("ha-noi", "ha-noi"),
    "hn": ("ha-noi", "ha-noi"),
    "thu do": ("ha-noi", "ha-noi"),
    "tp hcm": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "tphcm": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "hcm": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "sai gon": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "saigon": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "sg": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "ho chi minh": ("tp-ho-chi-minh", "tp-ho-chi-minh"),
    "vung tau": ("tp-ho-chi-minh", "vung-tau"),
    "ba ria": ("tp-ho-chi-minh", "vung-tau"),
    "con dao": ("tp-ho-chi-minh", "con-dao"),
    "da nang hoi an": ("da-nang", "da-nang-hoi-an"),
    "da nang": ("da-nang", "da-nang"),
    "danang": ("da-nang", "da-nang"),
    "dn": ("da-nang", "da-nang"),
    "hoi an": ("da-nang", "hoi-an"),
    "quang nam": ("da-nang", "da-nang-hoi-an"),
    "da lat": ("lam-dong", "da-lat"),
    "dalat": ("lam-dong", "da-lat"),
    "dl": ("lam-dong", "da-lat"),
    "lam dong": ("lam-dong", "da-lat"),
    "mui ne": ("lam-dong", "mui-ne-phan-thiet"),
    "phan thiet": ("lam-dong", "mui-ne-phan-thiet"),
    "binh thuan": ("lam-dong", "mui-ne-phan-thiet"),
    "ta dung": ("lam-dong", None),
    "dak nong": ("lam-dong", None),
    "phu quoc": ("an-giang", "phu-quoc"),
    "pq": ("an-giang", "phu-quoc"),
    "kien giang": ("an-giang", "phu-quoc"),
    "an giang": ("an-giang", None),
    "chau doc": ("an-giang", None),
    "nha trang": ("khanh-hoa", "nha-trang"),
    "nt": ("khanh-hoa", "nha-trang"),
    "khanh hoa": ("khanh-hoa", "nha-trang"),
    "vinh hy": ("khanh-hoa", "vinh-hy"),
    "ninh thuan": ("khanh-hoa", "vinh-hy"),
    "phan rang": ("khanh-hoa", "vinh-hy"),
    "hue": ("hue", "hue"),
    "co do hue": ("hue", "hue"),
    "thua thien hue": ("hue", "hue"),
    "sa pa": ("lao-cai", "sa-pa"),
    "sapa": ("lao-cai", "sa-pa"),
    "lao cai": ("lao-cai", "sa-pa"),
    "mu cang chai": ("lao-cai", None),
    "yen bai": ("lao-cai", None),
    "ha long": ("quang-ninh", "vinh-ha-long"),
    "vinh ha long": ("quang-ninh", "vinh-ha-long"),
    "quang ninh": ("quang-ninh", "vinh-ha-long"),
    "cat ba": ("hai-phong", "cat-ba"),
    "hai phong": ("hai-phong", "hai-phong"),
    "haiphong": ("hai-phong", "hai-phong"),
    "ninh binh": ("ninh-binh", "ninh-binh"),
    "trang an": ("ninh-binh", "ninh-binh"),
    "tam coc": ("ninh-binh", "ninh-binh"),
    "quy nhon": ("gia-lai", "quy-nhon-ky-co"),
    "ky co": ("gia-lai", "quy-nhon-ky-co"),
    "binh dinh": ("gia-lai", "quy-nhon-ky-co"),
    "gia lai": ("gia-lai", None),
    "pleiku": ("gia-lai", None),
    "phu yen": ("dak-lak", "tuy-hoa-ganh-da-dia"),
    "tuy hoa": ("dak-lak", "tuy-hoa-ganh-da-dia"),
    "ganh da dia": ("dak-lak", "tuy-hoa-ganh-da-dia"),
    "buon ma thuot": ("dak-lak", "buon-ma-thuot"),
    "dak lak": ("dak-lak", "buon-ma-thuot"),
    "phong nha": ("quang-tri", "phong-nha-ke-bang"),
    "quang binh": ("quang-tri", "phong-nha-ke-bang"),
    "quang tri": ("quang-tri", "phong-nha-ke-bang"),
    "mang den": ("quang-ngai", "mang-den"),
    "kon tum": ("quang-ngai", "mang-den"),
    "quang ngai": ("quang-ngai", None),
    "ly son": ("quang-ngai", None),
    "can tho": ("can-tho", "can-tho"),
    "cantho": ("can-tho", "can-tho"),
    "tay do": ("can-tho", "can-tho"),
    "ha giang": ("tuyen-quang", "dong-van"),
    "dong van": ("tuyen-quang", "dong-van"),
    "tuyen quang": ("tuyen-quang", None),
    "moc chau": ("son-la", "moc-chau"),
    "son la": ("son-la", "moc-chau"),
    "ta xua": ("son-la", "moc-chau"),
    "tam dao": ("phu-tho", "tam-dao"),
    "mai chau": ("phu-tho", None),
    "phu tho": ("phu-tho", None),
    "cao bang": ("cao-bang", "cao-bang"),
    "ban gioc": ("cao-bang", "cao-bang"),
}


def vn_unaccent(text: str) -> str:
    s = unicodedata.normalize("NFD", str(text or ""))
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return s.replace("đ", "d").replace("Đ", "D")


def parse_budget_vnd_safe(span_text: str, full_text: str = "") -> int | None:
    for txt in (span_text, full_text):
        if not txt:
            continue
        s = vn_unaccent(str(txt)).lower().replace(",", ".")
        s = NUMERIC_K_SUFFIX_PATTERN.sub(r"\1k", s)
        m = re.search(r"(\d+(?:\.\d+)?)\s*(?:tr|trieu|cu)(?:\s*(\d))?", s)
        if m:
            base = float(m.group(1)) * 1_000_000
            if m.group(2):
                base += int(m.group(2)) * 100_000
            return int(round(base))
        m2 = re.search(r"(\d+(?:\.\d+)?)\s*(?:k|nghin|ngan)\b", s)
        if m2:
            return int(round(float(m2.group(1)) * 1_000))
        m3 = re.search(r"(\d{6,9})\s*(?:d|vnd)?\b", s.replace(".", ""))
        if m3:
            return int(m3.group(1))
    return None


def parse_days_safe(span_text: str, full_text: str = "") -> int:
    for txt in (span_text, full_text):
        if not txt:
            continue
        s = vn_unaccent(str(txt)).lower()
        if re.search(r"\b(?:1|mot)\s*tuan\b", s):
            return 7
        if re.search(r"\b(?:2|hai)\s*tuan\b", s):
            return 14
        m = re.search(r"(\d+)\s*(?:n\d*d|ngay)", s)
        if m:
            return int(np.clip(int(m.group(1)), 1, 14))
        if "cuoi tuan" in s:
            return 2
    return 2


def parse_travelers_safe(span_text: str, full_text: str = "", group_type: str = "friends") -> int:
    for txt in (span_text, full_text):
        if not txt:
            continue
        s = vn_unaccent(str(txt)).lower()
        m = re.search(r"(\d+)\s*(?:nguoi|ban|khach|thanh vien|dua)", s)
        if m:
            return int(np.clip(int(m.group(1)), 1, 20))
    if group_type == "solo":
        return 1
    if group_type == "couple":
        return 2
    if group_type == "family":
        return 4
    return 2


def parse_max_pois_safe(span_text: str, full_text: str = "") -> int | None:
    for txt in (span_text, full_text):
        if not txt:
            continue
        s = vn_unaccent(str(txt)).lower()
        m = re.search(
            r"(?:moi ngay|1 ngay|toi da|khoang|tam)?\s*(\d+)\s*(?:dia diem|diem|cho|noi)(?:\s*/\s*ngay|\s*moi ngay|\s*1 ngay)?",
            s,
        )
        if m:
            val = int(m.group(1))
            if 2 <= val <= 8:
                return val
    return None


class TravelNLUOnnxEngine:
    """
    AI #1 — Vietnamese Travel NLU (PhoBERT-v2 12L Multi-Task ONNX QUInt8).
    Trích xuất đồng thời: 5 BIO slots (gồm MAX_POIS_PER_DAY), group_type, pace, 12 vibe_tags, 6 avoid_tags.
    """

    def __init__(self, bundle_dir: Path, geo_catalog_path: Path | None = None):
        cfg_path = bundle_dir / "nlu_config.json"
        if not cfg_path.exists():
            raise FileNotFoundError(f"Missing nlu_config.json at {cfg_path}")

        self.cfg: dict[str, Any] = json.loads(cfg_path.read_text(encoding="utf-8"))
        self.tok = AutoTokenizer.from_pretrained(str(bundle_dir / self.cfg["tokenizer_dir"]), use_fast=False)

        self.intra_threads = int(os.getenv("ORT_INTRA_THREADS", min(4, os.cpu_count() or 2)))
        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = self.intra_threads
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

        self.onnx_file = str(self.cfg["onnx_file"])
        self.sess = ort.InferenceSession(
            str(bundle_dir / self.onnx_file),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )

        self.bio_labels: list[str] = self.cfg["bio_labels"]
        self.group_labels: list[str] = self.cfg["group_labels"]
        self.pace_labels: list[str] = self.cfg["pace_labels"]
        self.vibe_tags: list[str] = self.cfg["vibe_tags"]
        self.avoid_tags: list[str] = self.cfg["avoid_tags"]
        self.pref_thrs = np.array(self.cfg["pref_thresholds"], dtype=np.float32)
        self.max_len = int(self.cfg["max_length"])
        self.use_pyvi = bool(self.cfg.get("use_pyvi", True))

        prep_cfg = self.cfg.get("preprocessing", {})
        self.tone_norm_map: dict[str, str] = prep_cfg.get("tone_norm_map", {})
        self.teencode_map: dict[str, str] = prep_cfg.get("travel_teencode_map", {})

        # Hợp nhất alias từ vietnam_geo_catalog.json (34 tỉnh NQ 202/2025/QH15) + DESTINATION_ALIAS_TO_GEO
        self.alias_to_geo: dict[str, tuple[str, str | None]] = dict(DESTINATION_ALIAS_TO_GEO)
        self.province_names: dict[str, str] = {}
        if geo_catalog_path and geo_catalog_path.exists():
            cat = json.loads(geo_catalog_path.read_text(encoding="utf-8"))
            for p in cat.get("provinces_34", []):
                slug = p["slug"]
                self.province_names[slug] = p["name"]
                for alias in p.get("aliases", []):
                    norm_a = re.sub(r"[^a-z0-9]+", " ", vn_unaccent(alias).lower()).strip()
                    if norm_a and norm_a not in self.alias_to_geo:
                        self.alias_to_geo[norm_a] = (slug, None)
        self._sorted_aliases = sorted(self.alias_to_geo.keys(), key=len, reverse=True)

        # Warmup 1 lượt để các request thật không dính cold-start
        self.parse("Đi Đà Lạt 3 ngày 2 đêm 5 triệu 2 người thích cafe chill")

    def preprocess(self, text: str) -> str:
        s = unicodedata.normalize("NFC", str(text or "").strip())
        for old_tone, new_tone in self.tone_norm_map.items():
            if old_tone in s:
                s = s.replace(old_tone, new_tone)
        s = NUMERIC_K_SUFFIX_PATTERN.sub(r"\1k", s)
        toks = []
        for w in s.split():
            lw = w.lower()
            if lw in self.teencode_map and not re.match(r"^\d+k$", lw):
                toks.append(self.teencode_map[lw])
            else:
                toks.append(w)
        return " ".join(toks)

    def normalize_destination_to_geo(self, span_text: str, full_text: str = "") -> tuple[str, str | None, bool]:
        for cand in (span_text, full_text):
            clean = re.sub(r"[^a-z0-9]+", " ", vn_unaccent(str(cand or "")).lower()).strip()
            if not clean:
                continue
            for alias in self._sorted_aliases:
                if re.search(rf"(?:^|\s){re.escape(alias)}(?:\s|$)", clean):
                    prov, hub = self.alias_to_geo[alias]
                    return (prov, hub, True)
        return ("da-nang", "da-nang", False)

    def parse(self, raw_query: str) -> dict[str, Any]:
        t0 = time.perf_counter()
        clean_q = self.preprocess(raw_query)
        t1 = time.perf_counter()

        seg_q = ViTokenizer.tokenize(clean_q) if self.use_pyvi else clean_q
        t2 = time.perf_counter()

        enc = self.tok(
            seg_q,
            padding="max_length",
            truncation=True,
            max_length=self.max_len,
            return_tensors="np",
        )
        inp_ids = enc["input_ids"].astype(np.int64)
        att_msk = enc["attention_mask"].astype(np.int64)
        t3 = time.perf_counter()

        slot_logits, group_logits, pace_logits, vibe_logits, avoid_logits = self.sess.run(
            None, {"input_ids": inp_ids, "attention_mask": att_msk}
        )
        t4 = time.perf_counter()

        # Decode BIO spans
        tokens_str = self.tok.convert_ids_to_tokens(inp_ids[0].tolist())
        slot_pred_ids = np.argmax(slot_logits[0], axis=-1).tolist()
        spans: dict[str, list[str]] = defaultdict(list)
        cur_ent: str | None = None
        cur_toks: list[str] = []
        for tok_s, pid, m in zip(tokens_str, slot_pred_ids, att_msk[0].tolist()):
            if m == 0 or tok_s in {"<s>", "</s>", "<pad>", "<unk>"}:
                continue
            lbl = self.bio_labels[pid]
            tok_clean = tok_s.replace("@@", "").replace("_", " ")
            if lbl.startswith("B-"):
                if cur_ent:
                    spans[cur_ent].append(" ".join(cur_toks).strip())
                cur_ent = lbl[2:]
                cur_toks = [tok_clean]
            elif lbl.startswith("I-") and cur_ent == lbl[2:]:
                cur_toks.append(tok_clean)
            else:
                if cur_ent:
                    spans[cur_ent].append(" ".join(cur_toks).strip())
                cur_ent, cur_toks = None, []
        if cur_ent:
            spans[cur_ent].append(" ".join(cur_toks).strip())

        group_type = self.group_labels[int(np.argmax(group_logits[0]))]
        pace = self.pace_labels[int(np.argmax(pace_logits[0]))]
        vibe_probs = 1.0 / (1.0 + np.exp(-vibe_logits[0]))
        avoid_probs = 1.0 / (1.0 + np.exp(-avoid_logits[0]))
        vibe_thrs = self.pref_thrs[: len(self.vibe_tags)]
        avoid_thrs = self.pref_thrs[len(self.vibe_tags) :]

        pred_vibes = [t for t, p, th in zip(self.vibe_tags, vibe_probs, vibe_thrs) if p >= th]
        if not pred_vibes:
            pred_vibes = [self.vibe_tags[int(np.argmax(vibe_probs))]]
        pred_avoids = [t for t, p, th in zip(self.avoid_tags, avoid_probs, avoid_thrs) if p >= th]

        dest_span = " ".join(spans.get("DESTINATION", []))
        prov_slug, hub_slug, dest_matched = self.normalize_destination_to_geo(dest_span, clean_q)
        days_count = parse_days_safe(" ".join(spans.get("DURATION_DAYS", [])), clean_q)
        travelers = parse_travelers_safe(" ".join(spans.get("TRAVELERS", [])), clean_q, group_type)
        budget_vnd = parse_budget_vnd_safe(" ".join(spans.get("BUDGET", [])), clean_q)
        budget_inferred = False
        if budget_vnd is None:
            budget_vnd = int(days_count * travelers * 1_200_000)
            budget_inferred = True
        if re.search(r"(?:/nguoi|moi nguoi|1 nguoi)", vn_unaccent(clean_q).lower()) and travelers > 1:
            budget_vnd = int(budget_vnd * travelers)
        max_pois_per_day = parse_max_pois_safe(" ".join(spans.get("MAX_POIS_PER_DAY", [])), clean_q)
        t5 = time.perf_counter()

        return {
            "raw_query": raw_query,
            "clean_query": clean_q,
            "province_slug": prov_slug,
            "province_name": self.province_names.get(prov_slug, prov_slug),
            "hub_slug": hub_slug,
            "destination_matched": dest_matched,
            "days_count": days_count,
            "travelers_count": travelers,
            "budget_vnd": int(budget_vnd),
            "budget_inferred": budget_inferred,
            "max_pois_per_day": max_pois_per_day,
            "group_type": group_type,
            "pace": pace,
            "vibe_tags": pred_vibes,
            "avoid_tags": pred_avoids,
            "raw_spans": dict(spans),
            "model_variant": self.cfg.get("selected_variant", "teacher_12L"),
            "latency_breakdown_ms": {
                "preprocess_ms": round((t1 - t0) * 1000.0, 2),
                "pyvi_tokenize_ms": round((t2 - t1) * 1000.0, 2),
                "hf_tokenize_ms": round((t3 - t2) * 1000.0, 2),
                "ort_session_ms": round((t4 - t3) * 1000.0, 2),
                "postprocess_ms": round((t5 - t4) * 1000.0, 2),
                "total_ms": round((t5 - t0) * 1000.0, 2),
            },
        }
