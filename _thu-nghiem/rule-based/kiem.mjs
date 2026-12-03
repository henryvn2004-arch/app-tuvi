#!/usr/bin/env node
// ============================================================
// KIỂM v4 — chạy 4 lá test (3 lá cũ + 1 lá sinh ở Đài Bắc) qua composer và kiểm từng điều kiện.
//
//   node _thu-nghiem/rule-based/kiem.mjs          # chỉ kiểm
//   node _thu-nghiem/rule-based/kiem.mjs --ghi    # kiểm + ghi luan-giai-<…>-v4.md / .json
//
// Mỗi lá phải đạt: thiếu = 0 · câu lặp nguyên văn = 0 · cụm vượt ngân sách = 0 · lint vị trí = 0
// · đủ 24 chương theo đúng thứ tự/tên của lib/pdf/phan-labels.ts · hai lần chạy ra cùng một bản.
// Kèm các phép "đột biến" để chắc bộ dò thật sự ăn (xanh oan nguy hơn đỏ oan):
//   • bộ dò lặp cụm phải bắt được lỗi của bản v2/v3 cũ (đọc lại file .md cũ);
//   • lint vị trí phải bắt được một khối mở bằng "Thêm…" mà không có bản đứng đầu;
//   • bộ ghép không được để đoạn "đứng đầu" nào mở bằng từ nối.
// ============================================================
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import {
  loadEngine,
  compose,
  dungMarkdown,
  lint,
  NganSach,
  tuNoiDau,
  PHAN_LABELS,
  giaiNoiSinh,
} from './composer/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const library = JSON.parse(readFileSync(join(HERE, 'thu-vien.json'), 'utf8'));
const engine = loadEngine(ROOT);
const NAM_XEM = 2026; // cố định: kiểm phải lặp lại được, không phụ thuộc đồng hồ
const ghi = process.argv.includes('--ghi');

const LA_SO = [
  {
    ten: 'luan-giai-1984-05-09-suu-nam',
    birth: { day: 9, month: 5, year: 1984, hour: 1, minute: 45, gender: 'nam' },
  },
  {
    ten: 'luan-giai-1962-12-27-ty-nu',
    birth: { day: 27, month: 12, year: 1962, hour: 9, minute: 30, gender: 'nu' },
  },
  {
    ten: 'luan-giai-1960-01-04-ty-nam',
    birth: { day: 4, month: 1, year: 1960, hour: 9, minute: 30, gender: 'nam' },
  },
  {
    ten: 'luan-giai-TAIPEI-nam',
    birth: {
      day: 23,
      month: 11,
      year: 1984,
      hour: 14,
      minute: 30,
      gender: 'nam',
      country: 'TW',
      tz: 'Asia/Taipei',
    },
  },
];

let loi = 0;
const ok = (dieu, dat, chiTiet = '') => {
  if (!dat) loi++;
  console.log(`  ${dat ? 'ĐẠT ' : 'HỎNG'} ${dieu}${chiTiet ? ' — ' + chiTiet : ''}`);
};

// ── Nhãn 24 chương từ chính file TS của repo ─────────────────
let nhanTS = null;
try {
  const ts = readFileSync(join(ROOT, 'lib/pdf/phan-labels.ts'), 'utf8');
  nhanTS = {};
  for (const m of ts.matchAll(/'(\d+)':\s*'([^']+)'/g)) nhanTS[+m[1]] = m[2];
} catch {
  nhanTS = null;
}
console.log('== bộ nhãn 24 chương');
ok(
  'PHAN_LABELS trong composer giống lib/pdf/phan-labels.ts',
  nhanTS &&
    Object.keys(PHAN_LABELS).length === 24 &&
    Object.entries(PHAN_LABELS).every(([k, v]) => nhanTS[k] === v),
  nhanTS ? '' : 'không đọc được file TS'
);

console.log('== lint thư viện');
const lk = lint(library);
ok(
  `lint vị trí = 0 (${lk.so_khoi} khối, ${lk.so_chuoi} chuỗi)`,
  lk.loi.length === 0,
  lk.loi
    .slice(0, 3)
    .map((x) => x.vi_tri)
    .join(' ; ')
);
{
  const mut = structuredClone(library);
  mut.bien_dieu['sat|Linh Tinh|Mệnh'].van = 'Thêm sao lửa ngầm: thử nghiệm đột biến.';
  delete mut.bien_dieu['sat|Linh Tinh|Mệnh'].van_dau;
  const l2 = lint(mut);
  ok(
    'đột biến "Thêm…" không có bản đứng đầu bị lint bắt',
    l2.loi.length === 1 && /Thêm/.test(l2.loi[0].thong_bao),
    `${l2.loi.length} lỗi`
  );
  const mut2 = structuredClone(library);
  mut2.bien_dieu['sat|Linh Tinh|Mệnh'].van_dau =
    'Ngoài ra sao lửa ngầm: bản đứng đầu mà vẫn mở bằng từ nối.';
  ok('bản `_dau` mở bằng "Ngoài ra" bị lint bắt', lint(mut2).loi.length === 1);
}

console.log('== bộ dò lặp cụm bắt được lỗi bản cũ (v2/v3)');
{
  const cu = readFileSync(join(HERE, 'luan-giai-1962-12-27-ty-nu.md'), 'utf8');
  const ent = [...engine.starNames, 'Tuần', 'Triệt'];
  const dem = (md) => {
    const b = new NganSach(library._ngan_sach, ent);
    for (const l of md.split('\n')) if (l && !l.startsWith('#') && !l.startsWith('>')) b.them(l);
    return b.thongKe(60);
  };
  const tk = dem(cu);
  const nho = (c) => (tk.vuot_cum.find((x) => x.cum === c) || {}).so_lan || 0;
  ok('bản v3 lá 1962: "sách" vượt trần', nho('sách') > 9, `sách×${nho('sách')} (trần 9)`);
  ok(
    'bản v3 lá 1962: "thế tam hợp" vượt trần',
    nho('thế tam hợp') > 3,
    `×${nho('thế tam hợp')} (trần 3)`
  );
  ok('bản v3 lá 1962: "giấy tờ" vượt trần', nho('giấy tờ') > 3, `×${nho('giấy tờ')} (trần 3)`);
  ok('bản v3 lá 1962: tổng số cụm vượt ≥ 5', tk.so_vuot >= 5, `${tk.so_vuot} cụm`);
}

const KET_QUA = [];
for (const la of LA_SO) {
  console.log(`== ${la.ten}`);
  const kq = compose(la.birth, { library, namXem: NAM_XEM, engine });
  const kq2 = compose(la.birth, {
    library: structuredClone(library),
    namXem: NAM_XEM,
    engine: loadEngine(ROOT),
  });
  const t = kq.meta.thong_ke;
  ok(
    'thiếu khối = 0',
    t.thieu === 0,
    `${t.thieu}${t.thieu ? ' : ' + kq.report.thieu.join(' ; ') : ''}`
  );
  ok('câu lặp nguyên văn = 0', t.cau_lap_nguyen_van === 0, String(t.cau_lap_nguyen_van));
  const ns = kq.report.ngan_sach;
  ok(
    'cụm vượt ngân sách = 0',
    ns.so_vuot === 0,
    `${ns.so_vuot}${ns.so_vuot ? ' : ' + [...ns.vuot_cum, ...ns.vuot_chung].map((x) => `${x.cum}×${x.so_lan}/${x.tran}`).join(' ; ') : ''}`
  );
  ok('lint vị trí = 0', lk.loi.length === 0);
  // đoạn "đứng đầu" của cung không được mở bằng từ nối
  let dauNoi = [];
  for (const c of kq.chapters.slice(1, 13)) {
    const ps = c.markdown.split('\n\n');
    let iNhan = -1;
    ps.forEach((p, i) => {
      if (/^\*\*[^*]+\.\*\* /.test(p)) iNhan = i;
    });
    const p = ps[iNhan + 1];
    if (p && !p.startsWith('→') && tuNoiDau(p)) dauNoi.push(`${c.title}: "${p.slice(0, 40)}…"`);
  }
  ok(
    'không đoạn động ĐẦU TIÊN nào của cung mở bằng từ nối',
    dauNoi.length === 0,
    dauNoi.join(' ; ')
  );
  const ch = kq.chapters;
  ok('đủ 24 chương, n = 1..24', ch.length === 24 && ch.every((c, i) => c.n === i + 1));
  ok(
    'tên chương 1–13 khớp phan-labels.ts',
    ch[0].title === PHAN_LABELS[1] &&
      [
        'Cung Mệnh',
        'Phụ Mẫu',
        'Phúc Đức',
        'Điền Trạch',
        'Quan Lộc',
        'Nô Bộc',
        'Thiên Di',
        'Tật Ách',
        'Tài Bạch',
        'Tử Tức',
        'Phu Thê',
        'Huynh Đệ',
      ].every((ten, i) => ch[1 + i].title === ten && Object.values(PHAN_LABELS).includes(ten)) &&
      ch[13].title === `Tổng Quan ${PHAN_LABELS[16]}`
  );
  ok(
    'chương 15–23 là 9 đại vận, chương 24 là năm xem',
    ch.slice(14, 23).every((c) => /^Đại Vận \d · \d+–\d+ tuổi$/.test(c.title)) &&
      ch[23].title === `${PHAN_LABELS[18]} ${NAM_XEM}`
  );
  ok(
    'mọi chương có nội dung',
    ch.every((c) => c.markdown.length > 60),
    ch
      .filter((c) => c.markdown.length <= 60)
      .map((c) => c.n)
      .join(',')
  );
  ok(
    'hai lần chạy (bản sao thư viện, engine nạp lại) ra cùng một bản từng byte',
    JSON.stringify(kq.chapters) === JSON.stringify(kq2.chapters) &&
      JSON.stringify(kq.meta) === JSON.stringify(kq2.meta)
  );
  ok(
    'JSON chỉ có { meta, chapters }, mỗi chương { n, key, title, markdown }',
    ch.every((c) => Object.keys(c).sort().join() === 'key,markdown,n,title')
  );
  console.log(
    `  . ${t.so_chu} chữ · ${t.so_khoi_dung} khối dùng · ${t.cau_phu_bi_bo} câu phụ bị bỏ vì vượt ngân sách · lịch ${kq.meta.engine.lich} · âm lịch ${kq.meta.am_lich.ngay}/${kq.meta.am_lich.thang} ${kq.meta.am_lich.can_chi_nam}`
  );
  KET_QUA.push({ la, kq });
  if (ghi) {
    const ten =
      la.ten === 'luan-giai-TAIPEI-nam'
        ? `luan-giai-${String(la.birth.year)}-${String(la.birth.month).padStart(2, '0')}-${String(la.birth.day).padStart(2, '0')}-${kq.meta.engine.gio_chi.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')}-${la.birth.gender}-tw`
        : la.ten;
    writeFileSync(join(HERE, `${ten}-v4.md`), dungMarkdown(kq));
    writeFileSync(
      join(HERE, `${ten}-v4.json`),
      JSON.stringify({ meta: kq.meta, chapters: kq.chapters }, null, 1) + '\n'
    );
    writeFileSync(join(HERE, `${ten}-v4.log.json`), JSON.stringify(kq.report, null, 1) + '\n');
    console.log(`  . ghi ${ten}-v4.{md,json,log.json}`);
  }
}

console.log('== chiều cung trống chính tinh (vô chính diệu)');
{
  const b = LA_SO[2].birth; // Mệnh vô chính diệu + Triệt
  const co = compose(b, { library, namXem: NAM_XEM, engine });
  ok(
    'Triệt ở Mệnh VCD dùng khối `tt|*|Mệnh|VCD`, không dùng khối Triệt chung',
    co.report.khoi_dung.includes('bien_dieu::tt|*|Mệnh|VCD') &&
      !co.report.khoi_dung.includes('bien_dieu::tt|Triệt|Mệnh')
  );
  const bo = structuredClone(library);
  delete bo.bien_dieu['tt|*|Mệnh|VCD'];
  delete bo.bien_dieu['tt|*|VCD'];
  const ko = compose(b, { library: bo, namXem: NAM_XEM, engine });
  ok(
    'đối chứng: bỏ khối VCD thì rơi về khối Triệt chung (chiều khoá thật sự định tuyến)',
    ko.report.khoi_dung.includes('bien_dieu::tt|Triệt|Mệnh') &&
      /tiềm năng bị kìm/.test(ko.chapters[1].markdown)
  );
  ok(
    'chương Mệnh VCD không còn gọi Triệt là "kìm tiềm năng"',
    !/tiềm năng bị kìm/.test(co.chapters[1].markdown)
  );
}

console.log('== quét ngẫu nhiên: mọi khoá dai_van :: bo|… đều có khối');
{
  // Engine đổi cách xếp bộ sao (getBoSao) thì phân bố cặp bộ sao đổi theo; bài này để khoá thiếu không lọt.
  let seed = 20261203;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const thay = new Set();
  const gap = {};
  for (let i = 0; i < 300; i++) {
    const b = {
      day: 1 + Math.floor(rnd() * 28),
      month: 1 + Math.floor(rnd() * 12),
      year: 1940 + Math.floor(rnd() * 80),
      hour: Math.floor(rnd() * 24),
      minute: 30,
      gender: rnd() < 0.5 ? 'nam' : 'nu',
    };
    const kq = compose(b, { library, namXem: NAM_XEM, engine });
    for (const d of kq.report.dai_van) {
      gap[d.bo] = (gap[d.bo] || 0) + 1;
      if (!library.dai_van[d.bo]) thay.add(d.bo);
    }
  }
  ok(
    `300 lá × 9 vận: mọi khoá bo|… có khối (gặp ${Object.keys(gap).length} khoá)`,
    thay.size === 0,
    [...thay].join(' ; ')
  );
  const du = ['TPVT', 'CNDL', 'SPT', 'CN'].flatMap((a) =>
    ['TPVT', 'CNDL', 'SPT', 'CN'].map((b) => `bo|${a}>${b}`)
  );
  ok(
    'thư viện có đủ 16 cặp bo|A>B',
    du.every((k) => library.dai_van[k]),
    du.filter((k) => !library.dai_van[k]).join(' ; ')
  );
}

console.log('== nơi sinh');
{
  const tw = KET_QUA[3].kq;
  const la = LA_SO[3].birth;
  const q = engine.NoiSinh.quyDoi(
    { ngay: la.day, thang: la.month, nam: la.year, gio: la.hour, phut: la.minute },
    'TW',
    'Asia/Taipei'
  );
  ok(
    'Đài Bắc đi qua NoiSinh.quyDoi, lịch "cn"',
    tw.meta.engine.lich === 'cn' && tw.meta.engine.gio === q.gio && tw.meta.engine.ngay === q.ngay,
    JSON.stringify(tw.meta.engine)
  );
  const vn = engine.E.convertDuongToAm(q.ngay, q.thang, q.nam, 13, 'vn').amLich;
  const cn = engine.E.convertDuongToAm(q.ngay, q.thang, q.nam, 13, 'cn').amLich;
  ok(
    'cùng ngày dương, âm lịch Trung/Đài ≠ âm lịch VN (lá này đổi thật)',
    vn.day !== cn.day || vn.month !== cn.month,
    `cn ${cn.day}/${cn.month} · vn ${vn.day}/${vn.month}`
  );
  const a = compose({ ...LA_SO[0].birth }, { library, namXem: NAM_XEM, engine });
  const b = compose({ ...LA_SO[0].birth, country: 'VN' }, { library, namXem: NAM_XEM, engine });
  ok(
    'người sinh ở VN: bỏ trống nước = "VN", cùng một bản',
    JSON.stringify(a.chapters) === JSON.stringify(b.chapters)
  );
  const g = giaiNoiSinh({ ...LA_SO[2].birth }, engine);
  const toVn = engine.VnTimezone.toVnHour(9, 30, 420, 4, 1, 1960);
  ok(
    'VN đi đường cũ VnTimezone.toVnHour (lá 1960: bảng múi giờ VN lịch sử +8)',
    g.lich === 'vn' && g.gio === toVn.h && g.phut === toVn.m,
    `giờ vào engine ${g.gio}:${g.phut}`
  );
}

console.log('== composer thuần, không dính repo');
{
  const dsFiles = ['compose.mjs', 'ngan-sach.mjs', 'lint.mjs', 'chuong.mjs'];
  for (const f of dsFiles) {
    const s = readFileSync(join(HERE, 'composer', f), 'utf8');
    const code = s.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    ok(
      `${f}: không import fs / không import lib/engine/namxem`,
      !/from\s+['"]fs['"]/.test(code) && !/lib\/engine\/namxem|currentNamXem/.test(code)
    );
  }
}

console.log(loi ? `\nHỎNG ${loi} điều` : '\nTẤT CẢ ĐẠT');
process.exit(loi ? 1 : 0);
