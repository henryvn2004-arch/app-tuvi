// app/api/storefront/route.ts
// GET — cờ giao diện bán hàng cho client (public/storefront.js). Không chứa bí mật, CDN giữ 60s.
// Nguồn thật: lib/config/storefront.ts (app_config 'storefront.reading_mode' · 'storefront.chat_enabled').
import { NextResponse } from 'next/server';
import { getStorefront } from '@/lib/config/storefront';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getStorefront();
  return NextResponse.json(s, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  });
}
