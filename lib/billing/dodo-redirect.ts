// lib/billing/dodo-redirect.ts
// ============================================================
// Khi Dodo BẬT (`dodoEnabled()` = công tắc `billing.dodo_enabled` + `storefront.reading_mode` + đủ khoá), khách chỉ
// mua TỪNG bản luận giải — không còn nạp Lượng (Dodo cấm stored value). Hai đường nạp cũ chuyển thẳng về trang mua:
//   /topup.html · /topup · /app/nap-luong  (cả bản có tiền tố ngôn ngữ /ja/…)  →  /app/luan-giai-tuvi
// Dodo TẮT / thiếu khoá / đọc hụt ⇒ KHÔNG chuyển ⇒ topup.html chạy như cũ (đường thanh toán lùi). Fail-OPEN cố ý:
// đây là cổng điều hướng, không phải cổng tiền — lỗi đọc cờ không được khoá khách khỏi đường trả tiền duy nhất còn lại.
// File topup.html và sổ Lượng nội bộ KHÔNG đổi.
// ============================================================
import { NextResponse, type NextRequest } from 'next/server';
import { isLocale } from '@/lib/i18n/locales';

export const TOPUP_PATHS = new Set(['/topup.html', '/topup', '/app/nap-luong']);
/** Trang mua bản luận (cùng đích với CTA trang chủ và `LANDING` của public/storefront.js). */
export const READING_LANDING = '/app/luan-giai-tuvi';

/** Đường dẫn đích nếu `pathname` là một đường nạp (giữ tiền tố ngôn ngữ trừ vi), ngược lại null. Thuần, không mạng. */
export function topupRedirectTarget(pathname: string): string | null {
  const seg = pathname.split('/')[1] || '';
  let prefix = '';
  let rest = pathname;
  // `/vi/...` đã có luật riêng ở proxy.ts (308 về URL không tiền tố) — để nó đi trước.
  if (isLocale(seg) && seg !== 'vi') {
    prefix = '/' + seg;
    rest = pathname.slice(prefix.length) || '/';
  }
  rest = rest.replace(/\/+$/, '') || '/';
  return TOPUP_PATHS.has(rest) ? prefix + READING_LANDING : null;
}

export async function maybeTopupRedirect(
  req: NextRequest,
  isEnabled: () => Promise<boolean>,
): Promise<NextResponse | null> {
  const to = topupRedirectTarget(req.nextUrl.pathname);
  if (!to) return null;
  let on = false;
  try {
    on = await isEnabled();
  } catch (e) {
    console.error('[dodo-redirect] đọc cờ lỗi — giữ đường nạp cũ:', (e as Error).message);
  }
  if (!on) return null;
  const url = req.nextUrl.clone();
  url.pathname = to;
  url.search = '';
  const res = NextResponse.redirect(url, 307);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
