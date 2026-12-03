// app/api/v1/nghiem-chung/[slug]/route.ts — hồ sơ Nghiệm Chứng dạng JSON (lib/nghiem-chung/du-lieu.ts).
// Cho site đọc lại (Hororacle) hiển thị đúng trang /nghiem-chung/<slug> · /xac-dinh-gio-sinh/<slug> mà không chép
// engine. Dữ liệu ĐÃ công khai trên hai trang HTML đó ⇒ không cần key; 0 token LLM, chỉ engine deterministic.
// CDN giữ một ngày (hồ sơ đổi chậm, cron thêm hồ sơ MỚI chứ không sửa cũ); hết hạn vẫn phát bản cũ trong lúc tính lại.
import { NextRequest, NextResponse } from 'next/server';
import { CORS_HEADERS, options } from '@/lib/cors';
import { duLieuHoSo } from '@/lib/nghiem-chung/du-lieu';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export { options as OPTIONS };

const SLUG_RE = /^[a-z0-9-]{1,90}$/;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return NextResponse.json({ error: 'bad_slug' }, { status: 400, headers: CORS_HEADERS });
  const d = await duLieuHoSo(slug);
  if (!d) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: { ...CORS_HEADERS, 'Cache-Control': 'public, s-maxage=300' } });
  return NextResponse.json(d, {
    headers: { ...CORS_HEADERS, 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' },
  });
}
