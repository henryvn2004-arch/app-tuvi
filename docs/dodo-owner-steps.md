# Dodo Payments — việc của chủ site (bấm chuột, không gõ lệnh)

Bán TỪNG bản luận giải bằng USD qua Dodo (bên thu tiền, lo thuế). Làm **chế độ Test trước**, xong mới sang Live. Công tắc mặc định TẮT, chưa làm xong thì khách không thấy gì.

> Dodo chỉ nhận chiêm tinh dạng "giải trí, không hứa hẹn". Mô tả sản phẩm viết: *"Bản luận giải mang tính tham khảo, chiêm nghiệm và giải trí."* Không viết "dự đoán chính xác", không nhắc Lượng/AI.

## 1. Tài khoản Dodo
1. Vào dodopayments.com → đăng ký, điền thông tin doanh nghiệp, nộp KYC/website để được duyệt.
2. Đầu trang Dashboard có nút chuyển **Test mode / Live mode**. Bắt đầu ở **Test mode**.

## 2. Tạo sản phẩm (mỗi môi trường làm riêng: Test rồi Live)
1. Dashboard → **Products** → **Add product**.
2. Chọn **One Time**, tiền tệ gốc **USD**, bật **Pay What You Want**, **Minimum Price** = `1` ($1) (giá thật do website gửi cho từng lần thanh toán).
3. Tên và mô tả: tên bản luận (vd "Luận Giải Tử Vi trọn bộ") + câu "mang tính tham khảo, chiêm nghiệm và giải trí". Chọn nhóm thuế phù hợp "digital product".
4. Cách đơn giản: tạo MỘT sản phẩm chung (vd "Bản luận giải Tử Vi") dùng cho mọi bản. Muốn tên riêng từng bản (Luận Giải, Chu Trình Cuộc Đời, Vận Hạn 12 Tháng, Tử Bình Bát Tự…) thì tạo nhiều sản phẩm.
5. Chép **Product ID** (dạng `pdt_...`).

## 3. API key và webhook
1. Dashboard → **Developer → API Keys** → tạo key (Test: bắt đầu `dodo_test_`; Live: `dodo_live_`). **Không dán key vào chat/ghi chú/commit.**
2. Dashboard → **Developer → Webhooks → Add endpoint**:
   - URL: `https://tuviminhbao.com/api/dodo-webhook`
   - Bật sự kiện: **payment.succeeded**, **payment.failed**, **refund.succeeded**.
   - Lưu, mở endpoint, chép **Signing secret** (dạng `whsec_...`).

## 4. Biến môi trường trên Vercel
Vercel → project → **Settings → Environment Variables** (đúng môi trường Production), thêm:

| Tên | Giá trị |
|---|---|
| `DODO_PAYMENTS_ENV` | `test` (khi sang Live đổi thành `live`; để trống = test) |
| `DODO_PAYMENTS_API_KEY` | API key ở bước 3 |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | Signing secret `whsec_...` |
| `DODO_PAYMENTS_READING_PRODUCT_ID` | Product ID chung (bước 2) |
| `DODO_PAYMENTS_PRODUCT_IDS` | (tuỳ chọn) JSON riêng từng bản, vd `{"laso":"pdt_a","chu-trinh-cuoc-doi":"pdt_b"}`; tool không có trong JSON dùng mã chung |

Sau đó **Redeploy** để biến có hiệu lực. Chuyển Test → Live thì đổi cả 4 giá trị (key, secret, product ID, `DODO_PAYMENTS_ENV`) sang của Live; ID/secret của Test không dùng được ở Live.

## 5. Chạy SQL
Supabase → **SQL Editor** → New query → dán toàn bộ nội dung file `_patches/migration-dodo-reading-orders.sql` → **Run**. Chạy được trước hay sau deploy (chỉ thêm bảng + hàm mới). Kiểm: Table Editor thấy bảng `dodo_orders`.

## 6. Bật công tắc
Cần CẢ HAI công tắc, trong Supabase → Table Editor → `app_config`:
- `storefront.reading_mode` = `true` (đã bật từ PR #1357),
- `billing.dodo_enabled` = `true` (thêm dòng mới: key `billing.dodo_enabled`, value `true`).

Thiếu khoá hoặc để `false` là TẮT. Tắt khẩn: đổi `billing.dodo_enabled` về `false`.

Khi BẬT, `/topup.html` và `/app/nap-luong` tự chuyển về `/app/luan-giai-tuvi` (CDN giữ cờ tới 60 giây); chữ "Nạp Lượng/gói" khách thấy đổi thành "Mua bản luận giải". Khi TẮT mọi thứ trở lại như cũ — `topup.html` là đường thanh toán lùi.

## 7. Thử ở Test mode
1. Mở `/app/luan-giai-tuvi` ở cửa sổ ẩn danh, nhập lá số, bấm mở khoá: phải thấy nút **"Thanh toán bản luận giải này – $X"**.
2. Bấm → trang Dodo (Test) → thẻ thử `4242 4242 4242 4242`, hạn bất kỳ trong tương lai, CVC bất kỳ.
3. Quay về trang, chờ vài giây: bản luận mở ra. Kiểm Supabase: `dodo_orders` có dòng `status = paid`; `credit_transactions` có hai dòng `dodo_grant` (+) và `use_...` (−) cùng số.
4. Dodo → Developer → Webhooks → xem log: 200. Thử hoàn tiền một giao dịch thử: đơn chuyển `refunded` (website KHÔNG tự thu hồi quyền xem, bạn quyết).
5. Log Vercel có dòng `[dodo-webhook] KHÔNG chốt được ...` nghĩa là khách đã trả nhưng đơn không mở được (thiếu tiền / sai tiền tệ / mua trùng lá số): hoàn tiền tay trong Dodo.

Chỉ khi cả bước 7 chạy đúng mới đổi sang Live (làm lại bước 2, 3, 4 với dữ liệu Live).
