// lib/kho/trang-nguoi.ts — HTML trang một người trong kho (/nghiem-chung/<slug> · /xac-dinh-gio-sinh/<slug>), CHỈ tiếng Việt.
// Thuần: nhận MÔ HÌNH (mo-hinh.ts), trả chuỗi HTML — không đọc DB, không import Next (route bọc NextResponse).
// Bố cục theo hororacle /library/<slug>: đầu trang → lá số → 23 chương, mỗi chương cung / đại vận kèm khối "Đời thật" → nguồn → CTA.
// Henry chốt: KHÔNG banner, KHÔNG rào đón, KHÔNG nhãn khớp/trượt; mọi người đều có 23 chương + đối chiếu.
import { HONEYPOT_LINK } from '@/lib/seo/honeypot';
import { lasoChartHtml } from '../engine/laso';
import { bieuDoDaiVanHtml, CSS_BIEU_DO } from './dai-van-chart';
import { celebPhoto } from '../celeb/photo';
import { chuDeChuong, chiTiengViet, deChu, phanHienSan, theoDaiVan, wikiUrl, type Chieu, type SuKien } from './doi-chieu';
import type { Chuong } from './soan';
import type { MoHinh } from './mo-hinh';
import type { WdFact } from './wd.mjs';

const BASE = 'https://www.tuviminhbao.com';

export const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));
const ngayVn = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

// ── Khối "Đời thật" ───────────────────────────────────────────────────────────
const FACT: Record<string, string> = {
  phoiNgau: 'Phối ngẫu: {x}',
  banDoi: 'Bạn đời: {x}',
  con: 'Con: {x}',
  soCon: 'Số con ghi nhận: {n}',
  cha: 'Cha: {x}',
  me: 'Mẹ: {x}',
  truong: 'Trường: {x}',
  anhChiEm: 'Anh chị em: {x}',
  hoHang: 'Họ hàng: {x}',
  doi: 'Đội: {x}',
  noiLam: 'Nơi làm việc: {x}',
  chucVu: 'Chức vụ: {x}',
  hang: 'Hãng đĩa: {x}',
  tacPham: 'Tác phẩm tiêu biểu: {x}',
  giai: 'Giải thưởng: {x}',
  deCu: 'Đề cử: {x}',
  toChuc: 'Tổ chức: {x}',
  tonGiao: 'Tôn giáo: {x}',
  nhieuQuocTich: 'Mang từ hai quốc tịch trở lên',
  noiO: 'Nơi cư trú khác nơi sinh: {x}',
  benh: 'Bệnh được ghi nhận: {x}',
  nguyenNhan: 'Nguyên nhân qua đời: {x}',
};
const VISIBLE = 3;
const MAX = 6;

function suKienLi(e: SuKien, cung: string, loai: 'dai-van' | 'cung'): string {
  return `<li class="dc-ev ${e.xau ? 'dc-bad' : 'dc-good'}"><span class="dc-y">${e.nam}</span><span class="dc-t"${e.goc ? ` title="${esc(e.goc)}"` : ''}>${esc(e.vi)}</span><span class="dc-tags"><span class="chip${e.cung === cung ? ' chip-cach' : ''}">${esc(e.cung)}</span>${e.xau ? '<span class="chip chip-down">khó khăn</span>' : ''}${e.cung === cung && loai === 'dai-van' ? '<span class="dc-hit">trùng cung đại vận</span>' : ''}</span></li>`;
}

function khoiDoiThat(o: { cung: string; events: SuKien[]; chieu: Chieu; loai: 'dai-van' | 'cung'; facts?: WdFact[] }): string {
  const { hien, them } = phanHienSan(o.events, o.cung, o.chieu, VISIBLE, MAX);
  const byYear = (a: SuKien, b: SuKien) => a.nam - b.nam;
  const first = [...hien].sort(byYear);
  const rest = [...them].sort(byYear);
  const facts = o.facts ?? [];
  if (!first.length && !facts.length) return '';
  const list = (xs: SuKien[]) => xs.map((e) => suKienLi(e, o.cung, o.loai)).join('');
  return `<div class="dc-block"><p class="dc-bh"><b>${o.loai === 'cung' ? 'Đời thật thuộc cung này' : 'Đời thật trong đại vận này'}</b></p>${
    first.length ? `<ul class="dc-evs">${list(first)}</ul>` : ''
  }${rest.length ? `<details class="dc-more"><summary>Thêm ${rest.length} mốc</summary><ul class="dc-evs">${list(rest)}</ul></details>` : ''}${
    facts.length
      ? `<ul class="dc-facts">${facts
          .map(
            (f) =>
              `<li>${esc(
                fill(FACT[f.key] ?? '{x}', {
                  x: (f.names ?? []).join(', ') + (f.extra ? ` và ${f.extra} mục khác` : ''),
                  n: f.n ?? 0,
                })
              )}</li>`
          )
          .join('')}</ul>`
      : ''
  }</div>`;
}

/** Hướng của chương cung theo chữ "xu hướng: …" trong dòng meta của bộ ghép (như hororacle). */
function chieuCuaChuong(c: Chuong): Chieu {
  const tw = c.labels.find((l) => l.startsWith('xu hướng:'))?.replace('xu hướng:', '').trim() ?? '';
  return !tw ? null : /(tốt|khá|vượng|đang đi)$/.test(tw) ? 'tot' : /(yếu|xấu|kém)$/.test(tw) ? 'xau' : 'vua';
}
const TONE: [RegExp, string][] = [
  [/(tốt|khá|vượng|đang đi)$/, 'up'],
  [/(yếu|xấu|kém)$/, 'down'],
];
const tone = (label: string) => TONE.find(([re]) => re.test(label))?.[1] ?? '';

function chuongHtml(c: Chuong, sau: string): string {
  return `<section class="chapter" id="ch-${c.no}" aria-labelledby="ch-${c.no}-h">
<h3 id="ch-${c.no}-h"><span class="chapter-no">${c.no}</span> ${esc(c.title)}</h3>
${c.labels.length ? `<p class="chips">${c.labels.map((l) => `<span class="chip${tone(l) ? ' chip-' + tone(l) : ''}">${esc(l)}</span>`).join('')}</p>` : ''}
${c.highlight ? `<blockquote class="pull">${esc(c.highlight)}</blockquote>` : ''}
${
  c.table
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${c.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${c.table.rows
        .map((r) => `<tr>${r.map((x, j) => `<td data-l="${esc(c.table!.head[j])}">${esc(x)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`
    : ''
}
${c.paragraphs.map((p, j) => `<p>${c.leads[j] ? `<strong class="lead-in">${esc(c.leads[j])} </strong>` : ''}${esc(p)}</p>`).join('\n')}
${sau}
</section>`;
}

/** Khối "giờ sinh xác định thế nào" + bảng 12 canh giờ — CHỈ hạng doan có bảng (m.bangGio); không bao giờ in birth_time. */
export function bangGioHtml(m: MoHinh): string {
  const b = m.bangGio;
  if (m.an.nguon !== 'doan' || !b) return '';
  return `<section class="sec ans" id="gio-sinh" aria-labelledby="gio-sinh-h">
    <h2 id="gio-sinh-h">${esc(m.ten)} sinh giờ nào? Tử Vi xác định ra sao</h2>
    <p><strong>Giờ được chọn:</strong> ${esc(m.canh)}</p>
    <p>${esc(b.giaiThich)}</p>
    <h3>12 lá số của ${esc(m.ten)}: giờ nào khớp đời nhất?</h3>
    <div class="tbl-wrap"><table class="tbl tbl-gio"><thead><tr><th>Giờ</th><th>Điểm</th><th>Lý do</th><th>Cung Mệnh</th></tr></thead><tbody>${b.dong
      .map(
        (d) =>
          `<tr${d.i === b.chon ? ' class="chosen"' : ''}><td data-l="Giờ">${esc(d.chi)}${d.i === b.chon ? '<span class="chip chip-up">được chọn</span>' : ''}</td><td data-l="Điểm">${d.diem}</td><td data-l="Lý do">${esc(d.lyDo)}</td><td data-l="Cung Mệnh">${esc(d.menh)}</td></tr>`
      )
      .join('')}</tbody></table></div>
    <p class="fine">Điểm 0–100 = mức lá số giờ đó khớp với cuộc đời thật. Giờ được xác định bằng chính phép đối chiếu này, nên đây không phải phép thử độc lập như hồ sơ có giờ sinh khai sinh.</p>
  </section>`;
}

export const CSS_TRANG = `*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--navy:#0F2A3D;--navy-2:#1b4262;--gold:#7C6942;--gold-b:#C8A96A;--text:#1a1a1a;--mid:#444;--lt:#6b6b6b;--border:#D8D4CB;--blt:#E8E4DA;--bg:#FFFFFF;--soft:#F7F5EF;--ok:#2F7D4F;--ok-bg:#E7F3EC;--bad:#A8352B;--bad-bg:#F9E5E2;--serif:'Noto Serif',Georgia,serif}
body{font-family:Arial,sans-serif;background:var(--bg);color:var(--text);font-size:16px;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:var(--navy)}
.bc{background:var(--soft);border-bottom:1px solid var(--border);padding:12px 40px;font-size:12px;color:var(--lt);display:flex;gap:8px;flex-wrap:wrap}
.bc a{color:var(--lt);text-decoration:none}.bc a:hover{color:var(--navy)}.bc span{color:var(--border)}
.wrap{max-width:980px;margin:0 auto;padding:40px 40px 80px}
.hero{display:grid;grid-template-columns:150px 1fr;gap:28px;align-items:start;margin-bottom:28px}
.hero-img{width:150px;height:150px;border-radius:14px;object-fit:cover;object-position:top;border:1px solid var(--blt);background:var(--soft);display:block}
.hero-ph{display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-size:54px;color:var(--gold);font-weight:600}
.hero-cap{font-size:11px;color:var(--lt);margin-top:6px;line-height:1.35}.hero-cap a{color:var(--lt)}
.eyebrow{font-size:11px;font-weight:600;letter-spacing:2.4px;text-transform:uppercase;color:var(--gold);margin-bottom:8px}
h1{font-family:var(--serif);font-size:32px;line-height:1.25;color:var(--navy);font-weight:600;margin-bottom:10px}
.lede{font-size:15px;color:var(--mid);margin-bottom:14px}
.facts{display:flex;flex-wrap:wrap;gap:8px}
.fact{font-size:12.5px;background:var(--soft);border:1px solid var(--blt);border-radius:999px;padding:4px 12px;color:var(--mid)}
.sec{margin-top:44px}
.sec h2{font-family:var(--serif);font-size:23px;color:var(--navy);font-weight:600;line-height:1.35;margin-bottom:10px}
.laso-wrap{margin:6px 0 16px;--navy:#0F2A3D;--gold:#C8A96A;--blue:#1455A4;--text-lt:#666666}
.chapter{margin-top:34px;padding-top:22px;border-top:1px solid var(--blt)}
.chapter h3{font-family:var(--serif);font-size:20px;color:var(--navy);font-weight:600;line-height:1.4;margin-bottom:10px}
.chapter-no{display:inline-block;min-width:28px;color:var(--gold);font-size:15px}
.chapter p{color:var(--mid);margin-bottom:12px}
.lead-in{color:var(--navy)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.chip{font-size:12px;background:var(--soft);border:1px solid var(--blt);border-radius:999px;padding:2px 10px;color:var(--mid)}
.chip-up{background:var(--ok-bg);border-color:var(--ok);color:var(--ok)}.chip-down{background:var(--bad-bg);border-color:var(--bad);color:var(--bad)}.chip-cach{border-color:var(--gold-b);color:var(--gold)}
.pull{font-family:var(--serif);font-size:17px;color:var(--navy);border-left:3px solid var(--gold-b);padding:4px 0 4px 16px;margin:12px 0 16px}
.tbl-wrap{border:1px solid var(--blt);border-radius:14px;overflow:hidden;margin:10px 0 16px}
.tbl{width:100%;border-collapse:collapse;font-size:13.5px}.tbl th{background:var(--soft);text-align:left;padding:8px 12px;font-size:12px;color:var(--lt)}.tbl td{padding:8px 12px;border-top:1px solid var(--blt);vertical-align:top}
.dc-block{background:var(--soft);border:1px solid var(--blt);border-radius:12px;padding:12px 16px;margin:14px 0}
.dc-bh{color:var(--navy)!important;margin-bottom:6px!important;font-size:14px}
.dc-evs{list-style:none}.dc-ev{display:grid;grid-template-columns:48px 1fr;gap:2px 10px;padding:6px 0;border-top:1px solid var(--blt);font-size:14px}.dc-ev:first-child{border-top:0}
.dc-y{font-weight:600;color:var(--navy)}.dc-t{color:var(--text)}.dc-tags{grid-column:2;display:flex;gap:6px;flex-wrap:wrap}.dc-hit{font-size:11.5px;color:var(--gold)}
.dc-more summary{cursor:pointer;font-size:13px;color:var(--navy);margin:6px 0}.dc-facts{list-style:disc;padding-left:18px;margin-top:8px;font-size:13.5px;color:var(--mid)}
.src{padding-left:20px;font-size:14px;color:var(--mid)}
.ans p{color:var(--mid);margin-bottom:10px}.ans h3{font-family:var(--serif);font-size:17px;color:var(--navy);font-weight:600;margin:18px 0 8px}
.tbl-gio tr.chosen td{background:var(--ok-bg);font-weight:600;color:var(--navy)}.tbl-gio .chip{margin-left:6px;font-weight:400}
.fine{font-size:12.5px;color:var(--lt)}
.ask{background:var(--soft);border:1px solid var(--blt);border-radius:14px;padding:22px 24px}.ask h2{margin-bottom:8px}.ask p{color:var(--mid)}
.btn-2{background:#fff;color:var(--navy);border:1px solid var(--navy)}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:18px}
.btn{display:inline-block;text-decoration:none;font-weight:600;font-size:14.5px;border-radius:10px;padding:12px 20px;background:var(--navy);color:#fff}
.disc{font-size:12.5px;color:var(--lt);margin-top:34px;border-top:1px solid var(--blt);padding-top:16px}
@media(max-width:760px){.bc,.wrap{padding-left:16px;padding-right:16px}.wrap{padding-top:24px}.hero{grid-template-columns:96px 1fr;gap:16px}.hero-img{width:96px;height:96px}h1{font-size:24px}
.tbl thead{display:none}.tbl,.tbl tbody,.tbl tr,.tbl td{display:block;width:100%}.tbl td::before{content:attr(data-l);display:block;font-size:10.5px;letter-spacing:1px;text-transform:uppercase;color:var(--lt)}}`;

export interface KetQuaTrang {
  html: string;
  title: string;
  description: string;
}

/** HTML đầy đủ của một trang người. `lasoHtml` truyền vào được để test (mặc định dựng bằng renderer chung của Luận Giải). */
export function trangNguoiHtml(m: MoHinh, tuyChon: { lasoHtml?: string } = {}): KetQuaTrang {
  const adb = m.an.nguon === 'adb';
  const url = `${BASE}/${m.muc}/${m.slug}`;
  const hubUrl = `${BASE}/${m.muc}`;
  const tenMuc = adb ? 'Nghiệm chứng giờ sinh' : 'Xác định giờ sinh';
  const title = `${adb ? `Lá số ${m.ten}: nghiệm chứng giờ sinh` : `Lá số ${m.ten}: giờ sinh dự đoán`} | Tử Vi Minh Bảo`;
  const description = adb
    ? `Lá số Tử Vi của ${m.ten} (sinh ${ngayVn(m.ngaySinh)}) đối chiếu với cuộc đời thật. Giờ sinh có nguồn công bố.`
    : `Lá số Tử Vi của ${m.ten} (sinh ${ngayVn(m.ngaySinh)}). Giờ sinh không công bố, giờ ${m.canh} được chọn qua đối chiếu với cuộc đời.`;
  const { commonsThumb, commonsFilePage, anhCho } = celebPhoto();
  const anh = anhCho({ image_url: m.anhUrl, image_file: m.anhFile }).url ?? (m.anhFile ? commonsThumb(m.anhFile, 360) : null);
  const trangAnh = m.anhFile ? commonsFilePage(m.anhFile) : null;
  const [yy, mm, dd] = m.ngayAnSao.split('-').map(Number);
  const laso =
    tuyChon.lasoHtml ??
    lasoChartHtml({ day: dd, month: mm, year: yy, hourBranch: m.an.gio_idx, gender: m.gender, isLunar: false }, m.ten);

  // Đối chiếu: sự kiện có câu tiếng Việt, xếp theo đại vận; chương cung lấy sự kiện theo chủ đề + việc không năm của Wikidata.
  const evVi = chiTiengViet(m.events);
  const theoDv = new Map(theoDaiVan(evVi, m.daiVan).map((x) => [x.dv.thuTu, x]));
  const coDoiChieu = [...theoDv.values()].reduce((n, x) => n + x.events.length, 0) >= 3;
  const chuongHtmlTat = m.bai.chuong
    .map((c) => {
      const dvNo = Number(/^dai-van-(\d+)$/.exec(c.key)?.[1]);
      let sau = '';
      const dv = dvNo ? theoDv.get(dvNo) : undefined;
      if (c.key === 'tong-quan-dai-van') sau = bieuDoDaiVanHtml(m.daiVan, m.namMat == null ? new Date().getFullYear() : undefined);
      else if (dv && coDoiChieu) sau = khoiDoiThat({ cung: dv.dv.cung, events: dv.events, chieu: dv.dv.hang === 'na' ? null : dv.dv.hang, loai: 'dai-van' });
      else {
        const theme = chuDeChuong(c.cung);
        if (theme) {
          const events = coDoiChieu ? evVi.filter((e) => deChu(theme, e)) : [];
          sau = khoiDoiThat({ cung: theme, events, chieu: chieuCuaChuong(c), loai: 'cung', facts: m.facts[theme] ?? [] });
        }
      }
      return chuongHtml(c, sau);
    })
    .join('\n');

  const wiki = wikiUrl(m.wiki) ?? m.wikiUrl;
  const nguon = [
    ...(wiki ? [{ ten: m.wiki ? `Wikipedia (${m.wiki.lang})` : 'Wikipedia', url: wiki }] : []),
    { ten: 'Wikidata', url: `https://www.wikidata.org/wiki/${m.qid}` },
  ];
  const gioFact = adb
    ? `Giờ sinh ghi nhận ${m.gioDiaPhuong} (giờ địa phương), lá số an theo ${m.gioVn} giờ Việt Nam, giờ ${m.canh}`
    : `Giờ sinh không công bố: giờ ${m.canh} được hệ thống chọn qua đối chiếu với cuộc đời, không phải giờ khai sinh`;
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': `${url}#person`,
        name: m.ten,
        url,
        birthDate: m.ngaySinh,
        ...(m.nghe ? { jobTitle: m.nghe } : {}),
        gender: m.gender === 'nu' ? 'Female' : 'Male',
        sameAs: nguon.map((n) => n.url),
        ...(anh ? { image: anh } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${BASE}/` },
          { '@type': 'ListItem', position: 2, name: tenMuc, item: hubUrl },
          { '@type': 'ListItem', position: 3, name: m.ten, item: url },
        ],
      },
    ],
  }).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html><html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
${anh ? `<meta property="og:image" content="${esc(anh)}">\n` : ''}<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="robots" content="${m.indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
<link rel="canonical" href="${url}">
<link rel="icon" type="image/webp" href="/seal.webp">
<link rel="preload" href="/fonts/noto-serif-latin-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-serif-vietnamese-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-serif.css?v=1" as="style" onload="this.onload=null;this.rel='stylesheet'">
<noscript><link rel="stylesheet" href="/fonts/noto-serif.css?v=1"></noscript>
<link rel="stylesheet" href="/laso-chart.css?v=8">
<script type="application/ld+json">${schema}</script>
<style>
${CSS_TRANG}
${CSS_BIEU_DO}
</style>
<script src="/auth.js?v=14"></script>
</head><body>
<div id="nav-ph" style="height:60px;background:#FBFAF6"></div>
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=54" defer></script>
<nav class="bc" aria-label="Breadcrumb"><a href="/">Trang chủ</a><span>›</span><a href="/${m.muc}">${esc(tenMuc)}</a><span>›</span><span>${esc(m.ten)}</span></nav>
<article class="wrap">
  <header class="hero">
    <div>
      ${anh ? `<img class="hero-img" src="${esc(anh)}" alt="${esc(`Ảnh ${m.ten}`)}" width="150" height="150">` : `<div class="hero-img hero-ph">${esc(m.ten.slice(0, 1))}</div>`}
      ${trangAnh ? `<div class="hero-cap"><a href="${esc(trangAnh)}" rel="noopener nofollow" target="_blank">Ảnh: Wikimedia Commons</a></div>` : ''}
    </div>
    <div>
      <div class="eyebrow">${esc(tenMuc)}</div>
      <h1>Lá số Tử Vi của ${esc(m.ten)}</h1>
      ${m.nghe ? `<p class="lede">${esc(m.nghe)}</p>` : ''}
      <div class="facts">
        <span class="fact">Sinh ${esc(ngayVn(m.ngaySinh))}</span>
        <span class="fact">${esc(gioFact)}</span>
      </div>
    </div>
  </header>

${bangGioHtml(m)}
  <section class="sec" id="la-so">
    <h2>Lá số của ${esc(m.ten)}</h2>
    ${laso ? `<div class="laso-wrap">${laso}</div>` : ''}
  </section>

  <section class="sec reading" id="luan-giai" aria-labelledby="luan-h">
    <h2 id="luan-h">Luận giải lá số của ${esc(m.ten)}</h2>
    ${chuongHtmlTat}
  </section>

  <section class="sec" id="nguon">
    <h2>Nguồn</h2>
    <ol class="src">${nguon.map((n, i) => `<li id="nguon-${i + 1}"><a href="${esc(n.url)}" rel="noopener nofollow" target="_blank">${esc(n.ten)}</a></li>`).join('')}</ol>
  </section>

  <section class="sec ask" id="hoi-thay" aria-labelledby="hoi-thay-h">
    <h2 id="hoi-thay-h">Lá số của chính bạn nói gì?</h2>
    <p>Hỏi Thầy đọc lá số của bạn theo cổ pháp: cung nào đang mạnh, đại vận hiện tại ra sao, năm nay nên chú ý điều gì. Hoặc lập trọn bản luận giải 23 chương như bản của ${esc(m.ten)} ở trên.</p>
    <div class="cta">
      <a class="btn" href="/app" data-kho-cta="hoi-thay">Hỏi Thầy</a>
      <a class="btn btn-2" href="/app/luan-giai-tuvi" data-kho-cta="luan-giai-tuvi">Luận Giải Tử Vi · 23 chương</a>
    </div>
  </section>
</article>
<script>document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('[data-kho-cta]');if(!a)return;try{window.Track&&window.Track.event('cta_click',{tool_id:a.getAttribute('data-kho-cta')==='hoi-thay'?'app-home':'luan-giai-tuvi',meta:{from:'kho-nguoi',box:'cuoi-trang',fam:${JSON.stringify(m.muc)},to:a.getAttribute('href')}})}catch(x){}})</script>
${HONEYPOT_LINK}</body></html>`;
  return { html, title, description };
}
