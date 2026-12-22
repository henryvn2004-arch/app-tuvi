# Mua thẳng bản luận bằng PayPal — việc bấm chuột (cho Claude in Chrome)

Migration đã áp 22/12. Công tắc `billing.reading_checkout_enabled` đang TẮT, khách chưa thấy gì khác.

## Luật an toàn
- Không dán, chụp, chép key/secret vào chat, ghi chú, file. Chỉ nhìn TÊN biến; không bấm "Reveal".
- Không bấm Reset, Regenerate, Delete ở PayPal, Vercel, Supabase (App Secret đang dùng chung).
- Không mua hàng, không trả tiền thật. Thử chỉ bằng tài khoản sandbox.
- Gặp OTP, xác minh danh tính, thẻ/ngân hàng: DỪNG, đưa lại cho Henry.
- Không bật công tắc ở bước 4 khi Henry chưa nói rõ đồng ý.

## 1. Webhook PayPal (bản Live)
1. developer.paypal.com → Apps & Credentials → **Live**.
2. Mở ĐÚNG app sở hữu `PAYPAL_CLIENT_ID` đang chạy trên Vercel (so Client ID từng ký tự; Client ID không phải bí mật). Đừng chọn app `NVP SOAP Webhooks`.
3. Trong app, mục **Webhooks** → mở webhook `https://www.tuviminhbao.com/api/paypal-webhook` (hoặc URL đang có, đừng tạo cái mới) → **Edit**.
4. Tick thêm **Payment capture refunded** (`PAYMENT.CAPTURE.REFUNDED`). Giữ nguyên các sự kiện đang tick (`CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`). Save.

## 2. Kiểm `PAYPAL_MODE`
Vercel → project app-tuvi → Settings → Environment Variables.
- Production: `PAYPAL_MODE` phải là `live` (chỉ xem tên biến và môi trường; nếu giá trị bị ẩn thì hỏi Henry, đừng Edit).
- Preview: xem `PAYPAL_MODE`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` có giá trị RIÊNG cho Preview không. Nếu Preview đang dùng chung giá trị Live thì DỪNG, báo Henry.

## 3. Thử sandbox trên Preview (trước khi bật)
1. developer.paypal.com → Apps & Credentials → **Sandbox**: dùng app sandbox. Henry tự dán Client ID/Secret sandbox vào Vercel, phạm vi **chỉ Preview**, và đặt `PAYPAL_MODE` (Preview) = `sandbox`.
2. Vercel, chỉ Preview: thêm `READING_CHECKOUT_PREVIEW` = `1`. KHÔNG thêm ở Production.
3. Cần một bản Preview ĐÃ BUILD: Vercel đang bỏ qua (Ignored) bản Preview của nhánh `claude/*`, kể cả nhánh này. Vào Settings → mục **Ignored Build Step**, chỉ ĐỌC và chép lại lệnh (không phải bí mật) gửi cho Claude Code để đẩy một nhánh được build. KHÔNG sửa setting. Khi có bản Preview trạng thái Ready (tạo SAU khi thêm biến ở trên) thì mở URL đó, không phải tuviminhbao.com. Preview có thể đòi đăng nhập Vercel: dùng tài khoản đang mở.
4. Ở cửa sổ ẩn danh: `/app/luan-giai-tuvi` → nhập lá số → "Mở bản luận" → phải thấy một nút "Trả $…", không chữ Lượng.
5. Bấm, trả bằng tài khoản người mua sandbox (PayPal → Testing Tools → Sandbox Accounts). Quay về đúng domain Preview, bản luận tự mở, tải PDF được.
6. Kiểm email sandbox nhận link (nếu hộp thư thật thì link mở được PDF trong 24 giờ).
7. Supabase → Table Editor → `reading_orders`: dòng `paid`; `credit_transactions`: dòng cộng là `topup_sandbox` (không tính doanh thu), dòng trừ `use_luan_giai_tuvi`.
- Preview dùng chung DB với prod hay không: xem `SUPABASE_URL` của Preview. Dùng chung thì dòng thử nằm trong DB thật (đã gắn sandbox, không vào doanh thu); đừng xoá.
- Webhook không cần cho lần thử này (trình duyệt tự chốt).

## 4. Bật công tắc — CHỜ HENRY ĐỒNG Ý
Supabase → Table Editor → `app_config` → thêm dòng: key `billing.reading_checkout_enabled`, value `true`. Cần `storefront.reading_mode` = `true` (đã bật).
Sau đó mở tuviminhbao.com ở cửa sổ ẩn danh kiểm: thấy nút "Trả $…", `/topup.html` chuyển về trang mua (chờ tới 60 giây). KHÔNG trả tiền thật.
Tắt khẩn: đổi value thành `false`.
