// lib/billing/reading.ts
// ============================================================
// Mua THẲNG từng bản luận bằng PayPal: công tắc, sổ đơn `reading_orders`, tạo đơn PayPal, chốt đơn.
// Một cửa chốt (`settleReadingOrder`) cho CẢ trình duyệt quay về lẫn webhook. SQL: _patches/migration-reading-orders-paypal.sql.
// Mọi GET đều `cache:'no-store'` (luật đường tiền).
// ============================================================
import { waitUntil } from '@vercel/functions';
import { getConfigValue } from '@/lib/config/appConfig';
import { getStorefront } from '@/lib/config/storefront';
import { readingLinkUrl } from './reading-link';
import { hasToppedUp } from './credits';
import { getPayPalToken, PAYPAL_MODE, PAYPAL_BASE, PAYPAL_CURRENCY, VND_PER_USD } from './paypal-base';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const H = () => ({
  'Content-Type': 'application/json',
  apikey: SUPABASE_KEY || '',
  Authorization: `Bearer ${SUPABASE_KEY || ''}`,
});

export const READING_FLAG = 'billing.reading_checkout_enabled';
export const CUSTOM_PREFIX = 'read|';

/**
 * Mở cho khách? Cần: công tắc bật (thiếu khoá = tắt), `storefront.reading_mode` bật, đủ khoá PayPal + Supabase.
 * Thử sandbox: `READING_CHECKOUT_PREVIEW=1` thay công tắc CHỈ trên deploy Preview của Vercel và CHỈ khi PayPal không ở
 * `live` — công tắc `app_config` nằm trong DB dùng chung, bật nó để thử là bật luôn cho khách thật.
 */
export async function readingCheckoutEnabled(): Promise<boolean> {
  if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET || !SUPABASE_URL || !SUPABASE_KEY) return false;
  const [flag, sf] = await Promise.all([getConfigValue<boolean>(READING_FLAG, false), getStorefront()]);
  const previewTest = process.env.VERCEL_ENV === 'preview' && process.env.READING_CHECKOUT_PREVIEW === '1' && PAYPAL_MODE !== 'live';
  return (flag === true || previewTest) && sf.readingMode;
}

/**
 * Mua thẳng BẬT: số dư Lượng ẩn chỉ được tự trừ nếu ví TỪNG nạp tiền thật (`hasToppedUp`: quà, thưởng, admin cấp,
 * `topup_sandbox` không tính). Ví chưa từng nạp ⇒ đi mua PayPal như khách mới. Không sửa/xoá số dư của ai.
 */
export async function hiddenWalletBlocked(userId: string): Promise<boolean> {
  return (await readingCheckoutEnabled()) && !(await hasToppedUp(userId));
}

/** PayPal không ở `live` ⇒ tiền giả: đổi dòng +N thành `topup_sandbox` để không vào doanh thu / "đã từng nạp thật". */
async function markSandboxSale(paypalOrderId: string): Promise<void> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/credit_transactions?paypal_order_id=eq.${encodeURIComponent(paypalOrderId)}&type=eq.reading_sale`,
      { method: 'PATCH', headers: H(), body: JSON.stringify({ type: 'topup_sandbox', amount_vnd: 0 }), cache: 'no-store' },
    );
    if (!res.ok) console.error('[reading] đánh dấu sandbox lỗi', res.status, paypalOrderId);
  } catch (e) {
    console.error('[reading] đánh dấu sandbox lỗi', (e as Error).message, paypalOrderId);
  }
}

export interface NewReadingOrder {
  userId: string; toolId: string; toolType: string; slug: string; usdCents: number; credits: number;
  /** Đầu vào để dựng lại bản luận khi mở bằng link email (bản `lgtPayload()` của trang). */
  input?: Record<string, unknown> | null;
}

export async function insertReadingOrder(o: NewReadingOrder): Promise<string | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/reading_orders`, {
      method: 'POST',
      headers: { ...H(), Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: o.userId, tool_id: o.toolId, tool_type: o.toolType, slug: o.slug, usd_cents: o.usdCents, credits: o.credits,
        input: o.input || null,
      }),
      cache: 'no-store',
    });
    if (!res.ok) { console.error('[reading] ghi đơn lỗi', res.status, (await res.text()).slice(0, 200)); return null; }
    return ((await res.json()) as { id?: string }[])?.[0]?.id || null;
  } catch (e) {
    console.error('[reading] ghi đơn lỗi', (e as Error).message);
    return null;
  }
}

/** Ném lỗi nếu ghi hụt: đơn PayPal không có dòng sổ khớp thì KHÔNG được đưa khách đi trả tiền. */
export async function setPayPalOrderId(rowId: string, paypalOrderId: string): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/reading_orders?id=eq.${encodeURIComponent(rowId)}`, {
    method: 'PATCH', headers: H(), body: JSON.stringify({ paypal_order_id: paypalOrderId }), cache: 'no-store',
  });
  if (!res.ok) throw new Error('set_order_id_failed ' + res.status);
}

export async function createPayPalReadingOrder(i: {
  rowId: string; slug: string; usdCents: number; returnUrl: string; cancelUrl: string;
}): Promise<{ orderId: string; approvalUrl: string }> {
  const token = await getPayPalToken();
  const res = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': 'read-' + i.rowId },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: i.slug,
        description: 'Tử Vi Minh Bảo – Bản luận giải',
        amount: { currency_code: PAYPAL_CURRENCY, value: (i.usdCents / 100).toFixed(2) },
        custom_id: CUSTOM_PREFIX + i.rowId,
      }],
      application_context: {
        brand_name: 'Tu Vi Minh Bao',
        user_action: 'PAY_NOW',
        shipping_preference: 'NO_SHIPPING',
        return_url: i.returnUrl,
        cancel_url: i.cancelUrl,
      },
    }),
    cache: 'no-store',
  });
  if (!res.ok) {
    console.error('[reading] tạo đơn PayPal lỗi HTTP', res.status, (await res.text()).slice(0, 300));
    throw new Error('paypal_create_failed');
  }
  const order = await res.json();
  const approvalUrl = order.links?.find((l: { rel: string }) => l.rel === 'approve')?.href;
  if (!order.id || !approvalUrl) throw new Error('paypal_create_failed');
  return { orderId: order.id, approvalUrl };
}

export interface ReadingSettle { ok: boolean; status: number; settled: boolean; reason: string }
const fail = (status: number, reason: string): ReadingSettle => ({ ok: false, status, settled: false, reason });

/** Đọc đơn PayPal → (nếu APPROVED) capture → gọi RPC `reading_settle`. Lỗi tạm ⇒ status 5xx để webhook thử lại. */
export async function settleReadingOrder(paypalOrderId: string): Promise<ReadingSettle> {
  if (!/^[A-Z0-9-]{5,40}$/i.test(paypalOrderId || '')) return fail(400, 'bad_order_id');
  const token = await getPayPalToken();
  const read = () => fetch(`${PAYPAL_BASE}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
  });
  const r = await read();
  if (!r.ok) { console.error('[reading] không đọc được đơn', paypalOrderId, r.status); return fail(502, 'paypal_read_failed'); }
  let order = await r.json();
  const unit = order.purchase_units?.[0] || {};
  const customId = String(unit.custom_id || '');
  if (!customId.startsWith(CUSTOM_PREFIX)) return fail(400, 'not_reading_order');
  const rowId = customId.slice(CUSTOM_PREFIX.length);

  const rowRes = await fetch(
    `${SUPABASE_URL}/rest/v1/reading_orders?id=eq.${encodeURIComponent(rowId)}&select=usd_cents,credits,user_id,input&limit=1`,
    { headers: H(), cache: 'no-store' },
  );
  if (!rowRes.ok) return fail(502, 'db_read_failed');
  const row = ((await rowRes.json()) as { usd_cents: number; credits: number; user_id: string; input?: unknown }[])[0];
  if (!row) return fail(400, 'no_order');

  // Kiểm số tiền/tiền tệ TRƯỚC khi capture — sai thì không thu tiền của khách.
  const cents = Math.round(Number(unit.amount?.value || 0) * 100);
  const currency = String(unit.amount?.currency_code || '');
  if (cents !== row.usd_cents || currency !== PAYPAL_CURRENCY) {
    console.error('[reading] đơn PayPal lệch giá', paypalOrderId, currency, cents, 'cần', row.usd_cents);
    return fail(400, 'amount_mismatch');
  }

  if (order.status === 'APPROVED') {
    const cap = await fetch(`${PAYPAL_BASE}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, cache: 'no-store',
    });
    if (cap.ok) order = await cap.json();
    else {
      const e = await cap.json().catch(() => ({}));
      if (e?.details?.[0]?.issue !== 'ORDER_ALREADY_CAPTURED') {
        console.error('[reading] capture bị từ chối', paypalOrderId, cap.status, JSON.stringify(e));
        return fail(cap.status >= 500 ? 502 : 400, 'capture_declined');
      }
      const again = await read();
      if (!again.ok) return fail(502, 'paypal_read_failed');
      order = await again.json();
    }
  }
  const capture = order.purchase_units?.[0]?.payments?.captures?.[0];
  if (order.status !== 'COMPLETED' || !capture?.id) return fail(400, 'not_completed');
  // Capture PENDING (vd eCheck): tiền CHƯA về — chờ webhook PAYMENT.CAPTURE.COMPLETED, không mở khoá.
  if (capture.status !== 'COMPLETED') return fail(202, 'capture_pending');

  const paidCents = Math.round(Number(capture.amount?.value || 0) * 100);
  const amountVnd = Math.round((paidCents / 100) * VND_PER_USD);
  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/reading_settle`, {
    method: 'POST', headers: H(), cache: 'no-store',
    body: JSON.stringify({
      p_order_id: rowId, p_capture_id: capture.id, p_paid_cents: paidCents,
      p_currency: String(capture.amount?.currency_code || ''), p_email: order.payer?.email_address?.trim().toLowerCase() || null,
      p_amount_vnd: amountVnd,
    }),
  });
  const text = await rpc.text();
  if (!rpc.ok) { console.error('[reading] settle RPC lỗi', rpc.status, text.slice(0, 200)); return fail(500, 'settle_failed'); }
  const out = (JSON.parse(text) as { settled: boolean; reason: string }[])[0];
  const settled = !!out?.settled;
  const reason = String(out?.reason || 'unknown');
  if (settled && PAYPAL_MODE !== 'live') await markSandboxSale(paypalOrderId);
  if (settled) {
    if (PAYPAL_MODE === 'live') waitUntil(notifyPaid(row.user_id, paypalOrderId, amountVnd, row.credits));
    const buyer = String(order.payer?.email_address || '').trim().toLowerCase();
    if (buyer && row.input) waitUntil(sendReadingLinks(buyer, [rowId], 'reading-link-' + rowId));
  } else if (reason !== 'already_settled') {
    // Đã thu tiền mà không mở được (trùng lá số, thu hai lần, lệch giá) ⇒ người xem hoàn tay ở PayPal.
    console.error('[reading] ĐÃ THU nhưng không chốt:', reason, 'order=' + paypalOrderId, 'capture=' + capture.id);
  }
  return { ok: true, status: 200, settled: settled || reason === 'already_settled', reason };
}

export async function getReadingOrder(id: string): Promise<{ user_id: string; status: string; input: Record<string, unknown> | null } | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/reading_orders?id=eq.${encodeURIComponent(id)}&select=user_id,status,input&limit=1`, {
    headers: H(), cache: 'no-store',
  });
  if (!res.ok) throw new Error('order_read_failed ' + res.status);
  return ((await res.json()) as { user_id: string; status: string; input: Record<string, unknown> | null }[])[0] || null;
}

export async function paidOrderIdsByEmail(email: string): Promise<string[]> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/reading_orders?buyer_email=eq.${encodeURIComponent(email)}&status=eq.paid&input=not.is.null&select=id&order=paid_at.desc&limit=5`,
    { headers: H(), cache: 'no-store' },
  );
  if (!res.ok) throw new Error('order_search_failed ' + res.status);
  return ((await res.json()) as { id: string }[]).map((r) => r.id);
}

/** Gửi link mở lại (nạp động tầng email). Best-effort: hỏng chỉ log, đơn đã chốt không bị đụng. */
export async function sendReadingLinks(to: string, orderIds: string[], dedupeKey: string): Promise<void> {
  try {
    const [{ sendTransactionalEmail }, { renderReadingLinkMail }] = await Promise.all([
      import('@/lib/email/send'), import('@/lib/email/reading-link-mail'),
    ]);
    const mail = renderReadingLinkMail(orderIds.map(readingLinkUrl));
    const sent = await sendTransactionalEmail({ dedupeKey, template: 'reading-link', to, subject: mail.subject, html: mail.html });
    // Hàm gửi KHÔNG ném lỗi: thiếu RESEND_API_KEY (vd Preview) hay Resend từ chối chỉ trả `ok:false` — phải tự log,
    // nếu không khách trả tiền mà không nhận link và không ai biết. 'duplicate' = đã gửi rồi, không phải lỗi.
    if (!sent.ok && sent.reason !== 'duplicate') console.error('[reading] KHÔNG gửi được email link:', sent.reason, 'đơn=' + orderIds.join(','));
  } catch (e) {
    console.error('[reading] gửi email link lỗi', (e as Error).message);
  }
}

/** Đo lường + báo chủ site sau khi chốt. Best-effort, nạp động (kéo cả tầng kênh chat) — hỏng không đụng đơn đã chốt. */
async function notifyPaid(userId: string, orderId: string, amountVnd: number, credits: number): Promise<void> {
  try {
    const [{ fireServerPurchase }, { alertNewPayment }] = await Promise.all([
      import('@/lib/marketing/server-conversions'), import('@/lib/admin/alert'),
    ]);
    fireServerPurchase(userId, orderId, amountVnd);
    await alertNewPayment({ provider: 'paypal', amountVnd, credits, userId });
  } catch (e) {
    console.error('[reading] báo/đo sau chốt lỗi', (e as Error).message);
  }
}

/** PayPal hoàn tiền (PAYMENT.CAPTURE.REFUNDED): đánh dấu đơn + log. KHÔNG tự thu hồi quyền xem. */
export async function markReadingRefunded(captureId: string): Promise<boolean> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/reading_orders?paypal_capture_id=eq.${encodeURIComponent(captureId)}&status=in.(paid,paid_duplicate)`,
    {
      method: 'PATCH', headers: { ...H(), Prefer: 'return=representation' },
      body: JSON.stringify({ status: 'refunded', refunded_at: new Date().toISOString() }), cache: 'no-store',
    },
  );
  if (!res.ok) throw new Error('mark_refunded_failed ' + res.status);
  return ((await res.json()) as unknown[]).length > 0;
}
