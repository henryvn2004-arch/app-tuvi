# Thư viện người nổi tiếng trên tuviminhbao.com — thiết kế (GIAI ĐOẠN 1, chờ chỉ huy duyệt)

> Trạng thái: **CHỈ THIẾT KẾ**. Chưa viết mã triển khai, chưa ghi DB prod, chưa nạp dữ liệu.
> Mục tiêu (Henry): `/nghiem-chung[/<slug>]` và `/xac-dinh-gio-sinh[/<slug>]` hiển thị CHÍNH dữ liệu + format của
> hororacle.com/vi/library, chỉ tiếng Việt. Mọi người trong `celeb_births` đều có 23 chương luận + "đối chiếu đời thật";
> không banner, không rào đón, không nhãn khớp/trượt.
> Nguồn đọc: hororacle `main` = `8e7a4d7` (`lib/kho*.{ts,mjs}`, `lib/doi-chieu*.ts`, `lib/celeb-*.ts`, `app/[lang]/library/**`,
> `components/*`, `data/kho/*`, `data/xac-dinh-gio/*`); app-tuvi nhánh `claude/composer-luan-giai` (#1333).
> Mọi số dưới đây có ghi **[đo]** (đo trong phiên này) hoặc **[ước]** (suy từ số đo, chưa chạy thật).

## 0. Tóm tắt — 5 quyết định xin duyệt

| # | Quyết định | Khuyến nghị |
|---|---|---|
| D1 | Dữ liệu ~78 MB chỉ hororacle có | **Nạp vào Supabase** bảng `kho_ho_so` (1 dòng/người, ~230 MB JSON thô **[đo]**). Chỉ `ds.tsv.gz` + `list.tsv.gz` + bảng đổi slug (~11,5 MB) vào bundle. |
| D2 | Quy ước lịch | **CHƯA CHỐT (2026-12-08)** — Henry từng chọn "lịch theo nơi sinh", rồi chỉ huy hororacle báo chưa chốt đổi. `lib/kho/lich.mjs` là chiến lược THAY ĐƯỢC (`muoi-nuoc` mặc định · `as-recorded` · `tz-off`), xem khung đầu §4. |
| D3 | URL | Slug chuẩn `<tên-ascii>-q<qid>`; **tầng quyết định mục**: có giờ sinh → `/nghiem-chung/…`, không giờ → `/xac-dinh-gio-sinh/…`. Mọi slug cũ (5.800 cái) và mục sai → 308. |
| D4 | Ngôn ngữ khác | Chỉ `vi`. `/<locale>/nghiem-chung/*` (ja 60 bản dịch **[đo]**) → 308 về bản vi. **Cần Henry gật.** |
| D5 | API `/api/v1/nghiem-chung/<slug>` | **Giữ nguyên, không đụng** (+ giữ `store.ts`, `data/nghiem-chung/ho-so/*.json.gz` 26 MB, `nc_ho_so`). Chỉ dọn khi hororacle ngừng gọi (việc của hororacle, xem §1). |

Hai điều tôi **không tự quyết được**, cần chỉ huy/Henry trả lời trước khi làm: D4, và câu hỏi ở §7-Q1 (3.394 hồ sơ cũ có bài biên tập LLM — bỏ hẳn hay giữ?).

---

## 1. Trang hiện tại của app-tuvi: giữ gì, thay gì

Hiện trạng **[đo]**: `app/nghiem-chung/**`, `app/xac-dinh-gio-sinh/**` là `route.ts` trả HTML dựng bằng chuỗi (`lib/nghiem-chung/trang-ho-so.ts` 738 dòng,
`trang-hub.ts` 241 dòng), `force-dynamic` + `Cache-Control: s-maxage=604800, stale-while-revalidate=2592000`, đa ngôn ngữ qua header `x-tvmb-locale`. App
**không có một `page.tsx` nào** — nên hororacle (React Server Components, `app/[lang]/library/[slug]/page.tsx` 1.180 dòng + 6 component ~23 KB) phải **port sang HTML-chuỗi**, không chép nguyên.

| Thành phần hiện có | Số đo | Việc |
|---|---|---|
| `app/nghiem-chung/route.ts`, `[slug]/route.ts`, `app/xac-dinh-gio-sinh/**` | 4 file, ~13 dòng mỗi file | **THAY** thân (giữ vỏ `route.ts` + locale header) |
| `lib/nghiem-chung/trang-ho-so.ts`, `trang-hub.ts` | 738 + 241 dòng | **THAY** bằng `lib/kho/trang-nguoi.ts`, `trang-ds.ts`. Cũ xoá ở bước dọn (§6, W6), không xoá trước. |
| `app/api/v1/nghiem-chung/[slug]/route.ts` + `lib/nghiem-chung/du-lieu.ts` (194) | hororacle **ĐANG gọi** (`lib/celeb-tuvi.ts` `getTuviSo`, cache 1 ngày; lỗi → trả `null`, trang vẫn dựng) | **GIỮ SỐNG, không sửa**. Cũng giữ: `store.ts`, `db.ts`, `engine-ref.ts`, `so-engine.ts`, `types.ts`, `index.ts`, `i18n/prose.ts`, `chuoi*`, `ho-so/*.ts`, `data/nghiem-chung/ho-so/*.json.gz` (26 MB, 3.392 file), bảng `nc_ho_so` (2.406 dòng, 19 MB), `tests/unit/nghiem-chung-du-lieu.spec.ts`. |
| `data/nghiem-chung/manifest.json`, `indexed.txt` (612 dòng), `celebs.jsonl`, `doan-gio.jsonl` | | **GIỮ** làm nguồn dựng bảng đổi slug + tập "đã từng index" (§2). Sau cutover chỉ API còn dùng `ho-so/`. |
| 2 cron `app/api/cron/{nghiem-chung,xac-dinh-gio-sinh}` | đã tắt | **KHÔNG đụng, KHÔNG bật lại.** |
| `app/sitemap-nghiem-chung`, `sitemap-xac-dinh-gio-sinh`, `sitemap-trang`, `api/sitemap`, `api/cron/indexnow`, `llms*` | đọc `danhMuc()` từ manifest | **SỬA** sang `list.tsv.gz` (§5.3) |
| `next.config.mjs` `outputFileTracingIncludes` (4 khoá `/nghiem-chung*`, `/xac-dinh-gio-sinh*`, 2 sitemap) | | **SỬA**: trang mới chỉ cần `lib/composer/data/**`, 6 file engine, `data/kho/*` |
| Liên kết cứng: `public/nav.js`, `tuvi-paywall.js`, `app-gio-sinh.html`, `app-ca-nha.html`, `phuong-phap.html`, `index-sample-v3.html` | URL hub không đổi | Chỉ rà, không đổi (hub giữ nguyên đường dẫn) |

⚠️ **Chưa xác minh được (không có mạng ra tuviminhbao.com):** `outputFileTracingIncludes` **không có khoá cho `/api/v1/nghiem-chung/[slug]`**
(chỉ có cho 2 trang). Hôm nay API đọc `data/nghiem-chung/ho-so/*.json.gz` nhờ Next tự dò vết `process.cwd()` hay chỉ đọc được qua DB? Chưa biết.
**Việc đầu của W5:** gọi `curl https://www.tuviminhbao.com/api/v1/nghiem-chung/<slug cũ file>` TRƯỚC khi sửa `next.config.mjs`, ghi lại; sau deploy gọi lại, phải ra CÙNG JSON.
Muốn chắc: thêm khoá riêng cho API với đúng `./data/nghiem-chung/**` (không rộng hơn bây giờ).

**Việc phía hororacle (nhắn `@parent`, không tự làm):** hororacle đã có `soFromChart` (kho.ts) tính số từ engine vendored; nếu `getTuviSo` cũng dùng nó cho 3.394 hồ sơ cũ thì API + 26 MB + `nc_ho_so` mới dọn được. Trước đó giữ nguyên. Nếu muốn, API có thể nhận thêm slug kho `<tên>-q<qid>` — **không cần ngay** (hororacle không gọi API cho người kho).

## 2. URL và redirect

**Slug chuẩn** = `khoSlug(name, qid)` = `<ascii-tên ≤80 ký tự>-q<số qid>` (`lib/kho-slug.mjs`, ESM thuần 20 dòng — chép nguyên + test khớp từng byte với hororacle trên 290.682 tên).

**Mục theo tầng** (hororacle: `birth_time != null` ⇒ `verified`): 37.117 người có giờ **[đo, DB]** → `/nghiem-chung/<slug>`; 253.565 người không giờ → `/xac-dinh-gio-sinh/<slug>`.
Một slug chỉ phục vụ ở MỘT mục; mục kia 308 sang. Người cũ đổi mục khi ADB cho thêm giờ (đợt import 2026-12-06: +5.489 dòng thêm giờ) cũng được phủ.

Bảng quyết định của route `[slug]` (thứ tự cố định):

1. `slug` khớp `KHO_SLUG` → qid → đọc `celeb_births` (+`kho_ho_so`). Không có/`blocked` → 404.
   - tên-ascii hiện tại ≠ phần tên trong slug → 308 về chuẩn (tên đổi trong DB không làm chết link).
   - tầng ≠ mục đang đứng → 308 sang mục đúng.
2. `slug` KHÔNG khớp `KHO_SLUG` (slug cũ) → tra `data/kho/slug-cu.json` `{slugCũ: "<slugMới>:<v|t>"}` → 308 `/<mục>/<slugMới>`. **0 lượt đọc DB.** Không có → 404.
3. Tiền tố `/<locale>/` khác `vi` → 308 về đường dẫn không tiền tố (D4).

**`slug-cu.json` phải phủ ~5.800 slug, không phải 3.394** **[đo]**: manifest 3.392 + `HO_SO` viết tay 2 = 3.394 (đúng con số `lib-qid.json` của hororacle) **cộng 2.406 dòng `nc_ho_so`** do cron sinh
(mẫu: `guy-forget`→Q560175, `edgar-winter`→Q559349 — không có trong `lib-qid.json`). Hororacle xử lý nhóm DB bằng `dbQidSlugs()` lúc chạy; ta đóng băng một lần vào file (≈ 200 KB) bằng script
`scripts/kho/dung-slug-cu.mjs` (đọc manifest + `HO_SO` + `select slug,qid from nc_ho_so`, tra tên/tầng từ `celeb_births`; chỉ ĐỌC DB). Bộ dò `check:slugcu`: mọi slug trong 3 nguồn đều có mặt + trỏ về một slug chuẩn tồn tại.

**Giữ index đã có:** manifest có 2.569 hồ sơ `indexed` (+612 trong `indexed.txt`). Luật index của kho (`KHO_CONFIG`) với người không giờ cần ≥5 sự kiện hoặc có bóc Haiku — một người cũ đang index có thể rơi dưới ngưỡng và mất index khi 308 sang trang `noindex`.
Đề xuất: **tập `daIndex` (qid của mọi slug cũ đang index) luôn `indexable`** (một dòng trong `indexable()`; file `data/kho/da-index.txt` ~2.569 qid).

**Phía hororacle** đã có redirect kho→slug cũ (`libSlugOf`, `dbQidSlugs`) — hướng NGƯỢC với app-tuvi. Không xung đột vì hai site khác tên miền.

## 3. Dữ liệu ~78 MB chỉ hororacle có

### 3.1 Số đo (hororacle `data/kho/*`, đo trên shard + quét cả 256 shard)

| Tệp | Trên đĩa | Cần cho `vi`? | Ghi chú **[đo]** |
|---|---:|---|---|
| `t0/*.json.gz` (256 shard theo `qid mod 256`) | 26 MB | có | 489.671 khoá, **chỉ 189.140 là người của kho**; JSON thô của người kho 121,8 MB. Một shard: giải nén 17 ms, 0,9 MB thô |
| `wd/*.json.gz` | 32 MB | có | 290.618 khoá, 287.224 trong kho; thô 102,4 MB |
| `gio/*.json.gz` | 2,1 MB | có | 257.425 người (giờ ước đã tính sẵn); thô 2,3 MB. *(đề bài ghi 1,2 MB; đo thật 2,1 MB)* |
| `m3/*.json.gz` | 1,8 MB | có | 7.636 người top 10.000; thô 3,3 MB |
| `ds.tsv.gz` | 6,9 MB | có (danh sách) | 287.288 dòng, 19,5 MB thô; nạp vào mảng gõ kiểu: **230 ms** |
| `list.tsv.gz` | 4,4 MB | có (sitemap) | 284.882 dòng, 10,7 MB thô, 65 ms |
| `nhan/` | 11 MB | **không** (nhãn đa ngôn ngữ) | bỏ |
| `data/xac-dinh-gio/{p4,tang0,boc-haiku}` | 4,6 MB | có (đối chiếu của 3.4k người cũ) | gồm bóc Haiku + vá `ghi-vi-va.json` + `huynh-de-mau.json` |
| `lib-qid.json` | 88 KB | thay bằng `slug-cu.json` | |
| **Tổng cho `vi`** | **~78 MB** | | app-tuvi hiện có 32 MB `data/nghiem-chung` + 7 MB `lib/composer` |

### 3.2 Các phương án

**(a) Đóng vào hàm Vercel.** Giới hạn 250 MB giải nén/hàm: 78 + 7 (composer) + engine ~0,6 + code ≪ 250 ⇒ **vừa**, không phải rào cản kích thước.
Cái giá thật nằm chỗ khác: (1) **hai bản sao** 78 MB ở hai repo ⇒ trôi — vi phạm "MỘT nguồn"; (2) mỗi lần hororacle chạy lại pipeline (có file `celeb-births-moi-3.txt`, `them-gio-27.txt`: dữ liệu vẫn đang tăng) app-tuvi phải commit lại 78 MB nhị phân — `.git` đang 116 MB **[đo]**, một đợt cập nhật gần nhân đôi nó; (3) dữ liệu mới chỉ lên prod khi deploy; (4) mỗi hàm chứa nó (2 trang + 2 hub + 2 sitemap + indexnow/llms) kéo cả khối theo.
Cold start: đọc một shard 12–17 ms **[đo]**, nhưng 24 shard cache × (0,9+0,44 MB thô → vài lần khi parse) làm heap phình dần; hub phải nạp `ds` 230 ms + ~100 MB heap **[ước]** mỗi instance.

**(b) Nạp vào Supabase — khuyến nghị.**

```sql
-- _patches/migration-kho-ho-so.sql  (chỉ TẠO bảng rỗng ⇒ an toàn chạy TRƯỚC deploy; RLS bật, không policy, REVOKE như nc_ho_so)
create table if not exists kho_ho_so (
  qid        text primary key,            -- 'Q123' (celeb_births.qid là UNIQUE; PK ở đây là UNIQUE đỡ cho upsert idempotent)
  t0         jsonb,                       -- sự kiện tầng 0 (của người + anh chị em), mảng RawEvent
  m3         jsonb,                       -- sự kiện M3 (7,6k người), mảng RawEvent, có thể null
  wd         jsonb,                       -- Wikidata không năm: { P: [[giáTrị,nhãn,sitelinks,kếtThúc]] }
  gio        smallint check (gio between 0 and 11),  -- giờ ước đã tính sẵn (null = tính lúc render)
  boc        jsonb,                       -- bóc Haiku đã gộp vá `ghi-vi-va` + `huynh-de-mau` (~3,5k người cũ), null còn lại
  nguon_ver  text not null,               -- commit hororacle sinh ra dòng này
  updated_at timestamptz not null default now()
);
alter table kho_ho_so enable row level security;
revoke all on kho_ho_so from public, anon, authenticated;
```

- Nạp bằng `scripts/kho/nap-db.mjs --from <thư mục hororacle>`: **idempotent** (PostgREST `Prefer: resolution=merge-duplicates`, `on_conflict=qid`), lô 500 dòng, `--dry` đếm trước, chỉ nạp qid có trong `celeb_births`, kiểm sau nạp (đếm dòng + băm một mẫu 1.000 dòng so với tệp gốc). Chạy bằng service key ở máy có quyền — **không chạy trước khi chỉ huy duyệt**. Dòng mới của hororacle (pipeline tăng) chỉ cần chạy lại, không deploy.
- Đọc: trang người = **2 GET song song** (`celeb_births?qid=eq.X` + `kho_ho_so?qid=eq.X`), cả hai `cache:'no-store'` (luật 3 lần cắn; `npm run check:nostore` sẽ quét file mới). Không dùng RPC ⇒ không có SECURITY DEFINER mới để hở.
- Kích thước **[ước]**: JSON thô của người kho = 121,8 + 102,4 + 2,3 + 3,3 = **~230 MB**; trung vị một dòng `t0` chỉ 172 byte nên đa số hàng nằm inline, TOAST (ngưỡng 2 KB) gần như KHÔNG nén ⇒ coi như ~250–300 MB gồm index PK. DB hiện 1.040 MB **[đo]** ⇒ ~1,3–1,35 GB. DB đã vượt 500 MB nên chắc đang gói trả phí; **chỉ huy xác nhận gói/dung lượng** trước khi nạp. Đo thật ở pilot 3.000 dòng (`pg_total_relation_size`) rồi mới nạp hết.
- Độ trễ: `vercel.json` không khai `regions` (mặc định), Supabase ở `ap-southeast-1` ⇒ mỗi lượt render lạnh cộng 1 RTT (2 GET song song) — **chưa đo**, đo ở pilot. Trang cache CDN `s-maxage=604800` nên chỉ trả giá lần đầu mỗi URL.
- Egress mỗi lượt render ≈ 1–3 KB **[ước]** (so với 240 KB nếu lưu cả shard) — quan trọng vì bot quét đuôi dài (CLAUDE.md "ShapBot 75% request").

**(b′) Lưu nguyên shard vào bảng** (`kho_shard(kind,k,data bytea)` ~78 MB): rẻ chỗ nhất, nhưng mỗi render kéo ~240 KB + gunzip ~30 ms, và vẫn không cập nhật theo người. Loại.

**(c) Khác** — Supabase Storage/Blob: thêm một dịch vụ, không thêm lợi. Loại.

**Danh sách + sitemap giữ trong bundle** (`ds.tsv.gz` 6,9 + `list.tsv.gz` 4,4 + `slug-cu.json` ~0,2 + `da-index.txt` = **~11,6 MB**): bộ lọc/đếm facet của 287k dòng là một lượt qua mảng gõ kiểu (230 ms nạp, sau đó µs) — làm bằng SQL cần hàng chục truy vấn `group by`. Hai tệp này là **sản phẩm dẫn xuất** của `celeb_births`; port `scripts/kho/{ds,list}.mjs` sang app-tuvi (đọc DB) để app-tuvi tự sinh, KHÔNG chép tệp từ hororacle (chỗ trôi duy nhất còn lại là "người thêm sau lần sinh" chưa vào danh sách/sitemap, chấp nhận được; chạy lại script là xong).

**Khuyến nghị: (b) + hai tệp dẫn xuất trong bundle.** Lý do: một nguồn thật (DB, hororacle có thể về sau bỏ 78 MB của họ và đọc cùng bảng), cập nhật không cần deploy, git không phình, egress/lượt nhỏ. Chi phí: ~1 ngày migration+script nạp, ~300 MB DB, +1 RTT lúc render lạnh.
Fallback nếu DB lỗi: trang trả **503 `Retry-After`, không cache** (hororacle: `DbUnavailable` ⇒ "nothing cached"); không dựng trang thiếu dữ liệu rồi cache 7 ngày.

## 4. Quy ước lịch

> ### ⏸ CHƯA CHỐT 2026-12-08 — quy ước lịch là chiến lược thay được (`CHIEN_LUOC_MAC_DINH` ở `lib/kho/lich.mjs`, hiện `muoi-nuoc` = như #1336)
> Ba chiến lược đã cài và kiểm bằng `check:kho`: **`muoi-nuoc`** (10 nước lịch riêng → quyDoi, còn lại asRecorded) · **`as-recorded`** (như hororacle) · **`tz-off`** (chỉ huy hororacle, 2026-12-08: múi giờ DUY NHẤT = `celeb_births.birth_tz_off` của ADB; `country` là QUỐC TỊCH chứ không phải nơi sinh — Angelina Jolie = Campuchia — và IANA theo vùng sai cục bộ, Clinton ADB→Hợi, America/Chicago→Tuất). `tz-off`: chỉ Rodden AA/A (33.188) có `birth_time`+`birth_tz_off` dùng giờ ghi nhận → đổi sang giờ VN (ngày an sao = ngày VN, có thể lùi/tiến 1 ngày, vd Gates 22:00 28/10/1955 UTC−8 → 13:00 29/10 VN → Mùi); B/C/DD/XX (3.929) và người không giờ như estimated. **Chiến lược `noi-sinh` (country/IANA/quyDoi) đã GỠ.** Khi có chốt chỉ đổi một hằng số.
>
> **Mô tả `noi-sinh` dưới đây là PHƯƠNG ÁN ĐÃ BỊ BỎ (lưu số đo):**
> - **Người có giờ sinh (37.117, tầng verified):** lập ĐÚNG như form app-tuvi: giờ đồng hồ + NƠI SINH, `NoiSinh.quyDoi` quy về giờ VN (UTC+7) hoặc giờ + lịch cn/kr/jp. **Mỹ/Âu cũng quy đổi** (Los Angeles 10:00 ngày 5 → 01:00 ngày 6 theo giờ VN; sinh ở VN đi đường `toVnHour` của form). **Bỏ `asRecorded`** cho nhóm này.
> - **Người không giờ (253.565, estimated):** GIỮ NGUYÊN như hororacle (`asRecorded`, lịch vn) — canh do engine chọn, không có giờ đồng hồ để quy đổi; `kho_ho_so.gio` đã tính sẵn vẫn đúng, **không phải tính lại**.
> - Một nguồn duy nhất `lib/kho/lich.mjs` (`chartInput` / `birthChoComposer`) cho lá số vẽ, 23 chương, bảng 12 giờ.
> - **Nơi sinh** = `kho_ho_so.noi {iso, tz}` do hororacle dựng từ Wikidata (chưa có). Thiếu `noi` ⇒ người có giờ bị TỪ CHỐI (`KhoThieuNoiSinh` ⇒ 503), không đoán từ tên nước: tên nước trong `celeb_births` không khớp `NoiSinh.NUOC` ("Vương quốc Liên hiệp Anh…" ≠ "Anh") và nước nhiều múi đoán múi là sai lá số. Công tắc `kho.trang` TẮT tới khi nạp xong.
> - **Hệ quả đã đo (xấp xỉ, múi mặc định của nước, giờ = canh ghi trong `ds`):** trong 31.109 người verified quy được ra nước, **31.023 (99,7%) đổi lá số** so với hororacle (US 12.762 · FR 7.481 · NO 1.731 · GB 1.487 · IT 1.481 · BR 1.199 · DE 1.063 · BE 674); 3.716 người chưa quy được vì tên nước lạ (Liên Xô cũ…). Tức hororacle.com/vi/library và tuviminhbao.com sẽ vẽ lá số KHÁC nhau cho gần như mọi người có giờ, TRỪ khi hororacle chạy lại library theo cùng quy ước (đang làm). Phần "khớp đời thật" đã kiểm dưới `asRecorded` không còn là bằng chứng cho lá số mới.
> - Số đo "2.243 người" bên dưới là của chiến lược `muoi-nuoc`.

### Đề xuất ban đầu (khuyến nghị `as-recorded`) và số đo `muoi-nuoc`

Hiện trạng **[đo từ mã]**: hororacle đọc mọi hồ sơ thư viện bằng `computeChart({…, asRecorded:true})` (giờ đồng hồ như ghi, lịch vn, bỏ qua `country/tz`) và `xacDinhGio` chấm 12 giờ cũng bằng `asRecorded` (`composer/xac-dinh-gio.mjs:171`). Trang Nghiệm Chứng cũ của app-tuvi gọi `luanGiaiTool({ngay_duong, gio_sinh})` (không `country`) — **cùng quy ước**.
Phía còn lại của app-tuvi (công cụ lập lá số) chọn lịch theo nơi sinh (`LICH_THEO_NUOC`: CN/TW/HK/MO/SG/MY/TH/ID→cn, KR→kr, JP→jp).

**Đo độ lệch** (`ds.tsv.gz`, 287.288 người; engine app-tuvi hiện hành; `asRecorded` vs `country` theo nơi sinh; giờ = giờ ước/ghi):

| Nước | Số người | Lá số khác (âm lịch / cung Mệnh / giờ chi) |
|---|---:|---:|
| JP | 4.991 | 358 |
| KR | 3.497 | 258 |
| CN | 2.357 | 89 |
| TH | 801 | 801 (giờ lịch UTC+8 lệch đồng hồ +1h — bẫy đã ghi ở CLAUDE.md) |
| ID | 1.143 | 622 |
| MY / TW / SG / HK / MO | 481 / 740 / 216 / 46 / 1 | 61 / 36 / 16 / 2 / 0 |
| **Cộng** | **14.273 (5,0% kho)** | **2.243 (0,8% kho)**; riêng âm lịch ngày đổi: 819; trong 70 người có giờ thật: 15 |

**Khuyến nghị: GIỮ MỘT quy ước `asRecorded` + lịch vn cho toàn thư viện.** Lý do:
1. Phép **chọn giờ** của 253.565 hồ sơ (`chon`, `gio/*.json.gz`, `gioDoan.bang`) và hạng "đối chiếu đời thật" đã được tính/kiểm dưới `asRecorded`; đổi lịch là tính lại cả khối và mất giá trị đối chiếu với hororacle (hai site sẽ vẽ hai lá số khác nhau cho cùng một người).
2. Chỉ 70–116 người **có giờ thật** thuộc nhóm lịch khác (0,3% tầng verified): lợi ích gần 0.
3. Bài luận (composer `asRecorded`) ↔ lá số vẽ trên trang (`lasoChartHtml`) ↔ bảng đại vận (`soFromChart`) ↔ nút "Lập lá số cho ngày này" phải CÙNG một lệnh `computeChart`. Một hàm bọc `chartThuVien(r, hour)` là nơi DUY NHẤT gọi `asRecorded` (như `soFromChart` + `celebReading` của hororacle gọi hai lần ở hai chỗ — gom lại).
4. Hậu quả chấp nhận: ~2.200 người, nếu khách tự lập lá số bằng công cụ chính với đúng nơi sinh, sẽ thấy lá số khác trang thư viện. Ghi **nợ CỐ Ý** vào `docs/luat/engine-cophap.md` (cùng họ "vanilla bỏ `isLeap`", "vn theo NGÀY" ở CLAUDE.md) để lượt sau không "sửa" nó. Nút CTA từ trang người sang công cụ **không** truyền `country`.
5. Bộ dò `check:kholich` (mới): trang kho không được gọi `computeChart`/`compose` mà thiếu `asRecorded:true` (grep -F, red-team: gỡ cờ → phải đỏ).

Đổi sau này nếu Henry muốn lịch theo nơi sinh cho tầng verified: chỉ tầng đó, khoá cache (không có `portrait_cache` ở đây — không lo SHAPE), hororacle phải đổi cùng lúc. Không làm trong đợt này.

## 5. Kế hoạch trang

### 5.1 Một nguồn engine
- Composer: dùng `lib/composer/vendor` (#1333). **Đồng bộ đã khớp [đo]**: so với hororacle `main`, chỉ `compose.mjs` khác (đúng chỗ vá #2 ghi ở `SOURCE.md`); `thu-vien.json` giống từng byte; 6 file engine của `vendor/engine` hororacle giống từng byte `public/*.js` hôm nay. Không chép composer lần hai. Thêm MỘT hàm xuất `composeThuVien(birth, namXem)` ở `lib/composer/index.ts` (hiện chỉ có `composeLuanGiaiPhan`) = `compose({…, asRecorded:true}, {library, namXem, engine, locale:'vi'})` ⇒ trả đủ 23 chương, có kiểm `meta.thong_ke.thieu === 0`.
- Phần PHẢI port từ hororacle (không phải composer): `kho.ts` (logic dựng, ~400 dòng), `kho-gio.mjs` (60), `kho-slug.mjs` (20), `kho-wd.mjs` (110), `doi-chieu.ts` (361), `doi-chieu-data.ts` (91, đổi nguồn: đọc `kho_ho_so.boc` thay vì `p4/boc/*.gz`), `celeb-reading.ts` (120, `layoutChapter`), `celeb-core.mjs`/`celeb-domain.mjs` (phần `domainOf`, `hourBranch`, `cucHanhOf`), `kho-ds.ts` (335). Vào `lib/kho/` kèm `lib/kho/SOURCE.md` ghi commit hororacle + `scripts/check-kho-vendor.mjs` (băm so với hororacle khi có checkout, như `check:composer`).
- Cạm bẫy engine lệch: `gio` tính sẵn + `chon` của hororacle sinh bằng engine pin của họ; `gioDoanOf` ở app-tuvi **chấm lại 12 giờ lúc render bằng engine app-tuvi** (hôm nay giống từng byte). Nếu engine app-tuvi đổi (PR sửa cổ pháp) mà hororacle chưa sync, bảng 12 giờ có thể có đỉnh ≠ giờ đã chọn. Bộ dò `check:khogio` (mới): chấm lại 300 người ngẫu nhiên cố định seed, `chonHoa` phải bằng `gio` đã nạp; và `lib/kho/SOURCE.md` ghi rõ "đổi engine ⇒ nhắn `@parent` để hororacle sync + sinh lại `gio`".

### 5.2 Trang người `/nghiem-chung/<slug>` · `/xac-dinh-gio-sinh/<slug>`
Bố cục theo hororacle `[slug]/page.tsx`, bản vi, **bỏ**: banner, dòng rào đón, nhãn khớp/trượt, tỷ lệ khớp trên thẻ, khối `LibraryInvite`/`AccountMenu`, `KnowledgeLinks` (các hub `/library/la-so/*`, `/library/doi-that/*` — không port đợt này).
1. Đầu trang: ảnh (`celebPhoto` đã có), tên, nghề (`ngheTieuBieu`), ngày sinh, giờ (verified: giờ ghi; estimated: "giờ xác định: <chi>" + bảng 12 giờ `gioDoan.bang` như hororacle, không nhãn tin cậy).
2. Lá số: `lasoChartHtml` (đã có ở `lib/engine/laso`) với `chartThuVien`.
3. **23 chương** từ `composeThuVien` → `layoutChapter` (nhãn meta · câu trích nổi · lead-in in đậm · bảng chương 14) — nguyên bố cục hororacle.
4. **Đối chiếu đời thật** cạnh từng đại vận (`DoiChieu` + `DaiVanChart` → HTML chuỗi ~14 KB mã) + khối "việc không năm" theo cung (`viecKhongNam`, bộ Wikidata nghiêm); nguồn Wikidata/Wikipedia.
5. Liên quan: danh sách vài người cùng cục/giờ (tuỳ chọn, hết sức nhẹ; nếu không dựng được từ `ds` rẻ thì bỏ).
6. Hộp hỏi Thầy `seoAsk`/`fetchThayCard` (đã có trong trang cũ) — giữ.

Render: **giữ mẫu `route.ts` + `force-dynamic` + CDN `s-maxage=604800, stale-while-revalidate=2592000`** (cùng cách 3,4k trang cũ đang chạy; không tạo hạ tầng render mới). Chi phí mỗi lượt render lạnh **[ước từ số đo của #1333 và hororacle]**: ghép 23 chương 76 ms trung vị + tầng estimated chấm 12 giờ ~55 ms + dựng chart + 1 RTT DB ⇒ 0,25–0,4 s CPU; đo thật ở pilot (W3 phải ghi p50/p90 vào nhật ký trước khi mở rộng).
Không `generateStaticParams` (route handler, không prerender); bot quét đuôi dài trả 1 render/URL/tuần/vùng CDN. Giữ `robots.txt` Crawl-delay hiện có.

### 5.3 Danh sách + sitemap + SEO
- **Hub** `/nghiem-chung` (verified, ~37k) và `/xac-dinh-gio-sinh` (estimated, ~253k) = `kho-ds.ts` lọc theo tầng; bộ lọc (nghề/lĩnh vực, giới, giờ chi, tháng, thập niên, nước) giữ nguyên như hororacle; 30 dòng/trang, phân trang bằng `?trang=`; query-string ngoài danh sách cho phép → canonical về hub. Trang hub tĩnh trước 30 người nổi nhất (fame) ở HTML đầu, phần còn lại qua `?trang=`.
- **Sitemap** (`list.tsv.gz`, quy tắc `indexable` của hororacle + ngoại lệ `daIndex`): verified **32.223**, estimated (≥5 sự kiện) **51.216** **[đo trên list.tsv]**, cộng ngoại lệ ≈ vài trăm ⇒ **≈ 83.4k URL**. `KHO_CONFIG.sitemapPerFile=45.000` ⇒ `sitemap-nghiem-chung.xml` 1 tệp, `sitemap-xac-dinh-gio-sinh.xml` 2 tệp (`?trang=`/`-2.xml`) — hai route sitemap hiện KHÔNG phân trang nên cần sửa; thêm vào `sitemap-trang`/chỉ mục. Gỡ nhánh `?lang=` (D4). IndexNow: đẩy URL mới theo sổ `indexnow_sent`, trần `maxPerRun` hiện có; **không** đẩy 83k một lúc.
- Chưa `indexable` → `noindex,follow`, canonical chính nó (người có tên là bare qid không bao giờ index — `^Q\d+$`).
- **JSON-LD** (`kho-seo.ts`): `Person` (tên, ngày sinh, nghề, giới, `sameAs` Wikidata/Wikipedia, `image` Commons kèm creditText + `acquireLicensePage`) + `BreadcrumbList`; **không** `birthPlace` (bảng chỉ có nước). Thêm `@id` trỏ `ORG_ID` như trang cũ để không lệch entity site.
- `title`/`description`: lấy nguyên chuỗi vi `library.profile.metaTitleV/E`, `metaDescV/E` của hororacle `messages/vi.json`.

### 5.4 Triển khai không rủi ro (đúng "dữ liệu đi SAU giao diện")
`app_config['kho.trang']` (đọc bằng `getConfigValue`, TTL 30 s; **thiếu khoá = TẮT** ⇒ route chạy đường cũ nguyên văn). Trình tự: (1) migration bảng rỗng → (2) nạp dữ liệu → (3) merge/deploy code với cờ TẮT → (4) kiểm trên preview + prod bằng `?kho=1` ẩn (chỉ cho IP/header nội bộ) → (5) bật cờ → (6) sitemap + IndexNow theo đợt. Gỡ khẩn = tắt cờ, không cần deploy.

## 6. Việc con (chia worker) và ước lượng

Mỗi việc một PR nhỏ, base `claude/composer-luan-giai` (hoặc `main` sau khi #1333 vào). Số dòng/tệp là **[ước]** từ kích thước tệp hororacle.

| W | Việc | File chính | Ước lượng | Phụ thuộc |
|---|---|---|---|---|
| W0 | Pilot đo: nạp 3.000 người vào bảng thử, đo `pg_total_relation_size`, RTT, p50/p90 render | script tạm, không merge | 0,5 ngày | duyệt D1 + dung lượng DB |
| W1 | **Dữ liệu**: migration `kho_ho_so`; `scripts/kho/nap-db.mjs`; port `scripts/kho/{ds,list}.mjs` + `dung-slug-cu.mjs`; sinh `ds/list/slug-cu/da-index` (+11,6 MB); `check:slugcu` | `_patches/migration-kho-ho-so.sql`, 4 script, 4 tệp dữ liệu | 1 ngày (+ nạp chạy tay) | W0 |
| W2 | **Lõi** `lib/kho/*`: slug, gio, wd, doi-chieu (+data đọc DB), reading/layout, `chartThuVien`, `composeThuVien`; `SOURCE.md`; `check:khovendor`, `check:khogio`, `check:kholich`; test 9 người mẫu so **từng chương** với hororacle | ~10 tệp, ~1.800 dòng + test | 2 ngày | W1 (schema) |
| W3 | **Trang người** HTML: đầu trang, chart, 23 chương, đối chiếu + biểu đồ đại vận, JSON-LD/meta, redirect (slug cũ/tầng/tên/locale), cờ `kho.trang` | `lib/kho/trang-nguoi.ts`, 2 `route.ts`, CSS | 3 ngày | W2 |
| W4 | **Hub + sitemap + IndexNow + llms**: `trang-ds.ts` (port `kho-ds.ts` + bộ lọc UI), 2 hub, 2 sitemap phân trang, `sitemap-trang`, `llms*`, `indexnow` | ~7 tệp | 2 ngày | W1, W3 (URL) |
| W5 | **QC + cutover**: gọi thử API v1 trước/sau; sửa `outputFileTracingIncludes`; Playwright smoke (hub, 1 verified, 1 estimated, 1 slug cũ → 308, 1 locale ≠vi → 308); Lighthouse 2 URL; `check:nostore`; nhật ký; bật cờ theo đợt | `next.config.mjs`, 3 spec, docs | 1 ngày | W3, W4 |
| W6 | (Sau, cần hororacle) Dọn: `trang-ho-so.ts`, `trang-hub.ts`, `sinh/*`, `i18n/*`, 26 MB `ho-so/`, `nc_ho_so` — **chỉ khi hororacle ngừng gọi API** | | 0,5 ngày | quyết định riêng |

W1 và phần "soạn trang" của W3 chạy song song được nếu thống nhất schema trước (chỉ chia sẻ `RawEvent` + `kho_ho_so`). Tổng ≈ **9–10 công** worker, 5–6 PR.

## 7. Rủi ro và câu hỏi mở

**Câu hỏi cần Henry/chỉ huy:**
- **Q1.** 3.394 hồ sơ cũ có bài biên tập viết bằng LLM ("tiểu sử", bản mệnh, nhãn khớp/trượt). Theo "mọi người đều 23 chương + đối chiếu, không nhãn khớp/trượt", trang mới **bỏ hẳn** phần đó và dùng đúng khối của kho. Có chắc không giữ lại bài của hai hồ sơ viết tay (`cung-le`, `trinh-xuan-thuan`)? (Mặc định: bỏ, dữ liệu còn nguyên trong API/`ho-so/`.)
- **Q2 (D4).** `/ja/nghiem-chung/*` (60 bản dịch ja trong `nc_ho_so_i18n`): 308 về vi, mất 60 bản — ổn?
- **Q3.** Gói/dung lượng Supabase cho +~300 MB.
- **Q4.** Hạng Rodden thấp (C/DD/XX: giờ "không đáng tin") hiện hiện như `verified` y hệt AA — theo "không rào đón". Chỉ ghi nhận, không đổi nếu Henry không muốn.

**Rủi ro kỹ thuật:**
1. **API v1 phải sống** — mất khoá tracing là lỗi IM LẶNG (xem §1). Giảm: gọi trước/sau, test `nghiem-chung-du-lieu.spec.ts` giữ nguyên, không sửa `du-lieu.ts`.
2. **Mất index 2.569 URL cũ** khi 308 sang trang `noindex` — giảm bằng ngoại lệ `daIndex` (§2); theo dõi `site:` + GSC "Đã lập chỉ mục" 4 tuần.
3. **Số trang 290k so với năng lực render**: bot quét đuôi dài ⇒ hàng chục nghìn render lạnh. Giảm: CDN 7 ngày, `Crawl-delay`, sitemap chỉ 83k URL, noindex phần còn lại; ghi `llm_usage`: không (0 token). Đo p90 ở W0; nếu >1 s thì thêm bộ nhớ đệm bản dựng 24 mục như `lib/composer`.
4. **Engine lệch hororacle** (§5.1): `check:khogio` + quy tắc đồng bộ.
5. **Port React → HTML chuỗi** dễ sai escape: mọi chuỗi từ DB/Wikidata qua một hàm `esc()` duy nhất; test có tên chứa `<>&"'`; CSP/`dangerouslySetInnerHTML` của hororacle không chuyển sang.
6. **Chất lượng dữ liệu nguồn**: người có `birth_time` nhưng ngày/múi sai (ví dụ 4 dòng ADB đã đổi giờ ở nhật ký 2026-12-06) — nằm ngoài phạm vi, kế thừa từ hororacle.
7. **`lib/composer/index.ts` đang cache 24 lá số** cho luồng khách; luồng thư viện dùng riêng một cache LRU để không đuổi lá số khách trả tiền khỏi bộ nhớ.
8. **Chậm DB lúc nạp**: 290k dòng × lô 500 = ~580 lượt PATCH/POST; chạy ngoài giờ cao điểm, có `--tu-qid` để tiếp tục khi đứt. **Không** chạy trước duyệt.

## 8. Chưa đo (sẽ đo ở W0, ghi vào nhật ký)
Kích thước thật của `kho_ho_so` · RTT Vercel↔Supabase · p50/p90 render lạnh tầng verified/estimated · RSS hàm hub (nạp `ds`) · hành vi tracing của `/api/v1/nghiem-chung/[slug]` hôm nay.
