// app/thu-vien/nguoi-cung-ngay-sinh/[ngay]/route.ts
// ============================================================
// Trang HUB theo NGÀY DƯƠNG LỊCH (366 trang tĩnh cố định: 01-01 → 12-31),
// KHÔNG phải một trang riêng cho từng người. 272.783 người trong
// `celeb_births` không đủ dày để đứng thành 272.783 trang riêng — thin
// content + index bloat chết chắc (đúng bẫy CLAUDE.md "seo-programmatic").
//
// Nguồn dữ liệu THUẦN TRUY VẤN, không LLM, không cron: `celeb_births.key_t0`
// (dạng "MM-DD", đã có sẵn index `celeb_births_t0_idx (key_t0, fame_score
// DESC) WHERE blocked=false`) — route này CHỈ lọc top N theo index có sẵn,
// không thêm cột/migration nào. `tra_loi_ngan`/FAQ là CHUỖI TEMPLATE ghép từ
// số liệu thật, không gọi model — khỏi tốn LLM cho 366 trang.
//
// `ngay` khớp NGUYÊN VĂN giá trị `key_t0` ("MM-DD", tháng trước ngày sau) —
// cố ý giữ đúng định dạng cột DB, không đảo thành "DD-MM" để tránh lỗi hoán
// đổi ngày/tháng khi đọc lại.
// ⚠️ KHÔNG dùng revalidate/ISR: URL đuôi dài ⇒ mỗi slug mới = 1 ISR Write (hoá đơn 11/2026: 36,75 USD). Cache do Cache-Control s-maxage của response lo.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { ORG_ID } from '@/lib/seo/entity';
import { fetchThayCard, seoAsk } from '@/lib/seo/ask-box';
import { celebPhoto } from '@/lib/celeb/photo';
import { parseKeyT1 } from '@/lib/celeb/lunar-key';
import { asciiSlug } from '@/lib/kho/slug.mjs';
import { danhMuc } from '@/lib/nghiem-chung/store';

const SB_URL = process.env.SUPABASE_URL!;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY!;
const BASE = 'https://www.tuviminhbao.com';

function esc(s: unknown): string {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Toàn bộ 366 giá trị "MM-DD" hợp lệ, đúng thứ tự lịch — dùng để tính ngày
 * trước/sau (điều hướng) mà không cần Date object (né múi giờ/DST). */
const ALL_NGAY: string[] = (() => {
  const out: string[] = [];
  for (let m = 1; m <= 12; m++) {
    for (let d = 1; d <= MONTH_DAYS[m - 1]; d++) {
      out.push(`${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  }
  return out;
})();

function parseNgay(ngay: string): { m: number; d: number } | null {
  const mt = /^(\d{2})-(\d{2})$/.exec(ngay);
  if (!mt) return null;
  const m = Number(mt[1]);
  const d = Number(mt[2]);
  if (m < 1 || m > 12 || d < 1 || d > MONTH_DAYS[m - 1]) return null;
  return { m, d };
}

/** Cung hoàng đạo Tây phương theo ngày dương — bảng cố định, không suy đoán. */
const CUNG_HOANG_DAO: { ten: string; tu: [number, number]; den: [number, number] }[] = [
  { ten: 'Bạch Dương', tu: [3, 21], den: [4, 19] },
  { ten: 'Kim Ngưu', tu: [4, 20], den: [5, 20] },
  { ten: 'Song Tử', tu: [5, 21], den: [6, 20] },
  { ten: 'Cự Giải', tu: [6, 21], den: [7, 22] },
  { ten: 'Sư Tử', tu: [7, 23], den: [8, 22] },
  { ten: 'Xử Nữ', tu: [8, 23], den: [9, 22] },
  { ten: 'Thiên Bình', tu: [9, 23], den: [10, 22] },
  { ten: 'Bọ Cạp', tu: [10, 23], den: [11, 21] },
  { ten: 'Nhân Mã', tu: [11, 22], den: [12, 21] },
  { ten: 'Ma Kết', tu: [12, 22], den: [1, 19] },
  { ten: 'Bảo Bình', tu: [1, 20], den: [2, 18] },
  { ten: 'Song Ngư', tu: [2, 19], den: [3, 20] },
];

function zodiacOf(m: number, d: number): string {
  for (const c of CUNG_HOANG_DAO) {
    const [tm, td] = c.tu;
    const [dm, dd] = c.den;
    if (tm <= dm) {
      if ((m === tm && d >= td) || (m > tm && m < dm) || (m === dm && d <= dd)) return c.ten;
    } else {
      if ((m === tm && d >= td) || m > tm || m < dm || (m === dm && d <= dd)) return c.ten;
    }
  }
  return 'Không xác định';
}

interface Row {
  qid: string;
  name: string;
  occupation: string | null;
  country: string | null;
  wiki_url: string | null;
  image_file: string | null;
  image_url: string | null;
  birth_date: string;
  key_t1: string | null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ngay: string }> },
): Promise<Response> {
  const { ngay } = await params;
  const parsed = parseNgay(ngay);
  if (!parsed) return NextResponse.redirect(`${BASE}/thu-vien/nguoi-cung-ngay-sinh`);
  const { m, d } = parsed;

  const headers = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` };
  const res = await fetch(
    `${SB_URL}/rest/v1/celeb_births` +
      `?key_t0=eq.${ngay}&blocked=is.false` +
      `&select=qid,name,occupation,country,wiki_url,image_file,image_url,birth_date,key_t1` +
      `&order=fame_score.desc&limit=60`,
    { headers: { ...headers, Prefer: 'count=exact' }, cache: 'no-store' },
  );
  if (!res.ok) return NextResponse.redirect(`${BASE}/thu-vien/nguoi-cung-ngay-sinh`);
  const rows = (await res.json()) as Row[];
  const range = res.headers.get('content-range'); // "0-59/745"
  const tong = range ? parseInt(range.split('/')[1] || '0', 10) : rows.length;

  const { anhCho, commonsFilePage } = celebPhoto();
  const top3 = rows.slice(0, 3).map((r) => r.name);
  const cung = zodiacOf(m, d);
  const dmLabel = `${d} tháng ${m}`;

  const traLoiNgan = tong
    ? `Có ${tong} người nổi tiếng được ghi nhận sinh ngày ${d}/${m} (mọi năm), trong đó nổi bật nhất là ${top3.join(', ')}. Người sinh ngày này thuộc cung hoàng đạo ${cung} theo chiêm tinh phương Tây.`
    : `Chưa có dữ liệu người nổi tiếng sinh ngày ${d}/${m} trong kho. Người sinh ngày này thuộc cung hoàng đạo ${cung} theo chiêm tinh phương Tây.`;

  // Người đã có trang hồ sơ trong site (Nghiệm Chứng / Xác Định Giờ Sinh, chỉ trang ĐÃ index) thì thẻ dẫn vào
  // đó thay vì ra Wikipedia (QC 16/12: 201 khách/tháng, 0 người chạy công cụ). Khớp theo slug ASCII của tên
  // VÀ năm sinh — trùng tên khác năm thì KHÔNG nối. Đọc danh mục hỏng ⇒ mọi thẻ giữ link ngoài như cũ.
  const hoSo = new Map<string, string>();
  try {
    for (const x of await danhMuc()) {
      if (x.indexed) hoSo.set(`${x.slug}|${x.namSinh}`, `/${x.gioDoan ? 'xac-dinh-gio-sinh' : 'nghiem-chung'}/${x.slug}`);
    }
  } catch (e) {
    console.error('[thu-vien/ngay-sinh] danhMuc', e);
  }

  const cards = rows
    .map((r) => {
      const anh = anhCho(r);
      const year = r.birth_date ? r.birth_date.slice(0, 4) : '';
      const trangAnh = commonsFilePage(r.image_file);
      const anhTag = anh.url
        ? `<img class="pp-img" src="${esc(anh.url)}" alt="${esc(r.name)}" loading="lazy" width="120" height="120">`
        : `<div class="pp-img pp-img-ph">${esc(r.name.slice(0, 1))}</div>`;
      const al = parseKeyT1(r.key_t1);
      const trong = hoSo.get(`${asciiSlug(r.name)}|${year}`);
      return `<a class="pp-card" href="${esc(trong || r.wiki_url || trangAnh || '#')}"${trong ? '' : ' target="_blank" rel="noopener nofollow"'}>
        ${anhTag}
        <div class="pp-name">${esc(r.name)}</div>
        <div class="pp-meta">${[r.occupation, r.country, year].filter(Boolean).map(esc).join(' · ')}</div>
        ${al ? `<div class="pp-lunar">Âm lịch: ${al.ngayAL}/${al.thangAL} ${esc(al.canChi)}</div>` : ''}
      </a>`;
    })
    .join('');

  const idx = ALL_NGAY.indexOf(ngay);
  const prevNgay = ALL_NGAY[(idx - 1 + ALL_NGAY.length) % ALL_NGAY.length];
  const nextNgay = ALL_NGAY[(idx + 1) % ALL_NGAY.length];

  const faqs = [
    {
      q: `Ai là người nổi tiếng sinh ngày ${d}/${m}?`,
      a: tong
        ? `Có ${tong} người nổi tiếng được Wikidata ghi nhận sinh ngày ${d}/${m} (không phân biệt năm sinh), nổi bật nhất là ${top3.join(', ')}.`
        : `Hiện kho dữ liệu chưa có người nổi tiếng nào ghi nhận sinh ngày ${d}/${m}.`,
    },
    {
      q: `Sinh ngày ${d} tháng ${m} là cung hoàng đạo gì?`,
      a: `Người sinh ngày ${d}/${m} thuộc cung hoàng đạo ${cung} theo chiêm tinh phương Tây.`,
    },
    {
      q: `Cùng ngày sinh dương lịch có phải cùng lá số Tử Vi không?`,
      a: `Không. Tử Vi Đẩu Số an sao theo NGÀY GIỜ ÂM LỊCH, không phải ngày dương lịch — hai người cùng sinh nhật dương lịch nhưng khác năm sinh thường ra lá số khác nhau hoàn toàn. Muốn biết đúng cung Mệnh và sao chiếu của bạn, cần lập lá số theo đúng ngày giờ âm lịch.`,
    },
  ];

  const url = `${BASE}/thu-vien/nguoi-cung-ngay-sinh/${ngay}`;
  const hubUrl = `${BASE}/thu-vien/nguoi-cung-ngay-sinh`;
  const title = `Ai Sinh Ngày ${dmLabel}? ${tong} Người Nổi Tiếng Cùng Ngày Sinh | Tử Vi Minh Bảo`;
  const img = `${BASE}/api/og?${new URLSearchParams({ title: `Ngày ${dmLabel}`, sub: 'Người nổi tiếng cùng ngày sinh' }).toString()}`;

  const schema = JSON.stringify([
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Người nổi tiếng sinh ngày ${dmLabel}`,
      description: traLoiNgan,
      url,
      about: { '@type': 'Thing', name: `Ngày ${dmLabel} dương lịch` },
      publisher: { '@type': 'Organization', '@id': ORG_ID, name: 'Tử Vi Minh Bảo', url: BASE },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: tong,
        itemListElement: rows.map((r, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Person',
            name: r.name,
            ...(r.wiki_url ? { sameAs: r.wiki_url } : {}),
            ...(r.occupation ? { jobTitle: r.occupation } : {}),
          },
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang Chủ', item: `${BASE}/` },
        { '@type': 'ListItem', position: 2, name: 'Thư Viện', item: `${BASE}/thu-vien` },
        { '@type': 'ListItem', position: 3, name: 'Người Cùng Ngày Sinh', item: hubUrl },
        { '@type': 'ListItem', position: 4, name: `Ngày ${dmLabel}`, item: url },
      ],
    },
  ]);

  // Ô "Hỏi Thầy" (lib/seo/ask-box.ts) thay khối CTA cũ trỏ về trang chủ. Chỉ biết
  // ngày/tháng (không năm, giờ) ⇒ câu hỏi mang ngày vào chữ, bật `laso`.
  const ask = seoAsk({
    fam: 'celeb', thay: await fetchThayCard('co-nguyet'), title: '',
    endTitle: `Bạn cũng sinh ngày ${d}/${m}? Hỏi thầy ngay`,
    chips: [
      { q: `Tôi sinh ngày ${d}/${m}, thầy xem lá số giúp tôi`, laso: true },
      { q: `Người sinh ngày ${d}/${m} có tính cách thế nào?`, laso: true },
      { q: 'Năm nay của tôi nên chú ý điều gì?', laso: true },
    ],
    prefix: `Sinh ngày ${d}/${m}`,
  });

  const html = `<!DOCTYPE html><html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(traLoiNgan)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(traLoiNgan)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(traLoiNgan)}">
<meta name="twitter:image" content="${esc(img)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
<link rel="icon" type="image/webp" href="/seal.webp">
<link rel="preload" href="/fonts/noto-serif-latin-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-serif-vietnamese-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-serif.css?v=1" as="style" onload="this.onload=null;this.rel='stylesheet'">
<noscript><link rel="stylesheet" href="/fonts/noto-serif.css?v=1"></noscript>
<script type="application/ld+json">${schema}</script>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--navy:#0F2A3D;--gold:#7C6942;--gold-bright:#C8A96A;--text:#1a1a1a;--text-mid:#444;--text-lt:#777;--border:#D8D4CB;--border-lt:#E8E8E8;--bg:#FFFFFF;--bg-soft:#F4F2EC;--serif:'Noto Serif',Georgia,serif}
body{font-family:Arial,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;display:flex;flex-direction:column;font-size:16px;line-height:1.6;-webkit-font-smoothing:antialiased}
.bc{background:var(--bg-soft);border-bottom:1px solid var(--border);padding:12px 40px;font-size:12px;color:var(--text-lt);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.bc a{color:var(--text-lt);text-decoration:none}.bc a:hover{color:var(--navy)}.bc span{color:var(--border)}
.article-wrap{flex:1;max-width:900px;margin:0 auto;padding:52px 40px 80px;width:100%}
.article-meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
.meta-loai{font-size:10px;font-weight:600;letter-spacing:2.5px;text-transform:uppercase;color:var(--gold)}
.article-title{font-family:var(--serif);font-size:28px;color:var(--navy);font-weight:600;line-height:1.3;margin-bottom:20px}
.tln-box{background:var(--bg-soft);border-left:3px solid var(--gold-bright);padding:18px 22px;margin-bottom:32px;font-size:15.5px;line-height:1.7;color:var(--text-mid)}
.pp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:14px;margin-bottom:16px}
.pp-card{display:block;text-decoration:none;color:inherit;text-align:center}
.pp-img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;border:1px solid var(--border-lt);background:var(--bg-soft)}
.pp-img-ph{display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-size:32px;color:var(--gold);font-weight:600}
.pp-name{font-size:13px;font-weight:600;color:var(--navy);margin-top:7px;line-height:1.3}
.pp-meta{font-size:11.5px;color:var(--text-lt);margin-top:2px;line-height:1.3}
.pp-lunar{font-size:11px;color:var(--gold);margin-top:2px;line-height:1.3}
.switch-cal{font-size:12.5px;color:var(--text-lt);margin-bottom:24px}
.switch-cal a{color:var(--navy);font-weight:600;text-decoration:none}
.switch-cal a:hover{color:var(--gold)}
.pp-empty{text-align:center;color:var(--text-lt);font-size:14px;padding:40px 0}
.faq-wrap{margin-top:40px;padding-top:24px;border-top:1px solid var(--border-lt)}
.faq-title{font-family:var(--serif);font-size:19px;color:var(--navy);font-weight:600;margin-bottom:18px}
.faq-item{margin-bottom:16px}
.faq-q{font-size:14.5px;font-weight:600;color:var(--navy);margin-bottom:5px}
.faq-a{font-size:14px;color:var(--text-mid);line-height:1.6}
.cta-laso{margin-top:32px;padding:22px 24px;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px;text-align:center}
.cta-laso p{font-family:var(--serif);font-size:17px;color:var(--navy);font-weight:600;margin-bottom:6px}
.cta-laso span{display:block;font-size:13.5px;color:var(--text-mid);margin-bottom:14px}
.cta-laso a{display:inline-block;background:var(--navy);color:#fff;text-decoration:none;font-weight:700;font-size:14.5px;padding:12px 26px;border-radius:8px}
.cta-laso a:hover{background:var(--gold)}
.day-nav{display:flex;justify-content:space-between;gap:12px;margin-top:36px;padding-top:24px;border-top:1px solid var(--border-lt)}
.day-nav a{font-size:13px;color:var(--navy);text-decoration:none;font-weight:600}
.day-nav a:hover{color:var(--gold)}
@media(max-width:700px){.bc,.article-wrap{padding-left:20px;padding-right:20px}.article-title{font-size:24px}}
${ask.css}
</style>
<script src="/auth.js?v=13"></script>
</head><body>
<div id="nav-ph" style="height:60px;background:#FBFAF6"></div>
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=53" defer></script>
<div class="bc">
  <a href="/">Trang Chủ</a><span>›</span>
  <a href="/thu-vien">Thư Viện</a><span>›</span>
  <a href="${hubUrl}">Người Cùng Ngày Sinh</a><span>›</span>
  <span>Ngày ${d}/${m}</span>
</div>
<article class="article-wrap">
  <div class="article-meta">
    <span class="meta-loai">Người Nổi Tiếng · Ngày ${d}/${m}</span>
  </div>
  <h1 class="article-title">Ai Sinh Ngày ${dmLabel}?</h1>
  <div class="tln-box">${esc(traLoiNgan)}</div>
  <p class="switch-cal">Đang tra theo ngày <b>dương lịch</b>. Muốn tra theo <a href="${BASE}/thu-vien/nguoi-cung-ngay-sinh-am-lich">ngày âm lịch</a> thay vào đó?</p>
  ${rows.length ? `<div class="pp-grid">${cards}</div>` : `<div class="pp-empty">Chưa có dữ liệu cho ngày này.</div>`}
  ${tong > rows.length ? `<p style="font-size:12.5px;color:var(--text-lt)">Hiện ${rows.length}/${tong} người nổi bật nhất theo mức độ nổi tiếng (Wikidata sitelinks).</p>` : ''}
  <div class="faq-wrap">
    <h2 class="faq-title">Câu Hỏi Thường Gặp</h2>
    ${faqs.map((f) => `<div class="faq-item"><div class="faq-q">${esc(f.q)}</div><div class="faq-a">${esc(f.a)}</div></div>`).join('')}
  </div>
  <div class="cta-laso" id="lap-la-so">
    <p>Bạn sinh ngày ${d}/${m}? Lập lá số của chính bạn</p>
    <span>Cùng ngày dương lịch chưa là cùng lá số — nhập đủ năm và giờ sinh để thấy cung Mệnh, sao chiếu và vận hạn của riêng bạn.</span>
    <a href="/app/luan-giai-tuvi" data-cta="lap-la-so">Lập lá số của bạn</a>
  </div>
  <div class="day-nav">
    <a href="${hubUrl}/${prevNgay}">← Ngày trước</a>
    <a href="${hubUrl}">Xem lịch cả năm</a>
    <a href="${hubUrl}/${nextNgay}">Ngày sau →</a>
  </div>
  ${ask.end}
</article>
${ask.tail}
</body></html>`;

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=604800, stale-while-revalidate=2592000',
    },
  });
}
