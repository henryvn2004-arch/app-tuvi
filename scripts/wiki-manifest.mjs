#!/usr/bin/env node
/**
 * Manifest bài Wikipedia cho cả kho `celeb_births` — 0 token LLM, chỉ gọi HTTP. KHÔNG lưu toàn văn bài.
 *
 * Mỗi dòng một người: các bài ứng viên (vi, en, bản xứ — cùng bộ ứng viên với `dongGoiDoan`,
 * lib/nghiem-chung/sinh/doan.ts) kèm ĐỘ DÀI, và bài dài nhất (`b`) — đúng cách `dongGoiDoan` chọn.
 *   {"q":"Q42","c":[["en","Douglas Adams",61234],["de","Douglas Adams",40123]],"b":"en"}   "n":1 = không có bài nào
 *
 * Độ dài = `prop=info` → `length` = BYTE của wikitext (rẻ: 50 tiêu đề/lượt), KHÔNG phải số ký tự đã bóc markup.
 * Để đọc được ngưỡng "đủ dữ liệu" theo ký tự, đo thêm một MẪU bằng `prop=extracts&explaintext` (chữ thuần) và in tỉ lệ
 * byte→ký tự theo ngôn ngữ — con số ký tự trong báo cáo là ƯỚC LƯỢNG từ tỉ lệ đó, ghi rõ như vậy.
 *
 *   node scripts/wiki-manifest.mjs --rows rows.jsonl --out data/nghiem-chung/wiki-manifest.jsonl.gz --cache <dir>
 *   rows.jsonl: mỗi dòng {qid, country}   (xuất từ celeb_births; `--limit N` để thử)
 *
 * Lịch sự với API: ~4 request/giây, User-Agent chung (liên hệ nếu muốn: biến môi trường IMPORT_UA).
 */
if (process.env.HTTPS_PROXY && process.env.NODE_USE_ENV_PROXY !== '1') {
  const { spawnSync } = await import('child_process');
  const r = spawnSync(process.execPath, [import.meta.filename, ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_USE_ENV_PROXY: '1',
      NODE_EXTRA_CA_CERTS: '/root/.ccr/ca-bundle.crt',
      NODE_NO_WARNINGS: '1',
    },
  });
  process.exit(r.status ?? 1);
}

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { gzipSync } from 'zlib';

const ROOT = new URL('..', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 ? argv[i + 1] : d;
};
const ROWS = opt('rows', null);
const OUT = opt('out', null);
const CACHE = opt('cache', null);
const LIMIT = Number(opt('limit', 0));
const CALIB = Number(opt('calib', 300));
const UA = process.env.IMPORT_UA || 'tuviminhbao.com wiki-manifest';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (!ROWS || !OUT) {
  console.error(
    'Dùng: node scripts/wiki-manifest.mjs --rows rows.jsonl --out manifest.jsonl.gz [--cache dir] [--limit N]'
  );
  process.exit(1);
}
if (CACHE) mkdirSync(CACHE, { recursive: true });

// ── Ngôn ngữ bản xứ: ĐỌC từ bảng BAN_XU của goi.ts (một nguồn, khỏi chép) ──────────────
const goiSrc = readFileSync(join(ROOT, 'lib/nghiem-chung/sinh/goi.ts'), 'utf8');
const banBlock = /const BAN_XU: \[RegExp, string\]\[\] = \[([\s\S]*?)\n\];/.exec(goiSrc)?.[1];
const BAN_XU = [...(banBlock || '').matchAll(/\[\/(.+?)\/,\s*'([a-z]{2,3})'\]/g)].map(
  ([, re, l]) => [new RegExp(re), l]
);
// Chặn xanh oan: bảng parse ra ít bất thường (đổi định dạng trong goi.ts) thì DỪNG, đừng chạy với bảng rỗng.
if (BAN_XU.length < 15)
  throw new Error(`đọc được ${BAN_XU.length} dòng BAN_XU từ goi.ts — định dạng đổi?`);
const banXu = (country) => BAN_XU.find(([re]) => re.test(country || ''))?.[1] || null;
const LANGS = [...new Set(['vi', 'en', ...BAN_XU.map(([, l]) => l)])];

// ── HTTP có lùi lại ────────────────────────────────────────────────────────────────
async function getJson(url) {
  let loi;
  for (let i = 0; i < 6; i++) {
    if (i) await sleep(Math.min(60000, 2000 * 2 ** (i - 1)));
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    } catch (e) {
      loi = e;
      continue;
    }
    if (res.ok) return res.json();
    loi = new Error(`HTTP ${res.status} ${url.slice(0, 90)}`);
    if (res.status < 500 && res.status !== 429) throw loi;
    const ra = Number(res.headers.get('retry-after'));
    if (ra) await sleep(Math.min(60, ra) * 1000);
  }
  throw loi;
}

/** Chạy `fn(chunk)` cho từng khúc, tối đa 2 luồng, mỗi luồng nghỉ 450ms ⇒ ~4 request/giây. */
async function pool(chunks, fn, label) {
  let next = 0,
    done = 0;
  const worker = async () => {
    while (next < chunks.length) {
      const i = next++;
      await fn(chunks[i], i);
      done++;
      if (done % 20 === 0 || done === chunks.length)
        process.stdout.write(`\r  ${label}: ${done}/${chunks.length}`);
      await sleep(450);
    }
  };
  await Promise.all([worker(), worker()]);
  process.stdout.write('\n');
}
const chunk = (a, n) =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const loadCache = (name) => {
  const f = CACHE && join(CACHE, name);
  return { f, d: f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {} };
};
const saveCache = (c) => c.f && writeFileSync(c.f, JSON.stringify(c.d));

// ── 0. Danh sách người ─────────────────────────────────────────────────────────────
let rows = readFileSync(ROWS, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
if (LIMIT) rows = rows.slice(0, LIMIT);
const qids = [...new Set(rows.map((r) => r.qid))];
console.log(`${rows.length} dòng, ${qids.length} qid · ngôn ngữ xét: ${LANGS.join(' ')}`);

// ── 1. sitelinks theo qid (chỉ các wiki cần) ───────────────────────────────────────
const sitefilter = LANGS.map((l) => `${l}wiki`).join('|');
const sl = loadCache('sitelinks.json');
{
  const todo = chunk(
    qids.filter((q) => !(q in sl.d)),
    50
  );
  await pool(
    todo,
    async (ids) => {
      const j = await getJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks` +
          `&sitefilter=${encodeURIComponent(sitefilter)}&ids=${ids.join('|')}`
      );
      for (const q of ids) {
        const e = j.entities?.[q];
        sl.d[q] =
          e && !e.missing
            ? Object.fromEntries(Object.entries(e.sitelinks || {}).map(([s, v]) => [s, v.title]))
            : null;
      }
      if (todo.length < 400) saveCache(sl);
    },
    'sitelinks Wikidata'
  );
  saveCache(sl);
}

// ── 2. ứng viên mỗi người: vi, en, bản xứ ─────────────────────────────────────────
const cand = new Map(); // qid → [{lang,title}]
const need = Object.fromEntries(LANGS.map((l) => [l, new Set()])); // lang → tiêu đề cần đo
let noEntity = 0;
for (const r of rows) {
  const links = sl.d[r.qid];
  if (!links) {
    noEntity++;
    cand.set(r.qid, []);
    continue;
  }
  const list = [];
  const bx = banXu(r.country);
  for (const lang of ['vi', 'en', ...(bx && bx !== 'vi' && bx !== 'en' ? [bx] : [])]) {
    const title = links[`${lang}wiki`];
    if (title) {
      list.push({ lang, title });
      need[lang].add(title);
    }
  }
  cand.set(r.qid, list);
}
console.log(`qid không còn trên Wikidata (hợp nhất/xoá): ${noEntity}`);

// ── 3. độ dài (byte wikitext) theo từng wiki ──────────────────────────────────────
const lens = {};
for (const lang of LANGS) {
  const lc = loadCache(`len-${lang}.json`);
  lens[lang] = lc;
  const todo = chunk(
    [...need[lang]].filter((t) => !(t in lc.d) && !t.includes('|')),
    50
  );
  if (!todo.length) continue;
  await pool(
    todo,
    async (titles) => {
      const j = await getJson(
        `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=info&redirects=1` +
          `&titles=${encodeURIComponent(titles.join('|'))}`
      );
      const norm = new Map((j.query?.normalized || []).map((x) => [x.from, x.to]));
      const redir = new Map((j.query?.redirects || []).map((x) => [x.from, x.to]));
      const page = new Map((j.query?.pages || []).map((p) => [p.title, p]));
      for (const t of titles) {
        const p = page.get(redir.get(norm.get(t) ?? t) ?? norm.get(t) ?? t);
        lc.d[t] = p && !p.missing && typeof p.length === 'number' ? p.length : 0;
      }
    },
    `độ dài ${lang}wiki`
  );
  saveCache(lc);
}

// ── 4. manifest ────────────────────────────────────────────────────────────────────
const out = [];
const stat = { total: 0, none: 0, byBest: {}, bestLens: [], anyLang: {} };
for (const r of rows) {
  const c = (cand.get(r.qid) || [])
    .map((x) => [x.lang, x.title, lens[x.lang].d[x.title] || 0])
    .filter((x) => x[2] > 0);
  stat.total++;
  if (!c.length) {
    stat.none++;
    out.push(JSON.stringify({ q: r.qid, c: [], n: 1 }));
    continue;
  }
  const best = c.reduce((a, b) => (b[2] > a[2] ? b : a));
  out.push(JSON.stringify({ q: r.qid, c, b: best[0] }));
  stat.byBest[best[0]] = (stat.byBest[best[0]] || 0) + 1;
  stat.bestLens.push(best[2]);
  for (const x of c) stat.anyLang[x[0]] = (stat.anyLang[x[0]] || 0) + 1;
}
mkdirSync(join(OUT, '..'), { recursive: true });
writeFileSync(OUT, gzipSync(out.join('\n') + '\n'));
console.log(`\nManifest: ${OUT} (${out.length} dòng)`);

// ── 5. hiệu chuẩn byte → ký tự trên một mẫu (extracts, chữ thuần; toàn văn chỉ trả MỘT bài/lượt) ────────────────────
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];
const sorted = [...stat.bestLens].sort((a, b) => a - b);
const ratio = {}; // lang → trung vị (ký tự chữ thuần / byte wikitext)
{
  const sample = [];
  const pick = rows.filter((_, i) => i % Math.max(1, Math.floor(rows.length / (CALIB || 1))) === 0);
  for (const r of pick) {
    const b = JSON.parse(out[rows.indexOf(r)]);
    if (b.b)
      sample.push({
        lang: b.b,
        title: b.c.find((x) => x[0] === b.b)[1],
        bytes: b.c.find((x) => x[0] === b.b)[2],
      });
    if (sample.length >= CALIB) break;
  }
  const by = {};
  for (const x of sample) (by[x.lang] ||= []).push(x);
  for (const [lang, list] of Object.entries(by)) {
    const rs = [];
    for (const g of chunk(list, 1)) {
      try {
        const j = await getJson(
          `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=extracts&explaintext=1&exlimit=1&redirects=1` +
            `&titles=${encodeURIComponent(g.map((x) => x.title).join('|'))}`
        );
        const norm = new Map((j.query?.normalized || []).map((x) => [x.from, x.to]));
        const redir = new Map((j.query?.redirects || []).map((x) => [x.from, x.to]));
        const page = new Map((j.query?.pages || []).map((p) => [p.title, p]));
        for (const x of g) {
          const p = page.get(
            redir.get(norm.get(x.title) ?? x.title) ?? norm.get(x.title) ?? x.title
          );
          if (p?.extract && x.bytes) rs.push(p.extract.length / x.bytes);
        }
      } catch (e) {
        console.error(`  mẫu ${lang}: ${e.message}`);
      }
      await sleep(450);
    }
    rs.sort((a, b) => a - b);
    if (rs.length >= 5) ratio[lang] = { med: pct(rs, 50), n: rs.length };
  }
}

const f = (n) => n.toLocaleString('en-US');
console.log('\n── BÁO CÁO ─────────────────────────────────────────────────');
console.log(
  `Tổng dòng ${f(stat.total)} · CÓ bài ${f(stat.total - stat.none)} · KHÔNG có bài ${f(stat.none)}`
);
console.log(
  `Bài DÀI NHẤT theo ngôn ngữ: ${Object.entries(stat.byBest)
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `${l} ${f(n)}`)
    .join(' · ')}`
);
console.log(
  `Có bài ở ngôn ngữ (một người đếm ở mọi ngôn ngữ nó có): ${Object.entries(stat.anyLang)
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `${l} ${f(n)}`)
    .join(' · ')}`
);
console.log(
  `Độ dài bài dài nhất, BYTE wikitext: p25 ${f(pct(sorted, 25))} · trung vị ${f(pct(sorted, 50))} · p75 ${f(pct(sorted, 75))}`
);
console.log(
  `Tỉ lệ chữ thuần/byte (mẫu): ${
    Object.entries(ratio)
      .map(([l, v]) => `${l} ${v.med.toFixed(2)} (n=${v.n})`)
      .join(' · ') || '(thiếu mẫu)'
  }`
);
// Ước lượng ký tự = byte × tỉ lệ của ngôn ngữ bài dài nhất; thiếu tỉ lệ ngôn ngữ đó thì dùng trung vị chung.
const allR = Object.values(ratio)
  .map((v) => v.med)
  .sort((a, b) => a - b);
const rMed = allR.length ? pct(allR, 50) : null;
if (rMed) {
  const est = [];
  for (const l of out) {
    const o = JSON.parse(l);
    if (!o.b) continue;
    est.push(o.c.find((x) => x[0] === o.b)[2] * (ratio[o.b]?.med ?? rMed));
  }
  est.sort((a, b) => a - b);
  console.log(
    `Ước lượng KÝ TỰ chữ thuần của bài dài nhất: p25 ${f(Math.round(pct(est, 25)))} · trung vị ${f(Math.round(pct(est, 50)))} · p75 ${f(Math.round(pct(est, 75)))}`
  );
  console.log(
    `Bài dưới 3.000 ký tự (ước lượng): ${f(est.filter((x) => x < 3000).length)} / ${f(est.length)} = ${((100 * est.filter((x) => x < 3000).length) / est.length).toFixed(1)}% của người CÓ bài · tính cả không có bài: ${((100 * (est.filter((x) => x < 3000).length + stat.none)) / stat.total).toFixed(1)}% tổng`
  );
}
