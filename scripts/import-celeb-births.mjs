#!/usr/bin/env node
/**
 * Nhập kho "Ai Sinh Cùng Ngày Với Bạn" → bảng `celeb_births`.
 *
 *   Wikidata (CC0)        → danh tính · ngày sinh · ảnh Commons · nghề · quốc tịch
 *   Astro-Databank (CSV)  → GIỜ sinh + múi giờ + Rodden rating  (nhiên liệu T2)
 *   engine của repo       → khoá an sao (ÂM LỊCH, không phải ngày dương)
 *
 * Dùng:
 *   node scripts/import-celeb-births.mjs --dry --from 1990 --to 1990   # in ra, KHÔNG ghi
 *   node scripts/import-celeb-births.mjs --adb adb.csv --from 1900 --to 2010
 *
 * ── VÌ SAO KHÔNG DÙNG PAGEVIEWS ─────────────────────────────
 * Bản phác ban đầu xếp hạng bằng pageviews vi/en/cjk. Đo lại thì đó là ~1 triệu
 * request (350k người × 3 wiki) — không khả thi. Thứ THỰC SỰ cần biết là
 * "người Việt có biết ông này không", và câu đó trả lời được MIỄN PHÍ ngay
 * trong SPARQL: có bài trên vi.wikipedia hay không. Sitelink là proxy tốt và
 * lấy được trong cùng một truy vấn.
 *
 * ── QUY GIỜ QUA NỬA ĐÊM KHÔNG ĐỔI NGÀY — CỐ Ý ───────────────
 * Sinh 13:54 ở UTC−5 ⇒ giờ VN (UTC+8 thời 1952) là 02:54 NGÀY HÔM SAU. Script
 * này lấy canh giờ theo giờ VN nhưng giữ NGUYÊN ngày dương đã nhập — vì
 * `TuviForm.getData()` làm đúng như vậy cho người dùng (`ngay/thang/nam` giữ
 * nguyên, chỉ `gioIdx` quy đổi). Không phải vì nó đúng cổ pháp hơn, mà vì
 * NGƯỜI DÙNG và NGƯỜI NỔI TIẾNG bắt buộc phải cùng một quy ước thì phép so
 * "trùng lá số" mới có nghĩa. Đổi quy ước này là đổi lá số của mọi người dùng
 * đã sinh ở nước ngoài — việc riêng, không nhét vào đây.
 *
 * ── ẢNH & GHI CÔNG ──────────────────────────────────────────
 * `P18` của Wikidata LUÔN trỏ tới Commons, mà Commons chỉ nhận ảnh license tự
 * do ⇒ khỏi xét license từng cái. KHÔNG kéo tên tác giả về (350k ảnh = 7.000
 * request): UI link thẳng tới trang mô tả file trên Commons, nơi có sẵn tác giả
 * + license — đó là cách ghi công chuẩn và đủ cho CC BY-SA.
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

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { join } from 'path';
import { createRequire } from 'module';
import { loadAdbFiles, buildAdbIndex, candidateNames, matchAdb } from './lib/adb-match.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const require_ = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const has = (f) => argv.includes('--' + f);
const opt = (k, d) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 ? argv[i + 1] : d;
};

const Y_FROM = Number(opt('from', 1900));
const Y_TO = Number(opt('to', 2010));
const MIN_SITELINKS = Number(opt('sitelinks', 5));
// `--adb a.csv,b.csv` — một hoặc nhiều file do `fetch-adb.mjs` sinh (nối lại thành một chỉ mục).
const ADB_CSV = opt('adb', null);
// `--wd-cache <thư mục>` — lưu/đọc kết quả SPARQL từng năm (111 truy vấn, chậm). Có sẵn thì khỏi hỏi lại Wikidata;
// chạy lại để thử cách ghép khác trên CÙNG dữ liệu Wikidata.
const WD_CACHE = opt('wd-cache', null);
const DRY = has('dry');
/**
 * `--adb-only`: chỉ ghi phần LIÊN QUAN ADB — (a) dòng MỚI chỉ khi có giờ ADB (người chỉ do lượt kéo Wikidata mới
 * thấy, không có giờ, KHÔNG vào); (b) dòng cũ được thêm/đổi giờ: PATCH đúng 6 cột giờ (birth_time, birth_tz_off,
 * rodden, gio_idx, key_t2b, key_t2), mọi cột khác của dòng cũ giữ nguyên. Không xoá, không ghi đè giờ bằng NULL.
 */
const ADB_ONLY = has('adb-only');
/**
 * `--from-db`: KHÔNG chạy lượt theo năm/tiêu đề enwiki (đã nằm trong DB từ lần import trước). Hồ sơ ADB coi là "đã
 * ghép" khi DB đã có dòng cùng (birth_date, birth_time, birth_tz_off); chỉ chạy các lượt `lang` + `lang2` cho phần còn lại.
 * Nhầm theo hướng AN TOÀN (trùng ngẫu nhiên ⇒ bỏ sót một hồ sơ, không ghép nhầm).
 * `--only-new`: chỉ thêm dòng MỚI; không PATCH/đổi dòng cũ.
 */
const FROM_DB = has('from-db');
const ONLY_NEW = has('only-new');
/** `--patch-only-empty`: dòng cũ chỉ được PATCH giờ khi DB đang RỖNG giờ (không đổi giờ đã có); lọc cả ở câu PATCH. */
const PATCH_EMPTY = has('patch-only-empty');
/**
 * Rating ADB đủ tin để dùng giờ sinh tạo KHOÁ AN SAO (`key_t2b`/`key_t2`) — hai khoá này quyết định "cùng lá số
 * cùng giờ" (`app/api/v1/cung-ngay-sinh`), nơi một giờ sai = một lần trúng số GIẢ. Rating khác (B/C/DD/X…) vẫn
 * được LƯU (`birth_time`, `birth_tz_off`, `rodden`, `gio_idx`) để ai cần thì lọc theo `rodden`, nhưng KHÔNG
 * vào khoá tầng T2. Muốn nới thì sửa MỘT chỗ này và biết mình đang đổi nghĩa của T2.
 */
const KEY_RATINGS = new Set(['AA', 'A']);
// Container phiên Claude Code KHÔNG có SUPABASE_SERVICE_KEY (env nằm ở Vercel),
// nên có đường ghi ra SQL để nạp bằng kênh khác. Mẻ lớn vẫn nên chạy bằng REST
// ở máy có key — 350k dòng qua SQL text là phí.
const SQL_OUT = opt('sql-out', null);
// Liên hệ (nếu muốn ghi vào UA) đặt qua biến môi trường IMPORT_UA — đừng hard-code email vào mã.
const UA = process.env.IMPORT_UA || 'tuviminhbao.com celeb-births import';
const SB_URL = process.env.SUPABASE_URL || process.env.MINHBAO_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.MINHBAO_SUPABASE_SERVICE_KEY;

// ── Múi giờ: CÙNG module mà form người dùng chạy ─────────────
// Chép sang đây là hai bản trôi khỏi nhau im lặng — `npm run check:vntz` canh.
const VnTz = require_(join(ROOT, 'public/tools-shared/vn-timezone.js'));

// ── Engine an sao của repo — nguồn số DUY NHẤT ───────────────
const g = globalThis;
g.window = g;
if (!g.location)
  g.location = {
    protocol: 'https:',
    hostname: 'tuviminhbao.com',
    host: 'tuviminhbao.com',
    port: '',
    href: 'https://tuviminhbao.com/',
    pathname: '/',
    search: '',
    hash: '',
  };
const E = new Function(
  'window',
  'globalThis',
  readFileSync(join(ROOT, 'public/tuvi-ansao-engine.js'), 'utf-8') +
    '\nreturn{convertDuongToAm,isLunarSupported};'
)(g, g);

/**
 * Khoá an sao. `null` khi ngoài tầm bảng âm lịch — KHÔNG đoán.
 * 🔴 Trước bản vá #622, engine BỊA {day:1,month:1,year} cho mọi ngày trước
 * 1900 ⇒ hàng nghìn nhân vật lịch sử dồn vào ~20 khoá SAI rồi hiện lên dưới
 * badge "CÙNG MỘT LÁ SỐ". Trúng số GIẢ còn tệ hơn không tìm thấy ai.
 */
function keys(d, m, y, gioIdx, gender) {
  if (!E.isLunarSupported(d, m, y)) return null;
  const c = E.convertDuongToAm(d, m, y, 9);
  if (!c?.amLich) return null;
  const t1 = `${c.canNam}${c.chiNam}|${c.amLich.month}|${c.amLich.day}`;
  const t2b = gioIdx == null ? null : `${t1}|h${gioIdx}`;
  return {
    key_t1: t1,
    key_t2b: t2b,
    key_t2: t2b && gender ? `${t2b}|${gender}` : null,
    key_t0: `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

// ── Vùng, để xếp ưu tiên Á > Mỹ > Âu > khác ──────────────────
const ASIA = new Set([
  'Q881',
  'Q884',
  'Q148',
  'Q17',
  'Q865',
  'Q869',
  'Q928',
  'Q252',
  'Q833',
  'Q836',
  'Q424',
  'Q819',
  'Q574',
  'Q668',
  'Q843',
  'Q334',
  'Q672',
  'Q902',
  'Q846',
  'Q858',
  'Q265',
  'Q232',
  'Q863',
  'Q813',
  'Q1049',
  'Q805',
  'Q796',
  'Q794',
  'Q878',
  'Q851',
  'Q810',
  'Q817',
  'Q822',
  'Q801',
  'Q79',
]);
const AMERICAS = new Set([
  'Q30',
  'Q16',
  'Q96',
  'Q155',
  'Q414',
  'Q298',
  'Q739',
  'Q750',
  'Q717',
  'Q736',
  'Q733',
  'Q77',
  'Q800',
  'Q774',
  'Q786',
  'Q790',
  'Q241',
  'Q811',
  'Q804',
  'Q783',
]);
const EUROPE = new Set([
  'Q142',
  'Q183',
  'Q145',
  'Q38',
  'Q29',
  'Q34',
  'Q35',
  'Q20',
  'Q33',
  'Q39',
  'Q31',
  'Q55',
  'Q36',
  'Q213',
  'Q214',
  'Q28',
  'Q218',
  'Q45',
  'Q41',
  'Q219',
  'Q211',
  'Q37',
  'Q191',
  'Q27',
  'Q40',
  'Q347',
  'Q32',
  'Q233',
  'Q159',
  'Q212',
  'Q184',
  'Q403',
  'Q225',
  'Q215',
  'Q224',
  'Q222',
  'Q221',
  'Q236',
]);
const regionOf = (qids) => {
  for (const q of qids) if (ASIA.has(q)) return 'asia';
  for (const q of qids) if (AMERICAS.has(q)) return 'americas';
  for (const q of qids) if (EUROPE.has(q)) return 'europe';
  return 'other';
};

// ── Nghề CHẶN — "bạn cùng lá số với Pol Pot" là thảm hoạ ─────
// Lọc thô ở tầng nhập; cột `blocked` trong bảng để rà tay phần còn sót.
const BLOCK_OCC = new Set([
  'Q1035455', // kẻ giết người hàng loạt
  'Q484188', // tội phạm
  'Q1799072', // kẻ sát nhân
  'Q2159907', // khủng bố
  'Q13381863', // độc tài
  'Q10598904', // tội phạm chiến tranh
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const QUERY = (y, m0 = 1, m1 = 12) => `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?p ?dob ?sl ?gender ?viTitle ?enTitle ?enLabel (SAMPLE(?img) AS ?img)
       (GROUP_CONCAT(DISTINCT ?occ;   separator="|") AS ?occs)
       (GROUP_CONCAT(DISTINCT ?ctry;  separator="|") AS ?ctries)
       (GROUP_CONCAT(DISTINCT ?cjk;   separator="|") AS ?cjks) WHERE {
  ?p wdt:P31 wd:Q5 ; wdt:P18 ?img ; wikibase:sitelinks ?sl ;
     p:P569/psv:P569 ?node .
  ?node wikibase:timeValue ?dob ; wikibase:timePrecision ?prec .
  FILTER(?prec >= 11) FILTER(?sl >= ${MIN_SITELINKS}) FILTER(YEAR(?dob) = ${y}) FILTER(MONTH(?dob) >= ${m0} && MONTH(?dob) <= ${m1})
  OPTIONAL { ?p wdt:P21 ?gender }
  OPTIONAL { ?p wdt:P27 ?ctry }
  OPTIONAL { ?p wdt:P106 ?occ }
  OPTIONAL { ?vi schema:about ?p ; schema:isPartOf <https://vi.wikipedia.org/> ; schema:name ?viTitle }
  OPTIONAL { ?en schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enTitle }
  OPTIONAL { ?p rdfs:label ?enLabel FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?c schema:about ?p ; schema:isPartOf ?cjk .
             FILTER(?cjk IN (<https://zh.wikipedia.org/>, <https://ko.wikipedia.org/>, <https://ja.wikipedia.org/>)) }
}
GROUP BY ?p ?dob ?sl ?gender ?viTitle ?enTitle ?enLabel`;

/**
 * Truy vấn THEO TIÊU ĐỀ enwiki (cột `wiki_en` của ADB) — dành cho người ADB có bài Wikipedia nhưng KHÔNG nằm trong
 * lượt kéo theo năm (thiếu ảnh P18 / sitelinks < MIN_SITELINKS). Khác `QUERY`: ảnh là OPTIONAL, không lọc sitelinks.
 * Ghép vẫn đòi ngày sinh trùng khít (kiểm ở vòng xử lý), nên tiêu đề chỉ là cách TÌM người, không phải bằng chứng.
 */
const QUERY_TITLES = (titles) => `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?p ?dob ?sl ?gender ?viTitle ?enTitle ?enLabel (SAMPLE(?img) AS ?img)
       (GROUP_CONCAT(DISTINCT ?occ;   separator="|") AS ?occs)
       (GROUP_CONCAT(DISTINCT ?ctry;  separator="|") AS ?ctries)
       (GROUP_CONCAT(DISTINCT ?cjk;   separator="|") AS ?cjks) WHERE {
  VALUES ?enTitle { ${titles.map((t) => `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"@en`).join(' ')} }
  ?en schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enTitle .
  ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl ; p:P569/psv:P569 ?node .
  ?node wikibase:timeValue ?dob ; wikibase:timePrecision ?prec .
  FILTER(?prec >= 11) FILTER(YEAR(?dob) >= ${Y_FROM} && YEAR(?dob) <= ${Y_TO})
  OPTIONAL { ?p wdt:P18 ?img }
  OPTIONAL { ?p wdt:P21 ?gender }
  OPTIONAL { ?p wdt:P27 ?ctry }
  OPTIONAL { ?p wdt:P106 ?occ }
  OPTIONAL { ?vi schema:about ?p ; schema:isPartOf <https://vi.wikipedia.org/> ; schema:name ?viTitle }
  OPTIONAL { ?p rdfs:label ?enLabel FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?c schema:about ?p ; schema:isPartOf ?cjk .
             FILTER(?cjk IN (<https://zh.wikipedia.org/>, <https://ko.wikipedia.org/>, <https://ja.wikipedia.org/>)) }
}
GROUP BY ?p ?dob ?sl ?gender ?viTitle ?enTitle ?enLabel`;

/**
 * Như `QUERY_TITLES` nhưng tìm theo tiêu đề của wiki NGÔN NGỮ KHÁC (`lang` = fr/es/de/it/pt/no/nl/pl/tr/cs…) — hồ sơ ADB
 * chỉ có link kiểu `wikipedia fr:Charpini`. enwiki/viwiki là OPTIONAL (người này có thể chỉ có bài ở wiki đó).
 */
const QUERY_TITLES_LANG = (titles, lang, qids = null) => `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?p ?dob ?sl ?gender ?viTitle ?viLabel ?enTitle ?enLabel ${qids ? '' : '?wTitle'} (SAMPLE(?img) AS ?img)
       (GROUP_CONCAT(DISTINCT ?occ;   separator="|") AS ?occs)
       (GROUP_CONCAT(DISTINCT ?ctry;  separator="|") AS ?ctries)
       (GROUP_CONCAT(DISTINCT ?cjk;   separator="|") AS ?cjks) WHERE {
  ${
    qids
      ? `VALUES ?p { ${qids.map((q) => 'wd:' + q).join(' ')} }`
      : `VALUES ?wTitle { ${titles.map((t) => `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"@${lang}`).join(' ')} }
  ?w schema:about ?p ; schema:isPartOf <https://${lang}.wikipedia.org/> ; schema:name ?wTitle .`
  }
  ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl ; p:P569/psv:P569 ?node .
  ?node wikibase:timeValue ?dob ; wikibase:timePrecision ?prec .
  FILTER(?prec >= 11) FILTER(YEAR(?dob) >= ${Y_FROM} && YEAR(?dob) <= ${Y_TO})
  OPTIONAL { ?p wdt:P18 ?img }
  OPTIONAL { ?p wdt:P21 ?gender }
  OPTIONAL { ?p wdt:P27 ?ctry }
  OPTIONAL { ?p wdt:P106 ?occ }
  OPTIONAL { ?vi schema:about ?p ; schema:isPartOf <https://vi.wikipedia.org/> ; schema:name ?viTitle }
  OPTIONAL { ?en schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enTitle }
  OPTIONAL { ?p rdfs:label ?viLabel FILTER(LANG(?viLabel) = "vi") }
  OPTIONAL { ?p rdfs:label ?enLabel FILTER(LANG(?enLabel) = "en") }
  OPTIONAL { ?c schema:about ?p ; schema:isPartOf ?cjk .
             FILTER(?cjk IN (<https://zh.wikipedia.org/>, <https://ko.wikipedia.org/>, <https://ja.wikipedia.org/>)) }
}
GROUP BY ?p ?dob ?sl ?gender ?viTitle ?viLabel ?enTitle ?enLabel ${qids ? '' : '?wTitle'}`;

/**
 * Tiêu đề wiki (có thể là trang redirect / đã đổi tên) → qid, qua MediaWiki API của CHÍNH wiki đó:
 * `redirects=1` theo redirect, `pageprops` trả `wikibase_item`. Lô ≤50 tiêu đề. Trả Map(tiêu đề gốc → { qid, title }).
 */
async function mwResolve(lang, titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50).filter((t) => !/[|#<>[\]{}]/.test(t));
    if (!batch.length) continue;
    const url = `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'pageprops', ppprop: 'wikibase_item', titles: batch.join('|') })}`;
    let j;
    let lastErr = '';
    let retryAfter = 0;
    for (let k = 0; k < 6 && !j; k++) {
      if (k) await sleep(Math.max(retryAfter * 1000, 10000 * 2 ** (k - 1)));
      try {
        const res = await fetch(url, { headers: { 'User-Agent': UA } });
        if (res.ok) j = await res.json();
        else {
          lastErr = `HTTP ${res.status}`;
          retryAfter = Number(res.headers.get('retry-after')) || 0;
          if (res.status < 500 && res.status !== 429) break;
        }
      } catch (e) {
        lastErr = String(e.message || e).slice(0, 80); // thử lại
      }
    }
    if (!j?.query) {
      console.error(
        `\n  [${lang}] MediaWiki lô ${i}: lỗi (${lastErr || 'không có query'}) — bỏ ${batch.length} tiêu đề`
      );
      titleErr += batch.length;
      continue;
    }
    const hop = (arr, t) => (arr || []).find((x) => x.from === t)?.to ?? t;
    const pages = new Map((j.query.pages || []).map((pg) => [pg.title, pg]));
    for (const t0 of batch) {
      let t = hop(j.query.normalized, t0);
      for (let n = 0; n < 5; n++) t = hop(j.query.redirects, t);
      const q = pages.get(t)?.pageprops?.wikibase_item;
      if (q) out.set(t0, { qid: q, title: t });
    }
    await sleep(2500);
  }
  return out;
}

let titleErr = 0;
async function sparqlQidsLang(qids, meta) {
  try {
    return (await sparql(QUERY_TITLES_LANG([], 'en', qids))).map((r) => {
      const m = meta.get(r.p.value.split('/').pop());
      return {
        ...r,
        lang: { value: m.lang },
        wTitle: { value: m.title },
        origKey: { value: m.key },
      };
    });
  } catch (e) {
    if (qids.length <= 1) {
      console.error(`\n  qid ${qids[0]}: ${e.message.slice(0, 80)} — bỏ`);
      titleErr++;
      return [];
    }
    const h = qids.length >> 1;
    return [
      ...(await sparqlQidsLang(qids.slice(0, h), meta)),
      ...(await sparqlQidsLang(qids.slice(h), meta)),
    ];
  }
}
async function sparqlTitlesLang(titles, lang) {
  try {
    return (await sparql(QUERY_TITLES_LANG(titles, lang))).map((r) => ({
      ...r,
      lang: { value: lang },
    }));
  } catch (e) {
    if (titles.length <= 1) {
      console.error(`\n  [${lang}] "${titles[0]}": ${e.message.slice(0, 80)} — bỏ`);
      titleErr++;
      return [];
    }
    const h = titles.length >> 1;
    return [
      ...(await sparqlTitlesLang(titles.slice(0, h), lang)),
      ...(await sparqlTitlesLang(titles.slice(h), lang)),
    ];
  }
}
/** Chia lô tiêu đề; lô lỗi thì CHIA ĐÔI thử lại (không rụng im lặng). Trả mảng bindings gộp. */
async function sparqlTitles(titles) {
  try {
    return await sparql(QUERY_TITLES(titles));
  } catch (e) {
    if (titles.length <= 1) {
      console.error(`\n  tiêu đề "${titles[0]}": ${e.message.slice(0, 80)} — bỏ`);
      titleErr++;
      return [];
    }
    const h = titles.length >> 1;
    return [...(await sparqlTitles(titles.slice(0, h))), ...(await sparqlTitles(titles.slice(h)))];
  }
}

async function sparql(q) {
  // Wikidata hay trả 429/502/504 thoáng qua (đã gặp 502 khi dò) — một năm rụng là lệch cả bảng số, nên thử lại.
  let loi;
  for (let i = 0; i < 4; i++) {
    if (i) await sleep(3000 * 2 ** (i - 1));
    let res;
    try {
      res = await fetch(
        `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA } }
      );
    } catch (e) {
      loi = e;
      continue;
    }
    if (res.ok) return (await res.json()).results.bindings;
    loi = new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    if (res.status < 500 && res.status !== 429) throw loi;
  }
  throw loi;
}

/** Đọc (qid, birth_time, rodden, image_file) của TOÀN BỘ bảng — CHỈ ĐỌC, để --compare đếm dòng mới/đổi. */
async function loadDbState() {
  const m = new Map();
  for (let off = 0; ; off += 1000) {
    const res = await fetch(
      `${SB_URL}/rest/v1/celeb_births?select=qid,name,birth_date,birth_time,birth_tz_off,rodden,image_file&order=id&limit=1000&offset=${off}`,
      { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }, cache: 'no-store' }
    );
    if (!res.ok) throw new Error(`đọc DB HTTP ${res.status}`);
    const page = await res.json();
    for (const r of page) m.set(r.qid, r);
    if (page.length < 1000) break;
  }
  return m;
}

/** Phân loại dòng bản mới so với DB. `matGio` = DB có giờ mà bản mới không ghép được (không bao giờ ghi đè). */
function classify(rows, db) {
  const c = { mois: [], gan: [], khac: [], chiRating: [], matGio: [] };
  for (const r of rows) {
    const o = db.get(r.qid);
    if (!o) {
      c.mois.push(r);
      continue;
    }
    const oldT = o.birth_time ? o.birth_time.slice(0, 5) : null;
    const newT = r.birth_time || null;
    if (oldT && !newT) c.matGio.push(r);
    else if (!oldT && newT) c.gan.push(r);
    else if (oldT !== newT) c.khac.push(r);
    else if ((o.rodden || null) !== (r.rodden || null)) c.chiRating.push(r);
  }
  return c;
}

const TIME_COLS = ['birth_time', 'birth_tz_off', 'rodden', 'gio_idx', 'key_t2b', 'key_t2'];
/** PATCH đúng cột giờ của MỘT dòng theo qid; ném lỗi nếu không đúng 1 dòng bị sửa. */
async function patchTime(r) {
  const body = Object.fromEntries(TIME_COLS.map((k) => [k, r[k] ?? null]));
  const res = await fetch(
    `${SB_URL}/rest/v1/celeb_births?qid=eq.${encodeURIComponent(r.qid)}${PATCH_EMPTY ? '&birth_time=is.null' : ''}&select=qid`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: SB_KEY,
        Authorization: `Bearer ${SB_KEY}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok)
    throw new Error(`PATCH ${r.qid} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const out = await res.json();
  if (out.length !== 1) throw new Error(`PATCH ${r.qid}: sửa ${out.length} dòng, cần đúng 1`);
}

async function upsert(rows) {
  if (!rows.length) return;
  // PostgREST đòi mọi object cùng bộ khoá. Dòng KHÔNG ảnh bỏ hẳn khoá `image_file` (không gửi null) để một dòng
  // đã có ảnh sẵn trong DB không bị xoá ảnh; dòng mới thì cột tự NULL. Hai nhóm ⇒ hai request.
  const withImg = rows.filter((r) => 'image_file' in r);
  const noImg = rows.filter((r) => !('image_file' in r));
  if (withImg.length && noImg.length) {
    await upsert(withImg);
    return upsert(noImg);
  }
  const res = await fetch(`${SB_URL}/rest/v1/celeb_births?on_conflict=qid`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) throw new Error(`upsert HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/**
 * Q-id → nhãn tiếng Việt (rơi về tiếng Anh). Wikidata trả nghề/quốc tịch dưới
 * dạng Q-id; UI cần chữ người đọc được. Hỏi MỘT lần cho toàn bộ Q-id phân biệt
 * của cả mẻ (~vài nghìn) thay vì kèm `SERVICE wikibase:label` vào truy vấn
 * chính — kèm vào đó thì mỗi năm phải gánh lại toàn bộ nhãn.
 */
async function resolveLabels(qids) {
  const out = new Map();
  const list = [...qids].filter(Boolean);
  for (let i = 0; i < list.length; i += 400) {
    const chunk = list.slice(i, i + 400);
    const q = `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX bd: <http://www.bigdata.com/rdf#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?x ?xLabel WHERE {
  VALUES ?x { ${chunk.map((q2) => 'wd:' + q2).join(' ')} }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "vi,en". }
}`;
    try {
      for (const r of await sparql(q)) {
        const id = r.x.value.split('/').pop();
        const lab = r.xLabel?.value;
        // Nhãn rỗng thì service trả lại chính Q-id — đừng lưu "Q10800557" làm nghề.
        if (lab && !/^Q\d+$/.test(lab)) out.set(id, lab);
      }
    } catch (e) {
      console.error(`  nhãn: ${e.message}`);
    }
    await sleep(200);
  }
  return out;
}

const RATING_ORDER = ['AA', 'A', 'B', 'C', 'DD', 'X', 'XX'];
const countBy = (arr, f) => {
  const o = {};
  for (const x of arr) o[f(x)] = (o[f(x)] || 0) + 1;
  return o;
};
const fmtCount = (o) =>
  [
    ...RATING_ORDER.filter((k) => k in o),
    ...Object.keys(o).filter((k) => !RATING_ORDER.includes(k)),
  ]
    .map((k) => `${k} ${o[k]}`)
    .join(' · ') || '—';
const shiftIso = (iso, d) => {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
};

/**
 * Bảng số ghép ADB ↔ Wikidata theo rating + LÝ DO không ghép được (chỉ in, không ghi gì).
 * Lý do xét theo THỨ TỰ, mỗi hồ sơ rơi vào đúng một ô:
 *   1. cùng NGÀY + cùng TÊN nhưng không nhận  → nhập nhằng (>1 ứng viên) — cố ý bỏ, không đoán
 *   2. cùng TÊN, khác ngày ±1                 → KHÔNG nhận: ngày Wikidata sai thì lá số sai
 *   3. cùng TÊN, khác ngày xa hơn              → hai người trùng tên, hoặc một bên ghi sai ngày
 *   4. tên KHÔNG có trong Wikidata, ADB có link wiki → người đó nằm ngoài lượt kéo (thiếu ảnh P18 / sitelinks thấp)
 *   5. tên KHÔNG có trong Wikidata, ADB không link wiki → người không nổi tiếng (ADB gom cả người thường)
 * (Bản trước gộp 1-5 thành "cùng ngày khác tên" — ngày trùng thì chung quy hầu như luôn có AI ĐÓ sinh cùng ngày,
 * nên con số ấy không nói lên điều gì.)
 */
function reportAdb(adb, matched, wdByDate, wdByName, how, show, wdTotal) {
  const inRange = (r) => Number(r.iso.slice(0, 4)) >= Y_FROM && Number(r.iso.slice(0, 4)) <= Y_TO;
  const recs = adb.recs.filter(inRange);
  const ok = recs.filter((r) => matched.has(r));
  const no = recs.filter((r) => !matched.has(r));
  const nameDates = (r) => {
    const out = new Set();
    for (const k of r.keys) for (const d of wdByName.get(k) || []) out.add(d);
    return out;
  };
  const cls = { amb: [], off1: [], offN: [], noWd: [], noWdNoLink: [] };
  for (const r of no) {
    const sameDay = (wdByDate.get(r.iso) || []).some((c) => [...r.keys].some((k) => c.keys.has(k)));
    if (sameDay) {
      cls.amb.push(r);
      continue;
    }
    const ds = nameDates(r);
    if (ds.size) {
      (ds.has(shiftIso(r.iso, -1)) || ds.has(shiftIso(r.iso, 1)) ? cls.off1 : cls.offN).push(r);
    } else (r.wikiEn || r.flName.startsWith('wikipedia') ? cls.noWd : cls.noWdNoLink).push(r);
  }
  const row = (label, list) =>
    `  ${label.padEnd(46)} ${String(list.length).padStart(6)}  (${fmtCount(countBy(list, (r) => r.rodden))})`;
  console.log('\n── GHÉP ADB ↔ WIKIDATA ─────────────────────────────────────');
  console.log(`  Wikidata (sitelinks ≥ ${MIN_SITELINKS}, có ảnh) : ${wdTotal} người`);
  console.log(row(`ADB có giờ, trong ${Y_FROM}–${Y_TO}`, recs));
  console.log(row('  → ghép được', ok));
  console.log(row('  → KHÔNG ghép được', no));
  console.log(row('      tên+ngày trùng nhưng nhập nhằng (bỏ)', cls.amb));
  console.log(row('      tên khớp, lệch đúng ±1 ngày (không nhận)', cls.off1));
  console.log(row('      tên khớp, lệch ngày xa hơn', cls.offN));
  console.log(row('      tên không có trong lượt kéo, ADB có link wiki', cls.noWd));
  console.log(row('      tên không có trong lượt kéo, ADB không link', cls.noWdNoLink));
  console.log(
    `  tầng ghép: khoá-tên ${how.key} · tập-con-tên ${how.subset} · tiêu-đề ${how.title} · nhập nhằng (bỏ) ${how.amb} · ` +
      `hồ sơ ADB nhận bởi >1 người Wikidata: ${[...matched.values()].filter((v) => v > 1).length}`
  );
  if (show > 0) {
    for (const [nhan, list] of [
      ['tên khớp, lệch ±1 ngày', cls.off1],
      ['tên không có trong lượt kéo, ADB có link wiki', cls.noWd],
    ]) {
      console.log(`\n  ${show} hồ sơ ADB — ${nhan} (mẫu):`);
      for (const r of list.slice(0, show))
        console.log(`    ${r.rodden.padEnd(2)} ${r.iso} "${r.ten}" / wiki_en "${r.wikiEn}"`);
    }
  }
}

async function main() {
  if (!DRY && !SQL_OUT && (!SB_URL || !SB_KEY)) {
    console.error(
      '❌ Thiếu SUPABASE_URL / SUPABASE_SERVICE_KEY. Chạy --dry để xem trước, hoặc --sql-out <file> để ghi ra SQL.'
    );
    process.exitCode = 1;
    return;
  }
  const adbRecs = ADB_CSV ? loadAdbFiles(ADB_CSV.split(',')) : [];
  const adb = buildAdbIndex(adbRecs);
  const adbByRating = countBy(adbRecs, (r) => r.rodden);
  console.log(
    `Astro-Databank: ${adbRecs.length} hồ sơ có giờ + múi giờ — theo rating ${fmtCount(adbByRating)}`
  );
  console.log(`Wikidata: ${Y_FROM}–${Y_TO}, sitelinks ≥ ${MIN_SITELINKS}, bắt buộc có ảnh (P18)`);
  console.log(DRY ? '⚠️  --dry: KHÔNG ghi vào DB\n' : '');

  const sqlRows = [];
  const needLabel = new Set();
  let allRows = [];
  const stat = {
    langSeen: 0,
    langOk: 0,
    langDateMiss: 0,
    titleSeen: 0,
    titleOk: 0,
    titleDateMiss: 0,
    rows: 0,
    withTime: 0,
    outOfRange: 0,
    blocked: 0,
    vi: 0,
    asia: 0,
    wdTotal: 0,
  };
  const preview = [];
  const wdByDate = new Map(); // iso → [candidateNames] — TOÀN BỘ người Wikidata, kể cả bị chặn/ngoài tầm
  const wdByName = new Map(); // khoá tên → [iso…] — chỉ để chẩn đoán lý do không ghép được
  const matched = new Map(); // hồ sơ ADB → số người Wikidata đã nhận giờ của nó
  const how = { key: 0, subset: 0, amb: 0, title: 0, lang: 0 };
  let y_titles = [];
  if (WD_CACHE) mkdirSync(WD_CACHE, { recursive: true });

  // Việc cuối cùng ('titles'): hỏi Wikidata theo tiêu đề enwiki của hồ sơ ADB CHƯA ghép được (xem QUERY_TITLES).
  const seenQid = new Set(); // dùng chung mọi lượt: người đã gặp ở lượt theo năm thì lượt tiêu đề bỏ qua
  const langMap = new Map(); // `${lang}\t${tiêu đề}` → hồ sơ ADB (null nếu trùng)
  const langByLang = new Map(); // lang → [tiêu đề]
  const langFound = new Set(); // khoá lang\ttiêu đề mà Wikidata trả về người (bất kể ngày)
  const langQids = new Set(); // qid của dòng được ghép ở lượt lang
  const titleMap = new Map(); // tiêu đề enwiki → hồ sơ ADB (null nếu >1 hồ sơ cùng tiêu đề ⇒ bỏ, không đoán)
  const jobs = FROM_DB ? [] : Array.from({ length: Y_TO - Y_FROM + 1 }, (_, i) => Y_FROM + i);
  if (adbRecs.length && !FROM_DB && !has('no-titles')) jobs.push('titles');
  if (adbRecs.length && !has('no-lang')) jobs.push('lang');
  if (adbRecs.length && (FROM_DB || has('lang2'))) jobs.push('lang2');
  if (FROM_DB) {
    // Hồ sơ ADB đã có dòng trùng (ngày + giờ + múi giờ) trong DB ⇒ coi là đã ghép.
    const db0 = await loadDbState();
    const have = new Set(
      [...db0.values()]
        .filter((o) => o.birth_time)
        .map((o) => `${o.birth_date}|${o.birth_time.slice(0, 5)}|${o.birth_tz_off}`)
    );
    for (const r of adbRecs) if (have.has(`${r.iso}|${r.hhmm}|${r.off}`)) matched.set(r, 1);
    console.log(`  --from-db: ${matched.size}/${adbRecs.length} hồ sơ ADB đã có dòng trong DB`);
  }
  for (const y of jobs) {
    const byLang2 = y === 'lang2';
    const byLang = y === 'lang' || byLang2;
    const byTitle = y === 'titles' || byLang;
    let bind;
    let cacheFile = WD_CACHE && join(WD_CACHE, `${y}.json`);
    if (y === 'lang') {
      for (const r of adbRecs) {
        const yr = Number(r.iso.slice(0, 4));
        if (matched.has(r) || yr < Y_FROM || yr > Y_TO) continue;
        const mm = /^(?:wikipedia\s+|awiki)([a-z-]+):\s*(.+)$/i.exec(r.wikiEn || '');
        if (!mm) continue;
        const key = `${mm[1].toLowerCase()}\t${mm[2].trim()}`;
        langMap.set(key, langMap.has(key) ? null : r);
      }
      for (const [key, r] of langMap) {
        if (!r) continue;
        const [lg, t] = key.split('\t');
        (langByLang.get(lg) || langByLang.set(lg, []).get(lg)).push(t);
      }
      for (const l of langByLang.values()) l.sort();
      console.log(
        `\n  hồ sơ ADB chưa ghép có link wiki ngôn ngữ khác: ${[...langMap.values()].filter(Boolean).length} (${[...langByLang].map(([l, a]) => `${l} ${a.length}`).join(' · ')})`
      );
      if (cacheFile)
        cacheFile = join(
          WD_CACHE,
          `adb-lang-${createHash('sha1')
            .update(JSON.stringify([...langByLang]))
            .digest('hex')
            .slice(0, 12)}.json`
        );
    }
    if (byLang2 && cacheFile) cacheFile = null; // lượt lang2 luôn hỏi lại (rẻ: vài chục request)
    if (y === 'titles') {
      for (const r of adbRecs) {
        const yr = Number(r.iso.slice(0, 4));
        if (!r.wikiEn || matched.has(r) || yr < Y_FROM || yr > Y_TO) continue;
        titleMap.set(r.wikiEn, titleMap.has(r.wikiEn) ? null : r);
      }
      const titles = [...titleMap]
        .filter(([, r]) => r)
        .map(([t]) => t)
        .sort();
      console.log(`\n  tiêu đề enwiki của hồ sơ ADB chưa ghép: ${titles.length}`);
      if (cacheFile)
        cacheFile = join(
          WD_CACHE,
          `adb-titles-${createHash('sha1').update(titles.join('\n')).digest('hex').slice(0, 12)}.json`
        );
      y_titles = titles;
    }
    try {
      if (cacheFile && existsSync(cacheFile)) bind = JSON.parse(readFileSync(cacheFile, 'utf-8'));
      else if (byLang2) {
        bind = [];
        const meta = new Map(); // qid → { lang, title, key }
        let nTitles = 0;
        for (const [lg, ts] of langByLang) {
          const todo = ts.filter(
            (t) =>
              !langFound.has(`${lg}\t${t}`) &&
              langMap.get(`${lg}\t${t}`) &&
              !matched.has(langMap.get(`${lg}\t${t}`))
          );
          nTitles += todo.length;
          const res = await mwResolve(lg, todo);
          for (const [t0, v] of res)
            if (!meta.has(v.qid))
              meta.set(v.qid, { lang: lg, title: v.title, key: `${lg}\t${t0}` });
          process.stdout.write(`\r  [lang2 ${lg}] ${todo.length} tiêu đề → ${res.size} có qid`);
        }
        stat.lang2Titles = nTitles;
        stat.lang2Qid = meta.size;
        const ids = [...meta.keys()];
        for (let i = 0; i < ids.length; i += 100) {
          bind.push(...(await sparqlQidsLang(ids.slice(i, i + 100), meta)));
          await sleep(1500);
        }
        stat.lang2Persons = bind.length;
      } else if (byLang) {
        bind = [];
        let n = 0;
        const tong = [...langByLang.values()].reduce((a, l) => a + l.length, 0);
        for (const [lg, ts] of langByLang) {
          for (let i = 0; i < ts.length; i += 200) {
            bind.push(...(await sparqlTitlesLang(ts.slice(i, i + 200), lg)));
            n += Math.min(200, ts.length - i);
            process.stdout.write(`\r  [${lg}] tiêu đề ${n}/${tong}`);
            await sleep(1500);
          }
        }
        if (cacheFile)
          writeFileSync(
            cacheFile,
            JSON.stringify(
              bind.map((r) =>
                Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { value: v.value }]))
              )
            )
          );
      } else if (byTitle) {
        bind = [];
        for (let i = 0; i < y_titles.length; i += 60) {
          bind.push(...(await sparqlTitles(y_titles.slice(i, i + 60))));
          process.stdout.write(
            `\r  tiêu đề ${Math.min(i + 60, y_titles.length)}/${y_titles.length}`
          );
          await sleep(500);
        }
        if (cacheFile)
          writeFileSync(
            cacheFile,
            JSON.stringify(
              bind.map((r) =>
                Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { value: v.value }]))
              )
            )
          );
      } else {
        try {
          bind = await sparql(QUERY(y));
        } catch (e) {
          // Vài năm (đo được: 1963, 1972, 1980) quá nặng cho một truy vấn 60 giây ⇒ 504/ngắt mãi, cả khi tách
          // 4 quý. Tách theo THÁNG rồi gộp — rụng cả năm là lệch bảng số một cách IM LẶNG. Trùng qid giữa các
          // lượt được `seenQid` lọc.
          console.error(`\n  ${y}: ${e.message.slice(0, 60)} — tách 12 tháng`);
          bind = [];
          for (let m = 1; m <= 12; m++) {
            bind.push(...(await sparql(QUERY(y, m, m))));
            await sleep(500);
          }
        }
        // Chỉ giữ `.value` (bỏ type/datatype/lang) — nhẹ hơn ~60%, và code bên dưới chỉ đọc `.value`.
        if (cacheFile)
          writeFileSync(
            cacheFile,
            JSON.stringify(
              bind.map((r) =>
                Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { value: v.value }]))
              )
            )
          );
      }
    } catch (e) {
      console.error(`\n  ${y}: LỖI ${e.message}`);
      stat.yearErrors = (stat.yearErrors || 0) + 1;
      continue;
    }

    // Chốt chặn trùng: `P18` (và vài thuộc tính khác) ĐA TRỊ nên một người có
    // thể ra nhiều dòng. Upsert theo `qid` vẫn đúng, nhưng SỐ ĐẾM thì sai —
    // và một con số sai mà trông hợp lý là thứ đắt nhất ở đây.
    const batch = [];
    for (const r of bind) {
      const qid = r.p.value.split('/').pop();
      if (seenQid.has(qid)) {
        if (byLang)
          stat[byLang2 ? 'lang2Seen' : 'langSeen'] =
            (stat[byLang2 ? 'lang2Seen' : 'langSeen'] || 0) + 1;
        else if (byTitle) stat.titleSeen++;
        continue;
      }
      seenQid.add(qid);
      const iso = r.dob.value.slice(0, 10);
      const [Y, M, D] = iso.split('-').map(Number);
      const cand = candidateNames([r.viTitle?.value, r.enTitle?.value, r.enLabel?.value]);
      (wdByDate.get(iso) || wdByDate.set(iso, []).get(iso)).push(cand);
      for (const k of cand.keys) (wdByName.get(k) || wdByName.set(k, []).get(k)).push(iso);
      stat.wdTotal++;

      const occs = (r.occs?.value || '')
        .split('|')
        .filter(Boolean)
        .map((u) => u.split('/').pop());
      if (occs.some((o) => BLOCK_OCC.has(o))) {
        stat.blocked++;
        continue;
      }

      const ctries = (r.ctries?.value || '')
        .split('|')
        .filter(Boolean)
        .map((u) => u.split('/').pop());
      const gq = r.gender?.value?.split('/').pop();
      const gender = gq === 'Q6581097' ? 'nam' : gq === 'Q6581072' ? 'nu' : null;

      // Giờ sinh từ ADB — ghép bằng (ngày sinh trùng khít + tên, MỌI biến thể hai phía) — xem lib/adb-match.mjs
      const name = byLang
        ? r.viTitle?.value ||
          r.viLabel?.value ||
          r.enTitle?.value ||
          r.enLabel?.value ||
          r.wTitle?.value ||
          qid
        : r.viTitle?.value || r.enTitle?.value || qid;
      let m;
      if (byLang) {
        const lkey = r.origKey?.value || `${r.lang?.value}\t${r.wTitle?.value}`;
        if (!byLang2) langFound.add(lkey);
        const rec = langMap.get(lkey) || null;
        if (rec && !matched.has(rec) && rec.iso === iso) m = { rec, how: 'lang' };
        else if (rec)
          stat[byLang2 ? 'lang2DateMiss' : 'langDateMiss'] =
            (stat[byLang2 ? 'lang2DateMiss' : 'langDateMiss'] || 0) + 1;
      } else if (byTitle) {
        // Tìm bằng tiêu đề, nhưng NHẬN chỉ khi ngày sinh trùng khít; lệch (kể cả ±1) thì bỏ như #1325.
        const rec = titleMap.get(r.enTitle?.value) || null;
        if (rec && !matched.has(rec) && rec.iso === iso) m = { rec, how: 'title' };
        else if (rec) stat.titleDateMiss++;
      } else m = matchAdb(adb, iso, cand);
      if (m?.amb) how.amb++;
      const hit = m?.rec || null;
      if (hit) {
        how[m.how]++;
        if (byLang) {
          if (byLang2) stat.lang2Ok = (stat.lang2Ok || 0) + 1;
          else stat.langOk++;
          langQids.add(qid);
        } else if (byTitle) stat.titleOk++;
        matched.set(hit, (matched.get(hit) || 0) + 1);
      }
      let gioIdx = null,
        birth_time = null,
        tzOff = null,
        rodden = null;
      if (hit) {
        const [hh, mi] = hit.hhmm.split(':').map(Number);
        // Quy về giờ VN bằng ĐÚNG hàm form người dùng chạy
        const vn = VnTz.toVnHour(hh, mi || 0, hit.off, D, M, Y);
        gioIdx = VnTz.hourMinToGioIdx(vn.h, vn.m);
        birth_time = hit.hhmm;
        tzOff = hit.off;
        rodden = hit.rodden;
        stat.withTime++;
      }

      // Khoá T2/T2b CHỈ từ rating tin cậy (KEY_RATINGS); B/C/DD/X giữ giờ để tra cứu nhưng KHÔNG vào khoá.
      const k = keys(D, M, Y, KEY_RATINGS.has(rodden) ? gioIdx : null, gender);
      if (!k) {
        stat.outOfRange++;
        continue;
      }

      const region = regionOf(ctries);
      const hasVi = !!r.viTitle?.value;
      const cjk = (r.cjks?.value || '').split('|').filter(Boolean).length;
      if (hasVi) stat.vi++;
      if (region === 'asia') stat.asia++;

      // Điểm nổi tiếng THEO THỊ TRƯỜNG VIỆT. Có bài viwiki là tín hiệu mạnh
      // nhất và đắt hơn hẳn tổng số sitelink — người Việt biết mới là điều
      // feature này cần, không phải nổi tiếng toàn cầu.
      const sl = Number(r.sl.value);
      const fame =
        (hasVi ? 40 : 0) + cjk * 6 + Math.min(sl, 120) * 0.5 + (region === 'asia' ? 8 : 0);

      const row = {
        qid,
        name,
        occupation: occs[0] || null,
        country: ctries[0] || null,
        region,
        wiki_url: r.viTitle?.value
          ? `https://vi.wikipedia.org/wiki/${encodeURIComponent(r.viTitle.value.replace(/ /g, '_'))}`
          : r.enTitle?.value
            ? `https://en.wikipedia.org/wiki/${encodeURIComponent(r.enTitle.value.replace(/ /g, '_'))}`
            : byLang && r.wTitle?.value
              ? `https://${r.lang.value}.wikipedia.org/wiki/${encodeURIComponent(r.wTitle.value.replace(/ /g, '_'))}`
              : null,
        ...(r.img?.value
          ? { image_file: decodeURIComponent(r.img.value.split('Special:FilePath/').pop()) }
          : {}),
        birth_date: iso,
        birth_time,
        birth_tz_off: tzOff,
        rodden,
        gio_idx: gioIdx,
        gender,
        ...k,
        fame_score: Number(fame.toFixed(2)),
        sitelinks: sl,
        updated_at: new Date().toISOString(),
      };
      batch.push(row);
      needLabel.add(row.occupation);
      needLabel.add(row.country);
      if (preview.length < 6 && hit) preview.push(row);
      stat.rows++;
    }

    allRows.push(...batch);
    if (SQL_OUT) sqlRows.push(...batch);
    // 🔴 KHÔNG upsert ở đây. `row.occupation`/`row.country` lúc này vẫn là
    // Q-id thô — `resolveLabels()` chỉ chạy MỘT lần, SAU vòng lặp năm, để
    // khỏi gánh lại nhãn mỗi năm. Ghi sớm ở đây từng đưa Q-id thẳng vào DB mà
    // KHÔNG BAO GIỜ được sửa lại — không có upsert nào chạy lại sau khi nhãn
    // đã dịch. Nhánh SQL_OUT không dính lỗi này vì nó chỉ ghép chuỗi SQL ở
    // cuối hàm, sau khi `allRows` (cùng tham chiếu object với `sqlRows`) đã
    // được `resolveLabels()` sửa tại chỗ.
    process.stdout.write(
      `\r  ${y} — ${stat.rows} dòng · ${stat.withTime} có giờ · ${stat.vi} có bài viwiki`
    );
    await sleep(200);
  }

  const labels = await resolveLabels(needLabel);
  for (const r of allRows) {
    r.occupation = labels.get(r.occupation) || null;
    r.country = labels.get(r.country) || null;
  }
  console.log(`\n\nDịch nhãn: ${labels.size}/${needLabel.size} Q-id ra chữ đọc được`);

  if (!DRY && ADB_ONLY) {
    const db = await loadDbState();
    const { mois, gan, khac, chiRating } = classify(allRows, db);
    const moiGhi = mois.filter((r) => r.birth_time);
    console.log(
      `\n[--adb-only] ghi: ${moiGhi.length} dòng mới có giờ · PATCH giờ ${gan.length + khac.length + chiRating.length} dòng cũ`
    );
    for (const r of khac) {
      const o = db.get(r.qid);
      console.log(
        `  ĐỔI GIỜ ${r.qid} "${r.name}" : ${o.birth_time?.slice(0, 5)} (${o.rodden}) → ${r.birth_time} (${r.rodden})`
      );
    }
    let ghi = 0,
      loi = 0;
    for (let i = 0; i < moiGhi.length; i += 500) {
      try {
        await upsert(moiGhi.slice(i, i + 500));
        ghi += Math.min(500, moiGhi.length - i);
      } catch (e) {
        loi++;
        console.error(`\n  mẻ mới ${i}: ${e.message}`);
      }
    }
    console.log(`  dòng mới đã ghi: ${ghi}/${moiGhi.length} (${loi} mẻ lỗi)`);
    const sua = ONLY_NEW ? [] : PATCH_EMPTY ? gan : [...gan, ...khac, ...chiRating];
    let xong = 0,
      loiP = 0;
    for (let i = 0; i < sua.length; i += 8) {
      await Promise.all(
        sua.slice(i, i + 8).map((r) =>
          patchTime(r).then(
            () => xong++,
            (e) => {
              loiP++;
              console.error(`\n  ${e.message}`);
            }
          )
        )
      );
      if (i % 400 === 0) process.stdout.write(`\r  PATCH ${xong}/${sua.length}`);
    }
    console.log(`\n  PATCH giờ xong: ${xong}/${sua.length} (${loiP} lỗi)`);
  } else if (!DRY && !SQL_OUT) {
    // Không bao giờ để import mới XOÁ một giờ sinh đã có trong DB (ghép mới không bắt được người mà bản cũ bắt được).
    const db = await loadDbState();
    const giu = allRows.filter((r) => !r.birth_time && db.get(r.qid)?.birth_time);
    if (giu.length) {
      const bo = new Set(giu);
      allRows = allRows.filter((r) => !bo.has(r));
      console.log(
        `Giữ nguyên ${giu.length} dòng DB đã có giờ mà lần ghép này không bắt được (không ghi đè).`
      );
    }
    console.log(`Ghi ${allRows.length} dòng vào DB (mẻ 500, SAU khi đã dịch nhãn)...`);
    let ghi = 0,
      loiMe = 0;
    for (let i = 0; i < allRows.length; i += 500) {
      const mieng = allRows.slice(i, i + 500);
      try {
        await upsert(mieng);
        ghi += mieng.length;
      } catch (e) {
        loiMe++;
        console.error(`\n  mẻ ${i}-${i + mieng.length}: ghi lỗi — ${e.message}`);
      }
      process.stdout.write(`\r  đã ghi ${Math.min(i + 500, allRows.length)}/${allRows.length}`);
    }
    console.log(`\n✅ Ghi DB xong: ${ghi}/${allRows.length} dòng (${loiMe} mẻ lỗi).`);
  }
  console.log(`Tổng           : ${stat.rows}`);
  console.log(
    `  có giờ sinh  : ${stat.withTime}  (${((100 * stat.withTime) / (stat.rows || 1)).toFixed(1)}%) ← nhiên liệu T2`
  );
  console.log(`  có bài viwiki: ${stat.vi}  (${((100 * stat.vi) / (stat.rows || 1)).toFixed(1)}%)`);
  console.log(
    `  châu Á       : ${stat.asia}  (${((100 * stat.asia) / (stat.rows || 1)).toFixed(1)}%)`
  );
  console.log(`  bỏ (nghề chặn / ngoài tầm âm lịch): ${stat.blocked} / ${stat.outOfRange}`);
  if (stat.yearErrors)
    console.error(
      `  ⚠️ ${stat.yearErrors} năm LỖI SPARQL — bảng số thiếu, chạy lại (có --wd-cache thì chỉ hỏi lại năm lỗi)`
    );
  if (adbRecs.length) {
    reportAdb(adb, matched, wdByDate, wdByName, how, Number(opt('show', 0)), stat.wdTotal);
    const rowRatings = countBy(
      allRows.filter((r) => r.rodden),
      (r) => r.rodden
    );
    console.log(`  dòng sẽ ghi có giờ theo rating : ${fmtCount(rowRatings)}`);
    console.log(
      `  trong đó có khoá T2 (chỉ ${[...KEY_RATINGS].join('/')}): ${allRows.filter((r) => r.key_t2b).length}`
    );
  }
  if (adbRecs.length) {
    console.log(
      `  lượt theo tiêu đề enwiki: ghép được ${stat.titleOk} · tiêu đề có người nhưng ngày KHÔNG trùng khít (bỏ) ${stat.titleDateMiss} · ` +
        `người đã có ở lượt theo năm (bỏ qua) ${stat.titleSeen} · tiêu đề lỗi truy vấn ${titleErr}`
    );
    const noImg = allRows.filter((r) => !r.image_file);
    console.log(
      `  dòng KHÔNG ảnh (image_file để trống): ${noImg.length} — có giờ theo rating: ${fmtCount(
        countBy(
          noImg.filter((r) => r.rodden),
          (r) => r.rodden
        )
      )}`
    );
  }
  if (adbRecs.length && !has('no-lang')) {
    const tong = [...langMap.values()].filter(Boolean).length;
    console.log(
      `  lượt wiki NGÔN NGỮ KHÁC: ${tong} tiêu đề · tìm được người ${langFound.size} · KHÔNG tìm được ${tong - langFound.size} · ` +
        `ghép được (ngày trùng khít) ${stat.langOk} · có người nhưng ngày không trùng (bỏ) ${stat.langDateMiss} · ` +
        `người đã có ở lượt trước (bỏ qua) ${stat.langSeen}`
    );
  }
  if (stat.lang2Titles !== undefined) {
    console.log(
      `  lượt lang2 (redirect/đổi tên): ${stat.lang2Titles} tiêu đề → MediaWiki trả qid ${stat.lang2Qid} · là người sinh ${Y_FROM}–${Y_TO} (SPARQL) ${stat.lang2Persons} · ` +
        `ghép được (ngày trùng khít) ${stat.lang2Ok || 0} · có người nhưng ngày không trùng (bỏ) ${stat.lang2DateMiss || 0} · người trùng qid đã xử lý (bỏ qua) ${stat.lang2Seen || 0} · lỗi ${titleErr}`
    );
  }
  if (has('compare')) {
    if (!SB_URL || !SB_KEY) console.error('--compare cần SUPABASE_URL/KEY');
    else {
      const db = await loadDbState();
      const { mois, gan, khac, chiRating, matGio } = classify(allRows, db);
      const lq = allRows.filter((r) => langQids.has(r.qid));
      console.log(
        `  [lượt wiki ngôn ngữ khác] ${lq.length} dòng: mới ${lq.filter((r) => !db.has(r.qid)).length} · qid ĐÃ có trong celeb_births ${lq.filter((r) => db.has(r.qid)).length} (rating ${fmtCount(countBy(lq, (r) => r.rodden))})`
      );
      const rt = (l) =>
        fmtCount(
          countBy(
            l.filter((r) => r.rodden),
            (r) => r.rodden
          )
        );
      console.log('\n── SO VỚI DB HIỆN TẠI (chỉ đọc) ───────────────────────────');
      console.log(`  dòng DB hiện có                     : ${db.size}`);
      console.log(
        `  dòng MỚI (qid chưa có)              : ${mois.length}  (có giờ ${mois.filter((r) => r.birth_time).length}, không ảnh ${mois.filter((r) => !r.image_file).length})`
      );
      console.log(`     rating của dòng mới có giờ       : ${rt(mois)}`);
      console.log(`  dòng cũ ĐƯỢC THÊM giờ (DB chưa có)   : ${gan.length}  (${rt(gan)})`);
      console.log(`  dòng cũ ĐỔI sang giờ KHÁC            : ${khac.length}  (${rt(khac)})`);
      console.log(
        `  dòng cũ chỉ đổi rodden, cùng giờ     : ${chiRating.length}  (${rt(chiRating)})`
      );
      console.log(
        `  dòng DB có giờ mà bản mới không ghép : ${matGio.length}  → sẽ KHÔNG ghi đè (giữ nguyên dòng DB)`
      );
      const moiGhi = ADB_ONLY ? mois.filter((r) => r.birth_time) : mois;
      console.log(
        `  ${ADB_ONLY ? '[--adb-only] dòng MỚI sẽ ghi (chỉ có giờ ADB)' : 'dòng mới sẽ ghi'} : ${moiGhi.length}`
      );
      console.log(`  tổng kho sau import (không xoá dòng) : ${db.size + moiGhi.length}`);
      for (const r of khac) {
        const o = db.get(r.qid);
        console.log(
          `  ĐỔI GIỜ ${r.qid} "${r.name}" : ${o.birth_time?.slice(0, 5)} (${o.rodden}) → ${r.birth_time} (${r.rodden}) · nguồn ADB · ${r.wiki_url}`
        );
      }
    }
  }
  if (preview.length) {
    console.log('\nMẫu có giờ sinh (kiểm mắt trước khi tin cả mẻ):');
    for (const r of preview) {
      console.log(
        `  ${r.name} · ${r.birth_date} ${r.birth_time} (UTC${r.birth_tz_off >= 0 ? '+' : ''}${r.birth_tz_off / 60}) → chi#${r.gio_idx} · ${r.gender} · ${r.region} · ${r.rodden}`
      );
      console.log(`     T2=${r.key_t2}  T1=${r.key_t1}`);
    }
  }
  if (SQL_OUT) {
    const q = (v) =>
      v === null || v === undefined
        ? 'null'
        : typeof v === 'number'
          ? String(v)
          : `'${String(v).replace(/'/g, "''")}'`;
    const COLS = [
      'qid',
      'name',
      'occupation',
      'country',
      'region',
      'wiki_url',
      'image_file',
      'birth_date',
      'birth_time',
      'birth_tz_off',
      'rodden',
      'gio_idx',
      'gender',
      'key_t1',
      'key_t2b',
      'key_t2',
      'key_t0',
      'fame_score',
      'sitelinks',
    ];
    const body = sqlRows
      .map((r) => '(' + COLS.map((c) => q(r[c] ?? null)).join(',') + ')')
      .join(',\n');
    writeFileSync(
      SQL_OUT,
      `insert into public.celeb_births (${COLS.join(',')}) values\n${body}\non conflict (qid) do update set\n` +
        COLS.filter((c) => c !== 'qid')
          .map((c) => `  ${c} = excluded.${c}`)
          .join(',\n') +
        ';\n'
    );
    console.log(`\nĐã ghi ${SQL_OUT} — ${sqlRows.length} dòng`);
  }

  if (stat.rows === 0) {
    console.error('\n❌ 0 dòng — chưa đo được gì, đừng tin số bên trên.');
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
