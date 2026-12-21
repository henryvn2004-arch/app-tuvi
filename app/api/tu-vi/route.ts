// app/api/tu-vi/route.ts
// SSR: /tu-vi/:slug → HTML đầy đủ cho SEO
export const maxDuration = 15;
import { HONEYPOT_LINK } from '@/lib/seo/honeypot';
import { NextRequest, NextResponse } from 'next/server';
import { ORG_ID } from '@/lib/seo/entity';
import {
  ASK_CSS, ASK_SCRIPT, THAY_THEO_CHUYEN_MUC, askBarHTML, askBoxHTML, chipsForSeoPage, chuDeTrang, fetchThayCard,
  type ThayCard,
} from '@/lib/seo/ask-box';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY!;
const BASE_URL     = 'https://www.tuviminhbao.com';

function escHtml(s: unknown) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderMarkdown(text: string) {
  if (!text) return '<p>Nội dung đang được cập nhật.</p>';
  // Unescape literal \n stored in DB
  let src = text.replace(/\\n/g, '\n');
  // Inline formatting
  src = src.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');
  src = src.replace(/\*(.+?)\*/g,'<em>$1</em>');
  src = src.replace(/\[(.+?)\]\((.+?)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');

  const lines = src.split('\n');
  const out: string[] = [];
  let inList = false;

  for (const raw of lines) {
    const t = raw.trim();
    if (!t) {
      if (inList) { out.push('</ul>'); inList = false; }
      continue;
    }
    if (/^### (.+)$/.test(t)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h3>${t.slice(4)}</h3>`);
    } else if (/^## (.+)$/.test(t)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2>${t.slice(3)}</h2>`);
    } else if (/^# (.+)$/.test(t)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h1>${t.slice(2)}</h1>`);
    } else if (/^[-*] (.+)$/.test(t)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${t.slice(2)}</li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${t}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildHTML(page: any, slug: string, relatedHtml = '', thay: ThayCard = { id: 'co-nguyet', name: null, mon: null, greeting: null }) {
  const url   = `${BASE_URL}/tu-vi/${slug}`;
  const title = escHtml(page.title);
  const desc  = escHtml(page.meta_description || page.title);
  const h1    = escHtml(page.h1 || page.title);
  const body  = renderMarkdown(page.content||'');
  const kws   = (page.keywords||[]).join(', ');

  const catHubUrl: Record<string, string> = {
    'tu-vi-nam-sinh': BASE_URL+'/kien-thuc-tuvi',
    'y-nghia-sao': BASE_URL+'/kien-thuc-tuvi',
    'van-han': BASE_URL+'/kien-thuc-tuvi',
    'tuong-hop-hon-nhan': BASE_URL+'/kien-thuc-tuvi',
    'tuong-hop-lam-an': BASE_URL+'/kien-thuc-tuvi',
    'phong-thuy': BASE_URL+'/phong-thuy',
    'xem-tuong': BASE_URL+'/xem-tuong',
    'chon-ngay': BASE_URL+'/chon-ngay',
    'lam-dep': BASE_URL+'/lam-dep',
    'dat-ten': BASE_URL+'/dat-ten',
  };
  const catHubName: Record<string, string> = {
    'tu-vi-nam-sinh': 'Tử Vi Đẩu Số', 'y-nghia-sao': 'Kiến Thức Tử Vi',
    'van-han': 'Vận Hạn', 'tuong-hop-hon-nhan': 'Tương Hợp Hôn Nhân',
    'tuong-hop-lam-an': 'Tương Hợp Làm Ăn', 'phong-thuy': 'Phong Thủy',
    'xem-tuong': 'Xem Tướng', 'chon-ngay': 'Chọn Ngày', 'lam-dep': 'Làm Đẹp', 'dat-ten': 'Đặt Tên',
  };
  // Mỗi chuyên mục có một CÔNG CỤ tương ứng trong Luận Đường — CTA cũ trỏ chung
  // về trang chủ ("Xem Tử Vi Minh Bảo →"), tức bắt người đọc tự mò lại từ đầu
  // đúng thứ họ vừa đọc. Đo 7 ngày (28/07): 35 khách đọc trang nội dung SEO,
  // đúng 1 người đi tiếp sang tool. Nay mỗi bài dẫn thẳng tới tool đúng chủ đề.
  // 'lam-dep' KHÔNG có tool trong shell (nhóm Làm Đẹp còn ở trang standalone)
  // nên trỏ về catalog /cong-cu; thiếu map thì rơi về /app/luan-giai-tuvi.
  const catTool: Record<string, { href: string; label: string }> = {
    'tu-vi-nam-sinh':     { href: '/app/luan-giai-tuvi',  label: 'Luận Giải Lá Số Của Bạn' },
    'y-nghia-sao':        { href: '/app/la-so',      label: 'Lập Lá Số Xem Sao Của Bạn' },
    'van-han':            { href: '/app/luan-giai-tuvi',  label: 'Xem Vận Hạn Lá Số Của Bạn' },
    'tuong-hop-hon-nhan': { href: '/app/xem-tuoi',   label: 'Xem Tuổi Hai Người' },
    'tuong-hop-lam-an':   { href: '/app/xem-lam-an', label: 'Xem Tuổi Hợp Tác Làm Ăn' },
    'phong-thuy':         { href: '/app/phong-thuy', label: 'Xem Phong Thủy Nhà Bạn' },
    'xem-tuong':          { href: '/app/dien-tuong', label: 'Xem Tướng Qua Ảnh' },
    'chon-ngay':          { href: '/app/chon-ngay',  label: 'Chọn Ngày Tốt Cho Bạn' },
    'dat-ten':            { href: '/app/dat-ten',    label: 'Đặt Tên Theo Mệnh' },
    'lam-dep':            { href: '/cong-cu',        label: 'Xem Công Cụ Theo Mệnh' },
  };
  const tool = catTool[page.category] || { href: '/app/luan-giai-tuvi', label: 'Luận Giải Lá Số Của Bạn' };
  const hubUrl  = catHubUrl[page.category]  || BASE_URL+'/kien-thuc-tuvi';
  const hubName = catHubName[page.category] || 'Tử Vi';
  // Ô "Hỏi Thầy" (lib/seo/ask-box.ts): chat là cửa chính của app, bài SEO mở
  // câu chuyện. Ô trên đặt NGAY SAU đoạn trả lời đầu tiên — người đọc vừa có
  // thắc mắc là thấy chỗ hỏi, mà đoạn trả lời vẫn đứng đầu cho Google/AI đọc.
  const chuDe  = chuDeTrang(page.h1 || page.title || '');
  const fam    = `tu-vi:${page.category || ''}`;
  const chips  = chipsForSeoPage(page);
  const askTop = askBoxHTML({ box: 'top', fam, thay, chips, title: `Hỏi thầy về ${chuDe}`,
    placeholder: 'Gõ câu hỏi của bạn…', prefix: chuDe });
  const askEnd = askBoxHTML({ box: 'end', fam, thay, chips, title: 'Còn điều gì chưa rõ? Hỏi thầy ngay',
    placeholder: 'Kể chuyện của bạn…', prefix: chuDe });
  const cut    = body.indexOf('</p>');
  const bodyWithAsk = cut >= 0 ? body.slice(0, cut + 4) + askTop + body.slice(cut + 4) : askTop + body;
  const img     = `${BASE_URL}/api/og?${new URLSearchParams({ title: String(page.title||'').slice(0,80), sub: hubName }).toString()}`;

  const schema = JSON.stringify([
    { '@context':'https://schema.org','@type':'Article',
      headline: page.title, description: page.meta_description||'', url,
      inLanguage:'vi',
      datePublished: page.created_at ? String(page.created_at).slice(0,10) : undefined,
      author:{'@type':'Organization', '@id': ORG_ID,name:'Tử Vi Minh Bảo',url:BASE_URL},
      publisher:{'@type':'Organization', '@id': ORG_ID,name:'Tử Vi Minh Bảo',url:BASE_URL,
        logo:{'@type':'ImageObject',url:BASE_URL+'/seal.webp'}},
      image:{'@type':'ImageObject',url:img} },
    { '@context':'https://schema.org','@type':'BreadcrumbList', itemListElement:[
      {'@type':'ListItem',position:1,name:'Trang Chủ',item:BASE_URL+'/'},
      {'@type':'ListItem',position:2,name:hubName,item:hubUrl},
      {'@type':'ListItem',position:3,name:page.h1||page.title,item:url}] },
  ]);

  return `<!DOCTYPE html><html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${title} — Tử Vi Minh Bảo</title>
<meta name="description" content="${desc}">
${kws ? `<meta name="keywords" content="${escHtml(kws)}">` : ''}
<meta property="og:title" content="${title} — Tử Vi Minh Bảo">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${escHtml(img)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title} — Tử Vi Minh Bảo">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${escHtml(img)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
<link rel="icon" type="image/webp" href="/seal.webp">
<link rel="apple-touch-icon" href="/seal.webp">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preload" href="https://fonts.googleapis.com/css2?family=Noto+Serif:ital,wght@0,400;0,600;1,400&family=Be+Vietnam+Pro:wght@300;400;500&display=swap" as="style" onload="this.rel='stylesheet'"><noscript><link href="https://fonts.googleapis.com/css2?family=Noto+Serif:ital,wght@0,400;0,600;1,400&family=Be+Vietnam+Pro:wght@300;400;500&display=swap" rel="stylesheet"></noscript>
<script type="application/ld+json">${schema}</script>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--navy:#0F2A3D;--navy-mid:#13354F;--blue:#1455A4;--gold:#7C6942;--gold-lt:#F9F4EB;--gold-bright:#C8A96A;--purple:#8b6dff;--text:#1a1a1a;--text-mid:#444;--text-lt:#777;--border:#D8D4CB;--border-lt:#E8E8E8;--bg:#FFFFFF;--bg-soft:#F4F2EC}
body{font-family:'Be Vietnam Pro',Arial,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;display:flex;flex-direction:column}
.breadcrumb{background:var(--bg-soft);border-bottom:1px solid var(--border);padding:12px 40px;font-size:12px;color:var(--text-lt);display:flex;gap:8px;align-items:center}
.breadcrumb a{color:var(--text-lt);text-decoration:none}.breadcrumb a:hover{color:var(--navy)}
.breadcrumb span{color:var(--border)}
.article-wrap{flex:1;max-width:760px;margin:0 auto;padding:48px 40px 80px;width:100%}
.article-meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:20px}
.meta-cat{font-size:10px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:var(--gold)}
.article-title{font-family:'Noto Serif',serif;font-size:30px;color:var(--navy);font-weight:600;line-height:1.3;margin-bottom:32px;padding-bottom:24px;border-bottom:2px solid var(--border)}
.article-body{font-size:16px;line-height:1.9;color:var(--text-mid);font-weight:300}
.article-body h1,.article-body h2{font-family:'Noto Serif',serif;color:var(--navy);font-weight:600;margin:36px 0 14px}
.article-body h1{font-size:24px}.article-body h2{font-size:20px;padding-top:24px;border-top:1px solid var(--border)}
.article-body h3{font-size:17px;font-weight:600;color:var(--text);margin:24px 0 10px}
.article-body p{margin-bottom:16px}.article-body strong{color:var(--text);font-weight:600}
.article-body a{color:var(--blue);text-decoration:underline}
.tool-alt{margin-top:-12px;font-size:14px;color:var(--text-lt);text-align:center}
.tool-alt a{color:var(--blue);font-weight:600;text-decoration:none}.tool-alt a:hover{text-decoration:underline}
${ASK_CSS}
@media(max-width:700px){.breadcrumb,.article-wrap{padding-left:16px;padding-right:16px}.article-title{font-size:24px}}
        .rel-wrap{margin-top:32px;padding-top:24px;border-top:1px solid var(--border-lt)}
        .rel-title{font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#999;margin-bottom:12px}
        .rel-title a{color:var(--blue);text-decoration:none}.rel-title a:hover{text-decoration:underline}
        .rel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
        .rel-item{display:block;padding:10px 12px;background:var(--bg-soft);border:1px solid var(--border-lt);border-radius:6px;font-size:12px;color:var(--navy);text-decoration:none;line-height:1.4;transition:all .12s}
        .rel-item:hover{border-color:var(--blue);background:#fff;color:var(--blue)}
</style>
<script src="/auth.js" defer></script>
</head>
<body>
<div id="nav-ph" style="height:60px;background:#FBFAF6"></div>
<div class="breadcrumb">
  <a href="/">Trang Chủ</a><span>›</span>
  <a href="/tu-vi">Tử Vi</a><span>›</span>
  <span>${h1}</span>
</div>
<article class="article-wrap">
  <div class="article-meta">
    <span class="meta-cat">${escHtml(catHubName[page.category] || 'Tử Vi')}</span>
  </div>
  <h1 class="article-title">${h1}</h1>
  <div class="article-body">${bodyWithAsk}</div>
  ${askEnd}
  <p class="tool-alt">Muốn tự tra? <a href="${tool.href}">${escHtml(tool.label)} →</a></p>
  ${relatedHtml}
</article>
${askBarHTML(thay, thay.name ? `Hỏi thầy ${thay.name} về bài này` : 'Hỏi thầy về bài này', fam)}
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=56" defer></script>
${ASK_SCRIPT}
${HONEYPOT_LINK}</body></html>`;
}

function buildNotFound() {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">
<title>Không tìm thấy — Tử Vi Minh Bảo</title>
<link rel="icon" type="image/webp" href="/seal.webp">
<script src="/auth.js" defer></script>
</head>
<body style="font-family:sans-serif;text-align:center;padding:80px">
<h1 style="color:#0F2A3D;font-family:Georgia,serif;margin-bottom:16px">Không tìm thấy trang</h1>
<p style="color:#777;margin-bottom:24px">Trang tử vi này không tồn tại hoặc đã được cập nhật.</p>
<a href="/" style="color:#1455A4">← Về Trang Chủ</a>
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=56" defer></script>
</body></html>`;
}

const CAT_HUB: Record<string, string> = {
  'tu-vi-nam-sinh': '/kien-thuc-tuvi', 'y-nghia-sao': '/kien-thuc-tuvi',
  'van-han': '/kien-thuc-tuvi', 'tuong-hop-hon-nhan': '/kien-thuc-tuvi',
  'tuong-hop-lam-an': '/kien-thuc-tuvi', 'phong-thuy': '/phong-thuy',
  'xem-tuong': '/xem-tuong', 'chon-ngay': '/chon-ngay',
  'lam-dep': '/lam-dep', 'dat-ten': '/dat-ten',
};
const CAT_LABEL: Record<string, string> = {
  'tu-vi-nam-sinh':'Tử Vi','y-nghia-sao':'Ý Nghĩa Sao','van-han':'Vận Hạn',
  'tuong-hop-hon-nhan':'Tương Hợp Hôn Nhân','tuong-hop-lam-an':'Tương Hợp Làm Ăn',
  'phong-thuy':'Phong Thủy','xem-tuong':'Xem Tướng','chon-ngay':'Chọn Ngày',
  'lam-dep':'Làm Đẹp','dat-ten':'Đặt Tên',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildRelated(related: any[], category: string): string {
  if (!related?.length) return '';
  const hub = CAT_HUB[category] || '/kien-thuc-tuvi';
  const label = CAT_LABEL[category] || 'Xem Thêm';
  const links = related.map(r =>
    `<a class="rel-item" href="${BASE_URL}/tu-vi/${r.slug}">${r.h1 || r.title}</a>`
  ).join('');
  return `<div class="rel-wrap">
    <div class="rel-title">Bài Viết Liên Quan — <a href="${hub}">${label}</a></div>
    <div class="rel-grid">${links}</div>
  </div>`;
}

// ── Gộp họ URL vận hạn ─────────────────────────────────────────────────────────
// Site đang có HAI họ URL cho cùng một chủ đề "vận hạn tuổi X năm Y":
//   /tu-vi/van-han-tuoi-at-dau-nam-2026  (seo_pages, 480 trang, ~898 ký tự)
//   /van-han/at-dau-nam-2026             (route riêng, nội dung dày: bảng theo
//                                         từng giờ sinh + FAQ + liên kết liên quan)
// Hai họ tự triệt nhau nên không họ nào lên được — GSC xác nhận: 0 URL /tu-vi/
// hay /van-han/ nào lọt top pages. Chọn bản DÀY làm chuẩn, 301 bản mỏng về đó.
//
// Chỉ khác nhau đúng tiền tố `van-han-tuoi-`, nên phép đổi là cắt tiền tố. Vẫn
// KIỂM hình dạng phần còn lại trước khi chuyển: 301 vào một URL không tồn tại là
// biến 200 thành 404, tệ hơn hẳn việc cứ để nguyên hai bản.
const VAN_HAN_NAM_MIN = 2023;
const VAN_HAN_NAM_MAX = 2030;
const RE_VAN_HAN_SEO = /^van-han-tuoi-([a-z]+-[a-z]+)-nam-(\d{4})$/;

export function vanHanRedirectTarget(slug: string): string | null {
  const m = RE_VAN_HAN_SEO.exec(slug);
  if (!m) return null;
  const nam = Number(m[2]);
  if (nam < VAN_HAN_NAM_MIN || nam > VAN_HAN_NAM_MAX) return null;
  return `/van-han/${m[1]}-nam-${nam}`;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug') || '';
  if (!slug) return NextResponse.redirect(new URL('/', BASE_URL));

  // 301 (vĩnh viễn) — báo Google dồn mọi tín hiệu về bản chuẩn. Đặt TRƯỚC lượt
  // đọc DB: trang nguồn vẫn còn trong seo_pages, không chặn ở đây thì nó tiếp
  // tục render và tiếp tục cạnh tranh với chính bản chuẩn.
  const vanHanTarget = vanHanRedirectTarget(slug);
  if (vanHanTarget) {
    return new NextResponse(null, {
      status: 301,
      headers: { Location: `${BASE_URL}${vanHanTarget}`, 'Cache-Control': 'public, max-age=86400' },
    });
  }

  try {
    const pageRes = await fetch(
      `${SUPABASE_URL}/rest/v1/seo_pages?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    const rows = await pageRes.json() as any[];
    if (!rows?.length) {
      return new NextResponse(buildNotFound(), { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    const page = rows[0];
    const [sameCatRes, thay] = await Promise.all([
      fetch(
        `${SUPABASE_URL}/rest/v1/seo_pages?slug=neq.${encodeURIComponent(slug)}&category=eq.${encodeURIComponent(page.category)}&select=slug,h1,title,category&limit=8`,
        { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
      ),
      fetchThayCard(THAY_THEO_CHUYEN_MUC[page.category] || 'co-nguyet'),
    ]);
    const sameCat = await sameCatRes.json() as any[];
    const relatedHtml = buildRelated(sameCat.slice(0,8), page.category);
    const html = buildHTML(page, slug, relatedHtml, thay);
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch(e: unknown) {
    return new NextResponse(`<h1>Lỗi: ${(e as Error).message}</h1>`, { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
