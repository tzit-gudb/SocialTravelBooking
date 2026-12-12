# Tài liệu Bàn giao Ngữ cảnh — AI & Hạ tầng Production (SocialTravelBooking)

> **Mục đích:** Giúp Agent ở phiên làm việc mới tiếp quản **ngay lập tức** toàn bộ tiến độ AI & Hạ tầng của dự án **SocialTravelBooking** mà không cần đọc lại lịch sử hội thoại cũ.
> **Cập nhật lần cuối:** 2026-12-12 | **Trạng thái:** ✅ **HOÀN THÀNH TOÀN BỘ Bài toán 1 (ABSA + Auto-Moderation GĐ1–GĐ6 + ONNX INT8 + Docker `stb_ai_service` + E2E Verified + Push `main`/Vercel)** & ✅ **HOÀN THÀNH Hạ tầng Tên miền chính thức `socialtravelbooking.id.vn` + Email Pro v4 + Cloudflare Named Tunnel cố định + Docker All-in-One Backend (7 container)**.

---

## 1. Tổng quan Dự án & Trạng thái Hiện tại

- **Workspace:** `d:\K23_23-27\Ki7\ChuyenNganh2\SocialTravelBooking`
- **Hạ tầng Docker All-in-One (`stb-backend`):** 7 container đang chạy xanh (`stb_redis`, `stb_ai_service`, `stb_api`, `stb_reverb`, `stb_queue`, `stb_scheduler`, `stb_cloudflared`).
- _(Lưu ý: `demo-out/`, `.agent/skills/vid-making/`, `infra/.env.tunnel`, `apps/ai-service/.venv/`, `apps/ai-service/models/*.onnx|*.zip` KHÔNG được commit lên Git — đã có quy tắc trong `.gitignore`)._

### Tiến độ tổng thể các chặng

- ✅ **Chặng 1:** Tối ưu hiệu năng DB/BE/FE, Realtime toàn diện qua Laravel Reverb, Automation Native Laravel (8 scheduled commands + 6 queued email + QR CID inline).
- ✅ **Chặng 2A:** Tích hợp Gemini API (AI Trip Planner + AI Tour Itinerary Generator), đóng gói iOS PWA, deploy Web & PWA lên Vercel.
- ✅ **Hạ tầng Tên miền, Email Doanh nghiệp & Docker Backend (2026-12-12):**
  - Tên miền chính thức `socialtravelbooking.id.vn` (Mắt Bão → Cloudflare DNS), Email Pro v4 (`no-reply@socialtravelbooking.id.vn`), Vercel Custom Domains, Cloudflare Named Tunnel cố định & Docker Compose All-in-One Backend (`stb-backend`, 7 container).
- 🔄 **Chặng 2B — Mô hình AI tự huấn luyện:**
  - **Bài toán 1A (ABSA) & 1B (Auto-Moderation):** ✅ **HOÀN THÀNH 100%** (GĐ1–GĐ6 trên Colab + 3 model ONNX INT8 trong `apps/ai-service/models/` + đóng gói `stb_ai_service` trong `infra/docker-compose.backend.yml` + kiểm thử E2E qua production tunnel & queue + pass PHPUnit/Web/Mobile build + đã push `main` & deploy Vercel).
  - **Bài toán 2 (Hybrid Recommender System):** ⏳ **BƯỚC TIẾP THEO**.

---

## 2. Hạ tầng Production & Tên miền Chính thức (`socialtravelbooking.id.vn`)

### 2.1. Bản đồ 5 dịch vụ & Tên miền (Cloudflare DNS: `yolanda.ns.cloudflare.com`, `apollo.ns.cloudflare.com`)

| Địa chỉ                                        | Dịch vụ đích                                                                       | Trạng thái & Ghi chú                                                               |
| :--------------------------------------------- | :--------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| **`https://socialtravelbooking.id.vn`**        | **Mobile PWA** (`social-travel-booking-pwa`, `prj_fqP5v8O9QHgUWFKKNi9Aa9IXczV9`)   | ✅ `READY` (Cloudflare `A` → `216.198.79.1`, DNS only)                             |
| **`https://portal.socialtravelbooking.id.vn`** | **Web Portal** (`social-travel-booking-web`, `prj_ZlLGs7u9bi2CtadGvBvxYyULsIuf`)   | ✅ `READY` (Cloudflare `CNAME` → `82b9f496a4cc99c2.vercel-dns-017.com`, DNS only)  |
| **`https://api.socialtravelbooking.id.vn`**    | **Laravel API** (`stb_api`, port `8000` qua Cloudflare Named Tunnel `stb-backend`) | ✅ `HTTP 200` (Tunnel route: `http://api:8000`, link cố định vĩnh viễn!)           |
| **`wss://ws.socialtravelbooking.id.vn`**       | **Laravel Reverb** (`stb_reverb`, port `8080` qua Named Tunnel `stb-backend`)      | ✅ Tunnel route: `http://reverb:8080`                                              |
| **`no-reply@socialtravelbooking.id.vn`**       | **Mắt Bão Email Pro v4** (`s129d209.emailserver.vn:587`, IP `103.110.129.209`)     | ✅ MX/SPF(`include:smtp.emailserver.vn`)/DMARC/CNAME `mail` chuẩn + test `SEND_OK` |

- **Vercel Team ID:** `team_I2nw2q2CQKAMPR6ydSPZpWZz`.
- **Biến môi trường Production trên Vercel (ĐÃ cố định, không cần sửa nữa):**
  - `social-travel-booking-web`: `VITE_API_BASE_URL=https://api.socialtravelbooking.id.vn/api/v1`, `VITE_REVERB_HOST=ws.socialtravelbooking.id.vn`, `VITE_REVERB_PORT=443`, `VITE_REVERB_SCHEME=https`.
  - `social-travel-booking-pwa`: `EXPO_PUBLIC_API_BASE_URL=https://api.socialtravelbooking.id.vn/api/v1`, `EXPO_PUBLIC_REVERB_HOST=ws.socialtravelbooking.id.vn`, `EXPO_PUBLIC_REVERB_PORT=443`, `EXPO_PUBLIC_REVERB_SCHEME=https`.
- **Firebase Authorized Domains:** Đã hướng dẫn user thêm `socialtravelbooking.id.vn` và `portal.socialtravelbooking.id.vn`.
- **Cloudflare Named Tunnel ID:** `491778a0-03b0-4230-9e09-933f16a21ef9` (`stb-backend`), token lưu an toàn trong file local bị gitignore `infra/.env.tunnel` (`TUNNEL_TOKEN=...`).

### 2.2. Docker All-in-One Backend (`infra/docker-compose.backend.yml`)

- **Lệnh bật/tắt duy nhất:**
  - Bật: `docker compose -f infra/docker-compose.backend.yml up -d` _(hoặc bấm Play trong Docker Desktop → `stb-backend`)_
  - Tắt: `docker compose -f infra/docker-compose.backend.yml down`
- **7 container đang chạy xanh (`stb_backend_net`):**
  1. `stb_redis` (`redis:7-alpine`, healthy, port `6379`)
  2. `stb_ai_service` (`stb-ai-service:latest`, Python 3.11-slim + FastAPI/ONNXRuntime INT8, healthy, mount `apps/ai-service/models:/app/models:ro`, port `127.0.0.1:8001` & nội bộ `http://ai-service:8001`)
  3. `stb_api` (`stb-api-local:latest`, PHP 8.4 CLI server với `PHP_CLI_SERVER_WORKERS=4`, **Zend OPcache `opcache.enable_cli=1` 256MB**, `AI_SERVICE_ENABLED=true`, `AI_SERVICE_URL=http://ai-service:8001`, `working_dir: /var/www/html/public`, port `8000`)
  4. `stb_reverb` (`php artisan reverb:start --host=0.0.0.0 --port=8080`, port `8080`)
  5. `stb_queue` (`php artisan queue:work redis --sleep=3 --tries=3 --timeout=90 --max-time=3600`, `depends_on: redis + ai-service healthy`)
  6. `stb_scheduler` (`php artisan schedule:work` — đã verify chạy `bookings:expire-unpaid` & `bookings:auto-complete-checkouts` `DONE`)
  7. `stb_cloudflared` (`cloudflare/cloudflared:latest`, đọc `TUNNEL_TOKEN` từ `infra/.env.tunnel`)
- **Các tối ưu & fix quan trọng đã áp dụng (KHÔNG ĐƯỢC PHÁ):**
  - Kết nối thẳng vào **PostgreSQL Windows host** (`DB_HOST: host.docker.internal`, port `5432`) để giữ nguyên 100% dữ liệu trên pgAdmin4.
  - **Linux native volume `stb_api_vendor:/var/www/html/vendor`** + **Zend OPcache**: tăng tốc API **x52 lần** (`4,578 ms → 87 ms` local) do loại bỏ nghẽn đọc ~8,000 file `vendor/` qua Windows NTFS ↔ WSL2. _(Khi cài gói Composer mới cần `--build` / cập nhật volume `stb_api_vendor`; khi sửa `routes/` chạy `docker exec -w /var/www/html stb_api php artisan route:clear`)._
  - **Mount `../apps/api/storage/app/public:/var/www/html/public/storage`** để tránh lỗi broken Windows symlink bên trong Linux container.
  - Đã migrate **29 đường dẫn ảnh cũ** trong PostgreSQL (`post_media.url`, `locations.image_url`, `service_media.url`, `holiday_campaigns.banner_url`) từ `http://localhost:8000/storage/...` sang `https://api.socialtravelbooking.id.vn/storage/...` (đã verify `HTTP 200`, `image/jpeg`).

---

## 3. Tài nguyên Google Drive, Colab & Local AI Files

- **Tài khoản Google Drive (`gdrive` CLI):** `tranviet2992005@gmail.com`
- **Thư mục gốc:** `STB_AI_Experiments` (`1y-53rIfizVOmtK0Q_Q-3lirRx4i2YmFO`) | Notebooks: `notebooks` (`1xq_Geo86ID3xwemxNcPDiX-1nGfqJ-ij`)

| Thành phần                                 | Đường dẫn Local                                                           | Drive File ID                                             | Trạng thái      |
| :----------------------------------------- | :------------------------------------------------------------------------ | :-------------------------------------------------------- | :-------------- |
| Kế hoạch tổng thể                          | `docs/ENHANCEMENT_ROADMAP.md`                                             | —                                                         | Tham chiếu      |
| Kế hoạch ABSA & Preprocessing              | `docs/AI_ABSA_EXPERIMENT_PLAN.md`                                         | —                                                         | Tham chiếu      |
| Notebook 01 (GĐ1 & GĐ2)                    | `apps/ai-service/notebooks/01_absa_stage1_stage2_backbone_and_loss.ipynb` | `11YGcGQfJcI2tzS1RwglCN826XdLlF-1S`                       | ✅ Đã chạy xong |
| Notebook 02 (GĐ3 Transfer)                 | `apps/ai-service/notebooks/02_absa_stage3_transfer_and_multidomain.ipynb` | `1qLBVQMfyKbkrkjND_ETWyDE3D3dlQwRT`                       | ✅ Đã chạy xong |
| Notebook 03 (GĐ4 Hybrid/Ensemble)          | `apps/ai-service/notebooks/03_absa_stage4_hybrid_and_ensemble.ipynb`      | `1AhXmR50crC5ZOYK3s5hW8J_iL8Q3dxvA`                       | ✅ Đã chạy xong |
| Notebook 04 (GĐ5 ViHSD & Multi-Task)       | `apps/ai-service/notebooks/04_absa_stage5_vihsd_multitask.ipynb`          | `1nUw74cq-nFsRYZxdVUqmglSkCm5k8pfv`                       | ✅ Đã chạy xong |
| Notebook 05 (GĐ6 Production & ONNX INT8)   | `apps/ai-service/notebooks/05_absa_stage6_production_onnx.ipynb`          | `1AxPdYdIRe3GwJMBvMt5nD0x9LeEcpaDI`                       | ✅ Đã chạy xong |
| Summary JSON GĐ1–2 / GĐ3 / GĐ4 / GĐ5 / GĐ6 | —                                                                         | `1ZCK...` / `1h2O...` / `1EjQ...` / `1hvt...` / `1QPa...` | ✅ Đã tổng hợp  |

### Production ONNX INT8 Models (đã tải về `apps/ai-service/models/`)

- `absa_bamibert_4a_int8.onnx` + `tokenizers/bamibert`
- `absa_visobert_4a_int8.onnx` + `tokenizers/visobert`
- `moderation_visobert_5a_int8.onnx`
- `production_config.json` (chứa weights Per-Aspect SoftVoting, threshold moderation 2 tầng, unified aspects)

---

## 4. Quy tắc Kỹ thuật & Lưu ý Quan trọng (BẮT BUỘC TUÂN THỦ)

1. **Colab Notebooks:** Luôn pin `transformers==4.49.0` (`transformers 5.x` làm crash `uitnlp/visobert` SentencePiece); KHÔNG hardcode `HF_TOKEN` hay API key (đọc từ `userdata.get("HF_TOKEN")`); luôn có Smart Resume vào Drive.
2. **Bảo mật Git:** KHÔNG bao giờ commit `infra/.env.tunnel`, `apps/api/.env`, `*firebase-adminsdk*.json`, `apps/ai-service/.venv/`, `apps/ai-service/models/*.onnx|*.zip`, hay `demo-out/`.
3. **Tính nhất quán khoa học:** Giữ nguyên pipeline tiền xử lý 7 bước (khớp 100% giữa Colab và `apps/ai-service/app/preprocessing.py`), giữ bộ chỉ số VLSP 2018 (`ACD`, `Joint`, `PolMacro`) song song độ đo truyền thống (`Acc`, `SentAcc`, `Macro-F1`, `Recall`, `Confusion Matrix`).
4. **PowerShell Windows:** Dùng `; if ($LASTEXITCODE -eq 0) { ... }` thay cho `&&`; dùng heredoc `@' ... '@ | ...` khi truyền script PHP/Python nhiều dòng.
5. **GDrive CLI Rate Limit:** Hạn chế gọi nhiều lệnh `gdrive` liên tiếp trong 1 lượt.

---

## 5. Tóm tắt Kết quả Thực nghiệm Bài toán 1 (GĐ1 → GĐ5 — Mạch nhân–quả)

- **GĐ1 (4 Backbones, VLSP 2018 Hotel, 33 raw aspects, `standard_ce`, 6 ep):** `ViSoBERT` #1 (`Joint Micro 64.16%`, `PolMacro 37.59%`, **`Neu 0.00%`** do mất cân bằng nhãn `None 85.94% / Neu 0.58%`) > `mBERT` (`59.69%`) > `BamiBERT` (`52.87%`) > `PhoBERT-v2` (`45.57%`).
- **GĐ2 (Imbalance Ablation trên `ViSoBERT`):** **`Weighted CE` thắng** (`Joint Macro 34.92% [+3.55%]`, `PolMacro 47.66% [+10.07%]`, `Neu 24.75%`, `Neg 48.48%`).
- **GĐ3 (Cross-Domain `Hotel ↔ Restaurant`, Unified 6 Aspects, `Weighted CE power=0.35`, 10 ep, `lr=3e-5`):**
  - Zero-shot `Hotel → Rest` rơi mạnh (`ViSo 40.45%`, `Bami 52.20%`); Sequential Transfer dính Catastrophic Forgetting (`Hotel -5.08%`).
  - **`3D Joint Multi-Domain` thắng áp đảo:** `BamiBERT` bứt phá vượt `ViSoBERT` (`Avg 2-Domain Joint 81.79%` vs `79.94%`, `Avg PolMacro 74.66%`), nhưng `Rest` đa mệnh đề & `GENERAL` (`59.79%`) còn yếu.
- **GĐ4 (Hybrid `4A: BiLSTM + Aspect-Aware Attention` + `4B: Per-Aspect SoftVoting`):**
  - 🏆 **`4A + Per-Aspect SoftVoting` lập kỷ lục toàn chuỗi:** `Avg 2-Domain Joint = 82.69%` (`Hotel 86.69%`, `Rest 78.70% [+2.10%]`, `Rest ACD 91.31%`, `Rest GENERAL 65.65% [+5.86%]`, `Hotel GENERAL 72.05% [+2.58%]`) + có **Attention Heatmap (Explainable AI)**.
  - Trọng số `w_bami_per_aspect`: `FACILITIES 0.80, SERVICE 0.55, LOCATION 0.60, PRICES 0.70, FOOD 0.70, GENERAL 0.75`.
- **GĐ5 (Auto-Moderation trên ViHSD — `5A Independent` vs `5B Multi-Task`):**
  - 🏆 **`5A: ViSoBERT (Pretrained)`:** Test Acc **`88.49%`**, **Macro-F1 `69.35%`**, `ToxicRec 69.96%`, Stress Test 12/12 ca SocialTravelBooking đạt 100% đúng nhóm (0% phạt nhầm review chê lịch sự).
  - `5B Multi-Task` gây Negative Transfer trên ABSA của ViSoBERT (`-4.69%`).
  - **Chốt kiến trúc tổng thể — PA1 (Tách biệt):** `4A + Per-Aspect SoftVoting` (ABSA + Warm-Start Production Adaptation ở GĐ6) + `5A ViSoBERT Pretrained` (Auto-Moderation + Threshold Calibration 2 tầng).

### Quyết định UX Đánh giá dịch vụ (Đã triển khai)

- Ô chính mặc định `GENERAL` + các ô khía cạnh tùy chọn lọc theo `services.type` (`hotel`/`homestay`/`tour`: 6 khía cạnh với nhãn phù hợp; `vehicle`: 5 khía cạnh, ẩn `FOOD_EXPERIENCE`).
- AI chấm điểm mềm $[1.0, 5.0]$ trên xác suất chuẩn hóa 3 nhãn cảm xúc (bỏ qua `None`) → trung bình cộng từng khía cạnh & trung bình cộng các khía cạnh có dữ liệu cho điểm tổng dịch vụ (`apps/api/config/ai.php`, `ServiceReviewSummaryService`, `WriteReviewScreen.js`, `ServiceAiReviewSummary.js`).

---

## 6. Lộ trình Việc CÒN LẠI (Theo thứ tự ưu tiên)

### ✅ Bước 1 (ĐÃ HOÀN THÀNH 2026-12-12): Đóng gói `ai-service` vào Docker + Kiểm thử E2E + Commit/Push & Redeploy Bài toán 1

- Đã tạo `infra/docker/ai-service.Dockerfile` (Python 3.11-slim, offline HF/Transformers, mount `../apps/ai-service/models:/app/models:ro`) và đưa `stb_ai_service` vào `infra/docker-compose.backend.yml` (7 container xanh).
- Đã verify E2E qua `https://api.socialtravelbooking.id.vn` → `stb_api` → `stb_redis` → `stb_queue` → `stb_ai_service` (ABSA chấm 3 khía cạnh + cập nhật `service_aspect_summaries`; Moderation inline & queued `AUTO_HIDE` + `ContentReport`).
- Đã pass `AiIntegrationTest` + `ReviewRatingTest` (`9/9 passed, 95 assertions`), `pnpm --filter @stb/web build`, `pnpm --filter @stb/mobile build:web` và đẩy lên `origin/main` (Vercel auto-deploy).

### Bước 2 (TIẾP THEO): Bài toán 2 — Hybrid Recommender System

- **Notebook 06:** Export dữ liệu `services` thật từ PostgreSQL + tạo bộ tương tác persona-based đánh giá offline trên Colab (`Popularity` vs `Content-Based` vs `Collaborative SVD/ALS` vs `Hybrid`, độ đo `Precision@K, Recall@K, NDCG@K`).
- Tích hợp endpoint gợi ý `/recommend` vào `apps/ai-service`, command định kỳ `ai:retrain-recommender` trong Laravel Scheduler, và UI gợi ý cá nhân hóa trên Mobile Explore / Service Detail.
