// lib/billing/reading-link.ts
// Link ký tên để mở lại/tải PDF bản luận đã mua trên máy khác (không cần tài khoản), giống hororacle.
// Chữ ký HMAC trên (mã đơn, hạn) — khoá suy từ SUPABASE_SERVICE_KEY kèm nhãn mục đích (không thêm biến môi trường;
// đổi service key thì link cũ hết hiệu lực, khách xin link mới). Link chỉ mở ĐÚNG đơn đó.
import { createHmac, timingSafeEqual } from 'crypto';

export const LINK_TTL_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mac(orderId: string, exp: number): string {
  const key = createHmac('sha256', process.env.SUPABASE_SERVICE_KEY || '').update('reading-link-v1').digest();
  return createHmac('sha256', key).update(`${orderId}.${exp}`).digest('base64url');
}

export function signReadingToken(orderId: string, now = Date.now()): string {
  const exp = now + LINK_TTL_MS;
  return `${orderId}.${exp}.${mac(orderId, exp)}`;
}

/** Mã đơn nếu chữ ký đúng và chưa hết hạn; ngược lại null. */
export function readReadingToken(token: string, now = Date.now()): string | null {
  if (!process.env.SUPABASE_SERVICE_KEY) return null;
  const [id, expRaw, sig] = String(token || '').split('.');
  const exp = Number(expRaw);
  if (!UUID.test(id || '') || !Number.isFinite(exp) || exp < now || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(id, exp));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

export const readingLinkUrl = (orderId: string) =>
  `https://www.tuviminhbao.com/api/reading-pay/link?t=${encodeURIComponent(signReadingToken(orderId))}`;
