// lib/composer/luan-giai-tuvi-handler.ts
// Thân route `/api/luan-giai-tuvi`. Tách khỏi `route.ts` chỉ để TIÊM được `compose` và công tắc khi test
// (Next cấm route export tên lạ; runner test không giả được ESM) — mặc định = bản THẬT, route không đổi hành vi.
//
// Thứ tự BẮT BUỘC (luật tiền): đăng nhập → ràng slug vào lá số → kiểm ĐÃ THANH TOÁN đúng slug → MỚI đọc công tắc/ghép.
// Đã thu tiền mà không dựng được bản đầy đủ (công tắc tắt · lệch lá số · thiếu khối thư viện · lỗi) ⇒ ẨN bài luận,
// trả 5xx để `refundIfSystemFailure` hoàn Lượng qua RPC add_credits.
import { NextRequest } from 'next/server';
import { err, ok, parseBody } from '@/lib/cors';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { hasAnySlugAccess, paywallDisabled } from '@/lib/billing/credits';
import { refundIfSystemFailure } from '@/lib/ops/refund';
import { getConfigValue } from '@/lib/config/appConfig';
import { composeLuanGiaiAll, composerEnabled, type ComposeAllOutcome } from '@/lib/composer';
import { LUAN_GIAI_TUVI_TOOL_ID as TOOL_ID, luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';

export interface LuanGiaiTuviDeps {
  compose: typeof composeLuanGiaiAll;
  /** true = chạy. CÙNG công tắc `luan_giai.composer` với /api/lasotuvi (một nguồn: `composerEnabled`). */
  composerOn: () => Promise<boolean>;
}

export const defaultDeps: LuanGiaiTuviDeps = {
  compose: composeLuanGiaiAll,
  composerOn: () => composerEnabled(() => getConfigValue('luan_giai.composer', 'on')),
};

export async function handleLuanGiaiTuvi(request: NextRequest, deps: LuanGiaiTuviDeps = defaultDeps) {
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

  const failed = async (message: string, status = 500): Promise<Response> => {
    const res = err(message, status);
    if (!paid) return res;
    return refundIfSystemFailure(res, { toolId: TOOL_ID, userId: auth.user.id, slug, isAnonymous: auth.user.isAnonymous });
  };

  // 2) Công tắc `luan_giai.composer='off'` (tắt khẩn). Route này KHÔNG có đường LLM lùi ⇒ thay vì chạy lách công tắc,
  //    báo lỗi rõ + hoàn Lượng. Đọc config hỏng ⇒ `composerEnabled` giữ trạng thái cũ (mặc định BẬT) — người đã trả
  //    tiền không được kẹt vì config lỗi; `composerOn` ném thì coi như BẬT.
  let on = true;
  try {
    on = await deps.composerOn();
  } catch (e) {
    console.error('[luan-giai-tuvi] đọc công tắc composer hỏng, cứ chạy:', (e as Error).message);
  }
  if (!on) {
    console.error('[luan-giai-tuvi] công tắc luan_giai.composer=off ⇒ không dựng bản luận, hoàn Lượng');
    return failed('Bản luận đang tạm dừng để bảo trì, bạn vui lòng quay lại sau ít phút — lượt đã mua vẫn còn nguyên.', 503);
  }

  // 3) Ghép đủ 23 chương. Thiếu/lệch/ném lỗi ⇒ KHÔNG hiện bản thiếu.
  let r: ComposeAllOutcome;
  try {
    r = deps.compose({ laSoText, gioiTinh, namXem, birth: body.birth });
  } catch (e) {
    console.error('[luan-giai-tuvi] bộ ghép ném lỗi:', (e as Error).message);
    r = { ok: false, reason: 'exception' };
  }
  if (!r.ok) {
    console.error(`[luan-giai-tuvi] không dựng được bản đầy đủ (${r.reason})`);
    return failed('Chưa dựng được bản luận đầy đủ cho lá số này, nên hệ thống không hiển thị bản thiếu.');
  }
  return ok({ success: true, engine: 'composer', namXem, chapters: r.chapters, ms: r.ms });
}

/**
 * Xem trước (`/api/luan-giai-tuvi/preview`): cùng bộ ghép, cùng công tắc, KHÔNG kiểm quyền và KHÔNG động tới tiền.
 * Không dựng được bản đủ ⇒ 503 để trang KHÔNG mời mua thứ sẽ không giao được.
 */
export async function handleLuanGiaiTuviPreview(request: NextRequest, deps: LuanGiaiTuviDeps = defaultDeps) {
  const body = await parseBody(request);
  const laSoText = typeof body.laSoText === 'string' ? body.laSoText : '';
  const gioiTinh = body.gioiTinh === 'nam' || body.gioiTinh === 'nu' ? body.gioiTinh : '';
  const namXem = Number(body.namXem);
  if (!laSoText || laSoText.length > 40_000 || !gioiTinh || !Number.isInteger(namXem) || !body.birth) return err('Thiếu dữ liệu lá số.', 400);

  let reason = 'cong-tac-tat';
  try {
    if (await deps.composerOn()) {
      const r = deps.compose({ laSoText, gioiTinh, namXem, birth: body.birth });
      if (r.ok) return ok({ success: true, engine: 'composer', namXem, chapters: r.chapters, ms: r.ms });
      reason = r.reason;
    }
  } catch (e) {
    reason = (e as Error).message;
  }
  console.error(`[luan-giai-tuvi/preview] không dựng được bản đầy đủ (${reason})`);
  return err('Chưa dựng được bản luận đầy đủ cho lá số này. Bạn vui lòng thử lại sau ít phút.', 503);
}
