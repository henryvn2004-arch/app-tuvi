# Workplan — site báo cáo Tử Vi 24 chương (tên tạm: `tuvi-report`)

> Phiên chỉ huy giao việc cho worker Sonnet hoặc Haiku, rồi đọc lại kết quả, commit và
> mở PR. Mỗi giai đoạn có **cổng duyệt**: Henry đọc và chốt xong mới sang giai đoạn sau.
> Ngày lập: 2026-12-03. Căn cứ: thử nghiệm `_thu-nghiem/rule-based/` (3 lá số) và báo
> cáo kiểm kê app-tuvi.

## 1. Đã chốt với Henry

| Vấn đề | Chốt |
|---|---|
| Thị trường đầu | Đài Loan, HK, Singapore, Malaysia. Chưa làm Trung Quốc đại lục (ICP, Baidu) |
| Ngôn ngữ | **zh-Hant mặc định**, zh-Hans (sinh bằng OpenCC), en, ja, ko, vi, th, **id** (chưa làm `ms`) |
| Sản phẩm v1 | Chỉ báo cáo Tử Vi 24 chương. Bát Tự, lưu niên, con giáp để v2 |
| Ra mắt | **Viết xong thư viện mới mở bán.** Mỗi bản ghép ra tốn 0đ, không gọi LLM |
| Thanh toán | PayPal, **một giá USD** cho mọi nơi |
| Tài khoản | Không có tài khoản. Khách để lại email để nhận link tải lại |
| Repo | **Repo GitHub mới.** Engine chép sang bằng script đồng bộ, kèm bài kiểm golden |
| Supabase | **Dùng chung project "Tử Vi Minh Bảo"**, bảng mới có tiền tố `tr_` |
| Lịch âm | Dùng nguyên `noi-sinh.js` (tự quy đổi theo nơi sinh), xem mục 5 |
| `getBoSao` | **Sửa theo đặc tả trước khi viết thư viện, áp cho cả hai site** |
| SEO/GEO | Gộp `/nghiem-chung` và `/xac-dinh-gio-sinh` thành **một thư viện lá số người nổi tiếng**, có bộ lọc "Nghiệm chứng" (giờ sinh đã kiểm chứng) và "Dự đoán" (giờ sinh ước đoán bằng thuật toán), kèm trang `/phuong-phap`. Dịch phần này **sau cùng** |

## 2. Kiến trúc

```
GitHub  tuvi-report (repo private mới)
  ├─ vendor/engine/      chép từ app-tuvi, ghim theo commit (scripts/sync-engine.mjs)
  │                      pchip · tuvi-ansao-engine · tuvi-laso-format · vn-timezone · noi-sinh · am-duong
  ├─ library/vi/*.json   thư viện khối văn gốc (từ _thu-nghiem/rule-based/thu-vien.json)
  ├─ library/<locale>/   bản dịch theo khoá khối (zh-Hans sinh bằng OpenCC từ zh-Hant)
  ├─ composer/           hàm thuần: (lá số, locale) → 24 chương  (≈0,3 s, không gọi mạng)
  ├─ app/                Next.js 16 · App Router · tĩnh trước (SSG) cho mọi trang SEO
  └─ data/celebs/        bản chụp hồ sơ nghiệm chứng + dự đoán (JSON, sinh trang SSG)

Vercel  project MỚI (cùng team), domain gắn sau, biến môi trường riêng
Supabase  project hiện có · bảng tr_orders, tr_downloads (RLS bật, chỉ service key ghi)
PayPal  cùng tài khoản nhưng tạo REST app MỚI cho site này (Client ID và webhook riêng)
Email  Resend (tài khoản sẵn có) + xác thực tên miền gửi mới
```

**Vì sao không cần DB chứa 518.400 bản:** bộ ghép chạy tất định, cùng lá số luôn ra
cùng một bản. Bước "Query database luận giải" trong flowchart của Henry chính là tra
khối theo khoá trong `library/<locale>/`, gói luôn vào bản deploy. Không phải lưu
40–50 GB.

**Luồng (khớp flowchart):**
1. Form nhập ngày giờ sinh, nơi sinh, giới tính → `noi-sinh.js` quy đổi lịch và giờ → engine.
2. Mã lá số = âm lịch + giờ + giới tính → bộ ghép → 24 chương.
3. Trang Preview hiện chương 1 miễn phí, 23 chương còn lại khoá.
4. Tạo order PayPal (`custom_id` = mã đơn) → capture.
5. Webhook xác minh fail-closed (dùng lại `verifyPayPalWebhook`) → ghi `tr_orders`. Cột `paypal_order_id` có UNIQUE để chống ghi trùng.
6. Cấp link PDF ký HMAC, hạn 24 giờ (dùng lại `lib/pdf/signed-link.ts`) và gửi email link tải lại.
7. PDF sinh ngay khi khách tải bằng `@react-pdf` (đã có sẵn); không lưu file.

**24 chương:** 1 Tổng quan · 2–13 mười hai cung · 14 Tổng quan đại vận · 15–23 chín
đại vận · 24 Năm xem. Bộ ghép hiện đã ra đủ các phần này; chỉ cần đánh lại số chương.

**Luật mang từ app-tuvi sang** (đã từng cắn ở app-tuvi):
- GET Supabase phải `cache:'no-store'`.
- Chốt thanh toán đặt TRƯỚC bước sinh nội dung.
- Mutex chống trùng phải có UNIQUE đỡ bên dưới.
- Webhook PayPal phải đăng ký dưới ĐÚNG app sở hữu Client ID.
- Font PDF phải khai trong `outputFileTracingIncludes`, nếu không PDF mất glyph mà không báo lỗi.
- Đổi file JS trong `public/` phải bump `?v=`.

## 3. Giai đoạn

| GĐ | Việc | Worker | Ước lượt | Cổng duyệt |
|---|---|---|---|---|
| **G0** | Sửa `getBoSao` trong app-tuvi theo đặc tả (Mệnh + tam hợp, nhóm đông sao nhất). Bản đã bán giữ nguyên, KHÔNG bump `SHAPE`. Viết test, chạy lại `do-bosao.mjs` | Sonnet | 1–2 | Henry duyệt luật hoà + số đo trước/sau |
| **G1** | Dựng nền site: repo, Next.js, `sync-engine` + golden test (200 lá số ra giống app-tuvi từng byte), định tuyến 8 ngôn ngữ, design tokens theo ảnh mẫu, trang chủ + form | Sonnet | 4–6 | Henry xem bản preview |
| **G2** ⭐ | **Thư viện VN, đường găng.** Gồm hai phần nối tiếp:<br>(a) Sửa bộ ghép: thêm chiều "cung trống chính tinh" vào khoá biến điệu; thêm bộ dò lặp ý theo cụm từ; thêm bộ dò khối phụ thuộc vị trí.<br>(b) Viết khối theo lô: nền 12 lô (mỗi cung khoảng 144 khoá), rồi cách cục, biến điệu, đại vận/năm.<br>Cuối cùng quét đủ 518.400 lá số: thiếu = 0, câu lặp = 0 | Sonnet. Lô đầu chạy song song Opus để so | 35–45 | Mỗi 3 lô, Henry đọc 3 bản ngẫu nhiên |
| **G3** | Luồng mua: preview chương 1, PayPal sandbox, `tr_orders`, webhook, email, PDF 24 chương (font TC/SC/JP/KR + **Noto Sans Thai**, có bản đậm) | Sonnet | 5–8 | Mua thử trọn vòng trên sandbox |
| **G4** | Dịch thư viện qua quy trình `i18n:long`: vi → **zh-Hant trước** (bảng thuật ngữ đã có chữ Hán), rồi en, ja, ko, th, id. zh-Hans sinh tự động. Kiểm tự động trên 518.400 lá × 8 ngôn ngữ | Sonnet dịch, Haiku kiểm cơ học | 45–60 | Người bản ngữ đọc mẫu 20–30 bản mỗi ngôn ngữ |
| **G5** | SEO/GEO: viết lại `/phuong-phap` cho thương hiệu mới; thư viện người nổi tiếng (nghiệm chứng + dự đoán, bộ lọc, SSG); sitemap, hreflang, JSON-LD; **dịch sau cùng** | Haiku chuyển dữ liệu, Sonnet viết nội dung | 8–12, chưa tính dịch | Henry duyệt nội dung `/phuong-phap` |
| **G6** | Ra mắt: domain, Vercel prod, PayPal live + webhook, trang pháp lý (bảo mật · điều khoản · hoàn tiền; PayPal bắt buộc), smoke test | Sonnet | 2–3 | Henry bật bán |

**Tổng:** khoảng 100–135 lượt worker. G1, G3, G5 chạy **song song** với G2. Đường găng
là **G2 → G4**. Số ngày thực tế phụ thuộc hạn mức gói Claude: ước 5–8 lượt/ngày thì
mất khoảng 3–5 tuần.

**Haiku hay Sonnet:**
- Viết thư viện quyết định chất lượng sản phẩm, và ba vòng thử trước đều chạy bằng Opus. Vì vậy lô nền đầu tiên chạy cả Sonnet lẫn Opus trên cùng 20 khoá để Henry so. Sonnet đạt thì dùng Sonnet cho các lô sau.
- Haiku chỉ làm việc cơ học: chuyển dữ liệu, kiểm khoá, sitemap.

## 4. Thứ tự bắt đầu ngay khi Henry duyệt plan

1. **G0** (app-tuvi, branch hiện tại).
2. Tạo repo `tuvi-report` và chạy **G1**.
3. **G2(a)** sửa bộ ghép, song song với G1.
4. **G2(b)** lô nền đầu tiên, so Sonnet với Opus → Henry duyệt → chạy các lô còn lại.

## 5. Còn chờ Henry

- **Tên thương hiệu** (chữ Hán + Latin). Cần cho logo, tên hiển thị trên trang PayPal, `<title>` và JSON-LD. Tạm dùng `tuvi-report`.
- **Bảng màu:** tím nhạt (ảnh 2–5) hay mực đen trắng (ảnh 7)?
- **Mức giá USD cụ thể.**
- **Nội dung trang `/phuong-phap`:** mấy câu như "270.000 hồ sơ", "10 chuyên gia" thuộc về thương hiệu Minh Bảo. Trang mới phải mô tả đúng phương pháp mới (engine + thư viện cổ thư rule-based).
- **Lịch cho người sinh ở SG/MY/TH/ID:** `noi-sinh.js` đang tính theo **lịch VN** (`LICH_MAC_DINH = 'vn'`). Người Hoa ở các nước này thường dùng lịch vạn niên Trung Quốc. Có đổi sang `cn` riêng cho site mới không? Chỉ một dòng; mặc định giữ nguyên.
- **Pháp nhân:** dùng pháp nhân nào cho trang điều khoản và tài khoản PayPal.
- **Ảnh Wikimedia trong thư viện người nổi tiếng:** cần ghi nguồn đúng giấy phép. Phần lớn hồ sơ có ảnh `Commons`.
