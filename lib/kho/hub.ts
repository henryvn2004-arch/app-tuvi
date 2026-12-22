// lib/kho/hub.ts — danh sách người của hai trang hub (/nghiem-chung · /xac-dinh-gio-sinh) và sitemap, từ `data/kho/hub.tsv.gz`
// (sinh bằng scripts/kho/dung-hub.mjs: 290.682 người, mục theo `nguon` của file giờ an sao). Đọc MỘT lần mỗi instance vào mảng gõ kiểu;
// tìm/lọc nghề+nước/đếm/phân trang là một lượt qua mảng, chỉ dựng đối tượng cho 30 dòng hiện. Chỉ phía server, không DB.
// Cột 8-9 của tệp (mã nhóm nghề, mã nước) + `data/kho/loc.json` (tên nhóm, số người) sinh bằng scripts/kho/dung-loc.mjs; thiếu cột ⇒ `khac`.
import { HONEYPOT_LINK } from '@/lib/seo/honeypot';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { CSS_TRANG, esc } from './trang-nguoi';

export type MucHub = 'nghiem-chung' | 'xac-dinh-gio-sinh';
export const MOI_TRANG = 30;
/** Số URL tối đa trong một tệp sitemap (giao thức cho 50.000). */
export const SITEMAP_MOI_TEP = 45000;

/** Đường dẫn SẠCH của tệp sitemap phần `p` (≥2) của một mục — GSC từ chối nộp tay URL có `?p=`. Phải có rewrite tương ứng trong next.config.mjs (check:khotrang). */
export const duongTepSitemap = (muc: string, p: number): string => `/sitemap-${muc}-${p}.xml`;
const BASE = 'https://www.tuviminhbao.com';

interface Hub {
  n: number;
  slug: string[];
  muc: Uint8Array; // 0 = nghiem-chung, 1 = xac-dinh-gio-sinh
  ind: Uint8Array;
  ten: string[];
  nghe: string[];
  nam: Uint16Array;
  g: Uint8Array; // 1 = nữ
  gn: Uint8Array; // chỉ số nhóm nghề trong LOC.nghe
  gq: Uint8Array; // chỉ số nước trong LOC.nuoc
  fold: string[];
}

/** Một lựa chọn của bộ lọc: mã (đi vào URL), tên tiếng Việt, số người theo mục [nghiem-chung, xac-dinh-gio-sinh]. */
export interface LuaChon {
  m: string;
  t: string;
  n: [number, number];
}
interface Loc {
  nghe: LuaChon[];
  nuoc: LuaChon[];
}
let memoLoc: Loc | undefined;
export function locHub(): Loc {
  return (memoLoc ??= JSON.parse(readFileSync(join(process.cwd(), 'data', 'kho', 'loc.json'), 'utf8')) as Loc);
}
const chiSo = (ds: LuaChon[]) => new Map(ds.map((x, i) => [x.m, i]));
let memoChiSo: { nghe: Map<string, number>; nuoc: Map<string, number> } | undefined;
const cs = () => (memoChiSo ??= { nghe: chiSo(locHub().nghe), nuoc: chiSo(locHub().nuoc) });

/** Mã lọc từ query → mã HỢP LỆ (có trong danh sách) hoặc '' (mã lạ/trống ⇒ bỏ lọc, không lỗi). */
export function chuanLoc(nghe: string | null | undefined, nuoc: string | null | undefined): { nghe: string; nuoc: string } {
  const c = cs();
  return { nghe: nghe && c.nghe.has(nghe) ? nghe : '', nuoc: nuoc && c.nuoc.has(nuoc) ? nuoc : '' };
}

export const bo = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

let memo: Hub | undefined;
function tai(): Hub {
  if (memo) return memo;
  const dong = gunzipSync(readFileSync(join(process.cwd(), 'data', 'kho', 'hub.tsv.gz'))).toString('utf8').split('\n');
  if (!dong[dong.length - 1]) dong.pop();
  const n = dong.length;
  const h: Hub = {
    n,
    slug: new Array<string>(n),
    muc: new Uint8Array(n),
    ind: new Uint8Array(n),
    ten: new Array<string>(n),
    nghe: new Array<string>(n),
    nam: new Uint16Array(n),
    g: new Uint8Array(n),
    gn: new Uint8Array(n),
    gq: new Uint8Array(n),
    fold: new Array<string>(n),
  };
  const c = cs();
  const khacN = c.nghe.get('khac') ?? 0;
  const khacQ = c.nuoc.get('khac') ?? 0;
  for (let i = 0; i < n; i++) {
    const f = dong[i].split('\t');
    h.slug[i] = f[0];
    h.muc[i] = f[1] === 'x' ? 1 : 0;
    h.ind[i] = f[2] === '1' ? 1 : 0;
    h.ten[i] = f[3];
    h.nghe[i] = f[4];
    h.nam[i] = Number(f[5]) || 0;
    h.g[i] = f[6] === 'f' ? 1 : 0;
    h.gn[i] = c.nghe.get(f[7]) ?? khacN;
    h.gq[i] = c.nuoc.get(f[8]) ?? khacQ;
    h.fold[i] = bo(f[3]);
  }
  return (memo = h);
}

const maMuc = (m: MucHub) => (m === 'nghiem-chung' ? 0 : 1);

export interface DongHub {
  slug: string;
  ten: string;
  nghe: string;
  nam: number;
  nu: boolean;
}
export interface KetQuaHub {
  tong: number;
  trang: number;
  soTrang: number;
  dong: DongHub[];
  /** Mã lọc đã chuẩn hoá (rỗng = không lọc). */
  nghe: string;
  nuoc: string;
}

/** Người của một mục, lọc theo tên (không dấu, chứa chuỗi) + nhóm nghề + nước (mã lạ ⇒ bỏ lọc), 30 người/trang theo thứ tự nổi tiếng. `trang` bắt đầu từ 1. */
export function timHub(muc: MucHub, q: string, trang: number, loc?: { nghe?: string | null; nuoc?: string | null }): KetQuaHub {
  const h = tai();
  const m = maMuc(muc);
  const k = bo(q.trim());
  const l = chuanLoc(loc?.nghe, loc?.nuoc);
  const gn = l.nghe ? cs().nghe.get(l.nghe)! : -1;
  const gq = l.nuoc ? cs().nuoc.get(l.nuoc)! : -1;
  const khop: number[] = [];
  for (let i = 0; i < h.n; i++) {
    if (h.muc[i] !== m || (gn >= 0 && h.gn[i] !== gn) || (gq >= 0 && h.gq[i] !== gq)) continue;
    if (!k || h.fold[i].includes(k)) khop.push(i);
  }
  const soTrang = Math.max(1, Math.ceil(khop.length / MOI_TRANG));
  const t = Math.min(Math.max(1, Math.floor(trang) || 1), soTrang);
  const dong = khop.slice((t - 1) * MOI_TRANG, t * MOI_TRANG).map((i) => ({
    slug: h.slug[i],
    ten: h.ten[i],
    nghe: h.nghe[i],
    nam: h.nam[i],
    nu: h.g[i] === 1,
  }));
  return { tong: khop.length, trang: t, soTrang, dong, nghe: l.nghe, nuoc: l.nuoc };
}

/** Slug các người ĐƯỢC index của một mục (cho sitemap), theo thứ tự nổi tiếng. */
export function slugIndex(muc: MucHub): string[] {
  const h = tai();
  const m = maMuc(muc);
  const out: string[] = [];
  for (let i = 0; i < h.n; i++) if (h.muc[i] === m && h.ind[i] === 1) out.push(h.slug[i]);
  return out;
}

export const demHub = (muc: MucHub) => {
  const h = tai();
  const m = maMuc(muc);
  let c = 0;
  for (let i = 0; i < h.n; i++) if (h.muc[i] === m) c++;
  return c;
};

const so = (n: number) => n.toLocaleString('vi-VN');
const TIEU_DE: Record<MucHub, { ten: string; h1: string; lede: string }> = {
  'nghiem-chung': {
    ten: 'Nghiệm chứng giờ sinh',
    h1: 'Nghiệm chứng giờ sinh người nổi tiếng',
    lede: 'Lá số Tử Vi của {n} người có giờ sinh được công bố, đối chiếu với cuộc đời thật theo từng đại vận.',
  },
  'xac-dinh-gio-sinh': {
    ten: 'Xác định giờ sinh',
    h1: 'Xác định giờ sinh người nổi tiếng',
    lede: 'Lá số Tử Vi của {n} người chưa công bố giờ sinh: giờ được chọn qua đối chiếu với cuộc đời thật.',
  },
};

const CSS_HUB = `.hub-q{display:flex;gap:8px;margin:18px 0 22px;flex-wrap:wrap}.hub-q input,.hub-q select{font:inherit;padding:10px 14px;border:1px solid var(--border);border-radius:10px;background:#fff;color:inherit}.hub-q input{flex:1;min-width:200px}.hub-q select{max-width:100%;min-width:150px}
.hub-x{font-size:14px;margin:-8px 0 18px}.hub-x a{color:var(--navy)}
.hub-q button{font:inherit;font-weight:600;padding:10px 18px;border:0;border-radius:10px;background:var(--navy);color:#fff;cursor:pointer}
.hub-l{list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}
.hub-l a{display:block;text-decoration:none;border:1px solid var(--blt);border-radius:12px;padding:12px 14px;background:var(--soft)}.hub-l a:hover{border-color:var(--gold-b)}
.hub-t{font-weight:600;color:var(--navy);line-height:1.35}.hub-s{font-size:13px;color:var(--lt);margin-top:2px}
.hub-p{display:flex;gap:8px;flex-wrap:wrap;margin-top:24px;align-items:center;font-size:14px}.hub-p a,.hub-p span{padding:6px 12px;border:1px solid var(--blt);border-radius:8px;text-decoration:none}.hub-p .cur{background:var(--navy);color:#fff;border-color:var(--navy)}`;

/** Đường dẫn của một trang hub (trang 1 không có `?trang`). */
const duong = (muc: MucHub, q: string, trang: number, nghe = '', nuoc = '') => {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (nghe) p.set('nghe', nghe);
  if (nuoc) p.set('nuoc', nuoc);
  if (trang > 1) p.set('trang', String(trang));
  const s = p.toString();
  return `/${muc}${s ? `?${s}` : ''}`;
};

export function trangHubHtml(muc: MucHub, q: string, kq: KetQuaHub): { html: string; title: string } {
  const t = TIEU_DE[muc];
  const tong = demHub(muc);
  const desc = t.lede.replace('{n}', so(tong));
  const loc = locHub();
  const locDangBat = !!(kq.nghe || kq.nuoc);
  // Trang lọc nghề/nước: canonical về HUB GỐC (không cộng dồn URL 290k người × lọc); không lọc thì giữ nguyên (gốc + phân trang).
  const canonical = `${BASE}${locDangBat ? `/${muc}` : duong(muc, '', kq.trang)}`;
  const tenLoc = [kq.nghe && loc.nghe.find((x) => x.m === kq.nghe)?.t, kq.nuoc && loc.nuoc.find((x) => x.m === kq.nuoc)?.t].filter(Boolean).join(' · ');
  const trangLink = (n: number, nhan: string, cls = '') =>
    `<a${cls ? ` class="${cls}"` : ''} href="${esc(duong(muc, q, n, kq.nghe, kq.nuoc))}">${nhan}</a>`;
  const mi = muc === 'nghiem-chung' ? 0 : 1;
  const title = `${t.h1}${tenLoc ? ` — ${tenLoc}` : ''}${kq.trang > 1 ? ` — trang ${kq.trang}` : ''} | Tử Vi Minh Bảo`;
  const chon = (ten: string, tatCa: string, ds: LuaChon[], dang: string) =>
    `<select name="${ten}" aria-label="${esc(tatCa)}"><option value="">${esc(tatCa)}</option>${ds
      .filter((x) => x.n[mi] > 0 || x.m === dang)
      .map((x) => `<option value="${esc(x.m)}"${x.m === dang ? ' selected' : ''}>${esc(x.t)} (${so(x.n[mi])})</option>`)
      .join('')}</select>`;
  const gan: number[] = [];
  for (let n = Math.max(1, kq.trang - 2); n <= Math.min(kq.soTrang, kq.trang + 2); n++) gan.push(n);
  const phanTrang =
    kq.soTrang > 1
      ? `<nav class="hub-p" aria-label="Phân trang">${kq.trang > 1 ? trangLink(kq.trang - 1, '‹ Trước') : ''}${
          gan[0] > 1 ? trangLink(1, '1') + (gan[0] > 2 ? '<span>…</span>' : '') : ''
        }${gan.map((n) => (n === kq.trang ? `<span class="cur">${n}</span>` : trangLink(n, String(n)))).join('')}${
          gan[gan.length - 1] < kq.soTrang ? (gan[gan.length - 1] < kq.soTrang - 1 ? '<span>…</span>' : '') + trangLink(kq.soTrang, String(kq.soTrang)) : ''
        }${kq.trang < kq.soTrang ? trangLink(kq.trang + 1, 'Sau ›') : ''}</nav>`
      : '';
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: t.h1,
        url: canonical,
        description: desc,
        inLanguage: 'vi',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${BASE}/` },
          { '@type': 'ListItem', position: 2, name: t.ten, item: `${BASE}/${muc}` },
        ],
      },
    ],
  }).replace(/</g, '\\u003c');
  const html = `<!DOCTYPE html><html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta name="robots" content="${q || locDangBat ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
<link rel="canonical" href="${canonical}">
<link rel="icon" type="image/webp" href="/seal.webp">
<link rel="preload" href="/fonts/noto-serif-latin-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-serif-vietnamese-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-serif.css?v=1" as="style" onload="this.onload=null;this.rel='stylesheet'">
<noscript><link rel="stylesheet" href="/fonts/noto-serif.css?v=1"></noscript>
<script type="application/ld+json">${schema}</script>
<style>
${CSS_TRANG}
${CSS_HUB}
</style>
<script src="/auth.js?v=15"></script>
</head><body>
<div id="nav-ph" style="height:60px;background:#FBFAF6"></div>
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=56" defer></script>
<nav class="bc" aria-label="Breadcrumb"><a href="/">Trang chủ</a><span>›</span><span>${esc(t.ten)}</span></nav>
<main class="wrap">
  <h1>${esc(t.h1)}</h1>
  <p class="lede">${esc(desc)}</p>
  <form class="hub-q" method="get" action="/${muc}" role="search"><input type="search" name="q" value="${esc(q)}" placeholder="Tìm theo tên…" aria-label="Tìm theo tên">${chon('nghe', 'Mọi nghề', loc.nghe, kq.nghe)}${chon('nuoc', 'Mọi nước', loc.nuoc, kq.nuoc)}<button type="submit">Lọc</button></form>
  ${
    q || locDangBat
      ? `<p class="hub-x">${so(kq.tong)} kết quả${q ? ` cho «${esc(q)}»` : ''}${tenLoc ? ` · ${esc(tenLoc)}` : ''} · <a href="/${muc}">Bỏ lọc</a></p>`
      : ''
  }
  ${
    kq.dong.length
      ? `<ul class="hub-l">${kq.dong
          .map(
            (d) =>
              `<li><a href="/${muc}/${esc(d.slug)}"><div class="hub-t">${esc(d.ten)}</div><div class="hub-s">${esc(d.nghe || '—')}${d.nam ? ` · sinh ${d.nam}` : ''}</div></a></li>`
          )
          .join('')}</ul>`
      : '<p class="lede">Không có người nào khớp.</p>'
  }
  ${phanTrang}
</main>
${HONEYPOT_LINK}</body></html>`;
  return { html, title };
}

/** Mục + cờ index của một slug (cho bộ dò khớp bảng slug cũ ↔ hub). null nếu không có trong hub. */
export function traSlug(slug: string): { muc: 'n' | 'x'; index: boolean } | null {
  const h = tai();
  if (!memoTheoSlug) {
    memoTheoSlug = new Map();
    for (let i = 0; i < h.n; i++) memoTheoSlug.set(h.slug[i], i);
  }
  const i = memoTheoSlug.get(slug);
  return i === undefined ? null : { muc: h.muc[i] === 0 ? 'n' : 'x', index: h.ind[i] === 1 };
}
let memoTheoSlug: Map<string, number> | undefined;
