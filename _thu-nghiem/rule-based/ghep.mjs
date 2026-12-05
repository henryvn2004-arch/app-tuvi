#!/usr/bin/env node
// ============================================================
// THỬ NGHIỆM luận giải RULE-BASED — CLI bọc ngoài `composer/`.
//
// Nhận ngày sinh → engine an sao → bộ ghép deterministic (composer/compose.mjs) → in báo cáo
// 24 chương. KHÔNG gọi LLM. Toàn bộ logic nằm trong `composer/`; file này chỉ đọc tham số,
// đọc thu-vien.json, gọi compose() và ghi file.
//
// Chạy (từ gốc repo, Node ≥ 20, không cần node_modules):
//   node _thu-nghiem/rule-based/ghep.mjs                                  # lá test mặc định
//   node _thu-nghiem/rule-based/ghep.mjs 9 5 1984 1 45 nam               # ngày tháng năm giờ phút giới
//   node _thu-nghiem/rule-based/ghep.mjs 20 2 1985 10 15 nam TW Asia/Taipei   # + mã nước + múi IANA
//   --out <file.md>      Markdown 24 chương     --json <file.json>  { meta, chapters }
//   --log <file.json>    nhật ký bộ chọn + thống kê ngân sách
//   --nam-xem <năm>      mặc định = năm hiện tại theo giờ VN (chỉ CLI mới đọc đồng hồ)
//   --lint               chỉ lint thư viện rồi thoát (xem thêm lint.mjs)
// ============================================================
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { loadEngine, compose, dungMarkdown, lint } from './composer/index.mjs';
import { inThongKe } from './composer/ngan-sach.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');

const argv = process.argv.slice(2);
const KHOA_CO_GIA_TRI = ['--out', '--json', '--log', '--nam-xem', '--thu-vien'];
const optVal = (f) => (argv.indexOf(f) >= 0 ? argv[argv.indexOf(f) + 1] : null);
const pos = argv.filter(
  (a, i) => !a.startsWith('--') && !(i > 0 && KHOA_CO_GIA_TRI.includes(argv[i - 1]))
);

const library = JSON.parse(
  readFileSync(optVal('--thu-vien') || join(HERE, 'thu-vien.json'), 'utf8')
);
if (argv.includes('--lint')) {
  const r = lint(library);
  for (const f of r.loi) console.log(`LỖI ${f.vi_tri}: ${f.thong_bao}`);
  console.log(
    `lint thư viện: ${r.loi.length} lỗi · ${r.so_khoi} khối · ${r.so_chuoi} chuỗi đã soát`
  );
  process.exit(r.loi.length ? 1 : 0);
}

const [D, M, Y, H, MI, G, QG, TZ] = pos.length >= 6 ? pos : ['9', '5', '1984', '1', '45', 'nam'];
const birth = {
  day: +D,
  month: +M,
  year: +Y,
  hour: +H,
  minute: +MI,
  gender: G === 'nu' ? 'nu' : 'nam',
  country: QG || 'VN',
  tz: TZ || null,
};
const namXem = optVal('--nam-xem')
  ? +optVal('--nam-xem')
  : Number(
      new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(
        new Date()
      )
    );

const engine = loadEngine(ROOT);
const kq = compose(birth, { library, namXem, engine });
const md = dungMarkdown(kq);

if (optVal('--out')) writeFileSync(optVal('--out'), md);
else process.stdout.write(md);
if (optVal('--json'))
  writeFileSync(
    optVal('--json'),
    JSON.stringify({ meta: kq.meta, chapters: kq.chapters }, null, 1) + '\n'
  );
if (optVal('--log')) writeFileSync(optVal('--log'), JSON.stringify(kq.report, null, 1) + '\n');

const t = kq.meta.thong_ke;
const lintKq = lint(library);
process.stderr.write(
  `thiếu=${t.thieu} · câu lặp nguyên văn=${t.cau_lap_nguyen_van} · cụm vượt ngân sách=${t.cum_vuot_ngan_sach} · lint vị trí=${lintKq.loi.length} · chữ=${t.so_chu} · khối dùng=${t.so_khoi_dung} · câu phụ bị bỏ=${t.cau_phu_bi_bo}\n`
);
process.stderr.write(inThongKe(kq.report.ngan_sach) + '\n');
if (kq.report.thieu.length) process.stderr.write(`THIẾU: ${kq.report.thieu.join(' ; ')}\n`);
