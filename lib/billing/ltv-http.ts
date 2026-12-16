// lib/billing/ltv-http.ts
// Lớp HTTP mỏng dùng chung cho các route đơn mua lẻ Luận Giải Tử Vi (`/api/luan-giai-tuvi/order*`) và cho chính
// `/api/luan-giai-tuvi` + `/pdf`: đọc mã mở lại (thân yêu cầu TRƯỚC, cookie SAU) và đặt cookie sau khi chốt.
import type { NextRequest } from 'next/server';
import { LTV_TOKEN_TTL_SEC } from './ltv-token';

export const LTV_COOKIE = 'ltv_access';

/** Mã mở lại của yêu cầu: `body.orderToken` nếu có, không thì cookie HttpOnly đặt lúc chốt đơn. */
export function orderTokenOf(request: NextRequest, body: Record<string, unknown>): string {
  if (typeof body.orderToken === 'string' && body.orderToken) return body.orderToken;
  try {
    return request.cookies.get(LTV_COOKIE)?.value || '';
  } catch {
    return '';
  }
}

/** Cookie chỉ gửi kèm các route Luận Giải Tử Vi; HttpOnly — script trang không đọc được (trang giữ bản riêng trong
 *  localStorage để biết mã nào thuộc lá số nào). */
export function ltvCookieHeader(token: string): string {
  return `${LTV_COOKIE}=${encodeURIComponent(token)}; Path=/api/luan-giai-tuvi; Max-Age=${LTV_TOKEN_TTL_SEC}; HttpOnly; Secure; SameSite=Lax`;
}

export function clientIp(request: Request): string {
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real;
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}
