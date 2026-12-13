#!/usr/bin/env node
// scripts/kho/nap-db.mjs — nạp dữ liệu theo người của kho hororacle vào bảng `kho_ho_so`.
//
//   node scripts/kho/nap-db.mjs [--from /đường/dẫn/hororacle] [--dry-run | --apply] [--tu-shard N] [--mau 3]
//
// MẶC ĐỊNH LÀ DRY-RUN: đọc tệp, đếm, in 3 dòng mẫu + kích thước ước, KHÔNG gọi mạng, KHÔNG ghi gì.
// Giờ an sao đọc từ data/kho/gio-an-sao.tsv.gz của hororacle (kiểm 15 cột/giá trị; sai ⇒ dừng, không nạp nửa chừng).
// `--apply` mới ghi (cần SUPABASE_URL + SUPABASE_SERVICE_KEY; chỉ chạy khi chỉ huy cho phép — docs/luat/thu-vien-nguoi-noi-tieng.md §3).
//
// IDEMPOTENT: upsert `on_conflict=qid` + `resolution=merge-duplicates`; chạy lại bao nhiêu lần cũng ra cùng kết quả.
// Chỉ nạp qid CÓ trong celeb_births: dry-run lấy từ ds.tsv.gz của hororacle, --apply lấy từ DB (đọc, no-store).
// Tiếp tục khi đứt: --tu-shard N (shard = số qid mod 256; mỗi shard là một đơn vị nạp độc lập).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const FROM = arg('--from', '/home/user/hororacle');
const APPLY = process.argv.includes('--apply');
const TU_SHARD = Number(arg('--tu-shard', 0)) || 0;
const MAU = Number(arg('--mau', 3)) || 0;
const SHARDS = 256;
const BATCH = 500;
const K = join(FROM, 'data', 'kho');
const P = join(FROM, 'data', 'xac-dinh-gio');

const gz = (f) => (existsSync(f) ? JSON.parse(gunzipSync(readFileSync(f)).toString('utf8')) : null);
const nn = (k) => String(k).padStart(3, '0');
const sh = (kind, k) => gz(join(K, kind, `${nn(k)}.json.gz`)) ?? {};
const qnum = (q) => Number(q.slice(1));

if (!existsSync(join(K, 'ds.tsv.gz'))) {
  console.error(`Không thấy ${K}/ds.tsv.gz — truyền --from <thư mục hororacle>.`);
  process.exit(2);
}
const ver = execFileSync('git', ['-C', FROM, 'rev-parse', 'HEAD']).toString().trim();

// ── qid của kho ───────────────────────────────────────────────────────────────
async function qidsTuDb() {
  const U = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const KEY = process.env.SUPABASE_SERVICE_KEY;
  if (!U || !KEY) throw new Error('thiếu SUPABASE_URL / SUPABASE_SERVICE_KEY');
  const set = new Set();
  for (let off = 0; ; off += 1000) {
    const r = await fetch(
      `${U}/rest/v1/celeb_births?select=qid&order=id.asc&limit=1000&offset=${off}`,
      {
        cache: 'no-store',
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
      }
    );
    if (!r.ok) throw new Error(`celeb_births -> ${r.status}`);
    const rows = await r.json();
    for (const x of rows) set.add(x.qid);
    if (rows.length < 1000) break;
  }
  return set;
}
// ds.tsv.gz của hororacle KHÔNG liệt kê ~3.4k người của thư viện cũ (hiện ở danh sách DB) ⇒ cộng thêm lib-qid.json.
const dsQids = () => {
  const set = new Set(
    gunzipSync(readFileSync(join(K, 'ds.tsv.gz')))
      .toString('utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => l.slice(0, l.indexOf('\t')))
  );
  for (const q of Object.keys(JSON.parse(readFileSync(join(K, 'lib-qid.json'), 'utf8'))))
    set.add(q);
  return set;
};

// ── bóc Haiku / P4 (người cũ + top 1000), gộp vá bản vi ─────────────────────────
// Cùng luật `lib/doi-chieu-data.ts` + `bocOf` của hororacle: ghi_vi_va chỉ thay dòng tiếng Anh;
// tầng 0 của thư viện + anh chị em đi vào `t0x` (đã gộp lúc đọc, không gộp ở đây).
const looksVi = (s) =>
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(s) ||
  /(^|\s)(vai|trong|sinh con|tham gia|của|với|được|và)(\s|$)/i.test(s);
function dungBoc() {
  const out = new Map();
  const va = existsSync(join(P, 'p4', 'ghi-vi-va.json'))
    ? JSON.parse(readFileSync(join(P, 'p4', 'ghi-vi-va.json'), 'utf8'))
    : {};
  const huynhDe = existsSync(join(P, 'p4', 'huynh-de-mau.json'))
    ? JSON.parse(readFileSync(join(P, 'p4', 'huynh-de-mau.json'), 'utf8'))
    : {};
  const lib = gz(join(P, 'tang0', 'library.json.gz')) ?? {};
  const dsLines = readFileSync(join(P, 'p4', 'danh-sach.txt'), 'utf8').split('\n');
  const order = dsLines.filter((l) => l && !l.startsWith('#')).map((l) => l.split('|')[0]);
  const SHARD = 500;
  for (let start = 0; start < order.length; start += SHARD) {
    const f = join(P, 'p4', 'boc', `${String(start).padStart(4, '0')}.json.gz`);
    const rec = gz(f);
    if (!rec) continue;
    for (const [qid, r] of Object.entries(rec)) {
      const su = (r.boc?.su_kien ?? []).map((e, i) => {
        const fix = va[`${qid}#${i}`];
        return fix && e.ghi && !looksVi(e.ghi) ? { ...e, ghi: fix } : e;
      });
      const t0x = [...(lib[qid]?.su_kien ?? []), ...(huynhDe[qid]?.su_kien ?? [])];
      out.set(qid, { nguon: r.nguon ?? null, su_kien: su, t0x, from: 'p4' });
    }
  }
  const top = gz(join(P, 'boc-haiku', 'top1000-ngoai-library.json.gz')) ?? {};
  for (const [qid, r] of Object.entries(top)) {
    if (out.has(qid)) continue; // người của /library: P4 đã có, giàu hơn
    out.set(qid, {
      nguon: r.nguon ?? null,
      su_kien: r.boc?.su_kien ?? [],
      duDuLieu: !!r.duDuLieu,
      chon: r.chon,
      from: 'top1000',
    });
  }
  return out;
}

// ── giờ an sao (hororacle docs/giao-app-tuvi.md): TSV gzip, 15 cột, lá số dựng TỪ ĐÂY ───────────────────────
const COT = [
  'qid',
  'nguon',
  'rodden',
  'birth_date',
  'birth_time',
  'birth_tz_off',
  'ngay_an_sao',
  'gio_vn',
  'gio_idx',
  'menh',
  'cuc',
  'than',
  'menh_cu',
  'cuc_cu',
  'than_cu',
];
function docAnSao() {
  const f = join(K, 'gio-an-sao.tsv.gz');
  if (!existsSync(f))
    throw new Error(`thiếu ${f} — hororacle phải giao data/kho/gio-an-sao.tsv.gz`);
  const lines = gunzipSync(readFileSync(f)).toString('utf8').split('\n').filter(Boolean);
  const head = lines.shift().split('\t');
  if (head.join() !== COT.join()) throw new Error(`header lạ: ${head.join(',')}`);
  const out = new Map();
  const loi = [];
  for (const l of lines) {
    const v = l.split('\t');
    const r = Object.fromEntries(COT.map((c, i) => [c, v[i] ?? '']));
    r.gio_idx = Number(r.gio_idx);
    const sai =
      !/^Q\d+$/.test(r.qid) ||
      !['adb', 'doan'].includes(r.nguon) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.ngay_an_sao) ||
      !Number.isInteger(r.gio_idx) ||
      r.gio_idx < 0 ||
      r.gio_idx > 11 ||
      (r.nguon === 'adb' && !/^\d{1,2}:\d{2}$/.test(r.gio_vn)) ||
      !r.menh ||
      !r.cuc;
    if (sai) loi.push(l.slice(0, 120));
    else if (out.has(r.qid)) loi.push('trùng qid: ' + r.qid);
    else out.set(r.qid, r);
  }
  if (loi.length)
    throw new Error(`${loi.length} dòng gio-an-sao sai, ví dụ: ${loi.slice(0, 3).join(' | ')}`);
  return out;
}
const nhanh = (h) => (h === 23 ? 0 : Math.floor((h + 1) / 2)); // hourBranch của hororacle (0 Tý … 11 Hợi; 23h → Tý)

// ── chạy ───────────────────────────────────────────────────────────────────────
const kho = APPLY ? await qidsTuDb() : dsQids();
const boc = dungBoc();
const an = docAnSao();
for (const q of an.keys()) if (!kho.has(q)) throw new Error(`gio-an-sao có qid ngoài kho: ${q}`);
const stat = {
  rows: 0,
  t0: 0,
  m3: 0,
  wd: 0,
  anSao: 0,
  adb: 0,
  doan: 0,
  doiLaSo: 0,
  doiCanh: 0,
  doiNgay: 0,
  boc: 0,
  bytes: 0,
  boQuaNgoaiKho: 0,
};
const mau = [];
const U = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY;

async function ghi(batch) {
  const r = await fetch(`${U}/rest/v1/kho_ho_so?on_conflict=qid`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(batch),
  });
  if (!r.ok) throw new Error(`kho_ho_so POST -> ${r.status} ${(await r.text()).slice(0, 200)}`);
}

const bocTheoShard = new Map();
for (const [qid, v] of boc) {
  const k = qnum(qid) % SHARDS;
  if (!bocTheoShard.has(k)) bocTheoShard.set(k, new Map());
  bocTheoShard.get(k).set(qid, v);
}

for (let k = TU_SHARD; k < SHARDS; k++) {
  const t0 = sh('t0', k);
  const m3 = sh('m3', k);
  const wd = sh('wd', k);
  const bs = bocTheoShard.get(k) ?? new Map();
  const qids = new Set([
    ...Object.keys(t0),
    ...Object.keys(m3),
    ...Object.keys(wd),
    ...[...an.keys()].filter((q) => qnum(q) % SHARDS === k),
    ...bs.keys(),
  ]);
  const batch = [];
  for (const qid of qids) {
    if (!kho.has(qid)) {
      stat.boQuaNgoaiKho++;
      continue;
    }
    const row = {
      qid,
      t0: t0[qid]?.length ? t0[qid] : null,
      m3: m3[qid]?.length ? m3[qid] : null,
      wd: wd[qid] && Object.keys(wd[qid]).length ? wd[qid] : null,
      nguon: an.get(qid)?.nguon ?? null,
      ngay_an_sao: an.get(qid)?.ngay_an_sao ?? null,
      gio_vn: an.get(qid)?.gio_vn || null,
      gio_idx: an.get(qid)?.gio_idx ?? null,
      menh: an.get(qid)?.menh ?? null,
      cuc: an.get(qid)?.cuc ?? null,
      than: an.get(qid)?.than || null,
      boc: bs.get(qid) ?? null,
      nguon_ver: ver,
    };
    if (!row.t0 && !row.m3 && !row.wd && row.gio_idx === null && !row.boc) continue;
    stat.rows++;
    for (const c of ['t0', 'm3', 'wd', 'boc']) if (row[c]) stat[c]++;
    const a = an.get(qid);
    if (a) {
      stat.anSao++;
      stat[a.nguon]++;
      if (a.menh !== a.menh_cu || a.cuc !== a.cuc_cu || a.than !== a.than_cu) stat.doiLaSo++;
      if (a.ngay_an_sao !== a.birth_date) stat.doiNgay++;
      const cu = a.birth_time ? nhanh(Number(a.birth_time.slice(0, 2))) : a.gio_idx;
      if (cu !== a.gio_idx) stat.doiCanh++;
    }
    stat.bytes += JSON.stringify(row).length;
    if (mau.length < MAU && row.t0 && row.wd) mau.push(row);
    batch.push(row);
  }
  if (APPLY) for (let i = 0; i < batch.length; i += BATCH) await ghi(batch.slice(i, i + BATCH));
  if (k % 32 === 31 || k === SHARDS - 1)
    console.error(`shard ${k + 1}/${SHARDS}: ${stat.rows} dòng`);
}

console.log(
  JSON.stringify(
    {
      che_do: APPLY ? 'APPLY' : 'DRY-RUN (không ghi gì)',
      nguon_ver: ver,
      qid_trong_kho: kho.size,
      dong: stat.rows,
      cot_co_du_lieu: {
        t0: stat.t0,
        m3: stat.m3,
        wd: stat.wd,
        gio_an_sao: stat.anSao,
        boc: stat.boc,
      },
      nguon: { adb: stat.adb, doan: stat.doan },
      so_voi_quy_uoc_cu: {
        doi_la_so: stat.doiLaSo,
        doi_canh: stat.doiCanh,
        doi_ngay_an_sao: stat.doiNgay,
      },
      json_tho_MB: +(stat.bytes / 1e6).toFixed(1),
      bo_qua_ngoai_kho: stat.boQuaNgoaiKho,
    },
    null,
    2
  )
);
if (!APPLY) {
  console.log('--- mẫu ---');
  for (const r of mau) console.log(JSON.stringify(r).slice(0, 600));
}
if (APPLY) {
  const r = await fetch(`${U}/rest/v1/kho_ho_so?select=qid`, {
    method: 'HEAD',
    cache: 'no-store',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Prefer: 'count=exact' },
  });
  console.log('đếm sau nạp (content-range):', r.headers.get('content-range'));
}
