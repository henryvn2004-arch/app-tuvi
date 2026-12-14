// app/api/luan-giai-tuvi/pdf/route.ts
// "Tải PDF" của trang Luận Giải Tử Vi — người ĐÃ MUA lượt (khớp CHÍNH XÁC slug), KHÔNG tính tiền. Soạn lại bằng
// composer (0 token) rồi dựng bằng bộ dựng PDF dùng chung (lib/pdf/luan-giai.tsx). Chi tiết thứ tự: lib/composer/luan-giai-tuvi-pdf.ts.
import { NextRequest } from 'next/server';
import { err, options, parseBody } from '@/lib/cors';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { renderLuanGiaiPdf } from '@/lib/pdf/luan-giai';
import { pdfResponse } from '@/lib/pdf/signed-link';
import { LUAN_GIAI_TUVI_PDF_FILENAME, prepareLuanGiaiTuviPdf } from '@/lib/composer/luan-giai-tuvi-pdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function OPTIONS() {
  return options();
}

export async function POST(request: NextRequest) {
  const auth = await authUserFromRequest(request);
  if ('error' in auth) return err(auth.error, auth.status);
  const prep = await prepareLuanGiaiTuviPdf(auth.user.id, await parseBody(request));
  if (!prep.ok) return err(prep.error, prep.status);
  try {
    return pdfResponse(await renderLuanGiaiPdf(prep.input), LUAN_GIAI_TUVI_PDF_FILENAME);
  } catch (e) {
    console.error('[luan-giai-tuvi/pdf] lỗi dựng PDF', e);
    return err('Không tạo được PDF, thử lại sau ít phút.', 500);
  }
}
