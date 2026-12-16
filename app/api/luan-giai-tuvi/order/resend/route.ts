// app/api/luan-giai-tuvi/order/resend/route.ts
// "Gửi lại link": khách nhập email ⇒ server gửi link mở lại mới cho MỌI đơn đã trả của email đó.
// Chống dò tài khoản: email đúng định dạng thì LUÔN trả cùng một câu, dù có đơn hay không, dù bị chặn trần hay không;
// phần việc chạy trong `after()` nên cả thời gian trả lời cũng không lộ gì. Trần: lib/billing/ltv-orders.ts.
import { NextRequest, after } from 'next/server';
import { err, ok, options, parseBody } from '@/lib/cors';
import { ltvOrdersForResend, normalizeEmail } from '@/lib/billing/ltv-orders';
import { sendLtvResendMail } from '@/lib/billing/ltv-delivery';
import { clientIp } from '@/lib/billing/ltv-http';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function OPTIONS() {
  return options();
}

export async function POST(request: NextRequest) {
  const body = await parseBody(request);
  const email = normalizeEmail(body.email);
  if (!email) return err('Email chưa đúng định dạng.', 400);
  const ip = clientIp(request);
  after(async () => {
    try {
      const out = await ltvOrdersForResend({ email, ip });
      if (!out.limited && out.orders.length) await sendLtvResendMail(email, out.logId, out.orders);
    } catch (e) {
      console.error('[ltv-resend] hỏng:', (e as Error).message);
    }
  });
  const r = ok({ ok: true, message: 'Nếu email này đã mua bản luận giải, link mở lại sẽ đến hộp thư trong ít phút.' });
  r.headers.set('cache-control', 'no-store');
  return r;
}
