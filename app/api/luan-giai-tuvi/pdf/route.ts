// app/api/luan-giai-tuvi/pdf/route.ts
// "Tải PDF" của trang Luận Giải Tử Vi — người ĐÃ MUA lượt (khớp CHÍNH XÁC slug), KHÔNG tính tiền. Soạn lại bằng
// composer (0 token) rồi dựng bằng bộ dựng PDF dùng chung (lib/pdf/luan-giai.tsx). Chi tiết thứ tự: lib/composer/luan-giai-tuvi-pdf.ts.
import { NextRequest } from 'next/server';
import { err, options, parseBody } from '@/lib/cors';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { renderLuanGiaiPdf } from '@/lib/pdf/luan-giai';
import { pdfResponse } from '@/lib/pdf/signed-link';
import { LUAN_GIAI_TUVI_PDF_FILENAME, prepareLuanGiaiTuviPdf } from '@/lib/composer/luan-giai-tuvi-pdf';
import { orderTokenOf } from '@/lib/billing/ltv-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function OPTIONS() {
  return options();
}

export async function POST(request: NextRequest) {
  const body = await parseBody(request);
  // Đơn mua lẻ (Đợt 4): có mã mở lại thì không cần đăng nhập; mã phải ràng ĐÚNG slug + đơn đang `paid` (kiểm ở prepare).
  const orderToken = orderTokenOf(request, body);
  const auth = request.headers.get('authorization')?.replace('Bearer', '').trim() ? await authUserFromRequest(request) : null;
  const userId = auth && !('error' in auth) ? auth.user.id : '';
  if (!userId && !orderToken) return err(auth && 'error' in auth ? auth.error : 'Unauthorized', auth && 'error' in auth ? auth.status : 401);
  const access = { userId, orderToken };
  const prep = await prepareLuanGiaiTuviPdf(access, body);
  if (!prep.ok) return err(prep.error, prep.status);
  try {
    return pdfResponse(await renderLuanGiaiPdf(prep.input), LUAN_GIAI_TUVI_PDF_FILENAME);
  } catch (e) {
    console.error('[luan-giai-tuvi/pdf] lỗi dựng PDF', e);
    return err('Không tạo được PDF, thử lại sau ít phút.', 500);
  }
}
