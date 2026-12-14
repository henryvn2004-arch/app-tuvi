#!/usr/bin/env node
// scripts/kho/dung-hub.mjs — dựng `data/kho/hub.tsv.gz`: danh sách người của hai trang hub + sitemap (lib/kho/hub.ts). Chỉ ĐỌC tệp, không mạng.
//
//   node scripts/kho/dung-hub.mjs [--from /đường/dẫn/hororacle] [--ghi]
//
// Nguồn (hororacle data/kho): `gio-an-sao.tsv.gz` (nguon adb/doan — QUYẾT ĐỊNH mục), `ds.tsv.gz` (tên, nghề, ngày sinh, giới; thứ tự nổi tiếng),
// `list.tsv.gz` (số sự kiện tầng 0 `n`), `data/celebs/index.json` (tên/nghề của 3.394 người thư viện cũ, vắng trong ds).
// Mỗi dòng: slug \t mục(n|x) \t index(1|0) \t tên \t nghề \t năm sinh \t giới(m|f).   qid = đuôi `-q<số>` của slug.
// index = tên không phải qid trần && (adb || có bóc Haiku/người thư viện cũ || ≥ KHO sự kiện tầng 0) — cùng luật `lib/kho/mo-hinh.ts`.
// Mặc định chỉ in số đếm; `--ghi` mới ghi tệp. Tự kiểm: slug dựng lại == slug của list.tsv (hororacle) cho mọi người có ở list.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { khoSlug } from '../../lib/kho/slug.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const FROM = arg('--from', '/home/user/hororacle');
const GHI = process.argv.includes('--ghi');
const K = join(FROM, 'data', 'kho');
const OUT = join(process.cwd(), 'data', 'kho', 'hub.tsv.gz');
const NGUONG = 5; // = NGUONG_INDEX_SU_KIEN của lib/kho/mo-hinh.ts
const tsv = (f) => gunzipSync(readFileSync(f)).toString('utf8').split('\n').filter(Boolean);

const nguon = new Map(
  tsv(join(K, 'gio-an-sao.tsv.gz'))
    .slice(1)
    .map((l) => l.split('\t').slice(0, 2))
);
const ds = new Map(
  tsv(join(K, 'ds.tsv.gz'))
    .map((l) => l.split('\t'))
    .map((f) => [f[0], f])
);
const nSuKien = new Map(
  tsv(join(K, 'list.tsv.gz'))
    .map((l) => l.split('\t'))
    .map((f) => [f[0], { slug: f[1], n: Number(f[3]) }])
);
const lib = JSON.parse(readFileSync(join(K, 'lib-qid.json'), 'utf8')); // qid -> slug cũ
const idx = JSON.parse(readFileSync(join(FROM, 'data', 'celebs', 'index.json'), 'utf8'));
const idxTheoSlug = new Map(idx.map((x) => [x.s, x]));

const rows = [];
const lech = [];
const thieu = [];
const clean = (s) =>
  String(s ?? '')
    .replace(/[\t\n\r]+/g, ' ')
    .trim();
const them = (qid, ten, nghe, ngay, g, laLib) => {
  const ng = nguon.get(qid);
  if (!ng) return thieu.push(qid);
  const slug = khoSlug(ten, qid);
  const l = nSuKien.get(qid);
  if (l && l.slug !== slug) lech.push(`${qid}: ${slug} ≠ ${l.slug}`);
  const n = l?.n ?? 0;
  const index = !/^Q\d+$/.test(ten) && (ng === 'adb' || laLib || n >= NGUONG);
  rows.push(
    [
      slug,
      ng === 'adb' ? 'n' : 'x',
      index ? 1 : 0,
      clean(ten),
      clean(nghe),
      String(ngay).slice(0, 4),
      g === 'f' ? 'f' : 'm',
    ].join('\t')
  );
};
// người thư viện cũ trước (nổi tiếng nhất), rồi theo thứ tự ds
const thuVien = Object.entries(lib)
  .map(([qid, slugCu]) => [qid, idxTheoSlug.get(slugCu)])
  .sort((a, b) => (b[1]?.f ?? 0) - (a[1]?.f ?? 0) || a[0].localeCompare(b[0]));
for (const [qid, x] of thuVien) {
  if (x) them(qid, x.n, x.j, x.b, x.g, true);
  else thieu.push(qid);
}
for (const [qid, f] of ds) if (!(qid in lib)) them(qid, f[1], f[2], f[4], f[5], false);

const ok = rows.length;
const m = (c, v) => rows.filter((r) => r.split('\t')[c] === v).length;
console.log(
  JSON.stringify(
    {
      dong: ok,
      qid_trong_gio_an_sao: nguon.size,
      thieu_trong_nguon: thieu.length,
      nghiem_chung: m(1, 'n'),
      xac_dinh_gio_sinh: m(1, 'x'),
      index_nghiem_chung: rows.filter((r) => r.split('\t')[1] === 'n' && r.split('\t')[2] === '1')
        .length,
      index_xac_dinh_gio: rows.filter((r) => r.split('\t')[1] === 'x' && r.split('\t')[2] === '1')
        .length,
      slug_lech_voi_list_hororacle: lech.length,
    },
    null,
    2
  )
);
if (lech.length) console.error(lech.slice(0, 8).join('\n'));
if (ok !== nguon.size) {
  console.error(
    `✗ ${ok} dòng ≠ ${nguon.size} người của gio-an-sao (thiếu ${thieu.length}: ${thieu.slice(0, 5)})`
  );
  process.exit(1);
}
if (GHI) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, gzipSync(rows.join('\n') + '\n', { level: 9 }));
  console.log(`đã ghi ${OUT}`);
}
