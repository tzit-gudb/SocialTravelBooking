# Kế Hoạch Nâng Cấp Toàn Diện — Social Travel Booking (Post-MVP)

> **Phạm vi:** Tối ưu Hiệu năng toàn hệ thống (DB / BE / FE) • Phủ sóng Realtime toàn diện • Native Laravel Automation & Email • Huấn luyện & Ứng dụng AI (Hybrid Tự Train + Gemini API) • Đóng gói Mobile iOS PWA & Deploy Production (VPS Linux + Docker + GitHub Actions CI/CD).
>
> **Chiến lược thời gian 2 Chặng:**
>
> - **CHẶNG 1 (4 ngày trước hạn nộp báo cáo):** Hoàn thiện toàn bộ **Hiệu năng (DB/BE/FE)** + **Realtime toàn diện** + **Automation & Email** + **Thu thập số liệu Benchmark Trước/Sau** để đưa vào báo cáo.
> - **CHẶNG 2 (~4 tuần sau báo cáo đến ngày bảo vệ):** Nghiên cứu, huấn luyện & tích hợp **AI** (2 model tự train trên Colab + 2 tính năng Gemini API), đóng gói **iOS PWA**, và **Deploy Production** qua Docker & CI/CD.

---

## 1. Kiến Trúc Mục Tiêu Toàn Hệ Thống

```mermaid
flowchart LR
    subgraph Clients["Tầng Client (HTTPS / WSS)"]
        Web["Web Portal (React 19 + TanStack Query)<br/>Admin & Provider"]
        PWA["Mobile App / iOS PWA (Expo Web)<br/>Tourist & Provider Check-in"]
    end

    subgraph Edge["Reverse Proxy (Caddy — Auto SSL)"]
        Proxy["api / ws / admin / app domains"]
    end

    subgraph Core["Backend Monolith (Laravel 13)"]
        API["REST API (Sanctum + Firebase Auth)"]
        Reverb["Laravel Reverb (Private WebSocket)"]
        Worker["Redis Queue Worker<br/>(Mail, Broadcast, Auto-Moderation)"]
        Scheduler["Laravel Scheduler (Cron)<br/>(Expire Hold, Auto-Checkout, Digest, Retrain)"]
    end

    subgraph AI["AI Microservice (apps/ai-service — FastAPI)"]
        ABSA["PhoBERT/ViSoBERT ONNX<br/>(ABSA + Toxicity Moderation)"]
        Rec["Hybrid Recommender<br/>(Content-Based + SVD/ALS)"]
        Gemini["Gemini API Client<br/>(Trip Planner RAG + Tour Itinerary)"]
    end

    subgraph Data["Tầng Dữ Liệu"]
        PG["PostgreSQL 16<br/>(GIN, pg_trgm, unaccent, CTE)"]
        Redis["Redis 7<br/>(Cache, Queue, Lock)"]
        SMTP["SMTP / Resend<br/>(Email & Vé QR)"]
    end

    Web --> Proxy
    PWA --> Proxy
    Proxy --> API
    Proxy --> Reverb
    API --> PG
    API --> Redis
    API --> AI
    Worker --> Redis
    Worker --> PG
    Worker --> SMTP
    Worker --> AI
    Scheduler --> PG
    Scheduler --> Worker
    Scheduler --> Rec
    Reverb --> Redis
```

---

## 2. Tổng Hợp Epics & Issues Cho GitHub Projects

Quy ước khớp với `ROADMAP.md`: **Priority** (`P0`–`P2`), **Estimate** (`1, 2, 3, 5, 8`), **Module** (`Performance`, `Realtime`, `Automation`, `AI`, `DevOps`).

| Chặng                  | EPIC / Issue                                                                                       |        Platform        | Priority | Estimate | Module          | Trạng thái |
| :--------------------- | :------------------------------------------------------------------------------------------------- | :--------------------: | :------: | :------: | :-------------- | :--------: |
| **Chặng 1 (Ngày 1)**   | **[EPIC] Tối ưu Hiệu năng DB, Backend & Hạ tầng Redis**                                            |    **API / Infra**     |  **P0**  |  **10**  | **Performance** |  **Todo**  |
| Ngày 1                 | ↳ Thêm Redis vào `docker-compose.yml` & cấu hình Cache/Queue + `start.bat`                         |      Infra / API       |    P0    |    2     | Performance     |    Todo    |
| Ngày 1                 | ↳ Tối ưu N+1 lọc ngày bằng PostgreSQL CTE (`PublicServiceController`) + `coverMedia`               |          API           |    P0    |    3     | Performance     |    Todo    |
| Ngày 1                 | ↳ Full-Text Search tiếng Việt (`pg_trgm`, `unaccent`, `jsonb` GIN) & Composite Indexes             |        API / DB        |    P0    |    3     | Performance     |    Todo    |
| Ngày 1                 | ↳ Tối ưu `AdminDashboardController` (`FILTER`, `DATE_TRUNC`) + Redis Cache + Benchmark             |          API           |    P0    |    2     | Performance     |    Todo    |
| **Chặng 1 (Ngày 2)**   | **[EPIC] Tối ưu Hiệu năng Frontend (Web & Mobile)**                                                |    **Web / Mobile**    |  **P0**  |  **8**   | **Performance** |  **Todo**  |
| Ngày 2                 | ↳ Cursor Pagination cho Social Feed & Notifications + `preventLazyLoading()` toàn API              |          API           |    P0    |    2     | Performance     |    Todo    |
| Ngày 2                 | ↳ Tích hợp TanStack Query (cache, dedupe, Optimistic UI) & Code-Splitting cho Web                  |          Web           |    P0    |    3     | Performance     |    Todo    |
| Ngày 2                 | ↳ Tích hợp TanStack Query, Optimistic UI & tối ưu FlatList/Ảnh cho Mobile                          |         Mobile         |    P0    |    3     | Performance     |    Todo    |
| **Chặng 1 (Ngày 3)**   | **[EPIC] Phủ Sóng Realtime Toàn Diện (Laravel Reverb)**                                            |        **All**         |  **P0**  |  **9**   | **Realtime**    |  **Todo**  |
| Ngày 3                 | ↳ Bảo mật kênh `PrivateChannel` + xác thực trong `routes/channels.php` & Queue Broadcast           |   API / Web / Mobile   |    P0    |    2     | Realtime        |    Todo    |
| Ngày 3                 | ↳ Realtime Social Feed (`SocialNotificationCreated`, `PostInteractionUpdated`)                     |      API / Mobile      |    P0    |    3     | Realtime        |    Todo    |
| Ngày 3                 | ↳ Realtime Tồn kho trực tiếp (`ServiceAvailabilityUpdated`) & Ví Provider (`WalletBalanceUpdated`) |   API / Web / Mobile   |    P0    |    2     | Realtime        |    Todo    |
| Ngày 3                 | ↳ Realtime Kiểm duyệt Admin (KYC, Dịch vụ, Báo cáo) & Tặng Coupon + Reconnect NetInfo              |          All           |    P1    |    2     | Realtime        |    Todo    |
| **Chặng 1 (Ngày 4)**   | **[EPIC] Native Laravel Automation & Hệ Thống Email**                                              | **API / Web / Mobile** |  **P0**  |  **10**  | **Automation**  |  **Todo**  |
| Ngày 4                 | ↳ Đăng ký Laravel Scheduler (`routes/console.php`) & tách bỏ `expireStaleHolds` đồng bộ            |          API           |    P0    |    2     | Automation      |    Todo    |
| Ngày 4                 | ↳ Automation vòng đời Booking: Auto-Checkout, Early-Checkout hoàn tồn kho & Auto No-Show           |          API           |    P0    |    3     | Automation      |    Todo    |
| Ngày 4                 | ↳ Automation quản trị: tự bật/tắt Campaign & Coupon, dọn Media mồ côi                              |          API           |    P1    |    2     | Automation      |    Todo    |
| Ngày 4                 | ↳ Hệ thống Queued Email (Vé QR, Nhắc lịch 24h, Mời Review, KYC/Dịch vụ/Rút tiền, Digest)           |          API           |    P0    |    3     | Automation      |    Todo    |
| **Chặng 2 (Tuần 1)**   | **[EPIC] Nghiên Cứu & Huấn Luyện 2 Model AI Tự Train (Colab)**                                     |   **AI / Research**    |  **P0**  |  **13**  | **AI**          |  **Todo**  |
| Tuần 1                 | ↳ Colab #1: Vietnamese ABSA (VLSP 2018 Hotel) & Auto-Moderation (ViHSD/ViCTSD) -> ONNX             |           AI           |    P0    |    8     | AI              |    Todo    |
| Tuần 1                 | ↳ Colab #2: Hybrid Recommender (Content-Based + SVD/ALS) & đánh giá Precision/NDCG@K               |           AI           |    P0    |    5     | AI              |    Todo    |
| **Chặng 2 (Tuần 2)**   | **[EPIC] Xây Dựng `apps/ai-service` & Tích Hợp AI (Custom + Gemini)**                              |        **All**         |  **P0**  |  **13**  | **AI**          |  **Todo**  |
| Tuần 2                 | ↳ Dựng `apps/ai-service` (FastAPI + ONNX Runtime + Redis Cache + Fallback)                         |        AI / API        |    P0    |    3     | AI              |    Todo    |
| Tuần 2                 | ↳ Tích hợp UI Gợi ý cá nhân hóa, Biểu đồ cảm xúc ABSA & Auto-Moderation Social Feed                |          All           |    P0    |    5     | AI              |    Todo    |
| Tuần 2                 | ↳ Tích hợp Gemini API: AI Trip Planner (Function Calling DB thật) cho Tourist                      |      API / Mobile      |    P0    |    3     | AI              |    Todo    |
| Tuần 2                 | ↳ Tích hợp Gemini API: AI Tour Itinerary Generator (`ServiceSchedule`) cho Provider                |       API / Web        |    P1    |    2     | AI              |    Todo    |
| **Chặng 2 (Tuần 3–4)** | **[EPIC] Đóng Gói Mobile iOS PWA & Deploy Production VPS**                                         |  **Mobile / DevOps**   |  **P0**  |  **10**  | **DevOps**      |  **Todo**  |
| Tuần 3                 | ↳ Chuyển đổi Expo Mobile sang iOS PWA (fallback web, manifest, safe-area, test iPhone)             |         Mobile         |    P0    |    5     | DevOps          |    Todo    |
| Tuần 4                 | ↳ Docker Production (`docker-compose.prod.yml`), Caddy HTTPS & GitHub Actions CI/CD lên VPS        |     Infra / DevOps     |    P0    |    5     | DevOps          |    Todo    |

---

## 3. CHẶNG 1: Kế Hoạch Chi Tiết 4 Ngày Trước Nộp Báo Cáo

> **Mục tiêu cốt lõi của 4 ngày:** Nâng cấp ứng dụng từ mức _"chạy được"_ lên mức _"mượt mà, chuẩn kiến trúc production, realtime đầy đủ, vận hành tự động"_ và thu thập **bảng số liệu Benchmark Trước–Sau** để trình bày trong báo cáo.

### Ngày 1: Hạ Tầng Redis & Tối Ưu DB / Backend API + Benchmark

#### 1.1. Hạ tầng Redis & Worker Local

- [ ] Cập nhật `infra/docker-compose.yml`: bổ sung service `redis:7-alpine` (port `6379`, bật persistence nhẹ).
- [ ] Cập nhật `apps/api/.env` & `.env.example`: cấu hình `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `REDIS_CLIENT=predis` (hoặc `phpredis`).
- [ ] Cập nhật `start.bat` & `stop.bat`: bổ sung tiến trình chạy `php artisan queue:work --tries=3 --timeout=60` và `php artisan schedule:work`.

#### 1.2. Tối ưu Truy vấn SQL & Indexing PostgreSQL

- [ ] **Chụp baseline trước khi sửa (Benchmark Before):** Viết script Artisan/HTTP đo số lượng SQL queries và thời gian phản hồi trung bình (10 lần chạy) cho 5 endpoint nặng nhất:
  1. `GET /api/v1/public/services?q=...&start_date=...&end_date=...`
  2. `GET /api/v1/public/services/{id}`
  3. `GET /api/v1/admin/dashboard`
  4. `GET /api/v1/social/feed`
  5. `POST /api/v1/tourist/bookings/preview`
- [ ] **Tối ưu `PublicServiceController::index()` (`apps/api/app/Http/Controllers/Api/V1/Public/PublicServiceController.php`):**
  - **Loại bỏ N+1 lọc ngày trống:** Thay vòng lặp PHP gọi `calculatePeakBookedInRange()` cho từng service/roomType bằng **1 câu truy vấn PostgreSQL CTE + `generate_series`** tính đồng thời peak booked cho toàn bộ dịch vụ/hạng phòng trong khoảng `[start_date, end_date]`.
  - **Tối ưu ảnh danh sách:** Thêm quan hệ `coverMedia()` (`hasOne(ServiceMedia::class)->ofMany(...)`) trên model `Service` để chỉ tải đúng 1 ảnh bìa thay vì eager-load toàn bộ album ảnh.
  - **Tối ưu sắp xếp khuyến mãi:** Thay correlated subquery trong `ORDER BY` bằng `LEFT JOIN LATERAL` hoặc join subquery tổng hợp điểm ưu tiên theo `service_id` (được nhóm 1 lần duy nhất).
  - **Tối ưu tìm kiếm tiếng Việt & thuộc tính:**
    - Tạo migration bật extension PostgreSQL: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` và `CREATE EXTENSION IF NOT EXISTS unaccent;`.
    - Thêm cột `search_vector` (`tsvector`) hoặc GIN trigram index trên `services(name, address)` và `posts(content, location_name)` hỗ trợ tìm kiếm không dấu cực nhanh.
    - Chuyển bộ lọc `amenities` / `includes` sang `jsonb` kết hợp **GIN Index (`@>`)** thay cho `CAST(... AS TEXT) ILIKE`.
- [ ] **Tối ưu `AdminDashboardController` (`apps/api/app/Http/Controllers/Api/V1/Admin/AdminDashboardController.php`):**
  - Gom ~18 câu `COUNT`/`SUM` rời rạc thành **3–4 câu truy vấn Conditional Aggregation** sử dụng cú pháp PostgreSQL `COUNT(*) FILTER (WHERE ...)`.
  - Thay thế `fetchRecordsInWindow()` (đang kéo toàn bộ bản ghi cả năm/5 năm vào PHP RAM) bằng truy vấn `SELECT DATE_TRUNC(:unit, created_at) AS bucket, COUNT(*) / SUM(total_amount) ... GROUP BY bucket`.
  - Cache KPI Dashboard & các danh mục ít đổi (`locations`, `categories`, `amenities`, `service_inclusions`, `service_policies`, `holiday_campaigns` đang chạy) trong **Redis** (TTL 60s–3600s) kèm cơ chế tự động xóa cache (Cache Invalidation) khi Admin/Provider cập nhật.
- [ ] **Migration bổ sung Composite & Partial Indexes:**
  - `bookings (service_id, room_type_id, status, start_date, end_date)` — tăng tốc kiểm tra trùng lịch.
  - `bookings (payment_expires_at) WHERE status = 'pending_payment'` — Partial Index siêu nhẹ cho cron hủy đơn quá hạn.
  - `bookings (status, end_date) WHERE status IN ('confirmed', 'checked_in')` — tăng tốc cron auto-checkout / no-show.
  - `service_availability (service_id, available_date)` — đảm bảo unique/composite lookup tức thì.
  - `posts (is_hidden, visibility, is_pinned DESC, created_at DESC)` — tối ưu bảng tin Social.
  - `social_notifications (user_id, is_read, created_at DESC)` — tối ưu danh sách & đếm thông báo chưa đọc.
  - `reviews (service_id, rating, created_at DESC)` — tối ưu lọc đánh giá theo sao.
- [ ] **Chụp kết quả sau tối ưu (Benchmark After):** Chạy lại cùng kịch bản 5 endpoint + lưu output `EXPLAIN ANALYZE` để lập bảng so sánh Trước/Sau cho báo cáo.

---

### Ngày 2: Tối Ưu Toàn Diện Frontend (Web & Mobile) & Cursor Pagination

#### 2.1. Backend Guardrails & Cursor Pagination

- [ ] Bật `Model::preventLazyLoading(! app()->isProduction())` trong `AppServiceProvider::boot()` và rà soát chạy toàn bộ test suite (`php artisan test`) để triệt tiêu 100% N+1 ẩn trên tất cả Controller/Service còn lại (`ProviderBookingController`, `ProviderWalletService`, `SocialService`, `ReviewService`, `TouristBookingController`).
- [ ] Bổ sung **Cursor Pagination** (`cursorPaginate`) cho `GET /api/v1/social/feed` và `GET /api/v1/social/notifications` (vẫn giữ tương thích ngược nếu client truyền `page`), giúp cuộn vô hạn không bị chậm khi dữ liệu lớn và không bị lặp/trôi bài khi có bài đăng mới.

#### 2.2. Tối ưu Web Portal (`apps/web`)

- [ ] Cài đặt & cấu hình **`@tanstack/react-query`** (`QueryClientProvider` với `staleTime`, `gcTime`, `refetchOnWindowFocus` hợp lý):
  - Chuyển các màn hình hay tải lại (Admin Dashboard, Danh sách KYC/Dịch vụ/Booking/Users, Provider Dashboard/Services/Bookings/Wallet) sang `useQuery` + `useMutation` + `queryClient.invalidateQueries`.
  - Tận dụng `placeholderData: keepPreviousData` khi chuyển trang/đổi bộ lọc giúp bảng dữ liệu không bị nháy trắng (layout flicker).
- [ ] **Route-based Code Splitting:** Sử dụng `React.lazy()` + `Suspense` trong `apps/web/src/routes/` để tách bundle riêng cho Admin Portal và Provider Portal -> giảm thời gian tải trang đầu (Initial Bundle Size).
- [ ] Debounce toàn bộ ô tìm kiếm (300ms) và memoize các component bảng/biểu đồ lớn.

#### 2.3. Tối ưu Mobile App (`apps/mobile`)

- [ ] Cài đặt & tích hợp **`@tanstack/react-query`** cho các luồng Tourist & Social:
  - Cache Trang chủ Explore, Chi tiết Dịch vụ, Danh sách Đơn đặt, Social Feed (`useInfiniteQuery` dùng cursor).
  - Triển khai **Optimistic UI** cho các thao tác tức thời trên Social Feed: Thả tim bài viết (`Like`), Lưu bài (`Save`), Theo dõi (`Follow`), Đánh dấu đã đọc thông báo -> phản hồi **0ms** trên UI, tự động rollback nếu API lỗi.
- [ ] Tối ưu hiển thị danh sách dài (`FlatList` props: `windowSize`, `maxToRenderPerBatch`, `removeClippedSubviews`, `React.memo` cho `PostCard` & `ServiceCard`) và cấu hình caching hình ảnh mượt mà.

---

### Ngày 3: Rà Soát & Phủ Sóng Realtime Toàn Diện (Laravel Reverb)

#### 3.1. Nâng cấp Kiến trúc & Bảo mật Realtime

- [ ] Cấu hình **Private Channel Authorization** tại `apps/api/routes/channels.php` kết hợp middleware xác thực token Firebase/Sanctum cho endpoint `/broadcasting/auth`:
  - `private-admin.operations` (chỉ role `admin`).
  - `private-provider.{providerId}` (chỉ user sở hữu `provider_profile.id === providerId`).
  - `private-user.{userId}` (chỉ user có `id === userId`).
  - Giữ Public Channel cho các dữ liệu công khai: `service.{serviceId}.availability`, `service.{serviceId}.reviews`, `post.{postId}`.
- [ ] Phân tầng hiệu năng Broadcast:
  - Dùng `ShouldBroadcastNow` cho luồng cần tức thì < 200ms (Thanh toán Sepay thành công, Check-in QR, Tồn kho đang đặt).
  - Dùng `ShouldBroadcast` (đẩy qua Redis Queue) cho các event thông báo/tương tác Social/Admin để không làm chậm thời gian phản hồi HTTP.
- [ ] Cấu hình `echo.js` trên cả Web & Mobile hỗ trợ auth headers cho `PrivateChannel` và tự động đồng bộ lại (`queryClient.invalidateQueries`) khi kết nối mạng khôi phục (dùng `@react-native-community/netinfo` đã có trên Mobile).

#### 3.2. Danh sách đầy đủ Events mở rộng

| Phân hệ                         | Event Class mới / cập nhật   | Kênh phát sóng                                              | Hành động cập nhật trên Client                                                                            |
| :------------------------------ | :--------------------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| **Social Notifications**        | `SocialNotificationCreated`  | `private-user.{userId}`                                     | Tăng badge chuông ngay lập tức, hiện in-app toast & chèn thông báo mới lên đầu danh sách                  |
| **Social Post Live**            | `PostInteractionUpdated`     | `post.{postId}`                                             | Cập nhật số tim, số bình luận, hiển thị bình luận mới realtime khi đang xem chi tiết bài viết             |
| **Tồn kho trực tiếp**           | `ServiceAvailabilityUpdated` | `service.{serviceId}.availability`                          | Cập nhật số phòng/xe/slot còn trống ngay khi có người khác đặt chỗ, hủy đơn hoặc checkout xong            |
| **Kiểm duyệt KYC**              | `KycStatusUpdated`           | `private-admin.operations`, `private-provider.{providerId}` | Admin nhận hồ sơ KYC mới tức thì; Provider vừa được duyệt KYC tự động mở khóa quyền trên Web không cần F5 |
| **Kiểm duyệt Dịch vụ**          | `ServiceModerationUpdated`   | `private-admin.operations`, `private-provider.{providerId}` | Admin nhận dịch vụ mới gửi duyệt; Provider nhận kết quả duyệt/từ chối tức thời                            |
| **Báo cáo vi phạm**             | `ContentReportCreated`       | `private-admin.operations`                                  | Admin nhận cảnh báo realtime khi có user (hoặc AI Auto-Moderation ở Chặng 2) báo cáo nội dung vi phạm     |
| **Ví Provider**                 | `WalletBalanceUpdated`       | `private-provider.{providerId}`                             | Cập nhật số dư khả dụng & lịch sử giao dịch ngay khi Escrow giải ngân sau check-in/checkout               |
| **Ưu đãi cá nhân**              | `CouponGranted`              | `private-user.{userId}`                                     | Thông báo tức thì trên Mobile khi Admin tặng mã giảm giá riêng tư (`UserCoupon`)                          |
| **Đơn đặt / Review / Rút tiền** | _(Nâng cấp 3 event hiện có)_ | Chuyển kênh nội bộ sang `PrivateChannel`                    | Kết hợp cập nhật trực tiếp vào TanStack Query cache thay vì gọi lại toàn bộ trang                         |

---

### Ngày 4: Native Laravel Automation, Tồn Kho & Hệ Thống Email + Chốt Báo Cáo

> Thay thế hoàn toàn ý tưởng dùng n8n rời bằng **Laravel Scheduler + Redis Queue + Laravel Mail** chạy đồng bộ trong cùng container backend — ổn định tuyệt đối, không lo chết cổng khi deploy.

#### 4.1. Luồng Automation Tồn kho & Vòng đời Booking (`routes/console.php`)

- [ ] **Hủy đơn quá hạn thanh toán (mỗi phút — `everyMinute()->withoutOverlapping()`):**
  - Đăng ký `bookings:expire-unpaid` vào `routes/console.php`.
  - Gỡ bỏ lời gọi đồng bộ `$this->expireStaleHolds($serviceId)` khỏi `BookingService::preview()` & `createBooking()` để giảm tải lock DB cho request người dùng.
  - Khi hủy tự động: hoàn slot vào `service_availability`, phát `BookingUpdated` + `ServiceAvailabilityUpdated`, đẩy job gửi email thông báo hết hạn giữ chỗ.
- [ ] **Tự động Hoàn thành & Hoàn trả Tồn kho sau Checkout (`bookings:auto-complete-checkouts`, mỗi 15 phút):**
  - Quét các đơn `checked_in` (khách sạn, homestay, thuê xe) đã quá thời điểm `end_date + checkout_time + grace_period` (mặc định +2 giờ) hoặc đơn khách đã bấm `checkout_requested_at` quá X giờ mà Provider chưa bấm xác nhận.
  - Tự động chuyển trạng thái `completed`, giải phóng tồn kho phòng/xe khả dụng, kích hoạt `EscrowService` giải ngân số tiền còn lại vào ví Provider, phát `BookingUpdated` + `WalletBalanceUpdated` + `ServiceAvailabilityUpdated`.
- [ ] **Hoàn trả Tồn kho khi Trả phòng / Trả xe sớm (Early Checkout):**
  - Khi Provider xác nhận hoàn thành trả phòng/xe sớm hơn `end_date` dự kiến -> tự động cập nhật `actual_checkout_at` (hoặc điều chỉnh `end_date` chiếm dụng) để mở bán lại các ngày dư ngay lập tức và phát `ServiceAvailabilityUpdated`.
- [ ] **Tự động xử lý No-Show (`bookings:process-no-shows`, mỗi 30 phút):**
  - Quét các đơn `confirmed` đã quá thời hạn check-in/khởi hành quy định (hết ngày `end_date` hoặc quá giờ xuất phát tour) nhưng chưa check-in -> tự động chuyển trạng thái `no_show` / `cancelled`, áp dụng chính sách phạt cọc/giải ngân theo `service_policies` và hoàn lại slot trống.
- [ ] **Automation Quản trị & Dọn dẹp (`daily`):**
  - `campaigns:sync-status`: Tự động kích hoạt/đóng `holiday_campaigns` & vô hiệu hóa `coupons` hết hạn theo `starts_at` / `ends_at`.
  - `media:cleanup-orphans`: Dọn các file ảnh đã upload lên storage quá 24 giờ nhưng không gắn với bất kỳ bản ghi nào.

#### 4.2. Hệ thống Email Tự Động Qua Queue (`app/Mail/` & `app/Jobs/`)

- [ ] Cấu hình Mail Driver: **Mailpit** trong `docker-compose.yml` để test giao diện email cực tiện ở local; khi lên production đổi `.env` sang **SMTP Gmail / Resend** không cần sửa code.
- [ ] Thiết kế layout Email HTML thống nhất theo Design System của **SocialTravelBooking** (`resources/views/emails/layouts/base.blade.php`) và triển khai tất cả Mailables implement `ShouldQueue`:
  1. **`BookingConfirmedTicketMail` (Tourist):** Gửi ngay sau webhook Sepay thanh công — kèm thông tin đơn, địa chỉ, chính sách hủy và **mã QR vé điện tử nhúng trực tiếp**.
  2. **`BookingCancelledMail` (Tourist):** Gửi khi đơn hủy (do khách hủy, quá hạn 10 phút hoặc No-Show) kèm chi tiết lý do/hoàn cọc.
  3. **`TripReminderMail` (Tourist — Cron mỗi giờ):** Quét đơn `confirmed` sắp bắt đầu trong vòng **24 giờ tới** (có cờ `reminder_sent_at` chống gửi trùng) -> nhắc lịch + giờ check-in + mã QR.
  4. **`PostTripReviewPromptMail` (Tourist — Cron mỗi giờ):** Quét đơn `completed` sau **3 giờ** chưa có đánh giá (có cờ `review_prompt_sent_at`) -> mời đánh giá kèm link mở thẳng màn Review.
  5. **`ProviderOperationalMail` (Provider):** Thông báo có đơn đặt mới, kết quả duyệt/từ chối KYC, kết quả duyệt/từ chối Dịch vụ, xác nhận Admin đã chuyển khoản yêu cầu rút tiền.
  6. **`ProviderWeeklyDigestMail` (Provider — Cron sáng Thứ 2 hằng tuần):** Tổng hợp số đơn, doanh thu tuần qua, điểm đánh giá trung bình và số dư ví.

#### 4.3. Tổng hợp số liệu & Chốt Báo Cáo (Cuối Ngày 4)

- [ ] Chạy kiểm định toàn hệ thống: `php artisan test`, `./vendor/bin/pint.bat --test`, `pnpm lint`.
- [ ] Xuất báo cáo Benchmark (bảng số liệu & biểu đồ Trước–Sau tối ưu truy vấn/API), chụp ảnh các luồng Realtime & Email tự động -> hoàn thiện nộp báo cáo lên hệ thống trường.

---

## 4. CHẶNG 2: Kế Hoạch Chi Tiết ~4 Tuần Sau Nộp Báo Cáo (AI • iOS PWA • Deploy Production)

### Giai đoạn 4A (Tuần 1): Nghiên Cứu & Huấn Luyện 2 Model AI Tự Train Trên Google Colab

> Toàn bộ quy trình huấn luyện được tổ chức thành 2 Jupyter Notebook chuẩn học thuật lưu trong `apps/ai-service/notebooks/`, chạy trên **Google Colab (GPU T4)**, lưu đầy đủ bảng kết quả so sánh baseline và xuất weights nhẹ để inference trên CPU.

#### 4A.1. Model Tự Train #1 — Vietnamese ABSA & Auto-Moderation (`notebooks/01_vietnamese_absa_and_moderation.ipynb`)

- **Bài toán 1 — Aspect-Based Sentiment Analysis (ABSA) cho Đánh giá Dịch vụ:**
  - **Dataset:** Sử dụng bộ chuẩn học thuật **VLSP 2018 ABSA (Hotel domain)** (có các khía cạnh: `HOTEL`, `ROOMS`, `FACILITIES`, `ROOM_AMENITIES`, `SERVICE`, `LOCATION`, `FOOD&DRINKS`, `PRICES` — gom gọn về 6 nhóm hiển thị: _Phòng/Phương tiện, Tiện nghi, Vị trí, Dịch vụ & Thái độ, Giá cả, Trải nghiệm chung_). Có thể bổ sung thêm ~300–500 câu review miền _Tour & Thuê xe_ tự gán nhãn để phủ kín 4 loại dịch vụ.
  - **Tiền xử lý tiếng Việt:** Chuẩn hóa Unicode, sửa teen-code/viết tắt phổ biến (_"ko" -> "không", "okela" -> "tốt", "ks" -> "khách sạn"_), tách từ (`pyvi`/`underthesea`) cho PhoBERT.
  - **Mô hình thực nghiệm & so sánh:**
    1. Baseline 1: `TF-IDF + Logistic Regression / LinearSVM` (Multi-label Aspect Detection + Sentiment Polarity).
    2. Baseline 2: `BiLSTM + Attention` (tương tự thực nghiệm SemEval2014 trước đó của bạn, áp dụng sang tiếng Việt).
    3. Main Model: Fine-tune **`vinai/phobert-base-v2`** hoặc **`uitnlp/visobert`** theo kiến trúc Multi-task ACSA (dự đoán đồng thời khía cạnh được nhắc đến và sắc thái `None / Positive / Neutral / Negative`).
  - **Chỉ số đánh giá:** Aspect Detection F1, Sentiment Macro-F1, Joint Aspect+Sentiment F1, Confusion Matrix, thời gian suy luận trên CPU.
- **Bài toán 2 — Auto-Moderation (Phát hiện Nội dung Độc hại / Spam trên Social Feed):**
  - **Dataset:** **ViHSD** (`sonlam1102/vihsd`, ~33.400 bình luận, 3 nhãn: `CLEAN`, `OFFENSIVE`, `HATE`) kết hợp bổ sung từ **UIT-ViCTSD** (`tarudesu/ViCTSD`).
  - **Mô hình so sánh:** `TF-IDF + LinearSVM` vs Fine-tuned **`uitnlp/visobert`** / **`vinai/phobert-base-v2`**.
  - **Chỉ số đánh giá:** Accuracy, Macro-F1, Precision/Recall lớp `OFFENSIVE` & `HATE` (ưu tiên Recall cao để không bỏ lọt nội dung xấu, kết hợp ngưỡng confidence phân loại mức cảnh báo).
- **Xuất mô hình tối ưu CPU:** Chuyển đổi cả 2 mô hình tốt nhất sang định dạng **ONNX + Dynamic Quantization (INT8)** -> giảm dung lượng ~3–4 lần, chạy mượt trên CPU VPS (~20–40ms/request).

#### 4A.2. Model Tự Train #2 — Hybrid Recommender System (`notebooks/02_hybrid_recommender.ipynb`)

- **Bài toán:** Gợi ý dịch vụ cá nhân hóa (_"Dành cho bạn"_) và _"Dịch vụ tương tự"_, khai thác dữ liệu giao thoa độc đáo giữa **Đặt dịch vụ (Booking/Review)** và **Mạng xã hội (Post Like/Save/Tag)**, xử lý tốt **Cold-Start**.
- **Chiến lược dữ liệu 2 pha:**
  - _Pha Offline (Đánh giá học thuật trên Colab):_ Xuất toàn bộ dịch vụ thật từ PostgreSQL (`services`, `locations`, `categories`, `amenities`, `policies`, `base_price`) + viết bộ sinh tương tác theo **6–8 Persona du lịch thực tế** (~800–1.000 user, ~20.000 tương tác có trọng số `booking=5, review>=4★=4, save_post=3, like_post=2, view=1`). Chia Train/Test theo mốc thời gian (80/20).
  - _Pha Online (Tự học liên tục):_ Khi chạy thực tế, `ai-service` định kỳ đọc bảng tương tác thật từ PostgreSQL (mỗi đêm hoặc trigger từ Admin) để **re-fit** ma trận trong vài giây.
- **Kiến trúc Hybrid:**
  - **Nhánh Content-Based:** Biểu diễn mỗi dịch vụ bằng vector TF-IDF (tên, mô tả, địa điểm, tiện nghi, chính sách) + đặc trưng số chuẩn hóa (loại hình, khoảng giá, rating) -> tính Cosine Similarity cho _"Dịch vụ tương tự"_ và hồ sơ sở thích người dùng (User Profile Vector).
  - **Nhánh Collaborative Filtering:** Matrix Factorization (**TruncatedSVD / Implicit ALS**) trên ma trận tương tác User–Service có trọng số.
  - **Kết hợp có trọng số thích ứng (Adaptive Hybrid Score):**
    - User mới tinh (0 tương tác): ưu tiên `Popularity + Active Promotions`.
    - User ít tương tác (1–3 tương tác): trọng số cao cho `Content-Based` (dựa trên bài viết đã thích/dịch vụ đã xem).
    - User có nhiều lịch sử: tăng trọng số `Collaborative Filtering` kết hợp `Content-Based`.
- **Thực nghiệm so sánh:** `Popularity Baseline` vs `Content-Based` vs `Collaborative (SVD/ALS)` vs `Hybrid` theo **Precision@5, Precision@10, Recall@10, NDCG@10**.

---

### Giai đoạn 4B (Tuần 2): Dựng `apps/ai-service` & Tích Hợp AI (Custom + Gemini API)

#### 4B.1. Kiến trúc `apps/ai-service` (Python FastAPI)

- [ ] Tạo workspace `apps/ai-service/` gồm:
  - `app/main.py`: FastAPI server (port `8001`, bảo vệ bằng internal API key `X-AI-Service-Key`).
  - `app/models/absa.py`: Nạp ONNX ABSA model, endpoint `POST /v1/absa/analyze` (trả về danh sách khía cạnh & sắc thái + điểm tin cậy).
  - `app/models/moderation.py`: Nạp ONNX Toxicity model, endpoint `POST /v1/moderation/check` (trả về `label`, `toxic_score`, `should_flag`).
  - `app/models/recommender.py`: Nạp Hybrid Recommender, endpoints `GET /v1/recommend/user/{user_id}`, `GET /v1/recommend/similar/{service_id}`, `POST /v1/recommend/retrain`.
  - `Dockerfile` gọn nhẹ (`python:3.11-slim` + `onnxruntime` CPU).
- [ ] Tạo `App\Services\AiClientService` bên Laravel có timeout ngắn (2–5s), **Redis cache** kết quả và **graceful fallback** (nếu `ai-service` bận, app vẫn hoạt động bình thường không lỗi 500).

#### 4B.2. Tích hợp 2 Model Tự Train vào UI & Nghiệp vụ

- [ ] **Gợi ý cá nhân hóa (Mobile Explore & Service Detail):**
  - Thêm mục **"Gợi ý dành riêng cho bạn"** trên `ExploreHomeScreen` và **"Có thể bạn cũng thích"** ở cuối `ServiceDetailScreen`.
  - Thêm lịch Scheduler `ai:retrain-recommender` chạy lúc 02:00 hằng đêm + nút _"Huấn luyện lại gợi ý"_ trong Admin Dashboard.
- [ ] **Phân tích Cảm xúc theo Khía cạnh (ABSA):**
  - Thêm bảng `review_aspect_sentiments` (lưu kết quả phân tích mỗi khi có Review mới qua Queue Job `AnalyzeReviewSentimentJob`).
  - Hiển thị thanh biểu đồ cảm xúc theo 5–6 khía cạnh trên **Chi tiết Dịch vụ Mobile** (giúp khách đọc nhanh điểm mạnh/yếu) và trên **Provider Review Dashboard Web** (kèm cảnh báo khía cạnh nào đang bị phàn nàn nhiều nhất).
- [ ] **Auto-Moderation Social Feed:**
  - Khi user đăng bài viết (`Post`) hoặc bình luận (`Comment`), đẩy job `ModerateSocialContentJob` qua Queue gọi `/v1/moderation/check`.
  - Nếu `toxic_score >= 0.75`: tự động tạo bản ghi `ContentReport` (nguồn `ai_auto_moderation`, độ ưu tiên cao), phát event `ContentReportCreated` realtime về Admin Portal; nếu `>= 0.92` có thể tự động tạm ẩn chờ Admin xác nhận.

#### 4B.3. Tích hợp 2 Tính Năng Gemini API (Structured Output & Function Calling)

- [ ] **Tính năng 1 — AI Trip Planner kết nối Database thật (Tourist Mobile):**
  - Endpoint `POST /api/v1/tourist/ai/trip-planner`.
  - Sử dụng **Gemini API + Function Calling** cấp cho Gemini các tool đọc DB thật: `search_services(location, type, max_price, allow_pets, start_date, end_date)`, `get_active_promotions()`, `get_locations()`.
  - Khách nhập yêu cầu tự nhiên (VD: _"Đi Đà Lạt 3 ngày 2 đêm cho 2 người, ngân sách 5 triệu, có mang thú cưng"_):
    - Gemini tự gọi tool lấy homestay cho phép thú cưng, thuê xe máy và tour thật đang mở bán + còn chỗ -> tổng hợp lịch trình chi tiết từng buổi, dự trù chi phí hợp lý và trả về kèm **`service_ids` thật**.
    - Mobile hiển thị lịch trình trực quan kèm **thẻ dịch vụ thật có nút "Xem & Đặt ngay"**.
- [ ] **Tính năng 2 — AI Tour Itinerary Generator cho Provider (Web Portal):**
  - Endpoint `POST /api/v1/provider/ai/generate-itinerary`.
  - **User Story:** Trên trang tạo/chỉnh sửa Tour của Provider (`ServiceForm`), thêm nút **"✨ AI Lập lịch trình tự động"**.
  - Provider nhập ý tưởng thô (VD: _số ngày, điểm khởi hành, điểm đến, các điểm dừng mong muốn, đối tượng khách_).
  - Laravel gọi **Gemini API với Structured Output (JSON Schema)** trả về đúng định dạng bảng `service_schedules`:
    ```json
    [
      {
        "day_number": 1,
        "title": "Khám phá trung tâm & Săn hoàng hôn",
        "description": "Đón khách, nhận phòng và tham quan các điểm nổi bật ngày đầu.",
        "activities": [
          {
            "time": "08:00 - 09:30",
            "stop_name": "Đồi chè Cầu Đất",
            "description": "Tham quan đồi chè và chụp ảnh săn mây"
          },
          {
            "time": "12:00 - 13:30",
            "stop_name": "Nhà hàng địa phương",
            "description": "Dùng bữa trưa đặc sản và nghỉ ngơi"
          }
        ]
      }
    ]
    ```
  - Frontend tự động điền toàn bộ dữ liệu vào form lịch trình theo từng ngày -> **Provider xem lại, chỉnh sửa mốc giờ/điểm dừng/mô tả tùy ý rồi bấm Lưu**.
- [ ] Áp dụng Rate Limiting (VD: 10 lượt/giờ/user) cho các endpoint Gemini để kiểm soát quota API key.

---

### Giai đoạn 5 (Tuần 3–4): Đóng Gói Mobile iOS PWA & Deploy Production VPS

#### 5.1. Đóng gói `apps/mobile` thành iOS PWA ("Add to Home Screen")

- [ ] Cài đặt dependencies web cho Expo: `react-dom`, `react-native-web`, `@expo/metro-runtime` và cấu hình bundler Metro web trong `apps/mobile/app.json`.
- [ ] Xử lý **2 điểm tương thích Web/iOS Safari** đã rà soát trong codebase:
  1. `expo-file-system` & `expo-media-library` (chức năng lưu ảnh QR vé/thanh toán): viết nhánh `if (Platform.OS === 'web')` để xuất PNG từ SVG/Canvas và kích hoạt tải xuống (`<a download>`) hoặc `navigator.share`.
  2. `firebase` Auth Persistence: dùng `browserLocalPersistence` khi `Platform.OS === 'web'`, giữ `getReactNativePersistence(AsyncStorage)` trên native.
- [ ] Tối ưu trải nghiệm như App iOS thật:
  - Tạo `manifest.json` chuẩn PWA (`display: "standalone"`, `theme_color`, `background_color`, bộ icon 192×192 & 512×512).
  - Thêm thẻ Apple Web App trong template HTML (`apple-mobile-web-app-capable="yes"`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `apple-touch-icon`, `viewport-fit=cover`).
  - Xử lý vùng an toàn iPhone (`env(safe-area-inset-top/bottom)`) và khung hiển thị mobile-first gọn gàng nếu mở trên trình duyệt desktop.
- [ ] Build kiểm thử `npx expo export --platform web` và test cài đặt thực tế **Safari -> Share -> Add to Home Screen** trên iPhone thật.

#### 5.2. Hạ tầng Production VPS Linux + Docker + GitHub Actions CI/CD

- [ ] **Chuẩn bị Server:** 1 VPS Linux Ubuntu 24.04 (tối thiểu **4GB RAM / 2 vCPU / 40GB SSD** — chi phí ~120k–200k VNĐ/tháng hoặc miễn phí qua GitHub Student Developer Pack) + 1 tên miền (tạo 4 subdomain: `api.`, `ws.`, `admin.`, `app.`).
- [ ] **Dockerize toàn bộ hệ thống (`infra/docker-compose.prod.yml`):**
  - `caddy`: Reverse Proxy tự động cấp & gia hạn chứng chỉ **HTTPS / WSS** miễn phí (Let's Encrypt) cho cả 4 subdomain.
  - `postgres`: PostgreSQL 16 + volume dữ liệu bền vững + script backup tự động hằng ngày.
  - `redis`: Redis 7 cho Cache & Queue.
  - `api`: Laravel PHP-FPM + Nginx (đã chạy `config:cache`, `route:cache`, `view:cache`).
  - `reverb`: Container riêng chạy `php artisan reverb:start`.
  - `worker`: Container riêng chạy `php artisan queue:work` (tự restart khi lỗi với `restart: unless-stopped`).
  - `scheduler`: Container riêng chạy `php artisan schedule:work`.
  - `ai-service`: FastAPI + ONNX models.
  - `web` & `mobile-pwa`: Static build phục vụ trực tiếp qua Caddy (siêu nhẹ, hỗ trợ gzip/brotli & cache header).
- [ ] **Thiết lập GitHub Actions CI/CD (`.github/workflows/deploy.yml`):**
  - Tự động chạy khi push vào nhánh `main`:
    1. Chạy Lint (`oxlint`, `pint --test`) & Automated Tests (`php artisan test`).
    2. Build static assets Web & Mobile PWA.
    3. SSH vào VPS -> `git pull` -> `docker compose -f infra/docker-compose.prod.yml up -d --build` -> `php artisan migrate --force` -> `php artisan optimize`.
- [ ] **Kiểm thử End-to-End trước ngày bảo vệ:** Test trọn luồng trên môi trường thật: Mở PWA trên iPhone -> Đăng ký/Đăng nhập -> Tìm kiếm nhanh -> AI Trip Planner -> Đặt phòng -> Thanh toán Sepay Webhook -> Nhận Email Vé QR & Realtime -> Check-in QR -> Auto/Early Checkout hoàn tồn kho & Giải ngân ví -> Đánh giá nhận phân tích ABSA -> Đăng bài Social test Auto-Moderation.

---

## 5. Tiêu Chuẩn Nghiệm Thu & Ánh Xạ Vào Báo Cáo Đồ Án

### Tiêu chuẩn nghiệm thu (Master DoD)

- [ ] **Hiệu năng:** Không còn lỗi N+1 (`Model::preventLazyLoading` pass 100% test); giảm ít nhất **60–80%** số câu SQL & thời gian phản hồi trên 5 endpoint nặng nhất (có bảng Benchmark Trước–Sau).
- [ ] **Realtime:** Toàn bộ kênh nội bộ dùng `PrivateChannel` có xác thực; 100% luồng nghiệp vụ trọng yếu (Booking, Review, Wallet/Withdrawal, Social, Tồn kho, Admin Moderation) cập nhật không cần F5.
- [ ] **Automation:** 100% cron & email chạy nội bộ trong Laravel Scheduler + Redis Queue Worker, có cơ chế chống trùng lặp (`withoutOverlapping`, cột timestamp đánh dấu đã gửi).
- [ ] **AI:** Có đủ 2 notebook thực nghiệm trên Colab với bảng so sánh baseline rõ ràng (Macro-F1 cho ABSA/Moderation; Precision@K & NDCG@K cho Recommender); tích hợp chạy thật trong ứng dụng cùng 2 tính năng Gemini API (Trip Planner & Tour Itinerary Generator).
- [ ] **Deploy:** Toàn bộ hệ thống hoạt động ổn định qua HTTPS/WSS trên VPS Linux, cài đặt và demo mượt mà trên iPhone dưới dạng PWA.

### Gợi ý đưa kết quả vào Báo cáo Đồ án

1. **Chương Kiến trúc & Tối ưu hóa Hệ thống:** Trình bày sơ đồ kiến trúc mục tiêu, phân tích các điểm nghẽn SQL thực tế (`PublicServiceController`, `AdminDashboardController`), giải pháp PostgreSQL CTE / GIN Index / Redis / TanStack Query và **bảng Benchmark Trước–Sau**.
2. **Chương Realtime & Tự động hóa Quy trình:** Sơ đồ luồng sự kiện Laravel Reverb (`PrivateChannel`) và máy trạng thái tự động hóa vòng đời Booking + Hoàn trả tồn kho + Queued Email (thay thế công cụ ngoài như n8n).
3. **Chương Ứng dụng Trí tuệ Nhân tạo (Điểm nhấn nghiên cứu):**
   - Quy trình thu thập/xử lý dữ liệu, huấn luyện và bảng so sánh mô hình (Baseline vs Deep Learning) cho **Vietnamese ABSA (VLSP 2018)**, **Auto-Moderation (ViHSD)** và **Hybrid Recommender**.
   - Kiến trúc tối ưu suy luận ONNX INT8 trên CPU & kết hợp **Gemini API (Function Calling / Structured Output)**.
4. **Chương Triển khai & Kiểm thử:** Kiến trúc Docker Compose Production, GitHub Actions CI/CD và giải pháp đóng gói đa nền tảng **iOS PWA**.
