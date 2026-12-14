#!/usr/bin/env node
/**
 * BỘ DÒ: thư viện người nổi tiếng (lib/kho) giữ MỘT quy ước lịch + đọc DB đúng luật.
 *   1. `asRecorded` chỉ được xuất hiện trong lib/kho/lich.mjs — nơi khác tự đặt là lá số vẽ / bước chọn giờ / 23 chương
 *      đi ba đường lịch khác nhau (im lặng: trang vẫn dựng, chỉ là bài luận nói về một lá số khác).
 *   2. Lá số dựng TỪ bản ghi giờ an sao của hororacle (gio-an-sao.tsv.gz): 6 vector cứng (Gates/Clinton/Trump/Adams + 2 dòng
 *      `doan`) ra đúng Mệnh/cục/Thân/canh của file; composer dựng từ (ngay_an_sao, gio_idx) cùng Mệnh/cục/Thân; thiếu/sai bản ghi ⇒ TỪ CHỐI;
 *      có checkout hororacle ⇒ thêm 800 dòng ngẫu nhiên cố định seed (400 adb + 400 doan) khớp engine.
 *   3. lib/kho/doc.ts: mọi fetch tới Supabase có `cache: 'no-store'`; công tắc `kho.trang` mặc định TẮT.
 *   4. Nếu có checkout hororacle (HORORACLE_DIR, mặc định ~/hororacle): slug.mjs / wd.mjs / doi-chieu.ts giống từng byte.
 * Red-team: thêm `asRecorded` vào lib/kho/gio.mjs ⇒ phải đỏ; đổi ngày an sao ⇒ mục 2 đỏ.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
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

// 2) hành vi lich.mjs (chạy thật) — lá số dựng TỪ bản ghi giờ an sao của hororacle (docs/giao-app-tuvi.md), không tự suy
const L = await import(join(R, 'lib/kho/lich.mjs'));
const { chartInput, birthChoComposer, gioAnSao, mucCua, KhoThieuAnSao } = L;
const { createEngine } = await import(join(R, 'lib/composer/vendor/lib/engine-core.mjs'));
const { compose, loadEngine } = await import(join(R, 'lib/composer/vendor/composer/index.mjs'));
const eng = createEngine({
  'pchip.js': join(R, 'public/tools-shared/pchip.js'),
  'tuvi-ansao-engine.js': join(R, 'public/tuvi-ansao-engine.js'),
  'tuvi-laso-format.js': join(R, 'public/tuvi-laso-format.js'),
  'vn-timezone.js': join(R, 'public/tools-shared/vn-timezone.js'),
  'noi-sinh.js': join(R, 'public/tools-shared/noi-sinh.js'),
  'am-duong.js': join(R, 'public/tools-shared/am-duong.js'),
});
const eq = (a, b, m) => a === b || bad(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
// Vector cứng (bản sao các dòng của data/kho/gio-an-sao.tsv.gz, hororacle dab56bef) — chạy cả khi CI không có checkout hororacle.
// [qid, nguon, ngay_an_sao, gio_vn, gio_idx, menh, cuc, than]
const VEC = [
  [
    'Q5284 Gates 22:00 28/10/1955 UTC−8',
    'adb',
    '1955-10-29',
    '13:00',
    7,
    'Mão',
    'Thổ Ngũ Cục',
    'Tỵ',
  ],
  ['Q1124 Clinton 08:51 UTC−6', 'adb', '1946-08-19', '21:51', 11, 'Dậu', 'Hỏa Lục Cục', 'Mùi'],
  ['Q22686 Trump 10:54 UTC−4', 'adb', '1946-06-14', '21:54', 11, 'Mùi', 'Kim Tứ Cục', 'Tỵ'],
  ['Q42 Adams 11:10 UTC+0', 'adb', '1952-03-11', '19:10', 10, 'Tỵ', 'Hỏa Lục Cục', 'Sửu'],
  ['Q7747 (hạng DD có giờ ADB → doan)', 'doan', '1952-10-07', '', 5, 'Thìn', 'Hỏa Lục Cục', 'Dần'],
  ['Q1124553 (không giờ → doan)', 'doan', '1924-09-03', '', 10, 'Hợi', 'Hỏa Lục Cục', 'Mùi'],
];
const anOf = (v) => ({ nguon: v[1], ngay_an_sao: v[2], gio_vn: v[3] || null, gio_idx: v[4] });
const laso = (a, g = 'nam') => {
  const c = eng.computeChart(chartInput(a, g));
  const th = c.ls.palaces.find((p) => p.isThan);
  return {
    menh: c.ls.palaces.find((p) => p.isMenh).diaChi,
    cuc: String(c.ls.cuc),
    than: th ? th.diaChi : '',
    gio: c.gioChi,
  };
};
for (const v of VEC) {
  const g = laso(anOf(v));
  eq(g.menh, v[5], `${v[0]}: Mệnh`);
  eq(g.cuc, v[6], `${v[0]}: cục`);
  eq(g.than, v[7], `${v[0]}: Thân`);
  eq(g.gio, CHI[v[4]], `${v[0]}: canh = gio_idx`);
}
eq(mucCua({ nguon: 'adb' }), 'nghiem-chung', 'adb ⇒ /nghiem-chung');
eq(
  mucCua({ nguon: 'doan' }),
  'xac-dinh-gio-sinh',
  'doan (kể cả B/C/DD/XX có giờ) ⇒ /xac-dinh-gio-sinh'
);
eq(
  JSON.stringify(gioAnSao(anOf(VEC[0]))),
  '{"y":1955,"m":10,"d":29,"hour":13,"minute":0}',
  'adb: ngày + giờ VN'
);
eq(
  JSON.stringify(gioAnSao({ nguon: 'doan', ngay_an_sao: '1990-01-01', gio_idx: 0 })),
  '{"y":1990,"m":1,"d":1,"hour":0,"minute":0}',
  'doan: Tý ⇒ 0h'
);
eq(gioAnSao({ nguon: 'doan', ngay_an_sao: '1990-01-01', gio_idx: 5 }).hour, 10, 'doan: gio_idx*2');
eq(chartInput(anOf(VEC[0]), 'nu').gender, 'nu', 'giới tính nữ');
eq(
  chartInput(anOf(VEC[0]), null).asRecorded,
  true,
  'asRecorded (múi giờ đã đổi ở file, không đổi lần hai)'
);
// thiếu/sai bản ghi ⇒ TỪ CHỐI, không tự suy từ birth_time
for (const [ten, a] of [
  ['null', null],
  ['thiếu ngày', { nguon: 'doan', gio_idx: 3 }],
  ['gio_idx lạ', { nguon: 'doan', ngay_an_sao: '1990-01-01', gio_idx: 12 }],
  ['adb thiếu gio_vn', { nguon: 'adb', ngay_an_sao: '1990-01-01', gio_idx: 3 }],
  ['nguon lạ', { nguon: 'x', ngay_an_sao: '1990-01-01', gio_idx: 3 }],
]) {
  try {
    gioAnSao(a);
    bad(`${ten}: phải ném KhoThieuAnSao`);
  } catch (e) {
    if (!(e instanceof KhoThieuAnSao)) bad(`${ten}: ném sai loại lỗi (${e && e.message})`);
  }
}
// Composer dựng từ (ngay_an_sao, gio_idx) phải ra ĐÚNG menh/cuc/than của file — cùng bản ghi với lá số vẽ
const ce = loadEngine(eng, { sourcesDir: join(R, 'lib/composer/data/sources') });
const lib = JSON.parse(fs.readFileSync(path.join(R, 'lib/composer/data/vi/thu-vien.json'), 'utf8'));
const soComposer = (a) => {
  const m = compose(birthChoComposer(a, 'nam'), {
    library: lib,
    namXem: 2026,
    engine: ce,
    locale: 'vi',
  }).meta;
  return { cuc: String(m.cuc), menh: m.menh?.cung_chi ?? '', than: m.than?.chi ?? '' };
};
for (const v of VEC) {
  const m = soComposer(anOf(v));
  eq(m.cuc, v[6], `${v[0]}: composer cục`);
  if (!String(m.menh).includes(v[5])) bad(`${v[0]}: composer Mệnh «${m.menh}» không chứa ${v[5]}`);
  if (v[7] && !String(m.than).includes(v[7]))
    bad(`${v[0]}: composer Thân «${m.than}» không chứa ${v[7]}`);
}
// Nếu có checkout hororacle: đối chiếu một mẫu CỐ ĐỊNH SEED của cả file (cả hai loại, cả dòng đổi/không đổi) với engine
const HOR = process.env.HORORACLE_DIR || '/home/user/hororacle';
const TSV = path.join(HOR, 'data/kho/gio-an-sao.tsv.gz');
let mau = 0;
if (fs.existsSync(TSV)) {
  const rows = zlib
    .gunzipSync(fs.readFileSync(TSV))
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .slice(1)
    .map((l) => l.split('\t'));
  let seed = 20261208;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  const adb = rows.filter((r) => r[1] === 'adb');
  const doan = rows.filter((r) => r[1] === 'doan');
  const pick = [
    ...Array.from({ length: 400 }, () => adb[Math.floor(rnd() * adb.length)]),
    ...Array.from({ length: 400 }, () => doan[Math.floor(rnd() * doan.length)]),
  ];
  for (const r of pick) {
    const a = { nguon: r[1], ngay_an_sao: r[6], gio_vn: r[7] || null, gio_idx: Number(r[8]) };
    const g = laso(a);
    mau++;
    if (g.menh !== r[9] || g.cuc !== r[10] || g.than !== r[11] || g.gio !== CHI[a.gio_idx])
      bad(`${r[0]}: engine ≠ file (${JSON.stringify(g)} vs ${r.slice(8, 12)})`);
  }
  const ds = pick.slice(0, 12).concat(pick.slice(-12));
  for (const r of ds) {
    const a = { nguon: r[1], ngay_an_sao: r[6], gio_vn: r[7] || null, gio_idx: Number(r[8]) };
    const m = soComposer(a);
    if (m.cuc !== r[10] || m.menh !== r[9] || m.than !== r[11])
      bad(`${r[0]}: composer ${JSON.stringify(m)} ≠ file ${r.slice(9, 12)}`);
  }
}

// 2b) chuyen.mjs — redirect (slug cũ → mới, tầng, tên, locale)
const C = await import(join(R, 'lib/kho/chuyen.mjs'));
C.datBangSlugCu({
  'angelina-jolie': ['angelina-jolie-q13909', 'n'],
  'guy-forget': ['guy-forget-q560175', 'x'],
});
eq(
  JSON.stringify(C.buoc1('angelina-jolie-q13909')),
  '{"loai":"kho","qid":"Q13909"}',
  'buoc1: slug kho'
);
eq(
  JSON.stringify(C.buoc1('angelina-jolie')),
  '{"loai":"chuyen","den":"/nghiem-chung/angelina-jolie-q13909"}',
  'buoc1: slug cũ → mục + slug mới'
);
eq(
  JSON.stringify(C.buoc1('guy-forget')),
  '{"loai":"chuyen","den":"/xac-dinh-gio-sinh/guy-forget-q560175"}',
  'buoc1: slug cũ xác định giờ'
);
eq(C.buoc1('khong-ton-tai').loai, 'khong', 'buoc1: slug lạ → 404');
eq(C.buoc1('constructor').loai, 'khong', 'buoc1: không dính prototype');
const rowAJ = { qid: 'Q13909', name: 'Angelina Jolie' };
eq(
  C.buoc2('angelina-jolie-q13909', 'nghiem-chung', rowAJ, { nguon: 'adb' }).loai,
  'ok',
  'buoc2: đúng mục, đúng tên'
);
eq(
  C.buoc2('angelina-jolie-q13909', 'xac-dinh-gio-sinh', rowAJ, { nguon: 'adb' }).den,
  '/nghiem-chung/angelina-jolie-q13909',
  'buoc2: sai mục → mục đúng'
);
eq(
  C.buoc2('angelina-jolie-q13909', 'nghiem-chung', rowAJ, { nguon: 'doan' }).den,
  '/xac-dinh-gio-sinh/angelina-jolie-q13909',
  'buoc2: B/C/DD/XX → xác định giờ'
);
eq(
  C.buoc2('jolie-q13909', 'nghiem-chung', rowAJ, { nguon: 'adb' }).den,
  '/nghiem-chung/angelina-jolie-q13909',
  'buoc2: tên đổi → slug chuẩn'
);
eq(
  C.duongKhongLocale('/ja/nghiem-chung/angelina-jolie'),
  '/nghiem-chung/angelina-jolie',
  'locale ja → bỏ tiền tố'
);
eq(C.duongKhongLocale('/en/xac-dinh-gio-sinh'), '/xac-dinh-gio-sinh', 'locale en hub');
eq(C.duongKhongLocale('/zh-cn/nghiem-chung/x'), '/nghiem-chung/x', 'locale zh-cn');
eq(C.duongKhongLocale('/nghiem-chung/x'), null, 'không tiền tố → null');
eq(C.duongKhongLocale('/ja/ngay-tot'), null, 'mục khác không đụng');
C.datBangSlugCu(undefined);
// bảng slug cũ thật (nếu đã dựng bằng dung-slug-cu.mjs --db --ghi): mỗi slug cũ không trùng khuôn slug kho; slug mới đúng khuôn
const SC = path.join(R, 'data/kho/slug-cu.json');
if (fs.existsSync(SC)) {
  const t = JSON.parse(fs.readFileSync(SC, 'utf8'));
  const { KHO_SLUG } = await import(join(R, 'lib/kho/slug.mjs'));
  let n = 0;
  for (const [cu, [moi, m]] of Object.entries(t)) {
    n++;
    if (KHO_SLUG.test(cu)) bad(`slug-cu: slug cũ «${cu}» trùng khuôn slug kho`);
    if (!KHO_SLUG.test(moi)) bad(`slug-cu: «${cu}» → slug mới «${moi}» sai khuôn`);
    if (m !== 'n' && m !== 'x') bad(`slug-cu: «${cu}» mục lạ «${m}»`);
  }
  if (n < 5000)
    bad(
      `slug-cu.json chỉ có ${n} slug (cần ~5.800: 3.394 thư viện + 2.406 nc_ho_so) — dựng lại với --db`
    );
} else
  console.log(
    '⚠ data/kho/slug-cu.json CHƯA có — dựng bằng `node scripts/kho/dung-slug-cu.mjs --db --ghi` TRƯỚC khi bật kho.trang.'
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
console.log(
  `✅ check:kho — một quy ước lịch (${mau} dòng file đối chiếu engine), doc.ts no-store, công tắc mặc định TẮT.`
);
