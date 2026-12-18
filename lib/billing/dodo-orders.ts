// lib/billing/dodo-orders.ts
// ============================================================
// Sổ đơn Dodo (bảng `dodo_orders`) + công tắc. Chỉ nói chuyện với Supabase (service key); phần nói chuyện với Dodo ở
// `dodo.ts`. SQL: _patches/migration-dodo-reading-orders.sql.
// Mọi GET đều `cache:'no-store'` (luật đường tiền).
// ============================================================
import { getConfigValue } from '@/lib/config/appConfig';
import { getStorefront } from '@/lib/config/storefront';
import { dodoConfigured } from './dodo';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const H = () => ({
  'Content-Type': 'application/json',
  apikey: SUPABASE_KEY || '',
  Authorization: `Bearer ${SUPABASE_KEY || ''}`,
});

/**
 * Dodo có đang mở cho khách không? Cần CẢ BA: `billing.dodo_enabled` = true (thiếu khoá/đọc hụt = tắt),
 * chế độ bán bản luận (`storefront.reading_mode`) bật, và đủ khoá môi trường. Thiếu một thứ ⇒ false (fail-closed).
 */
export async function dodoEnabled(): Promise<boolean> {
  if (!dodoConfigured()) return false;
  const [flag, sf] = await Promise.all([
    getConfigValue<boolean>('billing.dodo_enabled', false),
    getStorefront(),
  ]);
  return flag === true && sf.readingMode;
}

export interface NewOrder {
  userId: string;
  toolId: string;
  toolType: string;
  slug: string;
  usdCents: number;
  credits: number;
  email?: string | null;
}

/** Ghi đơn `pending` (khách CHƯA bị thu gì). Trả id, hoặc null nếu ghi hụt. */
export async function insertPendingOrder(o: NewOrder): Promise<string | null> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/dodo_orders`, {
      method: 'POST',
      headers: { ...H(), Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: o.userId, tool_id: o.toolId, tool_type: o.toolType, slug: o.slug,
        usd_cents: o.usdCents, credits: o.credits, buyer_email: o.email || null,
      }),
      cache: 'no-store',
    });
    if (!res.ok) { console.error('[dodo] ghi đơn lỗi', res.status, (await res.text()).slice(0, 200)); return null; }
    const rows = (await res.json()) as { id?: string }[];
    return rows?.[0]?.id || null;
  } catch (e) {
    console.error('[dodo] ghi đơn lỗi', (e as Error).message);
    return null;
  }
}

export async function setSessionId(orderId: string, sessionId: string): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/dodo_orders?id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH', headers: H(), body: JSON.stringify({ dodo_session_id: sessionId }), cache: 'no-store',
    });
  } catch (e) {
    console.error('[dodo] ghi session id lỗi', (e as Error).message);
  }
}

export interface SettleResult { settled: boolean; reason: string }

/** Chốt đơn qua RPC nguyên tử. Ném lỗi khi RPC hụt (để webhook trả 5xx ⇒ Dodo thử lại). */
export async function settleReading(p: {
  orderId: string; paymentId: string; paidCents: number; taxCents: number; currency: string; email: string | null;
}): Promise<SettleResult> {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('supabase_not_configured');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/dodo_settle_reading`, {
    method: 'POST',
    headers: H(),
    body: JSON.stringify({
      p_order_id: p.orderId, p_payment_id: p.paymentId, p_paid_cents: p.paidCents, p_tax_cents: p.taxCents,
      p_currency: p.currency, p_email: p.email,
    }),
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error('settle_rpc_failed ' + res.status + ' ' + text.slice(0, 200));
  const rows = JSON.parse(text) as { settled: boolean; reason: string }[];
  const r = Array.isArray(rows) ? rows[0] : (rows as unknown as SettleResult);
  return { settled: !!r?.settled, reason: String(r?.reason || 'unknown') };
}

/** Đánh dấu đã hoàn tiền (theo payment id). Không thu hồi quyền xem tự động — chủ site quyết (xem docs). */
export async function markRefunded(paymentId: string): Promise<boolean> {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('supabase_not_configured');
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/dodo_orders?dodo_payment_id=eq.${encodeURIComponent(paymentId)}&status=in.(paid,paid_duplicate)`,
    {
      method: 'PATCH',
      headers: { ...H(), Prefer: 'return=representation' },
      body: JSON.stringify({ status: 'refunded', refunded_at: new Date().toISOString() }),
      cache: 'no-store',
    },
  );
  if (!res.ok) throw new Error('mark_refunded_failed ' + res.status);
  return ((await res.json()) as unknown[]).length > 0;
}
