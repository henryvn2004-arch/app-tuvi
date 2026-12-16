// lib/billing/ltv-token.ts
// ============================================================
// Mã mở lại của đơn mua lẻ "Luận Giải Tử Vi" (khách KHÔNG cần tài khoản — Đợt 4, 2026-12).
//
// Dạng: `<orderId uuid>.<exp giây unix>.<hmac base64url>`, HMAC-SHA256 bằng `ORDER_LINK_SECRET` trên
// `ltv-access|<orderId>|<slug>|<exp>`. Slug KHÔNG nằm trong mã mà nằm trong CHỮ KÝ ⇒ mã của lá số A đem sang
// slug B là chữ ký sai (không cần đọc DB mới biết). Hạn nằm trong chữ ký ⇒ sửa hạn là hỏng chữ ký.
//
// Mã hợp lệ CHƯA đủ để mở bài: nơi dùng còn phải đọc đơn và đòi `status='paid'` (xem `ltvOrderGrantsSlug`) — đơn bị
// hoàn tiền (PAYMENT.CAPTURE.REFUNDED) là mã cũ chết theo, không cần danh sách thu hồi.
//
// Fail-CLOSED: thiếu `ORDER_LINK_SECRET` (hoặc ngắn hơn 16 ký tự) ⇒ không ký, không nhận mã nào — đây là cửa mở
// nội dung đã bán. KHÔNG dùng lại SUPABASE_SERVICE_KEY như lib/pdf/signed-link.ts: mã này sống cả năm và đi qua
// email, để lộ thì phải xoay được riêng nó mà không đụng khoá DB.
// ============================================================
import { createHmac, timingSafeEqual } from 'crypto';

const SCOPE = 'ltv-access';
/** Mã mở lại sống 1 năm. Khách mua một lần — link trong email phải còn mở được khi họ quay lại; "Gửi lại link" cấp mã mới. */
export const LTV_TOKEN_TTL_SEC = 365 * 24 * 3600;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function secret(): string {
  const k = (process.env.ORDER_LINK_SECRET || '').trim();
  if (k.length < 16) {
    console.error('[ltv-token] thiếu ORDER_LINK_SECRET (hoặc ngắn hơn 16 ký tự) — từ chối (fail-closed)');
    return '';
  }
  return k;
}

export const ltvTokenReady = (): boolean => (process.env.ORDER_LINK_SECRET || '').trim().length >= 16;

function sign(k: string, orderId: string, slug: string, exp: number): string {
  return createHmac('sha256', k).update(`${SCOPE}|${orderId}|${slug}|${exp}`).digest('base64url');
}

export function signLtvToken(orderId: string, slug: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const k = secret();
  if (!k) throw new Error('ORDER_LINK_SECRET chưa được cấu hình');
  if (!UUID_RE.test(orderId) || !slug) throw new Error('signLtvToken: orderId/slug không hợp lệ');
  const exp = nowSec + LTV_TOKEN_TTL_SEC;
  return `${orderId}.${exp}.${sign(k, orderId, slug, exp)}`;
}

/** Bóc orderId ra khỏi mã (CHƯA kiểm chữ ký — chỉ để biết đọc đơn nào). */
export function ltvTokenOrderId(token: unknown): string | null {
  if (typeof token !== 'string' || token.length > 200) return null;
  const id = token.split('.')[0] || '';
  return UUID_RE.test(id) ? id.toLowerCase() : null;
}

export type LtvTokenCheck =
  | { ok: true; orderId: string; exp: number }
  | { ok: false; error: 'invalid' | 'expired' | 'config' };

/** Kiểm mã cho ĐÚNG slug. Phân biệt hết hạn với giả mạo để trang nói được bước tiếp theo ("Gửi lại link"). */
export function verifyLtvToken(token: unknown, slug: string, nowSec = Math.floor(Date.now() / 1000)): LtvTokenCheck {
  const k = secret();
  if (!k) return { ok: false, error: 'config' };
  if (typeof token !== 'string' || token.length > 200 || !slug) return { ok: false, error: 'invalid' };
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, error: 'invalid' };
  const [orderId, expRaw, sig] = parts;
  const exp = Number(expRaw);
  if (!UUID_RE.test(orderId) || !/^\d{1,12}$/.test(expRaw) || !Number.isInteger(exp) || exp <= 0 || !sig) {
    return { ok: false, error: 'invalid' };
  }
  const want = Buffer.from(sign(k, orderId, slug, exp));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, error: 'invalid' };
  if (exp < nowSec) return { ok: false, error: 'expired' };
  return { ok: true, orderId: orderId.toLowerCase(), exp };
}
