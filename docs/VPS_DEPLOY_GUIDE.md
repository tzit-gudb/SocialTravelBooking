# Hướng Dẫn Deploy Production Lên VPS (Docker Compose + Caddy Auto-HTTPS + GitHub Actions CI/CD)

Kiến trúc **All-in-One trên 1 VPS (4 vCPU / 4GB RAM) + 1 tên miền gốc + 3 subdomain**:

- `app.<tenmien>` → **Mobile iOS PWA** (mở Safari iPhone → _Thêm vào MH chính_)
- `portal.<tenmien>` → **Web Admin & Provider Portal**
- `api.<tenmien>` → **Laravel 13 API + Reverb WebSocket (`wss://` đi chung cổng 443)**

Toàn bộ dịch vụ backend (`postgres`, `redis`, `api`, `reverb`, `queue`, `scheduler`) chạy **nội bộ trong mạng Docker `stb_net`**, chỉ mở duy nhất cổng **`80` và `443`** qua Caddy → **không bao giờ xung đột cổng hay chết cổng khi CI/CD**.

---

## Bước 1 — Chuẩn bị VPS mới (Tino VPS N8N / Ubuntu)

SSH vào VPS với quyền `root`:

```bash
ssh root@<IP_VPS>
```

### 1.1. Tắt hẳn stack n8n cài sẵn (tránh tranh cổng 80/443 & giải phóng RAM)

```bash
docker ps
# Nếu thấy container n8n / traefik / nginx đang chạy, tắt và gỡ chúng:
docker stop $(docker ps -q) 2>/dev/null || true
docker rm $(docker ps -aq) 2>/dev/null || true
# Đảm bảo cổng 80 và 443 đang trống:
ss -tulpn | grep -E ':80|:443'
```

### 1.2. Tạo 2GB Swap (bảo vệ RAM khi build Frontend trên VPS)

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' | tee -a /etc/fstab
```

### 1.3. Mở tường lửa đúng 3 cổng (SSH 22, HTTP 80, HTTPS 443)

```bash
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
```

---

## Bước 2 — Trỏ DNS cho 3 Subdomain (1 tên miền duy nhất)

Tại trang quản lý DNS của tên miền (VD: `socialtravel.id.vn`), tạo **3 bản ghi `A`** cùng trỏ về `<IP_VPS>`:

| Type | Host / Name | Value      | Proxy (nếu dùng Cloudflare)        |
| :--- | :---------- | :--------- | :--------------------------------- |
| `A`  | `app`       | `<IP_VPS>` | DNS Only (xám) lúc cấp SSL lần đầu |
| `A`  | `portal`    | `<IP_VPS>` | DNS Only (xám)                     |
| `A`  | `api`       | `<IP_VPS>` | DNS Only (xám)                     |

---

## Bước 3 — Clone mã nguồn & Cấu hình `.env` trên VPS

```bash
mkdir -p /opt/social-travel-booking
git clone <GIT_REPO_URL> /opt/social-travel-booking
cd /opt/social-travel-booking
```

1. **Tạo `infra/.env.prod`** từ mẫu [infra/.env.prod.example](../infra/.env.prod.example):

   ```bash
   cp infra/.env.prod.example infra/.env.prod
   nano infra/.env.prod
   ```

   Điền `APP_DOMAIN`, `ACME_EMAIL`, `POSTGRES_PASSWORD`, `REVERB_APP_KEY`, Cloudinary & Firebase keys.

2. **Tạo `apps/api/.env`** từ `apps/api/.env.example`:
   ```bash
   cp apps/api/.env.example apps/api/.env
   nano apps/api/.env
   ```
   Các biến quan trọng bắt buộc khớp với Docker Production:
   - `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://api.<tenmien>`
   - `FRONTEND_URL=https://portal.<tenmien>`
   - `DB_HOST=postgres`, `DB_DATABASE=social_travel`, `DB_USERNAME=postgres`, `DB_PASSWORD=<khớp infra/.env.prod>`
   - `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `REDIS_HOST=redis`, `REDIS_CLIENT=predis`
   - `BROADCAST_CONNECTION=reverb`, `REVERB_HOST=reverb`, `REVERB_PORT=8080`, `REVERB_SCHEME=http`
   - `GEMINI_API_KEY=...`, `GEMINI_MODEL=gemini-3.5-flash`
   - `MAIL_MAILER=smtp`, `MAIL_SCHEME=smtp`, `MAIL_HOST=smtp.gmail.com`, `MAIL_PORT=587`, `MAIL_USERNAME=...`, `MAIL_PASSWORD=...`
   - Upload file `firebase-service-account.json` vào `apps/api/storage/app/firebase/firebase-service-account.json`.

---

## Bước 4 — Khởi chạy lần đầu

```bash
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod up -d --build
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec -T api php artisan key:generate --force
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec -T api php artisan migrate --force
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec -T api php artisan optimize
```

Kiểm tra trạng thái toàn bộ 7 container:

```bash
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod ps
```

---

## Bước 5 — Bật CI/CD tự động bằng GitHub Actions

Vào **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**, thêm 4 bí mật:

- `VPS_HOST`: IP của VPS
- `VPS_USER`: `root` (hoặc user có quyền docker)
- `VPS_SSH_KEY`: Private SSH key (tạo bằng `ssh-keygen -t ed25519`, copy public key vào `/root/.ssh/authorized_keys` trên VPS)
- `VPS_APP_DIR`: `/opt/social-travel-booking`

Từ lúc này, mỗi lần bạn `git push origin main`, workflow [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) sẽ tự kiểm tra build Web trước, rồi SSH chạy [infra/scripts/deploy-vps.sh](../infra/scripts/deploy-vps.sh) để build và thay container an toàn.

---

## Bước 6 — Hoàn tất kết nối dịch vụ bên ngoài

1. **Firebase Console → Authentication → Settings → Authorized domains:** thêm `app.<tenmien>` và `portal.<tenmien>`.
2. **SePay Dashboard → Webhook URL:** cập nhật thành `https://api.<tenmien>/api/v1/public/webhooks/sepay`.
3. **Cài lên iPhone thật:** Mở Safari → truy cập `https://app.<tenmien>` → bấm nút **Chia sẻ (Share)** → **Thêm vào MH chính (Add to Home Screen)**.
