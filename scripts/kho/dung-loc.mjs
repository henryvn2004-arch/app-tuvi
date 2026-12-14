#!/usr/bin/env node
// scripts/kho/dung-loc.mjs — thêm bộ lọc NGHỀ + NƯỚC cho hai hub: ghi lại `data/kho/hub.tsv.gz` (7 cột cũ NGUYÊN VẸN + 2 cột mới) và `data/kho/loc.json`.
//
//   SUPABASE_URL=… SUPABASE_SERVICE_KEY=… NODE_USE_ENV_PROXY=1 node scripts/kho/dung-loc.mjs [--ghi] [--cache tep.json]
//
// Cột 8 = mã nhóm nghề (phân loại NHÃN NGHỀ cột 5 bằng scripts/kho/loc-nhom.mjs — cùng chữ hub đang hiển thị); cột 9 = mã nước
// (`celeb_births.country` theo qid ở đuôi slug, gộp biến thể bằng NUOC_GOP; top 40 nước theo số người, còn lại + trống = `khac`).
// CHỈ SELECT từ DB (không ghi). Idempotent: đọc 7 cột đầu của hub.tsv.gz nên chạy lại sau `dung-hub.mjs --ghi` cũng được.
// `dung-hub.mjs --ghi` GHI ĐÈ tệp về 7 cột ⇒ luôn chạy lại script này sau nó (check:khotrang đỏ nếu quên: thiếu cột 8-9).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { maNghe, NGHE, NGHE_KHAC, tenNuoc } from './loc-nhom.mjs';

const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const GHI = process.argv.includes('--ghi');
const TOP_NUOC = 40;
const HUB = join(process.cwd(), 'data', 'kho', 'hub.tsv.gz');
const LOC = join(process.cwd(), 'data', 'kho', 'loc.json');
const slugAscii = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

async function docNuoc() {
  const cache = arg('--cache');
  if (cache && existsSync(cache))
    return new Map(JSON.parse(readFileSync(cache, 'utf8')).map((r) => [r[0], r[2]]));
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('thiếu SUPABASE_URL / SUPABASE_SERVICE_KEY (hoặc --cache)');
  const out = [];
  let last = 0;
  for (;;) {
    // GET Supabase: no-store (luật CLAUDE.md); phân trang theo khoá id, chỉ SELECT.
    const r = await fetch(
      `${url}/rest/v1/celeb_births?select=id,qid,country&order=id.asc&limit=1000&id=gt.${last}`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: 'no-store',
      }
    );
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error(`SELECT lỗi: ${JSON.stringify(j).slice(0, 200)}`);
    if (!j.length) break;
    for (const x of j) out.push([x.qid, '', x.country || '']);
    last = j[j.length - 1].id;
  }
  if (cache) writeFileSync(cache, JSON.stringify(out));
  return new Map(out.map((r) => [r[0], r[2]]));
}

const dong = gunzipSync(readFileSync(HUB))
  .toString('utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => l.split('\t').slice(0, 7));
const nuocTheoQid = await docNuoc();
const qidCua = (slug) => {
  const m = /-q(\d+)$/.exec(slug);
  return m ? `Q${m[1]}` : '';
};
const nuoc = dong.map((f) => tenNuoc(nuocTheoQid.get(qidCua(f[0])) ?? ''));
const dem = new Map();
for (const t of nuoc) if (t) dem.set(t, (dem.get(t) ?? 0) + 1);
const top = [...dem]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
  .slice(0, TOP_NUOC);
const maNuocCua = new Map(top.map(([t]) => [t, slugAscii(t)]));
if (
  new Set(maNuocCua.values()).size !== maNuocCua.size ||
  [...maNuocCua.values()].includes('khac') ||
  [...maNuocCua.values()].includes('')
)
  throw new Error('mã nước trùng/rỗng');

const rows = dong.map((f, i) => [...f, maNghe(f[4]), maNuocCua.get(nuoc[i]) ?? 'khac']);
const bang = (cot, ds, khac) => {
  const t = new Map();
  for (const f of rows) {
    const v = t.get(f[cot]) ?? [0, 0];
    v[f[1] === 'n' ? 0 : 1]++;
    t.set(f[cot], v);
  }
  const tong = (v) => v[0] + v[1];
  const co = ds
    .map(([m, ten]) => ({ m, t: ten, n: t.get(m) ?? [0, 0] }))
    .sort((a, b) => tong(b.n) - tong(a.n) || a.m.localeCompare(b.m));
  return [...co, { m: khac[0], t: khac[1], n: t.get(khac[0]) ?? [0, 0] }];
};
const loc = {
  nghe: bang(
    7,
    NGHE.map(([m, t]) => [m, t]),
    NGHE_KHAC
  ),
  nuoc: bang(
    8,
    top.map(([t]) => [maNuocCua.get(t), t]),
    ['khac', 'Khác']
  ),
};
console.log(
  JSON.stringify({
    dong: rows.length,
    nhom_nghe: loc.nghe.length,
    nuoc: loc.nuoc.length,
    khac_nghe: loc.nghe.at(-1).n,
    khac_nuoc: loc.nuoc.at(-1).n,
  })
);
if (GHI) {
  writeFileSync(HUB, gzipSync(rows.map((r) => r.join('\t')).join('\n') + '\n', { level: 9 }));
  writeFileSync(LOC, JSON.stringify(loc) + '\n');
  console.log(`đã ghi ${HUB} + ${LOC}`);
}
