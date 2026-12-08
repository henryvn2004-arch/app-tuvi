// app/api/luan-giai-tuvi/route.ts
// "Luận Giải Tử Vi" (tool_id = luan-giai-tuvi): 23 chương do bộ ghép rule-based (lib/composer, 0 token model).
//
// Thứ tự BẮT BUỘC (luật tiền): đăng nhập → kiểm ĐÃ THANH TOÁN đúng slug của lá số này → MỚI ghép.
// Đã thu tiền mà không dựng được bản đầy đủ (lệch lá số · thiếu khối thư viện · lỗi) ⇒ ẨN bài luận, trả 5xx để
// `refundIfSystemFailure` hoàn Lượng qua RPC add_credits. Người đã mua mở lại ⇒ cùng slug ⇒ không trừ lần hai.
export const maxDuration = 30;

import { NextRequest } from 'next/server';
import { ok, err, options, parseBody } from '@/lib/cors';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { hasAnySlugAccess, paywallDisabled } from '@/lib/billing/credits';
import { refundIfSystemFailure } from '@/lib/ops/refund';
import { withToolOutcome } from '@/lib/ops/tool-outcome';
import { composeLuanGiaiAll } from '@/lib/composer';
import { LUAN_GIAI_TUVI_TOOL_ID as TOOL_ID, luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';

async function runPost(request: NextRequest) {
  const auth = await authUserFromRequest(request);
  if ('error' in auth) return err(auth.error, auth.status);

  const body = await parseBody(request);
  const laSoText = typeof body.laSoText === 'string' ? body.laSoText : '';
  const gioiTinh = body.gioiTinh === 'nam' || body.gioiTinh === 'nu' ? body.gioiTinh : '';
  const namXem = Number(body.namXem);
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!laSoText || !gioiTinh || !Number.isInteger(namXem) || !body.birth) return err('Thiếu dữ liệu lá số.', 400);

  // Slug phải ĐÚNG slug của lá số này — không cho đem slug đã mua của lá số khác sang mở bản luận này.
  if (slug !== luanGiaiTuviSlug(laSoText, gioiTinh, namXem)) return err('Mã lượt dùng không khớp lá số.', 400);

  // 1) CHỐT THANH TOÁN — trước mọi bước ghép. Khớp CHÍNH XÁC slug (không dùng đường lùi theo tiền tố 20 phút của
  //    toolPaymentDenied: slug đã ràng với lá số, đường lùi đó chỉ mở được lá số KHÁC trong 20 phút sau một lượt mua).
  let paid = false;
  if (!paywallDisabled()) {
    if (!(await hasAnySlugAccess(auth.user.id, [slug]))) return err('Lượt dùng này chưa được thanh toán.', 402);
    paid = true;
  }

  const failed = async (message: string): Promise<Response> => {
    const res = err(message, 500);
    if (!paid) return res;
    return refundIfSystemFailure(res, { toolId: TOOL_ID, userId: auth.user.id, slug, isAnonymous: auth.user.isAnonymous });
  };

  // 2) Ghép đủ 23 chương. Thiếu/lệch ⇒ KHÔNG hiện bản thiếu khối.
  const r = composeLuanGiaiAll({ laSoText, gioiTinh, namXem, birth: body.birth });
  if (!r.ok) {
    console.error(`[luan-giai-tuvi] không dựng được bản đầy đủ (${r.reason})`);
    return failed('Chưa dựng được bản luận đầy đủ cho lá số này, nên hệ thống không hiển thị bản thiếu.');
  }
  return ok({ success: true, engine: 'composer', namXem, chapters: r.chapters, ms: r.ms });
}

export async function OPTIONS() {
  return options();
}

export async function POST(request: NextRequest) {
  return withToolOutcome(TOOL_ID, () => runPost(request));
}
