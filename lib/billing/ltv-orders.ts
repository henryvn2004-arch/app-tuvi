// lib/billing/ltv-orders.ts
// ============================================================
// Đơn mua lẻ "Luận Giải Tử Vi" bằng email + PayPal USD, KHÔNG cần tài khoản (Đợt 4, 2026-12; khuôn của hororacle
// lib/shop/orders.ts). Bảng `ltv_orders` + `ltv_resend_log`: `_patches/migration-luan-giai-tuvi-orders.sql`.
//
// 🔴 CỬA CHỐT DUY NHẤT: `settleLtvOrder`. Trình duyệt (`/api/luan-giai-tuvi/order/capture`) và webhook PayPal
// (`/api/paypal-webhook`) đều đi qua nó, có thể trong cùng một mili-giây. Luật (giống `settlePayPalTopup`):
//   • DÒNG SỔ ĐI TRƯỚC làm mutex: UPDATE có điều kiện (`paypal_capture_id IS NULL` và status chưa chốt) — Postgres
//     khoá dòng nên đúng MỘT lượt đổi được nó; UNIQUE(paypal_capture_id) là sàn bên dưới (một capture không chốt
//     được hai đơn). Hiệu ứng (mã mở lại, email) đi SAU, và chỉ là hệ quả của dòng `paid`.
//   • Số tiền so với giá ghi TRÊN ĐƠN lúc tạo (không so với giá hôm nay); lệch ⇒ `amount_mismatch`, không giao gì.
//   • Hoàn tiền (PAYMENT.CAPTURE.REFUNDED) ⇒ `refunded` ⇒ mọi mã mở lại của đơn chết theo (`ltvOrderGrantsSlug`).
//
// GIÁ (một nguồn, server quyết): `tool_pricing['luan-giai-tuvi']` (đã áp khuyến mãi qua `getToolPrice`) × đơn giá USD
// của 1 Lượng (`usdPerCredit()`, suy từ credit_packages bậc hai), làm tròn LÊN cent — ĐÚNG phép `usdLabel()` mà mọi ô
// giá "~$X" đang hiện. NGOẠI LỆ: có `app_config['luan_giai_tuvi.price_usd']` (giá tròn Henry chốt) thì khoá đó THẮNG; khi
// bật mua lẻ, trang chủ + trang Luận Giải hiện giá lấy từ GET /api/luan-giai-tuvi/order (cùng hàm này). Đọc hụt ⇒ KHÔNG bán.
// ============================================================
import { createHmac } from 'crypto';
import { getToolPrice } from './pricing';
import { usdPerCredit } from './packages';
import {
  PAYPAL_CURRENCY,
  PayPalError,
  captureOf,
  capturePayPalCheckoutOrder,
  createPayPalCheckoutOrder,
  getPayPalOrder,
  type PayPalCapture,
} from './paypal';
import { signLtvToken, verifyLtvToken, ltvTokenOrderId } from './ltv-token';
import { getConfigValue } from '@/lib/config/appConfig';
import { LUAN_GIAI_TUVI_TOOL_ID } from '@/lib/composer/luan-giai-tuvi-slug';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const SITE = 'https://tuviminhbao.com';
export const LTV_PAGE_PATH = '/app/luan-giai-tuvi';
export const GUEST_CHECKOUT_KEY = 'luan_giai_tuvi.guest_checkout';

export type LtvStatus = 'created' | 'paid' | 'denied' | 'refunded' | 'amount_mismatch';

/** Dữ liệu lá số lưu kèm đơn: đủ để soạn lại 23 chương + PDF lúc chốt (webhook không có trình duyệt) và để link
 *  "mở lại" dựng lại đúng form. Trang này không lưu kết quả ở đâu khác. */
export interface LtvPayload {
  laSoText: string;
  gioiTinh: 'nam' | 'nu';
  namXem: number;
  birth: unknown;
  hoTen: string;
  ngaySinh: string;
  form: Record<string, unknown> | null;
}

export interface LtvOrderRow {
  id: string;
  slug: string;
  email: string;
  amount_usd: string | number;
  currency: string;
  status: LtvStatus;
  paypal_order_id: string | null;
  paypal_capture_id: string | null;
  paid_amount: string | number | null;
  paid_currency: string | null;
  payload: LtvPayload;
  created_at: string;
  paid_at: string | null;
  refunded_at: string | null;
}

// ── Supabase (service key, mọi lượt `no-store`) ─────────────────
export class SbError extends Error {
  constructor(
    public status: number,
    public pgCode: string,
    message: string,
  ) {
    super(message);
  }
}

const sbHeaders = (prefer?: string): Record<string, string> => ({
  'Content-Type': 'application/json',
  apikey: SUPABASE_KEY || '',
  Authorization: `Bearer ${SUPABASE_KEY || ''}`,
  ...(prefer ? { Prefer: prefer } : {}),
});

const qs = (q: Record<string, string>) => new URLSearchParams(q).toString();

async function sbFail(label: string, res: Response): Promise<SbError> {
  const text = await res.text().catch(() => '');
  let code = '';
  try {
    code = String((JSON.parse(text) as { code?: string }).code || '');
  } catch {
    code = '';
  }
  console.error(`[ltv-orders] ${label} HTTP ${res.status} code=${code}`, text.slice(0, 400));
  return new SbError(res.status, code, `${label} failed (${res.status} ${code})`);
}

function needDb(): void {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new SbError(500, '', 'Supabase chưa cấu hình');
}

async function sbSelect<T>(table: string, q: Record<string, string>): Promise<T[]> {
  needDb();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs(q)}`, { headers: sbHeaders(), cache: 'no-store' });
  if (!res.ok) throw await sbFail(`select ${table}`, res);
  return (await res.json()) as T[];
}

async function sbInsert<T>(table: string, row: Record<string, unknown>): Promise<T[]> {
  needDb();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: sbHeaders('return=representation'),
    cache: 'no-store',
    body: JSON.stringify(row),
  });
  if (!res.ok) throw await sbFail(`insert ${table}`, res);
  return (await res.json()) as T[];
}

/** PATCH có điều kiện. `return=representation` là BẮT BUỘC: mảng rỗng = không dòng nào khớp (thua lượt giành). */
async function sbUpdate<T>(table: string, where: Record<string, string>, patch: Record<string, unknown>): Promise<T[]> {
  needDb();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${qs(where)}`, {
    method: 'PATCH',
    headers: sbHeaders('return=representation'),
    cache: 'no-store',
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw await sbFail(`update ${table}`, res);
  return (await res.json()) as T[];
}

// ── Công tắc + giá ──────────────────────────────────────────────
const isOn = (v: unknown) => v === true || ['on', 'true', '1'].includes(String(v).toLowerCase());

/** `app_config['luan_giai_tuvi.guest_checkout']`. Thiếu khoá / đọc hụt = TẮT ⇒ trang giữ paywall Lượng cũ. */
export async function guestCheckoutEnabled(): Promise<boolean> {
  return isOn(await getConfigValue<unknown>(GUEST_CHECKOUT_KEY, 'off'));
}

/** Làm tròn LÊN cent — cùng phép `usdLabel()` (lib/billing/packages.ts) và `ToolPrices.vndLabel()`. */
export function usdFromCredits(credits: number, rate: number): string | null {
  if (!(credits > 0) || !(rate > 0) || !isFinite(credits * rate)) return null;
  return (Math.ceil(credits * rate * 100 - 1e-9) / 100).toFixed(2);
}

/** `app_config['luan_giai_tuvi.price_usd']` (Henry chốt 2026-12-16: 9). CÓ khoá hợp lệ ⇒ đây là giá DUY NHẤT của đường
 *  mua lẻ (giá tròn, sửa bằng SQL không cần deploy); thiếu/sai ⇒ lùi về phép quy Lượng → USD bên dưới. */
export const PRICE_USD_KEY = 'luan_giai_tuvi.price_usd';
export function usdFromConfig(v: unknown): string | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (!(n > 0) || !isFinite(n) || n > 1000) return null;
  return (Math.round(n * 100) / 100).toFixed(2);
}

/** Giá USD của một bản trọn bộ NGAY LÚC NÀY, hoặc null (tool tắt / đọc hụt / miễn phí) ⇒ không bán. */
export async function ltvPriceUsd(): Promise<string | null> {
  const fixed = usdFromConfig(await getConfigValue<unknown>(PRICE_USD_KEY, null));
  if (fixed) {
    // Tool tắt thì không bán, kể cả khi có giá USD.
    const credits = await getToolPrice(LUAN_GIAI_TUVI_TOOL_ID);
    return credits == null ? null : fixed;
  }
  const credits = await getToolPrice(LUAN_GIAI_TUVI_TOOL_ID);
  if (credits == null || credits <= 0) return null;
  return usdFromCredits(credits, await usdPerCredit());
}

/** 12.50 vs "12.5" vs 12.500: so bằng cent nguyên. */
export function sameMoney(a: unknown, b: unknown): boolean {
  const ca = Math.round(Number(a) * 100);
  const cb = Math.round(Number(b) * 100);
  return Number.isFinite(ca) && Number.isFinite(cb) && ca === cb;
}

// ── Email + đường dẫn ───────────────────────────────────────────
export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().toLowerCase();
  // `*` là ký tự đại diện của PostgREST — địa chỉ có nó không phải người mua thật, chặn từ cửa vào.
  if (e.length > 254 || e.includes('*') || !/^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[a-z]{2,}$/.test(e)) return null;
  return e;
}

export function reopenUrl(token: string): string {
  return `${SITE}${LTV_PAGE_PATH}?order=${encodeURIComponent(token)}`;
}

// ── Đọc / ghi đơn ───────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getLtvOrder(id: string): Promise<LtvOrderRow | null> {
  if (!UUID_RE.test(id)) return null;
  return (await sbSelect<LtvOrderRow>('ltv_orders', { id: `eq.${id}`, select: '*', limit: '1' }))[0] || null;
}

export async function getLtvOrderByPayPalId(paypalOrderId: string): Promise<LtvOrderRow | null> {
  if (!/^[A-Z0-9]{5,40}$/i.test(paypalOrderId)) return null;
  return (
    (await sbSelect<LtvOrderRow>('ltv_orders', { paypal_order_id: `eq.${paypalOrderId}`, select: '*', limit: '1' }))[0] ||
    null
  );
}

/**
 * Tạo dòng đơn (status `created`, giá CHỐT lên đơn) rồi đơn PayPal. `custom_id = ltv|<id>` là thứ webhook đọc để
 * biết đây không phải đơn nạp Lượng; `reference_id` = slug (bắt đầu bằng đúng tool_id — luật slug thanh toán).
 */
export async function createLtvOrder(input: {
  slug: string;
  email: string;
  amountUsd: string;
  payload: LtvPayload;
  landing?: 'card' | 'paypal';
}): Promise<{ orderId: string; paypalOrderId: string; approvalUrl: string }> {
  if (!input.slug.startsWith(`${LUAN_GIAI_TUVI_TOOL_ID}-`)) throw new Error('slug phải bắt đầu bằng tool_id');
  const [row] = await sbInsert<LtvOrderRow>('ltv_orders', {
    slug: input.slug,
    email: input.email,
    amount_usd: input.amountUsd,
    currency: PAYPAL_CURRENCY,
    status: 'created',
    payload: input.payload,
    terms_accepted_at: new Date().toISOString(),
  });
  if (!row?.id) throw new Error('ltv_orders: insert không trả dòng');
  const back = `${SITE}${LTV_PAGE_PATH}`;
  const pp = await createPayPalCheckoutOrder({
    requestId: `ltv-create-${row.id}`,
    referenceId: input.slug,
    customId: `ltv|${row.id}`,
    description: 'Tu Vi Minh Bao - Luan Giai Tu Vi (23 chuong)',
    amountUsd: input.amountUsd,
    returnUrl: `${back}?ltv_order=${row.id}`,
    cancelUrl: `${back}?ltv_cancel=${row.id}`,
    landing: input.landing,
  });
  const attached = await sbUpdate<LtvOrderRow>(
    'ltv_orders',
    { id: `eq.${row.id}`, status: 'eq.created', paypal_order_id: 'is.null' },
    { paypal_order_id: pp.id },
  );
  if (attached.length !== 1) throw new Error('ltv_orders: không gắn được paypal_order_id');
  return { orderId: row.id, paypalOrderId: pp.id, approvalUrl: pp.approvalUrl };
}

// ── CỬA CHỐT ────────────────────────────────────────────────────
export type LtvSettleResult =
  | { ok: true; state: 'settled' | 'already'; order: LtvOrderRow; token: string }
  | { ok: false; code: 'not_found' | 'not_completed' | 'amount_mismatch' | 'conflict' | 'refunded' };

export async function settleLtvOrder(input: {
  orderId: string;
  capture: PayPalCapture;
  origin: 'browser' | 'webhook';
}): Promise<LtvSettleResult> {
  const { capture } = input;
  const order = await getLtvOrder(input.orderId);
  if (!order) {
    console.error(`[ltv-settle] ${input.origin}: không có đơn ${input.orderId} cho capture ${capture.id}`);
    return { ok: false, code: 'not_found' };
  }
  if (capture.status !== 'COMPLETED' || !capture.id) return { ok: false, code: 'not_completed' };

  const matches = capture.amount?.currency_code === order.currency && sameMoney(capture.amount?.value, order.amount_usd);

  // Lượt GIÀNH. Đúng một bên đổi được dòng; UNIQUE(paypal_capture_id) là sàn bên dưới.
  let claimed: LtvOrderRow[];
  try {
    claimed = await sbUpdate<LtvOrderRow>(
      'ltv_orders',
      { id: `eq.${order.id}`, paypal_capture_id: 'is.null', status: 'in.(created,denied)' },
      {
        status: matches ? 'paid' : 'amount_mismatch',
        paypal_capture_id: capture.id,
        paid_amount: capture.amount?.value ?? null,
        paid_currency: capture.amount?.currency_code ?? null,
        paid_at: new Date().toISOString(),
      },
    );
  } catch (e) {
    if (e instanceof SbError && e.pgCode === '23505') {
      console.error(`[ltv-settle] capture ${capture.id} đã gắn với một đơn KHÁC (đơn ${order.id})`);
      return { ok: false, code: 'conflict' };
    }
    throw e;
  }

  let current: LtvOrderRow;
  let state: 'settled' | 'already';
  if (claimed.length === 1) {
    current = claimed[0];
    state = 'settled';
  } else {
    const fresh = await getLtvOrder(order.id);
    if (!fresh) return { ok: false, code: 'not_found' };
    if (fresh.paypal_capture_id !== capture.id) {
      // Một capture THỨ HAI trên đơn đã chốt = khách trả hai lần ⇒ cần hoàn tay.
      console.error(
        `[ltv-settle] đơn ${order.id} đã chốt bằng capture ${fresh.paypal_capture_id}; bỏ capture thừa ${capture.id} (CẦN HOÀN TAY)`,
      );
      return { ok: false, code: 'conflict' };
    }
    current = fresh;
    state = 'already';
  }

  if (current.status === 'amount_mismatch') {
    if (state === 'settled') {
      console.error(
        `[ltv-settle] LỆCH SỐ TIỀN đơn ${order.id} capture ${capture.id}: báo ${order.amount_usd} ${order.currency}, ` +
          `thu ${capture.amount?.value} ${capture.amount?.currency_code}. Không giao gì — soát và hoàn tay.`,
      );
    }
    return { ok: false, code: 'amount_mismatch' };
  }
  if (current.status === 'refunded') return { ok: false, code: 'refunded' };
  if (current.status !== 'paid') return { ok: false, code: 'not_completed' };
  return { ok: true, state, order: current, token: signLtvToken(current.id, current.slug) };
}

/**
 * Đưa một đơn PayPal về trạng thái đã chốt: đọc đơn, capture nếu mới ở APPROVED (PayPal-Request-Id theo dòng đơn ⇒
 * capture gọi lại không thu hai lần), rồi qua `settleLtvOrder`. Dùng chung cho trình duyệt và webhook
 * CHECKOUT.ORDER.APPROVED. `pending` = PayPal đang soát giao dịch — webhook CAPTURE.COMPLETED sẽ chốt sau.
 */
export async function finalizeLtvPayPalOrder(
  order: LtvOrderRow,
  origin: 'browser' | 'webhook',
): Promise<LtvSettleResult | { ok: false; code: 'pending' }> {
  if (!order.paypal_order_id) return { ok: false, code: 'not_found' };
  let pp = await getPayPalOrder(order.paypal_order_id);
  if (pp.status === 'APPROVED') {
    try {
      pp = await capturePayPalCheckoutOrder(order.paypal_order_id, `ltv-capture-${order.id}`);
    } catch (e) {
      // Bên chậm chân (trình duyệt hoặc webhook) nhận ORDER_ALREADY_CAPTURED: tiền đã thu thật ⇒ đọc lại rồi chốt.
      if (!(e instanceof PayPalError) || e.issue !== 'ORDER_ALREADY_CAPTURED') throw e;
      pp = await getPayPalOrder(order.paypal_order_id);
    }
  }
  const capture = captureOf(pp);
  if (!capture || capture.status !== 'COMPLETED') return { ok: false, code: 'pending' };
  return settleLtvOrder({ orderId: order.id, capture, origin });
}

/** PAYMENT.CAPTURE.DENIED: ghi lại nếu đơn chưa chốt (khách vẫn thử lại bằng nguồn tiền khác được). */
export async function markLtvDenied(orderId: string): Promise<void> {
  await sbUpdate('ltv_orders', { id: `eq.${orderId}`, status: 'eq.created' }, { status: 'denied' });
}

/** PAYMENT.CAPTURE.REFUNDED ⇒ thu hồi. false = không đơn nào mang capture này (không phải đơn Luận Giải). */
export async function markLtvRefunded(captureId: string): Promise<boolean> {
  if (!captureId) return false;
  const rows = await sbUpdate<LtvOrderRow>(
    'ltv_orders',
    { paypal_capture_id: `eq.${captureId}`, status: 'in.(paid,amount_mismatch)' },
    { status: 'refunded', refunded_at: new Date().toISOString() },
  );
  if (rows.length) {
    console.log(`[ltv-orders] đơn ${rows[0].id} đã hoàn tiền ⇒ thu hồi quyền mở`);
    return true;
  }
  // Đã `refunded` từ lượt trước vẫn tính là đã xử lý.
  return (await sbSelect<LtvOrderRow>('ltv_orders', { paypal_capture_id: `eq.${captureId}`, select: 'id', limit: '1' })).length > 0;
}

// ── Quyền mở theo mã ────────────────────────────────────────────
/** Mã hợp lệ cho ĐÚNG slug này VÀ đơn đang `paid`. Mọi đường hụt (mã sai, hết hạn, hoàn tiền, DB lỗi) ⇒ false. */
export async function ltvOrderGrantsSlug(token: unknown, slug: string): Promise<boolean> {
  const v = verifyLtvToken(token, slug);
  if (!v.ok) return false;
  try {
    const order = await getLtvOrder(v.orderId);
    return !!order && order.slug === slug && order.status === 'paid';
  } catch (e) {
    console.error('[ltv-orders] đọc đơn để kiểm quyền hỏng:', (e as Error).message);
    return false;
  }
}

/** Mã → đơn đã trả (để link "mở lại" dựng lại form). Mã phải khớp slug GHI TRÊN ĐƠN. */
export async function ltvOrderFromToken(
  token: unknown,
): Promise<{ ok: true; order: LtvOrderRow } | { ok: false; error: 'invalid' | 'expired' | 'config' | 'revoked' }> {
  const id = ltvTokenOrderId(token);
  if (!id) return { ok: false, error: 'invalid' };
  const order = await getLtvOrder(id);
  if (!order) return { ok: false, error: 'invalid' };
  const v = verifyLtvToken(token, order.slug);
  if (!v.ok) return { ok: false, error: v.error };
  if (order.status !== 'paid') return { ok: false, error: 'revoked' };
  return { ok: true, order };
}

// ── "Gửi lại link" ──────────────────────────────────────────────
export const RESEND_PER_EMAIL_PER_HOUR = 3;
export const RESEND_PER_IP_PER_HOUR = 10;
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_ORDERS_PER_RESEND = 5;

function rlHash(kind: 'email' | 'ip', value: string): string {
  const k = (process.env.ORDER_LINK_SECRET || '').trim();
  if (k.length < 16) throw new Error('ORDER_LINK_SECRET chưa được cấu hình');
  return createHmac('sha256', k).update(`ltv-resend-${kind}|${value}`).digest('hex');
}

/**
 * Trần chống dò: chèn dòng log TRƯỚC rồi mới đếm (hai lượt song song không cùng lọt dưới trần); bị chặn thì lật dòng
 * của mình về allowed=false. Email/IP chỉ lưu dạng HMAC. Trả danh sách đơn ĐÃ TRẢ của email (tối đa 5) hoặc 'limited'.
 * KHÔNG tự gửi — nơi gọi gửi, để bài kiểm tách được phần chọn đơn khỏi phần thư.
 */
export async function ltvOrdersForResend(input: {
  email: string;
  ip: string;
}): Promise<{ limited: true } | { limited: false; logId: number; orders: LtvOrderRow[] }> {
  const email = normalizeEmail(input.email);
  if (!email) return { limited: false, logId: 0, orders: [] };
  const emailHash = rlHash('email', email);
  const ipHash = rlHash('ip', input.ip || 'unknown');
  const [log] = await sbInsert<{ id: number }>('ltv_resend_log', { email_hash: emailHash, ip_hash: ipHash, allowed: true });
  if (!log) throw new Error('ltv_resend_log: insert không trả dòng');
  const since = new Date(Date.now() - RESEND_WINDOW_MS).toISOString();
  const count = async (col: 'email_hash' | 'ip_hash', v: string) =>
    (
      await sbSelect<{ id: number }>('ltv_resend_log', {
        [col]: `eq.${v}`,
        allowed: 'eq.true',
        created_at: `gte.${since}`,
        select: 'id',
        limit: '100',
      })
    ).length;
  if ((await count('email_hash', emailHash)) > RESEND_PER_EMAIL_PER_HOUR || (await count('ip_hash', ipHash)) > RESEND_PER_IP_PER_HOUR) {
    await sbUpdate('ltv_resend_log', { id: `eq.${log.id}` }, { allowed: false });
    return { limited: true };
  }
  // Email đã lowercase lúc tạo đơn ⇒ so `eq` chính xác, không cần ilike.
  const orders = await sbSelect<LtvOrderRow>('ltv_orders', {
    email: `eq.${email}`,
    status: 'eq.paid',
    select: '*',
    order: 'paid_at.desc',
    limit: String(MAX_ORDERS_PER_RESEND),
  });
  return { limited: false, logId: log.id, orders };
}
