import html
import re
import unicodedata

# Exact 7-step Vietnamese preprocessing pipeline shared identically with Notebooks 01-05
DEFAULT_TONE_NORM_MAP = {
    "òa": "oà", "óa": "oá", "ỏa": "oả", "õa": "oã", "ọa": "oạ",
    "òe": "oè", "óe": "oé", "ỏe": "oẻ", "õe": "oẽ", "ọe": "oẹ",
    "ùy": "uỳ", "úy": "uý", "ủy": "uỷ", "ũy": "uỹ", "ụy": "uỵ",
    "Òa": "Oà", "Óa": "Oá", "Ỏa": "Oả", "Õa": "Oã", "Ọa": "Oạ",
    "Òe": "Oè", "Óe": "Oé", "Ỏe": "Oẻ", "Õe": "Oẽ", "Ọe": "Oẹ",
    "Ùy": "Uỳ", "Úy": "Uý", "Ủy": "Uỷ", "Ũy": "Uỹ", "Ụy": "Uỵ",
}

DEFAULT_TRAVEL_TEENCODE_MAP = {
    "ks": "khách sạn", "k/s": "khách sạn", "ksan": "khách sạn",
    "nh": "nhà hàng", "nv": "nhân viên", "nvien": "nhân viên",
    "ko": "không", "k": "không", "kh": "không", "khg": "không", "khong": "không", "k0": "không",
    "đc": "được", "dc": "được", "vs": "với", "bt": "bình thường", "bth": "bình thường", "bthg": "bình thường",
    "mn": "mọi người", "ntn": "như thế nào", "r": "rồi",
    "oke": "ok", "okie": "ok", "okela": "ok", "okê": "ok",
    "dv": "dịch vụ", "dvu": "dịch vụ", "tg": "thời gian", "tgian": "thời gian",
    "wc": "nhà vệ sinh", "nvs": "nhà vệ sinh", "ac": "anh chị",
    "mik": "mình", "mk": "mình", "nhìu": "nhiều", "nhiu": "nhiều",
    "tks": "cảm ơn", "thanks": "cảm ơn", "cx": "cũng", "wa": "quá",
    "đag": "đang", "nhg": "nhưng", "nhug": "nhưng",
}

URL_PATTERN = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
HTML_TAG_PATTERN = re.compile(r"<[^>]+>")
ZERO_WIDTH_PATTERN = re.compile(r"[\u200b\u200c\u200d\ufeff]")
ELONGATION_PATTERN = re.compile(r"([a-zA-ZÀ-ỹ])\1{2,}")
# Protect currency shorthand like "800 k" / "500 k" before mapping standalone "k" -> "không"
NUMERIC_K_SUFFIX_PATTERN = re.compile(r"(\d)\s+k(?![\wÀ-ỹ])", re.IGNORECASE)


class VietnamesePreprocessor:
    def __init__(self, tone_norm_map: dict | None = None, teencode_map: dict | None = None):
        self.tone_map = tone_norm_map or DEFAULT_TONE_NORM_MAP
        self.teencode_map = teencode_map or DEFAULT_TRAVEL_TEENCODE_MAP
        self.tone_pattern = re.compile("|".join(re.escape(k) for k in self.tone_map.keys()))
        self.teencode_pattern = re.compile(
            r"(?<![\wÀ-ỹ])("
            + "|".join(re.escape(k) for k in sorted(self.teencode_map.keys(), key=len, reverse=True))
            + r")(?![\wÀ-ỹ])",
            re.IGNORECASE,
        )

    def clean(self, text: str) -> str:
        s = html.unescape(str(text or ""))
        s = HTML_TAG_PATTERN.sub(" ", s)
        s = URL_PATTERN.sub(" ", s)
        s = ZERO_WIDTH_PATTERN.sub("", s)
        s = unicodedata.normalize("NFC", s)
        s = self.tone_pattern.sub(lambda m: self.tone_map[m.group(0)], s)
        s = ELONGATION_PATTERN.sub(r"\1", s)
        s = NUMERIC_K_SUFFIX_PATTERN.sub(r"\1k", s)
        s = self.teencode_pattern.sub(lambda m: self.teencode_map[m.group(1).lower()], s)
        return re.sub(r"\s+", " ", s).strip()
