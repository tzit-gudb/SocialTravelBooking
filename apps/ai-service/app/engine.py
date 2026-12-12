import json
import os
import re
import time
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

from app.preprocessing import VietnamesePreprocessor

STOPWORD_KEYWORDS = {
    "và", "là", "của", "có", "ở", "tại", "với", "cho", "nhưng", "mà", "thì",
    "rất", "hơi", "khá", "quá", "lắm", "được", "các", "những", "một", "này",
    "đó", "cũng", "vẫn", "đã", "đang", "sẽ", "về", "khi", "để", "nên", "vì",
    "mình", "tôi", "bạn", "nha", "nhé", "ạ", "luôn", "còn", "từ", "đến",
}


def _softmax(x: np.ndarray, axis: int = -1) -> np.ndarray:
    shifted = x - np.max(x, axis=axis, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=axis, keepdims=True)


def _load_safe_tokenizer(path: Path):
    try:
        return AutoTokenizer.from_pretrained(str(path))
    except Exception:
        return AutoTokenizer.from_pretrained(str(path), use_fast=False)


class OnnxProductionEngine:
    """
    Pure ONNXRuntime CPU inference engine for PA1 architecture:
    - ABSA: BamiBERT 4A Hybrid INT8 + ViSoBERT 4A Hybrid INT8 (Per-Aspect Soft Voting + Attention Keywords)
    - Auto-Moderation: ViSoBERT 5A Pretrained INT8 (2-Tier Context-Aware Thresholds)
    """

    def __init__(self, models_dir: Path):
        self.models_dir = models_dir
        cfg_path = models_dir / "production_config.json"
        if not cfg_path.exists():
            raise FileNotFoundError(f"Missing production_config.json at {cfg_path}")

        self.config: dict[str, Any] = json.loads(cfg_path.read_text(encoding="utf-8"))
        self.aspects: list[str] = self.config["unified_aspects"]
        self.aspect2idx = {a: i for i, a in enumerate(self.aspects)}
        self.absa_id2label = {int(k): v for k, v in self.config["absa_id2label"].items()}
        self.mod_id2label = {int(k): v for k, v in self.config["mod_id2label"].items()}
        self.service_type_aspects: dict[str, list[str]] = self.config["service_type_aspects"]

        w_map = self.config["absa_ensemble_w_bami_per_aspect"]
        self.w_bami_col = np.array([float(w_map[a]) for a in self.aspects], dtype=np.float32).reshape(len(self.aspects), 1)

        mod_th = self.config.get("moderation_thresholds", {})
        self.t_flag_social = float(os.getenv("MOD_FLAG_THRESHOLD_SOCIAL", mod_th.get("t_flag_toxic_prob", 0.34)))
        self.t_flag_review = float(os.getenv("MOD_FLAG_THRESHOLD_REVIEW", 0.42))
        self.t_hide_toxic = float(os.getenv("MOD_HIDE_THRESHOLD_TOXIC", mod_th.get("t_hide_toxic_prob", 0.75)))
        self.t_hide_hate = float(os.getenv("MOD_HIDE_THRESHOLD_HATE", mod_th.get("t_hide_hate_prob", 0.55)))

        self.max_len_absa = int(self.config.get("max_length", {}).get("absa", 256))
        self.max_len_mod = int(self.config.get("max_length", {}).get("moderation", 128))

        prep_cfg = self.config.get("preprocessing", {})
        self.preprocessor = VietnamesePreprocessor(
            tone_norm_map=prep_cfg.get("tone_norm_map"),
            teencode_map=prep_cfg.get("travel_teencode_map"),
        )

        # Load offline tokenizers
        tok_cfg = self.config["tokenizers"]
        self.tok_bami = _load_safe_tokenizer(models_dir / tok_cfg["bamibert"])
        self.tok_viso = _load_safe_tokenizer(models_dir / tok_cfg["visobert"])

        # Configure ONNXRuntime CPU sessions
        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = int(os.getenv("ORT_INTRA_THREADS", min(4, os.cpu_count() or 2)))
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

        onnx_cfg = self.config["onnx_files"]
        self.sess_absa_bami = ort.InferenceSession(
            str(models_dir / onnx_cfg["absa_bamibert"]),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        self.sess_absa_viso = ort.InferenceSession(
            str(models_dir / onnx_cfg["absa_visobert"]),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        self.sess_mod_viso = ort.InferenceSession(
            str(models_dir / onnx_cfg["moderation_visobert"]),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )

        # Warmup once so first real HTTP request is fast
        self.predict_moderation("Xin chào, dịch vụ tốt.", context="social")
        self.predict_absa("Phòng sạch đẹp, nhân viên nhiệt tình.", service_type="hotel")

    def _extract_utf8_attention_keywords(
        self,
        input_ids: list[int],
        attn_weights: np.ndarray,
    ) -> tuple[list[str], np.ndarray]:
        """
        Properly decode Byte-Level BPE subwords from BamiBERT back into crisp UTF-8 Vietnamese words
        using tokenizer.decode() on each grouped word's token IDs (fixing mojibake like 'PhÃ²ng' -> 'Phòng').
        """
        raw_tokens = self.tok_bami.convert_ids_to_tokens(input_ids)
        special_ids = set(self.tok_bami.all_special_ids)

        word_id_groups: list[list[int]] = []
        word_attn_groups: list[np.ndarray] = []

        for idx, (tok_id, tok_str) in enumerate(zip(input_ids, raw_tokens)):
            if tok_id in special_ids:
                continue
            is_new_word = tok_str.startswith(("Ġ", "▁")) or len(word_id_groups) == 0
            if is_new_word:
                word_id_groups.append([tok_id])
                word_attn_groups.append(attn_weights[:, idx].copy())
            else:
                word_id_groups[-1].append(tok_id)
                word_attn_groups[-1] += attn_weights[:, idx]

        words: list[str] = []
        valid_attns: list[np.ndarray] = []
        for ids, att in zip(word_id_groups, word_attn_groups):
            decoded = self.tok_bami.decode(ids, skip_special_tokens=True).strip()
            cleaned = re.sub(r"^[^\wÀ-ỹ]+|[^\wÀ-ỹ]+$", "", decoded)
            if len(cleaned) >= 2:
                words.append(cleaned)
                valid_attns.append(att)

        if not words:
            return [], np.zeros((len(self.aspects), 0), dtype=np.float32)

        return words, np.stack(valid_attns, axis=1)

    def predict_absa(self, text: str, service_type: str = "hotel") -> dict[str, Any]:
        t0 = time.perf_counter()
        clean = self.preprocessor.clean(text)
        norm_type = str(service_type or "hotel").strip().lower()
        allowed_aspects = self.service_type_aspects.get(norm_type, self.aspects)

        if not clean:
            return {
                "service_type": norm_type,
                "clean_text": "",
                "overall_score": None,
                "aspects": {},
                "latency_ms": 0.0,
            }

        enc_b = self.tok_bami(clean, truncation=True, max_length=self.max_len_absa, return_tensors="np")
        enc_v = self.tok_viso(clean, truncation=True, max_length=self.max_len_absa, return_tensors="np")

        logits_b, attn_b = self.sess_absa_bami.run(
            None,
            {
                "input_ids": enc_b["input_ids"].astype(np.int64),
                "attention_mask": enc_b["attention_mask"].astype(np.int64),
            },
        )
        logits_v, _ = self.sess_absa_viso.run(
            None,
            {
                "input_ids": enc_v["input_ids"].astype(np.int64),
                "attention_mask": enc_v["attention_mask"].astype(np.int64),
            },
        )

        probs_b = _softmax(logits_b[0], axis=-1)
        probs_v = _softmax(logits_v[0], axis=-1)
        probs = self.w_bami_col * probs_b + (1.0 - self.w_bami_col) * probs_v  # [6, 4]

        words, attn_mat = self._extract_utf8_attention_keywords(enc_b["input_ids"][0].tolist(), attn_b[0])

        aspects_out: dict[str, dict[str, Any]] = {}
        active_scores: list[float] = []

        for asp in allowed_aspects:
            k = self.aspect2idx[asp]
            p_k = probs[k]
            pred_cls = int(np.argmax(p_k))
            polarity = self.absa_id2label[pred_cls]

            if pred_cls == 0:
                continue

            p_pos, p_neu, p_neg = float(p_k[1]), float(p_k[2]), float(p_k[3])
            s_pol = max(p_pos + p_neu + p_neg, 1e-6)
            soft_score = round((5.0 * p_pos + 3.0 * p_neu + 1.0 * p_neg) / s_pol, 2)
            active_scores.append(soft_score)

            top_keywords: list[str] = []
            if len(words) > 0:
                ranked = np.argsort(attn_mat[k])[::-1]
                seen_kw = set()
                for idx_w in ranked:
                    w = words[int(idx_w)]
                    low = w.lower()
                    if low in STOPWORD_KEYWORDS or low in seen_kw:
                        continue
                    seen_kw.add(low)
                    top_keywords.append(w)
                    if len(top_keywords) >= 4:
                        break

            aspects_out[asp] = {
                "polarity": polarity,
                "soft_score": soft_score,
                "confidence": round(float(p_k[pred_cls]), 3),
                "prob_positive": round(p_pos, 3),
                "prob_neutral": round(p_neu, 3),
                "prob_negative": round(p_neg, 3),
                "keywords": top_keywords,
            }

        overall_score = round(float(np.mean(active_scores)), 2) if active_scores else None
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        return {
            "service_type": norm_type,
            "clean_text": clean,
            "overall_score": overall_score,
            "aspects": aspects_out,
            "latency_ms": latency_ms,
        }

    def predict_moderation(self, text: str, context: str = "social") -> dict[str, Any]:
        t0 = time.perf_counter()
        clean = self.preprocessor.clean(text)
        norm_ctx = "review" if str(context or "").strip().lower() == "review" else "social"

        if not clean:
            return {
                "label": "CLEAN",
                "action": "APPROVE",
                "toxic_prob": 0.0,
                "probs": {"clean": 1.0, "offensive": 0.0, "hate": 0.0},
                "context": norm_ctx,
                "latency_ms": 0.0,
            }

        enc = self.tok_viso(clean, truncation=True, max_length=self.max_len_mod, return_tensors="np")
        logits = self.sess_mod_viso.run(
            None,
            {
                "input_ids": enc["input_ids"].astype(np.int64),
                "attention_mask": enc["attention_mask"].astype(np.int64),
            },
        )[0]
        probs = _softmax(logits[0], axis=-1)

        p_clean, p_off, p_hate = float(probs[0]), float(probs[1]), float(probs[2])
        toxic_prob = float(p_off + p_hate)
        pred_label = self.mod_id2label[int(np.argmax(probs))]
        t_flag = self.t_flag_review if norm_ctx == "review" else self.t_flag_social

        if toxic_prob >= self.t_hide_toxic or p_hate >= self.t_hide_hate:
            action = "AUTO_HIDE"
            if pred_label == "CLEAN":
                pred_label = "HATE" if p_hate >= p_off else "OFFENSIVE"
        elif toxic_prob >= t_flag:
            action = "FLAG_REVIEW_ADMIN"
            if pred_label == "CLEAN":
                pred_label = "OFFENSIVE" if p_off >= p_hate else "HATE"
        else:
            action = "APPROVE"

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {
            "label": pred_label,
            "action": action,
            "toxic_prob": round(toxic_prob, 3),
            "probs": {
                "clean": round(p_clean, 3),
                "offensive": round(p_off, 3),
                "hate": round(p_hate, 3),
            },
            "context": norm_ctx,
            "latency_ms": latency_ms,
        }
