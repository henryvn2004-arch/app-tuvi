#!/usr/bin/env node
/**
 * BỘ DÒ: thư viện người nổi tiếng (lib/kho) giữ MỘT quy ước lịch + đọc DB đúng luật.
 *   1. `asRecorded` chỉ được xuất hiện trong lib/kho/lich.mjs — nơi khác tự đặt là lá số vẽ / bước chọn giờ / 23 chương
 *      đi ba đường lịch khác nhau (im lặng: trang vẫn dựng, chỉ là bài luận nói về một lá số khác).
 *   2. Hành vi lich.mjs bằng CHẠY THẬT cho cả 3 chiến lược ('muoi-nuoc' mặc định · 'as-recorded' · 'noi-sinh'): mặc định
 *      giữ nguyên tới khi Henry chốt; 'noi-sinh' thiếu nơi sinh ⇒ TỪ CHỐI; LA 10:00 = 01:00 ngày sau theo giờ VN.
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

// 2) hành vi lich.mjs (chạy thật) — quy ước là CHIẾN LƯỢC thay được; mặc định 'muoi-nuoc' (Henry chưa chốt)
const L = await import(join(R, 'lib/kho/lich.mjs'));
const {
  chartInput,
  lichThuVien,
  birthChoComposer,
  noiSinhChoEngine,
  engineTheoQuyUoc,
  KhoThieuNoiSinh,
} = L;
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
const nguoi = (country, extra = {}) => ({
  birth_date: '1950-05-05',
  gender: 'nam',
  country,
  birth_time: '10:00:00',
  ...extra,
});
eq(L.CHIEN_LUOC_MAC_DINH, 'muoi-nuoc', 'mặc định phải là muoi-nuoc tới khi Henry chốt');
// 'muoi-nuoc' (mặc định): 10 nước lịch riêng → quyDoi; mọi nước khác → asRecorded
for (const [ten, lich] of [
  ['Nhật Bản', 'jp'],
  ['Hàn Quốc', 'kr'],
  ['Trung Quốc', 'cn'],
  ['Thái Lan', 'cn'],
  ['Indonesia', 'cn'],
  ['Singapore', 'cn'],
])
  eq(lichThuVien(nguoi(ten)), lich, `lịch ${ten}`);
for (const ten of ['Hoa Kỳ', 'Pháp', 'Việt Nam', 'Ấn Độ', null, ''])
  eq(lichThuVien(nguoi(ten)), 'vn', `lịch ${ten} phải là vn`);
eq(chartInput(nguoi('Hoa Kỳ'), 10).asRecorded, true, 'Mỹ asRecorded (muoi-nuoc)');
eq(chartInput(nguoi('Hoa Kỳ'), 10).country, undefined, 'Mỹ KHÔNG country (muoi-nuoc)');
eq(chartInput(nguoi('Nhật Bản'), 10).country, 'JP', 'JP country');
eq(birthChoComposer(nguoi('Pháp'), 3).asRecorded, true, 'composer Pháp asRecorded');
eq(birthChoComposer(nguoi('Hàn Quốc'), 3).country, 'KR', 'composer KR');
eq(engineTheoQuyUoc(eng, nguoi('Hoa Kỳ')), eng, 'nước khác: engine nguyên');
for (const [ten, d, h] of [
  ['Thái Lan', '1985-02-19', 12],
  ['Nhật Bản', '1948-07-01', 2],
  ['Hàn Quốc', '1970-01-01', 22],
]) {
  const r = nguoi(ten, { birth_date: d });
  const a = engineTheoQuyUoc(eng, r).computeChart({
    ...chartInput(nguoi('Pháp', { birth_date: d }), h),
  });
  const b = eng.computeChart(chartInput(r, h));
  eq(JSON.stringify(a.amLich) + a.gioChi, JSON.stringify(b.amLich) + b.gioChi, `engine bọc ${ten}`);
}
// 'as-recorded': mọi người asRecorded
eq(
  chartInput(nguoi('Nhật Bản'), 10, 0, 'as-recorded').asRecorded,
  true,
  'as-recorded: JP vẫn asRecorded'
);
eq(lichThuVien(nguoi('Nhật Bản'), 'as-recorded'), 'vn', 'as-recorded: lịch vn');
// 'noi-sinh': có giờ ⇒ quyDoi theo noi (cả Mỹ/Âu); không giờ ⇒ asRecorded; thiếu noi ⇒ TỪ CHỐI
const ns = (iso, tz, extra = {}) => nguoi('x', { noi: { iso, tz }, ...extra });
eq(
  chartInput(ns('US', 'America/Los_Angeles'), 10, 0, 'noi-sinh').country,
  'US',
  'noi-sinh: Mỹ quyDoi'
);
eq(
  chartInput(ns('US', 'America/Los_Angeles'), 10, 0, 'noi-sinh').asRecorded,
  undefined,
  'noi-sinh: Mỹ KHÔNG asRecorded'
);
eq(chartInput(ns('VN'), 10, 0, 'noi-sinh').country, 'VN', 'noi-sinh: VN toVnHour');
eq(
  noiSinhChoEngine({ iso: 'zz', tz: 'Africa/Accra' }).country,
  'XX',
  'noi-sinh: ngoài danh sách → XX + múi'
);
eq(
  chartInput(ns('JP', 'Asia/Tokyo', { birth_time: null }), 10, 0, 'noi-sinh').asRecorded,
  true,
  'noi-sinh: không giờ asRecorded'
);
for (const [ten, r] of [
  ['không noi', nguoi('x')],
  ['US thiếu múi', ns('US', undefined)],
  ['XX thiếu múi', ns('ZZ', undefined)],
]) {
  try {
    chartInput(r, 10, 0, 'noi-sinh');
    bad(`${ten}: phải ném KhoThieuNoiSinh`);
  } catch (e) {
    if (!(e instanceof KhoThieuNoiSinh)) bad(`${ten}: ném sai loại lỗi (${e && e.message})`);
  }
}
// lá số thật: Los Angeles 10:00 5/5/1950 ⇒ 01:00 ngày 6 (giờ VN) — đúng như form
const la = eng.computeChart(chartInput(ns('US', 'America/Los_Angeles'), 10, 0, 'noi-sinh'));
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
  'noi-sinh: LA 10:00 = 01:00 ngày sau (VN)'
);
try {
  chartInput(nguoi('Nhật Bản'), 10, 0, 'khong-co');
  bad('chiến lược lạ phải ném lỗi');
} catch {
  /* đúng: ném */
}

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
