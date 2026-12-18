// app/api/storefront/route.ts
// GET — cờ giao diện bán hàng cho client (public/storefront.js). Không chứa bí mật, CDN giữ 60s.
// Nguồn thật: lib/config/storefront.ts (app_config 'storefront.reading_mode' · 'storefront.chat_enabled').
import { NextResponse } from 'next/server';
import { getStorefront } from '@/lib/config/storefront';
import { dodoEnabled } from '@/lib/billing/dodo-orders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  // `dodo`: Dodo đang mở cho khách (công tắc + reading_mode + đủ khoá) ⇒ client bỏ chữ nạp Lượng, trỏ về trang mua bản luận.
  // Đọc hụt ⇒ false (giữ chữ và đường cũ).
  const [s, dodo] = await Promise.all([getStorefront(), dodoEnabled().catch(() => false)]);
  return NextResponse.json({ ...s, dodo }, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  });
}
