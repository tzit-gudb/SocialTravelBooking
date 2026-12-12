# Kế Hoạch Thực Nghiệm Chuỗi Huấn Luyện AI — Bài Toán 1: Vietnamese ABSA & Auto-Moderation

> **Triết lý thiết kế thực nghiệm:** Mỗi giai đoạn được sinh ra để **đo lường và khắc phục trực tiếp nhược điểm thực tế của giai đoạn trước**. Chỉ sau khi hoàn tất toàn bộ chuỗi thực nghiệm và vượt qua ngưỡng **Production Readiness Gate**, mô hình cuối cùng tốt nhất mới được xuất sang **ONNX INT8** để tích hợp vào `apps/ai-service` của **SocialTravelBooking**.

---

## 1. Sơ Đồ Chuỗi Thực Nghiệm Liên Kết (6 Giai Đoạn)

```mermaid
flowchart TD
    S1["GĐ 1: Benchmark 4 Backbone (VLSP 2018 Hotel - 34 nhãn)<br/>mBERT (Baseline) • PhoBERT-v2 • ViSoBERT • BamiBERT<br/>→ Chọn Top Backbone + chỉ ra nhược điểm mất cân bằng nhãn 0=None"]
    S2["GĐ 2: Xử lý Mất Cân Bằng Lớp (Ablation 3 Kỹ thuật Loss)<br/>Standard CE vs Weighted CE vs Focal Loss (γ=2)<br/>→ Khắc phục tụt F1 lớp Neutral/Negative → Chốt Loss tối ưu"]
    S3["GĐ 3: Transfer Learning & Trộn Miền (Hotel → Restaurant)<br/>3A: Transfer Encoder (34 Hotel → 12 Restaurant)<br/>3B: Unified 6 Aspects cho App (Zero-shot + Trộn miền)<br/>→ Đánh giá riêng lẻ từng miền, mở rộng phủ 4 loại dịch vụ"]
    S4["GĐ 4: Mô Hình Kết Hợp (Khắc phục nhược điểm [CLS] & điểm mù đơn lẻ)<br/>4A: Best Backbone + BiLSTM + Aspect-Aware Attention (kèm Heatmap)<br/>4B: Weighted Soft Voting (BamiBERT + ViSoBERT)<br/>→ Chốt kiến trúc ABSA mạnh nhất"]
    S5["GĐ 5: Mở Rộng Auto-Moderation (ViHSD - 33.4k bình luận)<br/>5A: Transfer Độc Lập vs 5B: Multi-task Shared Encoder (ABSA + ViHSD)<br/>→ So sánh F1, RAM, Latency CPU"]
    S6["GĐ 6: Production Gate, Stress Test Thực Tế & Export ONNX INT8<br/>Kiểm định trên review thật của SocialTravelBooking → Tích hợp apps/ai-service"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6
```

---

## 2. Pipeline Tiền Xử Lý Dữ Liệu Tiếng Việt (7 Bước — Model-Aware)

> **Nguyên tắc vàng cho Transformer ABSA:** **KHÔNG xóa stopwords** (từ phủ định _"không, chẳng, hơi, nhưng"_ quyết định cực tính), **KHÔNG xóa dấu câu (`!`, `?`, `,`, `.`)**, **KHÔNG lowercase bừa bãi**, và **GIỮ nguyên Emoji** (tín hiệu cảm xúc mạnh cho ViSoBERT).

```mermaid
flowchart LR
    R["Review thô"] --> P1["1. Gỡ HTML/URL & ký tự ẩn"]
    P1 --> P2["2. Chuẩn hóa Unicode NFC"]
    P2 --> P3["3. Chuẩn hóa dấu thanh (oà/uý)"]
    P3 --> P4["4. Rút gọn lặp >=3 (đẹppp→đẹp)"]
    P4 --> P5["5. Chuẩn hóa viết tắt Du lịch/KS"]
    P5 --> P6["6. Chuẩn hóa khoảng trắng"]
    P6 --> B1["7A. PhoBERT-v2: Tách từ pyvi (khách_sạn)"]
    P6 --> B2["7B. mBERT / ViSoBERT / BamiBERT: Raw Text"]
```

| Bước                         | Kỹ thuật cụ thể                                                                                                                                                                | Lý do & Bảo vệ tránh sai nghĩa                                                                                                                                  |
| :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0 (Cấp tập dữ liệu)**      | Khử trùng lặp (Deduplicate) **chỉ trên tập `Train`**                                                                                                                           | Chống mô hình học thuộc mẫu trùng; giữ nguyên 100% tập `Dev` & `Test` chuẩn VLSP 2018 để so sánh công bằng                                                      |
| **1. Làm sạch kỹ thuật**     | `html.unescape`, gỡ HTML tags (`<br>`), URL (`https://...`), ký tự zero-width (`\u200b`)                                                                                       | Loại bỏ nhiễu crawl từ website đặt phòng                                                                                                                        |
| **2. Chuẩn hóa Unicode**     | `unicodedata.normalize("NFC", text)`                                                                                                                                           | Gom toàn bộ ký tự tiếng Việt tổ hợp (`NFD`) về dựng sẵn (`NFC`), tránh tokenizer cắt vỡ chữ có dấu                                                              |
| **3. Chuẩn hóa dấu thanh**   | Chuẩn hóa kiểu cũ/mới (`hòa → hoà`, `thủy → thuỷ`, `khỏe → khoẻ`)                                                                                                              | Giảm phân mảnh từ vựng (OOV/subword) đặc biệt cho PhoBERT                                                                                                       |
| **4. Rút gọn kéo dài**       | Regex `([a-zA-ZÀ-ỹ])\1{2,}` $\rightarrow$ `\1` (chỉ rút gọn khi lặp **$\ge 3$ lần**)                                                                                           | Biến _"đẹpppppp", "okelaaaa", "tệeeee"_ về từ chuẩn nhưng **bảo toàn 100%** từ 2 chữ lặp hợp lệ (_room, pool, good, food, free, xoong_) và chữ số (_500, 1000_) |
| **5. Teencode miền Du lịch** | Từ điển chuẩn hóa theo ranh giới từ (`ks → khách sạn`, `nv → nhân viên`, `ko/k → không`, `đc/dc → được`, `vs → với`, `nhg → nhưng`, `wc → nhà vệ sinh`, `bt → bình thường`...) | Giúp PhoBERT/BamiBERT/mBERT hiểu văn nói đánh giá thực tế mà không thay nhầm bên trong từ khác                                                                  |
| **6. Khoảng trắng**          | Gộp nhiều khoảng trắng / xuống dòng thành 1 khoảng trắng                                                                                                                       | Đưa câu về định dạng sạch, giữ nguyên dấu câu & emoji                                                                                                           |
| **7. Rẽ nhánh Backbone**     | **PhoBERT-v2:** tách từ `pyvi` (`khách_sạn`); **mBERT / ViSoBERT / BamiBERT:** giữ nguyên raw text                                                                             | Khớp 100% quy trình tiền huấn luyện gốc của từng mô hình                                                                                                        |

---

## 3. Chi Tiết Từng Giai Đoạn & Giả Thuyết Nghiên Cứu

### Giai đoạn 1 — So sánh 4 Backbone Tiền Huấn Luyện (Notebook `01`)

- **Dữ liệu:** VLSP 2018 ABSA miền **Hotel** (34 cặp `Entity#Attribute`, giữ nguyên tập chia chuẩn `train / dev / test`).
- **Bộ 4 mô hình so sánh công bằng (`seed=42`, `max_len=256`, `Standard CE`):**
  1. `google-bert/bert-base-multilingual-cased` (**mBERT** — Baseline đa ngữ).
  2. `vinai/phobert-base-v2` (**PhoBERT-v2** — đơn ngữ chuẩn, tiền xử lý tách từ bằng `pyvi`).
  3. `uitnlp/visobert` (**ViSoBERT** — đơn ngữ mạng xã hội, raw text, mạnh teencode/emoji).
  4. `Qualcomm-AI-Research/BamiBERT` (**BamiBERT** — đơn ngữ thế hệ mới, raw text, ngữ cảnh 2048 tokens; chạy thêm 1 phép thử `max_len=512` để chứng minh lợi thế trên review dài).
- **Nhược điểm dự kiến phát hiện:** Lớp `0 = None` chiếm ~85–90%, dẫn đến Recall/F1 của lớp hiếm (`Neutral`, `Negative`) thấp -> **chuyển sang Giai đoạn 2**.

### Giai đoạn 2 — Xử Lý Mất Cân Bằng Lớp (Notebook `01`)

- **Thiết kế Ablation Study** trên Top Backbone của GĐ 1 (cố định toàn bộ hyperparameter khác):
  1. **Standard Cross-Entropy** (mốc từ GĐ 1).
  2. **Weighted Cross-Entropy** (trọng số nghịch đảo làm mượt bằng log theo tần suất thực tế trên `train`).
  3. **Focal Loss** ($\gamma = 2.0$, kết hợp $\alpha_c$ cân bằng lớp để giảm gradient từ mẫu `None` dễ và tập trung vào câu khó/châm biếm).
- **Đầu ra kế thừa:** Chốt hàm Loss tối ưu (tăng Macro-F1 & F1 lớp `Neutral`/`Negative` mà không làm sụt Micro-F1) -> dùng xuyên suốt GĐ 3–5.

### Giai đoạn 3 — Học Chuyển Tiếp (Transfer Learning) & Trộn Miền (Notebook `02`)

- **Mục tiêu khắc phục nhược điểm GĐ 2:** Mô hình mới chỉ hiểu ngữ cảnh khách sạn (34 nhãn quá chi tiết, không khớp với Tour & Thuê xe trên app).
- **Bước 3A — Cross-Domain Transfer (Nhãn gốc):**
  - Lấy **Encoder đã fine-tune trên Hotel** gắn Classification Head 12 nhãn mới train tiếp trên **VLSP 2018 Restaurant**.
  - Đối chứng trực tiếp với **Train Restaurant từ pretrained gốc** -> đánh giá mức độ cải thiện (Positive Transfer) và tốc độ hội tụ.
- **Bước 3B — Unified 6-Aspect Multi-Domain (Chuẩn hóa cho SocialTravelBooking):**
  - Ánh xạ toàn bộ 34 nhãn Hotel + 12 nhãn Restaurant về **6 khía cạnh thống nhất** phù hợp với cả 4 loại dịch vụ (_Hotel, Homestay, Tour, Vehicle_):

| Khía cạnh thống nhất (App)                           | Nhãn VLSP 2018 Hotel ánh xạ                                                                                                   | Nhãn VLSP 2018 Restaurant ánh xạ                                               |
| :--------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| `FACILITIES_QUALITY` _(Cơ sở vật chất / Phòng / Xe)_ | `ROOMS#*`, `ROOM_AMENITIES#*`, `FACILITIES#*`, `HOTEL#DESIGN&FEATURES`, `HOTEL#CLEANLINESS`, `HOTEL#COMFORT`, `HOTEL#QUALITY` | `AMBIENCE#GENERAL`                                                             |
| `SERVICE` _(Dịch vụ & Thái độ)_                      | `SERVICE#GENERAL`                                                                                                             | `SERVICE#GENERAL`                                                              |
| `LOCATION` _(Vị trí / Điểm đến)_                     | `LOCATION#GENERAL`                                                                                                            | `LOCATION#GENERAL`                                                             |
| `PRICES` _(Giá cả)_                                  | `HOTEL#PRICES`, `ROOMS#PRICES`, `FACILITIES#PRICES`, `FOOD&DRINKS#PRICES`, `ROOM_AMENITIES#PRICES`                            | `FOOD#PRICES`, `DRINKS#PRICES`, `RESTAURANT#PRICES`                            |
| `FOOD_EXPERIENCE` _(Ẩm thực / Trải nghiệm)_          | `FOOD&DRINKS#QUALITY`, `FOOD&DRINKS#STYLE&OPTIONS`, `FOOD&DRINKS#MISCELLANEOUS`                                               | `FOOD#QUALITY`, `FOOD#STYLE&OPTIONS`, `DRINKS#QUALITY`, `DRINKS#STYLE&OPTIONS` |
| `GENERAL` _(Đánh giá chung)_                         | `HOTEL#GENERAL`, `HOTEL#MISCELLANEOUS`                                                                                        | `RESTAURANT#GENERAL`, `RESTAURANT#MISCELLANEOUS`                               |

- Thực nghiệm 3 chế độ và **đánh giá riêng lẻ trên `Hotel Test` và `Restaurant Test`**:
  1. _Zero-shot Cross-Domain:_ Train Hotel -> Test thẳng Restaurant (chứng minh khả năng tổng quát sang miền mới).
  2. _Sequential Transfer:_ Train Hotel -> Fine-tune tiếp trên Restaurant (kiểm tra Catastrophic Forgetting trên Hotel Test).
  3. _Joint Multi-Domain (Trộn miền):_ Train đồng thời trên Hotel + Restaurant (có cân bằng batch theo miền).

### Giai đoạn 4 — Mô Hình Kết Hợp: Hybrid Architecture & Ensemble (Notebook `02`)

- **Mục tiêu khắc phục nhược điểm GĐ 3:**
  - Nén cả câu vào 1 vector `[CLS]` dễ nhầm lẫn khi 1 câu khen khía cạnh này nhưng chê khía cạnh khác.
  - Mỗi backbone đơn lẻ có điểm mù riêng (BamiBERT mạnh câu dài/chuẩn, ViSoBERT mạnh teencode/văn nói).
- **Hướng 4A — Hybrid Architecture (`Backbone + Weighted 4-Layer Pooling + BiLSTM + Aspect-Aware Attention`):**
  - Lấy chuỗi token từ 4 layer cuối của backbone $\rightarrow$ **BiLSTM 2 chiều** $\rightarrow$ **Aspect-Aware Attention** (mỗi khía cạnh $k \in \{1..6\}$ có 1 vector truy vấn $q_k$ tự tập trung vào đúng cụm từ nói về khía cạnh đó).
  - Xuất **Attention Heatmap** minh họa từ khóa mô hình tập trung cho báo cáo bảo vệ.
- **Hướng 4B — Cross-Backbone Ensemble (`Weighted Soft Voting: BamiBERT + ViSoBERT`):**
  - Kết hợp xác suất dự đoán $P_{\text{final}} = w \cdot P_{\text{BamiBERT}} + (1 - w) \cdot P_{\text{ViSoBERT}}$, tối ưu $w \in [0, 1]$ bằng Grid Search trên tập `dev` (không rò rỉ `test`).
  - Thử cả **Ensemble giữa 2 backbone thuần** và **Ensemble giữa 2 mô hình Hybrid 4A**.

### Giai đoạn 5 — Auto-Moderation trên ViHSD: So Sánh 2 Hướng (Notebook `03`)

- **Dữ liệu:** **ViHSD** (`sonlam1102/vihsd` — ~33.400 bình luận mạng xã hội tiếng Việt, 3 nhãn `CLEAN / OFFENSIVE / HATE`).
- **Hướng 5A — Independent Transfer:** Fine-tune độc lập từ backbone ABSA tốt nhất (VD: `ViSoBERT` / `BamiBERT`) sang ViHSD thành model riêng.
- **Hướng 5B — Multi-task Learning (Shared Encoder + 2 Heads):**
  - 1 backbone duy nhất nối 2 đầu ra (`Head_ABSA` + `Head_Moderation`), huấn luyện luân phiên theo batch: $\mathcal{L} = \mathcal{L}_{\text{ABSA}} + \lambda \mathcal{L}_{\text{Moderation}}$.
- **So sánh quyết định:** Bảng đối chiếu **ABSA F1**, **ViHSD Macro-F1 & Recall(`OFFENSIVE`/`HATE`)**, **RAM sử dụng**, và **Latency CPU** giữa 5A vs 5B.

### Giai đoạn 6 — Kiểm Định Thực Tế & Tích Hợp Production (Notebook `03` + `apps/ai-service`)

- **Ngưỡng đạt chuẩn Production Readiness Gate:**
  - ABSA Unified 6-Aspect: **ACD Micro-F1 ≥ 85%**, **Joint ACSA Micro-F1 ≥ 78%**, **Sentiment Macro-F1 ≥ 70%**.
  - Auto-Moderation ViHSD: **Macro-F1 ≥ 70%**, **Recall nhóm độc hại (`OFFENSIVE + HATE`) ≥ 75%**.
  - Stress test định tính trên **30–50 câu review tiếng Việt tự viết cho SocialTravelBooking** (đủ 4 loại hình Hotel, Homestay, Tour, Thuê xe + câu chứa teencode, phủ định kép, khen-chê lẫn lộn).
  - Tốc độ suy luận **ONNX INT8 trên CPU < 80ms / câu**.
- **Đóng gói & Tích hợp:** Xuất ONNX INT8 $\rightarrow$ Dựng `apps/ai-service` (FastAPI) $\rightarrow$ Nối Laravel Queue (`AnalyzeReviewSentimentJob` & `ModerateSocialContentJob`) $\rightarrow$ Hiển thị lên Mobile & Web Portal.

---

## 4. Bộ Chỉ Số Đánh Giá Chuẩn (Dùng Xuyên Suốt Mọi Notebook)

1. **ACD Micro-F1 & Macro-F1** _(Aspect Category Detection)_: Đánh giá khả năng phát hiện đúng khía cạnh nào có xuất hiện trong câu (`pred > 0` vs `true > 0`).
2. **Joint ACSA Micro-F1 & Macro-F1** _(Chỉ số quan trọng nhất của VLSP 2018)_: Chỉ tính đúng khi dự đoán khớp **đồng thời cả khía cạnh lẫn sắc thái** trên các cặp có mặt (`true > 0` hoặc `pred > 0`).
3. **Per-Polarity F1 (`Positive`, `Neutral`, `Negative`):** Chứng minh trực tiếp hiệu quả xử lý mất cân bằng ở Giai đoạn 2.
4. **Latency (ms/review) & Kích thước file weights (MB):** Cơ sở kỹ thuật để đánh giá khả năng triển khai thực tế lên `apps/ai-service`.
