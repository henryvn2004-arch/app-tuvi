#!/usr/bin/env node
/**
 * BỘ DÒ: IndexNow cho thư viện người nổi tiếng chỉ đẩy URL ĐƯỢC index, theo đợt, mặc định TẮT.
 *   1. khoUrls() == đúng tập `slugIndex` của sitemap (hub.tsv.gz dòng index=1): 32.940 /nghiem-chung + 53.354 /xac-dinh-gio-sinh,
 *      không dòng noindex nào lọt vào, không trùng.
 *   2. docCauHinhKho: thiếu/null/false/sai kiểu ⇒ TẮT; true ⇒ bật đợt mặc định; trần ≤ 10.000/lệnh (giao thức).
 *   3. chonLo: bỏ URL đã gửi, giữ thứ tự ưu tiên, đúng trần; chạy lại sau khi "đã gửi" ⇒ không đẩy lại (idempotent, resume).
 *   4. Cron/lib: hash kho `k1` loại khỏi loadSent (đường dịch không kéo 290k hàng); loadSentKho/khoCandidates đọc sổ no-store qua sb();
 *      khoCandidates chờ CẢ công tắc `indexnow.kho` LẪN cờ `kho.trang`; route không gọi submit() với lô > 10.000.
 *   5. Cờ `kho.trang` BẬT ⇒ đường dịch (`nghiemChungCandidates`) rỗng — URL dịch của kho 308 về bản vi; TẮT ⇒ như cũ.
 * Red-team: đổi `f[2] !== '1'` thành `'0'` ⇒ mục 1 đỏ; bỏ `Math.min(…TRAN_GIAO_THUC)` ⇒ mục 2 đỏ.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  khoUrls,
  docCauHinhKho,
  chonLo,
  duongDichChoPhep,
  TRAN_GIAO_THUC,
  MAC_DINH_MOI_LUOT,
  HASH_KHO,
} from '../lib/kho/indexnow.mjs';

const R = process.cwd();
let fail = 0;
const bad = (m) => {
  console.error('✗ ' + m);
  fail++;
};
const ok = (c, m) => c || bad(m);
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');

// 1) tập URL == dòng index=1 của hub, đếm độc lập bằng awk-kiểu
const dong = zlib
  .gunzipSync(fs.readFileSync(path.join(R, 'data/kho/hub.tsv.gz')))
  .toString('utf8')
  .split('\n')
  .filter(Boolean);
const dem = { n: 0, x: 0, noindex: 0 };
for (const d of dong) {
  const f = d.split('\t');
  if (f[2] === '1') dem[f[1]]++;
  else dem.noindex++;
}
ok(
  dem.n > 1000 && dem.x > 1000 && dem.noindex > 1000,
  `mốc hub bất thường (n=${dem.n} x=${dem.x} noindex=${dem.noindex}) — bộ dò mất nghĩa`
);
const urls = khoUrls();
ok(urls.length === dem.n + dem.x, `khoUrls ${urls.length} ≠ dòng index=1 ${dem.n + dem.x}`);
ok(new Set(urls).size === urls.length, 'khoUrls có URL trùng');
const noi = new Set();
for (const d of dong) {
  const f = d.split('\t');
  if (f[2] !== '1')
    noi.add(
      `https://www.tuviminhbao.com/${f[1] === 'x' ? 'xac-dinh-gio-sinh' : 'nghiem-chung'}/${f[0]}`
    );
}
ok(!urls.some((u) => noi.has(u)), 'URL noindex lọt vào khoUrls');
ok(
  urls.every((u) =>
    /^https:\/\/www\.tuviminhbao\.com\/(nghiem-chung|xac-dinh-gio-sinh)\/[a-z0-9-]+$/.test(u)
  ),
  'URL sai dạng (có ?q / locale / ký tự lạ)'
);

// 2) cấu hình
for (const v of [
  undefined,
  null,
  false,
  0,
  '',
  'true',
  1,
  {},
  { enabled: 'true' },
  { enabled: false, maxPerRun: 99 },
])
  ok(docCauHinhKho(v).enabled === false, `cấu hình ${JSON.stringify(v)} phải TẮT`);
ok(
  docCauHinhKho(true).enabled && docCauHinhKho(true).maxPerRun === MAC_DINH_MOI_LUOT,
  'true phải bật đợt mặc định'
);
ok(
  docCauHinhKho({ enabled: true, maxPerRun: 99999 }).maxPerRun === TRAN_GIAO_THUC,
  'trần phải kẹp ở 10.000'
);
ok(
  docCauHinhKho({ enabled: true, maxPerRun: -5 }).maxPerRun === MAC_DINH_MOI_LUOT,
  'maxPerRun âm phải rơi về mặc định'
);
ok(
  docCauHinhKho({ enabled: true, maxPerRun: 2500 }).maxPerRun === 2500,
  'maxPerRun hợp lệ phải giữ nguyên'
);

// 3) chọn lô + resume
const lo1 = chonLo(urls, new Set(), 2000);
ok(
  lo1.length === 2000 && lo1[0] === urls[0] && lo1[1999] === urls[1999],
  'lô đầu phải là 2000 URL đầu theo thứ tự ưu tiên'
);
const lo2 = chonLo(urls, new Set(lo1), 2000);
ok(
  lo2[0] === urls[2000] && !lo2.some((u) => lo1.includes(u)),
  'lô sau phải tiếp ngay sau lô trước, không đẩy lại'
);
ok(chonLo(urls, new Set(urls), 2000).length === 0, 'đã gửi hết thì lô rỗng');
ok(chonLo(urls, new Set(), 0).length === 0, 'trần 0 ⇒ lô rỗng');

// 4) nối dây trong lib + route (mốc phải tồn tại)
const lib = read('lib/seo/indexnow.ts');
const route = read('app/api/cron/indexnow/route.ts');
ok(HASH_KHO === 'k1', 'HASH_KHO đổi — kéo theo đẩy lại cả kho, phải chủ ý');
ok(lib.includes('content_hash=neq.${HASH_KHO}'), 'loadSent phải loại hàng kho (neq HASH_KHO)');
ok(lib.includes('content_hash=eq.${HASH_KHO}'), 'loadSentKho phải lọc đúng hàng kho');
ok(
  /khoTrangBat\(\)/.test(lib) && /docCauHinhKho\(/.test(lib),
  'khoCandidates phải chờ cả indexnow.kho lẫn kho.trang'
);
ok(lib.includes("'indexnow.kho'"), 'thiếu khoá app_config indexnow.kho');
ok(route.includes('khoCandidates()') && route.includes('guiLo(k.batch)'), 'route không gọi lô kho');
ok(
  !/async function loadSentKho[\s\S]{0,400}fetch\(/.test(lib),
  'loadSentKho không được fetch trần (phải qua sb() no-store)'
);

// 5) đường dịch nhường cho kho: cờ BẬT ⇒ không sinh URL dịch; cờ TẮT ⇒ giữ hành vi cũ
ok(
  duongDichChoPhep(true) === false,
  'cờ kho.trang BẬT thì đường dịch phải KHÔNG sinh URL nghiem-chung/xac-dinh-gio-sinh theo locale'
);
ok(duongDichChoPhep(false) === true, 'cờ TẮT thì đường dịch phải giữ hành vi cũ');
const fn = lib.slice(
  lib.indexOf('export async function nghiemChungCandidates'),
  lib.indexOf('// ── Sổ đã gửi')
);
ok(
  fn.length > 100 && fn.includes('duongDichChoPhep(await khoTrangBat())'),
  'nghiemChungCandidates phải hỏi cờ kho.trang'
);
ok(
  fn.indexOf('khoTrangBat') > 0 && fn.indexOf('khoTrangBat') < fn.indexOf('danhMuc()'),
  'hỏi cờ phải đứng TRƯỚC khi đọc danh mục/DB'
);

if (fail) {
  console.error(`\n${fail} lỗi`);
  process.exit(1);
}
console.log(
  `✓ IndexNow kho: ${urls.length} URL index được (${dem.n} nghiem-chung + ${dem.x} xac-dinh-gio-sinh), ${dem.noindex} noindex bị loại, cấu hình mặc định TẮT`
);
