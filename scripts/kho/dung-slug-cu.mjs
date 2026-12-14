#!/usr/bin/env node
// scripts/kho/dung-slug-cu.mjs — dựng bảng đổi slug CŨ → slug kho cho 301/308 (docs/luat/thu-vien-nguoi-noi-tieng.md §2).
//
//   node scripts/kho/dung-slug-cu.mjs [--from /đường/dẫn/hororacle] [--db] [--ghi]
//
// Nguồn slug cũ (chỉ ĐỌC, không ghi DB):
//   1. `data/kho/lib-qid.json` của hororacle: qid → slug cũ của 3.394 hồ sơ thư viện (3.392 file + 2 viết tay);
//   2. `--db`: bảng `nc_ho_so` (slug, qid) — ~2.406 hồ sơ do cron sinh, KHÔNG có trong lib-qid.json (cần SUPABASE_URL + SUPABASE_SERVICE_KEY).
// Slug mới = khoSlug(tên, qid) (lib/kho/slug.mjs). Tên: `ds.tsv.gz` (celeb_births.name); người thư viện cũ không có trong ds
// ⇒ lấy tên ở `data/celebs/index.json`. Mục đích = từ `data/kho/gio-an-sao.tsv.gz` (`nguon`): adb → nghiem-chung, doan → xac-dinh-gio-sinh.
// Ra `data/kho/slug-cu.json`: { "<slugCũ>": ["<slugMới>", "n" | "x"] }  (n = /nghiem-chung, x = /xac-dinh-gio-sinh).
// MẶC ĐỊNH chỉ in số đếm; `--ghi` mới ghi tệp. Thiếu `--db` thì tệp THIẾU nhóm 2 — script nói rõ và `--ghi` không đi kèm `--db` bị từ chối.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { KHO_SLUG, khoSlug } from '../../lib/kho/slug.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const FROM = arg('--from', '/home/user/hororacle');
const DB = process.argv.includes('--db');
const GHI = process.argv.includes('--ghi');
const K = join(FROM, 'data', 'kho');
const OUT = join(process.cwd(), 'data', 'kho', 'slug-cu.json');
if (GHI && !DB) {
  console.error('--ghi cần --db: không ghi tệp thiếu 2.406 slug của nc_ho_so.');
  process.exit(2);
}

const tsv = (f) => gunzipSync(readFileSync(f)).toString('utf8').split('\n').filter(Boolean);
const libQid = JSON.parse(readFileSync(join(K, 'lib-qid.json'), 'utf8')); // qid -> slug cũ
const tenTheoSlug = new Map(
  JSON.parse(readFileSync(join(FROM, 'data', 'celebs', 'index.json'), 'utf8')).map((x) => [
    x.s,
    x.n,
  ])
);
const tenTheoQid = new Map(tsv(join(K, 'ds.tsv.gz')).map((l) => l.split('\t').slice(0, 2)));
const nguon = new Map(
  tsv(join(K, 'gio-an-sao.tsv.gz'))
    .slice(1)
    .map((l) => l.split('\t').slice(0, 2))
);

// slug cũ → qid
const cu = new Map(Object.entries(libQid).map(([qid, slug]) => [slug, qid]));
const nLib = cu.size;
let nDb = 0;
let trungDb = 0;
if (DB) {
  const U = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const KEY = process.env.SUPABASE_SERVICE_KEY;
  if (!U || !KEY) throw new Error('thiếu SUPABASE_URL / SUPABASE_SERVICE_KEY');
  for (let off = 0; ; off += 1000) {
    const r = await fetch(
      `${U}/rest/v1/nc_ho_so?select=slug,qid&order=slug.asc&limit=1000&offset=${off}`,
      {
        cache: 'no-store',
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
      }
    );
    if (!r.ok) throw new Error(`nc_ho_so -> ${r.status}`);
    const rows = await r.json();
    for (const x of rows) {
      if (cu.has(x.slug)) trungDb++;
      else {
        cu.set(x.slug, x.qid);
        nDb++;
      }
    }
    if (rows.length < 1000) break;
  }
}

const out = {};
const loi = [];
const slugMoiCuaQid = new Map();
for (const [slugCu, qid] of cu) {
  const ten = tenTheoQid.get(qid) ?? tenTheoSlug.get(slugCu);
  const ng = nguon.get(qid);
  if (!ten) {
    loi.push(`${slugCu} (${qid}): không có tên`);
    continue;
  }
  if (!ng) {
    loi.push(`${slugCu} (${qid}): không có trong gio-an-sao`);
    continue;
  }
  const moi = khoSlug(ten, qid);
  if (!KHO_SLUG.test(moi)) loi.push(`${slugCu}: slug mới không hợp lệ ${moi}`);
  if (KHO_SLUG.test(slugCu))
    loi.push(`${slugCu}: slug CŨ trùng khuôn slug kho — route sẽ hiểu nhầm`);
  if (slugCu === moi) loi.push(`${slugCu}: giống slug mới`);
  if (slugMoiCuaQid.has(qid) && slugMoiCuaQid.get(qid) !== moi) loi.push(`${qid}: hai slug mới`);
  slugMoiCuaQid.set(qid, moi);
  out[slugCu] = [moi, ng === 'adb' ? 'n' : 'x'];
}
const dem = (m) => Object.values(out).filter((v) => v[1] === m).length;
console.log(
  JSON.stringify(
    {
      slug_cu_lib: nLib,
      slug_cu_nc_ho_so_them: DB ? nDb : 'CHƯA ĐỌC (thêm --db)',
      nc_ho_so_trung_lib: DB ? trungDb : null,
      ra: Object.keys(out).length,
      sang_nghiem_chung: dem('n'),
      sang_xac_dinh_gio_sinh: dem('x'),
      loi: loi.length,
    },
    null,
    2
  )
);
if (loi.length) {
  console.error(loi.slice(0, 15).join('\n'));
  process.exit(1);
}
if (GHI) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log(`đã ghi ${OUT} (${existsSync(OUT) ? readFileSync(OUT).length : 0} B)`);
}
