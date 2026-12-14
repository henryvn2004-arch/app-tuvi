// app/nghiem-chung/[slug]/route.ts — hồ sơ giờ sinh KIỂM CHỨNG. Khuôn trang ở
// lib/nghiem-chung/trang-ho-so.ts (dùng chung với /xac-dinh-gio-sinh/[slug]).
// Ngôn ngữ đọc từ header `x-tvmb-locale` (proxy W4 bóc tiền tố /<locale> rồi gắn) ⇒ cùng một đường dẫn nội bộ phát
// ra nhiều ngôn ngữ. PHẢI dynamic: ISR khoá theo đường dẫn, không theo header — để `revalidate` là một bản dịch
// bị cache thành trang của ngôn ngữ khác. Bộ nhớ đệm vẫn do `Cache-Control: s-maxage` của response lo (CDN theo URL gốc).
export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { localeFromHeaders } from '@/lib/i18n/locales';
import { trangHoSo } from '@/lib/nghiem-chung/trang-ho-so';
import { khoPhucVu } from '@/lib/kho/trang-route';

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const slug = (await params).slug;
  const locale = localeFromHeaders(req.headers);
  // Thư viện người nổi tiếng (kho): cờ app_config['kho.trang'] — thiếu khoá = TẮT ⇒ chạy đường cũ bên dưới nguyên văn.
  const kho = await khoPhucVu(slug, 'nghiem-chung', locale);
  if (kho) return kho;
  return trangHoSo(slug, 'nghiem-chung', locale);
}
