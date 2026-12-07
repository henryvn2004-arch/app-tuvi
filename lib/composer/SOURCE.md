# lib/composer — nguồn & chỗ đã vá

Bản sao của bộ ghép luận giải rule-based từ repo `henryvn2004-arch/hororacle`
(commit `87e93dfd63367a827e1ad3f4588d9d11ac1d82da`, 2026-12-07). Sửa nội dung thư viện/bộ ghép ở
hororacle rồi chép lại; ĐỪNG sửa tay trong `vendor/` và `data/` ngoài 2 chỗ vá dưới đây.

| Chép từ | Về |
|---|---|
| `composer/*.mjs`, `composer/*.d.mts`, `composer/locale/*.mjs` | `vendor/composer/` |
| `lib/engine-core.mjs`, `lib/engine-core.d.mts` | `vendor/lib/` |
| `library/vi/thu-vien.json` | `data/vi/thu-vien.json` |
| `library/sources/cach_cuc_all.json` | `data/sources/cach_cuc_all.json` |

Chỗ vá (kiểm bằng `node scripts/check-composer-vendor.mjs`):
1. `vendor/lib/engine-core.mjs` `createEngine(dir)` nhận thêm bảng `{tên file → đường dẫn}` (6 file engine của
   app-tuvi nằm rải ở `public/` và `public/tools-shared/`, không chung một thư mục).
2. `vendor/composer/compose.mjs` thêm `report.laso_text` (văn bản lá số engine dựng) để route đối chiếu
   với lá số client đã hiển thị trước khi bán luận.

6 file engine KHÔNG chép: loader trỏ thẳng vào `public/*.js` của app-tuvi (một nguồn).
3. `vendor/lib/engine-core.mjs` thêm tham số `Pchip` (= `undefined`) cho `new Function` nạp engine: `tuvi-laso-format.js` đọc
   `Pchip` như biến TỰ DO, mà `lib/engine/laso.ts` (nạp engine bằng `window = globalThis`) làm `globalThis.Pchip` tồn tại cùng tiến trình
   ⇒ không che thì lá số composer có/không dòng "3 QUÃNG TRONG ĐẠI VẬN" tuỳ tiến trình đã nạp gì (kết quả phụ thuộc trạng thái).
   Cổng khớp lá số (`normalizeLaSo`) cũng bỏ các dòng đó khi so với lá số client.
