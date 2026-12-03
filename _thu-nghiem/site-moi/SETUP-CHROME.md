# Việc cài đặt cho Claude in Chrome — site Hororacle (hororacle.com)

Bạn làm các bước dưới đây trên trình duyệt của Henry, bằng các tài khoản Henry đã đăng
nhập sẵn. Bối cảnh: một phiên Claude Code đang dựng site Hororacle, bán báo cáo Tử Vi
24 chương, và nó không tự tạo được tài khoản hay lấy khoá bí mật trên các dịch vụ này.

## Luật bắt buộc
1. **KHÔNG BAO GIỜ dán giá trị bí mật vào khung chat** với Claude hay với Henry.
   Bí mật gồm: Client Secret, khoá API, service key, Webhook ID cũng tính.
   Chép thẳng từ trang nguồn sang ô biến môi trường của Vercel. Đánh dấu **Sensitive** nếu có tuỳ chọn.
2. Không xoá, không reset, không sửa bất cứ thứ gì đang có của tuviminhbao.com (app-tuvi).
   Đặc biệt **không Reset** khoá hay secret nào: app-tuvi đang dùng chúng.
3. Gặp lựa chọn mà ghi chú này không nói tới, hoặc màn hình khác với mô tả, thì **dừng lại và hỏi Henry**.
4. Xong mỗi giai đoạn, báo cho Henry: đã làm bước nào, bước nào bị chặn, kèm TÊN (không kèm giá trị) các biến đã tạo.

---

## Giai đoạn A — làm ngay

### A1. GitHub: tạo repo
- github.com → New repository.
  - Owner: **henryvn2004-arch**
  - Tên: **hororacle**
  - **Private**
  - **KHÔNG** tích README, .gitignore hay license. Repo phải trống hoàn toàn.
- Báo URL repo cho Henry.

### A2. GitHub: cho Claude quyền vào repo
- Vào https://github.com/apps/claude/installations/select_target → chọn tài khoản **henryvn2004-arch** → Configure.
- Mục Repository access: nếu đang là "Only select repositories" thì **thêm `hororacle`**.
- Thêm luôn **repo BizDirect** (Henry biết tên repo). Repo này chỉ để Claude đọc cách BizDirect chống bot và scraper.
- Bấm Save.
- Nếu Claude chưa nối với GitHub của Henry thì mở https://claude.ai/connect-github và làm theo.

### A3. PayPal: tạo app SANDBOX riêng cho Hororacle
- developer.paypal.com → Apps & Credentials → tab **Sandbox** → Create App.
  - Tên: **Hororacle**
  - Loại: Merchant
- **KHÔNG** dùng lại app của tuviminhbao.com. Mỗi app PayPal có một hàng đợi sự kiện riêng, và webhook đăng ký nhầm app thì sẽ không bao giờ nhận được tiền.
- Chưa tạo webhook ở bước này; để sang B3.
- Mở sẵn tab trang app này để dùng ở B2.

### A4. Supabase: tạo khoá bí mật riêng cho Hororacle
- supabase.com → project **"Tử Vi Minh Bảo"** → Project Settings → **API Keys**.
- Nếu có mục **Secret keys** cho tạo nhiều khoá: tạo khoá mới tên **hororacle**.
  Có khoá riêng thì sau này thu hồi được mà không ảnh hưởng app-tuvi.
- Nếu không có mục đó (chỉ có `service_role`): **dừng và hỏi Henry**, KHÔNG reset gì.
- Mở sẵn tab này để dùng ở B2.

---

## Giai đoạn B — sau khi Claude báo đã push code lên repo `hororacle`

### B1. Vercel: tạo project mới
- vercel.com → team của Henry (cùng team với app-tuvi) → Add New → Project → Import Git Repository → **henryvn2004-arch/hororacle**.
  - Framework: Next.js
  - Root directory: mặc định
  - Node.js: **20.x** (Settings → General nếu không hiện lúc import)
  - Tên project: **hororacle**
- Đây là project MỚI. Không sửa project app-tuvi.

### B2. Vercel: biến môi trường
Vào Settings → Environment Variables của project **hororacle**. Tạo các biến dưới đây, mỗi biến áp cho cả **Production** và **Preview**. Chỉ biến `SITE_URL` dùng giá trị chép sẵn trong bảng; mọi biến còn lại thì chép giá trị từ trang nguồn và đánh dấu Sensitive.

| Tên biến | Giá trị lấy từ đâu |
|---|---|
| `SITE_URL` | `https://www.hororacle.com` |
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `SUPABASE_SERVICE_KEY` | khoá secret **hororacle** tạo ở A4 |
| `PAYPAL_MODE` | `sandbox` |
| `PAYPAL_CLIENT_ID` | trang app Sandbox **Hororacle** (A3) → Client ID |
| `PAYPAL_CLIENT_SECRET` | cùng trang đó → Secret |
| `DOWNLOAD_SIGNING_SECRET` | một chuỗi ngẫu nhiên dài 64 ký tự, lấy từ trình gợi ý mật khẩu của trình duyệt hoặc trình quản lý mật khẩu. KHÔNG tự gõ chuỗi dễ đoán |

Tạo xong thì Redeploy bản mới nhất.

### B3. PayPal: webhook SANDBOX
- Quay lại trang app Sandbox **Hororacle** → Webhooks → Add Webhook.
  - URL: `https://<địa-chỉ-deploy-của-hororacle-trên-vercel>/api/paypal-webhook`. Lấy địa chỉ dạng `hororacle-xxx.vercel.app` trong tab Deployments; khi chưa có domain thì dùng địa chỉ này.
  - Events: `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`.
- Chép **Webhook ID** vào Vercel thành biến `PAYPAL_WEBHOOK_ID`, đánh dấu Sensitive, rồi Redeploy.
- **Kiểm**: so **Client ID hiển thị trên CHÍNH trang app có chứa webhook này** với biến `PAYPAL_CLIENT_ID` trên Vercel, **từng ký tự**. Hai chuỗi phải trùng.

---

## Giai đoạn C — sau khi Henry mua domain hororacle.com

### C1. Gắn domain vào Vercel
- Project **hororacle** → Settings → Domains.
  - Thêm `www.hororacle.com` làm domain chính.
  - Thêm `hororacle.com` và cho redirect 308 về `www`.
- Ở nơi Henry mua domain, tạo đúng các bản ghi DNS Vercel yêu cầu. Chờ Vercel báo Valid.

### C2. Email gửi link tải báo cáo (Resend)
- resend.com (tài khoản Henry đang dùng) → Domains → Add Domain: **`mail.hororacle.com`**. Dùng tên miền con riêng để thư giao dịch không bị ảnh hưởng bởi thư quảng bá.
- Tạo đủ các bản ghi DNS Resend yêu cầu (SPF, DKIM, …) ở nơi quản lý domain. Chờ Verified.
- API Keys → Create:
  - Tên **hororacle**
  - Quyền: Sending access
  - Chỉ cho domain `mail.hororacle.com`
- Thêm vào Vercel:
  - `RESEND_API_KEY` (Sensitive)
  - `EMAIL_FROM` = `Hororacle <report@mail.hororacle.com>`

### C3. Google Search Console và Bing
- search.google.com/search-console → Add property → loại **Domain** → `hororacle.com` → thêm bản ghi TXT vào DNS → Verify.
- Chưa nộp sitemap. Claude sẽ báo khi site sẵn sàng.
- bing.com/webmasters → Import từ Google Search Console.

### C4. Đổi PayPal sang LIVE (chỉ làm khi Henry bảo mở bán)
- Lặp lại A3 và B3 ở tab **Live**:
  - App Live **Hororacle**.
  - Webhook trỏ về `https://www.hororacle.com/api/paypal-webhook`, cùng 4 events như B3.
- Thay trên Vercel, **chỉ ở môi trường Production**: `PAYPAL_MODE=live`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` lấy từ app Live.
- Làm lại bước kiểm Client ID từng ký tự như B3. Redeploy.
