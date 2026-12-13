// lib/kho/chuyen.mjs — QUYẾT ĐỊNH chuyển hướng của hai route `/nghiem-chung/<slug>` và `/xac-dinh-gio-sinh/<slug>`
// (docs/luat/thu-vien-nguoi-noi-tieng.md §2). Hàm THUẦN, không đọc DB — route đọc DB rồi gọi hàm này.
//
//   buoc1(slug)            trước khi chạm DB: slug kho ⇒ { loai:'kho', qid }; slug CŨ ⇒ 308 tới slug mới (tra data/kho/slug-cu.json,
//                          0 lượt đọc DB); lạ ⇒ { loai:'khong' } (404).
//   buoc2(slug, muc, row, an)  sau khi đọc DB: tên-ascii hiện tại ≠ phần tên trong slug ⇒ 308 về slug chuẩn; tầng (adb/doan) ≠ mục
//                          đang đứng ⇒ 308 sang mục đúng. Trùng hết ⇒ { loai:'ok' }.
//   duongKhongLocale(path) `/<locale>/nghiem-chung/...` (D4: chỉ tiếng Việt) ⇒ đường không tiền tố, hoặc null nếu không có tiền tố.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { khoQid, khoSlug } from './slug.mjs';
import { mucCua } from './lich.mjs';

export const MUC = ['nghiem-chung', 'xac-dinh-gio-sinh'];
const MA_MUC = { n: 'nghiem-chung', x: 'xac-dinh-gio-sinh' };

let slugCu;
/** { slugCũ: [slugMới, 'n'|'x'] } — rỗng nếu tệp chưa có (route cũ vẫn chạy vì cờ kho.trang TẮT). */
export function bangSlugCu() {
  if (slugCu) return slugCu;
  const f = join(process.cwd(), 'data', 'kho', 'slug-cu.json');
  try {
    slugCu = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  } catch (e) {
    console.error('[kho] slug-cu.json hỏng:', e.message);
    slugCu = {};
  }
  return slugCu;
}
/** Chỉ để test: đổi bảng. */
export function datBangSlugCu(b) {
  slugCu = b;
}

export function buoc1(slug) {
  const qid = khoQid(slug);
  if (qid) return { loai: 'kho', qid };
  const v = Object.prototype.hasOwnProperty.call(bangSlugCu(), slug) ? bangSlugCu()[slug] : null;
  if (v && MA_MUC[v[1]]) return { loai: 'chuyen', den: `/${MA_MUC[v[1]]}/${v[0]}` };
  return { loai: 'khong' };
}

/** `row` = { qid, name }; `an` = bản ghi giờ an sao ({ nguon }). */
export function buoc2(slug, muc, row, an) {
  const chuan = khoSlug(row.name, row.qid);
  const dung = mucCua(an);
  if (slug !== chuan || muc !== dung) return { loai: 'chuyen', den: `/${dung}/${chuan}` };
  return { loai: 'ok' };
}

const LOCALE = /^\/([a-z]{2}(?:-[a-z0-9]{2,4})?)(\/(?:nghiem-chung|xac-dinh-gio-sinh)(?:\/.*)?)$/i;
export function duongKhongLocale(path) {
  const m = LOCALE.exec(path);
  return m ? m[2] : null;
}
