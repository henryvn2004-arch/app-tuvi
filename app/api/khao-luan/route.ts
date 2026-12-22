// app/api/khao-luan/route.ts
// SSR: /khao-luan/:slug → HTML đầy đủ cho SEO
export const maxDuration = 15;
import { HONEYPOT_LINK } from '@/lib/seo/honeypot';
import { NextRequest, NextResponse } from 'next/server';
import { PUBLISHED_ONLY } from '@/lib/content/publish-filter';
import { ORG_ID } from '@/lib/seo/entity';
import { khaoLuanCategory } from '@/lib/content/khao-luan-categories';
import { logAiCrawlerHit } from '@/lib/seo/ai-crawler-log';
import { chipsChung, fetchThayCard, seoAsk, type ThayCard } from '@/lib/seo/ask-box';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY!;
const BASE_URL     = 'https://www.tuviminhbao.com';

function escHtml(s: unknown) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderMarkdown(text: string) {
  if (!text) return '<p>Nội dung đang được cập nhật.</p>';
  let h = text;
  h = h.replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>');
  h = h.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>');
  h = h.replace(/`(.+?)`/g,'<code>$1</code>').replace(/^> (.+)$/gm,'<blockquote>$1</blockquote>').replace(/^---$/gm,'<hr>');
  h = h.replace(/\[(.+?)\]\((.+?)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
  h = h.replace(/^[\*\-] (.+)$/gm,'<li>$1</li>').replace(/^(\d+)\. (.+)$/gm,'<li>$2</li>');
  h = h.replace(/((?:<li>.*<\/li>\n?)+)/g,'<ul>$1</ul>');
  return h.split('\n').filter(l=>l.trim()).map(l=>{
    const t=l.trim();
    if(/^<(h[123]|ul|ol|li|blockquote|hr|div)/.test(t)) return t;
    return `<p>${t}</p>`;
  }).join('\n');
}

function formatDate(iso: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('vi-VN',{year:'numeric',month:'long',day:'numeric'});
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildHTML(article: any, slug: string, related: any[], master: any, thay: ThayCard) {
  const url   = `${BASE_URL}/khao-luan/${slug}`;
  const title = escHtml(article.title);
  const desc  = escHtml(article.excerpt || article.title);
  const tags  = (article.tags||[]).slice(0,3) as string[];
  const img   = `${BASE_URL}/api/og?${new URLSearchParams({ title: String(article.title||'').slice(0,80), sub: article.category || 'Khảo Luận' }).toString()}`;
  const body  = renderMarkdown(article.content||'');
  const cat   = escHtml(article.category||'');
  // Breadcrumb + link "về danh mục" trỏ ĐÚNG cụm /van-dap/<category> khi
  // category khớp danh mục hợp lệ (nguồn duy nhất: khao-luan-categories.ts) —
  // không phải hub tổng chung chung. Đây là mạch liên kết hub-and-spoke:
  // bài → cụm chủ đề → hub tổng, thay vì mọi bài đều trỏ thẳng lên hub tổng.
  const catMeta = article.category ? khaoLuanCategory(article.category) : undefined;
  const backHref = catMeta ? `/van-dap/${catMeta.id}` : '/van-dap';
  const backLabel = catMeta ? catMeta.label : 'Vấn Đáp';

  // Ô "Hỏi Thầy" (lib/seo/ask-box.ts) — hỏi thẳng thầy tác giả bài này. Ô trên
  // ngay sau đoạn trả lời ngắn (excerpt), ô cuối sau thân bài.
  const q = String(article.title || '').slice(0, 90);
  const ask = seoAsk({ fam: `khao-luan:${article.category || ''}`, thay, title: 'Hỏi thầy về trường hợp của bạn', chips: chipsChung(q), prefix: q });

  // QAPage/FAQPage: bài khảo luận VỐN ĐÃ đúng hình dạng hỏi-đáp (title = câu
  // hỏi, excerpt = câu trả lời ngắn tự đứng được — theo đúng HOOK_RULES), chỉ
  // chưa khai schema. Dùng THẲNG `article.title`/`article.excerpt` — hai giá
  // trị NÀY đang render y hệt trong <h1>/.article-excerpt bên dưới — để đảm
  // bảo verbatim TUYỆT ĐỐI, không qua bước rút trích/thêm dấu hỏi nào.
  //
  // 🔑 Đây chính là bài học #361 đã ghi: "FAQ schema mà nội dung không nhìn
  // thấy được — Google phạt đúng chỗ đó". Không dùng cách rút trích H2/H3 +
  // fallback bịa câu hỏi chung chung như `nghien-cuu/[slug]` đang làm — cách
  // đó có thể phát schema cho chữ KHÔNG xuất hiện trên trang.
  const faqSchema = article.excerpt ? {
    '@context':'https://schema.org','@type':'FAQPage', mainEntity:[
      { '@type':'Question', name: article.title,
        acceptedAnswer: { '@type':'Answer', text: article.excerpt } },
    ],
  } : null;

  const schemas = JSON.stringify([
    { '@context':'https://schema.org','@type':'Article', headline:article.title, description:article.excerpt||'', url, datePublished:article.created_at, inLanguage:'vi',
      author: master
        ? {'@type':'Person',name:master.display_name,url:`${BASE_URL}/tac-gia/${master.id}`}
        : {'@type':'Organization', '@id': ORG_ID,name:'Tử Vi Minh Bảo',url:BASE_URL},
      publisher:{'@type':'Organization', '@id': ORG_ID,name:'Tử Vi Minh Bảo',url:BASE_URL,logo:{'@type':'ImageObject',url:BASE_URL+'/seal.webp'}},
      image:{'@type':'ImageObject',url:img} },
    ...(faqSchema ? [faqSchema] : []),
    { '@context':'https://schema.org','@type':'BreadcrumbList', itemListElement:[
      {'@type':'ListItem',position:1,name:'Trang Chủ',item:BASE_URL+'/'},
      {'@type':'ListItem',position:2,name:'Vấn Đáp',item:BASE_URL+'/van-dap'},
      ...(catMeta ? [{'@type':'ListItem',position:3,name:catMeta.label,item:BASE_URL+backHref}] : []),
      {'@type':'ListItem',position:catMeta?4:3,name:article.title,item:url}] },
  ]);

  return `<!DOCTYPE html><html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${title} — Tử Vi Minh Bảo</title>
<meta name="description" content="${desc}">
${tags.length ? `<meta name="keywords" content="${escHtml(tags.join(', '))}">` : ''}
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
<script type="application/ld+json">${schemas}</script>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--navy:#0F2A3D;--navy-mid:#13354F;--blue:#1455A4;--gold:#7C6942;--gold-lt:#F9F4EB;--gold-bright:#C8A96A;--text:#1a1a1a;--text-mid:#444;--text-lt:#777;--border:#D8D4CB;--border-lt:#E8E8E8;--bg:#FFFFFF;--bg-soft:#F4F2EC;--red:#C46A5E;--green:#7FA7A3}
body{font-family:'Be Vietnam Pro',Arial,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;display:flex;flex-direction:column}
.breadcrumb{background:var(--bg-soft);border-bottom:1px solid var(--border);padding:12px 40px;font-size:12px;color:var(--text-lt);display:flex;gap:8px;align-items:center}
.breadcrumb a{color:var(--text-lt);text-decoration:none}.breadcrumb a:hover{color:var(--navy)}
.breadcrumb span{color:var(--border)}
.article-wrap{flex:1;max-width:760px;margin:0 auto;padding:48px 40px 80px;width:100%}
.article-meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:20px}
.meta-cat{font-size:10px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:var(--gold)}
.meta-date{font-size:11px;color:var(--text-lt)}
.meta-tag{font-size:10px;background:var(--bg-soft);color:var(--text-lt);padding:2px 8px;border-radius:4px}
.article-title{font-family:'Noto Serif',serif;font-size:32px;color:var(--navy);font-weight:600;line-height:1.3;margin-bottom:14px}
.article-excerpt{font-size:16px;color:var(--text-lt);line-height:1.75;font-weight:300;font-style:italic;margin-bottom:32px;padding-bottom:32px;border-bottom:2px solid var(--border)}
.article-body{font-size:16px;line-height:1.9;color:var(--text-mid);font-weight:300}
.article-body h1,.article-body h2{font-family:'Noto Serif',serif;color:var(--navy);font-weight:600;margin:36px 0 14px}
.article-body h1{font-size:26px}.article-body h2{font-size:21px;padding-top:24px;border-top:1px solid var(--border)}
.article-body h3{font-size:17px;font-weight:600;color:var(--text);margin:24px 0 10px}
.article-body p{margin-bottom:16px}.article-body strong{color:var(--text);font-weight:600}
.article-body em{color:var(--gold);font-style:italic}
.article-body ul,.article-body ol{margin:12px 0 16px 24px}.article-body li{margin-bottom:6px;line-height:1.7}
.article-body blockquote{border-left:3px solid var(--gold);padding:12px 20px;margin:20px 0;background:var(--gold-lt);color:var(--text-mid);font-style:italic;border-radius:0 6px 6px 0}
.article-body code{background:var(--bg-soft);padding:2px 6px;border-radius:3px;font-family:monospace;font-size:13px;color:var(--blue)}
.article-body hr{border:none;border-top:1px solid var(--border);margin:32px 0}
.article-body a{color:var(--blue);text-decoration:underline}
.article-nav{display:flex;justify-content:space-between;margin-top:48px;padding-top:24px;border-top:1px solid var(--border)}
.article-nav a{font-size:13px;color:var(--blue);text-decoration:none}
.related-section{margin-top:48px;padding-top:32px;border-top:2px solid var(--border)}
.related-title{font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:var(--text-lt);margin-bottom:16px}
.related-list{list-style:none;border:1px solid var(--border);border-radius:6px;overflow:hidden}
.related-item{border-bottom:1px solid var(--border)}.related-item:last-child{border-bottom:none}
.related-item a{display:flex;justify-content:space-between;align-items:center;padding:11px 16px;text-decoration:none;font-size:13px;color:var(--navy);transition:background .12s;gap:12px}
.related-item a:hover{background:var(--bg-soft);color:var(--blue)}
.related-item .rel-title{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.related-item .rel-cat{font-size:10px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:var(--gold);flex-shrink:0}
.author-box{display:flex;gap:16px;align-items:flex-start;margin-top:48px;padding:20px 24px;background:var(--gold-lt);border:1px solid #e6d9c0;border-radius:10px}
.author-box-avatar{width:52px;height:52px;border-radius:50%;background:var(--navy);color:var(--gold-bright);font-family:'Noto Serif',serif;font-size:20px;font-weight:600;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden}
.author-box-avatar img{width:100%;height:100%;object-fit:cover;border-radius:50%}
.author-box-info{flex:1;min-width:0}
.author-box-label{font-size:9px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:var(--gold);margin-bottom:4px}
.author-box-name{font-family:'Noto Serif',serif;font-size:16px;font-weight:600;color:var(--navy);margin-bottom:4px}
.author-box-bio{font-size:13px;color:var(--text-lt);line-height:1.65;margin-bottom:8px}
.author-box-link{font-size:12px;color:var(--blue);text-decoration:none}.author-box-link:hover{text-decoration:underline}
.method-box{margin-top:20px;padding:22px 24px;background:var(--navy);border-radius:10px;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
.method-box p{font-size:13px;color:#c7d3da;line-height:1.6;max-width:520px;margin:0}
.method-box p b{color:#fff}
.method-box a{flex-shrink:0;background:var(--gold-bright);color:var(--navy);font-weight:700;font-size:13px;padding:10px 20px;border-radius:8px;text-decoration:none}
@keyframes spin{to{transform:rotate(360deg)}}
@media(max-width:700px){.breadcrumb,.article-wrap{padding-left:16px;padding-right:16px}.article-title{font-size:26px}.author-box{flex-direction:column;gap:12px}.method-box{flex-direction:column;align-items:flex-start}}
${ask.css}
</style>
<script src="/auth.js" defer></script>
</head>
<body>
<div id="nav-ph" style="height:60px;background:#FBFAF6"></div>
<div class="breadcrumb"><a href="/">Trang Chủ</a><span>›</span><a href="/van-dap">Vấn Đáp</a><span>›</span><a href="${backHref}">${escHtml(backLabel)}</a><span>›</span><span>${title}</span></div>
<article class="article-wrap">
  <div class="article-meta">
    ${article.category?`<span class="meta-cat">${cat}</span>`:''}
    ${article.created_at?`<span class="meta-date">${formatDate(article.created_at)}</span>`:''}
    ${tags.map((t:string)=>`<span class="meta-tag">${escHtml(t)}</span>`).join('')}
  </div>
  <h1 class="article-title">${title}</h1>
  ${article.excerpt?`<div class="article-excerpt">${escHtml(article.excerpt)}</div>`:''}
  ${ask.top}
  <div class="article-body">${body}</div>
  ${ask.end}
  ${master ? `<div class="author-box">
    <div class="author-box-avatar" data-init="${escHtml(String(master.display_name||'?')[0])}">
      <img src="/authors/${escHtml(master.id)}.jpg" alt="${escHtml(master.display_name)}"
        onerror="this.closest('.author-box-avatar').innerHTML=this.closest('.author-box-avatar').dataset.init">
    </div>
    <div class="author-box-info">
      <div class="author-box-label">Tác Giả</div>
      <div class="author-box-name">${escHtml(master.display_name)}</div>
      ${master.bio ? `<div class="author-box-bio">${escHtml(master.bio)}</div>` : ''}
      <a class="author-box-link" href="/tac-gia/${escHtml(master.id)}">Xem tất cả bài viết →</a>
    </div>
  </div>` : ''}
  <div class="method-box">
    <p><b>Câu trả lời trên đây đối chiếu với dữ liệu cuộc đời thực đã kiểm chứng</b>, không chỉ dựa vào cổ pháp lý thuyết — quy trình Tử Vi Nghiệm Chứng dùng hơn 270.000 hồ sơ từ AstroDataBank và hơn 2.000 quy tắc đã qua thẩm định của 10+ chuyên gia.</p>
    <a href="/app/luan-giai-tuvi">Xem hệ thống đọc lá số của bạn thế nào →</a>
  </div>
  <div class="article-nav"><a href="${backHref}">← Về ${escHtml(backLabel)}</a></div>
  ${related.length?`<div class="related-section"><div class="related-title">Bài Viết Liên Quan</div><ul class="related-list">${
    related.map((r:any)=>`<li class="related-item"><a href="/khao-luan/${r.slug}"><span class="rel-title">${escHtml(r.title)}</span>${r.category?`<span class="rel-cat">${escHtml(r.category)}</span>`:''}</a></li>`).join('')
  }</ul></div>`:''}
</article>
<script>
// Expose article data for related-tools.js
window._articleData = { category: ${JSON.stringify(article.category||'')}, tags: ${JSON.stringify(article.tags||[])} };
</script>
<script src="/related-tools.js"></script>
<script src="/testimonials.js"></script>
${ask.tail}
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=56" defer></script>
${HONEYPOT_LINK}</body></html>`;
}

function buildNotFound() {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">
<title>Không tìm thấy — Tử Vi Minh Bảo</title>
<link rel="icon" type="image/webp" href="/seal.webp">
<script src="/auth.js" defer></script>
</head>
<body style="font-family:sans-serif;text-align:center;padding:80px">
<h1 style="color:#0F2A3D;font-family:Georgia,serif;margin-bottom:16px">Không tìm thấy bài viết</h1>
<p style="color:#777;margin-bottom:24px">Bài viết không tồn tại hoặc đã bị xóa.</p>
<a href="/van-dap" style="color:#1455A4">← Về Vấn Đáp</a>
<script src="/track.js?v=8" defer></script><script src="/nav.js?v=56" defer></script>
</body></html>`;
}

export async function GET(request: NextRequest) {
  const { searchParams, pathname } = new URL(request.url);
  const pathSlug = pathname.split('/').filter(Boolean).pop() || '';
  const slug = pathSlug === 'khao-luan' ? '' : (pathSlug || searchParams.get('slug') || '');
  if (slug) logAiCrawlerHit(request.headers.get('user-agent'), `/khao-luan/${slug}`);

  if (!slug) return NextResponse.redirect(new URL('/van-dap', BASE_URL));

  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/khao_luan?slug=eq.${encodeURIComponent(slug)}&select=*&${PUBLISHED_ONLY}&limit=1`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    const rows = await r.json() as any[];
    if (!rows?.length) return new NextResponse(buildNotFound(), { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

    const article = rows[0];
    const sbHeaders = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
    const cat = article.category || '';
    const masterId = article.master_id || '';

    let related: any[] = [];
    let master: any = null;
    try {
      const promises: Promise<any>[] = [
        fetch(`${SUPABASE_URL}/rest/v1/khao_luan?slug=neq.${encodeURIComponent(slug)}&category=eq.${encodeURIComponent(cat)}&select=slug,title,category&${PUBLISHED_ONLY}&order=created_at.desc&limit=5`, { headers: sbHeaders })
          .then(r => r.ok ? r.json() : []),
      ];
      if (masterId) {
        promises.push(
          fetch(`${SUPABASE_URL}/rest/v1/master_profiles?id=eq.${encodeURIComponent(masterId)}&select=id,display_name,bio,discipline,greeting&limit=1`, { headers: sbHeaders })
            .then(r => r.ok ? r.json() : [])
        );
      }
      const results = await Promise.all(promises);
      const sameCat: any[] = results[0] || [];
      if (sameCat.length < 5) {
        const needed = 5 - sameCat.length;
        const otherRes = await fetch(
          `${SUPABASE_URL}/rest/v1/khao_luan?slug=neq.${encodeURIComponent(slug)}&category=neq.${encodeURIComponent(cat)}&select=slug,title,category&${PUBLISHED_ONLY}&order=created_at.desc&limit=${needed}`,
          { headers: sbHeaders }
        );
        const other = otherRes.ok ? await otherRes.json() as any[] : [];
        related = [...sameCat, ...other];
      } else {
        related = sameCat;
      }
      if (results[1]?.length) master = results[1][0];
    } catch { /* ignore */ }

    const thay: ThayCard = master
      ? { id: master.id, name: master.display_name || null, mon: master.discipline || null, greeting: master.greeting || null }
      : await fetchThayCard('co-nguyet');
    const html = buildHTML(article, slug, related, master, thay);
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch(e:unknown) {
    return new NextResponse(`<h1>Lỗi: ${(e as Error).message}</h1>`, { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
