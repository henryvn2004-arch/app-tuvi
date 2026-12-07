#!/usr/bin/env node
/**
 * Kéo ảnh người nổi tiếng từ Wikimedia Commons về Supabase Storage.
 *
 *   Commons Special:FilePath?width=240  → byte ảnh (Wikimedia tự resize)
 *   Commons API extmetadata             → tác giả + license (ghi công CC BY-SA)
 *   Supabase Storage bucket celeb-photos → nơi ở mới
 *   celeb_births.image_url               → URL công khai, API ưu tiên dùng
 *
 * Dùng:
 *   node scripts/sync-celeb-photos.mjs --dry                 # đếm việc, KHÔNG tải
 *   node scripts/sync-celeb-photos.mjs --limit 2000          # một mẻ
 *   node scripts/sync-celeb-photos.mjs                       # tới khi hết (trần WARM_PER_KEY)
 *   node scripts/sync-celeb-photos.mjs --all                 # BỎ trần WARM_PER_KEY: cả kho
 *   --phut N: dừng sạch sau N phút (workflow Actions dùng 50).
 *   Chạy lại sau khi ngắt: chỉ làm dòng `image_url is null` nên tự nối tiếp.
 *   Nhật ký tiến độ: --log <file> (mặc định thư mục tạm), ghi mỗi 1.000 ảnh.
 *
 * ── VÌ SAO KHÔNG TỰ RESIZE ──────────────────────────────────
 * `Special:FilePath?width=240` đã trả về đúng bản thumb 240px do Wikimedia
 * render. Tự tải bản gốc rồi resize là kéo về gấp 20–50 lần byte, thêm một
 * dependency ảnh nặng, để ra một kết quả không tốt hơn.
 *
 * ── VÌ SAO CÓ TRẦN `WARM_PER_KEY` ───────────────────────────
 * API lấy 15 dòng đầu theo `fame_score` cho tầng T1 rồi mới xếp lại theo châu
 * lục — tập ỨNG VIÊN của mỗi khoá đúng bằng 15 dòng đó. Kéo cả 15 là tốn ~2×
 * cho phần gần như không bao giờ lên hình. Script kéo `WARM_PER_KEY` (8) dòng
 * đầu mỗi khoá và **IN RA đúng số dòng nó bỏ lại** — trần im lặng thì đọc
 * thành "đã phủ hết", mà không phải. Phần bỏ lại vẫn chạy được: rơi về Commons.
 *
 * ── LỊCH SỰ VỚI WIKIMEDIA ───────────────────────────────────
 * Một luồng, có nghỉ giữa các request, User-Agent nêu rõ liên hệ — đúng điều
 * Wikimedia yêu cầu. Đây là lý do script chạy được nhiều mẻ thay vì một phát:
 * chạy nhanh hơn không phải là mục tiêu.
 *
 * ── THẤT BẠI PHẢI ĐƯỢC GHI LẠI ──────────────────────────────
 * File Commons bị gỡ/đổi tên là chuyện thường. Ghi vào `image_sync_err` để lượt
 * sau bỏ qua — không ghi thì mỗi lượt chạy lại húc vào đúng những file đã hỏng
 * và không bao giờ tiến được.
 */
if (process.env.HTTPS_PROXY && process.env.NODE_USE_ENV_PROXY !== '1') {
  // ⚠️ `fetch` của Node KHÔNG tự đi qua proxy (curl thì có), mà hai biến dưới
  // đọc lúc KHỞI ĐỘNG ⇒ phải spawn lại chính mình, không set được tại chỗ.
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

import { readFileSync, appendFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const ROOT = new URL('..', import.meta.url).pathname;
const argv = process.argv.slice(2);
const has = (f) => argv.includes('--' + f);
const opt = (k, d) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 ? argv[i + 1] : d;
};

const DRY = has('dry');
const LIMIT = Number(opt('limit', 0)) || Infinity;
const SLEEP_MS = Number(opt('sleep', 1000)); // nhịp nền; tự hạ khi gặp 429
const PHUT = Number(opt('phut', 0)) || Infinity; // dừng SẠCH sau chừng này phút; lần sau chạy tiếp
const DEADLINE = Date.now() + PHUT * 60000;
const BATCH = 50; // số file/request metadata (giới hạn API của Commons)
const RETRY_ERR = has('retry-err'); // thử lại cả những dòng đã hỏng lần trước
const ALL = has('all'); // bỏ trần WARM_PER_KEY
const LOG_FILE = opt('log', join(tmpdir(), 'celeb-photos-sync.log'));
const UA = 'tuviminhbao.com celeb-photos sync (https://tuviminhbao.com)';
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;

// ── Chuỗi rơi + URL Commons: CÙNG module mà API đang chạy ────
// Chép sang đây là hai bản trôi khỏi nhau, mà triệu chứng của "trôi" giống hệt
// triệu chứng của "chưa đồng bộ": thẻ vẫn hiện, chỉ là hiện avatar chữ.
const _m = { exports: {} };
new Function(
  'module',
  'exports',
  readFileSync(join(ROOT, 'public/tools-shared/celeb-photo.js'), 'utf-8')
)(_m, _m.exports);
const CP = _m.exports;
const PER_KEY = ALL ? Infinity : Number(opt('per-key', CP.WARM_PER_KEY));

if (!SB_URL || !SB_KEY) {
  console.error('❌ Thiếu SUPABASE_URL / SUPABASE_SERVICE_KEY.');
  console.error('   Container phiên Claude Code không có key này (env nằm ở Vercel).');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stats = { n429: 0, n503: 0, netErr: 0, bytes: 0, waitMs: 0 };
let pace = SLEEP_MS; // nghỉ giữa hai ảnh — nhân đôi khi 429, giảm dần khi yên
let calm = 0;
/** Lỗi TẠM của Wikimedia (429/503/mạng) — KHÔNG phải lỗi file, không ghi image_sync_err. */
class TamLoi extends Error {}

/**
 * fetch tới Wikimedia, lùi luỹ thừa khi 429/503 (tôn trọng Retry-After).
 * Hết lượt thử vẫn tạm lỗi ⇒ ném TamLoi: dòng đó để nguyên, lượt sau làm lại.
 */
async function wfetch(url, tries = 8, init = {}) {
  for (let a = 0; a < tries; a++) {
    let res;
    try {
      res = await fetch(url, {
        ...init,
        headers: { 'User-Agent': UA, ...(init.headers || {}) },
        redirect: 'follow',
      });
    } catch (e) {
      stats.netErr++;
      res = null;
    }
    if (res && res.status !== 429 && res.status !== 503) {
      if (++calm >= 50) {
        calm = 0;
        pace = Math.max(SLEEP_MS, Math.round(pace * 0.8));
      }
      return res;
    }
    calm = 0;
    pace = Math.min(pace * 2, 30000);
    if (res) res.status === 429 ? stats.n429++ : stats.n503++;
    const ra = res ? Number(res.headers.get('retry-after')) : NaN;
    const wait = Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 2000 * 2 ** a, 5 * 60 * 1000);
    stats.waitMs += wait;
    console.error(
      `  ⏳ ${res ? res.status : 'mạng'} lần ${a + 1}, chờ ${Math.round(wait / 1000)}s: ${url.slice(0, 90)}`
    );
    await sleep(wait);
  }
  throw new TamLoi('wikimedia tạm lỗi (429/503/mạng) — hết lượt thử');
}

/** GET Supabase REST. `no-store` là luật repo — Next bọc fetch toàn cục. */
async function sbGet(path) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`supabase GET ${res.status}: ${await res.text()}`);
  return res.json();
}

async function sbPatch(qid, patch) {
  const res = await fetch(`${SB_URL}/rest/v1/celeb_births?qid=eq.${encodeURIComponent(qid)}`, {
    method: 'PATCH',
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`supabase PATCH ${res.status}: ${await res.text()}`);
}

async function sbUpload(key, buf, mime) {
  const res = await fetch(`${SB_URL}/storage/v1/object/${CP.BUCKET}/${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      'Content-Type': mime,
      // Ghi đè bản cũ thay vì 409 — script phải chạy lại được nhiều lần.
      'x-upsert': 'true',
    },
    body: buf,
  });
  if (!res.ok) throw new Error(`storage ${res.status}: ${await res.text()}`);
}

const chu = (v) =>
  v?.value
    ? String(v.value)
        .replace(/<[^>]*>/g, '') // extmetadata trả HTML — lột thẻ, giữ chữ
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300) || null
    : null;

/**
 * Metadata cho cả mẻ (≤50 file/request): `thumburl` (cỡ chuẩn, đã cache phía
 * Wikimedia) + tác giả + license — CC BY-SA bắt buộc ghi công khi mình TỰ phân
 * phối. Trả Map qid → { thumb, credit, license } hoặc null nếu file không còn.
 */
async function layMeta(rows) {
  const tieuDe = new Map(
    rows.map((r) => [r.qid, 'File:' + String(r.image_file).replace(/ /g, '_')])
  );
  const body = new URLSearchParams({
    action: 'query',
    format: 'json',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(CP.THUMB_W),
    iiextmetadatafilter: 'Artist|LicenseShortName|Credit',
    titles: [...tieuDe.values()].join('|'),
  });
  const res = await wfetch('https://commons.wikimedia.org/w/api.php', 8, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) throw new TamLoi(`commons api ${res.status}`);
  const q = (await res.json())?.query || {};
  const chuyen = new Map();
  for (const x of [...(q.normalized || []), ...(q.redirects || [])]) chuyen.set(x.from, x.to);
  const theoTen = new Map(Object.values(q.pages || {}).map((p) => [p.title, p]));
  const out = new Map();
  for (const [qid, t] of tieuDe) {
    let k = t;
    for (let n = 0; n < 4 && chuyen.has(k); n++) k = chuyen.get(k);
    const info = theoTen.get(k)?.imageinfo?.[0];
    const thumb = info?.thumburl || info?.url;
    if (!thumb) {
      out.set(qid, null);
      continue;
    }
    const m = info.extmetadata || {};
    out.set(qid, {
      thumb,
      credit: chu(m.Artist) || chu(m.Credit),
      license: chu(m.LicenseShortName),
    });
  }
  return out;
}

const EXT_THEO_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

async function main() {
  console.log(
    `Bucket ${CP.BUCKET} · thumb ${CP.THUMB_W}px · ${PER_KEY} ảnh/khoá T1` + (DRY ? ' · DRY' : '')
  );

  // ── Sổ việc ───────────────────────────────────────────────
  // Lấy theo ĐÚNG thứ tự API dùng cho tầng T1 (`fame_score` giảm dần) rồi tự
  // cắt `PER_KEY` mỗi khoá — nếu xếp kiểu khác thì kéo về nhầm ảnh, mà triệu
  // chứng vẫn là "thẻ hiện avatar chữ", không phân biệt được với chưa đồng bộ.
  // Đọc THEO TRANG (keyset theo qid): PostgREST cắt ở max-rows (thường 1000), một
  // lần `limit=100000` âm thầm chỉ trả 1 trang. Xếp lại theo fame_score ở dưới.
  const cot = 'qid,name,key_t1,fame_score,image_file,image_sync_err';
  const loc =
    'celeb_births?blocked=is.false&image_file=not.is.null&image_url=is.null' +
    (RETRY_ERR ? '' : '&image_sync_err=is.null') +
    `&select=${cot}&order=qid.asc&limit=1000`;
  const tatCa = [];
  let last = null;
  for (;;) {
    const trang = await sbGet(loc + (last ? `&qid=gt.${encodeURIComponent(last)}` : ''));
    if (!trang.length) break;
    tatCa.push(...trang);
    last = trang[trang.length - 1].qid;
    if (tatCa.length % 20000 < trang.length) console.log(`  đọc sổ: ${tatCa.length}...`);
  }
  // Đúng thứ tự API dùng cho tầng T1: key_t1 tăng, fame_score.desc giảm dần.
  tatCa.sort(
    (x, y) =>
      (x.key_t1 < y.key_t1 ? -1 : x.key_t1 > y.key_t1 ? 1 : 0) ||
      (y.fame_score ?? -Infinity) - (x.fame_score ?? -Infinity)
  );

  const demKhoa = new Map();
  const viec = [];
  let boLai = 0;
  for (const r of tatCa) {
    const n = demKhoa.get(r.key_t1) || 0;
    if (n >= PER_KEY) {
      boLai++;
      continue;
    }
    demKhoa.set(r.key_t1, n + 1);
    viec.push(r);
  }

  console.log(
    `Chưa đồng bộ: ${tatCa.length} dòng / ${demKhoa.size} khoá T1` +
      ` → làm ${viec.length}, BỎ LẠI ${boLai}` +
      (ALL ? ' (--all: không trần)' : ` (hạng > ${PER_KEY} trong khoá, vẫn hotlink Commons)`)
  );
  const lam = viec.slice(0, LIMIT === Infinity ? undefined : LIMIT);
  if (LIMIT !== Infinity && viec.length > lam.length) {
    console.log(
      `--limit ${LIMIT} ⇒ mẻ này ${lam.length}, còn ${viec.length - lam.length} cho mẻ sau.`
    );
  }
  if (DRY) {
    console.log('\nDRY — 5 dòng đầu:');
    for (const r of lam.slice(0, 5)) {
      console.log(
        `  ${r.qid.padEnd(10)} ${String(r.name).slice(0, 28).padEnd(30)} ${CP.commonsThumb(r.image_file)}`
      );
    }
    // ~20KB/ảnh đo trên thumb 240px của Commons.
    console.log(`\nƯớc dung lượng nếu chạy hết: ${((viec.length * 20) / 1024).toFixed(1)} MB`);
    return;
  }

  let ok = 0,
    hong = 0,
    tam = 0;
  const loi = {};
  const t0 = Date.now();
  const ghiLog = (m) => {
    console.log(m);
    try {
      appendFileSync(LOG_FILE, `${new Date().toISOString()} ${m}\n`);
    } catch (e) {
      console.error('  ⚠️ không ghi được nhật ký:', e.message);
    }
  };
  let i = 0; // số dòng đã xử lý (kể cả tạm bỏ)
  let dungSom = false;
  for (let off = 0; off < lam.length && !dungSom; off += BATCH) {
    if (Date.now() > DEADLINE) {
      dungSom = true;
      break;
    }
    const lo = lam.slice(off, off + BATCH);
    let meta;
    try {
      meta = await layMeta(lo);
    } catch (e) {
      // Metadata mẻ này tạm hỏng: để nguyên cả mẻ, lượt sau làm lại.
      tam += lo.length;
      i += lo.length;
      console.error(`  ⚠️ tạm bỏ mẻ ${off}: ${String(e.message).slice(0, 120)}`);
      continue;
    }
    for (const r of lo) {
      if (Date.now() > DEADLINE) {
        dungSom = true;
        break;
      }
      i++;
      try {
        const m = meta.get(r.qid);
        if (!m) throw new Error('file không còn trên Commons');
        const res = await wfetch(m.thumb);
        if (!res.ok) throw new Error(`commons ${res.status}`);
        const mime = (res.headers.get('content-type') || '').split(';')[0].trim();
        const ext = EXT_THEO_MIME[mime];
        // Không đoán đuôi file: mime lạ nghĩa là Commons trả về thứ không phải
        // ảnh (trang lỗi, HTML). Đoán bừa là nhét rác vào bucket.
        if (!ext) throw new Error(`mime lạ: ${mime || '(rỗng)'}`);
        const buf = Buffer.from(await res.arrayBuffer());
        stats.bytes += buf.length;
        if (buf.length < 100) throw new Error(`ảnh rỗng (${buf.length}B)`);

        const key = CP.storageKey(r.qid, ext);
        await sbUpload(key, buf, mime);
        await sbPatch(r.qid, {
          image_url: CP.storageUrl(SB_URL, key),
          image_credit: m.credit,
          image_license: m.license,
          image_synced_at: new Date().toISOString(),
          image_sync_err: null,
        });
        ok++;
      } catch (e) {
        if (e instanceof TamLoi || /^storage |^supabase /.test(e.message)) {
          // Lỗi tạm (Wikimedia nghẽn, hạ tầng của mình): KHÔNG đổ lên file.
          tam++;
          console.error(`  ⚠️ tạm bỏ ${r.qid}: ${e.message.slice(0, 120)}`);
          await sleep(pace);
          continue;
        }
        hong++;
        const loai = String(e.message)
          .replace(/[0-9]{2,}B|\(.*\)/g, '')
          .slice(0, 40);
        loi[loai] = (loi[loai] || 0) + 1;
        // Nuốt lỗi thì lượt sau húc lại đúng file đó — ghi lại để tiến được.
        try {
          await sbPatch(r.qid, { image_sync_err: String(e.message).slice(0, 300) });
        } catch (e2) {
          console.error(`  ⚠️ không ghi nổi lỗi cho ${r.qid}:`, e2.message);
        }
      }
      if (i % 100 === 0 || i === lam.length) {
        console.log(`  ${i}/${lam.length} — ok ${ok}, hỏng ${hong}, tạm ${tam}, nhịp ${pace}ms`);
      }
      if (i % 1000 === 0 || i === lam.length) {
        const ph = (Date.now() - t0) / 60000;
        ghiLog(
          `TIẾN ĐỘ ${i}/${lam.length} ok=${ok} hong=${hong} tam=${tam} ` +
            `${(ok / ph).toFixed(1)} ảnh/phút, ${(stats.bytes / 1048576).toFixed(1)} MB, ` +
            `429=${stats.n429} 503=${stats.n503} mạng=${stats.netErr} chờ=${(stats.waitMs / 1000).toFixed(0)}s ` +
            `lỗi=${JSON.stringify(loi)}`
        );
      }
      await sleep(pace);
    }
  }

  if (dungSom)
    console.log(`\n⏱️ Hết ${PHUT} phút — dừng sạch ở ${i}/${lam.length}, lần sau chạy tiếp.`);
  console.log(
    `\n✅ Xong mẻ: ${ok} ảnh về kho (${(stats.bytes / 1048576).toFixed(1)} MB, TB ` +
      `${ok ? (stats.bytes / ok / 1024).toFixed(1) : 0} KB/ảnh), ${hong} hỏng (ghi trong image_sync_err), ` +
      `${tam} tạm bỏ (làm lại lượt sau). 429=${stats.n429} 503=${stats.n503}. Lỗi: ${JSON.stringify(loi)}`
  );
  if (boLai)
    console.log(
      `ℹ️  ${boLai} dòng CỐ Ý bỏ lại — hạng > ${PER_KEY} trong khoá, vẫn rơi về Commons.`
    );
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
