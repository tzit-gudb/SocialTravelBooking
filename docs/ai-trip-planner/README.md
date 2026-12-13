# AI Map Trip Planner — Toàn Việt Nam (Self-Trained AI + Bản đồ Nguồn mở)

> **Thư mục tài liệu chuyên biệt** cho phân hệ **Lập Lịch Trình Du Lịch Tương tác trên Bản đồ Toàn Việt Nam tích hợp AI Tự Huấn Luyện** của dự án **SocialTravelBooking**.
> **Ngày khởi tạo:** 2026-12-13 | **Trạng thái hiện tại:** 🟢 **HOÀN TẤT TOÀN BỘ 5 CHẶNG (Chặng 0 → Chặng 4 Full-Stack + Docker Production Latency Benchmark `PASS`: Full Generate `p50=124.90ms / p95=149.43ms`, `budget_compliant=100%`, `49.072` POI thật trong PostgreSQL + `34` STB Services + Mobile PWA MapLibre GL JS + OpenFreeMap)**

---

## 1. Danh mục Tài liệu trong Thư mục này

| Tập tin                                                                      | Mục đích sử dụng                                                                                                                                                                                                |
| :--------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [README.md](./README.md)                                                     | Mục lục tổng quan & bảng theo dõi tiến độ 5 chặng (Chặng 0 → Chặng 4).                                                                                                                                          |
| [ARCHITECTURE_AND_EXPERIMENT_PLAN.md](./ARCHITECTURE_AND_EXPERIMENT_PLAN.md) | Tài liệu thiết kế kiến trúc hệ thống, phân tích khả thi nguồn mở, schema DB (`vietnam_pois`, `trip_itineraries`), taxonomy địa điểm, kế hoạch dataset và thiết kế thực nghiệm chi tiết cho AI #1, AI #2, AI #3. |
| [HANDOFF_AND_PROMPTS.md](./HANDOFF_AND_PROMPTS.md)                           | Tài liệu giao việc từng chặng (Checklist + Tiêu chí Go/No-Go) kèm **Prompt mẫu copy-paste** để mở phiên chat mới triển khai/huấn luyện từng chặng độc lập.                                                      |
| [REVIEW_AND_REMEDIATION.md](./REVIEW_AND_REMEDIATION.md)                     | Báo cáo rà soát khoa học độc lập (P0/P1/P2) và điều kiện đóng trước khi sang Chặng 2 & Chặng 3–4.                                                                                                               |
| [vietnam_geo_catalog.json](./vietnam_geo_catalog.json)                       | Nguồn chân lý địa lý duy nhất (34 tỉnh/thành chuẩn Nghị quyết `202/2025/QH15` + sub-hubs dùng chung cho ETL, NLU và Laravel Seeder/API).                                                                        |

---

## 2. Bảng Theo dõi Tiến độ Tuần tự (Strict Stage-Gate)

> **Nguyên tắc bắt buộc:** Huấn luyện & kiểm chứng tuần tự từng chặng. Mỗi mô hình AI phải đạt **điểm hiệu năng mục tiêu** và **độ ổn định Stress Test** mới được chốt ONNX/artifact để chuyển sang chặng kế tiếp.

| Chặng       | Nội dung cốt lõi                                                                                                                                                                                                   | Notebook / Module                            | Trạng thái                                                                                                            |
| :---------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| **Chặng 0** | ETL kho địa điểm thật toàn Việt Nam (`OpenStreetMap Vietnam 320.1 MB` + `Wikidata` + `STB Services`) & Báo cáo kiểm chứng độ phủ 34 tỉnh/thành                                                                     | `06_trip_stage0_vietnam_poi_etl.ipynb`       | ✅ **PASS Gate 0** (`49.180` POI, `95.55%` `polygon_exact`, `34/34` tỉnh NQ 202/2025, `0` trùng)                      |
| **Chặng 1** | **AI #1 — Vietnamese Travel NLU (Multi-Task 5 Slots gồm `MAX_POIS_PER_DAY`):** `Regex` vs `PhoBERT-v2` vs `ViSoBERT` vs `BamiBERT` vs `Gemini API` + KD `12L→6L/4L` → ONNX INT8                                    | `07_trip_stage1_travel_nlu.ipynb`            | ✅ **PASS** (`quality=PASS`, Docker 12L `p50=68.38ms / p95=95.23ms`, chốt 12L ưu tiên độ chính xác)                   |
| **Chặng 2** | **AI #2 — Context-Aware POI Ranker + Cost & Duration Estimator:** Xếp hạng độ hợp gu theo buổi & hub (`Sáng/Trưa/Chiều/Tối`) + Hồi quy chi phí VND & thời lượng phút kèm khoảng bất định                           | `08_trip_stage2_poi_ranker_and_cost.ipynb`   | ✅ **PASS** (`v2 quality=PASS`, Docker 4-slot Pre-cap 500 `p95=39.35ms < 40ms`)                                       |
| **Chặng 3** | **AI #3 — Itinerary Route Optimizer (`TOPTW-B`):** Gom cụm địa lý + Tối ưu tuyến đường theo khung giờ & ngân sách + Hậu kiểm OSRM + Benchmark đối đầu `Pure Gemini API`                                            | `09_trip_stage3_route_optimizer_eval.ipynb`  | ✅ **PASS** (`CSR 100%`, `75/75 OSRM`, Docker `AI #3 p95=16.43ms`, Full E2E `p95=149.43ms < 300ms`)                   |
| **Chặng 4** | **Tích hợp Full-Stack:** PostgreSQL (`vietnam_pois`, `trip_itineraries`), FastAPI (`apps/ai-service`), OSRM 2-tier Routing + Redis Cache, Mobile PWA (`MapLibre GL JS` + `OpenFreeMap`) thay thế Gemini Chatbot cũ | `apps/api`, `apps/ai-service`, `apps/mobile` | ✅ **HOÀN TẤT & VERIFIED** (`49.072` POI + `34` STB, `14/14` PHPUnit, Pint, Mobile PWA build, Docker E2E & Benchmark) |

---

## 3. Kết quả Nghiệm thu Chặng 0 (Gate 0 — PASS, 2026-12-13)

- **Artifacts Google Drive (`STB_AI_Experiments/trip_planner/`):**
  - Notebook 06 (`notebooks/06_trip_stage0_vietnam_poi_etl.ipynb`): `1ISx38ysxwVhoIK7xOZHWUBuXJS2waZWv`
  - Kho POI sạch (`data/vietnam_pois_clean.parquet`, `3.63 MB`): `15tQB5Sn-4XNgHtKuha4RPxt6F2r98zWH`
  - Báo cáo độ phủ (`data/stage0_poi_coverage_report.json`): `1Bd5nSrKxxihw-j64CB9DLaE7RmVbKhJi`
  - Dashboard trực quan (`charts/stage0_coverage_dashboard.png`): `1wtKjkxu7keE5Sg78OMm1AXrTqBn8FMf5`
- **Chỉ số Gate 0 (đã chạy làm mới theo Nghị quyết `202/2025/QH15`):**
  - Tổng POI sạch toàn Việt Nam: **`49.180`** (vượt mốc `≥ 30.000` thêm `+63.9%`), phủ đủ **`34/34`** tỉnh/thành chuẩn `vietnam_geo_catalog.json`.
  - Độ tin cậy gán tỉnh (`geo_assignment_clean`): **`95.55%`** (`46.993`) khớp chính xác `polygon_exact`, `3.89%` (`1.911`) `missing_poly_centroid`, `0.34%` (`169`) `coastal_buffer`, `0.22%` (`107`) `missing_poly_hint`, loại bỏ `50` điểm tràn biên giới.
  - **Top 10 điểm du lịch trọng điểm:** **`10/10 PASS ≥ 250 POI`** & đủ 4 nhóm lõi (`food/cafe/attraction/nature`).
  - Tọa độ hợp lệ trong lãnh thổ VN: **`100.0%`** | Trùng lặp `name+coord`: **`0`** | Trùng lặp `external_id`: **`0`**.
  - Nhãn `family_kid_friendly` sau khi siết điều kiện rõ ràng (bỏ gắn đại trà): **`8.12%`** (`3.994` POI có bằng chứng rõ như công viên giải trí, sở thú, thủy cung, bảo tàng, resort, TTTM…).
- **Bài học thực tế cho Chặng 2–4:**
  - Tỷ lệ giá vé OSM rất thưa (`0.29%` có tag `fee`/`charge`, `74` điểm parse được VND) → khẳng định tính cần thiết của **AI #2A (Cost & Duration Estimator)** ở Chặng 2 + giữ 100% giá niêm yết cho `stb_service`.
  - Tỷ lệ `opening_hours` đạt `9.74%` (`4.794` điểm), `address` đạt `30.85%` (`15.184`), `cuisine` đạt `15.16%` (`7.461`), `image_url` Wikimedia đạt `0.61%` (`299` danh thắng lớn) → Chặng 3 áp dụng giờ mở cửa cứng khi có dữ liệu và fallback về `suitable_slots`; Chặng 4 hiển thị ảnh Wikimedia cho danh thắng/dịch vụ STB và thẻ icon sạch cho quán địa phương.
  - Một số ít điểm lưu trú/hiện vật trên OSM bị gắn nhầm Q-id thực thể rộng (vd: `Côn Đảo Resort` gắn Q-id đảo Côn Đảo) → Chặng 2 sẽ điều chỉnh trọng số `wikidata_sitelinks` theo nhóm `poi_category` khi tính đặc trưng xếp hạng.

---

## 4. Kết quả Nghiệm thu Chặng 1 — AI #1 Vietnamese Travel NLU (Vòng 1 → Vòng 2, 2026-12-13)

- **Artifacts Google Drive (`STB_AI_Experiments/trip_planner/`):**
  - Notebook 07 (`notebooks/07_trip_stage1_travel_nlu.ipynb`): `1bt8YZA4DnRAGDW59UdKBIRbQ9ZtZCgwV`
  - Báo cáo Vòng 1 (`stage1_nlu/stage1_nlu_summary.json` — bằng chứng chẩn đoán ablation): `1HjpfepD1eLjfJAj2YpqQBdDJuSkLXoQy`
  - Báo cáo Vòng 2 (`stage1_nlu_v2/stage1_nlu_v2_summary.json`): `1NTAvBOnqZ8ecXO8KQFxQ1G2yYpIRKprD`
  - **Production ONNX Bundle (`stage1_nlu_v2/trip_nlu_v2_production_onnx_int8.zip`, `250.7 MB`):** `1dil3zagN70ZFtS--zanIsuO8n8Clmqym`
  - Pareto ONNX Candidates (`12L` / `6L` / `4L`): `1ttbrbwA5MnIgC6_tswLohjgtm2O5r0tS` / `1-6BsqLb0INI4KPk51_DOVFg7rUkHu-An` / `1Y6_QRJfTAz1BFv4qWWF_lmoZxtOu8Jgk`
  - Biểu đồ Benchmark Vòng 2 (`stage1_nlu_v2_benchmark.png`): `1vvlqpL-Zu5m6oK0K7P2EQrYuxGKH_VY6`
- **Chuỗi cải tiến khoa học (Vòng 1 → Vòng 2, 5 Slots gồm `MAX_POIS_PER_DAY`, chia Template-Disjoint `3.150 / 675 / 675` + `30` Stress thủ công):**
  - Vòng 1 phát hiện 4 điểm nghẽn: nhãn `pace` thiếu nhất quán (`65–71%` ở cả PhoBERT & Gemini), `avoid_tags` thưa (`22–38%`), quantize cả Linear Heads gây rớt `-18.17%`, và tốc độ CPU 12L trên Colab 2-vCPU (`74.5 ms`).
  - Vòng 2 bổ sung slot thứ 5 **`MAX_POIS_PER_DAY`**, chuẩn hóa nhãn `pace`, mở rộng 6 `avoid_tags` (~380 mẫu/nhãn) + tách riêng `avoid_head`, áp dụng **Per-Channel Head-Excluded QUInt8** và **Knowledge Distillation `12L → 6L / 4L`**.
- **Bảng đối chiếu v2.1 — (A) Hold-out Test đầy đủ (`675`), `Stress 30` & `Independent Human-Written 20` (chọn model hoàn toàn trên `Val`):**

| Phương án                                               | Test Slot F1 | Test Vibe F1 | Test Avoid F1 | Test Group/Pace |  Stress 30 |   Human 20 |         Same-120 Colab CPU (ms) |
| :------------------------------------------------------ | -----------: | -----------: | ------------: | --------------: | ---------: | ---------: | ------------------------------: |
| 1. Rule / Regex Baseline                                |       89.72% |       81.13% |        93.35% |          83.89% |     91.17% |          — |                         0.82 ms |
| 2. PhoBERT-v2 (12L, `pyvi`, FP32)                       |       98.76% |       97.55% |        99.62% |          97.80% |     93.60% |          — |                               — |
| 3. ViSoBERT (12L, raw, FP32)                            |       96.37% |       95.87% |        99.68% |      **99.70%** |     93.50% |          — |                               — |
| 4. BamiBERT (12L, raw, FP32)                            |       97.97% |   **98.20%** |        99.67% |      **99.70%** |     91.16% |          — |                               — |
| 🏆 _*4*. PhoBERT-v2 `12L` + Uncertainty (ONNX QUInt8)_* |   **98.57%** |   **97.02%** |    **99.68%** |      **98.67%** | **94.93%** | **93.85%** | **148.1 ms** _(FP32: 154.4 ms)_ |
| 4a. PhoBERT-v2 `6L` KD Student (ONNX QUInt8)            |       96.91% |       96.75% |        99.67% |          98.09% |     92.29% |     93.00% |   **47.1 ms** _(FP32: 46.3 ms)_ |
| 4b. PhoBERT-v2 `4L` KD Student (ONNX QUInt8)            |       94.35% |       92.76% |        98.27% |          97.17% |     91.02% |     92.11% |       62.9 ms _(FP32: 48.3 ms)_ |

- **Bảng đối chiếu v2.1 — (B) So sánh cặp công bằng trên cùng `sub120` & `Stress 30` (đã đồng nhất prompt batch Gemini):**

| Phương án (cùng tập `sub120`)                   | Sub-120 Slot F1 | Sub-120 Vibe F1 | Sub-120 Avoid F1 | Sub-120 Group/Pace |  Stress 30 |       Latency (khác hạ tầng đo) |
| :---------------------------------------------- | --------------: | --------------: | ---------------: | -----------------: | ---------: | ------------------------------: |
| **PhoBERT-v2 `12L` ONNX QUInt8 (Local CPU)**    |      **99.04%** |      **96.83%** |      **100.00%** |         **98.86%** | **94.93%** |   **148.1 ms** _(Colab 2-vCPU)_ |
| **Gemini API (`gemini-2.5-flash`, Remote API)** |          80.91% |          94.36% |           99.49% |             91.04% |     89.08% | **758.8 ms** _(mạng + dịch vụ)_ |

- **Trạng thái nghiệm thu Gate 1 (đồng bộ 100% giữa JSON `v2.1.0` & README):**
  - **`overall_gate1_status = PASS_QUALITY_PENDING_DEPLOYMENT_BENCHMARK`**
  - **`quality_gate = PASS`:** `Slot 98.57% ≥ 92%`, `Vibe 97.02% ≥ 88%`, `Group/Pace 98.67% ≥ 90%`, `Stress 30 94.93% ≥ 93%`, **`Independent Human-Written 20 = 93.85%`** (`Slot 93.55%`, `Vibe 96.67%`, `Avoid 96.67%`), `3-Seed std 0.05% ≤ 0.8%`, `ONNX Max Drop 0.38% ≤ 0.5%`.
  - **`deployment_latency_gate = PENDING_DOCKER_BENCHMARK`:** Sẽ benchmark chính thức p50/p95 E2E (tiền xử lý + tách từ + `session.run`) trên container `stb_ai_service` thật ở Chặng 4.

---

## 5. Kết quả Nghiệm thu Chặng 2 — AI #2 Cost/Duration & POI Ranker (v1 → v2, 2026-12-13)

- **Artifacts Google Drive (`STB_AI_Experiments/trip_planner/`):**
  - Notebook 08 (`notebooks/08_trip_stage2_poi_ranker_and_cost.ipynb`): `1dUQdq5QHoIbX9ksCouQ6eySQm6rneehP`
  - Dịch vụ thật xuất từ PostgreSQL (`data/stb_services_export.json`, `27` dịch vụ sạch): `1YtB1eLyjV-n10-EsOOvvx7eIoVkH7UVe`
  - **Lịch sử v1 (giữ nguyên không ghi đè — `NEEDS_REVIEW`):** `stage2_ranker_cost/stage2_ranker_cost_summary.json` (`1k6iRhsN-tMVmb151I9H8-YAM6oPyKJmb`)
  - **Báo cáo v2 (`PASS_QUALITY_PENDING_DEPLOYMENT_BENCHMARK`):** `stage2_ranker_cost/stage2_ranker_cost_v2_summary.json` (`1rdRVz4js6IfTTjGtzUG9Wl3G-UnYN737`)
  - **Production Artifacts nhẹ v2 (`stage2_ranker_cost/trip_stage2_v2_artifacts.zip`, `6.95 MB`):** `1HlWwpQZTZVjGmM3Wy740fdD1wV-hQINY`
  - Dashboard v2 (`stage2_ranker_cost/stage2_ranker_cost_v2_dashboard.png`): `154DXKgeCRuJayD4GgWTq8-ySchaAnrSy`
- **Quy mô dữ liệu:** Kho POI sạch Chặng 0 (`49.180` điểm OSM) + `27` dịch vụ thật từ PostgreSQL SocialTravelBooking = **`49.207` POI enriched** (`vietnam_pois_enriched_stage2.parquet`, có `cost_source_date="2026-12"`, khoảng bất định P75 `[pred_cost_low_vnd, pred_cost_high_vnd]`, và `cost_confidence`).
- **Tóm tắt cải tiến v1 (`NEEDS_REVIEW`) → v2 (`8/8 quality_and_scoring_gate = PASS`):**
  - **Nhánh 2A — Clean LOPO-CV (đã loại bỏ hoàn toàn `stay` khỏi `visit`, tách `official_stb` giữ 100% giá DB, thêm mô hình L1/MAE & Per-Category Automatic Fallback):**

| Tác vụ (LOPO-CV trên POI OSM)                       |   Mẫu / Tỉnh    | Median Baseline (MAE / WAPE / R²) |          Production Hybrid v2 (MAE / WAPE / R²)          |      Cải thiện vs Median      | Nhóm Auto-Fallback Median    |
| :-------------------------------------------------- | :-------------: | :-------------------------------: | :------------------------------------------------------: | :---------------------------: | :--------------------------- |
| **`visit_cost_vnd`** (VND/người/lượt)               | `436` / 29 tỉnh |   `61.9k` / `55.82%` / `0.117`    | **`47.3k`** / **`42.60%`** / **`0.397`** (`LightGBM-L1`) | **`-23.68%`** (`food -47.4%`) | `cafe`, `entertainment`      |
| **`visit_duration_min`** (phút/lượt, 0 circularity) | `365` / 28 tỉnh |   `17.1p` / `20.25%` / `0.488`    | **`12.4p`** / **`14.70%`** / **`0.632`** (`LightGBM-L1`) | **`-27.49%`** (`food -59.6%`) | `cafe`, `shopping_nightlife` |
| **`stay_cost_vnd`** (VND/phòng/đêm)                 | `130` / 27 tỉnh |   `1,239k` / `47.66%` / `0.206`   |  **`816k`** / **`31.39%`** / **`0.513`** (`Ridge-Log`)   |         **`-34.14%`**         | _(không có)_                 |

- **Nhánh 2B — Context-Aware POI Ranker (29 đặc trưng gồm `cuisine_intent_match`, khóa vùng `HUB_GEO_SCOPES` + khử trùng lặp hậu xử lý; chọn Champion thuần trên 6 tỉnh `Val`):**

| Phương án                                    | Val (6P) NDCG@10 | Weak-Rubric 8P NDCG@10 | Rule-Golden 12 NDCG@10 (AvoidViol@5%) |     Indep-Curated 6H NDCG@5 / NDCG@10 / MRR |
| :------------------------------------------- | ---------------: | ---------------------: | ------------------------------------: | ------------------------------------------: |
| 1. Popularity Baseline                       |           0.3035 |                 0.3249 |                        0.3134 (15.0%) |                    0.5036 / 0.5254 / 0.7556 |
| 2. TF-IDF Cosine Baseline                    |           0.2759 |                 0.2856 |                        0.3383 (21.7%) |                    0.3957 / 0.4568 / 0.8333 |
| 3. PhoBERT-v2 Semantic Baseline              |           0.3515 |                 0.3054 |                        0.3969 (18.3%) |                    0.4096 / 0.5092 / 0.6806 |
| 4. LightGBM LambdaMART                       |           0.9239 |                 0.9236 |                     0.8826 (**0.0%**) |                    0.6035 / 0.6522 / 0.8889 |
| 🏆 **5. CatBoost YetiRank (`Val` Champion)** |       **0.9287** |             **0.9314** |                     **0.8868 (0.0%)** | **0.6514 / 0.6814 / 0.9167** _(0.0% avoid)_ |

- **Phân tách 4 phạm vi CPU Latency (Colab 2-vCPU — KHÔNG đánh đồng với full API E2E):**
  - `ranker_predict_only_500poi_ms`: `p50 = 1.35 ms` | **`p95 = 1.70 ms`**
  - `ranker_scoring_with_features_500poi_ms`: `p50 = 6.32 ms` | **`p95 = 7.37 ms`** (`< 40 ms` **PASS**)
  - `hub_retrieval_and_dedup_ms`: `p50 = 5.35 ms` | `p95 = 6.78 ms`
  - `query_encode_tfidf_and_phobert_cpu_ms`: `p50 = 160.46 ms` | `p95 = 224.15 ms` _(1 lần/request; Chặng 4 sẽ tái dùng encoder ONNX của AI #1 và benchmark full request trên Docker `stb_ai_service` để đóng `deployment_e2e_request_latency_gate`)_
- **Giới hạn đã ghi nhận minh bạch cho Chặng 3–4:**
  - `independent_domain_curated_eval` là tập đơn người chấm (`single_annotator`), cần bổ sung đánh giá đa người chấm / telemetry click-save ở Chặng 4.
  - Trong Chặng 3 (Slot Planner), cần lọc cứng `poi_category` theo từng buổi (vd buổi sáng săn mây Sa Pa chỉ chọn `nature/attraction/cafe`, không để quán ăn mang tên địa danh như _Nhà hàng Ô Quý Hồ_ lọt vào slot tham quan) và ưu tiên giá niêm yết curated cho các danh thắng lớn (`Vinpearl Safari`, `Bà Nà Hills`...) khi hiển thị.

---

## 6. Kết quả Nghiệm thu Chặng 3 — AI #3 Itinerary Route Optimizer (`TOPTW-B` + OSRM, 2026-12-13)

- **Artifacts Google Drive (`STB_AI_Experiments/trip_planner/stage3_optimizer/`):**
  - Báo cáo Chặng 3 (`stage3_optimizer_summary.json`): `1bPu2fofYXuOeL_rWEplzzqNwDiH2ntTH`
  - Cấu hình Policy Chặng 3 cho `apps/ai-service` (`trip_stage3_config.json`): `1jkFuTjgQYn7efzqXqGflxt_szW2P9GNM`
  - Cache OSRM thực tế (`osrm_route_cache.json`): `1RIGOiaaZ3xWrL-QCypi9H9ZKaD5X2Eah`
  - Cache Pure Gemini API (`stage3_gemini_cache.jsonl`): `1QnqTsXMUI2y5W38Z2HobTslPHKWyA04I`
  - Dashboard Chặng 3 (`stage3_optimizer_dashboard.png`): `12hzp2V__FOaM09TIyoSoqZsum8DBVT6O`
- **Bảng Đối đầu 4 Hệ thống trên 30 Kịch bản (23 Hub toàn Việt Nam — gồm đảo Phú Quốc/Côn Đảo/Cát Bà & các tỉnh sáp nhập):**

| Hệ thống                                     |   Kịch bản   | DB-Grounded | Valid Coord | Stops/Ngày |      Km/Ngày | Budget ≤100% |   0 Repeat | 0 AvoidViol | **CSR (%)** | Avg AI #2 Score |
| :------------------------------------------- | :----------: | ----------: | ----------: | ---------: | -----------: | -----------: | ---------: | ----------: | ----------: | --------------: |
| 1. Random Hub-Scoped                         |      30      |      100.0% |      100.0% |       4.70 |     56.16 km |        83.3% |      96.7% |       90.0% |       70.0% |           2.852 |
| 2. Greedy Nearest + Pop                      |      30      |      100.0% |      100.0% |       4.70 |      8.29 km |        63.3% |      93.3% |       83.3% |       50.0% |           3.141 |
| 3. Pure Gemini API (`2.5-flash`)             | 26 _(4 lỗi)_ |  **74.33%** |      100.0% |       4.38 |     34.29 km |        80.8% |     100.0% |       80.8% |   **57.7%** |               — |
| 🏆 **4. Self-Trained AI (#1+#2+#3 TOPTW-B)** |    **30**    |  **100.0%** |  **100.0%** |   **4.65** | **32.74 km** |   **100.0%** | **100.0%** |  **100.0%** |  **100.0%** |       **4.934** |

- **Kiểm chứng OSRM, `suggest_alternatives` & Phân tách Latency (Colab 2-vCPU):**
  - **OSRM đường bộ thật:** `75/75` ngày (`100%`) `osrm_verified` (`0` fallback), hậu kiểm phát hiện và **tự động tái tối ưu `3` ngày tràn giờ** về khả thi 100%; kiểm tra giờ mở cửa `opening_hours_raw` trên `129` điểm (`123/129 = 95.3%` mở đúng khung giờ).
  - **`suggest_alternatives`:** Đạt **`30/30` (`100.0%`)**, độ lệch quãng đường Top-1 trung bình `9.36 km`.
  - **Giảm quãng đường:** `-41.7%` km/ngày so với `Random` (`32.74` vs `56.16 km`), ngắn hơn `Pure Gemini` (`34.29 km` ở mật độ điểm ít hơn) và vượt trội `Greedy Nearest` về tổ hợp chất lượng (`CSR 100% vs 50%`, `AI #2 Score 4.934 vs 3.141`).
  - **Phân tách độ trễ (p50 / p95 ms):**
    - `ai3_toptw_optimizer_cpu_ms`: **`10.50 ms` / `19.12 ms`** (`< 150 ms` **PASS**)
    - `ai2_hub_retrieval_and_scoring_cpu_ms`: `40.22 ms` / `190.69 ms` _(sẽ pre-cap top 500 ứng viên ở Chặng 4 để p95 < 15 ms)_
    - `ai1_nlu_onnx_cpu_ms`: `225.99 ms` / `429.14 ms` _(Colab 2-vCPU; đo chính thức trên Docker `stb_ai_service` ở Chặng 4)_
    - `osrm_tier2_verify_ms`: `1,782 ms` _(cold run có throttle `1.08s/req`; Chặng 4 cache Redis 7 ngày)_
    - `pure_gemini_remote_api_ms`: **`3,332.6 ms` / `12,670.2 ms`**
- **Trạng thái Gate 3 (`7/7` tiêu chí chất lượng & optimizer PASS):**
  - **`overall_gate3_status = PASS_QUALITY_PENDING_DEPLOYMENT_BENCHMARK`** (`quality_and_optimizer_gate = PASS`, `deployment_e2e_request_latency_gate = PENDING_DOCKER_BENCHMARK`).
- **4 tinh chỉnh nhỏ ghi nhận từ kiểm định định tính 6 lịch trình mẫu để áp dụng ngay ở Chặng 4:**
  1. Lọc nhiễu tên OSM lúc import (`bãi đậu xe`, `cháo dinh dưỡng`, tên chung chung `Waterfall`, `homestay` gán nhầm vào `nature`).
  2. Loại `hostel`/`dorm`/`motel` khỏi lưu trú gợi ý khi `group_type == "family"` (vd kịch bản S05 gia đình 4 người 18tr).
  3. Pre-cap top 500 ứng viên mỗi hub trước bước scoring AI #2 để giảm p95 scoring từ `190 ms` xuống `< 15 ms`.
  4. Gắn nhãn giá niêm yết đầy đủ từ danh mục 125 điểm curated (bên cạnh 17 điểm flagship) để tăng tỷ lệ `Sourced_Price_%`.

---

## 7. Kết quả Nghiệm thu Chặng 4 — Full-Stack & Official Docker Deployment Benchmark (2026-12-13)

- **Báo cáo JSON đầy đủ:** [stage4_docker_latency_benchmark.json](./stage4_docker_latency_benchmark.json)
- **Môi trường phần cứng container `stb_ai_service`:** `11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz` (`8` logical cores), `ORT_INTRA_THREADS=4`, `TRIP_CANDIDATE_PRECAP=500`, RAM sử dụng sau khi nạp trọn bộ 5 models (ABSA 4A Ensemble + Moderation 5A + AI #1 12L ONNX + AI #2 CatBoost + 49.207 POI): **`1.364 GiB`**.
- **Bảng Benchmark Thực tế trên Docker `stb_ai_service` (đóng `deployment_latency_gate`):**

| Endpoint / Tác vụ                       |  Chế độ tải  | Req | Throughput (RPS) | Server p50 (ms) | Server p95 (ms) | E2E HTTP p50 / p95 (ms) | Phân rã pha (p50 / p95 ms)                                                             |
| :-------------------------------------- | :----------: | :-: | ---------------: | --------------: | --------------: | :---------------------: | :------------------------------------------------------------------------------------- |
| **`POST /trip/parse`** (AI #1 12L)      | Idle (`c=1`) | 60  |          `13.35` |     **`68.38`** |     **`95.23`** |   `74.45` / `112.87`    | prep `0.05/0.07` · pyvi `0.36/0.62` · tok `0.39/0.69` · **`ort_run 67.14/93.72`**      |
| **`POST /trip/parse`** (AI #1 12L)      | Load (`c=4`) | 60  |          `16.18` |        `229.78` |        `336.52` |   `240.53` / `356.15`   | `ort_run 226.98/334.53`                                                                |
| **`POST /trip/parse`** (AI #1 12L)      | Load (`c=8`) | 60  |          `13.68` |        `508.20` |        `803.29` |   `521.59` / `855.14`   | `ort_run 503.01/800.79`                                                                |
| **`POST /trip/generate`** (AI #1+#2+#3) | Idle (`c=1`) | 24  |           `7.43` |    **`124.90`** |    **`149.43`** |   `131.90` / `178.37`   | AI#1 `85.61/98.01` · **AI#2 `29.89/39.35`** · **AI#3 `9.52/16.43`** (`budget_ok=100%`) |
| **`POST /trip/generate`** (AI #1+#2+#3) | Load (`c=4`) | 24  |          `12.96` |        `273.12` |        `382.81` |   `286.01` / `391.49`   | AI#1 `194.43/213.71` · AI#2 `57.43/132.03` · AI#3 `22.53/42.11` (`budget_ok=100%`)     |
| **`POST /trip/suggest-alternatives`**   | Idle (`c=1`) | 20  |                — |     **`10.62`** |     **`12.89`** |    `14.97` / `34.16`    | Detour-minimizing Top-5 swap                                                           |

- **Kết luận đóng `deployment_latency_gate`:**
  - **Full Request E2E (`/trip/generate`, AI #1 12L + AI #2 CatBoost Pre-cap 500 + AI #3 TOPTW-B):** `p50 = 124.90 ms` | **`p95 = 149.43 ms`** (**PASS** ngưỡng `< 300 ms` gấp 2×, nhanh hơn Pure Gemini API `3,332 ms` tới **26.7×**).
  - **AI #2 Scoring 4 slots (Pre-cap 500):** `p95 = 39.35 ms < 40 ms` (**PASS**).
  - **AI #3 Optimizer:** `p95 = 16.43 ms < 150 ms` (**PASS**).
  - **AI #1 NLU (`PhoBERT-v2 12L ONNX QUInt8`):** `p50 = 68.38 ms / p95 = 95.23 ms` (`c=1`) — chủ động giữ bản **12L** theo phê duyệt ưu tiên độ chính xác tối đa (`Slot 98.57%`, `Human20 93.85%`), tổng ngân sách full-request vẫn nằm gọn dưới `150 ms`.
- **Trạng thái Full-Stack đã kiểm chứng:**
  - PostgreSQL `vietnam_pois`: **`49.072`** điểm (`49.038` OSM sạch đã lọc nhiễu + `34` dịch vụ SocialTravelBooking thật).
  - Laravel API: Pint `PASS`, PHPUnit `14/14 passed (145 assertions)`, E2E thật qua `stb_api` & tunnel `https://api.socialtravelbooking.id.vn`.
  - Mobile PWA (`apps/mobile`): Thay thế hoàn toàn Chatbot Gemini cũ bằng **Trip Planner Studio** (MapLibre GL JS + OpenFreeMap + attribution OpenFreeMap/OpenStreetMap/OSRM), `pnpm --filter @stb/mobile build:web` biên dịch sạch 0 lỗi.

---

## 8. Tài liệu Liên quan trong Dự án

- [docs/AI_TRAINING_HANDOFF.md](../AI_TRAINING_HANDOFF.md) — Bối cảnh hạ tầng Production (`socialtravelbooking.id.vn`, Docker 7 container, Google Drive `STB_AI_Experiments`) và kết quả Bài toán 1 (ABSA + Auto-Moderation ONNX INT8).
- [docs/AI_ABSA_EXPERIMENT_PLAN.md](../AI_ABSA_EXPERIMENT_PLAN.md) — Quy chuẩn thực nghiệm khoa học, pipeline tiền xử lý 7 bước tiếng Việt và chuẩn mực báo cáo ablation đã áp dụng thành công ở Bài toán 1.
- [docs/design-system.md](../design-system.md) — Quy chuẩn màu sắc (`#0284c7`, `#f97316`, `#0d9488`) và kiểu chữ (`Plus Jakarta Sans` / `Quicksand`) cho giao diện Bản đồ & Lịch trình.
