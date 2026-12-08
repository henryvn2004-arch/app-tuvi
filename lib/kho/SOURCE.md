# lib/kho — nguồn & quy ước

Bản chép từ `henryvn2004-arch/hororacle` (commit `8e7a4d79d87b228027dd7af1e271b4de1b775ec7`, 2026-12-07). Sửa logic ở hororacle rồi
chép lại; KHÔNG sửa tay ngoài các chỗ vá dưới đây. Thiết kế: `docs/luat/thu-vien-nguoi-noi-tieng.md`.

| Chép từ hororacle `lib/` | Về |
|---|---|
| `kho-slug.mjs` `.d.mts` | `slug.mjs` `.d.mts` (byte-giống) |
| `kho-gio.mjs` `.d.mts` | `gio.mjs` `.d.mts` — vá: import `xac-dinh-gio.mjs` trỏ `../composer/vendor/composer/` (một engine, không chép composer lần hai) |
| `kho-wd.mjs` `.d.mts` | `wd.mjs` `.d.mts` (byte-giống) |
| `doi-chieu.ts` | `doi-chieu.ts` (byte-giống; thuần, không import) |

KHÔNG chép (viết lại cho app-tuvi): `lich.mjs` (lá số dựng TỪ bản ghi giờ an sao hororacle giao — `data/kho/gio-an-sao.tsv.gz`, `docs/giao-app-tuvi.md`; không tự suy từ birth_time/country), `doc.ts` (đọc DB thay đọc tệp).
Engine lệch hororacle ⇒ `kho_ho_so.gio` (giờ ước tính sẵn) có thể không còn là đỉnh của bảng 12 giờ chấm lại lúc render:
đổi engine thì nhắn `@parent` để sinh lại `gio`.
