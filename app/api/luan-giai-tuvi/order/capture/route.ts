// app/api/luan-giai-tuvi/order/capture/route.ts
// Trình duyệt quay về từ PayPal (`?ltv_order=<id>&token=<paypal order id>`) và báo "đã duyệt"; SERVER capture và chốt
// qua `finalizeLtvPayPalOrder` → `settleLtvOrder` — CÙNG cửa mà webhook đi (lib/billing/ltv-orders.ts), chịu gọi trùng.
// Thành công ⇒ trả mã mở lại (+ cookie HttpOnly) và gửi thư xác nhận kèm PDF (sau khi trả lời, qua waitUntil).
import { NextRequest } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { err, ok, options, parseBody } from '@/lib/cors';
import { finalizeLtvPayPalOrder, getLtvOrder } from '@/lib/billing/ltv-orders';
import { deliverLtvOrder } from '@/lib/billing/ltv-delivery';
import { signLtvToken } from '@/lib/billing/ltv-token';
import { ltvCookieHeader } from '@/lib/billing/ltv-http';
import { PayPalError, humanIssueMessage } from '@/lib/billing/paypal';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function OPTIONS() {
  return options();
}

function paid(token: string, slug: string): Response {
  const r = ok({ status: 'paid', accessToken: token, slug });
  r.headers.set('cache-control', 'no-store');
  r.headers.append('set-cookie', ltvCookieHeader(token));
  return r;
}

export async function POST(request: NextRequest) {
  const body = await parseBody(request);
  const orderId = String(body.orderId || '');
  const paypalOrderId = String(body.paypalOrderId || '');
  if (!orderId || !paypalOrderId) return err('Thiếu mã đơn.', 400);

  try {
    const order = await getLtvOrder(orderId);
    // Không tin cặp id do client ghép: đơn PayPal phải đúng là đơn đã gắn vào dòng này lúc tạo.
    if (!order || order.paypal_order_id !== paypalOrderId) return err('Không tìm thấy đơn.', 404);
    if (order.status === 'paid') return paid(signLtvToken(order.id, order.slug), order.slug); // tải lại trang cảm ơn
    if (order.status === 'refunded') return err('Đơn này đã được hoàn tiền.', 409);

    const out = await finalizeLtvPayPalOrder(order, 'browser');
    if (!out.ok) {
      if (out.code === 'pending') return ok({ status: 'pending' });
      if (out.code === 'not_found') return err('Không tìm thấy đơn.', 404);
      // amount_mismatch / conflict / refunded đã log trong settleLtvOrder. Tiền có thể đã thu ⇒ nói khách liên hệ, kèm mã đơn.
      return err(`Thanh toán cần được kiểm tra lại. Bạn liên hệ hỗ trợ kèm mã đơn ${order.id.slice(0, 8)} để được xử lý.`, 409);
    }
    if (out.state === 'settled') waitUntil(deliverLtvOrder(out.order));
    return paid(out.token, out.order.slug);
  } catch (e) {
    if (e instanceof PayPalError) return err(humanIssueMessage(e.issue), 422);
    console.error('[ltv-capture] hỏng:', (e as Error).message);
    return err('Chưa xác nhận được thanh toán. Nếu tiền đã bị trừ, đơn sẽ tự được xác nhận trong ít phút — bạn tải lại trang sau.', 500);
  }
}
