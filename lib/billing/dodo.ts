// lib/billing/dodo.ts
// ============================================================
// Dodo Payments (merchant of record) — NGUỒN DUY NHẤT chạm Dodo (REST + chữ ký webhook).
//
// Dodo cấm "stored value" ⇒ KHÔNG bán Lượng/gói nạp. Mỗi thanh toán = MỘT bản luận giải có tên, giá USD do SERVER
// tính từ `tool_pricing` × `usdPerCredit()` (cùng quy tắc làm tròn LÊN cent với `usdLabel`). Khách không thấy Lượng.
//
// Tài liệu (đã đối chiếu 2026-12-17):
//   • Tạo phiên: POST {base}/checkouts — https://docs.dodopayments.com/api-reference/checkout-sessions/create
//       base: test.dodopayments.com | live.dodopayments.com; Bearer API key; body product_cart[{product_id, quantity, amount}],
//       customer, return_url, metadata; trả { session_id, checkout_url }.
//   • `amount` mỗi lượt chỉ có tác dụng với sản phẩm bật "Pay what you want" (đơn vị nhỏ nhất, vd cent):
//       https://docs.dodopayments.com/features/pay-what-you-want
//   • Webhook (Standard Webhooks): headers webhook-id / webhook-timestamp / webhook-signature, ký `${id}.${ts}.${body}`
//       bằng HMAC-SHA256, khoá = base64-decode(secret bỏ tiền tố `whsec_`), chữ ký `v1,<base64>` (nhiều giá trị cách nhau
//       bằng dấu cách), lệch giờ > 5 phút thì bỏ; thử lại tối đa 8 lần nếu không 2xx:
//       https://docs.dodopayments.com/developer-resources/webhooks
//   • Sự kiện: payment.succeeded · payment.failed · refund.succeeded; data.payment_id, data.total_amount (đơn vị nhỏ nhất),
//       data.currency, data.metadata, data.customer.email.
// ============================================================
import { createHmac, timingSafeEqual } from 'crypto';

export type DodoEnv = 'test' | 'live';

export const DODO_SITE_TAG = 'tuviminhbao';
export const WEBHOOK_TOLERANCE_SEC = 5 * 60;

export function dodoEnv(): DodoEnv {
  return (process.env.DODO_PAYMENTS_ENV || '').trim().toLowerCase() === 'live' ? 'live' : 'test';
}

export function dodoBase(env: DodoEnv = dodoEnv()): string {
  return env === 'live' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com';
}

/**
 * Mã sản phẩm Dodo (PWYW, một lần) cho một tool: `DODO_PRODUCT_IDS` = JSON {"laso":"pdt_…"} cho tên riêng từng bản,
 * rơi về `DODO_READING_PRODUCT_ID` chung. Không có ⇒ null (từ chối, KHÔNG đoán).
 */
export function dodoProductFor(toolId: string): string | null {
  try {
    const raw = process.env.DODO_PAYMENTS_PRODUCT_IDS;
    if (raw) {
      const m = JSON.parse(raw) as Record<string, unknown>;
      const v = m?.[toolId];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
  } catch {
    console.error('[dodo] DODO_PAYMENTS_PRODUCT_IDS không phải JSON hợp lệ');
  }
  const d = (process.env.DODO_PAYMENTS_READING_PRODUCT_ID || '').trim();
  return d || null;
}

/** Đủ khoá để chạy? Thiếu một thứ ⇒ coi như TẮT (fail-closed), kể cả khi công tắc app_config bật. */
export function dodoConfigured(): boolean {
  return !!(
    (process.env.DODO_PAYMENTS_API_KEY || '').trim() &&
    (process.env.DODO_PAYMENTS_WEBHOOK_SECRET || '').trim() &&
    (dodoProductFor('*') || (process.env.DODO_PAYMENTS_PRODUCT_IDS || '').trim())
  );
}

/**
 * Giá USD (cent) của một bản luận: làm tròn LÊN cent, ĐÚNG công thức `usdLabel()` (lib/billing/packages.ts) và
 * `ToolPrices.usdLabel` (client) — số khách đọc trên nút = số gửi cho Dodo.
 */
export function usdCentsFor(credits: number, rate: number | null): number {
  if (!rate || !isFinite(credits) || !isFinite(rate) || credits <= 0 || rate <= 0) return 0;
  return Math.ceil(credits * rate * 100 - 1e-9);
}

export function usdLabelFromCents(cents: number): string {
  return '$' + (cents / 100).toFixed(2);
}

/** Slug lượt mua: bắt đầu bằng ĐÚNG tool_id (luật đường tiền), ký tự an toàn, không quá dài. */
export function validSlugFor(toolId: string, slug: string): boolean {
  return (
    typeof slug === 'string' &&
    slug.length > toolId.length &&
    slug.length <= 200 &&
    slug.startsWith(toolId) &&
    /^[A-Za-z0-9_.:-]+$/.test(slug)
  );
}

/** Chỉ nhận ĐƯỜNG DẪN nội bộ (không `//`, không scheme) — tránh biến return_url thành open redirect. */
export function safeReturnPath(p: unknown): string {
  const s = typeof p === 'string' ? p : '';
  if (!s.startsWith('/') || s.startsWith('//') || s.includes('\\') || s.length > 300) return '/';
  return s;
}

/** type dòng sổ trừ — cùng quy ước `use_<tool_id gạch dưới>` của client (TOOL_TYPE) cho tool không có tên riêng. */
export function ledgerTypeFor(toolId: string): string {
  return 'use_' + toolId.replace(/-/g, '_');
}

// ── Chữ ký webhook (Standard Webhooks) ────────────────────────
function signingKey(secret: string): Buffer {
  const s = secret.trim();
  return s.startsWith('whsec_') ? Buffer.from(s.slice(6), 'base64') : Buffer.from(s, 'utf8');
}

/** Tính chữ ký `v1,<base64>` — dùng cho test và cho verify. */
export function signDodoPayload(secret: string, id: string, timestamp: string, rawBody: string): string {
  const mac = createHmac('sha256', signingKey(secret)).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return 'v1,' + mac;
}

/**
 * Soát chữ ký trên ĐÚNG chuỗi byte đã nhận. Fail-CLOSED: thiếu secret/header, lệch giờ > 5 phút, hay không khớp ⇒ false.
 * `nowMs` để test.
 */
export function verifyDodoWebhook(h: Headers, rawBody: string, secret: string | undefined, nowMs = Date.now()): boolean {
  if (!secret || !secret.trim()) {
    console.error('[dodo-webhook] thiếu DODO_PAYMENTS_WEBHOOK_SECRET — từ chối (fail-closed)');
    return false;
  }
  const id = h.get('webhook-id');
  const ts = h.get('webhook-timestamp');
  const sig = h.get('webhook-signature');
  if (!id || !ts || !sig) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(nowMs / 1000 - tsNum) > WEBHOOK_TOLERANCE_SEC) return false;

  const expected = signDodoPayload(secret, id, ts, rawBody).slice(3);
  const expBuf = Buffer.from(expected, 'base64');
  for (const part of sig.split(' ')) {
    const [ver, val] = part.split(',');
    if (ver !== 'v1' || !val) continue;
    const got = Buffer.from(val, 'base64');
    if (got.length === expBuf.length && timingSafeEqual(got, expBuf)) return true;
  }
  return false;
}

// ── REST ──────────────────────────────────────────────────────
export interface CreateCheckoutInput {
  productId: string;
  usdCents: number;
  returnUrl: string;
  email?: string | null;
  metadata: Record<string, string>;
}

/** Tạo phiên thanh toán. Ném lỗi (KHÔNG nuốt) — nơi gọi đã ghi đơn `pending`, khách chưa bị thu gì. */
export async function createDodoCheckout(i: CreateCheckoutInput): Promise<{ sessionId: string; checkoutUrl: string }> {
  const key = (process.env.DODO_PAYMENTS_API_KEY || '').trim();
  if (!key) throw new Error('dodo_not_configured');
  const body: Record<string, unknown> = {
    product_cart: [{ product_id: i.productId, quantity: 1, amount: i.usdCents }],
    return_url: i.returnUrl,
    metadata: i.metadata,
  };
  if (i.email) body.customer = { email: i.email };
  const res = await fetch(`${dodoBase()}/checkouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) {
    // Chi tiết cho CHÚNG TA (log); khách chỉ nhận câu chung ở route.
    console.error('[dodo] tạo phiên lỗi', res.status, text.slice(0, 300));
    throw new Error('dodo_create_failed');
  }
  const j = JSON.parse(text) as { session_id?: string; checkout_url?: string | null };
  if (!j.session_id || !j.checkout_url) throw new Error('dodo_create_failed');
  return { sessionId: j.session_id, checkoutUrl: j.checkout_url };
}
