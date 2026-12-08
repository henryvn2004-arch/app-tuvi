# Đánh giá: app-tuvi có nên "dựng sẵn toàn bộ ngoài Vercel" như hororacle?

> Ngày 2026-12-08 · chỉ đọc + đo, không đổi code/cấu hình · số Vercel đo bằng MCP (filter `project_id`, 01/12 14:00 → 07/12 ~21:00 UTC, ≈ 6,3 ngày) · giá tra trang chính thức Vercel/Cloudflare/Supabase ngày 08/12/2026.

## Kết luận (10 dòng)
1. **Không làm dựng sẵn toàn bộ cho app-tuvi.** Lợi ích tối đa ≈ **3–6 USD/tháng** (độ tin cậy thấp–vừa), đổi lại rủi ro chạm đường tiền/cache `portrait_cache` và vài tuần công.
2. Lý do cốt lõi: **ISR Writes của app-tuvi đã ≈ 0** (23 đơn vị/6 ngày) — các route đuôi dài đã chuyển `force-dynamic` + `s-maxage` (PR hoá đơn 11/2026). Dòng tiền ISR của team nằm ở project khác.
3. Thủ phạm cũ `/la-so/[slug]` (459k request/tuần) đã tự giảm: **64% là ShapBot (293k), firewall đã chặn (ngày 07/12 = 0)**; ngày 07/12 còn ~38k/ngày, CPU 1,17M ms/ngày (≈ 0,04 USD).
4. Chi phí app-tuvi hiện ≈ **13–28 USD/tháng** (không phải 30/chu kỳ ổn định: phần dư là đợt ShapBot đã bị chặn). Dòng lớn nhất không phải compute mà là **request + truyền dữ liệu** — dựng sẵn không bớt được hai dòng này (rewrite vẫn đi qua Vercel).
5. **Phát hiện đáng làm hơn:** `/api/v1/nghiem-chung/[slug]` có **230k request trong ~21 giờ 07/12** (6 ngày trước đó: 116k), 100% không gắn tên bot, 1,75 GB FDT. Nếu kéo dài ≈ **~20 USD/tháng** — gấp 4–6 lần mọi khoản tiết kiệm từ dựng sẵn. Cần xem nguồn (IP/UA) rồi rate-limit/chặn.
6. Dựng sẵn **chỉ hợp** cho nhóm công khai, không cá nhân hoá, rất nhiều URL (tức hororacle 1,74 triệu trang). App-tuvi: 438k slug `/la-so/*` tính bằng engine, noindex, GSC 0 nhấp — nên **giảm crawl** chứ không đầu tư lưu trữ.
7. Khuyến nghị làm theo thứ tự: (a) điều tra/chặn spike nghiem-chung; (b) rate-limit nốt ~38k/ngày la-so không gắn tên bot; (c) giữ Observability tắt; (d) *không* bật R2/Blob.
8. Nếu sau này vẫn muốn thử: canary **một** họ (`/la-so/*` bản vi, năm xem 2027) trên R2, đo FOT/FDT 1 tuần trước khi mở rộng.
9. Phần chưa đo được: Provisioned Memory/Request billing của riêng app-tuvi từ Billing API (không tách theo project); số tiền ở dưới là ước từ đơn giá × lượng đo.
10. Việc Henry cần quyết: xem mục 6.

## 1. Kiểm kê route công khai (app-tuvi)

| Nhóm | Số URL (× ngôn ngữ) | Render hiện tại | Nguồn | Đổi? | Tuần 01–07/12 (request · CPU · mem) |
|---|---|---|---|---|---|
| Công cụ `/app/*`, `/<tool>.html` (~90 file `public/*.html`, rewrite trong `next.config.mjs`) | ~90 | **Tĩnh** (public + rewrite), JS/CSS qua `?v=` | file | theo deploy | asset tĩnh: request nhỏ lẻ, 0 compute |
| `/la-so/<slug>` — `laso_public` (khách đã trả tiền) | 67 | `force-dynamic` + `s-maxage=86400` | Supabase | khi mua | trong cùng route bên dưới |
| `/la-so/<slug>` — `laso_pregen` | 1.443 | như trên | Supabase | không | — |
| `/la-so/<slug>` — lá số tính bằng engine (họ `{canchi}-{dd}-{mm}-{yyyy}-gio-…-2027`) | ~438k (+ biến thể năm → 301 rẻ) | `force-dynamic`, `s-maxage=31536000`, bản ≠ vi **noindex** | engine `public/tuvi-ansao-engine.js` + 3–6 truy vấn Supabase | chỉ khi đổi engine/khuôn | **459k request** · 14,6M ms CPU (4,05 h) · 63 GB-hr · FOT 10,7 GB · FDT out 6,8 GB |
| `/menh-kho/<năm>/<ngày>` | ~18.6k hub | `force-dynamic`, `s-maxage=1 năm` | engine | không | 7k request · 92k ms |
| `/tu-vi/*` (`seo_pages`, cron `viral-seo-pages`) | 8.958 | `force-dynamic` + `s-maxage` | Supabase | cron | không vào top-40 route |
| `/nghiem-chung/<slug>` + `/xac-dinh-gio-sinh/<slug>` | 3.392 hồ sơ (2.569 indexed) × 6 ngôn ngữ | `force-dynamic` (đọc header ngôn ngữ), `s-maxage` | `data/nghiem-chung/*` (32 MB, đọc bằng fs) | khi đổi engine | 7,8k request · 973k ms |
| `/api/v1/nghiem-chung/[slug]` | 3.392 | `force-dynamic`, `s-maxage=86400` | file | — | **347k request** · 3,5M ms · FDT out 2,6 GB |
| `/ngay-tot-i18n/<lang>/…` | nhiều (lịch ngày × 5 ngôn ngữ) | `revalidate=false` (ISR) | engine | năm | 90k request · 1,1M ms · FOT 0,9 GB |
| `/thu-vien/*`, `/tac-gia`, `/kim-lau`, `/van-han`, sitemap-* | vài trăm | ISR `revalidate` 1 h–7 ngày / `false` | Supabase | chậm | ISR write tổng **23 đơn vị** |
| `/c/<token>`, `/shared-chat/<id>`, `/mcp/[key]`, `/api/*` | — | động | Supabase | — | `/mcp/[key]` 5k request · 2,6M ms CPU (đáng chú ý, xem 4) |
| Ảnh share/poster/OG (`/api/portrait-image`…) | — | động | `portrait_cache` | — | không lớn |
| **Thư viện người nổi tiếng `celeb_births`** (290.682 dòng) | — | **không phục vụ ở app-tuvi** — nằm ở repo hororacle (`/[lang]/library/[slug]`) | | | (hororacle: 47k request/tuần trong ảnh chụp team) |

Ghi chú: ISR Writes ≈ 0 vì đã tuân thủ luật "KHÔNG dùng revalidate cho URL đuôi dài" (`/la-so`, `/luan-giai`, `/menh-kho`, `/thu-vien/[bst]/[slug]` đều có chú thích 36,75 USD). ISR chỉ còn ở nhóm vài trăm URL.

## 2. Khả thi dựng sẵn

| Loại | Dựng sẵn được? | Vì sao |
|---|---|---|
| `/la-so/*` tính bằng engine, bản vi | Được về kỹ thuật (nội dung công khai, xác định theo slug) | Không chứa dữ liệu khách |
| `/menh-kho/*`, `/ngay-tot/*`, công cụ tĩnh | Đã tĩnh/CDN 1 năm | Không đổi gì |
| `/la-so/<slug>` của `laso_public` (khách trả tiền) | **KHÔNG** | Nội dung luận giải đã mua; sửa/hoàn tiền/đổi `luan_giai_i18n` phải có hiệu lực ngay; file tĩnh công khai = lộ hàng trả phí khi xoá |
| `/nghiem-chung/*` | Có thể, nhưng phục vụ theo header ngôn ngữ (`force-dynamic` có chủ đích) | Dựng sẵn phải nhân URL theo ngôn ngữ |
| `/api/*`, `requireCredits`, `/c/<token>`, `/app/*` cá nhân hoá, `portrait_cache` | **BẮT BUỘC động** | Đường tiền, quyền sở hữu theo `lasoKey` |

Xung đột với luật repo nếu làm:
- *GET Supabase `cache:'no-store'`*: container dựng trang phải dùng cùng helper/luật này; dựng bằng build prod của Next sẽ chạy đúng route nên không vi phạm, nhưng **bản dựng sẵn đóng băng tại thời điểm dựng** — lệch với `laso_public` mới mua (route kiểm `laso_public` trước, dựng sẵn bỏ bước này ⇒ khách vừa mua vẫn thấy bản ISR cũ).
- *`SHAPE`/`portrait_cache`*: dựng sẵn là một cache THỨ HAI không có `SHAPE` ⇒ đổi cấu trúc payload mà quên dựng lại = trang cũ **mãi mãi** (đúng bẫy "cắn 2 lần"). Cần một khoá bản dựng + bộ dò `check:*` mới.
- *`public/*.js` minify lúc build + `?v=`*: file JS/CSS của trang dựng sẵn phải khớp bản deploy (assetPrefix/đẩy `_next/static` theo bản dựng như hororacle nói). Quên = trang mất định dạng.
- *i18n (`withLang`, `localeKeySuffix`)*: mỗi ngôn ngữ một file; la-so bản ≠ vi vốn noindex nên có thể bỏ.
- *Rate limit la-so / Googlebot*: rewrite sang R2 vẫn đi qua firewall Vercel ⇒ không hỏng; nhưng bot sẽ **nhận 200 nhanh hơn** → crawl nhiều hơn (tăng request/FDT!). Phải giữ luật chặn ShapBot/rate limit.
- Cách làm mới khi lá số/luận giải đổi: lá số tính bằng engine chỉ đổi khi đổi engine ⇒ dựng lại toàn bộ (438k trang ≈ 30 giờ ở 4 trang/giây/container, theo số hororacle nêu — chưa tự đo).

## 3. Phương án rẻ hơn (xếp theo $/công)

| # | Việc | Tiết kiệm/tháng (ước) | Công | Rủi ro |
|---|---|---|---|---|
| A | Điều tra + chặn/rate-limit nguồn spike `/api/v1/nghiem-chung/[slug]` (230k/21h, không gắn tên bot) | 0–20 USD | vài giờ (Firewall, không code) | thấp; cần xem IP/UA trước (log, không đoán) |
| B | Rate-limit/chặn nốt ~38k request/ngày còn lại của `/la-so/*` (không gắn tên bot; robots đã `Disallow: /la-so/`) | 3–6 USD (mem 3,2 + FOT 2 + CPU 1,2 ở mức hiện nay) | 1–2 giờ | thấp (luật "Rate limit la-so" đã có, siết thêm) |
| C | Hạ `maxDuration` la-so 30 s → 10 s + giữ `SB_TIMEOUT_MS`: giảm GB-hr khi Supabase treo (bộ nhớ vẫn ~10 GB-hr/ngày dù request giảm một nửa) | 1–2 USD | 1 dòng + kiểm thử | trung bình (cắt engine chậm lần đầu) |
| D | Giữ ISR `revalidate` dài/`generateStaticParams` — **không áp dụng**: đã bỏ ISR đuôi dài | 0 | — | — |
| E | Dựng sẵn riêng `/la-so/*` bản vi → R2 | 3–6 USD (gộp với B thì chỉ còn ≤ 2–3) | 2–4 tuần + bộ dò | cao (xem 5) |
| F | Dựng sẵn toàn bộ như hororacle | ≤ 6 USD | > 1 tháng | rất cao |

**Chọn: A rồi B.** Tổng tiềm năng 3–26 USD/tháng với vài giờ, không đụng code đường tiền.

## 4. Ước tính chi phí

Đo thực (01/12 14:00 → 07/12 21:00, project `prj_elfYFfsun0GifVU3EX4KhS8mNFYF`): request ≈ 1,24M (la-so 459k, nghiem-chung API 347k, ngay-tot-i18n 90k, còn lại asset/shell); Active CPU 23,7M ms = 6,6 h; la-so provisioned 63 GB-hr (tổng ≈ 72); FOT ≈ 12,3 GB (la-so 10,7); FDT out ≈ 10,9 GB; ISR write 23 đơn vị.

| Dòng (app-tuvi) | Đơn giá dùng (iad1 – mức thấp nhất, trang regional-pricing 08/12) | Hiện tại/tháng (run-rate sau chặn ShapBot) | Ghi chú |
|---|---|---|---|
| ISR Writes | 4 USD/triệu | ~0 | 23 đơn vị |
| Active CPU | 0,128 USD/giờ | 2–4 | tuần đo 0,84 USD, nửa tuần sau chặn còn ~½ |
| Provisioned Memory | 0,0106 USD/GB-hr | 4–6 | ~11 GB-hr/ngày, **không giảm** theo request |
| Fast Origin Transfer | 0,06 USD/GB | 2–3 | khoảng 1,3 GB/ngày |
| CDN Requests + FDT | 2 USD/triệu · 0,15 USD/GB (có thể nằm trong credit/flat-rate của team) | 5–15 | không tách được từ Billing API; từ tổng dòng team 0,4–0,5 USD/ngày suy ra đơn giá hiệu dụng thấp hơn niêm yết |
| **Tổng** | | **≈ 13–28** | khớp "~30/chu kỳ" nếu cộng giai đoạn ShapBot |

Kho lưu trữ nếu vẫn làm (tự tra giá 08/12/2026; ~15 KB/trang nén ⇒ 438k trang ≈ 6,6 GB, 438k lần ghi):

| Kho | Một lần | Hằng tháng | Nguồn |
|---|---|---|---|
| Cloudflare R2 | 438k Class A trong 1 triệu miễn phí ⇒ 0 USD | 6,6 GB < 10 GB miễn phí ⇒ 0 USD; egress 0 | developers.cloudflare.com/r2/pricing (08/12) |
| Vercel Blob | ≈ 2 USD (4,5 USD/triệu advanced op) | ≈ 0,15 USD + đọc MISS 0,35 USD/triệu + Blob Data Transfer 0,05 USD/GB (+ FOT/CDN request tính riêng) | vercel.com/docs/vercel-blob/usage-and-pricing + regional-pricing |
| Supabase Storage (Pro) | 0 (Pro có 100 GB lưu, 250 GB egress, cached egress 250 GB) | 0 | supabase.com/pricing (08/12; trang không nêu phí theo request) |

Chi phí dựng lại: chủ yếu giờ máy container, **không có số tự đo** — lấy 4 trang/giây/container từ ghi chú hororacle (chưa kiểm), 438k trang ≈ 30 giờ/container. Tiết kiệm sau thay đổi (E): CPU+mem+FOT của la-so ≈ 5–8 USD/tháng *trước* chặn bot, ≈ **3–6 USD sau khi rate-limit ở mức hiện nay**; request/FDT không đổi (rewrite vẫn qua Vercel). Độ tin cậy: thấp–vừa (mẫu 6 ngày, đơn giá niêm yết, không tách được hoá đơn thật).

**Nói thẳng:** app-tuvi vốn đã rẻ (~13–28 USD/tháng, đã giảm thêm sau khi chặn ShapBot). Dựng sẵn sinh ra để cứu 175–870 USD ISR của 1,74 triệu trang hororacle; ở đây ISR đã ≈ 0.

## 5. Rủi ro
- **Đường tiền/đăng nhập:** nếu rewrite quy tắc mới đặt sai thứ tự trước `/la-so/:slug` thì `laso_public` (trang đã trả tiền) bị file tĩnh cũ che. Hợp đồng "Chốt thanh toán trước", "slug bắt đầu bằng `tool_id`" không liên quan trực tiếp nhưng deploy cùng lúc nhiều worker (composer luận giải, kho hồ sơ, `/app/luan-giai-tuvi`) đều chạm `next.config.mjs` ⇒ xung đột rewrite.
- **Lộ nội dung trả phí:** kho công khai (R2 public/`r2.dev`) mà để lẫn `laso_public` hay `luan_giai` ⇒ link đoán được/được index. Chỉ dựng nhóm slug theo mẫu engine, tuyệt đối không từ `laso_public`.
- **Lệch dữ liệu:** bản đóng băng vs `laso_public` mới mua; đổi engine mà không dựng lại; thiếu `SHAPE`-tương-đương.
- **SEO:** la-so vi đang `noindex,follow`; phục vụ nhanh hơn có thể kéo crawl tăng. Googlebot hầu như không cào (10 request/tuần).
- **Deploy các worker khác:** thêm `assetPrefix`/rewrite đổi cấu hình dùng chung toàn app ⇒ ảnh hưởng mọi nhánh đang mở.

## 6. Khuyến nghị
**Không làm (E/F). Làm A + B.** Thứ tự: A (xem log/Firewall nguồn spike nghiem-chung) → B (siết rate limit `/la-so/*` cho client không gắn tên bot) → đo lại 7 ngày → mới cân nhắc C.

Cần Henry quyết:
1. Cho phép Firewall: rate-limit/chặn nguồn spike `/api/v1/nghiem-chung/[slug]` (sau khi xem IP/UA) — đây là việc cần cấu hình Vercel, tôi không làm trong phiên đánh giá.
2. Có muốn bỏ hẳn phần crawl vô ích của 438k slug `/la-so/*` (noindex, 0 nhấp GSC) bằng cách bỏ link hub `/menh-kho/…` → la-so hay không? Đây là quyết định SEO.
3. Giữ hororacle làm nơi thử dựng sẵn; app-tuvi chỉ nhận kết quả đo, không cần đồng bộ cơ chế.

*Phương pháp & hạn chế:* filter `project_id`, nhóm theo `route`; dữ liệu app-tuvi chỉ có từ 01/12 14:00 UTC (trước đó trống); ngày 07/12 chưa đủ 24 h. Billing API không tách theo project nên mọi số tiền là ước = lượng đo × đơn giá niêm yết thấp nhất iad1 (chưa xác nhận region chạy thật; đơn giá FOT/FDT có thể cao hơn tới 7×). Supabase chỉ SELECT.
