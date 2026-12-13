# Tài liệu Giao việc & Bộ Prompt Khởi động theo Chặng — AI Map Trip Planner

> **Mục đích:** Giúp bạn mở **phiên chat mới** cho từng chặng (Chặng 0 → Chặng 4) một cách gọn nhẹ, không bị quá tải ngữ cảnh, vẫn đảm bảo Agent nắm đầy đủ kiến trúc, quy chuẩn dự án và tiêu chí nghiệm thu của từng chặng.

---

## Quy tắc Vận hành Chung cho Mọi Phiên Chat Thực thi

1. **Bắt buộc đọc 3 tài liệu trước khi làm bất cứ việc gì:**
   - `docs/AI_TRAINING_HANDOFF.md` (bối cảnh hạ tầng, Google Drive `STB_AI_Experiments`, Docker 7 container, quy tắc bảo mật & kỹ thuật).
   - `docs/ai-trip-planner/ARCHITECTURE_AND_EXPERIMENT_PLAN.md` (kiến trúc, taxonomy, schema và tiêu chí Go/No-Go của chặng hiện tại).
   - `docs/ai-trip-planner/REVIEW_AND_REMEDIATION.md` & `docs/ai-trip-planner/vietnam_geo_catalog.json` (nguồn địa lý 34 tỉnh chuẩn Nghị quyết `202/2025/QH15` và các quy tắc kiểm chứng chất lượng P0/P1/P2).
2. **Nguyên tắc Strict Stage-Gate:** Không nhảy cóc sang chặng tiếp theo khi chặng hiện tại chưa đạt đủ tiêu chí hiệu năng & độ ổn định Stress Test.
3. **Cập nhật tiến độ sau mỗi chặng:** Agent phải cập nhật kết quả thực nghiệm (bảng chỉ số, Drive File IDs, bài học rút ra) vào `docs/ai-trip-planner/README.md` (và file handoff chặng nếu cần) trước khi kết thúc phiên chat.
4. **Quy tắc kỹ thuật bắt buộc:**
   - Colab pin `transformers==4.49.0`, đọc `HF_TOKEN` từ `userdata.get("HF_TOKEN")`, có Smart Resume vào Google Drive (`STB_AI_Experiments/trip_planner/`).
   - PowerShell Windows dùng `; if ($LASTEXITCODE -eq 0) { ... }` thay `&&`, dùng heredoc `@' ... '@` cho script nhiều dòng.
   - Tuyệt đối không commit file nặng (`.osm.pbf`, `.parquet`, `.onnx`, `.pkl`, `.zip`) hay `.env`/secret lên Git.

---

## Prompt Chặng 0 — ETL Kho Địa điểm Toàn Việt Nam (Kiểm chứng Tính khả thi Dữ liệu)

> **Dùng prompt này trong phiên chat mới để bắt đầu Chặng 0:**

```text
Mình mở phiên chat mới để thực hiện **Chặng 0 — Xây dựng & Kiểm chứng Kho Địa điểm (POI) Toàn Việt Nam** cho tính năng AI Map Trip Planner của dự án SocialTravelBooking.

Trước khi làm bất kỳ việc gì, hãy đọc kỹ 3 tài liệu sau:
1. @[docs/AI_TRAINING_HANDOFF.md]
2. @[docs/ai-trip-planner/README.md]
3. @[docs/ai-trip-planner/ARCHITECTURE_AND_EXPERIMENT_PLAN.md]

Nhiệm vụ của Chặng 0:
1. Cập nhật `.gitignore` để loại trừ các file dữ liệu nặng (`*.osm.pbf`, `*.parquet`, `*.npz`, `*.joblib`, `apps/ai-service/models/trip_planner/*.onnx|*.txt|*.pkl`).
2. Viết Notebook `apps/ai-service/notebooks/06_trip_stage0_vietnam_poi_etl.ipynb` (chạy mượt trên Google Colab, có Smart Resume lưu lên Google Drive `STB_AI_Experiments/trip_planner/data/`):
   - Tải `https://download.geofabrik.de/asia/vietnam-latest.osm.pbf` (~320 MB).
   - Parse bằng `osmium` (`pyosmium`), lọc sạch các địa điểm du lịch, ăn uống, cafe, thiên nhiên, vui chơi, mua sắm/chợ đêm, lưu trú trên toàn Việt Nam (có tên hợp lệ, tọa độ nằm trong lãnh thổ Việt Nam).
   - Gán `province_slug` / `province_name` khớp chuẩn với 34 tỉnh/thành trong `LocationSeeder` của `apps/api`.
   - Chuẩn hóa về đúng 8 nhóm `poi_category` và gắn sơ bộ `vibe_tags`, `suitable_slots`, khử trùng lặp không gian (`< 60m` cùng tên), loại bỏ nhiễu (ATM, cây xăng, nhà thuốc, văn phòng...).
   - Ghép nối độ nổi tiếng (`sitelinks`) & ảnh Wikimedia Commons từ Wikidata cho các điểm có `wikidata` tag (có cache & rate-limit an toàn).
   - Xuất ra `vietnam_pois_clean.parquet` và báo cáo thống kê `stage0_poi_coverage_report.json` (số POI theo từng tỉnh thành & từng nhóm loại hình, tỷ lệ có giờ mở cửa / giá / ảnh).
3. Upload Notebook 06 lên Google Drive (`STB_AI_Experiments/notebooks/`) và hướng dẫn mình chạy trên Colab. Sau khi chạy xong, cùng mình đọc `stage0_poi_coverage_report.json` để nghiệm thu Gate 0 (≥ 30.000 POI sạch toàn VN, top 10 điểm du lịch lớn mỗi nơi ≥ 250 POI) trước khi chuyển sang Chặng 1.
```

---

## Prompt Chặng 1 — AI #1: Vietnamese Travel NLU (Multi-Task: Slot + Vibe + Pace/Group)

> **Chỉ dùng sau khi Chặng 0 đã đạt Gate 0 và có báo cáo `stage0_poi_coverage_report.json`:**

```text
Mình chuyển sang **Chặng 1 — Huấn luyện AI #1 (Vietnamese Travel NLU — Multi-Task)** cho dự án SocialTravelBooking.

Trước khi làm bất kỳ việc gì, hãy đọc kỹ:
1. @[docs/AI_TRAINING_HANDOFF.md]
2. @[docs/ai-trip-planner/README.md]
3. @[docs/ai-trip-planner/ARCHITECTURE_AND_EXPERIMENT_PLAN.md]
4. Tham khảo cấu trúc thực nghiệm & pipeline tiền xử lý 7 bước từ @[docs/AI_ABSA_EXPERIMENT_PLAN.md] và `apps/ai-service/app/preprocessing.py`.

Nhiệm vụ của Chặng 1:
1. Thiết kế bộ dataset `vietnam_travel_nlu_v1` (~4.500 câu truy vấn du lịch tiếng Việt thực tế + teencode + phủ định + thiếu thông tin + 30 ca Stress Test thủ công), chia Train/Val/Test kiểu template-disjoint để chống học vẹt.
2. Viết Notebook `apps/ai-service/notebooks/07_trip_stage1_travel_nlu.ipynb` (pin `transformers==4.49.0`, Smart Resume lên Drive `STB_AI_Experiments/trip_planner/stage1_nlu/`):
   - Triển khai kiến trúc Multi-Task giải đồng thời: BIO Slot Extraction (`DESTINATION`, `DURATION_DAYS`, `BUDGET`, `TRAVELERS`), Group/Pace Classification, và 12-label Vibe/Avoid Classification.
   - Benchmark công bằng **5 phương án**: `Regex/Rule Baseline` vs `vinai/phobert-base-v2` (có `pyvi`) vs `uitnlp/visobert` vs **`Qualcomm-AI-Research/BamiBERT`** vs `Gemini API` (so Accuracy, F1 và Latency).
   - Chạy tối ưu loss (Multi-Task weighting + imbalance handling), kiểm định độ ổn định qua 3 seeds (`42, 102, 2026`) và chạy 30 ca Stress Test.
   - Xuất mô hình vô địch sang **ONNX INT8** (`trip_nlu_int8.onnx`), kiểm chứng sai lệch F1 ≤ 0.5% và độ trễ CPU < 30ms.
3. Upload Notebook 07 lên Google Drive, hướng dẫn mình chạy và cùng phân tích kết quả nghiệm thu Gate 1 (`Slot F1 ≥ 92%`, `Vibe Macro-F1 ≥ 88%`, `Group/Pace ≥ 90%`, `Stress Test ≥ 93%`).
```

---

## Prompt Chặng 2 — AI #2: Context-Aware POI Ranker + Cost & Duration Estimator

> **Chỉ dùng sau khi Chặng 1 đã đạt Gate 1 và chốt `trip_nlu_int8.onnx`:**

```text
Mình chuyển sang **Chặng 2 — Huấn luyện AI #2 (Context-Aware POI Ranker + Cost & Duration Estimator)** cho dự án SocialTravelBooking.

Trước khi làm bất kỳ việc gì, hãy đọc kỹ:
1. @[docs/AI_TRAINING_HANDOFF.md]
2. @[docs/ai-trip-planner/README.md]
3. @[docs/ai-trip-planner/ARCHITECTURE_AND_EXPERIMENT_PLAN.md]

Nhiệm vụ của Chặng 2:
1. Lập Data Dictionary & provenance cho từng nhãn trước khi train (phân biệt `official_stb`, `osm_fee`, `curated_survey`, `prior_estimate`) và xuất dữ liệu `services` thật (kèm giá, vị trí, điểm ABSA từ PostgreSQL) hợp nhất với `vietnam_pois_clean.parquet` (đã chuẩn hóa 34 tỉnh Nghị quyết 202/2025/QH15) từ Chặng 0.
2. Viết Notebook `apps/ai-service/notebooks/08_trip_stage2_poi_ranker_and_cost.ipynb` (Smart Resume lên Drive `STB_AI_Experiments/trip_planner/stage2_ranker_cost/`):
   - **Nhánh 2A (Cost & Duration Estimator):** Xây dựng đặc trưng địa lý, loại hình, phân hạng tỉnh thành, popularity & embedding ngữ nghĩa; benchmark `Category-SubCategory Median` vs `Ridge` vs `LightGBM` vs `CatBoost` với đầy đủ `MAE`, `MdAE`, `WAPE`, `MAPE(>0)`, `R²`, phân tích lỗi theo category/fold và **Leave-One-Province-Out CV** trên tập ground truth sạch (tách riêng `official_stb` vốn luôn giữ 100% giá thật, không để `stay` lẫn vào `visit`, tự động fallback về Median cho danh mục ML không thắng).
   - **Nhánh 2B (Context-Aware POI Ranker):** Tiền tính embedding POI bằng `PhoBERT-v2`, tách `destination/hub_slug` khỏi `province_slug` (lọc bán kính/đảo + khử trùng lặp hậu xử lý + khớp ý định đặc sản), benchmark `Popularity` vs `TF-IDF` vs `PhoBERT Cosine` vs `LightGBM LambdaMART` vs `CatBoost YetiRank` trên cả `weak_label_rubric_test_8p`, `rule_regression_golden_12`, và tập chấm điểm độc lập theo tên địa danh `independent_domain_curated_eval`; báo tách biệt `ranker_scoring_with_features_500poi_ms` khỏi latency E2E của request.
   - Xuất artifact nhẹ sẵn sàng chạy CPU trong `apps/ai-service`.
3. Upload Notebook 08 lên Google Drive và cùng mình nghiệm thu Gate 2 trước khi sang Chặng 3.
```

---

## Prompt Chặng 3 — AI #3: Itinerary Route Optimizer (`TOPTW-B`) & Benchmark Đối đầu Gemini

> **Chỉ dùng sau khi Chặng 2 đã đạt Gate 2:**

```text
Mình chuyển sang **Chặng 3 — Xây dựng & Benchmark AI #3 (Itinerary Route Optimizer TOPTW-B)** cho dự án SocialTravelBooking.

Trước khi làm bất kỳ việc gì, hãy đọc kỹ:
1. @[docs/AI_TRAINING_HANDOFF.md]
2. @[docs/ai-trip-planner/README.md]
3. @[docs/ai-trip-planner/ARCHITECTURE_AND_EXPERIMENT_PLAN.md]

Nhiệm vụ của Chặng 3:
1. Viết Notebook `apps/ai-service/notebooks/09_trip_stage3_route_optimizer_eval.ipynb` (lưu kết quả lên Drive `STB_AI_Experiments/trip_planner/stage3_optimizer/`):
   - Kết nối end-to-end **AI #1 (ONNX INT8)** → **AI #2 v2 (Hub-Scoped Retrieval + CatBoost YetiRank + Cost/Duration Hybrid + Dedup)** → **AI #3 (Multi-Day Spatial Clustering + Time-Window Sequencing + 2-Opt + Post-OSRM Verification & Re-Optimization)** trên kho `vietnam_pois_enriched_stage2.parquet` (`49.207` POI thật).
   - Cài đặt thuật toán gợi ý điểm thay thế gần tuyến đường (`suggest_alternatives`).
   - Thực nghiệm đối đầu trực tiếp trên **30 kịch bản du lịch đa vùng/hub** (có khóa đảo/bán kính, `max_pois_per_day`, hard budget ≤ 100%, bẫy phủ định) giữa 4 hệ thống: `Random Hub-Scoped` vs `Greedy Nearest` vs `Pure Gemini API` vs **`Self-Trained AI (#1 + #2) + TOPTW-B`**.
   - Đo đầy đủ & tách biệt: `DB-Grounded POI Rate & Valid Coord Rate (%)`, `Sourced vs Estimated Field Rate`, `Total Travel Distance (km/ngày)` ở cùng mật độ điểm, `CSR (%)` (kể cả hậu kiểm OSRM & hard budget ≤ 100%), `Relevance & Diversity`, và phân tách CPU Latency từng công đoạn (`AI #1`, `AI #2`, `AI #3`, `OSRM`, `Gemini`).
2. Cùng mình kiểm định chất lượng thực tế các lịch trình mẫu (Đà Lạt, Đà Nẵng/Hội An, Phú Quốc, Nha Trang, Sa Pa, Huế...) và nghiệm thu Gate 3 (`100%` DB-grounded & valid coord, `CSR ≥ 95%`, giảm `≥ 35% km` vs Random & vượt Greedy về tổ hợp quãng đường + độ hợp gu, `suggest_alternatives 100%`, `AI #3 optimizer p95 < 150ms`; giữ `deployment_e2e_request_latency_gate = PENDING_DOCKER_BENCHMARK` cho Chặng 4).
```

---

## Prompt Chặng 4 — Tích hợp Full-Stack (PostgreSQL + `apps/ai-service` + Laravel + Bản đồ MapLibre GL Mobile PWA)

> **Chỉ dùng sau khi đã nghiệm thu trọn bộ AI #1, AI #2, AI #3 (Chặng 0 → Chặng 3):**

```text
Mình chuyển sang **Chặng 4 — Tích hợp Full-Stack tính năng AI Map Trip Planner** vào dự án SocialTravelBooking (thay thế giao diện Gemini Chatbot cũ).

Trước khi làm bất kỳ việc gì, hãy đọc kỹ:
1. @[docs/AI_TRAINING_HANDOFF.md]
2. @[docs/ai-trip-planner/README.md]
3. @[docs/ai-trip-planner/ARCHITECTURE_AND_EXPERIMENT_PLAN.md]
4. @[docs/design-system.md]

Hãy lên `/plan` chi tiết trước khi code cho 3 tầng:
1. **AI Microservice (`apps/ai-service`):** Nạp artifacts AI #1, #2, #3 (mount read-only qua `infra/docker-compose.backend.yml`), thêm endpoints `POST /trip/parse`, `POST /trip/generate`, `POST /trip/suggest-alternatives`.
2. **Backend Laravel (`apps/api`):**
   - Migration tạo bảng `vietnam_pois`, `trip_itineraries`, `trip_itinerary_items` + command `php artisan pois:import-vietnam` nạp dữ liệu thật + đồng bộ `services` của STB.
   - `HybridRoutingService` (Redis 7d cache + OSRM Public + Haversine×1.32 fallback) tính khoảng cách, phút di chuyển và polyline.
   - API `/api/v1/trip-planner/*` (tìm kiếm POI theo map viewport/tỉnh/từ khóa, CRUD lịch trình, sinh lịch trình bằng AI tự train, gợi ý thay thế, tính lại tuyến đường, chia sẻ lịch trình lên MXH).
3. **Mobile PWA (`apps/mobile`):**
   - Thay thế màn hình Chatbot Gemini cũ bằng **Trip Planner Studio** dùng **MapLibre GL JS + OpenFreeMap** (100% miễn phí, không API key): bản đồ đánh số `1→2→3→4` + polyline + tổng km/phút/giá dự trù; cho phép tự tìm & thêm địa điểm trên toàn Việt Nam, chấm ghim tùy chỉnh, nhờ AI tạo sẵn rồi tự do chỉnh sửa (thêm/xóa/đổi thứ tự/sửa chi phí dự trù/gợi ý điểm thay thế gần đây), bấm "Đặt ngay" cho dịch vụ STB và chia sẻ lên MXH.
4. Viết đầy đủ Feature Tests, chạy Pint + PHPUnit + Mobile PWA build, **đo benchmark triển khai NLU + Trip Planner thật trên container Docker `stb_ai_service`** (báo cáo p50/p95 E2E: tiền xử lý + tách từ + `session.run`, phần cứng CPU/thread, khi rảnh & có tải để đóng `deployment_latency_gate`), giữ attribution OpenFreeMap/OSRM và kiểm thử E2E trên stack Docker thật.
```
