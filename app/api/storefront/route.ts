// app/api/storefront/route.ts
// GET — cờ giao diện bán hàng cho client (public/storefront.js). Không chứa bí mật, CDN giữ 60s.
// Nguồn thật: lib/config/storefront.ts (app_config 'storefront.reading_mode' · 'storefront.chat_enabled').
import { NextResponse } from 'next/server';
import { getStorefront } from '@/lib/config/storefront';
import { readingCheckoutEnabled } from '@/lib/billing/reading';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  // `checkout`: mua thẳng bản luận đang mở ⇒ client bỏ chữ nạp/Lượng, trỏ về trang mua. Đọc hụt ⇒ false.
  const [s, checkout] = await Promise.all([getStorefront(), readingCheckoutEnabled().catch(() => false)]);
  return NextResponse.json({ ...s, checkout }, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  });
}
