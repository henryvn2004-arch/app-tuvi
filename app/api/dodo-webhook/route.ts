// app/api/dodo-webhook/route.ts
// ============================================================
// Webhook Dodo Payments — NƠI DUY NHẤT ghi nhận đã thu tiền (trình duyệt quay về KHÔNG chốt gì, chỉ chờ).
// Chữ ký Standard Webhooks, fail-closed. Chống trùng: `dodo_orders.dodo_payment_id` UNIQUE + khoá dòng trong
// `dodo_settle_reading` (xem _patches/migration-dodo-reading-orders.sql).
//
// Mã trả về: 401 chữ ký sai · 5xx chỉ khi LỖI TẠM (RPC/mạng) để Dodo thử lại (tối đa 8 lần) · còn lại 200,
// kể cả khi không chốt được vì lý do nghiệp vụ (đã log `console.error` để chủ site xử lý tay).
// ============================================================
import { NextRequest } from 'next/server';
import { DODO_SITE_TAG, verifyDodoWebhook } from '@/lib/billing/dodo';
import { markRefunded, settleReading } from '@/lib/billing/dodo-orders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const raw = await request.text(); // ĐÚNG chuỗi byte đã nhận — chữ ký tính trên nó.
  if (!verifyDodoWebhook(request.headers, raw, process.env.DODO_PAYMENTS_WEBHOOK_SECRET)) {
    console.error('[dodo-webhook] 401 — chữ ký sai/thiếu/quá hạn');
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let ev: { type?: string; data?: Record<string, any> };
  try { ev = JSON.parse(raw); } catch { return Response.json({ ok: true, ignored: 'bad_json' }); }
  const type = String(ev?.type || '');
  const d = (ev?.data || {}) as Record<string, any>;
  const meta = (d.metadata || {}) as Record<string, unknown>;

  // Tài khoản Dodo có thể dùng chung nhiều site: chỉ nhận sự kiện của MÌNH.
  if (type === 'payment.succeeded' || type === 'payment.failed') {
    if (meta.site !== DODO_SITE_TAG) return Response.json({ ok: true, ignored: 'other_site' });
  }

  try {
    if (type === 'payment.succeeded') {
      const orderId = String(meta.order_id || '');
      const paymentId = String(d.payment_id || '');
      if (!UUID.test(orderId) || !paymentId) {
        console.error('[dodo-webhook] payment.succeeded thiếu order_id/payment_id', paymentId);
        return Response.json({ ok: true, ignored: 'no_order' });
      }
      const r = await settleReading({
        orderId, paymentId,
        paidCents: Number(d.total_amount) || 0,
        // Dodo cộng thuế LÊN TRÊN giá: total = giá + thuế. RPC trừ thuế rồi mới so với giá đã chốt.
        taxCents: Number(d.tax) || 0,
        currency: String(d.currency || ''),
        email: typeof d.customer?.email === 'string' ? d.customer.email : null,
      });
      if (!r.settled && r.reason !== 'already_settled') {
        // Cần người xem: thu thiếu/sai tiền tệ/trùng lá số/thu hai lần một đơn → hoàn tiền tay ở bảng điều khiển Dodo.
        console.error('[dodo-webhook] KHÔNG chốt được', r.reason, 'order=' + orderId, 'payment=' + paymentId);
      }
      return Response.json({ ok: true, settled: r.settled, reason: r.reason });
    }

    if (type === 'refund.succeeded') {
      const paymentId = String(d.payment_id || '');
      if (paymentId) {
        const done = await markRefunded(paymentId);
        console.error('[dodo-webhook] hoàn tiền', paymentId, done ? 'đã đánh dấu đơn' : 'không thấy đơn');
      }
      return Response.json({ ok: true });
    }

    if (type === 'payment.failed') {
      console.error('[dodo-webhook] payment.failed', String(d.payment_id || ''));
      return Response.json({ ok: true });
    }
  } catch (e) {
    console.error('[dodo-webhook] lỗi tạm, để Dodo thử lại:', (e as Error).message);
    return Response.json({ error: 'temporary' }, { status: 500 });
  }

  return Response.json({ ok: true, ignored: type || 'unknown' });
}
