#!/usr/bin/env node
/**
 * BỘ DÒ: thư viện người nổi tiếng (lib/kho) giữ MỘT quy ước lịch + đọc DB đúng luật.
 *   1. `asRecorded` chỉ được xuất hiện trong lib/kho/lich.mjs — nơi khác tự đặt là lá số vẽ / bước chọn giờ / 23 chương
 *      đi ba đường lịch khác nhau (im lặng: trang vẫn dựng, chỉ là bài luận nói về một lá số khác).
 *   2. Hành vi lich.mjs bằng CHẠY THẬT: CÓ GIỜ ⇒ quyDoi theo nơi sinh (cả Mỹ/Âu), thiếu nơi sinh ⇒ TỪ CHỐI;
 *      KHÔNG GIỜ ⇒ asRecorded; lá số Los Angeles 10:00 = 01:00 ngày sau theo giờ VN.
 *   3. lib/kho/doc.ts: mọi fetch tới Supabase có `cache: 'no-store'`; công tắc `kho.trang` mặc định TẮT.
 *   4. Nếu có checkout hororacle (HORORACLE_DIR, mặc định ~/hororacle): slug.mjs / wd.mjs / doi-chieu.ts giống từng byte.
 * Red-team: thêm `asRecorded` vào lib/kho/gio.mjs ⇒ phải đỏ; bỏ `country` khỏi chartInput ⇒ mục 2 đỏ.
 */
import fs from 'node:fs';
import path from 'node:path';
import { join } from 'node:path';

const R = process.cwd();
let fail = 0;
const bad = (m) => {
  console.error('✗ ' + m);
  fail++;
};
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');

// 1) asRecorded chỉ ở lich.mjs (mốc phải tồn tại: lich.mjs CÓ chứa nó, nếu không bộ dò vô nghĩa)
if (!read('lib/kho/lich.mjs').includes('asRecorded'))
  bad('lich.mjs không còn chứa asRecorded — bộ dò mất mốc');
for (const f of fs.readdirSync(path.join(R, 'lib/kho'))) {
  if (f === 'lich.mjs' || f === 'lich.d.mts' || f === 'SOURCE.md') continue;
  if (read('lib/kho/' + f).includes('asRecorded'))
    bad(`lib/kho/${f}: dùng asRecorded ngoài lich.mjs — gọi chartInput()/birthChoComposer()`);
}

// 2) hành vi lich.mjs (chạy thật) — quy ước Henry 2026-12-08: CÓ GIỜ ⇒ quyDoi theo nơi sinh (cả Mỹ/Âu); KHÔNG GIỜ ⇒ asRecorded
const { chartInput, lichThuVien, birthChoComposer, noiSinhChoEngine, KhoThieuNoiSinh } =
  await import(join(R, 'lib/kho/lich.mjs'));
const { createEngine } = await import(join(R, 'lib/composer/vendor/lib/engine-core.mjs'));
const eng = createEngine({
  'pchip.js': join(R, 'public/tools-shared/pchip.js'),
  'tuvi-ansao-engine.js': join(R, 'public/tuvi-ansao-engine.js'),
  'tuvi-laso-format.js': join(R, 'public/tuvi-laso-format.js'),
  'vn-timezone.js': join(R, 'public/tools-shared/vn-timezone.js'),
  'noi-sinh.js': join(R, 'public/tools-shared/noi-sinh.js'),
  'am-duong.js': join(R, 'public/tools-shared/am-duong.js'),
});
const eq = (a, b, m) => a === b || bad(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const co = (iso, tz, extra = {}) => ({
  birth_date: '1950-05-05',
  gender: 'nam',
  birth_time: '10:00:00',
  noi: { iso, tz },
  ...extra,
});
// có giờ: quyDoi (country) cho MỌI nước, VN đi đường toVnHour
eq(chartInput(co('US', 'America/Los_Angeles'), 10).country, 'US', 'Mỹ đi quyDoi');
eq(chartInput(co('US', 'America/Los_Angeles'), 10).tz, 'America/Los_Angeles', 'Mỹ giữ múi');
eq(chartInput(co('US', 'America/Los_Angeles'), 10).asRecorded, undefined, 'Mỹ KHÔNG asRecorded');
eq(chartInput(co('VN'), 10).country, 'VN', 'VN đường toVnHour');
eq(chartInput(co('JP', 'Asia/Tokyo'), 10).country, 'JP', 'JP');
eq(chartInput(co('RU', 'Asia/Vladivostok'), 10).tz, 'Asia/Vladivostok', 'RU nhiều múi giữ múi');
eq(
  noiSinhChoEngine({ iso: 'zz', tz: 'Africa/Accra' }).country,
  'XX',
  'nước ngoài danh sách → XX + múi'
);
eq(lichThuVien(co('JP', 'Asia/Tokyo')), 'jp', 'lịch JP');
eq(lichThuVien(co('FR', 'Europe/Paris')), 'vn', 'lịch Pháp = vn');
// thiếu nơi sinh / nhiều múi mà thiếu múi ⇒ TỪ CHỐI (không đoán)
for (const [ten, r] of [
  ['không noi', co('US', 'x', { noi: null })],
  ['US thiếu múi', co('US', undefined)],
  ['XX thiếu múi', co('ZZ', undefined)],
]) {
  try {
    chartInput(r, 10);
    bad(`${ten}: phải ném KhoThieuNoiSinh`);
  } catch (e) {
    if (!(e instanceof KhoThieuNoiSinh)) bad(`${ten}: ném sai loại lỗi (${e && e.message})`);
  }
}
// không giờ: giữ asRecorded (như hororacle), bất kể nước, kể cả thiếu noi
const kg = { birth_date: '1950-05-05', gender: 'nam', birth_time: null };
eq(chartInput(kg, 10).asRecorded, true, 'estimated asRecorded');
eq(
  chartInput({ ...kg, noi: { iso: 'JP', tz: 'Asia/Tokyo' } }, 10).country,
  undefined,
  'estimated KHÔNG country'
);
eq(lichThuVien(kg), 'vn', 'estimated lịch vn');
// composer nhận cùng tham số với chart
eq(birthChoComposer(co('US', 'America/Los_Angeles'), 10).country, 'US', 'composer Mỹ country');
eq(
  birthChoComposer(co('US', 'America/Los_Angeles'), 10).asRecorded,
  undefined,
  'composer Mỹ KHÔNG asRecorded'
);
eq(birthChoComposer(kg, 10).asRecorded, true, 'composer estimated asRecorded');
// lá số thật: Los Angeles 10:00 5/5/1950 ⇒ 01:00 ngày 6 (giờ VN) — đúng như form
const la = eng.computeChart(chartInput(co('US', 'America/Los_Angeles'), 10));
const tay = eng.computeChart({
  y: 1950,
  m: 5,
  d: 6,
  hour: 1,
  minute: 0,
  gender: 'nam',
  asRecorded: true,
});
eq(
  JSON.stringify(la.amLich) + la.gioChi,
  JSON.stringify(tay.amLich) + tay.gioChi,
  'LA 10:00 = 01:00 ngày sau (VN)'
);

// 3) doc.ts
const doc = read('lib/kho/doc.ts');
if (!doc.includes("cache: 'no-store'")) bad("doc.ts: fetch thiếu cache: 'no-store'");
if (!doc.includes("getConfigValue<unknown>('kho.trang', false)"))
  bad('doc.ts: công tắc kho.trang phải mặc định false (thiếu khoá = TẮT)');

// 4) so với hororacle nếu có
const H = process.env.HORORACLE_DIR || '/home/user/hororacle';
if (fs.existsSync(path.join(H, 'lib/kho-slug.mjs'))) {
  for (const [a, b] of [
    ['lib/kho/slug.mjs', 'lib/kho-slug.mjs'],
    ['lib/kho/wd.mjs', 'lib/kho-wd.mjs'],
    ['lib/kho/doi-chieu.ts', 'lib/doi-chieu.ts'],
  ])
    if (read(a) !== fs.readFileSync(path.join(H, b), 'utf8'))
      bad(`${a} lệch ${b} của hororacle — chép lại (SOURCE.md)`);
} else console.log('(không có checkout hororacle — bỏ qua so byte)');

if (fail) {
  console.error(`\n${fail} lỗi.`);
  process.exit(1);
}
console.log('✅ check:kho — một quy ước lịch, doc.ts no-store, công tắc mặc định TẮT.');
