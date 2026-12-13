# Kiến trúc Hệ thống & Kế hoạch Thực nghiệm — AI Map Trip Planner (Toàn Việt Nam)

> **Mục tiêu sản phẩm:** Xây dựng tính năng **Lập Lịch Trình Du Lịch Tương tác trên Bản đồ Toàn Việt Nam** (tự tạo thủ công + AI tự huấn luyện tạo sẵn + người dùng tự do chỉnh sửa), thay thế hoàn toàn giao diện Gemini Chatbot cũ bị bó hẹp trong danh mục dịch vụ nội bộ.
> **Mục tiêu khoa học:** Thiết kế kiến trúc **Neuro-Symbolic / Hybrid Multi-Task AI** hoàn toàn tự huấn luyện, chạy self-hosted siêu nhẹ trong `apps/ai-service` (ONNX INT8 + LightGBM/Optimizer CPU), có kiểm chứng thực nghiệm đối chiếu công bằng giữa các mô hình tiếng Việt (bao gồm **`Qualcomm-AI-Research/BamiBERT`**, **`uitnlp/visobert`**, **`vinai/phobert-base-v2`**) và **`Gemini API`**.

---

## 1. Đánh giá Khả thi Nguồn mở 100% Miễn phí (Đã kiểm chứng 2026-12-13)

| Thành phần                               | Giải pháp chốt                                                                                                                                                                                                                                                                                                                                                                                                | Kết quả kiểm chứng thực tế                                                                                                                                                                                                                                                                                                                           | Mức độ khả thi |
| :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- |
| **Map Tiles & UI**                       | **MapLibre GL JS** + **OpenFreeMap** (`https://tiles.openfreemap.org/styles/liberty`)                                                                                                                                                                                                                                                                                                                         | Đã kiểm chứng `HTTP 200`; vector tiles sắc nét, **0 API key, không cần thẻ tín dụng**. _Lưu ý vận hành:_ Public instance không có SLA chính thức → bắt buộc giữ attribution OpenStreetMap/OpenFreeMap và tách config `MAP_STYLE_URL` để dễ chuyển nhà cung cấp/self-host khi tăng tải.                                                               | **9.5/10**     |
| **Kho POI toàn Việt Nam**                | **OpenStreetMap Vietnam** (`https://download.geofabrik.de/asia/vietnam-latest.osm.pbf`) + **Wikidata/Wikimedia Commons** + **STB `services`**                                                                                                                                                                                                                                                                 | File nén PBF toàn Việt Nam chỉ **`320.1 MB`**; qua Chặng 0 lọc sạch còn **`49.180` điểm thật** phủ `34/34` tỉnh/thành (chuẩn Nghị quyết `202/2025/QH15` tại `vietnam_geo_catalog.json`), lưu Parquet `3.64 MB`, lưu `assignment_method` (`95.55%` `polygon_exact`). Sau Chặng 2 cộng thêm `27` dịch vụ STB thật thành kho enriched **`49.207` POI**. | **8.5/10**     |
| **Tính khoảng cách & Polyline đường đi** | **2-Tier Hybrid Routing:**<br>1. _Trong vòng tối ưu AI:_ Haversine hiệu chỉnh hệ số đường bộ VN (`×1.32`) + vận tốc nội đô/liên tỉnh (`< 0.1 ms`).<br>2. _Hiển thị & hậu kiểm lịch trình:_ **OSRM Demo Public** (`router.project-osrm.org`, policy `≤ 1 req/s`, mục đích thử nghiệm/phi thương mại) + **Cache Redis 7 ngày** + throttle + adapter chuyển nhà cung cấp/self-host + fallback tự động về Tier 1. | Không tự host `osrm-backend` toàn quốc ở môi trường local để tránh tốn 4–6 GB RAM. Có throttle `≤ 1 req/s`, theo dõi tỷ lệ lỗi/fallback và **hậu kiểm thời gian/ràng buộc sau khi nhận tuyến OSRM thật**.                                                                                                                                            | **9/10**       |

### 3 Giới hạn Thực tế của Nguồn mở & Giải pháp Thiết kế Đi kèm

1. **Dữ liệu giá trên OSM thưa (~0.29% có tag `fee`/`charge`, chỉ `74` điểm parse được VND):**
   - _Giải pháp:_ Huấn luyện **AI #2A (Cost & Duration Estimator)** dự đoán mức chi phí tham khảo (`pred_cost_vnd`) kèm **khoảng bất định `[pred_cost_low_vnd, pred_cost_high_vnd]` & mức tin cậy** và thời lượng chơi (`pred_duration_min`) cho POI OSM; giữ **100% giá thật** cho dịch vụ thuộc sàn SocialTravelBooking (`source = 'stb_service'`) và vé OSM (`osm_fee`), hiển thị rõ nhãn `"Giá tham khảo (AI)"` vs `"Giá niêm yết"`, fallback về `Category-SubCategory Median` nếu ML không cải thiện, và cho phép người dùng tự sửa chi phí trên từng điểm.
2. **OSM không có nhiều ảnh người dùng:**
   - _Giải pháp:_ Ghép ảnh công khai từ **Wikimedia Commons** (qua `wikidata` / `wikimedia_commons` tag) cho các danh thắng/di tích; giữ ảnh thật cho dịch vụ STB; hiển thị thẻ icon phân loại tối giản, sạch sẽ cho quán ăn/cafe địa phương (tránh ảnh vỡ).
3. **Quán nhỏ mới mở trong hẻm có thể chưa lên OSM:**
   - _Giải pháp:_ Hỗ trợ nút **"Ghim địa điểm tùy chỉnh trên bản đồ"** (người dùng chấm tọa độ bất kỳ, nhập tên + giá dự trù) để không bao giờ bị giới hạn bởi kho POI có sẵn.

---

## 2. Kiến trúc Tổng thể Hệ thống

```mermaid
flowchart TB
    subgraph Client["Mobile PWA (MapLibre GL JS + OpenFreeMap)"]
        MAP["Bản đồ tương tác\nGhim 1→2→3→4 + Polyline + Tổng km/phút/giá"]
        TL["Timeline theo ngày\nTự tìm & thêm POI / Kéo đổi thứ tự / Chỉnh giá / Nút Đặt STB"]
        AI_IN["Form + Ô nhập yêu cầu tiếng Việt\n('Đi Đà Lạt 3N2Đ 5tr thích săn mây, cafe chill...')"]
    end

    subgraph Laravel["Laravel API (stb_api + Redis)"]
        POI_API["GET /api/v1/trip-planner/pois/search\n(PostgreSQL unaccent + bbox + STB services)"]
        TRIP_API["CRUD /api/v1/trip-planner/itineraries\n+ POST /ai-generate + POST /route-metrics"]
        ROUTE_SVC["HybridRoutingService\n(Redis 7d Cache -> OSRM Public -> Haversine×1.32)"]
    end

    subgraph AIService["FastAPI AI Service (stb_ai_service - Self-Hosted)"]
        NLU["AI #1: Travel NLU (ONNX INT8)\nBamiBERT / ViSoBERT Multi-Task\n(Slots + Multi-Label Vibes + Pace/Group)"]
        RANK["AI #2: POI Scorer & Cost/Duration\n(LightGBM / Two-Tower + Embeddings)"]
        OPT["AI #3: Route Optimizer (TOPTW-B)\n(Spatial Clustering + Time-Window + 2-Opt)"]
        NLU --> RANK --> OPT
    end

    subgraph Data["PostgreSQL + Offline ETL"]
        POI_DB[("vietnam_pois\n(OSM + Wikidata + STB Sync)")]
        TRIP_DB[("trip_itineraries\ntrip_itinerary_items")]
    end

    AI_IN --> TRIP_API --> NLU
    OPT --> TRIP_API --> ROUTE_SVC --> MAP
    TL --> POI_API --> POI_DB
    TL --> TRIP_API --> TRIP_DB
```

---

## 3. Thiết kế Dữ liệu (Schema & Taxonomy Chuẩn)

### 3.1. Taxonomy 8 Nhóm Địa điểm Chuẩn (`poi_category`)

Toàn bộ tag thô từ OpenStreetMap (`tourism`, `amenity`, `leisure`, `natural`, `historic`, `shop`) và `services.type` của STB được chuẩn hóa về **8 nhóm sạch**:

| `poi_category`       | Nguồn OSM điển hình                                                                              | Khung giờ phù hợp mặc định                      | Thời lượng gợi ý    |
| :------------------- | :----------------------------------------------------------------------------------------------- | :---------------------------------------------- | :------------------ |
| `food`               | `amenity=restaurant\|fast_food\|food_court\|ice_cream`                                           | Trưa (`11:00–13:30`), Tối (`18:00–20:30`), Sáng | 60–90 phút          |
| `cafe`               | `amenity=cafe\|bakery`                                                                           | Sáng (`07:30–10:00`), Chiều (`14:30–17:00`)     | 60 phút             |
| `attraction`         | `tourism=attraction\|museum\|gallery\|artwork`, `historic=*`, `amenity=place_of_worship`         | Sáng, Chiều                                     | 75–120 phút         |
| `nature`             | `natural=beach\|peak\|waterfall\|cave\|bay`, `tourism=viewpoint`, `leisure=park\|nature_reserve` | Sáng sớm, Chiều                                 | 90–150 phút         |
| `entertainment`      | `tourism=theme_park\|zoo\|aquarium`, `leisure=water_park\|amusement_arcade`, `amenity=cinema`    | Chiều, Tối                                      | 120–180 phút        |
| `shopping_nightlife` | `amenity=marketplace\|bar\|pub\|nightclub`, `shop=mall\|department_store`                        | Chiều muộn, Tối (`19:30–22:30`)                 | 60–120 phút         |
| `stay`               | `tourism=hotel\|hostel\|guest_house\|resort\|motel` + STB `hotel/homestay`                       | Check-in / Điểm xuất phát ngày                  | Theo đêm            |
| `stb_service`        | Đồng bộ trực tiếp từ bảng `services` (`tour`, `hotel`, `homestay`, `vehicle`)                    | Theo loại hình                                  | Có nút **Đặt ngay** |

### 3.2. Bộ 12 Nhãn Phong cách / Sở thích (`vibe_tags` — dùng chung cho AI #1, AI #2, AI #3)

1. `food_local` (Ẩm thực đặc sản, đồ nướng, hải sản, ăn vặt)
2. `cafe_chill` (Quán cafe view đẹp, sống ảo, chill)
3. `beach_island` (Biển đảo, lặn ngắm san hô, tắm biển)
4. `mountain_cloud` (Núi rừng, săn mây, trekking, thác nước)
5. `culture_history` (Di tích, bảo tàng, chùa chiền, phố cổ, văn hóa)
6. `theme_park_fun` (Công viên giải trí, khu vui chơi, hoạt động cảm giác mạnh)
7. `nightlife_market` (Chợ đêm, phố đi bộ, bar/pub, giải trí đêm)
8. `shopping_souvenir` (Mua sắm, đặc sản làm quà, trung tâm thương mại)
9. `luxury_resort` (Nghỉ dưỡng cao cấp, spa, resort sang trọng)
10. `budget_backpack` (Du lịch tiết kiệm, bình dân, phượt)
11. `family_kid_friendly` (Phù hợp gia đình, trẻ em, người lớn tuổi, di chuyển nhẹ)
12. `photo_checkin` (Địa điểm check-in nổi tiếng, cảnh quan đẹp)

### 3.3. Thiết kế Bảng PostgreSQL (Triển khai ở Chặng 4)

1. **`vietnam_pois`**:
   - `id`, `external_id` (unique, vd `osm:node:123456` hoặc `stb:service:42`), `source` (`osm` | `stb_service` | `custom`), `service_id` (nullable FK → `services.id`).
   - `name`, `name_unaccent` (indexed `gin_trgm_ops`), `province_slug`, `province_name`, `district_name`, `address`.
   - `lat` (`decimal(10,7)`), `lng` (`decimal(10,7)`) (composite B-tree index `['province_slug', 'poi_category']` và `['lat', 'lng']`).
   - `poi_category`, `sub_category`, `vibe_tags` (`jsonb`), `suitable_slots` (`jsonb`: `["morning","lunch","afternoon","dinner","evening"]`).
   - `opening_hours_raw`, `price_source` (`official_stb` | `osm_fee` | `ai_estimated` | `user_custom`), `estimated_cost_vnd` (`integer`), `estimated_duration_min` (`smallint`).
   - `popularity_score` (`float`), `rating_score` (`float`, từ ABSA nếu là STB service), `image_url`, `wikidata_id`, `description`.
2. **`trip_itineraries`**:
   - `id`, `user_id`, `title`, `province_slug`, `province_name`, `start_date`, `days_count`, `travelers_count`, `group_type`, `budget_vnd`, `pace`, `preferences` (`jsonb`), `origin_mode` (`manual` | `ai_generated`), `ai_prompt`, `total_estimated_cost_vnd`, `total_distance_km`, `is_public`, `shared_post_id` (nullable FK → `posts.id`), `timestamps`.
3. **`trip_itinerary_items`**:
   - `id`, `itinerary_id`, `day_number` (`smallint`), `sort_order` (`smallint`), `time_slot` (`morning` | `lunch` | `afternoon` | `dinner` | `evening` | `stay`), `start_time` (`HH:MM`), `duration_min`.
   - `poi_id` (nullable FK → `vietnam_pois.id`), `service_id` (nullable FK → `services.id`), `custom_name`, `lat`, `lng`, `poi_category`, `estimated_cost_vnd`, `notes`.
   - `distance_from_prev_km` (`float`), `travel_minutes_from_prev` (`smallint`), `route_geometry` (`jsonb` — polyline đã cache), `ai_reason` (`text`), `timestamps`.

---

## 4. Kế hoạch Nghiên cứu & Huấn luyện Tuần tự (5 Chặng — Strict Stage-Gate)

> **Quy tắc bắt buộc (kế thừa từ Bài toán 1):**
>
> - Colab luôn pin `transformers==4.49.0` (tránh crash SentencePiece của `uitnlp/visobert`).
> - Không hardcode `HF_TOKEN` hoặc API key trong notebook (đọc từ `userdata.get(...)`).
> - Luôn có **Smart Resume** lưu checkpoint/metrics/artifact vào Google Drive: `STB_AI_Experiments/trip_planner/`.
> - Giữ nguyên pipeline tiền xử lý 7 bước tiếng Việt nhất quán 100% giữa Colab và `apps/ai-service`.
> - Không commit file nặng (`.osm.pbf`, `.parquet`, `.onnx`, `.pkl`, `.joblib`, `.zip`) lên Git.

---

### Chặng 0 — Khảo sát & Xây dựng Kho POI Toàn Việt Nam (Kiểm chứng Tính khả thi)

- **Notebook:** `apps/ai-service/notebooks/06_trip_stage0_vietnam_poi_etl.ipynb`
- **Mục tiêu:** Chứng minh bằng số liệu thật xem dữ liệu nguồn mở OSM + Wikidata tại Việt Nam có đủ dày, đủ sạch cho bài toán hay không trước khi bỏ công train AI.
- **Quy trình ETL:**
  1. Tải `vietnam-latest.osm.pbf` (`320.1 MB`) từ Geofabrik trên Colab (mất ~15 giây).
  2. Parse toàn bộ `nodes` & `ways` (centroid) có tên hợp lệ (`name` hoặc `name:vi`) bằng `osmium` (`pyosmium`), lọc theo các nhóm du lịch/ẩm thực/vui chơi/thiên nhiên/lưu trú.
  3. Gán tỉnh/thành (`34` tỉnh/thành chuẩn `LocationSeeder` của STB) bằng polygon ranh giới hành chính VN hoặc nearest-centroid + `addr:city`/`addr:province`.
  4. Khử trùng lặp không gian (dedup các điểm cùng tên cách nhau `< 60m`), loại nhiễu (ATM, trạm xăng, nhà thuốc, trường học, văn phòng...).
  5. Bổ sung độ nổi tiếng & ảnh từ Wikidata (`sitelinks` count + Wikimedia Commons thumbnail URL) cho các điểm có `wikidata` tag.
  6. Xuất 2 file lên Google Drive (`STB_AI_Experiments/trip_planner/data/`):
     - `vietnam_pois_clean.parquet` (kho POI sạch toàn Việt Nam)
     - `stage0_poi_coverage_report.json` (bảng thống kê số POI theo từng tỉnh & từng `poi_category`, tỷ lệ có giá, có giờ mở cửa, có ảnh).
- **Tiêu chí nghiệm thu (Go/No-Go Gate 0):**
  - Tổng POI du lịch/ăn uống/vui chơi sạch trên toàn VN **≥ 30.000 điểm**.
  - Top 10 điểm đến du lịch trọng điểm (Hà Nội, TP.HCM, Đà Nẵng, Đà Lạt, Phú Quốc, Nha Trang, Hội An, Huế, Sa Pa, Vũng Tàu) mỗi nơi có **≥ 250 POI** đầy đủ cả `food`, `cafe`, `attraction`, `nature`.
  - Tỷ lệ tọa độ hợp lệ trong lãnh thổ VN = `100%`, không trùng lặp tên+tọa độ.

---

### Chặng 1 — AI #1: Vietnamese Travel NLU (Hiểu Yêu cầu Du lịch Tiếng Việt — Multi-Task)

- **Notebook:** `apps/ai-service/notebooks/07_trip_stage1_travel_nlu.ipynb`
- **Bài toán Multi-Task:** Từ 1 câu tiếng Việt tự do, trích xuất đồng thời:
  1. **Task 1A (Token Classification / BIO Slot Extraction):** `DESTINATION` (tỉnh/thành/địa danh), `DURATION_DAYS` (số ngày/đêm), `BUDGET` (ngân sách VND), `TRAVELERS` (số người), **`MAX_POIS_PER_DAY`** (số địa điểm tối đa muốn đi mỗi ngày, vd: _"mỗi ngày khoảng 3 địa điểm"_, _"tối đa 5 điểm/ngày"_ — nếu người dùng không nêu sẽ fallback tự động theo `pace`).
  2. **Task 1B (Multi-Class Classification):** `group_type` (`solo | couple | friends | family | unknown`) & `pace` (`relaxed | moderate | packed`).
  3. **Task 1C (Multi-Label Classification):** `12 vibe_tags` (sở thích mong muốn) + `avoid_tags` (điều muốn tránh, vd: tránh đông đúc, tránh đi xa, tránh đắt).
- **Dataset (`vietnam_travel_nlu_v1`):**
  - Xây dựng **4.000–5.000 mẫu** phân tầng chặt chẽ (Train 70% / Val 15% / Hold-out Test 15%, chia theo template-disjoint để chống học vẹt!), đa dạng teencode (`3n2d`, `5tr`, `2 củ`, `ko thik`, `đi vs ny`, `đl`, `đn`, `pq`, `hcm`), câu ngắn cụt lủn, câu dài nhiều mệnh đề, câu thiếu ngân sách/số ngày, và **30 ca Stress Test thủ công**.
- **Thực nghiệm So sánh Công bằng (5 Phương án — theo đúng yêu cầu của bạn):**
  1. `Rule / Regex Baseline` (mốc đối chứng không dùng ML)
  2. `vinai/phobert-base-v2` (**PhoBERT-v2**, có tách từ `pyvi`)
  3. `uitnlp/visobert` (**ViSoBERT**, raw text)
  4. `Qualcomm-AI-Research/BamiBERT` (**BamiBERT**, raw text)
  5. `Gemini API` (Zero-shot / Few-shot Structured JSON trên cùng tập Test + Stress Test để so Accuracy vs Latency & Cost)
- **Tối ưu & Đánh giá Độ ổn định:**
  - Ablation: Multi-task loss weighting (Uncertainty Weighting / Dynamic Weighting) + Class imbalance weighting cho 12 `vibe_tags` hiếm.
  - Stability check: Chạy 3 random seeds (`42, 102, 2026`) đo `mean ± std` + kiểm tra 30 ca Stress Test (teencode, phủ định _"không thích đi biển chỉ thích lên núi"_, ngân sách mơ hồ _"tầm trung"_).
  - Xuất model vô địch sang **ONNX INT8** (`trip_nlu_int8.onnx`), đo độ trễ CPU & sai lệch F1 so với FP32 (`drop ≤ 0.5%`).
- **Tiêu chí nghiệm thu (Go/No-Go Gate 1 — tách 2 tầng rõ ràng):**
  - **`quality_gate` (Nghiệm thu tại Chặng 1 — chọn model chỉ trên `Val`, đánh giá trên Test + Independent Human Test):**
    - `Slot Entity F1 ≥ 92%` (5 slots gồm `MAX_POIS_PER_DAY`)
    - `Vibe Multi-Label Macro-F1 ≥ 88%`
    - `Group & Pace Macro-F1 ≥ 90%`
    - `Stress Test 30 ca ≥ 93%` + công bố kết quả **Independent Human-Written Test** (không template)
    - Độ ổn định `std ≤ 0.8%` qua 3 seeds; sai lệch ONNX INT8 so với FP32 `≤ 0.5%`
  - **`deployment_latency_gate` (Nghiệm thu triển khai tại Chặng 4 trên Docker `stb_ai_service` thật):**
    - Mục tiêu tối ưu E2E CPU (`preprocess + tokenize + session.run`, báo cáo p50/p95, phần cứng, thread settings) `< 30 ms` (hoặc đạt ngân sách độ trễ triển khai đã thống nhất).

---

### Chặng 2 — AI #2: Context-Aware POI Ranker + Cost & Duration Estimator

- **Notebook:** `apps/ai-service/notebooks/08_trip_stage2_poi_ranker_and_cost.ipynb`
- **Bài toán gồm 2 nhánh huấn luyện tuần tự trên kho `vietnam_pois_clean.parquet` + STB `services`:**
  - **Nhánh 2A — Cost & Duration Estimator (Regression):**
    - Dự đoán `estimated_cost_vnd` (chi phí/người/lượt) và `estimated_duration_min` (thời lượng lưu lại) từ `(poi_category, sub_category, province_tier, distance_to_center_km, popularity_score, name/tag embeddings, price_hints)`.
    - **Provenance & Data Dictionary bắt buộc trước khi train:** Phân biệt rạch ròi nguồn nhãn (`official_stb` giá niêm yết thật | `osm_fee` giá vé OSM | `curated_survey` mẫu khảo sát thực tế có ngày/nguồn/đơn vị chuẩn VND/người/lượt | `prior_estimate`). Không huấn luyện ML để "học lại quy tắc tự sinh"; nếu tập ground truth thực của thời lượng/giá còn mỏng, sử dụng mô hình hồi quy có khoảng tin cậy hoặc fallback về `Category-Province Median` có dải bất định và ghi rõ mức tin cậy.
    - So sánh: `Category-Province Median` vs `Ridge` vs `LightGBM` vs `CatBoost` → đánh giá bằng `MAE`, `MAPE`, `R²` trên tập ground truth thực và **Leave-One-Province-Out CV**.
  - **Nhánh 2B — Context-Aware POI Ranker (Learning-to-Rank):**
    - Chấm điểm `relevance_score(user_context, poi, time_slot)` để chọn đúng địa điểm hợp gu + đúng buổi (`morning`, `lunch`, `afternoon`, `dinner`, `evening`).
    - **Rubric Relevance Độc lập:** Thiết lập thang chấm `0–3` (`0=không phù hợp/vi phạm avoid`, `1=chấp nhận được`, `2=hợp gu & đúng buổi`, `3=rất phù hợp/biểu tượng`) cho tập query–candidate đánh giá độc lập (có tỉnh giữ kín không đưa vào train), không dùng cùng một hàm điểm quy tắc để vừa gán nhãn vừa đánh giá.
    - Đầu vào đặc trưng: Cosine similarity giữa embedding yêu cầu người dùng & embedding POI (dùng encoder vô địch Chặng 1), khớp `vibe_tags` & không dính `avoid_tags`, phù hợp `time_slot`, phù hợp `budget_per_day`, độ nổi tiếng (`popularity_score`), khoảng cách trung tâm, điểm ABSA (nếu là STB service).
    - So sánh tuần tự: `Popularity Baseline` vs `TF-IDF Cosine` vs `LightGBM LambdaMART` vs `CatBoost YetiRank` (chỉ thêm `Two-Tower Neural Net` nếu dữ liệu nhãn thực đủ lớn chứng minh cải thiện).
    - Đánh giá: `NDCG@10`, `MRR`, `HitRate@10`, `Intra-List Diversity (ILD)`, và **Cross-Province Generalization**.
- **Tiêu chí nghiệm thu (Go/No-Go Gate 2 — đã đồng bộ thống nhất tiêu chí 2A/2B theo `REVIEW_AND_REMEDIATION.md` Mục 7; _ghi chú hậu nghiệm:_ bản v1 ban đầu ghi `MAPE -25%` ở tài liệu nhưng notebook đo `MAE/WAPE` nên v1 được giữ nguyên lịch sử với trạng thái `NEEDS_REVIEW`, không ghi đè):**
  - **Nhánh 2A (Cost & Duration Estimator — đánh giá LOPO-CV thuần trên POI chưa có giá niêm yết, tách riêng `official_stb` vốn luôn giữ 100% giá thật từ DB; báo song song `MAE`, `MdAE`, `WAPE`, `MAPE(>0)`, `R²` & lỗi theo từng category/fold):**
    - `0` dự đoán âm/bất thường; xuất đầy đủ khoảng bất định `[low, high]` & `cost_confidence` (`high`/`medium`/`low`); tự động fallback về `Category-SubCategory Median` trên mọi danh mục mà ML không vượt Median trên LOPO-CV.
    - **`stay_cost_vnd` (VND/phòng/đêm):** `WAPE` và `MAE` giảm **≥ 25%** so với `Category-SubCategory Median` trên LOPO-CV.
    - **`visit_cost_vnd` (VND/người/lượt, có nhiều điểm miễn phí `0 VND`):** `WAPE` và `MAE` thắng `Category-SubCategory Median` trên LOPO-CV sạch (đã loại `stay` khớp nhầm & tách `official_stb`), cải thiện `WAPE`/`MAE` ≥ 15% (hoặc tự động fallback từng nhóm khi không vượt) và không giảm `R²` bất thường.
    - **`visit_duration_min` (phút/lượt, chỉ train/eval trên nhãn thật `curated + official_stb`, zero circularity với `osm_fee`):** thắng `Category-SubCategory Median` trên `MAE` và `R²`.
  - **Nhánh 2B (Context-Aware POI Ranker — tách rõ `destination/hub_slug` khỏi `province_slug`, có lọc bán kính/đảo + khử trùng lặp hậu xử lý):**
    - `weak_label_rubric_test_8p` (8 tỉnh chưa thấy): `NDCG@10 ≥ 0.82` & thắng cả 3 baseline (`Popularity`, `TF-IDF`, `PhoBERT Cosine`).
    - `rule_regression_golden_12` (12 kịch bản hồi quy theo hub/radius): `NDCG@10 ≥ 0.82` & `AvoidViol@5 = 0%`.
    - `independent_domain_curated_eval` (tập chấm điểm trực tiếp theo tên địa danh thực tế, KHÔNG dùng công thức rubric/feature; ghi rõ giới hạn `single_annotator`, cần bổ sung multi-annotator/telemetry ở Chặng 4): `NDCG@5 / NDCG@10` vượt rõ cả 3 baseline và không có lỗi lặp/sai đảo/sai đặc sản trong Top-5.
    - **Latency phân tách phạm vi rõ ràng:** `ranker_scoring_with_features_500poi_p95_ms < 40 ms` trên CPU (đo tách biệt với `query_encode_ms` & `hub_retrieval_ms`; `deployment_e2e_request_latency_gate` nghiệm thu trên Docker `stb_ai_service` ở Chặng 4).

---

### Chặng 3 — AI #3: Itinerary Route Optimizer (`TOPTW-B`) & Benchmark Đối đầu Gemini

- **Notebook:** `apps/ai-service/notebooks/09_trip_stage3_route_optimizer_eval.ipynb`
- **Thuật toán Tối ưu Hành trình (Operations Research + AI Scoring):**
  1. **Candidate Retrieval:** Lọc POI theo tỉnh/thành mục tiêu → chấm điểm theo từng buổi bằng **AI #2** → giữ Top-K ứng viên mỗi nhóm (`food`, `cafe`, `attraction`, `nature`, `entertainment`, `shopping_nightlife`, `stb_service`).
  2. **Multi-Day Spatial Clustering:** Phân cụm địa lý cân bằng theo `days_count` (K-Means / Constrained Medoids theo tọa độ `lat/lng`) để mỗi ngày tập trung gọn trong 1 khu vực (tránh chạy ngược xuôi qua lại giữa các đầu thành phố).
  3. **Intra-Day Time-Window Sequencing (Beam Search / Simulated Annealing + 2-Opt):**
     - Lấp đầy lịch trình từng ngày theo nhịp sinh học (`Sáng → Ăn trưa gần điểm sáng → Cafe/Chiều → Ăn tối → Chơi tối`) theo `max_pois_per_day` (nếu người dùng yêu cầu cụ thể từ AI #1, vd: 3 điểm/ngày) hoặc mặc định theo `pace` (`relaxed`: 3–4 điểm/ngày, `moderate`: 4–5 điểm/ngày, `packed`: 6 điểm/ngày).
     - Hàm mục tiêu đa tiêu chí:
       $$\max \sum_{i \in S} \text{Score}_{\text{AI2}}(i) - \lambda_d \cdot \text{TotalDistanceKm}(S) - \lambda_b \cdot \max(0, \text{Cost}(S) - \text{Budget})$$
     - Ràng buộc cứng:
       - **Chống lặp điểm có ngoại lệ rõ ràng:** Cấm lặp điểm tham quan/ăn uống theo `poi_id` giữa các ngày; **cho phép lặp** nơi lưu trú (`poi_category = 'stay'`) và điểm xuất phát/kết thúc ngày.
       - **Ngân sách (Hard Constraint mặc định):** Tổng chi phí dự trù phải **`≤ 100%` ngân sách mục tiêu** (chỉ cho phép nới linh hoạt tối đa `+10%` khi người dùng chủ động bật tùy chọn linh hoạt), hiển thị rõ khoảng giá và thành phần ước tính vs giá niêm yết.
       - **Giờ mở cửa & Hậu kiểm sau OSRM:** Áp dụng giờ mở cửa thực (`opening_hours_raw`) khi có dữ liệu và ghi rõ `suitable_slots` chỉ là khung gợi ý; sau khi nhận tuyến/thời gian di chuyển thực từ OSRM phải **hậu kiểm lại lịch trình** (thời gian + ngân sách) để tái tối ưu hoặc báo không khả thi nếu vượt khung giờ. Không xếp 2 bữa ăn liên tiếp.
  4. **Tính năng "Gợi ý điểm thay thế gần đây" (`suggest_nearby`):** Khi người dùng không thích 1 điểm trong lịch trình, trả về Top 5 điểm cùng loại/cùng gu gần điểm trước & sau nhất (độ lệch quãng đường nhỏ nhất).
- **Benchmark Đối đầu Trực tiếp (30 kịch bản du lịch đa vùng/hub Việt Nam — bao gồm đảo Phú Quốc/Côn Đảo/Cát Bà, núi Sa Pa/Đà Lạt/Măng Đen, biển Đà Nẵng/Hội An/Nha Trang/Quy Nhơn, di sản Hà Nội/Huế/Ninh Bình/TP.HCM/Cần Thơ):**
  - So sánh **4 hệ thống** _(giữ tương đương mật độ số POI/ngày để so quãng đường công bằng)_:
    1. `Random Hub-Scoped Baseline`
    2. `Greedy Nearest + Popularity Baseline`
    3. `Pure Gemini API (gemini-2.5-flash)` _(cache trên Drive; đối chiếu địa danh với kho POI thật & kiểm chứng ràng buộc)_
    4. **`Self-Trained AI (#1 ONNX INT8 + #2 v2 Ranker/Cost) + AI #3 TOPTW-B`** _(Spatial Clustering + Time-Window Sequencing + 2-Opt + Hậu kiểm/Tái tối ưu sau OSRM)_
  - Các chỉ số đo lường tách biệt (không gộp mơ hồ):
    1. `DB-Grounded POI Rate & Valid Coord Rate (%)` — tách biệt hoàn toàn với `Sourced vs AI-Estimated Price Rate` và `Opening-Hours Raw vs Suitable-Slots Rate`.
    2. `Total Travel Distance (km/ngày)` — so sánh ở cùng mật độ điểm/ngày (`±10%`).
    3. `Constraint Satisfaction Rate (CSR %)` — đúng số ngày, tuân thủ `max_pois_per_day`/pace, không lặp 2 bữa ăn liên tiếp, **hard budget ≤ 100%** (mặc định không nới 110%), **0 lặp điểm tham quan** (cho phép lặp `stay`), **0 vi phạm `avoid_tags`**, và **khả thi thời gian sau hậu kiểm OSRM**.
    4. `Relevance (AI #2 Score) & Intra-Day Category Diversity` — độ hợp gu & đa dạng loại hình.
    5. `Separated CPU Latency Breakdown (p50/p95 ms)` — tách rạch ròi: `ai1_nlu_onnx_ms`, `ai2_hub_retrieval_scoring_ms`, `ai3_toptw_optimizer_ms`, `osrm_tier2_network_ms`, và `gemini_remote_api_ms`.
- **Tiêu chí nghiệm thu đăng ký trước (Pre-Registered Go/No-Go Gate 3):**
  - `db_grounded_poi_rate = 100%` & `valid_coord_rate = 100%` (trong đúng vùng hub/đảo).
  - `CSR ≥ 95%` (mục tiêu mở rộng `≥ 98%`, gồm hard budget `≤ 100%`, `0%` lặp điểm tham quan, `0%` vi phạm `avoid_tags`, khả thi sau hậu kiểm OSRM).
  - Giảm quãng đường di chuyển/ngày **≥ 35%** so với `Random` (ở cùng số điểm/ngày) và vượt trội `Greedy Nearest` về tổ hợp `(quãng đường, độ hợp gu AI #2)`.
  - `suggest_alternatives` hoạt động đúng `100%` trên tập kiểm thử thay thế điểm (trả đúng loại hình, không lặp điểm đã có, độ lệch quãng đường tối thiểu).
  - **`ai3_toptw_optimizer_cpu_p95 < 150 ms`** (trên Colab CPU); **`deployment_e2e_request_latency_gate = PENDING_DOCKER_BENCHMARK`** (đo trọn request E2E `< 300 ms` trên Docker `stb_ai_service` thật ở Chặng 4).

---

### Chặng 4 — Tích hợp Full-Stack vào SocialTravelBooking (Production)

1. **AI Microservice (`apps/ai-service`):**
   - Nạp thêm artifacts đã chốt (`trip_nlu_int8.onnx`, `poi_ranker.txt`/ONNX, `cost_estimator.txt`/ONNX, `poi_embeddings.npz`) qua mount read-only `/app/models/trip_planner:ro`.
   - Thêm các endpoints:
     - `POST /trip/parse` (AI #1)
     - `POST /trip/generate` (AI #1 + AI #2 + AI #3 → trả lịch trình hoàn chỉnh theo ngày kèm tọa độ, lý do AI chọn, chi phí & thời lượng dự trù)
     - `POST /trip/suggest-alternatives` (gợi ý 5 điểm thay thế tối ưu khoảng cách)
2. **Backend Laravel (`apps/api`):**
   - Migration tạo `vietnam_pois`, `trip_itineraries`, `trip_itinerary_items` + Artisan command `php artisan pois:import-vietnam` (nạp từ `vietnam_pois_clean.parquet` / `.jsonl` + tự động đồng bộ `services` của STB).
   - `HybridRoutingService`: Tính khoảng cách & polyline đường đi giữa chuỗi điểm (cache Redis 7 ngày → gọi OSRM Public → fallback Haversine×1.32).
   - REST API `/api/v1/trip-planner/*`: tìm POI trên bản đồ (theo từ khóa, bounding box viewport, tỉnh thành, danh mục), tạo/lưu/cập nhật lịch trình, gọi AI sinh lịch trình, tính lại tuyến đường khi kéo thả, chia sẻ lịch trình lên Mạng xã hội (`posts`).
3. **Mobile PWA (`apps/mobile`):**
   - Thay thế màn hình Chatbot Gemini cũ bằng **Trip Planner Studio**:
     - Bản đồ tương tác **MapLibre GL JS** + **OpenFreeMap** (bản đồ vector mượt có marker đánh số `1, 2, 3...` theo màu từng ngày + polyline tuyến đường + chip tổng `km · phút · VND`).
     - Chế độ **Tự tạo thủ công** (tìm kiếm toàn Việt Nam + lọc theo danh mục + ghim điểm tùy chỉnh) & chế độ **AI Lên lịch trình tự động** (gõ câu tiếng Việt tự nhiên hoặc chọn nhanh điểm đến/số ngày/ngân sách/gu → AI dựng ngay lên bản đồ để người dùng tự do sửa/xóa/đổi thứ tự/đổi điểm thay thế).
     - Tích hợp nút **"Đặt ngay"** trên các địa điểm thuộc hệ sinh thái SocialTravelBooking và nút **"Chia sẻ lịch trình"** lên MXH du lịch.
