// app/api/luan-giai-tuvi/email-pdf/route.ts
// "Gửi PDF qua email" của trang Luận Giải Tử Vi — bấm tay, người ĐÃ MUA lượt, KHÔNG tính tiền.
// Công tắc `app_config['luan_giai_tuvi.email_pdf']` (thiếu khoá = TẮT, fail-closed). Gửi qua `sendTransactionalEmail`
// (mutex `email_log`) với khoá chống trùng theo (user, slug): bấm lại cùng lá số chỉ gửi MỘT lần.
import { NextRequest } from 'next/server';
import { ok, err, options, parseBody } from '@/lib/cors';
import { getUserFromSupabaseToken } from '@/lib/admin/auth';
import { getConfigValue } from '@/lib/config/appConfig';
import { sendTransactionalEmail } from '@/lib/email/send';
import { renderLuanGiaiTuviMail } from '@/lib/email/i18n';
import { renderLuanGiaiPdf } from '@/lib/pdf/luan-giai';
import { LUAN_GIAI_TUVI_PDF_FILENAME, prepareLuanGiaiTuviPdf } from '@/lib/composer/luan-giai-tuvi-pdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export const EMAIL_SWITCH_KEY = 'luan_giai_tuvi.email_pdf';
const isOn = (v: unknown) => v === true || ['on', 'true', '1'].includes(String(v).toLowerCase());

export async function OPTIONS() {
  return options();
}

/** Trang hỏi công tắc để quyết định có hiện nút "Gửi PDF qua email" (thiếu khoá = tắt). Không lộ dữ liệu gì khác. */
export async function GET() {
  return ok({ enabled: isOn(await getConfigValue<unknown>(EMAIL_SWITCH_KEY, 'off')) });
}

export async function POST(request: NextRequest) {
  const token = (request.headers.get('authorization') || '').replace('Bearer ', '').trim();
  const user = await getUserFromSupabaseToken(token);
  if (!user?.id) return err('Unauthorized', 401);
  if (!user.email) return err('Tài khoản chưa có email — hãy "Lưu tài khoản" bằng email rồi gửi lại.', 400);
  if (!isOn(await getConfigValue<unknown>(EMAIL_SWITCH_KEY, 'off'))) return err('Tính năng gửi PDF qua email chưa mở.', 503);

  const prep = await prepareLuanGiaiTuviPdf(user.id, await parseBody(request));
  if (!prep.ok) return err(prep.error, prep.status);

  try {
    const pdf = await renderLuanGiaiPdf(prep.input);
    const mail = renderLuanGiaiTuviMail(prep.input.hoTen);
    const result = await sendTransactionalEmail({
      dedupeKey: `pdf-luan-giai-tuvi-${user.id}-${prep.slug}`,
      template: 'luan-giai-tuvi-pdf',
      to: user.email,
      subject: mail.subject,
      html: mail.html,
      userId: user.id,
      locale: 'vi',
      attachments: [{ filename: LUAN_GIAI_TUVI_PDF_FILENAME, content: pdf.toString('base64') }],
    });
    if (!result.ok) {
      if (result.reason === 'duplicate') return ok({ success: true, duplicate: true });
      if (result.reason === 'no_mailbox') return err('Tài khoản này không có hộp thư thật — hãy "Lưu tài khoản" bằng email rồi gửi lại.', 400);
      console.error('[luan-giai-tuvi/email-pdf] gửi không được:', result.reason);
      return err('Chưa gửi được email, thử lại sau ít phút.', 500);
    }
    return ok({ success: true });
  } catch (e) {
    console.error('[luan-giai-tuvi/email-pdf] lỗi dựng/gửi PDF', e);
    return err('Không tạo được PDF, thử lại sau ít phút.', 500);
  }
}
