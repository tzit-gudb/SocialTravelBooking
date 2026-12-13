"""
Chặng 4 — Official Docker Deployment Latency Benchmark cho `stb_ai_service`
Đo p50 / p95 / p99 / mean E2E (preprocess + pyvi + tokenize + session.run + HTTP)
khi rảnh (concurrency=1) và khi có tải đồng thời (concurrency=4, 8) để đóng `deployment_latency_gate`.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import platform
import statistics
import time
import urllib.request

BASE_URL = os.getenv("AI_BENCH_URL", "http://127.0.0.1:8001").rstrip("/")
OUT_PATH = Path(
    os.getenv(
        "AI_BENCH_OUT",
        Path(__file__).resolve().parents[3] / "docs" / "ai-trip-planner" / "stage4_docker_latency_benchmark.json",
    )
)

NLU_PROMPTS_20 = [
    "Đi Đà Lạt 3 ngày 2 đêm cho 2 người, ngân sách 5 triệu, thích săn mây cafe chill, tránh đông đúc",
    "Phú Quốc 3n2d gia đình 4 người 15tr muốn đi biển đảo ăn hải sản, mỗi ngày tối đa 4 điểm, tránh bar đêm",
    "Lên Sa Pa 2n1d 1 người 2tr5 phượt tiết kiệm ngắm núi rừng săn mây",
    "Đi Huế 2 ngày 2 người 4 triệu tham quan di sản chùa cổ gần trung tâm, tránh đi xa",
    "Đà Nẵng Hội An 4 ngày 3 đêm nhóm 4 bạn 12 triệu thích biển ẩm thực và chợ đêm",
    "Nha Trang 3 ngày 2 người 6tr ăn hải sản ngon nhưng ko thik tắm biển",
    "Đi Hà Nội cuối tuần 2 người 3tr ăn phở bún chả dạo phố cổ cafe chill",
    "Quy Nhơn 3 ngày 2 đêm 2 người 5tr5 ngắm biển Kỳ Co Eo Gió chụp hình sống ảo",
    "Ninh Bình 2 ngày 1 đêm gia đình 4 người 6 triệu đi Tràng An Tam Cốc nhẹ nhàng mỗi ngày 3 điểm",
    "Mũi Né Phan Thiết 2n1d cặp đôi 4tr nghỉ dưỡng biển chụp hình",
    "Cần Thơ 2 ngày 2 người 3 triệu đi chợ nổi Cái Răng ăn đặc sản miền Tây",
    "Vũng Tàu 2n1d nhóm 5 bạn 4tr tắm biển ăn hải sản bình dân tránh đắt đỏ",
    "Hạ Long 2 ngày 1 đêm gia đình 4 người 9tr tham quan vịnh vui chơi công viên",
    "Cát Bà Hải Phòng 3 ngày 2 người 5tr tắm biển thiên nhiên tránh ồn ào",
    "Măng Đen Kon Tum 3n2d 2 người 4tr5 săn mây cafe chill yên tĩnh",
    "Phong Nha Quảng Bình 2 ngày 3 người 5tr khám phá hang động thiên nhiên",
    "Cao Bằng 3 ngày 2 người 5 triệu thác Bản Giốc Pác Bó phượt tiết kiệm",
    "Mộc Châu 2n1d cặp đôi 3tr5 đồi chè săn mây chụp ảnh sống ảo",
    "Côn Đảo 3 ngày 2 đêm 2 người 10tr nghỉ dưỡng biển và di tích lịch sử",
    "TP HCM Sài Gòn 2 ngày 2 người 4tr ăn ngon cafe đẹp dạo phố đi bộ buổi tối",
]

GENERATE_PROMPTS_12 = NLU_PROMPTS_20[:12]


def _http_json(method: str, path: str, payload: dict | None = None) -> tuple[dict, float]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        method=method,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    t0 = time.perf_counter()
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return body, elapsed_ms


def _pct(vals: list[float], p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int(round((p / 100.0) * (len(s) - 1)))))
    return round(float(s[idx]), 2)


def _stats(vals: list[float]) -> dict[str, float]:
    return {
        "n": len(vals),
        "mean_ms": round(float(statistics.mean(vals)), 2) if vals else 0.0,
        "p50_ms": _pct(vals, 50),
        "p95_ms": _pct(vals, 95),
        "p99_ms": _pct(vals, 99),
        "min_ms": round(float(min(vals)), 2) if vals else 0.0,
        "max_ms": round(float(max(vals)), 2) if vals else 0.0,
    }


def bench_nlu(concurrency: int, repeats: int = 3) -> dict:
    queries = NLU_PROMPTS_20 * repeats
    http_ms, total_ms, prep_ms, pyvi_ms, tok_ms, ort_ms = [], [], [], [], [], []

    def _one(q: str):
        body, h_ms = _http_json("POST", "/trip/parse", {"text": q})
        lb = body["latency_breakdown_ms"]
        return h_ms, lb["total_ms"], lb["preprocess_ms"], lb["pyvi_tokenize_ms"], lb["hf_tokenize_ms"], lb["ort_session_ms"]

    t_wall0 = time.perf_counter()
    if concurrency == 1:
        results = [_one(q) for q in queries]
    else:
        with ThreadPoolExecutor(max_workers=concurrency) as ex:
            results = list(ex.map(_one, queries))
    wall_s = time.perf_counter() - t_wall0

    for h, t, pr, pv, tk, o in results:
        http_ms.append(h)
        total_ms.append(t)
        prep_ms.append(pr)
        pyvi_ms.append(pv)
        tok_ms.append(tk)
        ort_ms.append(o)

    return {
        "concurrency": concurrency,
        "requests": len(queries),
        "throughput_rps": round(len(queries) / max(wall_s, 1e-6), 2),
        "e2e_http_ms": _stats(http_ms),
        "server_nlu_total_ms": _stats(total_ms),
        "breakdown_ms": {
            "preprocess_ms": _stats(prep_ms),
            "pyvi_tokenize_ms": _stats(pyvi_ms),
            "hf_tokenize_ms": _stats(tok_ms),
            "ort_session_ms": _stats(ort_ms),
        },
    }


def bench_generate(concurrency: int, repeats: int = 2) -> dict:
    queries = GENERATE_PROMPTS_12 * repeats
    http_ms, ai1_ms, ai2_ms, ai3_ms, srv_ms = [], [], [], [], []
    budget_ok = 0

    def _one(q: str):
        body, h_ms = _http_json("POST", "/trip/generate", {"prompt": q})
        lb = body["latency_breakdown_ms"]
        return (
            h_ms,
            lb.get("ai1_nlu_ms", 0.0),
            lb.get("ai2_hub_retrieval_and_scoring_ms", 0.0),
            lb.get("ai3_toptw_optimizer_ms", 0.0),
            lb.get("total_e2e_ms", 0.0),
            bool(body["summary"]["budget_compliant"]),
        )

    t_wall0 = time.perf_counter()
    if concurrency == 1:
        results = [_one(q) for q in queries]
    else:
        with ThreadPoolExecutor(max_workers=concurrency) as ex:
            results = list(ex.map(_one, queries))
    wall_s = time.perf_counter() - t_wall0

    for h, a1, a2, a3, sv, ok in results:
        http_ms.append(h)
        ai1_ms.append(a1)
        ai2_ms.append(a2)
        ai3_ms.append(a3)
        srv_ms.append(sv)
        if ok:
            budget_ok += 1

    return {
        "concurrency": concurrency,
        "requests": len(queries),
        "throughput_rps": round(len(queries) / max(wall_s, 1e-6), 2),
        "budget_compliant_rate_pct": round(100.0 * budget_ok / max(len(queries), 1), 2),
        "e2e_http_ms": _stats(http_ms),
        "server_total_ms": _stats(srv_ms),
        "breakdown_ms": {
            "ai1_nlu_ms": _stats(ai1_ms),
            "ai2_hub_retrieval_and_scoring_ms": _stats(ai2_ms),
            "ai3_toptw_optimizer_ms": _stats(ai3_ms),
        },
    }


def bench_alternatives(runs: int = 20) -> dict:
    payload = {
        "province_slug": "lam-dong",
        "hub_slug": "da-lat",
        "poi_category": "cafe",
        "time_slot": "morning",
        "current_lat": 11.9404,
        "current_lng": 108.4583,
        "prev_lat": 11.9465,
        "prev_lng": 108.4419,
        "next_lat": 11.9355,
        "next_lng": 108.4631,
        "vibe_tags": ["cafe_chill", "photo_checkin"],
        "avoid_tags": ["avoid_crowd"],
        "limit": 5,
    }
    http_ms, srv_ms = [], []
    for _ in range(runs):
        body, h_ms = _http_json("POST", "/trip/suggest-alternatives", payload)
        http_ms.append(h_ms)
        srv_ms.append(float(body["latency_ms"]))
    return {"runs": runs, "e2e_http_ms": _stats(http_ms), "server_ms": _stats(srv_ms)}


def main() -> None:
    health, _ = _http_json("GET", "/health")
    # Warmup
    for q in NLU_PROMPTS_20[:5]:
        _http_json("POST", "/trip/parse", {"text": q})
    for q in GENERATE_PROMPTS_12[:3]:
        _http_json("POST", "/trip/generate", {"prompt": q})

    report = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "target_url": BASE_URL,
        "host_environment": {
            "platform": platform.platform(),
            "processor": platform.processor(),
            "logical_cpus": os.cpu_count(),
        },
        "service_health": health,
        "ai1_nlu_benchmarks": {
            "idle_c1": bench_nlu(concurrency=1, repeats=3),
            "load_c4": bench_nlu(concurrency=4, repeats=3),
            "load_c8": bench_nlu(concurrency=8, repeats=3),
        },
        "full_trip_generate_benchmarks": {
            "idle_c1": bench_generate(concurrency=1, repeats=2),
            "load_c4": bench_generate(concurrency=4, repeats=2),
        },
        "suggest_alternatives_benchmark": bench_alternatives(runs=20),
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved benchmark report -> {OUT_PATH}")
    print(
        json.dumps(
            {
                "nlu_c1_p50_p95": (
                    report["ai1_nlu_benchmarks"]["idle_c1"]["server_nlu_total_ms"]["p50_ms"],
                    report["ai1_nlu_benchmarks"]["idle_c1"]["server_nlu_total_ms"]["p95_ms"],
                ),
                "nlu_c4_p50_p95": (
                    report["ai1_nlu_benchmarks"]["load_c4"]["e2e_http_ms"]["p50_ms"],
                    report["ai1_nlu_benchmarks"]["load_c4"]["e2e_http_ms"]["p95_ms"],
                ),
                "gen_c1_p50_p95": (
                    report["full_trip_generate_benchmarks"]["idle_c1"]["server_total_ms"]["p50_ms"],
                    report["full_trip_generate_benchmarks"]["idle_c1"]["server_total_ms"]["p95_ms"],
                ),
                "gen_c1_ai2_p95": report["full_trip_generate_benchmarks"]["idle_c1"]["breakdown_ms"]["ai2_hub_retrieval_and_scoring_ms"]["p95_ms"],
                "gen_c1_ai3_p95": report["full_trip_generate_benchmarks"]["idle_c1"]["breakdown_ms"]["ai3_toptw_optimizer_ms"]["p95_ms"],
                "alt_p50_p95": (
                    report["suggest_alternatives_benchmark"]["server_ms"]["p50_ms"],
                    report["suggest_alternatives_benchmark"]["server_ms"]["p95_ms"],
                ),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
