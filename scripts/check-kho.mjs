#!/usr/bin/env node
/**
 * BỘ DÒ: thư viện người nổi tiếng (lib/kho) giữ MỘT quy ước lịch + đọc DB đúng luật.
 *   1. `asRecorded` chỉ được xuất hiện trong lib/kho/lich.mjs — nơi khác tự đặt là lá số vẽ / bước chọn giờ / 23 chương
 *      đi ba đường lịch khác nhau (im lặng: trang vẫn dựng, chỉ là bài luận nói về một lá số khác).
 *   2. Hành vi lich.mjs bằng CHẠY THẬT cho cả 3 chiến lược ('muoi-nuoc' mặc định · 'as-recorded' · 'tz-off'): mặc định
 *      giữ nguyên tới khi Henry chốt; 'tz-off' = giờ ghi nhận − birth_tz_off + múi VN lịch sử (vector Gates/Clinton/Trump), Rodden B/C/DD/XX không dùng giờ.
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
// 'tz-off': Rodden AA/A + birth_time + birth_tz_off ⇒ giờ + NGÀY VN (asRecorded); B/C/DD/XX & không giờ ⇒ như estimated
const tz = (extra) => ({
  birth_date: '1955-10-28',
  gender: 'nam',
  country: 'Hoa Kỳ',
  birth_time: '22:00:00',
  birth_tz_off: -480,
  rodden: 'AA',
  ...extra,
});
const gv = (r) => {
  const c = chartInput(r, 0, 0, 'tz-off');
  return `${c.y}-${c.m}-${c.d} ${c.hour}:${c.minute}${c.asRecorded ? ' rec' : ''}`;
};
eq(gv(tz({})), '1955-10-29 13:0 rec', 'tz-off: Gates 22:00 28/10/1955 UTC−8 → 13:00 29/10 VN');
eq(
  gv(tz({ birth_date: '1946-08-19', birth_time: '08:51:00', birth_tz_off: -360 })),
  '1946-8-19 21:51 rec',
  'tz-off: Clinton 08:51 UTC−6 → 21:51 VN (Hợi, không phải Tuất)'
);
eq(
  gv(tz({ birth_date: '1946-06-14', birth_time: '10:54:00', birth_tz_off: -240 })),
  '1946-6-14 21:54 rec',
  'tz-off: Trump 10:54 UTC−4 → 21:54 VN'
);
eq(
  gv(tz({ birth_tz_off: 420, birth_time: '12:00:00' })),
  '1955-10-28 12:0 rec',
  'tz-off: sinh ở VN (UTC+7) giữ nguyên giờ'
);
const gioChi = (r) => eng.computeChart(chartInput(r, 0, 0, 'tz-off')).gioChi;
eq(gioChi(tz({})), 'Mùi', 'tz-off: Gates lá số giờ Mùi');
eq(
  gioChi(tz({ birth_date: '1946-08-19', birth_time: '08:51:00', birth_tz_off: -360 })),
  'Hợi',
  'tz-off: Clinton giờ Hợi'
);
// B/C/DD/XX hoặc thiếu tz_off/không giờ ⇒ KHÔNG dùng giờ ghi nhận: giờ truyền vào (canh engine chọn), ngày như ghi
for (const [ten, r] of [
  ['Rodden B', tz({ rodden: 'B' })],
  ['Rodden DD', tz({ rodden: 'DD' })],
  ['thiếu tz_off', tz({ birth_tz_off: null })],
  ['không giờ', tz({ birth_time: null })],
])
  eq(
    gv(r).replace(/^1955-10-28 \d+:0/, 'X'),
    'X rec',
    `tz-off: ${ten} → như estimated (ngày ghi nhận, hour truyền vào)`
  );
eq(
  chartInput(tz({ rodden: 'B' }), 6, 0, 'tz-off').hour,
  6,
  'tz-off: Rodden B dùng hour truyền vào'
);
eq(chartInput(tz({ rodden: 'a' }), 6, 0, 'tz-off').hour, 13, 'tz-off: rodden chữ thường vẫn là A');
eq(birthChoComposer(tz({}), 0, 0, 'tz-off').day, 29, 'composer nhận NGÀY VN');
eq(birthChoComposer(tz({}), 0, 0, 'tz-off').hour, 13, 'composer nhận GIỜ VN');
eq(lichThuVien(tz({}), 'tz-off'), 'vn', 'tz-off: lịch vn');
eq(engineTheoQuyUoc(eng, tz({}), 'tz-off'), eng, 'tz-off: engine nguyên');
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
