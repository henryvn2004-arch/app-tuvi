# Nhật ký phát triển — mục lục

669 mục ghi chép từng PR, tách khỏi `CLAUDE.md` để nó thôi ngốn ~350k token mỗi lượt.

**Bảy file dưới đây KHÔNG được nạp tự động.** Cần thì tra:

```bash
grep -n 'từ khoá' docs/nhat-ky/*.md          # tìm mục
grep -n '^## ' docs/nhat-ky/2026-08.md       # liệt kê tiêu đề
sed -n '120,190p' docs/nhat-ky/2026-08.md    # đọc đúng đoạn, đừng cat cả file
```

| file | số mục | dung lượng |
|---|---:|---:|
| `2026-12.md` | 38 | 116666 B |
| `2026-11.md` | 88 | 303,311 B |
| `2026-10.md` | 16 | 39,635 B |
| `2026-09.md` | 360 | 1,241,867 B |
| `2026-08.md` | 148 | 1,024,027 B |
| `2026-07.md` | 12 | 154,531 B |
| `track-cu.md` | 5 | 89,354 B |

Luật rút ra từ các mục này đã được cô đọng lên `CLAUDE.md`. Ở đây giữ phần *vì sao*,
*đo ra sao*, *bẫy nào đã vấp* — thứ chỉ cần khi đụng đúng vùng đó.

---

## Danh sách

| # | tháng | file | mục |
|---:|---|---|---|
| 1 | 2026-12 | `2026-12.md` | 🔒 Khoá ghi số dư Lượng từ client + bịt đọc/xoá đăng ký push của khách vô danh |
| 1 | 2026-12 | `2026-12.md` | 📖 Luận Giải Tử Vi: khung đọc PDF giống hororacle, 23 chương thật dưới lớp mờ |
| 1 | 2026-12 | `2026-12.md` | 🏢 Pháp nhân Kira Tech (địa chỉ, MST, luật VN) + chữ thanh toán PayPal; Dodo từ chối, #1361 không merge |
| 1 | 2026-12 | `2026-12.md` | ⏏️ Tắt Chu Trình Cuộc Đời: `/app/chu-trinh-cuoc-doi` chuyển về bản luận 23 chương, bỏ mục sidebar, `tool_pricing.enabled=false` sau deploy |
| 1 | 2026-12 | `2026-12.md` | 🏠 Trang chủ còn một sản phẩm (bỏ thẻ Chu Trình, mô tả đúng 23 phần composer) · header bảo mật HSTS/nosniff/XFO/Referrer/COOP trừ `/embed/*` |
| 1 | 2026-12 | `2026-12.md` | 🔌 /mcp vẫn timeout sau vá 16/12 (331 lần/23h, một key) → cắt cứng mọi request ở 55s (listen 50s), log method khi cắt |
| 1 | 2026-12 | `2026-12.md` | 💳 Dodo Payments (merchant of record): bán từng bản luận giải bằng USD, webhook ghi hai dòng sổ tổng 0, công tắc `billing.dodo_enabled` |
| 1 | 2026-12 | `2026-12.md` | 🛍️ Chế độ bán bản luận giải (Gumroad-ready): cần gạt `storefront.reading_mode`/`chat_enabled`, ẩn Hỏi Thầy + Lượng khỏi khách, chặn chat server, paywall nói "trả $X một lần" |
| 1 | 2026-12 | `2026-12.md` | 🧭 QC 17/12: câu hỏi cũ chỉ gửi lại đúng trang · lá số nhớ không đè ngữ cảnh trang · thầy chọn theo câu hỏi thắng thầy công cụ · lưới 12 cung co vừa · FAB trượt khi cuộn · mỗi lúc một lớp nổi · thanh ngôn ngữ đúng trang · trang người cùng ngày sinh dẫn vào hồ sơ trong site |
| 1 | 2026-12 | `2026-12.md` | 👤 Menu tài khoản: khách ẩn danh thấy "Đăng nhập", bỏ "Đăng xuất"; "Lưu tài khoản" → "Đăng ký"; kiểm paywall Luận Giải: `/la-so/<slug>` SSR toàn văn 24 phần (chưa sửa, cần quyết định) |
| 1 | 2026-12 | `2026-12.md` | 🧮 Một sản phẩm một con số: Luận Giải Tử Vi = 23 chương / Lá Số = 13 phần, quà đăng ký ở tường hết Lượng, số liệu kho, năm xem (chưa đổi, chờ Henry) |
| 1 | 2026-12 | `2026-12.md` | 💬 Hỏi Thầy: chặn trước khi gửi khi hết lượt thử, modal đăng ký hết hứa suông, bỏ lời chào "bản xem trước đã xong", rail chạy được trên Luận Giải Tử Vi |
| 1 | 2026-12 | `2026-12.md` | 🆓 Luận Giải Tử Vi: lá số 12 cung miễn phí ngay khi lập (engine client, 0 gọi server), người đã mua mở thẳng, chỉ 23 chương qua `requireCredits` |
| 1 | 2026-12 | `2026-12.md` | 🩺 Vá theo QC 16/12: /mcp timeout = luồng `subscriptions/listen` treo (abort 50s) · Mệnh Khố 2011–2026 hết 404 · "còn thiếu" khớp số nạp lẻ · ẩn dòng QR khi rail VNĐ tắt · Zalo làm nóng ảnh + thử lại · 404 tiếng Việt |
| 1 | 2026-12 | `2026-12.md` | 🗺️ Sitemap kho: tệp phần 2 dùng đường dẫn sạch `/sitemap-<mục>-<p>.xml` (GSC từ chối nộp tay `?p=`), rewrite về `?p=`, `duongTepSitemap` một nguồn, phép thử + red-team |
| 1 | 2026-12 | `2026-12.md` | 🏷️ Luận Giải Tử Vi: thêm dòng "lá số đã mua, mở lại không tính thêm" dưới ô giá (thử thật: mở lại không trừ lần hai, nhưng nút vẫn ghi "Tốn 190 Lượng" dễ hiểu nhầm) |
| 1 | 2026-12 | `2026-12.md` | 📄 Luận Giải Tử Vi: PDF + gửi PDF qua email cho người ĐÃ MUA (soạn lại bằng composer, `hasAnySlugAccess` chính xác, không trừ tiền; email công tắc `luan_giai_tuvi.email_pdf` mặc định TẮT, chống trùng theo user+slug); `renderLuanGiaiPdf` thêm `title?`; `next.config` đóng font+composer cho 2 route mới |
| 1 | 2026-12 | `2026-12.md` | 🧾 Luận Giải Tử Vi trả nợ #1335: handler tách `lib/composer/luan-giai-tuvi-handler.ts` (tiêm `compose`/công tắc) + test nhánh thiếu khối·chương rỗng·ném lỗi ⇒ ẩn+hoàn; công tắc `luan_giai.composer=off` ⇒ 503+hoàn; hook tông KHÔNG làm được (composer không phát nhãn); icon đã có, avatar chờ Henry |
| 1 | 2026-12 | `2026-12.md` | 📡 IndexNow: cờ `kho.trang` BẬT ⇒ đường dịch bỏ URL `/<locale>/nghiem-chung·xac-dinh-gio-sinh` (308 về bản vi); TẮT giữ như cũ; `check:khoindexnow` thêm phép thử bật/tắt |
| 1 | 2026-12 | `2026-12.md` | 🔎 Hub kho: lọc NGHỀ (30 nhóm) + NƯỚC (40) `?nghe=&nuoc=` kết hợp `?q`/`?trang`, HTML thuần; lọc ⇒ noindex + canonical về hub gốc, sitemap không đổi; `hub.tsv.gz` +2 cột + `loc.json` (`dung-loc.mjs`, chỉ SELECT); đo ≤7 ms, +11 MB heap |
| 1 | 2026-12 | `2026-12.md` | 🕐 Thư viện người nổi tiếng: bảng 12 canh giờ cho hạng `doan` (engine `xacDinhGio` trên sự kiện đã lưu; giờ chọn = `gio_idx`, lệch ⇒ ẩn; đo thật 80% hiện) + hộp "Hỏi Thầy" cuối trang (chỉ link `/app` + `/app/luan-giai-tuvi`, không LLM/giá) |
| 1 | 2026-12 | `2026-12.md` | 🧹 Dọn CTA phụ `/app/luan-giai` → `/app/luan-giai-tuvi` (tools/*.html, conversion.js, handoff, email cross-sell, la-so/[slug]…); GIỮ combo `laso`, nghiem-chung, đích Ads, link chia sẻ |
| 1 | 2026-12 | `2026-12.md` | 📡 IndexNow cho kho người nổi tiếng: nhánh trong cron `indexnow` đọc `hub.tsv.gz` (86.294 URL index=1), đợt 3.000/ngày, sổ `k1`, công tắc `indexnow.kho` mặc định TẮT + chờ cờ `kho.trang`; `check:khoindexnow` |
| 1 | 2026-12 | `2026-12.md` | 🔀 Chuyển vị trí nổi bật `/app/luan-giai` → `/app/luan-giai-tuvi` (trang chủ, sidebar, footer, home, Ads `/xem/luan-giai`); tool `laso` cũ giữ nguyên; trang mới thêm khối điền sẵn lá số; thanh giá shell đọc giá tool mới; CTA còn lại ghi nợ |
| 1 | 2026-12 | `2026-12.md` | 📜 Trang MỚI Luận Giải Tử Vi `/app/luan-giai-tuvi` (tool `luan-giai-tuvi`): 23 chương từ composer, thanh toán chốt TRƯỚC ghép (slug = sha256 lá số, `hasAnySlugAccess` chính xác — không dùng đường lùi 20 phút), thiếu khối ⇒ ẩn + hoàn Lượng; migration `enabled=false` |
| 1 | 2026-12 | `2026-12.md` | 📚 Thư viện người nổi tiếng: THIẾT KẾ (chưa mã) — dữ liệu 78 MB → bảng `kho_ho_so`, giữ `asRecorded`/lịch vn (lệch 2.243 người nếu đổi), slug `<tên>-q<qid>` + 5.800 redirect, API v1 giữ sống; `docs/luat/thu-vien-nguoi-noi-tieng.md` |
| 1 | 2026-12 | `2026-12.md` | 🧩 Pha B: Luận Giải phần 1-23 ghép rule-based từ hororacle (0 token; cổng khớp lá số, kill-switch `luan_giai.composer`); bẫy `Pchip` rò global làm kết quả phụ thuộc tiến trình; `check:composer` |
| 1 | 2026-12 | `2026-12.md` | 🏠 Pha C: trang chủ chỉ bán Luận Giải + Chu Trình, công cụ gom một mục, sidebar, gỡ chữ "miễn phí/dùng thử" (khoá i18n đổi tên, 4 ngôn ngữ) |
| 1 | 2026-12 | `2026-12.md` | 🔍 Pha B: kiểm toán đã tắt hết (không còn lịch LLM, pg_cron rỗng), `providerOrder` mặc định → anthropic |
| 1 | 2026-12 | `2026-12.md` | ✂️ Pha A: `preview.enabled` (mặc định TẮT), gỡ lịch `cmo-digest`, provider mặc định → anthropic; `viral.free_gen_*` chỉ là trần, không phải nguồn free |
| 1 | 2026-12 | `2026-12.md` | 📥 Kho giờ sinh ADB: import THẬT (+13.119 dòng, 5.489 thêm giờ, 4 đổi giờ, kho 285.902), ghép theo tiêu đề enwiki + ngày trùng khít, `--adb-only`; nợ 9.364 link wiki ngôn ngữ khác |
| 1 | 2026-12 | `2026-12.md` | 🌏 Nơi sinh SG/MY/TH/ID → lịch âm `cn` (`LICH_THEO_NUOC`); vn≠cn 2.037 ngày/1900–2100; ⚠️ TH/Jakarta giờ chi lệch +1h so với đồng hồ |
| 1 | 2026-12 | `2026-12.md` | 🀄 Đà La đắc Tuất (286/3.000 lá: nam Nhâm + nam Tân) · `matchVanHanData` siết theo `saoPhuTro` (2.690/24.000 đại vận bớt khớp, "chết chém" 439→8) + ghi lại 17 mục Hóa chết · khử trùng Phu Thê 289=306 |
| 1 | 2026-12 | `2026-12.md` | 📥 Kho giờ sinh ADB: dừng 2 cron sinh hồ sơ bằng LLM; import nhận mọi rating (T2 chỉ AA/A), ghép tên tốt hơn (AA/A 14.910→17.717, tất cả 20.522); vá `t_unknown` + múi giờ `m…` + `stmerid` lặp (339 offset sai) |
| 1 | 2026-12 | `2026-12.md` | ✂️ Nghiệm Chứng: bỏ 2.248 dòng bản mệnh mất câu engine sau #1320 (tỷ lệ gộp 77,1→75,3%), 612 hồ sơ giữ index qua `indexed.txt`; nợ 12.019 câu Thiên Di mới chưa chấm |
| 1 | 2026-12 | `2026-12.md` | 🔢 Nghiệm Chứng: văn trỏ số engine bằng mã `{DV4.diem}` (56.873 số / 3.180 hồ sơ, 23.678 lệch engine mới), `check:ncso` khoá cóc 616 nợ; báo 4.000 dòng đổi hạng + 2.262 `laSoRef` chết sau #1320 |
| 1 | 2026-12 | `2026-12.md` | 🀄 Cách cục: 61 mục nhãn Nô Bộc thật ra chương Thiên Di → đổi nhãn (JSON + `CACH_CUC_DATA`), khử 5 mục trùng (965→960, 748→743), số chốt i18n + bản dịch mồ côi |
| 1 | 2026-12 | `2026-12.md` | 🀄 Nhân Hoà đại vận: xếp BỘ chính tinh theo đặc tả (cung + 2 tam hợp, nhóm đông sao nhất, bỏ xung chiếu) thay `getBoSao(tuChinhStars)`; SPT 1,5%→25% lá, 42% đại vận đổi điểm (đặc tả vs cũ); JS + TS; không bump SHAPE |
| 1 | 2026-12 | `2026-12.md` | 🔌 API JSON `/api/v1/nghiem-chung/[slug]` (`lib/nghiem-chung/du-lieu.ts`): số tử vi + biên tập cho Hororacle đọc lại, cùng hàm engine với trang; không chép engine sang site khác |
| 1 | 2026-12 | `2026-12.md` | 🤖 ShapBot 75% request: điều tra, robots.txt riêng + Crawl-delay, `memo` 4 khối trang trí `/la-so/` ISR (6→2 lượt Supabase); CDN không cứu được đuôi dài URL duy nhất |
| 1 | 2026-11 | `2026-11.md` | 🏠 Trang chủ `/`: lưới công cụ lên màn đầu, mọi thẻ → `/app/<tên>`, "Tất cả công cụ" → `/app/cong-cu`; ô Hỏi Thầy hạ xuống dưới; bỏ khối công cụ trùng; bẫy `.tool-card span` đè màu icon |
| 1 | 2026-11 | `2026-11.md` | 🔌 Thanh Tướng Pro "bấm không chạy" trên iPhone: gốc là soft-nav (`_leftPage` bật ngay khi vào trang + overlay ở `<body>` bị mất); thêm nút Tải PDF ở cuối kết quả cho cả hai tool; ba bẫy soft-nav ở `luat/bay.md` |
| 1 | 2026-11 | `2026-11.md` | 🎤 Thanh Tướng Pro: màn hình thu âm (overlay + chữ karaoke), lỗi micro tiếng Việt (NotFound/NotAllowed/NotReadable), đường dự phòng MediaRecorder khi ScriptProcessor không chạy; bản thường cùng cách báo lỗi micro |
| 1 | 2026-11 | `2026-11.md` | 🍎 Thanh Tướng Pro treo trên iPhone: `AudioContext` tạo ngoài cú chạm ⇒ `resume()` không xong; `unlockAudio()` đồng bộ + trần chờ 1,5s có báo lỗi; Chromium không lộ lỗi này (bẫy ở `luat/bay.md`) |
| 1 | 2026-11 | `2026-11.md` | 🎙️ Thanh Tướng Pro + Thanh Tướng: thêm Tên + Liên hệ, khối hồ sơ + chỉ số đo trong kết quả, nút Tải PDF (`Shell.printNow`); tên/liên hệ không vào prompt/chia sẻ/lịch sử; bản thường khoá nút Thu Âm tới khi nhập đủ |
| 1 | 2026-11 | `2026-11.md` | 🕸️ `/la-so/*` tính tại chỗ: `noindex, nofollow` + `rel="nofollow"` ở khối "Xem thêm lá số liên quan" (`NOINDEX_NOFOLLOW`); gom bot bò đồ thị ~587K trang; pregen và trang chia sẻ giữ nguyên |
| 1 | 2026-11 | `2026-11.md` | 🔒 Khoá 3 route công khai tốn tiền — bỏ `/api/embed` (không xác thực, ghi `tuvi_docs`), giới hạn tốc độ `/api/tubinh` 30/phút + `/api/search` 60/phút theo IP (`checkRouteRate`, 429 + `Retry-After`); bộ đếm trong RAM từng instance |
| 1 | 2026-11 | `2026-11.md` | 👶 W36 — Đặt Tên Con theo văn hoá từng nước: prompt `TEN_THEO_NUOC` 5 nước (vi byte-giống) · văn mẫu 5 nước viết tay · bí danh glossary "Lò Trung Hỏa"/"Kim Bạc Kim" (glossary.js?v=6 · tuvi-paywall.js?v=50 · shell.js?v=163) |
| 1 | 2026-11 | `2026-11.md` | 🗣️ W37 — Giọng en hiện đại cho `cach-cuc` + `to-hop`: 146/2.217 mục sửa (benefactor→helpful supporter, concubine→secondary partner, lewd/wanton→unrestrained…), bảng đủ ở `docs/i18n/en-giong-2026-11.md` |
| 1 | 2026-11 | `2026-11.md` | 🧾 Lịch sử Lượng dựng lại theo mẫu Credit history — 3 thẻ số, 3 tab, lọc thời gian/tính năng, xuất CSV, "Số dư sau" suy ngược từ số dư hiện tại; lọc/đếm/cắt trang ở server (`count=exact`), bản tóm tắt ≤5000 dòng cho cột số dư/tab tính năng; account-core.js?v=18 |
| 1 | 2026-11 | `2026-11.md` | 🔧 Script sinh văn mẫu chạy lại: `npm run gen:simple-samples` qua `ts-alias-hooks.mjs` (bỏ `npx tsx` ngoài lockfile), thêm `--dry` |
| 1 | 2026-11 | `2026-11.md` | 🎭 W32A-7 — Văn mẫu Chọn Ngày Tốt 5 nước + bản vi viết lại theo trụ tháng tiết khí (Mậu Tuất → Kỷ Hợi, sau W35); script sinh mẫu vi lỗi ESM ghi treo |
| 1 | 2026-11 | `2026-11.md` | 📆 W35b — Chọn Ngày Tốt: thẻ "Năm" theo năm tiết (Lập Xuân) — `nhanTruNam` gom đoạn trụ tháng theo `namCanChi` engine; tháng 1 năm trước, tháng 2 hai đoạn; route tự tính; check:tietkhi +2.803 phép |
| 1 | 2026-11 | `2026-11.md` | 📆 W35 — Chọn Ngày Tốt: trụ tháng theo TIẾT (engine `truThangTheoNgay`/`truThangTrongThangDuong` đọc bảng tiết khí; ngày chứa giao tiết = tháng mới; route tự tính; tubinh-ansao-engine.js?v=7; check:tietkhi mục 7 đối chứng HKO) |
| 1 | 2026-11 | `2026-11.md` | ✍️ W34f — Khối "Vận riêng" ≠vi: một cặp ngoặc, đóng câu, sửa khoá nối; soát `cach-cuc`/`to-hop` (không sửa mục nào; vi byte-giống) |
| 1 | 2026-11 | `2026-11.md` | 🖼️ W34e — Poster "Hôm nay" theo ngôn ngữ (`ma` việc · `gio.<sao>` · 10 khoá `js.home.po-*` · poster.js?v=6 · shell.js?v=162; vi byte-giống) |
| 1 | 2026-11 | `2026-11.md` | 🎭 W32A-6 — Văn mẫu THEO NƯỚC lô 4: nút "Xem bản mẫu" Chọn Ngày Tốt + Đặt Tên DN mở 5 nước (`hasLocaleSample`); sửa nút cũ luôn hiện ở /<locale>/ và mở văn Việt; `dat-ten-con` vi-only có chủ đích |
| 1 | 2026-11 | `2026-11.md` | 📅 W34c — Thẻ "Hôm nay": văn engine `van-ngay.ts` theo ngôn ngữ (ns `van-ngay` 31 mục · `danhGia.ma` additive · khuôn `NHAN_VAN`; vi byte-giống 400 ngày) |
| 1 | 2026-11 | `2026-11.md` | 🧮 W34b — Nạp Âm: bảng chữ theo hành + khuôn UI + con giáp (ns `nap-am` 56 mục · nap-am.js?v=4 · shell.js?v=160; vi byte-giống 1895–2105) |
| 1 | 2026-11 | `2026-11.md` | 🧒 W34d — Hướng Nghiệp Trẻ phần dư: `vi[]` · chất người · chất không đòi hỏi · tên kiểu theo ngôn ngữ (mã `viMa`/`ma` additive, nối ns day-con-assess + cong-so; BUMP SHAPE 6→7; vi byte-giống 300 hồ sơ) |
| 1 | 2026-11 | `2026-11.md` | 🎭 W32A-5 — Văn mẫu mờ THEO NƯỚC lô 3 (Dạy Con · Hướng Nghiệp Sớm · Người Khác): bộ dò 0d + zh-cn đi sâu vào trường lồng (trước đó `String(mảng)` làm bộ dò đỏ oan và mù phần bên trong), nhân vật `con` |
| 1 | 2026-11 | `2026-11.md` | 🎭 W32A-4 — Văn mẫu mờ THEO NƯỚC lô 2 (Chân Dung Tiền Kiếp · Vợ Chồng · Duyên Nợ): engine server qua `sample-locale-portrait.ts`, tên tiền kiếp theo ns `past-life-ten`, `banDoi` cho 2 lá số |
| 1 | 2026-11 | `2026-11.md` | 🎭 W32A-3 — Văn mẫu mờ THEO NƯỚC lô 1 (Luận Giải · Chu Trình · Vận Hạn): nhân vật hư cấu ja/ko/zh-tw/zh-cn/en, số liệu engine thật (`sample-locale-data.mjs`), `/samples/<locale>/` + `loadSampleJson` rơi về vi, check:i18n 0d |
| 1 | 2026-11 | `2026-11.md` | 🔮 W32A-2 — Vận Hạn 12 Tháng: tổ hợp sao cung hạn theo ngôn ngữ (ns `to-hop` 746 mục từ `cach_cuc_all.json`, khoá fnv, tóm tắt tra `cach-cuc` trước; enginema canh trọn 643 combo) |
| 1 | 2026-11 | `2026-11.md` | 📜 W32A — Họ Luận Giải: khối tính toán + nhãn 3 trang theo ngôn ngữ (ns `js.lgcore` 91, i18n-long `dv-rules` 183 câu luật đại vận khoá fnv; SERVER_BOUND `tuvi-laso-format`/`hook-facts`; `phanLabelsT`; vi byte-giống đo bằng bản cũ nạp cạnh) |
| 1 | 2026-11 | `2026-11.md` | 📅 W33b — Route SSR `/ngay-tot` có cơ chế dịch 6 ngôn ngữ: cây nội bộ `app/ngay-tot-i18n/[locale]` (ISR, vi không đổi) · `LOCALIZED_SSR` · khung `ssr-ngay-tot.*` + ns `ngay-tot` 86 mục + glossary · engine `LY_DO`/`reasonsMa` additive (62.100 điểm hash giống) · vi 55/55 byte-giống · sitemap ×6 |
| 1 | 2026-11 | `2026-11.md` | 🌐 W33a — `/<locale>/la-so/<slug>`: route SSR lá số tự quản (`'/la-so/'`), khung `ssr.laso.*` + glossary + luận `laso_public_i18n`; index/hreflang/sitemap theo TỪNG bản ghi, chưa dịch/pregen/ISR noindex; `renderLocalized` cờ `selfComplete`; vi byte-giống (+hreflang) |
| 1 | 2026-11 | `2026-11.md` | 🧭 W31b — 14 route SSR chỉ tiếng Việt: `I18n.href` giữ bản vi (`lib/i18n/vi-only.mjs` + bản sao trong `i18n.js`, check:i18n 5b) · `testimonials.js` tắt ở ≠vi |
| 1 | 2026-11 | `2026-11.md` | 💬 Bảng giá: nhãn/mô tả `rail-message` (ghi chú nội bộ hiện cho khách, "Luận Đường") → "Hỏi Thầy", khoá `js.tool-desc.rail-message` + dịch, DB prod đã UPDATE |
| 1 | 2026-11 | `2026-11.md` | 🔎 W31 — Rà soát i18n đợt 7: 95 trang × 5 ngôn ngữ × desktop/mobile (chạy form, engine thật); 2.610 → 2.306 chuỗi Việt; DB_NS `nhom`, thẻ Hôm nay, Hỏi Thầy, PWA, trang nạp; lô A–F ở `docs/i18n/audit-2026-11.md` |
| 1 | 2026-11 | `2026-11.md` | ✏️ Sửa 2 lỗi gõ còn lại trong câu engine (Kỵ→Tỵ xung chiếu · tự tối→tự ải), dịch lại 3 câu, engine `?v=3` |
| 1 | 2026-11 | `2026-11.md` | 🧿 W30f-9 — Rail Chân Dung/Duyên Nợ Tiền Kiếp: tên + danh xưng đã dịch vào USER message (`runAgent` `wrapNhanVat` + `khoiTenTheoNgonNgu(…,'rail')`; system giữ tên Việt; tracing `/api/v1/chat`; vi byte-giống) |
| 1 | 2026-11 | `2026-11.md` | 🧿 W30f-8 — Chân Dung / Duyên Nợ Tiền Kiếp: tên nhân vật + danh xưng nghề theo ngôn ngữ (mã additive `characterMa`/`titleMa`/`tenMa`, BUMP `SHAPE` 5→6, ns `past-life-ten` 522; prompt truyện nhận tên đã dịch qua `long-server.ts`; sửa câu sai của W30f-7; `cacheshape` không thấy `pastLifeMeta`) |
| 1 | 2026-11 | `2026-11.md` | ✏️ Sửa 4 lỗi gõ trong câu engine lá số (Quý · sáng suốt · bất lợi · tai nạn về) + engine `?v=2` ở 19 trang; khoá dịch `cach-cuc` chuyển theo |
| 1 | 2026-11 | `2026-11.md` | 🧿 W30f-7 — Chân Dung Tiền Kiếp: era · bậc · chức phận · trích dẫn theo ngôn ngữ, KHÔNG đổi `portrait_cache` (khoá suy từ `era.id`/`star`/`tier`; helper `past-life-t.js`; ns `past-life` +10); danh xưng nghề không hiện, tên nhân vật cần bump `SHAPE` — chờ quyết định |
| 1 | 2026-11 | `2026-11.md` | 🀄 W30f-6 — `ls.cachCuc[]` (cách cục có tên: 217 mục, 3 mẫu có biến) cùng ns `cach-cuc` (1.471 mục) · gắn `TuviCachCuc` vào Chân Dung Vợ Chồng · Luận Giải lõi · khoản chấm Công Sở · `check:enginema` +752 câu thật; past-life danh xưng/tên/era chờ quyết định bump `SHAPE` |
| 1 | 2026-11 | `2026-11.md` | 🀄 W30f-5 — `cachCucTungCung` (engine lõi, KHÔNG sửa) 5 ngôn ngữ: ns `cach-cuc` 1.254 mục (383 câu `out.push` + bảng `CACH_CUC_DATA` 725 câu + 138 tên sao tắt + 8 mẫu Tuần/Triệt) · khoá = fnv của câu Việt · `cach-cuc.js` dùng chung 4 trang · `check:enginema` chạy engine thật 23.512 lượt |
| 1 | 2026-11 | `2026-11.md` | 💼 W30f-3/4 — Công Sở: chức phận cổ (`past-life.ts` ns `past-life` 342 mục · mã `ma` additive · khuôn `dungMau`) · tầng nhánh nghề (`nghe-nghiep.ts` ns `nghe-nghiep` 292 mục) · `check:enginema` +golden 107 lá số dựng từ engine cũ |
| 1 | 2026-11 | `2026-11.md` | 🌠 W30f-1/2 — `starT()` dùng chung → `tools-shared/star-label.js` (cong-so · day-con · hntre · nguoi-khac) · Giờ Sinh: nhãn đáp án theo sao 5 ngôn ngữ (ns `giosinh-sao` 127 mục · mã `o.sao` gộp vào cơ chế `{k,v}` của lô E · `check-gio-sinh-tuoi` so nhãn dựng ở client với engine thật 485 mục) |
| 1 | 2026-11 | `2026-11.md` | 🧭 W30e — Lục Nhâm · Giờ Sinh · Người Khác: văn engine theo ngôn ngữ (ns `lucnham` 115 · `giosinh` 60 · `nguoikhac` 24); KHUÔN `{x}` engine dựng chữ Việt bằng chính bảng + mã `{k,v}` lồng; vá glossary nguyệt tướng/can ngày/nhãn sao có độ sáng |
| 1 | 2026-11 | `2026-11.md` | 🧒 W30d — Văn engine kết quả lô D: Dạy Con (5 trục · 8 chất) · Duyên Nợ Tiền Kiếp · Sổ Nhân Mạch × 4 ngôn ngữ (i18n-long `day-con-assess` 124 · `duyen-no` 37 · `nhan-mach` 6); mã tra additive, KHÔNG bump SHAPE; bộ dò mới `check:enginema` + golden từ engine cũ |
| 1 | 2026-11 | `2026-11.md` | 🧒 W30a — Văn engine `huong-nghiep-tre.ts` theo ngôn ngữ (ns `hntre`, 305 mục × ja/ko/zh-tw/en + zh-cn OpenCC): thêm `ma` (matDoc · khongDoiHoi), đọc bảng TS bằng AST, vi byte-giống 10/10, red-team 8+5 đỏ; còn Việt: `kieu` (lô B) · `vi`/`chatNguoi` (lô D) |
| 1 | 2026-11 | `2026-11.md` | 💼 W30b — Văn engine server lô B: `cong-so.ts` → Công Sở 5 ngôn ngữ (ns `cong-so` 204 mục · mã `luanMa`/`goiYMa`/`domainMa`/`quyMoMa` · tách `cong-so-terms.ts`); còn lại past-life/nghe-nghiep |
| 1 | 2026-11 | `2026-11.md` | 👶 W30c — Dạy Con: văn engine theo ngôn ngữ (ns `daycon` 71 mục × 5 ngôn ngữ; 192 tên hoạt động không dịch vì trang chỉ hiện số lượng); mã `nhanMa` additive; còn nợ `starLabel` (cong-so.ts) ghép tên sao + độ sáng |
| 1 | 2026-11 | `2026-11.md` | 🔢 W29 — Số Đẹp 5 ngôn ngữ · `tool_pricing.description/question` qua `I18n.db` (`js.tool-desc.*`/`js.tool-q.*`) · 2 chuỗi `auth.js` sang `js.auth.*`; bẫy khoá mềm thiếu không làm check đỏ |
| 1 | 2026-11 | `2026-11.md` | 🏯 W28 — Văn engine server theo ngôn ngữ: route thêm mã `ma` (additive), client dịch ở chỗ vẽ (i18n-long `almanac` 439 · `tayphuong` 43); số liệu + chia lô 12 file engine còn lại |
| 1 | 2026-11 | `2026-11.md` | 🧰 W27 — Việc dùng chung đợt 5: "Thầy {tên}" ở shell.js · `I18n.db` cho nhãn DB (công cụ/gói/thầy) · JSON-LD theo ngôn ngữ (`ld.*`) · `js.auth`/`js.taikhoan` nhúng đúng · check:i18n quét tools-shared |
| 1 | 2026-11 | `2026-11.md` | 🗓️ W24 — Công cụ ngày giờ · đặt tên · phong thuỷ: 11/12 trang 5 ngôn ngữ (còn `so-dep`); route `xem-tuoi` đặt tên/chọn ngày sinh chữ theo trang |
| 1 | 2026-11 | `2026-11.md` | 🏷️ W26c — Badge 4 tầng "Ai sinh cùng ngày" theo ngôn ngữ (client dịch theo mã `tang`, route không đổi) |
| 1 | 2026-11 | `2026-11.md` | 💄 W23b (lô 2) — Kiểu Tóc · Personal Color · Màu Sắc Hợp Mệnh · Trang Phục Theo Ngày · Trang Điểm · Da Liệu đủ 5 ngôn ngữ; action JSON tuong-mat/phong-thuy truyền locale; bẫy enum/khoá tra cứu do LLM sinh |
| 1 | 2026-11 | `2026-11.md` | 🖐️ W23b (lô 1) — Thủ Tướng · Bút Tướng · Diện Tướng · Khí Sắc đủ 5 ngôn ngữ; route `tuong-mat`/`but-tuong` truyền locale (`withLang`); bẫy bộ quét bỏ sót nút nội dung hỗn hợp |
| 1 | 2026-11 | `2026-11.md` | 💳 W21 — Đường tiền + niềm tin: 16 trang đủ 5 ngôn ngữ (Hồ sơ, xác nhận thanh toán, combo, báo cáo, thầy, FAQ…) · khuôn "Thầy {tên}" · PayPal trả về đúng `/<locale>` |
| 1 | 2026-11 | `2026-11.md` | 🧒 W22 — 10 trang gia đình/công sở (Dạy Con · Người Khác · Duyên Nợ · Hướng Nghiệp Trẻ · Chân Dung ×2 · Nhân Mạch · Công Sở · Cả Nhà · Sinh Con) đủ 5 ngôn ngữ; văn engine TS còn tiếng Việt |
| 1 | 2026-11 | `2026-11.md` | 🧩 W26b — Widget dùng chung (2): hook-layer · ai-loading-steps · cung-ngay-sinh · sample-hint · laso-chart (62 khoá) |
| 1 | 2026-11 | `2026-11.md` | 🗓️ W24 — Công cụ ngày giờ (Giờ Sinh · Chọn Ngày · Ngày Tốt · Hoàng Đạo · Kim Lâu) 5 ngôn ngữ; route `xem-tuoi` đặt tên/chọn ngày sinh chữ theo trang |
| 1 | 2026-11 | `2026-11.md` | 🃏 W25 — Tarot · Bói Bài Tây · Oracle đủ 5 ngôn ngữ; khung tĩnh 10 trang (thần số học, bản đồ sao, phong thủy ×3, mệnh khố, công cụ, tài liệu) vào từ điển; tên sách giữ gốc; bẫy `i18n:prune` · chuỗi Việt không dấu |
| 1 | 2026-11 | `2026-11.md` | 🎙️ W23 — Thanh Tướng Pro · Thanh Tướng · Nhãn Tướng đủ 5 ngôn ngữ; Thủ Tướng dở dang; 9 trang còn lại chưa làm |
| 1 | 2026-11 | `2026-11.md` | 🧩 W26a — Widget dùng chung: `tuvi-form.js` + `noi-sinh.js` theo ngôn ngữ (114 khoá, tên nước qua Intl.DisplayNames) |
| 1 | 2026-11 | `2026-11.md` | 📨 W17b — "Gửi lại PDF" đọc văn luận theo ngôn ngữ người nhận (`readLuanI18n`), hụt lùi bản Việt |
| 1 | 2026-11 | `2026-11.md` | 🌐 W18 — Chân dung/cẩm nang theo locale (cache tách ngôn ngữ, sở hữu giữ nguyên) · link email `/<locale>/` · PDF font CJK/Hangul + khung theo ngôn ngữ |
| 1 | 2026-11 | `2026-11.md` | 🗂️ W17 — Bản luận lá số theo (slug, locale): bảng con `laso_public_i18n`, `/api/laso-luan`, `check:lasoi18n` |
| 1 | 2026-11 | `2026-11.md` | 🏮 W19 — Tên 15 thầy theo chữ bản ngữ (`I18n.master`, bảng theo id) + `check:masters`; danh sách Hán tự suy ra cần duyệt |
| 1 | 2026-11 | `2026-11.md` | 🪟 W20 — Hiển thị nghĩa quẻ đơn · tóm tắt Thể–Dụng (Mai Hoa) + chú giải sao/thần (Kỳ Môn), vi + 5 locale |
| 1 | 2026-11 | `2026-11.md` | 📜 W16b — Dịch ko 613 chuỗi văn dài (thêm `ko` vào `LONG_COMPLETE`), vẽ thử 24k ô 0 chữ Việt |
| 1 | 2026-11 | `2026-11.md` | 🀄 W16c — Dịch văn dài zh-tw (+ zh-cn OpenCC) 613 chuỗi: hào từ · lời khuyên quẻ · Thể–Dụng · nghĩa sao/thần |
| 1 | 2026-11 | `2026-11.md` | 📜 W16d — Văn dài en: 613/613 chuỗi (hào từ · lời khuyên quẻ · Thể–Dụng · nghĩa sao/thần), `en` vào `LONG_COMPLETE` |
| 1 | 2026-11 | `2026-11.md` | 📜 W16a — Hạ tầng văn dài theo chỉ số (`i18n-long/`) + dịch ja 613 chuỗi: hào từ · lời khuyên quẻ · Thể–Dụng · nghĩa sao/thần |
| 1 | 2026-11 | `2026-11.md` | 🏷️ W15e — Nhãn khung tĩnh + chữ trong trang Kỳ Môn · Mai Hoa · Kinh Dịch, câu viec, luật đọc quẻ |
| 1 | 2026-11 | `2026-11.md` | 🧭 W15d — Hướng · Tam Kỳ · cách cục Kỳ Môn · nhãn Cát/Tránh/Bình · quan hệ Thể–Dụng Mai Hoa |
| 1 | 2026-11 | `2026-11.md` | 🀄 W15c — Glossary Kỳ Môn · 24 tiết khí · 64 quẻ · tượng quẻ, giá trị engine qua G() ở rail + 3 công cụ |
| 1 | 2026-11 | `2026-11.md` | 🈯 W13f — Giá trị engine in thẳng chữ Việt trong lời chào rail: Trực · Tú · nạp âm · hành |
| 1 | 2026-11 | `2026-11.md` | 🈂️ W7a6 — Dịch 81 khoá W13e (ja+ko) + sửa bản dịch lệch glossary W15b |
| 1 | 2026-11 | `2026-11.md` | 🈶 W7b6 — Dịch zh-tw + en cho 81 khoá W13e, sửa thuật ngữ lệch glossary |
| 1 | 2026-11 | `2026-11.md` | 📚 W15b — Glossary mở rộng: sao Lưu, 30 nạp âm, Kỳ Môn · Lục Nhâm · Hoàng Lịch · Bát Trạch · tướng pháp · Mai Hoa |
| 1 | 2026-11 | `2026-11.md` | 🧽 W13e — Dọn chữ cứng còn sót, dấu câu nối cứng, hai bảng tra bị dịch |
| 1 | 2026-11 | `2026-11.md` | 🧩 W13d — Mảnh ghép giữ khoảng trắng, khoá đúng namespace, chữ cứng còn sót, thuật ngữ qua glossary |
| 1 | 2026-11 | `2026-11.md` | 🔑 W13c — Giá trị đã dịch bị dùng làm khoá tra cứu / dữ liệu gửi server |
| 1 | 2026-11 | `2026-11.md` | 🧹 W13b — Chữ Việt cứng còn lọt ở /ja, /ko: chuỗi ghép với biến |
| 1 | 2026-11 | `2026-11.md` | 🀄 W15 — Bảng lá số theo ngôn ngữ: tên sao/cung/can chi qua glossary |
| 1 | 2026-11 | `2026-11.md` | 🛒 W13 — Chữ do JS client dựng theo ngôn ngữ: khung app, tường trả phí, đăng nhập, trang nạp |
| 1 | 2026-11 | `2026-11.md` | 🌐 W14 — Đợt 3: 5 trang công cụ vào từ điển server |
| 1 | 2026-11 | `2026-11.md` | 🔎 W10 — SEO/GEO quốc tế: keyword theo ngôn ngữ + Naver, IndexNow, llms theo ngôn ngữ |
| 1 | 2026-11 | `2026-11.md` | ⚖️ W11 — Trang pháp lý theo nước (特商法) + 6 loại email đa ngôn ngữ |
| 1 | 2026-11 | `2026-11.md` | 🌗 W3b — Bát Tự cn/kr/jp: trụ tháng/năm theo THỜI ĐIỂM vào tiết |
| 1 | 2026-11 | `2026-11.md` | 🗣️ W8 — LLM sinh THẲNG bằng ngôn ngữ của trang (`lib/llm/locale.ts`) |
| 1 | 2026-11 | `2026-11.md` | 💵 W5 — PayPal USD, bỏ VNĐ ở mọi chỗ khách thấy |
| 1 | 2026-11 | `2026-11.md` | 🌏 Lịch âm theo nơi sinh — bảng Trung/Hàn/Nhật + ô "Nơi sinh" (i18n W3) |
| 1 | 2026-11 | `2026-11.md` | ⏸ Gỡ lịch 25 cron Vercel + 2 job ngoài Vercel để dồn sức đa ngôn ngữ |
| 1 | 2026-10 | `2026-10.md` | 🌐 Khung đa ngôn ngữ W4: proxy `/<locale>`, dịch HTML phía server, từ điển + bộ nhớ dịch |
| 1 | 2026-10 | `2026-10.md` | 🔤 Cron loại oan 28/40 người doan vì "bám sát" dính "ám sát" |
| 1 | 2026-10 | `2026-10.md` | 🌗 Xác Định Giờ Sinh chuyển sang cron Vercel + Claude API |
| 1 | 2026-10 | `2026-10.md` | 🌙 Cron Vercel sinh hồ sơ Nghiệm Chứng bằng Claude API → Supabase |
| 1 | 2026-10 | `2026-10.md` | 🤖 Botnet HeadlessChrome ăn ngân sách xem trước — chặn theo UA trước cầu dao |
| 1 | 2026-10 | `2026-10.md` | ⏱️ cmo-digest vẫn chết sau bản sửa — trần 8 s nằm ở role, không ở hàm |
| 1 | 2026-10 | `2026-10.md` | ⏱️ cmo-digest chết 4 ngày vì `marketing_funnel` timeout (bot flood 30/09) |
| 1 | 2026-10 | `2026-10.md` | 🔁 Thầy thôi lải nhải "nộp hồ sơ đi" + câu "vì sao" được nói kỹ |
| 1 | 2026-10 | `2026-10.md` | 🔭 Mục "Nghiệm Chứng": lá số người nổi tiếng đối chiếu đời thật — trang thử Trịnh Xuân Thuận + Cung Lê |
| 1 | 2026-10 | `2026-10.md` | 👋 "chào thầy" không còn kích hoạt cả bài luận lá số |
| 1 | 2026-10 | `2026-10.md` | 📨 Kênh chat TỰ gửi ảnh biểu đồ khi câu hỏi khớp |
| 1 | 2026-10 | `2026-10.md` | 🎯 Purchase của khách Messenger vào dataset của Page, không vào pixel website |
| 1 | 2026-10 | `2026-10.md` | 💬 Nút + thẻ QR "Hỏi thầy qua Zalo" trên mọi trang `/app/*` |
| 1 | 2026-10 | `2026-10.md` | 🖼️ Ảnh kênh chat cho 3 biểu đồ vận mới: Mười năm tới · Biến động 12 tháng · Bốn chuyện lớn |
| 1 | 2026-10 | `2026-10.md` | 📈 Bốn biểu đồ vận mới trong bản luận: 10 năm · 12 tháng · 4 chủ đề · ngũ hành Tứ Trụ |
| 1 | 2026-10 | `2026-10.md` | 💳 Ads Click-to-Messenger: QR tại chỗ cho khách đã đăng nhập + Purchase dạng business_messaging |
| 1 | 2026-09 | `2026-09.md` | 📄 PDF dựng ở server cho MỌI công cụ (Vận Hạn 12 Tháng, Tử Bình…) trong Zalo/FB |
| 1 | 2026-09 | `2026-09.md` | 🔁 Gợi ý Vận Hạn 12 Tháng thì mời KÈM Chu Trình Cuộc Đời · vá thẻ gợi ý mất khung |
| 1 | 2026-09 | `2026-09.md` | 🎙️ Zalo OA nghe được tin nhắn THOẠI |
| 1 | 2026-09 | `2026-09.md` | 📄 Nút Lưu PDF chết trong trình duyệt Zalo/FB + popup "luận giải xong" |
| 1 | 2026-09 | `2026-09.md` | 🎭 15 thầy: dấu riêng thôi làm câu mở + tin chờ trung tính "Thầy X đang nghĩ…" |
| 1 | 2026-09 | `2026-09.md` | 💬 Rail: thêm chế độ ĐÀM ĐẠO + cấm đôn đốc lặp ("nộp hồ sơ chưa?" mọi lượt) |
| 1 | 2026-09 | `2026-09.md` | 🔴 Hỏi hạn năm: model bỏ qua sao lưu — dời khối lên trước tổ hợp + thêm vào luật VẬN HẠN |
| 1 | 2026-09 | `2026-09.md` | 🧩 Lá số 4 nơi vẽ theo khuôn Thiên Lương (Tuần/Triệt trên biên cặp cung, tuổi đại hạn góc phải dưới) |
| 1 | 2026-09 | `2026-09.md` | 🧭 Zalo Mini App theo chính sách Zalo: bỏ nạp Lượng, công cụ chạy trong app, gộp tài khoản web |
| 1 | 2026-09 | `2026-09.md` | 🔑 Trạm Zalo VN: token đi query, không đi header — Caddy làm rơi header `access_token` (Zalo 100) |
| 1 | 2026-09 | `2026-09.md` | 🔴 Sao lưu: engine tự đánh dấu xấu + hiện ở /tools/an-sao và /la-so/<slug> |
| 1 | 2026-09 | `2026-09.md` | 🇻🇳 Zalo Mini App: `-501` IP ngoài Việt Nam — trạm Caddy trên VPS VN chuyển `/v2.0/me` |
| 1 | 2026-09 | `2026-09.md` | ↩️ Luận giải về lại Gemini primary / Sonnet 5.5 backup (Opus ~12.400đ/preview) + vá giá ghi cache ×2 |
| 1 | 2026-09 | `2026-09.md` | 🔑 Zalo Mini App: đăng nhập báo "Phiên Zalo không hợp lệ" — `/me` chỉ hỏi `id` |
| 1 | 2026-09 | `2026-09.md` | 🔀 Luận giải sang Opus 5.5 primary + RAG `tuvi_docs` hết rỗng (ivfflat probes, ngưỡng 0,40) |
| 1 | 2026-09 | `2026-09.md` | 🧪 A/B Gemini vs Sonnet 5.5 vs Opus 5.5 trên prompt mới + vá prefill JSON nhánh Anthropic |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Kênh chat: chân dung thầy nét lại — trọn tranh 640px thay bản 96×96 |
| 1 | 2026-09 | `2026-09.md` | 🔗 Link luận giải từ chat mở web là tự chạy bản xem trước |
| 1 | 2026-09 | `2026-09.md` | 🔕 Kênh chat: bỏ chip gợi ý mỗi lượt · sản phẩm chỉ lúc an lá số/kiểm chứng môn khác · "Còn N câu" chỉ khi dưới 3 |
| 1 | 2026-09 | `2026-09.md` | 🌠 Engine an 9 sao lưu năm xem (Thái Thứ Lang) + Lưu Tứ Hóa, hiện trên lá số |
| 1 | 2026-09 | `2026-09.md` | 🗣️ Luận giải bớt thảo mai: bỏ "câu lật" bắt buộc, thêm CẢNH BÁO & CƠ HỘI |
| 1 | 2026-09 | `2026-09.md` | 🚀 Zalo Mini App: `npm run deploy` chạy được — deploy bản thử đầu tiên |
| 1 | 2026-09 | `2026-09.md` | 🔑 Zalo Mini App: gắn Mini App ID + sửa `npm run deploy` gọi `zmp` không có |
| 1 | 2026-09 | `2026-09.md` | 🗑️ Gỡ bản tin kinh tế hằng ngày |
| 1 | 2026-09 | `2026-09.md` | 🏷️ `cach_cuc_all.json`: 47 tên cách cục không đọc được → tên đầy đủ |
| 1 | 2026-09 | `2026-09.md` | 💬 Chat thành kênh chính: giá 4 Lượng/câu, bỏ trần IP + toàn hệ thống, backup Sonnet 5.5 |
| 1 | 2026-09 | `2026-09.md` | 🎨 /la-so: đoạn mô tả đầu trang chữ trắng trên nền kem |
| 1 | 2026-09 | `2026-09.md` | 👋 Kênh chat: thầy chào ngắn + hỏi "muốn xem gì" trước, ngày sinh hỏi sau · menu Công cụ chỉ việc làm được trong chat |
| 1 | 2026-09 | `2026-09.md` | 🧧 Kênh chat: ảnh vận ngày · Tết nhà mình |
| 1 | 2026-09 | `2026-09.md` | 📅 Kênh chat: ảnh lịch ngày tốt · chấm điểm 9 đại vận · cả nhà × 12 tháng |
| 1 | 2026-09 | `2026-09.md` | 🌗 Tháng nhuận cho công cụ MCP: tham số `thang_nhuan` |
| 1 | 2026-09 | `2026-09.md` | 📰 Bản tin kinh tế – đời sống hằng ngày cho thầy (Gemini + Google Search) |
| 1 | 2026-09 | `2026-09.md` | 🔁 Kênh chat: khách quay lại sau vài tiếng → hỏi "câu này cho ai?" |
| 1 | 2026-09 | `2026-09.md` | 🖥 Zalo Web/PC không hiện nút gợi ý — in kèm lựa chọn thành chữ |
| 1 | 2026-09 | `2026-09.md` | 🌗 Tháng nhuận: cờ `isLeapMonth` từ chat tới Bát Tự và ảnh |
| 1 | 2026-09 | `2026-09.md` | 📸 Zalo Mini App bước 5: chụp ảnh gửi Hỏi Thầy · ảnh lá số (lưu/chia sẻ) · chia sẻ vận ngày |
| 1 | 2026-09 | `2026-09.md` | 👛 Zalo Mini App bước 4: tab "Của tôi" — ví Lượng, nạp qua payOS, báo cáo đã có |
| 1 | 2026-09 | `2026-09.md` | 🧰 Zalo Mini App bước 3: tab "Công cụ" — `/api/v1/catalog` + mở công cụ web đã đăng nhập |
| 1 | 2026-09 | `2026-09.md` | 📱 Zalo Mini App bước 2: vỏ `zalo-mini/` — Hôm nay · Hỏi Thầy · Sổ lá số |
| 1 | 2026-09 | `2026-09.md` | 🗺️ Kênh chat: ảnh TỪNG CUNG — sơ đồ tam phương + mũi tên Tứ Hóa Phi Tinh + lục giác 6 chiều |
| 1 | 2026-09 | `2026-09.md` | 🌙 Kênh chat: người nhập ngày ÂM — ảnh lá số đủ can chi, Thần số học chạy được, link web đúng người |
| 1 | 2026-09 | `2026-09.md` | 🀄 Bát Tự sai cho người nhập âm lịch — thêm cửa âm → dương duy nhất |
| 1 | 2026-09 | `2026-09.md` | 🔘 Kênh chat: nút gợi ý 3 tầng + tin nhắc chủ động |
| 1 | 2026-09 | `2026-09.md` | 📱 Zalo Mini App bước 1: đăng nhập → phiên Supabase · vá cửa ví `/api/payment` |
| 1 | 2026-09 | `2026-09.md` | 🧭 Kênh chat: ảnh Tứ Trụ · Thần số học · Bát Trạch · Lục Nhâm · Kỳ Môn khi thầy khách vào xem |
| 1 | 2026-09 | `2026-09.md` | 🎭 Giọng thầy: chiêu riêng thành điểm nhấn, không còn ở MỌI lượt |
| 1 | 2026-09 | `2026-09.md` | 🔗 Kênh chat: gộp tài khoản web ngay trong chat bằng email + mã 6 số |
| 1 | 2026-09 | `2026-09.md` | 💬 Đợt 2 ô "Hỏi Thầy" — 11 họ trang SEO + mã QR Zalo OA |
| 1 | 2026-09 | `2026-09.md` | 📄 Kênh chat: gửi PDF luận giải ĐÃ MUA vào chat · nút "Gửi về Zalo" trên trang Báo cáo |
| 1 | 2026-09 | `2026-09.md` | 📊 Kênh chat: ảnh biểu đồ đường đời · điểm 12 cung · vận 12 tháng |
| 1 | 2026-09 | `2026-09.md` | 🗺️ Kênh chat: gửi ẢNH lá số 12 cung khi thầy lập lá số |
| 1 | 2026-09 | `2026-09.md` | 📎 Kênh chat: tải ảnh hỏng thì báo khách, không luận bịa · bỏ sticker Messenger |
| 1 | 2026-09 | `2026-09.md` | 🤝 Kênh chat: mời thầy khác/hội chẩn, menu Công cụ, nút Luận giải có giá |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Kênh chat: chân dung thầy thu nhỏ, chỉ gửi khi thầy giới thiệu |
| 1 | 2026-09 | `2026-09.md` | 🧑‍🏫 Kênh chat: chân dung thầy thay quả cầu 🔮 + thầy tự giới thiệu khi bắt đầu chat |
| 1 | 2026-09 | `2026-09.md` | 🔢 Kênh chat: "Còn N câu hỏi" sau mỗi câu trả lời + trong lời chào |
| 1 | 2026-09 | `2026-09.md` | 🔗 MCP công khai trả kèm link "Hỏi Thầy" + giữ utm khi /app dọn query |
| 1 | 2026-09 | `2026-09.md` | 💬 Ô "Hỏi Thầy" trên trang SEO (/tu-vi, /la-so) — chat là cửa chính |
| 1 | 2026-09 | `2026-09.md` | 💬 Kênh chat thành app đầy đủ — tin đầu tiên là tài khoản, link sang web tự đăng nhập, nạp QR ngay trong chat |
| 1 | 2026-09 | `2026-09.md` | 🔗 Link chia sẻ phiên chỉ để XEM — người nhận hỏi thầy là PHIÊN MỚI trên lá số của chính họ |
| 1 | 2026-09 | `2026-09.md` | 💬 Kênh Zalo OA — adapter Hỏi Thầy, token xoay vòng trong DB |
| 1 | 2026-09 | `2026-09.md` | 🧭 Gắn lại khối "Phương pháp luận giải — Tử Vi Nghiệm Chứng" lên trang chủ |
| 1 | 2026-09 | `2026-09.md` | 📑 Báo cáo mở ra XEM ngay (khung trượt), không quay về form — bản chụp mọi kết quả |
| 1 | 2026-09 | `2026-09.md` | 🫧 Bong bóng trống khi khách @ thẳng thầy khách |
| 1 | 2026-09 | `2026-09.md` | 🧑‍🏫 Mời thầy theo NGỮ CẢNH thay cho cross-sell báo cáo |
| 1 | 2026-09 | `2026-09.md` | 🛡️ brand-check: JSON phán quyết bị token nghĩ ăn mất ⇒ tầng LLM fail-open |
| 1 | 2026-09 | `2026-09.md` | 🎙️ Giọng 15 thầy v2.1 — đo trên prompt thật, nhịp dài ngắn, câu đinh rắc thưa |
| 1 | 2026-09 | `2026-09.md` | 🧪 Chạy thử thầy khách trên model thật + vá câu chốt lọt khung thầy khách · Gemini 3.x nghĩ dù budget 0 ⇒ sổ chi phí ghi hụt |
| 1 | 2026-09 | `2026-09.md` | 🎭 Thầy có tính cách — thầy khách nối vào lời thầy chủ |
| 1 | 2026-09 | `2026-09.md` | 🩺 Hội chẩn — ba thầy cùng xem một quyết định lớn |
| 1 | 2026-09 | `2026-09.md` | 🧧 Việc đời thật — Tết cả nhà: tuổi xông đất + giờ, hướng xuất hành |
| 1 | 2026-09 | `2026-09.md` | 📅 Lịch riêng — ngày tốt / ngày xung tuổi vào lịch điện thoại |
| 1 | 2026-09 | `2026-09.md` | 📨 Thầy tự nhắn GĐ2 — nhắn Telegram khi lời phán đến hạn |
| 1 | 2026-09 | `2026-09.md` | 📜 Sổ tiên tri GĐ1 — thầy ghi lời phán có mốc thời gian, tới hạn hỏi lại |
| 1 | 2026-09 | `2026-09.md` | 👪 "Cả nhà mình" GĐ3 — trang `/app/ca-nha`: lá số cả nhà xếp cạnh nhau 12 tháng âm |
| 1 | 2026-09 | `2026-09.md` | 👪 "Cả nhà mình" GĐ2 — thầy mời thêm lá số người nhà ngay trong chat |
| 1 | 2026-09 | `2026-09.md` | 👪 "Cả nhà mình" GĐ1 — thầy đọc được lá số người nhà |
| 1 | 2026-09 | `2026-09.md` | 🗂️ Hồ sơ gọn còn 3 tab + vá link khôi phục phiên 404 |
| 1 | 2026-09 | `2026-09.md` | 🏷️ Đổi "hội đồng" → "nhóm" ở chữ hiển thị |
| 1 | 2026-09 | `2026-09.md` | 🪜 Phễu chuyển đổi — dùng thử 6 câu, đăng ký tặng 10 câu, 2nd opinion đa môn nổ sớm, thanh trạng thái báo cáo |
| 1 | 2026-09 | `2026-09.md` | 👥 Trang chủ "Các Thầy" — bấm thầy là vào chat thẳng, thầy tự giới thiệu rồi xin ngày sinh |
| 1 | 2026-09 | `2026-09.md` | 🧭 Màn chat `/app` — bộ đếm dưới lời chào, xin ngày sinh ngay trong chat, `/` bỏ thanh nút đáy |
| 1 | 2026-09 | `2026-09.md` | 🧭 Điều hướng kiểu ChatGPT — sidebar trang, màn chat `/app`, Minh Bảo dẫn đường, kết quả như artifact |
| 1 | 2026-09 | `2026-09.md` | 🆕 P4 "mời thầy khác" — đo click-through qua event `master_invite` |
| 1 | 2026-09 | `2026-09.md` | 🆕 P3 "mời thầy khác" — @mention gọi đích danh + bong bóng riêng theo thầy |
| 1 | 2026-09 | `2026-09.md` | 🆕 P2 "mời thầy khác" — tool `moi_thay_ky_mon`, Tử Vi mời Tâm Kính (Kỳ Môn) đối chiếu hướng/giờ hành sự |
| 1 | 2026-09 | `2026-09.md` | 🎯 W7 — đo lại và chốt: J1/J2 re-verify sống, 3 chỉ số mục 0 CHƯA đo được |
| 1 | 2026-09 | `2026-09.md` | 🧭 Audit UX bằng 3 bộ skill thiết kế — dọn trang, "Hỏi Thầy", email bán chéo |
| 1 | 2026-09 | `2026-09.md` | 🆕 P1 "mời thầy khác" — tool `moi_thay_luc_nham`, Tử Vi mời Linh Cơ (Đại Lục Nhâm) đối chiếu một việc cụ thể |
| 1 | 2026-09 | `2026-09.md` | 🆕 P0 "mời thầy khác" — tool `moi_thay_bat_tu`, Tử Vi mời Tâm Kính (Bát Tự) đối chiếu vận năm |
| 1 | 2026-09 | `2026-09.md` | 🏮 Luật danh tính cho persona thầy: bị hỏi thẳng thì không nhận là người thật |
| 1 | 2026-09 | `2026-09.md` | 🏮 Ảnh dự phòng của khung chat: ông thầy nón lá → thầy Thái Hư |
| 1 | 2026-09 | `2026-09.md` | 🏮 Minh Bảo là hội đồng 15 thầy — gỡ cậu bé + bộ chibi, trang chủ chat |
| 1 | 2026-09 | `2026-09.md` | 🩹 P0 — 2 việc UI còn lại: CTA hero bị 3 feat-chip đẩy khuất, nội dung home-body lòi dưới ô chat |
| 1 | 2026-09 | `2026-09.md` | 🩹 P0 — vá phễu đăng ký: tab đúng, email redirect, Google nổi bật, nút kẹt, CTA lệch trái |
| 1 | 2026-09 | `2026-09.md` | 🩹 Sửa tận gốc dữ liệu `events.llm_usage` Gemini bị phồng + `dashboard_margin` cộng thiếu phí cache |
| 1 | 2026-09 | `2026-09.md` | 🧪 Test phễu khách → đăng ký → trả tiền trên prod — chốt hướng chat-first + chỉ bán gói Lượng |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first — dời thời điểm cho `tarot`/`oracle`/`boi-bai-tay` |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first — bật nốt 16 tool ảnh/tướng thuật trả phí |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first — rà nốt 33 trang còn lại, bật thêm 5, giữ nguyên 28 |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bỏ sót `dat-ten`/`dat-ten-dn` — 2 trang chưa từng được khảo sát |
| 1 | 2026-09 | `2026-09.md` | 🧭 Lăng kính chủ đề cho Lục Nhâm + đưa `TU_KHOA` của cả hai vào `check:topics` |
| 1 | 2026-09 | `2026-09.md` | 🧭 Lăng kính chủ đề cho Kỳ Môn — lọc cửa/sao/thần theo `nghia` sẵn có |
| 1 | 2026-09 | `2026-09.md` | 🧹 Dọn 3 mục nhẹ còn treo từ đợt `ux-tester` — không phải công thức cổ pháp |
| 1 | 2026-09 | `2026-09.md` | 🕵️ Agent `ux-tester` đợt 3 — regression tự gây ra ở đợt 2 + chữ sai ngữ cảnh |
| 1 | 2026-09 | `2026-09.md` | 🔗 Skill luận theo chủ đề — nối sang xem-tuổi/xem-làm-ăn/tương-hợp |
| 1 | 2026-09 | `2026-09.md` | 🕵️ Agent `ux-tester` đợt 2 — phủ nốt 34 tool còn lại + vá 6 bug thật |
| 1 | 2026-09 | `2026-09.md` | 🕵️ Agent `ux-tester` — đóng vai khách đi từng tool trên prod + 3 đợt vá |
| 1 | 2026-09 | `2026-09.md` | 🀄 Tử Bình chat — `topicMap` chỉ CÒN 3/8 khoá có tác dụng |
| 1 | 2026-09 | `2026-09.md` | 🗓️ Luận theo chủ đề — lăng kính cho HẠN THÁNG và HẠN NGÀY |
| 1 | 2026-09 | `2026-09.md` | 🔀 Luận theo chủ đề — câu hỏi HAI trọng tâm ("tiền và sức khỏe năm nay") |
| 1 | 2026-09 | `2026-09.md` | 🧭 Kỹ năng luận theo chủ đề — SỨC KHỎE · NHÀ ĐẤT · BẠN BÈ/QUÝ NHÂN · ĐI XA |
| 1 | 2026-09 | `2026-09.md` | 🏠 Kỹ năng luận theo chủ đề — GIA ĐẠO (cha mẹ · anh em · họ hàng) |
| 1 | 2026-09 | `2026-09.md` | 🐛 `ToolPrices.masterForTool is not a function` trên /app, /app/ho-so — lệch `?v=` |
| 1 | 2026-09 | `2026-09.md` | 👶 Kỹ năng luận theo chủ đề — CON CÁI + phân xử câu trúng nhiều chủ đề |
| 1 | 2026-09 | `2026-09.md` | 💰 Kỹ năng luận theo chủ đề — TÀI CHÍNH + vá mâu thuẫn "CAO mà không phải tâm điểm" |
| 1 | 2026-09 | `2026-09.md` | 💞 Kỹ năng luận theo chủ đề — TÌNH DUYÊN + gom khuôn chung |
| 1 | 2026-09 | `2026-09.md` | 🎯 Kỹ năng luận theo chủ đề — SỰ NGHIỆP |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 12: audit topup.html — chốt VĨNH VIỄN giữ full reload |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 11: mở khoá Hồ Sơ (account-core.js), chỉ còn topup.html ngoài SOFT_PAGES |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 10: vá vòng đời mic thanh-tuong-pro.html, SPA-hoá xong 96/96 trang |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 9: hết nhóm tuvi-paywall.js (23 trang) + bug cấu trúc thật ở tầng điều phối |
| 1 | 2026-09 | `2026-09.md` | 💰 Đặt nền MoMo — rail thanh toán thứ hai, chưa BẬT |
| 1 | 2026-09 | `2026-09.md` | 💰 Nút "Lưu ảnh QR" — tự điền đủ khi khách chỉ có MỘT điện thoại |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 8: 4 trang mới + vá bug thật đã sống từ Đợt 5 (lệch ?v= của tuvi-ansao-engine.js) |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 7: 4 trang đầu tiên gọi AiLoadingSteps vào SOFT_PAGES |
| 1 | 2026-09 | `2026-09.md` | 🔒 Vá `ai-loading-steps.js`: lưới an toàn tvmb:softnav cho registry controller |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 5: mở SOFT_PAGES cho 4 trang đầu tiên của nhóm tuvi-paywall.js |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 4: mở soft-nav cho 4 trang bị loại ở Đợt 3, vá bằng `var` thay vì IIFE |
| 1 | 2026-09 | `2026-09.md` | 🔒 Audit `tuvi-paywall.js` cho soft-nav: vá poll QR sống sót qua điều hướng mềm |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 3: thêm 4 trang, phát hiện họ lỗi mới (top-level `let` redeclare) |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 2: mở rộng soft-nav sang 5 trang công cụ miễn phí |
| 1 | 2026-09 | `2026-09.md` | ⚡ Tái cấu trúc tốc độ Đợt 1: SPA-hoá 3/5 tab app-shell + prefetch/view-transitions toàn site |
| 1 | 2026-09 | `2026-09.md` | 🐞 hellobot-ui-redesign: 2 lỗi Henry test thật trên điện thoại sau Đợt 1-5 |
| 1 | 2026-09 | `2026-09.md` | 🌐 hellobot-ui-redesign Đợt 5: nền i18n tối thiểu — bỏ phần "tách nền tảng thanh toán native" |
| 1 | 2026-09 | `2026-09.md` | 🎭 hellobot-ui-redesign Đợt 4: mở lại persona 15 thầy — có ĐO, không lặp lại 09-19 |
| 1 | 2026-09 | `2026-09.md` | 🐞 Chat-first bước 19: 3 lỗi UI Henry test thật trên prod sau bước 17/18 |
| 1 | 2026-09 | `2026-09.md` | 💰 Chat-first bước 18: nhóm ảnh/tướng thuật TRẢ PHÍ NGAY TRONG rail — 14 tool |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 17: mở `INLINE_TOOLS` từ 6 lên 27 tool — `kind:'fields'`/`kind:'draw'` |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 16: chuyển tool NGAY TRONG rail — không điều hướng trang khi bấm gợi ý |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 15: cross-sell sản phẩm trong chat — `goi_y_san_pham` + vá `activeTool` sai lệch (giai đoạn 3) |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 14: concierge engine đoán ý định — Lớp 1 chip điều hướng + Lớp 2 `goi_y_cong_cu` cho kịch bản `hoang-dao` (giai đoạn 2) |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 13: câu mở đầu trong rail + cửa concierge `/app#chat` (giai đoạn 1) |
| 1 | 2026-09 | `2026-09.md` | 🐛 Chat rail tool "Số Đẹp" luôn báo "kết nối trục trặc" — `scenario.type` thiếu trong cổng validate |
| 1 | 2026-09 | `2026-09.md` | 🩹 Bàn phím ảo iOS Safari che khung nhập chat (`.rail-in`) |
| 1 | 2026-09 | `2026-09.md` | 📈 Gắn đo lường trải nghiệm rail chat: `chat_reply`/`chat_error` |
| 1 | 2026-09 | `2026-09.md` | 🩹 Panel chat đè lên nút "Chat" nổi giữa tabbar — hụt clearance sau bước 12 |
| 1 | 2026-09 | `2026-09.md` | 🩹 `app-than-so-hoc.html` lệch định dạng chat-intake — pilot bước 5 chưa từng gộp vào `renderChat()` |
| 1 | 2026-09 | `2026-09.md` | 📝 Ghi lại: environment nào có `OPENAI_API_KEY` + mạng ra prod — đã đoán sai 1 lần |
| 1 | 2026-09 | `2026-09.md` | 🩹 `but-tuong` thiếu avatar — bỏ sót khỏi `TOOL_AVATARS`, không phải lệch tên |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 12: bottom nav — Chat làm trung tâm |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 11: Home `/app` đổi trọng tâm sang hỏi Thầy |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 10: hội thoại nhập liệu cho 4/5 trang hai-người |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 9: lan CHATFIRST sang 5 trang hai-người |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 8: lan CHATFIRST sang 3 trang trả-tiền-ngay-lúc-nộp |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 7: lan CHATFIRST sang 3 tool free/deterministic |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 6: `renderChat()` dùng chung + lan sang bat-tu · luan-giai |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 5: form-card → hội thoại từng bước (pilot Thần Số Học) |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 4: hai TRANG TIỀN (luan-giai · bat-tu) + nút nở rộng artifact |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 3: lan ra 9 tool free/deterministic — ĐO từng trang rồi mới bật |
| 1 | 2026-09 | `2026-09.md` | 🔄 Chat-first bước 1+2: đảo vai Chat ↔ Workspace ở tầng SHELL + pilot Thần Số Học |
| 1 | 2026-09 | `2026-09.md` | 💸 Sổ token Gemini bị nhân theo SỐ CHUNK — "rail chat lỗ 1,7× doanh thu" là ẢO |
| 1 | 2026-09 | `2026-09.md` | 🧱 Sprint session thật kiểu ChatGPT/Claude — bước 6: tool-as-agent #3 (Thần Số Học) + 2 phát hiện "đã đủ" |
| 1 | 2026-09 | `2026-09.md` | 🧱 Sprint session thật kiểu ChatGPT/Claude — bước 5: tool-as-agent #2 (Tử Vi Công Sở) |
| 1 | 2026-09 | `2026-09.md` | 🧱 Sprint session thật kiểu ChatGPT/Claude — bước 4: điều tra 2 việc còn treo + pilot tool-as-agent (Tử Bình) |
| 1 | 2026-09 | `2026-09.md` | 🧱 Sprint session thật kiểu ChatGPT/Claude — bước 3: PERSIST `sessionId` qua reload |
| 1 | 2026-09 | `2026-09.md` | 🧱 Sprint session thật kiểu ChatGPT/Claude — bước 2: ĐỌC từ `chat_sessions` |
| 1 | 2026-09 | `2026-09.md` | 🧱 Sprint session thật kiểu ChatGPT/Claude — bước 1: SHADOW WRITE vào `chat_sessions` |
| 1 | 2026-09 | `2026-09.md` | 🔴 Cầu dao xem-trước bypass NHẦM ai — `getBalance()>0` cho MỌI user mới đăng ký bypass được |
| 1 | 2026-09 | `2026-09.md` | 💾 Cache tường minh Gemini CHO CẢ đường tools ('laso') — bake `tools` vào cache |
| 1 | 2026-09 | `2026-09.md` | 🩹 Gemini-tools rớt 400 "missing thought_signature" — bug CŨ hơn PR #989, lộ ra khi đo lại cache |
| 1 | 2026-09 | `2026-09.md` | 🩹 Hotfix cache Gemini (Sprint 1.1) — 400 "CachedContent... tools" trên prod THẬT |
| 1 | 2026-09 | `2026-09.md` | 🕰️ Gộp công thức giờ→chi về MỘT nguồn — sau khi soát bug "23:45 báo Sửu" của khách |
| 1 | 2026-09 | `2026-09.md` | 💾 Cache tường minh Gemini (`cachedContents`) cho rail chat — Sprint 1.1 |
| 1 | 2026-09 | `2026-09.md` | 🩹 Rail chat: vá 3 chỗ CẮT DỮ LIỆU LUẬN GIẢI + 1 chỗ cắt-im-lặng |
| 1 | 2026-09 | `2026-09.md` | 📊 GEO — nối chéo faqs.html ↔ Vấn Đáp + đếm lượt AI crawler thật |
| 1 | 2026-09 | `2026-09.md` | 🗣 GEO/đa dạng topic Vấn Đáp — PR 4+5+6/6: 14 danh mục, nguồn cầu chat thật, tăng nhịp cron |
| 1 | 2026-09 | `2026-09.md` | 🗣 GEO/đa dạng topic Vấn Đáp — PR 1+2/6: phát hành /phuong-phap + hub SSR /van-dap |
| 1 | 2026-09 | `2026-09.md` | 📈 Pulse tracker sidebar: nâng biên độ số + tách rõ "nhảy" vs "cộng dồn" |
| 1 | 2026-09 | `2026-09.md` | 💰 "1 Lượng = 500đ" đúng nghĩa (không phải 499) + đảo VNĐ/Lượng thành chính/phụ toàn site |
| 1 | 2026-09 | `2026-09.md` | 🗣 Rail chat gọi user là "con" — vá gốc ở `companion.ts` (chế độ tâm sự), không phải `XUNG_HO_RULE` |
| 1 | 2026-09 | `2026-09.md` | 🖥 Trang admin mới "Rail Chat" — xem lại hội thoại rail thật của user, đọc từ `tuvi_chats` có sẵn |
| 1 | 2026-09 | `2026-09.md` | ✍️ Layer "bế tắc thật" (tâm lý + lối xưa) cho rail chat trong `arcCore` + gỡ persona tác giả (authorName/authorStyle) khỏi prompt |
| 1 | 2026-09 | `2026-09.md` | 🖼 Avatar `testimonials.js`: bỏ hash 16-ảnh (đụng tên), chuyển sang 1 tên = 1 ảnh, 79 ảnh synthetic đa dạng bối cảnh |
| 1 | 2026-09 | `2026-09.md` | 🖼 Avatar cho `testimonials.js` — ảnh synthetic sinh bằng gpt-image-1 (không phải người thật) + thêm 27 review 9 tool |
| 1 | 2026-09 | `2026-09.md` | 🐛 Vá "Giới thiệu · Bản luận giải mẫu · Phiên gần đây" biến mất sau khi chạy tool — cuộn quá tay, không phải bị gỡ |
| 1 | 2026-09 | `2026-09.md` | 🖼 32 icon tool còn lại + wire toàn site — bảng ánh xạ `ToolIcons` dùng chung |
| 1 | 2026-09 | `2026-09.md` | 🐛 Homepage: mục dưới đây chưa vá hết — gốc thật là `#ftb-track` RỖNG trong HTML tĩnh |
| 1 | 2026-09 | `2026-09.md` | 🐛 Homepage: vá gốc CLS ~0,62 ở `section.tools-sec` — ảnh slide đầu bị lazy oan |
| 1 | 2026-09 | `2026-09.md` | 🖼 Homepage: 16 icon "Công cụ chính" — vẽ theo nội dung từng tool thay vì symbol chung |
| 1 | 2026-09 | `2026-09.md` | ⊙ Popup mời trả phí khi hết trần đời xem trước |
| 1 | 2026-09 | `2026-09.md` | 🖼 Bỏ ảnh mascot cố định (`/mascot/paywall-v2.webp`) khỏi tấm khoá trả phí — vênh style với ảnh luận giải thật |
| 1 | 2026-09 | `2026-09.md` | ✍️ Homepage: viết lại lần 2 chữ 5 banner "Công cụ nổi bật" — bỏ giọng "hook/tò mò", quay lại chuyên nghiệp + sửa số phần sai |
| 1 | 2026-09 | `2026-09.md` | 🖼 Homepage: 3 chỉnh sửa nhỏ cho slider "Công cụ nổi bật" — badge dùng tên tool, avatar khách hàng thật hơn, link đánh giá bấm được |
| 1 | 2026-09 | `2026-09.md` | ✏️ Homepage: viết lại chữ 5 banner "Công cụ nổi bật" theo guideline tò mò/hook — thử nghiệm trước khi áp cho shell |
| 1 | 2026-09 | `2026-09.md` | 📡 CMO Digest đọc thêm Clarity (rage/dead click, scroll depth) |
| 1 | 2026-09 | `2026-09.md` | 🖼 Homepage: vẽ lại 5 banner "Công cụ nổi bật" — nhân vật Trí/Thư đời thường, bỏ cảnh học bài đơn độc |
| 1 | 2026-09 | `2026-09.md` | 🔗 Homepage: gỡ card "Xem Tướng Mạo" tự bịa, thay bằng 5 icon tướng riêng |
| 1 | 2026-09 | `2026-09.md` | 🔗 Homepage: 6 icon/tool-card trỏ nhầm trang standalone thay vì `/app-*.html` trong shell |
| 1 | 2026-09 | `2026-09.md` | 🎨 8 trang marketing còn `.hero` navy full-bleed — đổi sang nền kem khớp webtoon |
| 1 | 2026-09 | `2026-09.md` | 🎨 `testimonials.js` — restyle slider đánh giá khách hàng khớp theme webtoon mới |
| 1 | 2026-09 | `2026-09.md` | 🔝 Homepage: gỡ hẳn khối hero + thanh search — slider "Công cụ nổi bật" lên đầu trang |
| 1 | 2026-09 | `2026-09.md` | ✂️ Homepage: gỡ ảnh hero "Minh Bảo cưỡi trâu" — slider "Công cụ nổi bật" đã thay chỗ đó |
| 1 | 2026-09 | `2026-09.md` | 🖼 Homepage: thay khối "Vận Hôm Nay/kịch bản" cũ bằng slider 5 banner "Công cụ nổi bật" |
| 1 | 2026-09 | `2026-09.md` | 🔗 Pha 5b productize luận giải — permalink riêng tư /ket-qua-laso/<token> |
| 1 | 2026-09 | `2026-09.md` | 🩹 Nút Đăng nhập mobile đè hamburger — lỗi offset cố định trong auth.js |
| 1 | 2026-09 | `2026-09.md` | 🧭 Homepage tự dựng header riêng thay vì dùng nav.js full mode dùng chung |
| 1 | 2026-09 | `2026-09.md` | 🧹 Dọn 3 chỗ trùng "xem/tải bản mẫu" trên cột phụ — chỉ giữ 1 box, sửa luôn spacing |
| 1 | 2026-09 | `2026-09.md` | 🔤 Font brand-name Georgia-trần vỡ dấu · logo seal nguyên vẹn · homepage đổi Vận Hôm Nay thành testimonials |
| 1 | 2026-09 | `2026-09.md` | ✍️ Sprint 10 — Giọng §2: Henry chốt không sửa `arcGiong`, giữ nguyên |
| 1 | 2026-09 | `2026-09.md` | 🎨 Sprint 2 phần icon — retune màu gold cũ trên 254 icon-span, không đụng hình dạng |
| 1 | 2026-09 | `2026-09.md` | 🗂 Sprint 9 — Thư viện minh hoạ luận giải: đếm bucket thật, Henry chốt giữ nguyên style |
| 1 | 2026-09 | `2026-09.md` | 🎴 Sprint 8 — Ảnh phụ: khảo sát lật ngược tiền đề, chỉ 4 route OG cần sửa |
| 1 | 2026-09 | `2026-09.md` | 🎨 Sprint 7 — đổi da 25 route SEO server sang bảng màu webtoon |
| 1 | 2026-09 | `2026-09.md` | 🧭 Topnav dùng chung (`nav.js`) vẫn navy — Sprint 2 "phần lớn xong" chưa xong thật |
| 1 | 2026-09 | `2026-09.md` | 🎨 Sprint 6 — đổi da 54 trang tool SEO sang bảng màu webtoon |
| 1 | 2026-09 | `2026-09.md` | 🖼 Sprint 5 — vẽ lại 52 avatar tool, đổi hẳn hướng giữa chừng: bỏ Minh Bảo, dùng thầy/cô cầm deliverable |
| 1 | 2026-09 | `2026-09.md` | 🔓 Sprint 1 xong nốt — ảnh paywall V2 wire vào tấm khoá `tuvi-paywall.js` |
| 1 | 2026-09 | `2026-09.md` | 📱 Banner `.intro-card` mobile — hết đường vá bằng gradient, đổi hẳn BỐ CỤC |
| 1 | 2026-09 | `2026-09.md` | 🎨 Banner `.intro-card` — phai alpha rìa trái để ảnh BLEND vào nền |
| 1 | 2026-09 | `2026-09.md` | 🖼 Banner `.intro-card` "che hình" — 2 lỗi CHỒNG NHAU, không phải 1 |
| 1 | 2026-09 | `2026-09.md` | 🖼 11 banner hook `.intro-card` — cast webtoon mới + publish thật lên Storage |
| 1 | 2026-09 | `2026-09.md` | 👀 Bằng chứng xã hội cạnh nút mua — badge "N người đã xem tháng này" (thí điểm 2 trang) |
| 1 | 2026-09 | `2026-09.md` | 📊 Lượt cron `ext-metrics` đầu tiên — Clarity xác nhận field thật, Meta Ads lộ lỗi quyền token |
| 1 | 2026-09 | `2026-09.md` | 🧹 Dọn bảng "Thủ Thuật Chuyển Đổi Ngoài Giá" — audit 4 mục `new` còn lại, phát hiện thêm 1 mục lỗi thời |
| 1 | 2026-09 | `2026-09.md` | 🤖 Autopilot — lớp "khởi động" trước khi tự áp giá thật lần đầu — Pha 5 (cuối) của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 📅 Lịch Marketing 59 Ngày — đẩy Tương Hợp khớp nhịp cron viral-seo-pages — Pha 4 của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 📊 Bậc 4-6 của Growth Data Plan — engine CAC/CPA/ROAS theo campaign + findings + nối Telegram/anomaly-alerts |
| 1 | 2026-09 | `2026-09.md` | 📧 Pha 5 productize luận giải — "đời sống sau báo cáo": nút "Gửi lại PDF" ở Lịch Sử |
| 1 | 2026-09 | `2026-09.md` | 🔓 Mời lưu tài khoản ngay khi guest thanh toán thành công — vá lỗ hổng hoá đơn/reminder câm với guest checkout |
| 1 | 2026-09 | `2026-09.md` | 📊 Tab Admin "Tăng Trưởng" — hiệu quả 3 trigger voucher + đơn rơi + job email trên MỘT màn hình — Pha 3 của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 🎟️ Đơn rơi 24h — trigger cấp tự động THỨ BA, RPC row-level mới cho phễu conversion — Pha 2d của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 🎟️ Hồi sinh 7 ngày — trigger cấp tự động THỨ HAI, gắn vào email nhắc user idle — Pha 2c của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 💸 "invalid signature" webhook payOS tái phát SAU khi đã vá checksum key — gốc thật là bug null |
| 1 | 2026-09 | `2026-09.md` | 🎟️ Chào sân 48h — trigger cấp tự động ĐẦU TIÊN + nối voucher vào checkout — Pha 2b của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 🎟️ Ví Ưu Đãi — dựng bảng voucher_defs/user_vouchers — Pha 2 của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 💰 Nâng giá rail-message 5 → 10 Lượng — Pha 1c của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 📊 Bậc 2+3 của Growth Data Plan — Clarity + Meta Ads vào `ext_metrics_daily` |
| 1 | 2026-09 | `2026-09.md` | 📊 Bậc 1 của Growth Data Plan — thay Windsor.ai, tự kéo GA4 + Search Console vào `ext_metrics_daily` |
| 1 | 2026-09 | `2026-09.md` | 📏 Luận Giải Lá Số vẫn "ngắn" sau đợt nới ngân sách trước — gốc là luật, không phải số |
| 1 | 2026-09 | `2026-09.md` | 🚪 Bậc 0 cổng rail — Pha 1b của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 🎁 Quà rail kèm mỗi lượt mua tool — Pha 1 của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 📊 Sổ lợi nhuận theo tool — Pha 0 của plan "marketing kiểu Shopee" |
| 1 | 2026-09 | `2026-09.md` | 🏷️ Khuyến mãi giá tool có thời hạn + lịch marketing theo mùa |
| 1 | 2026-09 | `2026-09.md` | 💸 S3 lên LIVE — hoàn Lượng thật + popup báo khách khi tool trả phí hỏng |
| 1 | 2026-09 | `2026-09.md` | 🚪 Pha 2 vá phễu conversion bỏ sót 12 trang — auto-open bản mẫu vẫn sống |
| 1 | 2026-09 | `2026-09.md` | 🪦 Retire /luan-giai.html — 301 về /app/luan-giai + card index.html lệch văn phong |
| 1 | 2026-09 | `2026-09.md` | 🏷️ Productize luận giải Pha 4 (một phần) — copy tường trả tiền nói rõ có PDF + email |
| 1 | 2026-09 | `2026-09.md` | 🎁 Productize luận giải — sửa PDF câm dấu · thẻ "Báo cáo đã sẵn sàng" · cổng nhận email |
| 1 | 2026-09 | `2026-09.md` | 🔪 Pha 3 vá phễu conversion — cắt giữa phần 2 · ảnh cho phần khoá · mục lục cá nhân · thanh CTA dính |
| 1 | 2026-09 | `2026-09.md` | 🚪 Pha 2 vá phễu conversion — gỡ auto-open bản mẫu, form là màn hình đầu |
| 1 | 2026-09 | `2026-09.md` | 💰 Pha 1 vá phễu conversion — hạ giá QR 250→100 Lượng + deep link/copy/đếm ngược lên đầu modal |
| 1 | 2026-09 | `2026-09.md` | 📧 5 loại email còn thiếu: hoá đơn, PDF luận giải, reminder, cross-sell, broadcast |
| 1 | 2026-09 | `2026-09.md` | 📊 Pha 0 vá phễu conversion — 4 chỗ đo đang mù: preview_shown/unlock_click khách đăng nhập, bộ event QR, chay_moi |
| 1 | 2026-09 | `2026-09.md` | 🐛 Đăng ký lại bằng email ĐÃ TỒN TẠI báo nhầm "đã gửi email xác nhận" |
| 1 | 2026-09 | `2026-09.md` | 📧 Hạ tầng email — Resend nguồn duy nhất, chống trùng + unsubscribe |
| 1 | 2026-09 | `2026-09.md` | 📖 Giọng luận giải Lá Số → light novel + hook mọc từ nội dung thật + cho phép diễn dịch hiện đại |
| 1 | 2026-09 | `2026-09.md` | 🗂️ Sidebar: slogan xuống hàng · số dư Lượng đậm nét · "Gần đây" → "Công cụ yêu thích" |
| 1 | 2026-09 | `2026-09.md` | 🖼️ `tong-quan` v2 thiếu ảnh ở 4 bậc tuổi ngoài `truong-thanh` — vẽ bù 24 ảnh |
| 1 | 2026-09 | `2026-09.md` | 🔢 Thần Số Học 11 → 13 chỉ số — soi đối thủ, chỉ lấy 2 phần THẬT SỰ có giá trị |
| 1 | 2026-09 | `2026-09.md` | 🐛 CI đỏ sau loạt auto-show — Playwright `page.click('#btnGo')` đụng độ với bản mẫu tự mở |
| 1 | 2026-09 | `2026-09.md` | 🏁 Auto-show sample nối xong đủ 14 tool (chốt loạt "nối hết các tool còn lại") |
| 1 | 2026-09 | `2026-09.md` | ✅ Auto-show sample cho Xem Tuổi — port `buildPhanPrompt` từ JS trình duyệt |
| 1 | 2026-09 | `2026-09.md` | ✅ Auto-show sample cho Đặt Tên Con/DN + Chọn Ngày Tốt — script sinh mẫu riêng |
| 1 | 2026-09 | `2026-09.md` | ✅ Auto-show sample cho Sổ Nhân Mạch — thêm TOOL_CONFIGS mới |
| 1 | 2026-09 | `2026-09.md` | ✅ Auto-show sample cho Duyên Nợ Tiền Kiếp — thêm TOOL_CONFIGS mới |
| 1 | 2026-09 | `2026-09.md` | ✅ Auto-show sample mở rộng sang Chu Trình Cuộc Đời + Vận Hạn Năm |
| 1 | 2026-09 | `2026-09.md` | 🔀 Footer "Lập Lá Số" trỏ nhầm `/luan-giai.html` — đổi sang `/app/luan-giai` |
| 1 | 2026-09 | `2026-09.md` | 🐌 PDF mẫu 3 tool nhiều mục nặng 4,9-5,8 MB — Chromium nhúng lại tài nguyên MỖI trang |
| 1 | 2026-09 | `2026-09.md` | 🐛 Gen sample laso lần đầu SAU khi bỏ hard paywall — `injectAndRender` bấm nhầm nút đã ẩn |
| 1 | 2026-09 | `2026-09.md` | 🔓 Đảo ngược hard paywall của laso (app-luan-giai.html) — auto-show trở lại |
| 1 | 2026-09 | `2026-09.md` | 👁️ Auto-show sample ngay khi vào trang (day-con/nguoi-khac/huong-nghiep-tre/chan-dung-vo-chong/chan-dung-tien-kiep) |
| 1 | 2026-09 | `2026-09.md` | 🖼️ PDF "Xem mẫu" + SampleHint cho 2 tool sinh ẢNH (chan-dung-vo-chong/tien-kiep) |
| 1 | 2026-09 | `2026-09.md` | 🔓 Gỡ placeholder "Xem bản mẫu" (SampleHint) cho 3 tool đã có PDF mẫu |
| 1 | 2026-09 | `2026-09.md` | 🖨️ PDF "Xem mẫu" chụp trang thật — mở rộng sang 3 tool `phan` |
| 1 | 2026-09 | `2026-09.md` | 🐛 Bộ lọc nhiễu "postMessage" (#785) vẫn lọt — neo `^` sai vì browser tự thêm "Uncaught " |
| 1 | 2026-09 | `2026-09.md` | 🗂️ Sidebar bỏ danh sách công cụ, gộp Hồ sơ lên đầu + Sổ lá số theo nhóm |
| 1 | 2026-09 | `2026-09.md` | 🚨 `security_audit()` báo giả "cày quà đăng ký" cho hộ dùng chung thiết bị |
| 1 | 2026-09 | `2026-09.md` | 🖨️ PDF "Xem mẫu" — từ tự dựng HTML rời sang CHỤP ĐÚNG trang thật |
| 1 | 2026-09 | `2026-09.md` | 📊 Digest dùng tool thêm mục Top user hoạt động nhiều nhất |
| 1 | 2026-09 | `2026-09.md` | 📣 Báo NGAY qua Telegram+WhatsApp: đăng ký mới · dùng tool (kể cả ẩn danh) · trả tiền |
| 1 | 2026-09 | `2026-09.md` | 🚨 Cảnh báo lỗi JS phía client GẦN-THỜI-GIAN-THỰC — nối nốt phần Sentry để dở |
| 1 | 2026-09 | `2026-09.md` | 🐛 PDF "Xem mẫu" của 3 tool in tên khoá JSON thô thay vì tiêu đề tiếng Việt |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Luận Giải Lá Số: bỏ nốt mở-từng-phần bán lẻ — chỗ sót lại của lần hỏi trước |
| 1 | 2026-09 | `2026-09.md` | 🐛 QR chuyển khoản tại chỗ nổ LẦN HAI thật — gọi trùng do race, vá tận gốc CẢ topup.html |
| 1 | 2026-09 | `2026-09.md` | 📝 QR chuyển khoản tại chỗ: chốt KHÔNG tự xử lý chuyển dư/thiếu, chỉ thêm chữ nhắc |
| 1 | 2026-09 | `2026-09.md` | 🔧 QR chuyển khoản tại chỗ cấp THIẾU Lượng — sai đơn giá quy đổi |
| 1 | 2026-09 | `2026-09.md` | 🐛 #760 kiểm tra lại: QR tại chỗ + deep link app ngân hàng — nạp thành công nhưng "chạy ra blank" |
| 1 | 2026-09 | `2026-09.md` | 💳 QR chuyển khoản tại chỗ cho khách vô danh khi bấm "Mở khoá" |
| 1 | 2026-09 | `2026-09.md` | 🎁 day-con/nguoi-khac/huong-nghiep-tre — khách ĐÃ đăng nhập cũng được xem bản xem trước trước khi trả tiền |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Vận Hạn 12 Tháng Tới — bỏ bán lẻ từng phần, chuyển sang blur+CTA gộp như Chu Trình Cuộc Đời |
| 1 | 2026-09 | `2026-09.md` | 🔔 Pop-up "Nạp ngay" trên topup.html cho ý định mở khoá — banner tĩnh dễ bị lướt qua |
| 1 | 2026-09 | `2026-09.md` | 🐛 Mất trắng form sau khi nạp Lượng — lỗ hổng lan RỘNG hơn tưởng: 5 tool nữa |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Chân Dung Vợ Chồng: ảnh dummy sai phong cách + xác nhận lại đường unlock |
| 1 | 2026-09 | `2026-09.md` | 💰 Sàn giá 50.000đ/tool — nâng 35 tool đang bán dưới sàn lên 100 Lượng |
| 1 | 2026-09 | `2026-09.md` | 🐛 Bấm "Mở bản đầy đủ" không chạy gì: tấm khoá mềm dựng vào chỗ đã ẩn |
| 1 | 2026-09 | `2026-09.md` | 🐛 Anonymous user hết Lượng giữa chừng: mất trắng form + tường thiếu giá VNĐ + orb lệch mép |
| 1 | 2026-09 | `2026-09.md` | 🐞 Round chạy thật cuối — 2 lỗi paywall thật tìm thấy trên Chu Trình Cuộc Đời, đã vá |
| 1 | 2026-09 | `2026-09.md` | 🧰 Chuẩn bị "round chạy thật cuối" — mở rộng script sinh mẫu sang 5 tool nữa |
| 1 | 2026-09 | `2026-09.md` | 🎬 Chu Trình Cuộc Đời — CTA lặp lại mỗi box mờ, orb to/giữa/nhanh, script sinh mẫu |
| 1 | 2026-09 | `2026-09.md` | 🔑 Gemini 429 trong sandbox KHÔNG phải hết credit thật — key riêng của phiên |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Chu Trình Cuộc Đời — 1 nút mở cả bó thay 9 nút riêng, blur nội dung THẬT thay ô rỗng |
| 1 | 2026-09 | `2026-09.md` | 🗣️ Ô "Nên làm" nói tiếng đời thường — và cái bẫy "cắt trước khi lọc" |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Sửa nguồn ảnh dummy: Pixabay → sinh THẬT bằng chính pipeline sản phẩm |
| 1 | 2026-09 | `2026-09.md` | 🖼️ Pha 4 (chốt): ảnh minh hoạ MỜ cho 3 tool sinh ảnh — đúng giới tính, 0đ |
| 1 | 2026-09 | `2026-09.md` | 🎁 Pha 4: free-preview thật cho Chu Trình Cuộc Đời — phần 1 (engine 14) đọc AI miễn phí |
| 1 | 2026-09 | `2026-09.md` | 🔴 Pha 4: `/api/van-han-nam` KHÔNG có chốt thanh toán — curl thẳng là AI miễn phí vô hạn |
| 1 | 2026-09 | `2026-09.md` | 🔧 Pha 4 (khởi động): chu-trinh-cuoc-doi vẫn làm mờ nội dung miễn phí — bug Pha 1 sót lại |
| 1 | 2026-09 | `2026-09.md` | 🧩 Pha 3 hard paywall — nhân bản sang 3 tool nữa: nguoi-khac, huong-nghiep-tre |
| 1 | 2026-09 | `2026-09.md` | 🧩 Pha 3 hard paywall — tool "một prompt" cắt theo TRƯỜNG, pilot trên Dạy Con |
| 1 | 2026-09 | `2026-09.md` | 💵 Pha 2 hard paywall — 1 Lượng ≈ 500đ, giữ giá gói và nâng số Lượng |
| 1 | 2026-09 | `2026-09.md` | 💰 Hard paywall Pha 1 — Luận Giải cho đọc thật 2 phần rồi mới dựng tường |
| 1 | 2026-09 | `2026-09.md` | 📊 Sổ chi phí rail nói ngược sự thật: 9/9 đường thoát ghi sai hoặc không ghi |
| 1 | 2026-09 | `2026-09.md` | 📢 Baseline TBT phát hiện lỗ Ads: /la-so.html + /la-so-v2.html chạy prod 0 GA4/Ads/Meta Pixel |
| 1 | 2026-09 | `2026-09.md` | 🩹 Áp migration `viral_applied` lên prod — và lý do "tránh lastmod" hoá ra sai |
| 1 | 2026-09 | `2026-09.md` | 🧾 Sổ nợ CLAUDE.md — gộp 2/3 bảng chủ đề, dựng cron viết lại `seo_pages` bằng viral-core |
| 1 | 2026-09 | `2026-09.md` | 🦶 Footer gọn lại theo nav thật — và `footer.js` hoá ra là code chết |
| 1 | 2026-09 | `2026-09.md` | 📐 Đo khối "TỔ HỢP SAO": bước cắt top-8 trung tính về mã, KHÔNG trung tính về kết quả |
| 1 | 2026-09 | `2026-09.md` | 🪧 Gỡ "AI" khỏi toàn bộ chữ hiển thị — giữ nguyên ba trang pháp lý |
| 1 | 2026-09 | `2026-09.md` | 🔈 Mobile vòng 11: nút Gửi của rail không có tên cho trình đọc màn hình |
| 1 | 2026-09 | `2026-09.md` | 🔠 Mobile vòng 13: Be Vietnam Pro tự lưu trữ — và một nhánh A/B là ảo hoàn toàn |
| 1 | 2026-09 | `2026-09.md` | 🎈 Mobile vòng 12: `#wsFab` — giả thuyết sai, bản vá thật là giữ chỗ 200px |
| 1 | 2026-09 | `2026-09.md` | 📏 Mobile vòng 10: prod xác nhận vòng 9 — phần dư 0,001 là margin thoát ra ngoài |
| 1 | 2026-09 | `2026-09.md` | 🧯 Mobile vòng 9: bản vá vòng 8 không chạy trên prod — chỗ giữ `#tuviFormHost` mới là bản vá thật |
| 1 | 2026-09 | `2026-09.md` | ⏳ Mobile vòng 8: `#tuviFormHost` không cần khung chờ — chỉ cần `defer` |
| 1 | 2026-09 | `2026-09.md` | 🎴 Thẻ Vận Hôm Nay: 4 bức thuỷ mặc thay thẻ navy — và `@media` không bao giờ khớp trong cột 360px |
| 1 | 2026-09 | `2026-09.md` | 🧭 Mobile vòng 7: giữ chỗ thanh nav — và một trang mất sạch nav |
| 1 | 2026-09 | `2026-09.md` | 🧭 Mobile vòng 6: cú 0,071 đứng yên 6 lượt đo hoá ra là thanh nav dựng bằng JS |
| 1 | 2026-09 | `2026-09.md` | 📐 Mobile vòng 5: nút "✦ Hỏi" khai sai chỗ — 31px dịch trên MỌI trang shell |
| 1 | 2026-09 | `2026-09.md` | 🔤 Mobile vòng 4: tự lưu trữ Noto Serif + `font-display: optional` |
| 1 | 2026-09 | `2026-09.md` | 📱 Mobile vòng 3: `.intro-card` tĩnh cho 48 trang còn lại — máy đo, máy sửa |
| 1 | 2026-09 | `2026-09.md` | 📱 Mobile vòng 2: `#statusSlot` + `.intro-card` — và bằng chứng preview nói dối về CLS |
| 1 | 2026-09 | `2026-09.md` | 📱 Rà soát mobile: dựng bộ đo Lighthouse rồi vá 5 chỗ theo đúng thứ nó chỉ |
| 1 | 2026-09 | `2026-09.md` | 🔧 P2 — `liveText` share đủ chữ nhưng vỡ bố cục: chuyển sang `domShareBlocks` theo từng phần |
| 1 | 2026-09 | `2026-09.md` | 🀄 Lá số thêm dòng Âm/Dương Nam/Nữ · Thuận/Nghịch Lý — so trực tiếp ảnh phần mềm Thiên Lương |
| 1 | 2026-09 | `2026-09.md` | 🚀 Tứ Hóa Phi Tinh — box hiển thị lên nốt 2 bề mặt còn thiếu (luan-giai.html + trang SEO) |
| 1 | 2026-09 | `2026-09.md` | 🔍 Nút Chia Sẻ 4 tool luận sâu: từ "tóm tắt 3-4 dòng" thành "y hệt màn hình đang xem" |
| 1 | 2026-09 | `2026-09.md` | 🔍 Tử Bình: Opus cắt giữa câu 17% — chưa ai thấy vì tool chưa có lượt nào |
| 1 | 2026-09 | `2026-09.md` | 🔀 Gemini 3.8 Flash lên primary cho toàn bộ luận giải, Opus 5 xuống lưới đỡ |
| 1 | 2026-09 | `2026-09.md` | 💰 Giá Gemini ghi bằng NỬA giá thật · lên 3.8 Flash · tách khối đại vận |
| 1 | 2026-09 | `2026-09.md` | 📖 `iconHtml()` trả SVG KHÔNG CỠ — chèn trần ở đâu là nở full ở đó |
| 1 | 2026-09 | `2026-09.md` | 🔒 Tour onboarding nhốt người dùng trên mobile — thiếu đúng MỘT bước kẹp |
| 1 | 2026-09 | `2026-09.md` | 🚪 Bản mẫu TỰ MỞ — nút bấm không gỡ được cái rào nó sinh ra để gỡ |
| 1 | 2026-09 | `2026-09.md` | 💸 A/B mù 48 bản: hạ `effort` xuống `low` — rẻ 39%, chữ ra nhiều hơn |
| 1 | 2026-09 | `2026-09.md` | 🧠 Token NGHĨ ăn chung trần với token CHỮ — nguyên nhân gốc của 7,9% phần cụt |
| 1 | 2026-09 | `2026-09.md` | ✂️ 72% bản luận ĐÃ BÁN có phần cụt giữa câu — không dòng code nào đọc `stop_reason` |
| 2 | 2026-09 | `2026-09.md` | 🎣 Ví dụ thật trước form landing `/app/luan-giai` — và một con số tôi đã báo SAI |
| 1 | 2026-09 | `2026-09.md` | 🎯 Google Ads có traffic thật, 0 sign up — track.js không bắt gclid, đếm lẫn vào "(none)" |
| 1 | 2026-08 | `2026-08.md` | 👤 Guest checkout bằng Supabase Anonymous Sign-ins |
| 1 | 2026-08 | `2026-08.md` | 🩹 `.hkl-src` lộ code ra ngoài + hook thật sang Chu Trình Cuộc Đời |
| 1 | 2026-08 | `2026-08.md` | 🎣 Teaser luận giải: điểm số suông không tò mò + 3 thẻ điểm vỡ dòng trên màn hẹp |
| 1 | 2026-08 | `2026-08.md` | 💳 Webhook PayPal câm — sự kiện chỉ giao cho webhook thuộc ĐÚNG app đã tạo đơn |
| 1 | 2026-08 | `2026-08.md` | 🔓 Pha 5 — 7/10 tool "ineligible" hoá ra CÓ dữ liệu free bị bỏ phí |
| 2 | 2026-08 | `2026-08.md` | 🏁 Pha 4 — "Làm hết đi": 7 tool thêm hook, 7 tool skip vì ĐÃ hook sẵn, 10 tool loại |
| 3 | 2026-08 | `2026-08.md` | 📚 Dọn thư viện + 🔴 lời mời chỉ nằm trên MỘT trong HAI tường (2026-08-26) |
| 2 | 2026-08 | `2026-08.md` | 🗂️ Pha 4 — hook nguoi-khac bằng chính tinh cung Mệnh — route.ts đã tự gọi tên đúng thứ được hé |
| 2 | 2026-08 | `2026-08.md` | 🧭 Pha 4 — hook huong-nghiep-tre, và ca ĐẦU TIÊN bị loại khỏi Pha 4 (nhan-mach) |
| 3 | 2026-08 | `2026-08.md` | 👶 Pha 4 — hook day-con bằng MỘT chất năng khiếu, tường vốn là MỜ không phải ẨN |
| 4 | 2026-08 | `2026-08.md` | 🌄 Pha 4 — hook van-han-nam bằng ĐÚNG cặp lifeArc/daiVanDinh/daiVanDay đã cất dành |
| 5 | 2026-08 | `2026-08.md` | 💼 Pha 4 — hook cong-so bằng MỘT mặt trong 12, không dựng lại radar |
| 6 | 2026-08 | `2026-08.md` | 🎭 Pha 4 — hook chan-dung-tien-kiep bằng Lục Giác Mệnh, KHÔNG động vào tuổi đã bị giấu |
| 7 | 2026-08 | `2026-08.md` | 🖼️ Pha 4 — rải hook sang chan-dung-vo-chong, đọc gate TRƯỚC khi chọn fact |
| 8 | 2026-08 | `2026-08.md` | 🎯 Hook của luan-giai hứa nhầm sản phẩm — đại vận đã tách sang tool khác |
| 9 | 2026-08 | `2026-08.md` | 🔓 Tầng hook workspace — Pha 3, dời lằn ranh free/paid của luan-giai |
| 10 | 2026-08 | `2026-08.md` | 🪝 Tầng hook workspace — Pha 0-2, chart im lặng không hiện vì sai shape tham số |
| 11 | 2026-08 | `2026-08.md` | 🎂 Cắm khối "Ai Sinh Cùng Ngày" vào 8 trang nữa — chặn ở lượt import lớn (classifier an toàn) |
| 12 | 2026-08 | `2026-08.md` | ✍️ Bút Tướng — thêm "ký theo chữ nào trong tên?", CHỈ để narrate |
| 13 | 2026-08 | `2026-08.md` | 🪝 Bút Tướng — gắn `arcDoc` (họ 3) vào bài luận, đã thiếu HẲN lớp hook |
| 14 | 2026-08 | `2026-08.md` | ✍️ Bút Tướng — tool xem chữ ký, engine đo 6 trục chạy Ở CLIENT |
| 15 | 2026-08 | `2026-08.md` | 🆓 UI "Số Đẹp" — 100% client-side, KHÔNG chạm LLM/route/paywall |
| 16 | 2026-08 | `2026-08.md` | 🎲 Generator "Số Đẹp" — gợi ý số bằng random-walk có seed, 0đ |
| 17 | 2026-08 | `2026-08.md` | 🔢 Engine "Số Đẹp" — Bát Tinh + Quẻ Dịch + Ngũ Hành + Âm Dương, 0đ |
| 18 | 2026-08 | `2026-08.md` | 🀄 Bảng Du Niên Bát Trạch — 3 bản chép tay tự mâu thuẫn, nay SINH bằng thuật toán |
| 19 | 2026-08 | `2026-08.md` | 💸 Rail chat gỡ carve-out Opus primary — quay về Gemini Flash toàn bộ |
| 20 | 2026-08 | `2026-08.md` | 🔀 Kimi K3 xuống lưới đỡ cuối cùng, Opus 5 primary cho 7 tool "luận giải" |
| 21 | 2026-08 | `2026-08.md` | 🧭 Coachmark 3 điểm → 6–7 điểm — đi hết các mặt chính của sản phẩm |
| 22 | 2026-08 | `2026-08.md` | 🚀 "Khởi Hành" thay M3 + coachmark 3 điểm — onboarding cho web |
| 23 | 2026-08 | `2026-08.md` | 🔄 Card "Khoe Kết Quả" trong Nhiệm Vụ → "Chia Sẻ" — #599 đã gỡ nút, câu hỏi đo click |
| 24 | 2026-08 | `2026-08.md` | 🏆 Tab "Nhiệm Vụ" trong Tài Khoản — gom Khởi Hành, Mời Bạn, lịch sử Khoe Kết Quả |
| 25 | 2026-08 | `2026-08.md` | 📣 Track Quest/Gamification — "Khoe Kết Quả" + "Rủ so lá số" |
| 26 | 2026-08 | `2026-08.md` | ✂️ Audit `trim_la_so` — chỉ CÒN 1 chỗ cắt thật, đã bỏ |
| 27 | 2026-08 | `2026-08.md` | 📣 TRACK DIGITAL MARKETING — 14/14 mục, và 3 giả định của tôi bị SỐ ĐO bác |
| 28 | 2026-08 | `2026-08.md` | 💰 Track Tối Ưu Chi Phí Opus — Code #1 + #2 đã push lên PR #585 (chờ merge+deploy), #3 vẫn chặn |
| 29 | 2026-08 | `2026-08.md` | 🌙 Vận Hạn 12 Tháng đổi sang KHUNG THÁNG ÂM — hết cảnh "nửa đầu / nửa sau" |
| 30 | 2026-08 | `2026-08.md` | 🌙 Rail `tra_nguyet_van` đổi sang tháng ÂM — nốt "đường dùng chung" đã né ở PR trước |
| 31 | 2026-08 | `2026-08.md` | ⏱️ Timeout 30 giây: KHÔNG phải đường tiền, và engine vô can |
| 32 | 2026-08 | `2026-08.md` | 🔤 Ảnh OG: chẩn đoán vòng 1 SAI, bản vá của tôi đẻ ra lỗi MỚI |
| 33 | 2026-08 | `2026-08.md` | 📡 BẢN ĐỒ 8 KÊNH SOCIAL — audit trước khi ráp Telegram + vá Facebook |
| 34 | 2026-08 | `2026-08.md` | 🔮 Thêm lớp DỰ BÁO vào arc ô GIỮA — và arc ô giữa KHÔNG phải 5 lớp |
| 35 | 2026-08 | `2026-08.md` | 🖼️ Ảnh preview link chia sẻ HỎNG 108 lượt/tuần — và chẩn đoán ĐẦU của tôi SAI |
| 36 | 2026-08 | `2026-08.md` | 📅 Tool MỚI "Vận Hạn 12 Tháng Tới" — và một lỗi CỔ PHÁP sai 11,4% số ngày |
| 37 | 2026-08 | `2026-08.md` | 🪝 VIRAL CORE cho 2 cron viết bài SEO — và nó ĐÃ CÓ SẴN trong repo |
| 38 | 2026-08 | `2026-08.md` | 🧱 Lượt render THẬT đầu tiên TRƯỢT — kho nền nằm ngoài git |
| 39 | 2026-08 | `2026-08.md` | 🔁 Vòng lặp trả bản CUỐI chứ không phải bản TỐT NHẤT · token TikTok · và pipeline CHƯA CHẠY THẬT lượt nào |
| 40 | 2026-08 | `2026-08.md` | 🏭 RÁP PIPELINE ĐĂNG CLIP — và cổng 2 KHÔNG chặn như tôi tưởng |
| 41 | 2026-08 | `2026-08.md` | 🎬 GỠ nhân vật, thay bằng NỀN VIDEO — nhân vật sai VAI chứ không chỉ xấu |
| 42 | 2026-08 | `2026-08.md` | 🏃 Nhịp ĐO ĐƯỢC là quá chậm · 14 tư thế · cảnh HAI người |
| 43 | 2026-08 | `2026-08.md` | 🕺 Nhân vật BIẾT CỬ ĐỘNG + 20 đạo cụ — và 4 lỗi chỉ lộ khi SOI KHUNG HÌNH |
| 44 | 2026-08 | `2026-08.md` | ✍️ ARC RA TỚI BẢN LUẬN GIẢI — `arcDoc` KHÁC `LUAN_ARC`, đừng dùng lẫn |
| 45 | 2026-08 | `2026-08.md` | 💸 Đường trả thưởng giới thiệu CHẾT TỪ LÚC VIẾT RA — `catch {}` giấu 6 ngày |
| 46 | 2026-08 | `2026-08.md` | 🤖 ĐỌC SỐ TRAFFIC: luôn dùng bản `_human` |
| 47 | 2026-08 | `2026-08.md` | 🩺 "sức khoẻ" gõ lối CŨ thì TRƯỢT bộ dò chủ đề — 3 bản chép tay cùng dính |
| 48 | 2026-08 | `2026-08.md` | 🔤 BIÊN TỪ KHÔNG CỨU ĐƯỢC TIẾNG VIỆT — mẫu phải là CỤM |
| 49 | 2026-08 | `2026-08.md` | 🔐 7 hàm SECURITY DEFINER hở `search_path` — và BỘ DÒ KHÔNG HỀ CANH NÓ |
| 50 | 2026-08 | `2026-08.md` | 🔐 Vá nốt 44 hàm SECDEF — và BỘ DÒ CỦA CHÍNH TÔI vẫn mù với lớp lỗi này |
| 51 | 2026-08 | `2026-08.md` | ✍️ 75% PROMPT LÀ LUẬT GIỌNG — arc 5 lớp THAY 3 bản bố cục chồng nhau |
| 52 | 2026-08 | `2026-08.md` | 🖼️ Hội đồng CHẤM HÌNH mà KHÔNG NHÌN THẤY HÌNH — và kho ảnh thật |
| 53 | 2026-08 | `2026-08.md` | 🧺 Kho ảnh THẬT + vá `buildTimeline`: hội đồng cuối cùng cũng nhìn thấy hình |
| 54 | 2026-08 | `2026-08.md` | 🎞️ Tuyển lại kho theo BRIEF + một-ảnh-một-clip |
| 55 | 2026-08 | `2026-08.md` | 🏭 Khâu dựng clip lên GitHub Actions — và một phép kiểm TÔI ĐẶT TÊN SAI |
| 56 | 2026-08 | `2026-08.md` | 📤 Đường clip ra kho — và KHÔNG đưa service key vào Actions |
| 57 | 2026-08 | `2026-08.md` | 🎬 18/18 công cụ miễn phí có kịch bản clip + công thức quay |
| 58 | 2026-08 | `2026-08.md` | 🎟️ Câu kết clip đọc TÊN MIỀN + MÃ, và bảng mã khuyến mãi |
| 59 | 2026-08 | `2026-08.md` | 🫂 Rail thành "Trò chuyện với Thầy" — 4 tầng, và vòng vá NHỊP HỘI THOẠI |
| 60 | 2026-08 | `2026-08.md` | 📺 3 video CÔNG KHAI lên NHẦM KÊNH — và không dòng code nào sai |
| 61 | 2026-08 | `2026-08.md` | 📘 Facebook: 33 bài, **0 bài từng đăng được** — lời khuyên chung chung |
| 62 | 2026-08 | `2026-08.md` | ▶️ "Chạy ngay" trả *Unknown job* — cùng một lỗi, lần thứ BA |
| 63 | 2026-08 | `2026-08.md` | ✏️ Kho hết CHỈ ĐỌC: sửa bài + trạng thái xuất bản |
| 64 | 2026-08 | `2026-08.md` | 📚 Kho Nội Dung: 1.140 tác phẩm, **15 từng ra khỏi website** |
| 65 | 2026-08 | `2026-08.md` | 📊 Số liệu nền tảng: YouTube đi bằng API KEY, KHÔNG dùng OAuth |
| 66 | 2026-08 | `2026-08.md` | 🕰️ Xác Định Giờ Sinh VỨT ĐI dữ kiện nó vừa bán — và sổ lá số dò form theo TÊN |
| 67 | 2026-08 | `2026-08.md` | 🔘 "Ko thấy nút Sửa ở đâu?" — NÚT CÓ, LỜI CHỈ ĐƯỜNG MỚI LÀ THỨ HỎNG |
| 68 | 2026-08 | `2026-08.md` | 🔌 `mcp-handler` 1 → 2: gỡ đúng cái workaround của chính mình |
| 69 | 2026-08 | `2026-08.md` | 🀄 Lục Nhâm CŨNG liệt kê được từ vựng — và lộ 3 chỗ rò |
| 70 | 2026-08 | `2026-08.md` | 🧷 Máy canh cho nhóm `wrap` — và nó lòi ra 13 trường + 1 lỗi #475 sót |
| 71 | 2026-08 | `2026-08.md` | 🧹 "2 tool mỏng quá" — CẦU CÓ THẬT, mình dựng SAI HÌNH DẠNG |
| 72 | 2026-08 | `2026-08.md` | 💾 "Chạy lại vẫn ra lá số cũ" — TÔI QUÊN BUMP `SHAPE` ở #475 |
| 73 | 2026-08 | `2026-08.md` | 🀄 QUÉT MẪU chỉ chứng minh được thứ mẫu CHẠM TỚI |
| 74 | 2026-08 | `2026-08.md` | 🔁 "Đã check hết chưa?" — CHƯA, và 4 tool nữa dính |
| 75 | 2026-08 | `2026-08.md` | 🀄 Rà tool khác cùng họ lỗi → Bát Tự: rail KHÔNG hề nhận Thập Thần |
| 76 | 2026-08 | `2026-08.md` | 🔴 `tsc --noEmit` XANH KHÔNG CHỨNG MINH `next build` CHẠY |
| 77 | 2026-08 | `2026-08.md` | 🔗 Luận Giải 24 phần bỏ qua data engine — MỐC SECTION HỎNG, bộ cắt CÂM |
| 78 | 2026-08 | `2026-08.md` | 🧭 Tool MỚI: Hướng Nghiệp Sớm Cho Con |
| 79 | 2026-08 | `2026-08.md` | 🧱 TypeScript 7 GỠ HẲN API BIÊN DỊCH — bump là vỡ bản dựng prod |
| 80 | 2026-08 | `2026-08.md` | 🧪 CI đo BẢN CŨ chứ không đo PR — cả 3 workflow sang preview |
| 81 | 2026-08 | `2026-08.md` | 🔐 Rail đòi ĐĂNG NHẬP với người ĐANG đăng nhập — đồng hồ ví chốt quá sớm |
| 82 | 2026-08 | `2026-08.md` | 🐞 Dạy Con: khung mới KHÔNG hiện — vì `portrait_cache` không có phiên bản SHAPE |
| 83 | 2026-08 | `2026-08.md` | 🧹 Vá nốt hai món nợ: rail cũ vô hình + `animation` trỏ vào keyframe ma |
| 84 | 2026-08 | `2026-08.md` | 🧒 Dạy Con: khung "5 TRỤC · 8 CHẤT" — bản luận có xương sống |
| 85 | 2026-08 | `2026-08.md` | 🖨️✦ Lưu PDF + orb mời hỏi — cùng đưa lên tầng SHELL |
| 86 | 2026-08 | `2026-08.md` | ⏱️ ETA TỰ HIỆU CHỈNH + `llm_usage` cuối cùng cũng có THỜI LƯỢNG |
| 87 | 2026-08 | `2026-08.md` | 🔗 Chia sẻ workspace: tính năng của SHELL, không phải của từng tool |
| 88 | 2026-08 | `2026-08.md` | 📏 LUẬT CHỈ BÁO CHỜ + mở orb ra toàn site |
| 89 | 2026-08 | `2026-08.md` | 🧭 Tử Vi Công Sở: thêm TẦNG NHÁNH NGHỀ |
| 90 | 2026-08 | `2026-08.md` | ✨ Orb chờ AI + `innerHTML` mỗi giây PHÁ animation |
| 91 | 2026-08 | `2026-08.md` | 🗺️ Sitemap: `lastmod` đang NÓI DỐI 647 URL mỗi ngày |
| 92 | 2026-08 | `2026-08.md` | 🕘 7 tool KHÔNG HỀ có lịch sử — và nhãn phiên suýt nói sai người |
| 93 | 2026-08 | `2026-08.md` | 🌓 Dark mode cho trang Tài khoản — gỡ nốt cái đảo sáng |
| 94 | 2026-08 | `2026-08.md` | 🌗 Dark mode: MÀU THƯƠNG HIỆU LÀ MẶT NỀN, đừng dùng làm chữ |
| 95 | 2026-08 | `2026-08.md` | 🕘 "Phiên gần đây": nhãn mô tả LÁ SỐ trong khi cái phân biệt là HỘI THOẠI |
| 96 | 2026-08 | `2026-08.md` | 🎯 M3 — Nhiệm vụ onboarding: đổi CÙNG khoản tiền lấy được gì |
| 97 | 2026-08 | `2026-08.md` | 🔤 Font lạc bầy + nhãn radar bị cắt ở Công Sở |
| 98 | 2026-08 | `2026-08.md` | 🧩 `npm run dev` thiếu bước dựng engine — và nó hỏng theo kiểu ĐÁNH LỪA |
| 99 | 2026-08 | `2026-08.md` | 🔒 Tấm khoá tính thử CẮT MẤT NÚT MỞ |
| 100 | 2026-08 | `2026-08.md` | 🧩 CSS CỦA TRANG ĐÈ VỠ FORM DÙNG CHUNG |
| 101 | 2026-08 | `2026-08.md` | 🔔 R1a — NỐI LẠI kênh nhắc hằng ngày |
| 102 | 2026-08 | `2026-08.md` | 🗂️ Ba bề mặt đọc chung MỘT cách xếp công cụ |
| 103 | 2026-08 | `2026-08.md` | 👥 Duyên Nợ Tiền Kiếp: 2 → tối đa 5 lá số |
| 104 | 2026-08 | `2026-08.md` | 🖼️ W1b — TÍNH THỬ MIỄN PHÍ cho 2 TOOL CHÂN DUNG |
| 105 | 2026-08 | `2026-08.md` | 🧑‍🤝‍🧑 Duyên Nợ Tiền Kiếp: nhân vật nào là lá số nào |
| 106 | 2026-08 | `2026-08.md` | 🔒 Trả nợ kỹ thuật: parser LLM giòn · `no-store` · 4 trang SEO |
| 107 | 2026-08 | `2026-08.md` | 📉 D1 — Phễu theo tool, và 🔴 BA HỆ TÊN TOOL ĐANG LỆCH NHAU |
| 108 | 2026-08 | `2026-08.md` | 🔓 W1 — TÍNH THỬ MIỄN PHÍ: bấm nút là tool CHẠY THẬT |
| 109 | 2026-08 | `2026-08.md` | 👶👥 T2 "Dạy Con" + T3 "Sổ Nhân Mạch" |
| 110 | 2026-08 | `2026-08.md` | 💸 Duyên Nợ Tiền Kiếp trừ tiền HAI LẦN — 3 lỗi chồng nhau |
| 111 | 2026-08 | `2026-08.md` | ⏳ Ảnh chậm gấp đôi vì ĐỔI MODEL, không phải hồi quy |
| 112 | 2026-08 | `2026-08.md` | 💼 Track click108 → tool MỚI "Tử Vi Công Sở" |
| 113 | 2026-08 | `2026-08.md` | 📸 Vận hôm nay: poster đủ thông tin · QR đo được · nhập lá số tại chỗ |
| 114 | 2026-08 | `2026-08.md` | 🔢 Track repo thần số học → vá 3 lỗi + mở 4→11 chỉ số |
| 115 | 2026-08 | `2026-08.md` | 🀄 Track repo Trung Quốc → Mai Hoa + Kỳ Môn + ảnh 9:16 |
| 116 | 2026-08 | `2026-08.md` | 🌌 Nâng 4 tool bằng mingyu-core + tool chiêm tinh Tây |
| 117 | 2026-08 | `2026-08.md` | 📅 Thẻ "Vận hôm nay" — và 🔴 3 công cụ đang tính SAI CAN CHI NGÀY |
| 118 | 2026-08 | `2026-08.md` | 🎴 Quẻ Phục Hy bằng hình — 64 tranh + cổ pháp đọc quẻ |
| 119 | 2026-08 | `2026-08.md` | 🧰 Admin: tách trang · mobile · GIỮ PHIÊN đăng nhập |
| 120 | 2026-08 | `2026-08.md` | 📡 M3b — 3 kênh auto THẬT: Instagram · Threads · Telegram channel |
| 121 | 2026-08 | `2026-08.md` | 🌱 Trợ lý seeding group — máy soạn, NGƯỜI dán |
| 122 | 2026-08 | `2026-08.md` | 📹 Track Media Pipeline — kênh phân phối, KHÔNG phải SEO |
| 123 | 2026-08 | `2026-08.md` | 🧭 Track CMO skills — brand-check, từ khoá, SEO |
| 124 | 2026-07 | `2026-07.md` | 🎙️ CMO SKILLS — B1 Brand Voice XONG, và 2 tiền đề của brief là SAI |
| 125 | 2026-07 | `2026-07.md` | 💸 ĐO DOANH THU ĐANG BỊA 78% |
| 126 | 2026-07 | `2026-07.md` | 🎨 Trang topup dựng lại + ĐƯỜNG ICON DÙNG CHUNG BỊ HỎNG |
| 127 | 2026-08 | `2026-08.md` | 🖼️ Sinh ảnh: gpt-image-1 → gpt-image-2 |
| 128 | 2026-07 | `2026-07.md` | 🚨 Vá cảnh báo 10:00 VN 30/07 — BỘ DÒ ĐANG NÓI DỐI |
| 122 | — | `track-cu.md` | 🧭 Marketing Autopilot + CMO Orchestrator Quân Sư |
| 130 | 2026-07 | `2026-07.md` | 🔌 Đọc GA4 từ terminal — `scripts/ga4.mjs` |
| 131 | 2026-07 | `2026-07.md` | 🧭 Ba lớp danh xưng: Quan Lộc × Mệnh × Thân — 194 → 566 |
| 132 | 2026-07 | `2026-07.md` | 🎭 Chức phận theo CẶP chính tinh — 82 → 194 danh xưng |
| 133 | 2026-07 | `2026-07.md` | 💾 Cache kết quả 2 tool chân dung theo lá số |
| 134 | 2026-07 | `2026-07.md` | 🔁 TRACK MỚI — Viral Loop cho 2 tool chân dung |
| 135 | 2026-07 | `2026-07.md` | 🏯 Tool mới — "Chân Dung Tiền Kiếp" |
| 136 | 2026-07 | `2026-07.md` | 🔀 Provider routing rail — fallback HAI CHIỀU |
| 137 | 2026-07 | `2026-07.md` | 🆕 Tool mới — "Chân Dung Vợ Chồng" |
| 131 | — | `track-cu.md` | 🟣 ĐANG LÀM — Admin Revamp + Marketing/Conversion Tracking |
| 132 | — | `track-cu.md` | 🟢 ĐANG LÀM — App-shell "/app" (không gian làm việc đa công cụ) |
| 133 | — | `track-cu.md` | 🗂️ Track cũ — Chat-first / Contract v1 (đa nền tảng) |
| 134 | — | `track-cu.md` | 🗄️ Track cũ (song song) — ISR Lá Số SEO (438K pages) |
| 142 | 2026-08 | `2026-08.md` | 💰 "Vận Hạn 12 Tháng Tới" ăn theo Code #1 — cache chia sẻ CẢ 16 lượt, không riêng 4 |
| 143 | 2026-08 | `2026-08.md` | 🗞️ Hàng đợi đề tài cạn — `topic-topup` vẫn dùng `JSON.parse` trần trong khi repo đã có bản chắc hơn |
| 144 | 2026-08 | `2026-08.md` | 📡 Tracker "đang online" trên shell — SỐ THẬT qua RPC `pulse_stats()`, không mô phỏng |
| 145 | 2026-08 | `2026-08.md` | 🎭 Tracker "đang online" — đảo ngược sang MÔ PHỎNG theo Henry, sau khi số thật ra 0/0 |
| 146 | 2026-08 | `2026-08.md` | 💳 Chuyển PayPal sang account công ty — rà đường tiền lộ 4 lỗi, `ignore-duplicates` chưa từng có tác dụng |
| 147 | 2026-08 | `2026-08.md` | 💳 PayPal live lượt đầu: thẻ hết tiền, câu báo lỗi vô dụng, webhook câm — và bẫy top-25 của log Vercel |
| 148 | 2026-08 | `2026-08.md` | 🕰️ Xác Định Giờ Sinh: hỏi trẻ em thứ chúng CÓ, thôi hỏi thứ chúng chưa có (PR #506) |
| 149 | 2026-08 | `2026-08.md` | 🔭 "Ai Sinh Cùng Ngày Với Bạn" — ĐO trước khi xây |
| 150 | 2026-08 | `2026-08.md` | 🌒 `solarToLunar` BỊA lá số cho mọi ngày trước 1900 — im lặng |
| 151 | 2026-08 | `2026-08.md` | 🎂 Cắm khối "Ai Sinh Cùng Ngày Với Bạn" vào Luận Giải + Bát Tự |
| 152 | 2026-08 | `2026-08.md` | 🖼️ Kéo ảnh người nổi tiếng về Supabase Storage — thôi hotlink Wikimedia Commons |
| 153 | 2026-08 | `2026-08.md` | 🎭 Tracker "đang online" — MÔ PHỎNG nới biên độ lên hàng nghìn, tick 5-10s |
| 154 | 2026-08 | `2026-08.md` | 📮 Hộp Thư Góp Ý trong Tài khoản — chọn KHÔNG làm chatbot sản phẩm |
| 155 | 2026-08 | `2026-08.md` | 👍👎 Lớp 1 — nút góp ý gắn NGAY dưới bản luận giải |
| 156 | 2026-08 | `2026-08.md` | 🔐 Chốt đơn chuyển khoản nguyên tử + một chuỗi nội dung CK duy nhất |
| 157 | 2026-08 | `2026-08.md` | 🔐 Đợt 3 vá `search_path` SECDEF — 2/3 hàm là HỒI QUY, không phải hàm mới |
| 158 | 2026-08 | `2026-08.md` | 📉 Meta Pixel chưa từng bắn Purchase/CompleteRegistration — Henry tắt ads vì "chả convert" |
| 159 | 2026-09 | `2026-09.md` | 🌙 P1 — sinh lại `_LUNAR_TABLE` bằng thuật toán chính xác của oracle, không chỉ "sửa tz 1968" |
| 160 | 2026-09 | `2026-09.md` | ⭐ P2 — sửa 5 bảng tra sao lệch oracle: đúng 1-2 dòng sai/bảng, không phải công thức sai |
| 161 | 2026-09 | `2026-09.md` | 🧭 P3 — Kình-Đà + Tiểu Hạn + Tứ Hóa can Canh sang trường phái Thiên Lương; La-Võng dời sang P4 |
| 162 | 2026-09 | `2026-09.md` | 🕸️ P4 — La-Võng: từ 2 sao cố định Thìn/Tuất sang NHÃN của Đà La |
| 163 | 2026-09 | `2026-09.md` | 🚀 Tứ Hóa Phi Tinh + 2 vá hiển thị mobile trên lá số |
| 164 | 2026-09 | `2026-09.md` | 🔌 Tứ Hóa Phi Tinh — nối dữ kiện vào prompt luận giải |
| 165 | 2026-09 | `2026-09.md` | 🛡️ Bộ dò `check:webdriver` — chặn tái phát GA4/Clarity/Meta Pixel đổ phiên giả từ CI |
| 166 | 2026-09 | `2026-09.md` | 🐢 Đo tốc độ mobile lần đầu bằng số thật — hoãn 3 tracker bên thứ ba tới lúc rảnh |
| 167 | 2026-09 | `2026-09.md` | 🐢 P2 — bỏ `noto-serif.css` khỏi render-blocking, 94 trang |
| 168 | 2026-09 | `2026-09.md` | 🔌 Nạp từ khoá volume thật (Google Ads Keyword Planner / TikTok Creative Center) — `/api/admin/keyword-import` |
| 169 | 2026-09 | `2026-09.md` | 🐢 P3 — bỏ `laso-chart.css` khỏi render-blocking trên 5 trang, đo bằng Playwright throttle trước khi đụng |
| 170 | 2026-09 | `2026-09.md` | 🎯 CLS thật (Clarity RUM) — khối `hookHost` sụp về 0 rồi bung ra, vá `display:none`→`visibility:hidden` trên 21 trang |
