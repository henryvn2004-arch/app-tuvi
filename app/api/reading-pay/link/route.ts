// app/api/reading-pay/link/route.ts
// GET ?t=<token>  — tải PDF bản luận của đúng đơn đó (không cần đăng nhập; token ký, hạn 24h).
// GET             — form xin gửi lại link.
// POST { email }  — gửi link cho các đơn đã trả của email đó. LUÔN trả cùng một câu (chống dò email), gửi nền, mỗi
//                   email tối đa một thư mỗi 10 phút (mutex `email_log`).
import { createHash } from 'crypto';
import { NextRequest } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { ok, options, parseBody } from '@/lib/cors';
import { readReadingToken } from '@/lib/billing/reading-link';
import { getReadingOrder, paidOrderIdsByEmail, sendReadingLinks } from '@/lib/billing/reading';
import { renderLuanGiaiPdf } from '@/lib/pdf/luan-giai';
import { LUAN_GIAI_TUVI_PDF_FILENAME, prepareLuanGiaiTuviPdf } from '@/lib/composer/luan-giai-tuvi-pdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function OPTIONS() { return options(); }

const page = (body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Bản luận giải</title></head>
<body style="font-family:system-ui,sans-serif;max-width:480px;margin:40px auto;padding:0 16px;line-height:1.6">${body}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } },
  );

const FORM = `<h2>Gửi lại link bản luận / Resend your link</h2>
<p>Nhập email đã dùng khi trả tiền qua PayPal. / Enter the email you paid with on PayPal.</p>
<form id="f"><input id="e" type="email" required style="width:100%;padding:10px;font-size:16px"><button style="margin-top:10px;padding:10px 20px">Gửi / Send</button></form>
<p id="m"></p>
<script>document.getElementById('f').onsubmit=async function(ev){ev.preventDefault();var m=document.getElementById('m');m.textContent='…';
try{var r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('e').value})});var j=await r.json();m.textContent=j.message||'';}catch(e){m.textContent='Lỗi kết nối / Connection error';}};</script>`;

export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t');
  if (!t) return page(FORM);
  const expired = () => page(`<p>Link không hợp lệ hoặc đã hết hạn. / This link is invalid or has expired.</p>${FORM}`, 410);
  const id = readReadingToken(t);
  if (!id) return expired();
  try {
    const order = await getReadingOrder(id);
    if (!order || order.status !== 'paid' || !order.input) return expired();
    const prep = await prepareLuanGiaiTuviPdf(order.user_id, order.input);
    if (!prep.ok) return page(`<p>${prep.error}</p>`, prep.status);
    const pdf = await renderLuanGiaiPdf(prep.input);
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${LUAN_GIAI_TUVI_PDF_FILENAME}"`,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (e) {
    console.error('[reading] mở link lỗi', (e as Error).message);
    return page('<p>Chưa tạo được PDF, thử lại sau ít phút. / Could not create the PDF, please try again shortly.</p>', 500);
  }
}

export async function POST(request: NextRequest) {
  const body = await parseBody(request);
  const email = String(body.email || '').trim().toLowerCase();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && email.length <= 200) {
    waitUntil((async () => {
      try {
        const ids = await paidOrderIdsByEmail(email);
        if (!ids.length) return;
        const bucket = Math.floor(Date.now() / 600_000);
        await sendReadingLinks(email, ids, `reading-resend-${createHash('sha256').update(email).digest('hex').slice(0, 24)}-${bucket}`);
      } catch (e) {
        console.error('[reading] gửi lại link lỗi', (e as Error).message);
      }
    })());
  }
  return ok({ message: 'Nếu email này đã mua bản luận, link sẽ được gửi trong vài phút. / If this email bought a reading, a link is on its way.' });
}
