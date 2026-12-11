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
import { join } from 'path';
import { createRequire } from 'module';
import { loadAdbFiles, buildAdbIndex, candidateNames, matchAdb } from './lib/adb-match.mjs';
import { adbWikiRef, titlesToQids } from './lib/wd-widen.mjs';
import { gzipSync } from 'zlib';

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
// `--widen`: sau lượt kéo chính, đi NGƯỢC từ hồ sơ ADB còn chưa ghép (link wiki → qid → Wikidata), không bắt ảnh/sitelinks.
const WIDEN = has('widen');
// `--only-adb`: chỉ GHI dòng có giờ ADB. Dòng đã có trong DB chỉ được VÁ cột giờ/khoá (PATCH), dòng chưa có thì chèn
// (ignore-duplicates). Không có cờ này thì giữ hành vi cũ: upsert nguyên cả mẻ.
const ONLY_ADB = has('only-adb');
// `--backup-out <tiền tố>`: ghi giá trị CŨ của các cột sắp bị vá (.jsonl.gz) + danh sách qid sắp chèn, TRƯỚC khi ghi.
const BACKUP_OUT = opt('backup-out', null);
// `--plan-out <file.jsonl>`: ghi tập dòng sẽ ghi (đã dịch nhãn) để xem lại / nạp bằng kênh khác.
const PLAN_OUT = opt('plan-out', null);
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
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;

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

// Phần SPARQL dùng chung cho lượt kéo theo năm (QUERY) và lượt nới theo qid (QUERY_BY_QID): MỘT nguồn, để hai đường
// trả cùng một khuôn dòng — code đọc dòng bên dưới chỉ viết một lần.
const WD_HEAD = `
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
       (GROUP_CONCAT(DISTINCT ?cjk;   separator="|") AS ?cjks) WHERE {`;
const WD_OPTIONALS = `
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

const QUERY = (y, m0 = 1, m1 = 12) =>
  `${WD_HEAD}
  ?p wdt:P31 wd:Q5 ; wdt:P18 ?img ; wikibase:sitelinks ?sl ;
     p:P569/psv:P569 ?node .
  ?node wikibase:timeValue ?dob ; wikibase:timePrecision ?prec .
  FILTER(?prec >= 11) FILTER(?sl >= ${MIN_SITELINKS}) FILTER(YEAR(?dob) = ${y}) FILTER(MONTH(?dob) >= ${m0} && MONTH(?dob) <= ${m1})${WD_OPTIONALS}`;

/** Lượt nới: đọc đúng các qid cho trước. ẢNH KHÔNG BẮT BUỘC, KHÔNG ngưỡng sitelinks — người ADB có giờ đã đủ lý do vào kho. */
const QUERY_BY_QID = (qids) =>
  `${WD_HEAD}
  VALUES ?p { ${qids.map((q) => 'wd:' + q).join(' ')} }
  ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl ; p:P569/psv:P569 ?node .
  ?node wikibase:timeValue ?dob ; wikibase:timePrecision ?prec .
  FILTER(?prec >= 11)
  OPTIONAL { ?p wdt:P18 ?img }${WD_OPTIONALS}`;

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

async function upsert(rows) {
  if (!rows.length) return;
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

const sbHeaders = () => ({
  'Content-Type': 'application/json',
  apikey: SB_KEY,
  Authorization: `Bearer ${SB_KEY}`,
});
const SB_COLS =
  'id,qid,birth_time,birth_tz_off,rodden,gio_idx,gender,key_t1,key_t2b,key_t2,updated_at';

/** Trạng thái HIỆN CÓ của cả bảng (chỉ các cột giờ/khoá) — đọc keyset theo `id`, chỉ GET. */
async function fetchExisting() {
  const out = new Map();
  let last = 0;
  for (;;) {
    const res = await fetch(
      `${SB_URL}/rest/v1/celeb_births?select=${SB_COLS}&order=id.asc&limit=1000&id=gt.${last}`,
      { headers: sbHeaders(), cache: 'no-store' }
    );
    if (!res.ok)
      throw new Error(`đọc celeb_births HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const page = await res.json();
    for (const r of page) out.set(r.qid, r);
    if (page.length < 1000) return out;
    last = page[page.length - 1].id;
    process.stdout.write(`\r  đã đọc ${out.size} dòng hiện có`);
  }
}

const hhmm = (t) => (t ? String(t).slice(0, 5) : null);
const PATCH_COLS = ['birth_time', 'birth_tz_off', 'rodden', 'gio_idx', 'key_t2b', 'key_t2'];

/**
 * Chia tập dòng-có-giờ thành CHÈN (qid chưa có) / VÁ (đã có, cột giờ khác) / GIỮ (đã có, y hệt).
 * Dòng đã có chỉ bị đụng vào CÁC CỘT GIỜ + KHOÁ T2 (+ `gender` khi dòng cũ chưa có) — tên, ảnh, nghề, điểm… giữ nguyên.
 * Khoá T2 dựng trên `key_t1` CỦA CHÍNH DÒNG ĐÓ (không phải bản vừa tính lại) để dòng luôn nhất quán với nó;
 * `key_t1` lệch bản mới thì đếm riêng (`t1Lech`) để biết engine/bảng âm lịch đã đổi.
 */
function planAgainst(existing, writeSet) {
  const plan = { insert: [], patch: [], same: 0, t1Lech: 0, lost: [] };
  const inSet = new Set();
  for (const row of writeSet) {
    inSet.add(row.qid);
    const db = existing.get(row.qid);
    if (!db) {
      plan.insert.push(row);
      continue;
    }
    if (db.key_t1 !== row.key_t1) plan.t1Lech++;
    const gender = row.gender ?? db.gender;
    const t2b = KEY_RATINGS.has(row.rodden) ? `${db.key_t1}|h${row.gio_idx}` : null;
    const want = {
      birth_time: row.birth_time,
      birth_tz_off: row.birth_tz_off,
      rodden: row.rodden,
      gio_idx: row.gio_idx,
      key_t2b: t2b,
      key_t2: t2b && gender ? `${t2b}|${gender}` : null,
    };
    const cur = { ...db, birth_time: hhmm(db.birth_time) };
    const patch = {};
    for (const c of PATCH_COLS) if (want[c] !== cur[c]) patch[c] = want[c];
    if (row.gender && row.gender !== db.gender) patch.gender = row.gender;
    if (!Object.keys(patch).length) plan.same++;
    else
      plan.patch.push({
        qid: row.qid,
        db,
        patch,
        kind: db.birth_time ? 'change' : 'gain',
        rodden: row.rodden,
      });
  }
  // Dòng DB đang có giờ mà lượt này KHÔNG ghép được nữa — không đụng, chỉ báo (dấu hiệu hồi quy ghép).
  for (const db of existing.values()) if (db.birth_time && !inSet.has(db.qid)) plan.lost.push(db);
  return plan;
}

function reportPlan(plan) {
  const byRating = (list, f = (x) => x.rodden) => fmtCount(countBy(list, f));
  const gain = plan.patch.filter((x) => x.kind === 'gain');
  const change = plan.patch.filter((x) => x.kind === 'change');
  console.log('\n── KẾ HOẠCH GHI DB (so với bảng hiện có) ───────────────────');
  console.log(
    `  CHÈN dòng mới            ${String(plan.insert.length).padStart(6)}  (${byRating(plan.insert)})`
  );
  console.log(`  VÁ: dòng chưa có giờ     ${String(gain.length).padStart(6)}  (${byRating(gain)})`);
  console.log(
    `  VÁ: dòng ĐÃ có giờ, đổi ${String(change.length).padStart(6)}  (${byRating(change)})`
  );
  console.log(`  GIỮ nguyên (đã y hệt)    ${String(plan.same).padStart(6)}`);
  console.log(
    `  dòng DB có giờ mà lượt này không ghép (không đụng): ${plan.lost.length}  (${byRating(plan.lost)})`
  );
  console.log(`  key_t1 của DB lệch bản vừa tính: ${plan.t1Lech} dòng`);
  const sample = change.slice(0, 5);
  if (sample.length) {
    console.log('  mẫu dòng ĐÃ có giờ bị đổi:');
    for (const x of sample) {
      const o = PATCH_COLS.map(
        (c) => `${c}:${c === 'birth_time' ? hhmm(x.db[c]) : x.db[c]}→${x.patch[c] ?? '='}`
      );
      console.log(`    ${x.qid} ${o.join(' ')}`);
    }
  }
}

/** Bản sao LƯU giá trị cũ của các cột sắp bị vá + danh sách qid sắp chèn — TRƯỚC khi ghi, để khôi phục được. */
function writeBackup(plan, prefix) {
  const lines = plan.patch.map((x) =>
    JSON.stringify({
      id: x.db.id,
      qid: x.qid,
      old: Object.fromEntries(
        [...PATCH_COLS, 'gender', 'updated_at'].map((c) => [c, x.db[c] ?? null])
      ),
    })
  );
  writeFileSync(`${prefix}-patched.jsonl.gz`, gzipSync(lines.join('\n') + '\n'));
  writeFileSync(`${prefix}-inserted-qids.txt`, plan.insert.map((r) => r.qid).join('\n') + '\n');
  console.log(
    `  bản sao: ${prefix}-patched.jsonl.gz (${lines.length} dòng) · ${prefix}-inserted-qids.txt (${plan.insert.length} qid)`
  );
}

async function applyPlan(plan) {
  let ins = 0,
    pat = 0,
    err = 0;
  for (let i = 0; i < plan.insert.length; i += 500) {
    const mieng = plan.insert.slice(i, i + 500);
    // ignore-duplicates: qid đã lọt vào giữa chừng thì BỎ QUA, không đè.
    const res = await fetch(`${SB_URL}/rest/v1/celeb_births?on_conflict=qid`, {
      method: 'POST',
      headers: { ...sbHeaders(), Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(mieng),
    });
    if (res.ok) ins += mieng.length;
    else {
      err++;
      console.error(
        `\n  chèn ${i}-${i + mieng.length}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`
      );
      if (err > 5) throw new Error('quá nhiều lỗi chèn — DỪNG');
    }
    process.stdout.write(`\r  chèn ${Math.min(i + 500, plan.insert.length)}/${plan.insert.length}`);
  }
  const now = new Date().toISOString();
  let next = 0;
  const worker = async () => {
    while (next < plan.patch.length) {
      const x = plan.patch[next++];
      const res = await fetch(
        `${SB_URL}/rest/v1/celeb_births?qid=eq.${encodeURIComponent(x.qid)}`,
        {
          method: 'PATCH',
          headers: { ...sbHeaders(), Prefer: 'return=minimal' },
          body: JSON.stringify({ ...x.patch, updated_at: now }),
        }
      );
      if (res.ok) pat++;
      else {
        err++;
        if (err <= 5)
          console.error(`\n  vá ${x.qid}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
        if (err > 20) throw new Error('quá nhiều lỗi vá — DỪNG');
      }
      if (pat % 500 === 0) process.stdout.write(`\r  vá ${pat}/${plan.patch.length}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(
    `\n✅ Ghi xong: chèn ${ins}/${plan.insert.length} · vá ${pat}/${plan.patch.length} · lỗi ${err}`
  );
  return { ins, pat, err };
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
 * Các trường GIỜ của một dòng từ hồ sơ ADB đã ghép. Khoá T2/T2b CHỈ cho rating tin cậy (KEY_RATINGS); B/C/DD/X giữ
 * giờ để tra cứu nhưng khoá = null. `key_t1` truyền vào để khoá T2 luôn có tiền tố ĐÚNG của dòng đó.
 */
function timeFields(hit, D, M, Y, keyT1, gender) {
  const [hh, mi] = hit.hhmm.split(':').map(Number);
  // Quy về giờ VN bằng ĐÚNG hàm form người dùng chạy
  const vn = VnTz.toVnHour(hh, mi || 0, hit.off, D, M, Y);
  const gioIdx = VnTz.hourMinToGioIdx(vn.h, vn.m);
  const t2b = KEY_RATINGS.has(hit.rodden) ? `${keyT1}|h${gioIdx}` : null;
  return {
    birth_time: hit.hhmm,
    birth_tz_off: hit.off,
    rodden: hit.rodden,
    gio_idx: gioIdx,
    key_t2b: t2b,
    key_t2: t2b && gender ? `${t2b}|${gender}` : null,
  };
}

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
    `  tầng ghép: khoá-tên ${how.key} · tập-con-tên ${how.subset} · link bài (nới) ${how.link} · nhập nhằng (bỏ) ${how.amb} · ` +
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
  const allRows = [];
  const stat = { rows: 0, withTime: 0, outOfRange: 0, blocked: 0, vi: 0, asia: 0, wdTotal: 0 };
  const preview = [];
  const wdByDate = new Map(); // iso → [candidateNames] — TOÀN BỘ người Wikidata, kể cả bị chặn/ngoài tầm
  const wdByName = new Map(); // khoá tên → [iso…] — chỉ để chẩn đoán lý do không ghép được
  const matched = new Map(); // hồ sơ ADB → số người Wikidata đã nhận giờ của nó
  const how = { key: 0, subset: 0, link: 0, amb: 0 };
  if (WD_CACHE) mkdirSync(WD_CACHE, { recursive: true });
  const rowByQid = new Map(); // qid → dòng đã dựng ở lượt chính (để lượt nới vá giờ vào đúng dòng đó, khỏi nhân đôi)

  /**
   * Một dòng Wikidata → một dòng `celeb_births` (hoặc null: nghề chặn / ngoài tầm âm lịch).
   * `forceHit` = hồ sơ ADB đã ghép sẵn bằng LINK bài (lượt nới) — bỏ qua ghép tên.
   * `extra` = người ngoài lượt kéo chính (không tính vào số "Wikidata … người" của bảng ghép).
   */
  const processBinding = (r, qid, forceHit, extra = false) => {
    const iso = r.dob.value.slice(0, 10);
    const [Y, M, D] = iso.split('-').map(Number);
    const cand = candidateNames([r.viTitle?.value, r.enTitle?.value, r.enLabel?.value]);
    (wdByDate.get(iso) || wdByDate.set(iso, []).get(iso)).push(cand);
    for (const k of cand.keys) (wdByName.get(k) || wdByName.set(k, []).get(k)).push(iso);
    if (!extra) stat.wdTotal++;

    const occs = (r.occs?.value || '')
      .split('|')
      .filter(Boolean)
      .map((u) => u.split('/').pop());
    if (occs.some((o) => BLOCK_OCC.has(o))) {
      stat.blocked++;
      return null;
    }

    const ctries = (r.ctries?.value || '')
      .split('|')
      .filter(Boolean)
      .map((u) => u.split('/').pop());
    const gq = r.gender?.value?.split('/').pop();
    const gender = gq === 'Q6581097' ? 'nam' : gq === 'Q6581072' ? 'nu' : null;

    // Giờ sinh từ ADB — ghép bằng (ngày sinh trùng khít + tên, MỌI biến thể hai phía) — xem lib/adb-match.mjs
    const name = r.viTitle?.value || r.enTitle?.value || qid;
    const m = forceHit ? { rec: forceHit, how: 'link' } : matchAdb(adb, iso, cand);
    if (m?.amb) how.amb++;
    const hit = m?.rec || null;
    if (hit) {
      how[m.how]++;
      matched.set(hit, (matched.get(hit) || 0) + 1);
    }

    // Khoá an sao gốc (T1/T0); T2/T2b gắn sau bằng `timeFields` — chỉ AA/A.
    const k = keys(D, M, Y, null, null);
    if (!k) {
      stat.outOfRange++;
      return null;
    }
    const tf = hit ? timeFields(hit, D, M, Y, k.key_t1, gender) : null;
    if (hit) stat.withTime++;

    const region = regionOf(ctries);
    const hasVi = !!r.viTitle?.value;
    const cjk = (r.cjks?.value || '').split('|').filter(Boolean).length;
    if (hasVi) stat.vi++;
    if (region === 'asia') stat.asia++;

    // Điểm nổi tiếng THEO THỊ TRƯỜNG VIỆT. Có bài viwiki là tín hiệu mạnh
    // nhất và đắt hơn hẳn tổng số sitelink — người Việt biết mới là điều
    // feature này cần, không phải nổi tiếng toàn cầu.
    const sl = Number(r.sl.value);
    const fame = (hasVi ? 40 : 0) + cjk * 6 + Math.min(sl, 120) * 0.5 + (region === 'asia' ? 8 : 0);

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
          : null,
      // Lượt nới không bắt ảnh ⇒ có thể null (trang đọc `celeb_births` đã chịu được: avatar chữ cái).
      image_file: r.img?.value
        ? decodeURIComponent(r.img.value.split('Special:FilePath/').pop())
        : null,
      birth_date: iso,
      birth_time: null,
      birth_tz_off: null,
      rodden: null,
      gio_idx: null,
      gender,
      ...k,
      ...(tf || {}),
      fame_score: Number(fame.toFixed(2)),
      sitelinks: sl,
      updated_at: new Date().toISOString(),
    };
    needLabel.add(row.occupation);
    needLabel.add(row.country);
    if (preview.length < 6 && hit) preview.push(row);
    rowByQid.set(qid, row);
    stat.rows++;
    return row;
  };

  for (let y = Y_FROM; y <= Y_TO; y++) {
    let bind;
    const cacheFile = WD_CACHE && join(WD_CACHE, `${y}.json`);
    try {
      if (cacheFile && existsSync(cacheFile)) bind = JSON.parse(readFileSync(cacheFile, 'utf-8'));
      else {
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
    const seenQid = new Set();
    for (const r of bind) {
      const qid = r.p.value.split('/').pop();
      if (seenQid.has(qid)) continue;
      seenQid.add(qid);
      const row = processBinding(r, qid, null);
      if (row) batch.push(row);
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

  // ── LƯỢT NỚI: đi ngược từ hồ sơ ADB còn chưa ghép ─────────────────────────
  // Link bài ADB → qid (API của wiki bài, qua redirect) → đọc đúng các qid đó, KHÔNG bắt ảnh/sitelinks. Ghép bằng LINK
  // + ngày sinh Wikidata trùng khít ngày ADB (không so tên). Người đã có dòng ở lượt chính (ghép tên hụt) thì được VÁ
  // giờ vào đúng dòng đó; người chưa có thì thêm dòng mới.
  const wid = {};
  if (WIDEN) {
    if (!adbRecs.length) throw new Error('--widen cần --adb');
    const inRange = (r) => Number(r.iso.slice(0, 4)) >= Y_FROM && Number(r.iso.slice(0, 4)) <= Y_TO;
    const todo = adbRecs.filter((r) => inRange(r) && !matched.has(r));
    const withRef = [];
    for (const r of todo) {
      const ref = adbWikiRef(r.wikiEn);
      if (ref) withRef.push({ ...ref, rec: r });
    }
    Object.assign(wid, { todo: todo.length, withRef: withRef.length });
    console.log(
      `\n── LƯỢT NỚI: ${todo.length} hồ sơ ADB chưa ghép, ${withRef.length} có link bài Wikipedia`
    );

    const cacheJson = (name, make) => {
      const f = WD_CACHE && join(WD_CACHE, name);
      return { f, data: f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf-8')) : make() };
    };
    // 1) tiêu đề → qid (cache cả kết quả "không có qid" để chạy lại khỏi hỏi lại)
    const qc = cacheJson('widen-qids.json', () => ({}));
    const { failed } = await titlesToQids(withRef, {
      ua: UA,
      sleep,
      cache: qc.data,
      save: () => qc.f && writeFileSync(qc.f, JSON.stringify(qc.data)),
      onProgress: (d, t) => process.stdout.write(`\r  tiêu đề → qid: ${d}/${t}`),
    });
    wid.titleErr = failed;
    if (failed)
      console.error(`\n  ⚠️ ${failed} tiêu đề CHƯA hỏi được (API lỗi) — chạy lại để hỏi nốt`);
    const qidOf = (x) => qc.data[`${x.lang}:${x.title}`];
    const recsByQid = new Map();
    for (const x of withRef) {
      const q = qidOf(x);
      if (q) (recsByQid.get(q) || recsByQid.set(q, []).get(q)).push(x.rec);
    }
    wid.hasQid = [...recsByQid.values()].reduce((n, l) => n + l.length, 0);
    console.log(`\n  có qid: ${wid.hasQid} hồ sơ / ${recsByQid.size} qid`);

    // 2) SPARQL theo qid
    const wc = cacheJson('widen-wd.json', () => ({}));
    const needQ = [...recsByQid.keys()].filter((q) => !(q in wc.data));
    for (let i = 0; i < needQ.length; i += 100) {
      const chunk = needQ.slice(i, i + 100);
      try {
        const b = await sparql(QUERY_BY_QID(chunk));
        const per = Object.fromEntries(chunk.map((q) => [q, []]));
        for (const r of b)
          per[r.p.value.split('/').pop()]?.push(
            Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { value: v.value }]))
          );
        Object.assign(wc.data, per);
        if (wc.f) writeFileSync(wc.f, JSON.stringify(wc.data));
      } catch (e) {
        console.error(`\n  SPARQL qid ${i}-${i + chunk.length}: ${e.message.slice(0, 80)}`);
        wid.sparqlErr = (wid.sparqlErr || 0) + 1;
      }
      process.stdout.write(
        `\r  Wikidata theo qid: ${Math.min(i + 300, needQ.length)}/${needQ.length}`
      );
      await sleep(500);
    }

    // 3) ghép bằng link + ngày
    Object.assign(wid, {
      noRow: 0,
      dobLech: 0,
      dobLech1: 0,
      ambiguous: 0,
      vaGio: 0,
      daCoGio: 0,
      them: 0,
      roi: 0,
    });
    const added = [];
    for (const [qid, recs] of recsByQid) {
      if (!(qid in wc.data)) {
        wid.sparqlMiss = (wid.sparqlMiss || 0) + recs.length; // lô SPARQL lỗi — CHƯA hỏi được, khác "không có dòng"
        continue;
      }
      const binds = wc.data[qid];
      if (!binds.length) {
        wid.noRow += recs.length; // không phải người / không có ngày sinh chính xác tới ngày
        continue;
      }
      const dobs = new Set(binds.map((b) => b.dob.value.slice(0, 10)));
      for (const rec of recs) {
        if (!dobs.has(rec.iso)) {
          wid.dobLech++;
          if ([-1, 1].some((d) => dobs.has(shiftIso(rec.iso, d)))) wid.dobLech1++;
        }
      }
      const okRecs = recs.filter((rec) => dobs.has(rec.iso));
      if (!okRecs.length) continue;
      if (new Set(okRecs.map((r) => r.iso)).size !== 1 || okRecs.length > 1) {
        wid.ambiguous += okRecs.length; // 2 hồ sơ ADB cùng trỏ MỘT qid cùng ngày — không đoán
        continue;
      }
      const rec = okRecs[0];
      const b = binds.find((x) => x.dob.value.slice(0, 10) === rec.iso);
      const ex = rowByQid.get(qid);
      if (ex) {
        if (ex.rodden) {
          wid.daCoGio++;
          continue;
        }
        const [Y, M, D] = rec.iso.split('-').map(Number);
        Object.assign(ex, timeFields(rec, D, M, Y, ex.key_t1, ex.gender));
        matched.set(rec, (matched.get(rec) || 0) + 1);
        how.link++;
        stat.withTime++;
        wid.vaGio++;
        continue;
      }
      const row = processBinding(b, qid, rec, true);
      if (row) {
        allRows.push(row);
        added.push(row);
        wid.them++;
      } else wid.roi++; // nghề chặn / ngoài tầm âm lịch
    }
    console.log(
      `\n  funnel: hồ sơ có link ${wid.withRef} → có qid ${wid.hasQid} → trùng NGÀY sinh ADB ` +
        `${wid.vaGio + wid.daCoGio + wid.them + wid.roi + wid.ambiguous} → nhận ${wid.vaGio + wid.them}`
    );
    console.log(
      `  rớt: không có dòng Wikidata (không phải người/không ngày chính xác) ${wid.noRow} · ngày lệch ${wid.dobLech} ` +
        `(trong đó ±1 ngày ${wid.dobLech1}) · 2 hồ sơ ADB cùng qid ${wid.ambiguous} · nghề chặn/ngoài tầm ${wid.roi}`
    );
    if (wid.titleErr || wid.sparqlMiss || wid.sparqlErr)
      console.error(
        `  ⚠️ CHƯA hỏi được (chạy lại để hỏi nốt, bảng số đang THIẾU): tiêu đề ${wid.titleErr || 0} · ` +
          `hồ sơ thuộc lô SPARQL lỗi ${wid.sparqlMiss || 0}`
      );
    console.log(
      `  nhận: THÊM dòng mới ${wid.them} (${fmtCount(countBy(added, (r) => r.rodden))}; không ảnh ` +
        `${added.filter((r) => !r.image_file).length}) · VÁ giờ vào dòng lượt chính ${wid.vaGio} · đã có giờ sẵn ${wid.daCoGio}`
    );
  }

  const labels = await resolveLabels(needLabel);
  for (const r of allRows) {
    r.occupation = labels.get(r.occupation) || null;
    r.country = labels.get(r.country) || null;
  }
  console.log(`\n\nDịch nhãn: ${labels.size}/${needLabel.size} Q-id ra chữ đọc được`);

  // Tập sẽ GHI. Có --only-adb thì chỉ dòng có giờ ADB (kho chỉ thêm người có giờ), và đi đường CHÈN/VÁ riêng.
  const writeSet = ONLY_ADB ? allRows.filter((r) => r.rodden) : allRows;
  if (PLAN_OUT) {
    writeFileSync(PLAN_OUT, writeSet.map((r) => JSON.stringify(r)).join('\n') + '\n');
    console.log(`Đã ghi tập dòng sẽ ghi → ${PLAN_OUT} (${writeSet.length} dòng)`);
  }
  let plan = null;
  if (ONLY_ADB) {
    if (SB_URL && SB_KEY) {
      console.log('Đọc trạng thái bảng hiện có (chỉ GET)...');
      plan = planAgainst(await fetchExisting(), writeSet);
      console.log('');
      reportPlan(plan);
      if (BACKUP_OUT) writeBackup(plan, BACKUP_OUT);
    } else
      console.log(
        '\n(thiếu SUPABASE_URL/SUPABASE_SERVICE_KEY: không đối chiếu được với bảng hiện có)'
      );
  }
  if (!DRY && !SQL_OUT && ONLY_ADB) {
    if (!plan) throw new Error('--only-adb cần đọc được bảng hiện có để ghi');
    await applyPlan(plan);
  } else if (!DRY && !SQL_OUT) {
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
