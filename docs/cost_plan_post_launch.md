# Kế hoạch chi phí sau launch — app-tuvi (vòng 3, chỉ đo + nghiên cứu)

> 2026-12-08 · KHÔNG đổi prod · nguồn: Vercel MCP (observability + billing, team `team_VqQTpsYpKYVOd8X6lPNcAVZ8`, project `prj_elfYFfsun0GifVU3EX4KhS8mNFYF`), Supabase SELECT/EXPLAIN (`dciwkfdqhhddeymlisey`), đo local trong container. "suy luận" = không đo trực tiếp. Bổ sung/đính chính `static_prerender_assessment.md`.

## 0. Kết luận
1. **Đính chính số cũ:** ước 13–28 USD/tháng ở vòng 2 dùng đơn giá niêm yết thấp. Đo thật (ngày 05/12, phân bổ hoá đơn team theo tỷ lệ dùng): FOT = **0,18 USD/GB** (không phải 0,06), Memory 0,0125 USD/GB-hr, CPU 0,216 USD/giờ, CDN Requests **1,33 USD/triệu**, **Fast Data Transfer = 0 USD** (không tính tiền ở gói hiện tại). ⇒ app-tuvi dùng thật ≈ **27 USD/tháng** (CDN 5,6 · Memory 7,2 · CPU 4,5 · FOT 7,3 · Invocations 2,3) **+ Observability ~8 (sắp tắt) + Build (suy luận 0–15)**.
2. **Tiền nằm ở bot/đuôi dài, không ở người thật:** `/la-so/[slug]` vẫn ≈ ½ chi phí biến đổi (≈14 USD/tháng ở tốc độ 07/12). Mỗi +100k visits người thật chỉ thêm **≈ 3–5 USD**. Nên kịch bản ×3 người thật gần như không đổi hoá đơn; thứ làm hoá đơn nhảy là bot/crawl sau launch (index mới, backlink).
3. **Đạt ngân sách:** phần app-tuvi ≤ 25 USD Vercel biến đổi **đạt được** nếu (a) tắt Observability Plus, (b) siết nốt la-so, (c) gom deploy. Kịch bản 2–3: ≈ 22–30 / 25–45 USD (bot ×1 / ×2).
4. Supabase: tải gần như rảnh (cache hit 98%, 14/60 kết nối, EXPLAIN tra slug 0,13 ms); **Micro đủ**; điểm căng là org 4 project ≈ 55 USD (>50) — cần founder.
5. KHÔNG khuyến nghị Cloudflare/R2/dựng sẵn trước launch (lợi ≤ 3–6 USD, rủi ro với laso_public/đường tiền).

## A. Hiện trạng chi phí (tách thế nào)
Billing API không tách theo project ⇒ phân bổ: lấy **tổng tiền dòng của team ngày 05/12** (`list_billing_charges`, tổng 6,81 USD/ngày) × **tỷ lệ của app-tuvi trong cùng ngày** từ observability (`groupBy project_id`). Độ tin cậy vừa (ngày lệch múi billing 08:00 UTC; một ngày mẫu).

| Dòng | Team 05/12 (USD/ngày) | Tỷ lệ app-tuvi (số đo) | app-tuvi USD/ngày → /tháng | Loại |
|---|---:|---|---:|---|
| CDN Requests | 0,955 | 140,8k / 719,6k request = 19,6% | 0,187 → 5,6 | tỷ lệ traffic (bot + người) |
| Provisioned Memory | 0,845 | 19,2 / 67,6 GB-hr = 28,3% | 0,239 → 7,2 | tỷ lệ **thời gian chờ** (la-so) |
| Active CPU | 0,472 | 2,48M / 7,86M ms = 31,5% | 0,149 → 4,5 | tỷ lệ traffic bot |
| Fast Origin Transfer | 0,700 | 1,36 / 3,91 GB = 34,8% | 0,243 → 7,3 | tỷ lệ kích thước HTML miss |
| Function Invocations | 0,186 | 57,7k / 139k = 41,5% | 0,077 → 2,3 | tỷ lệ traffic |
| **Cộng biến đổi** | | | **0,895 → 26,9** | |
| Observability Events | 1,353 | theo request 19,6% (giả định) | 0,265 → 8,0 | sắp tắt |
| Build CPU Minutes | 0,756 | 2 deploy prod app-tuvi/2 bản ghi build (suy luận) | 0–0,5 → 0–15 | theo số deploy |
| ISR Writes/Reads | 0,394 / 0,069 | app-tuvi ≈ 0 (23 đơn vị/6 ngày) | ≈ 0 | — |
| Pro 0,667 · Speed Insights Plus 0,333 · Firewall rate-limit 0,047 · Web Analytics 0,014 | | cố định/dùng chung | Pro 20 + SI 10 (team) | cố định |
| Fast Data Transfer · Image Opt. | 0,000 | | 0 | — |

Cron: 378 lần gọi/ngày (16 cron, `vercel.json`) vs 57.7k invocation/ngày ⇒ **0,7%**, không đáng kể. Deploy: từ 02/12 đến 08/12 có 8 production READY + 62 preview **CANCELED** (bước ignore-build đang hoạt động, PR chỉ docs bị bỏ qua) — burst 11–13/11 (80 deploy/3 ngày) đã qua.

## B. Dự phóng (chỉ phần app-tuvi, USD/tháng, biến đổi trước đòn bẩy)
Giả định (suy luận, nêu rõ): 1 visit ≈ 25 request (shell + ~16 file JS/CSS + 3–4 API; từ số request từng file ≈ số lượt `/app` ≈ 11–20k/tuần); hiện ≈ 40k visits/tháng (người thật); ks2 = +30–60k visits (phần app-tuvi trong 200–300k của cả 4 site, tự ước); ks3 = ×3 ks2; bot hiện tại giữ nguyên (ks2) hoặc ×2 sau launch (ks3 cận trên).

| Kịch bản | Biến đổi (không Obs/Build) | + Obs (nếu chưa tắt) | + Build | Ghi chú |
|---|---:|---:|---:|---|
| 1. Hiện tại (07/12 trở đi, sau chặn ShapBot) | **22–27** | 8 | 0–15 | la-so ≈ 14 |
| 2. Sau launch | **24–31** | 8–10 | 0–15 | +1,6–3,3 từ người thật; bot giữ |
| 3. ×3 | **28–50** (bot ×1 → ×2) | 10–14 | 0–15 | bot là biến số lớn |

Chi phí biên +100k visits người thật ≈ **3–5 USD**: request 2,7–4,4 (25×1,33 USD/triệu) + function ≈ 0,5. FDT bằng 0 nên kích thước JS (shell.js 488 KB, 146 KB gzip) hiện **không tốn tiền**, chỉ tốn request.
Độ nhạy dữ liệu dựng lại: số slug/kích thước HTML chưa chốt ⇒ chi phí FOT của la-so ≈ 0,18 USD/GB × (số miss/ngày × KB/trang); mỗi +10k miss/ngày ≈ +2,2 USD/tháng nếu HTML 23 KB (đo FOT/request = 23 KB).

## C. Đòn bẩy xếp theo $/công (ks2 / ks3, USD/tháng)

| # | Việc | Tiết kiệm ks2 → ks3 | Đánh đổi / rủi ro | Công | Đã đo? |
|---|---|---|---|---|---|
| 1 | **Tắt Observability Plus** (team ≈ 40 USD/tháng; phần app-tuvi ≈ 8) | 8 → 8–14 | mất truy vấn route theo thời gian thực (đang dùng cho báo cáo này!) — tắt SAU khi chốt đo | 5 phút | ✅ hoá đơn 1,353/ngày |
| 2 | **Rate-limit/chặn nốt la-so** ~38k request/ngày (rule hiện có: 60 request/phút/IP + chặn UA rác; ShapBot=0 ngày 07/12) — thêm rule theo `ja4_digest`/tốc độ tổng, không theo UA | 5–10 → 10–20 | trang la-so noindex, GSC 0 nhấp ⇒ gần như không đổi SEO; Googlebot chỉ 10 request/tuần | 1–2 giờ, không code | ✅ la-so 07/12 ≈ 0,46 USD/ngày |
| 3 | Với bản **noindex** của la-so ISR, bỏ 4 lần Supabase "trang trí" (`relatedArticles`, `nextStepTool`, `usdRate`, `thay`) → ít thời gian chờ (memory không giảm theo request: 9,9 GB-hr/21 giờ cho 33k request) | 1–3 → 2–6 | đụng route đã trả tiền (`laso_public` đi chung file) — chỉ sửa nhánh ISR, test kỹ; luật cache: không đổi `s-maxage` | 2–4 giờ + test | ⚠ suy luận (đọc code `route.ts` L1892–1925) |
| 4 | Gom merge/deploy: ≤ 1 production/ngày | 0–6 | trễ hotfix; giữ ngoại lệ khẩn | quy trình | ⚠ Build chưa tách được project |
| 5 | Cache `max-age` cho JS/CSS có `?v=` + ảnh seal/offline (hiện chỉ `/fonts` có header) | 0,5–1 → 2–5 | file thiếu `?v=` cũ ≤ TTL; chạm cả trang thanh toán/đăng nhập ⇒ rollback sẵn, `check:assetv` | 1–2 giờ | ✅ request từng file ≈ số lượt trang |
| 6 | Speed Insights Plus (10 USD/project, ghi 1 bản ghi/ngày) — tắt nếu không dùng | 0–10 | mất CWV | 5 phút | ✅ hoá đơn |
| 7 | hororacle dựng bằng dữ liệu đã vendor, bỏ gọi HTTP `/api/v1/nghiem-chung` | 0–5 (chỉ khi prerender lớn) | không | 2–4 giờ (repo khác) | ⚠ nguồn cú dồn là suy luận từ code |
| 8 | Bỏ link hub `/menh-kho` → 438k slug la-so (nofollow) | 2–5 → 4–10 | SEO nội bộ | 2–4 giờ | ⚠ suy luận |
| 9 | `maxDuration` la-so 30 → 10 s | 0–1 | engine cold + Supabase chậm bị cắt | 1 dòng | ⚠ |
| 10 | Cloudflare proxy / R2 / dựng sẵn | ≤ 3–6 | đụng DNS, đường tiền, `laso_public` | tuần | ✅ vòng 2 |

Không áp dụng/ít giá trị (đã xét): `prefetch={false}`/`next/image` (app dùng HTML tĩnh trong `public/`, Image Optimization = 0 USD); matcher `proxy.ts` (không thấy chi phí middleware); region/memory (không đổi được ở Fluid, rủi ro latency); polling (`/api/auth/session` chỉ khi mất localStorage ≈ 2–3k/ngày, `/api/i18n/availability` đã `max-age=300`); FDT (0 USD); nén ảnh seal (27–99 KB ≈ 0 USD).
**Bot/Firewall:** UA deny hiện đã ở `/la-so/` + toàn trang (trừ `/api/`, sitemap, robots, llms). Rule "Rate limit la-so" có dòng hoá đơn riêng (≈ 0,05 USD/ngày cho cả team). **403 do firewall có bị tính CDN Requests không?** Tài liệu Vercel tôi tra không nêu rõ ⇒ chưa xác nhận; cách đo: so `request.count` có `http_status=403` với dòng CDN Requests trước/sau khi thêm rule (vòng sau, cần bật Observability).
GEO/SEO: không chặn Googlebot/Bingbot/OAI/Perplexity/Claude trên `/tu-vi/*`, `/nghiem-chung/*`, `/thu-vien/*`; chỉ `/la-so/*` (đã `Disallow` trong robots và noindex).

## D. Test chạy trong container (không đụng prod)
| Test | Kết quả |
|---|---|
| Engine `anSaoLaSo` (node, `public/tuvi-ansao-engine.js`, 3.000 lá số khác nhau) | **4,2 ms/lá số** nóng; nạp engine 8–14 ms/lần nguội ⇒ CPU 32 ms/request đo trên prod chủ yếu là dựng HTML + I/O, không phải engine |
| Kích thước tài nguyên (gzip -9) | `shell.js` 146 KB (raw 488) · `shell.css` 33 · `tuvi-ansao-engine.js` 107 · `auth.js` 21 · `nav.js` 23 · các script nhỏ cộng 44 KB ⇒ ~250 KB/visit lạnh |
| EXPLAIN ANALYZE `laso_pregen` theo slug | Index Scan `laso_pregen_slug_key`, **0,13 ms**, 2 buffer |
| Supabase sức khoẻ | cache hit bảng 98,0%, index 99,1%; kết nối 14/60; `temp_bytes` 5,8 GB tích luỹ; `pg_stat_statements` 26 ngày ≈ 15k giây (≈ 0,7% một lõi) |
| Seq scan lớn | `celeb_births`: 78k lần quét/10,7 **tỷ** dòng; `credit_transactions` 46,8k/69M; `master_articles` 85k/48M — do job nhập hồ sơ của worker khác, không phải trang; cần index/giới hạn trước khi chạy hàng loạt |
| Chưa chạy | `next build` + autocannon local (không có `node_modules`, ~vài phút CPU, không đo được CDN/Fluid thật); đề xuất: chạy ở phiên có `npm ci` trước launch để lấy kích thước route/HTML |

## E. Ba phương án (app-tuvi, biến đổi + Obs/Build, USD/tháng)
| | Tối thiểu rủi ro | Cân bằng | Tối đa tiết kiệm |
|---|---|---|---|
| Việc | #1, #2, #6 (chỉ cấu hình) | + #4, #5, #7 | + #3, #8, #9 (sửa route/link) |
| ks2 | 24–31 → **16–21** | **14–18** | **11–15** |
| ks3 | 28–50 → **18–38** | **15–30** | **12–24** |
| Rủi ro | gần 0 (không đổi code) | thấp; #5 chạm mọi khách | trung bình: route la-so dùng chung với `laso_public` (trả tiền), SEO nội bộ |
**Trước launch (~16/12):** #2, #6 (nếu không dùng), cảnh báo chi tiêu, chốt cách đo CDN-403. **Cùng launch:** #5 (có rollback). **Sau launch:** #1 (sau khi có số đo ks2), #3, #4, #8, #9. **Chỉ số/cảnh báo sớm:** request/ngày app-tuvi > 300k; la-so > 60k/ngày; memory > 15 GB-hr/ngày; FOT > 2 GB/ngày; Spend Management project $ (hiện ngưỡng 300); hoá đơn Supabase org.

## F. Câu hỏi cho founder (mặc định đề xuất)
1. Supabase org 4 project ≈ 55 USD (25 + 4×10 − 10 credit, nguồn supabase.com/pricing tra 08/12, chưa đối chiếu hoá đơn): gộp/tạm dừng 1 project hay chấp nhận 55? *Mặc định: kiểm hoá đơn thật trước.*
2. Tắt Observability Plus khi nào? *Mặc định: sau launch 3 ngày, khi đã chốt đo ks2.*
3. Speed Insights Plus (10 USD): có dùng số CWV không? *Mặc định: tắt ở project phụ, giữ bizdirect.*
4. Chặn mạnh la-so (Deny theo ja4/tốc độ tổng) chấp nhận mất lượt cào vô ích? *Mặc định: có.*
5. Cho đổi header cache JS/CSS toàn site (lợi 1–5 USD, rủi ro cũ ≤ TTL)? *Mặc định: sau launch, TTL 1 giờ.*
6. Bỏ/nofollow link hub `/menh-kho` → 438k slug? *Mặc định: không, đến khi có dữ liệu dựng lại.*
7. Gom deploy ≤ 1 production/ngày? *Mặc định: có, trừ hotfix.*
8. Sau khi dữ liệu dựng lại (kiểu hororacle) xong: có tách app-tuvi sang kho tĩnh không? *Mặc định: đánh giá lại với số thật, không làm trước launch.*

## Điều tôi KHÔNG chắc
- Phân bổ hoá đơn theo tỷ lệ là xấp xỉ (một ngày mẫu); Build CPU chưa tách theo project; Observability chia theo request là giả định.
- 25 request/visit và số visit hiện tại là suy luận; không có số visit chính thức của app-tuvi.
- 403 do firewall có tính tiền hay không: chưa xác nhận.
- Nguồn cú dồn nghiem-chung (hororacle) suy từ code, thiếu UA.
