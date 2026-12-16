// lib/composer/luan-giai-tuvi-handler.ts
// Thân route `/api/luan-giai-tuvi`. Tách khỏi `route.ts` chỉ để TIÊM được `compose` và công tắc khi test
// (Next cấm route export tên lạ; runner test không giả được ESM) — mặc định = bản THẬT, route không đổi hành vi.
//
// Thứ tự BẮT BUỘC (luật tiền): đăng nhập → ràng slug vào lá số → kiểm ĐÃ THANH TOÁN đúng slug → MỚI đọc công tắc/ghép.
// Đã thu tiền mà không dựng được bản đầy đủ (công tắc tắt · lệch lá số · thiếu khối thư viện · lỗi) ⇒ ẨN bài luận,
// trả 5xx để `refundIfSystemFailure` hoàn Lượng qua RPC add_credits.
//
// CHƯƠNG 1 MIỄN PHÍ (`preview:true`, 2026-12): KHÔNG cần đăng nhập, KHÔNG chạm sổ tiền (không đọc/không trừ/không hoàn).
// Server vẫn ghép đủ 23 chương (để biết bản đầy đủ dựng được) nhưng CHỈ gửi chương 1; chương 2–23 chỉ gửi số + tiêu đề
// (mục lục) — chữ của chương khoá KHÔNG BAO GIỜ rời server (cùng ý `previewModel()` bên hororacle).
import { NextRequest } from 'next/server';
import { err, ok, parseBody } from '@/lib/cors';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { hasAnySlugAccess, paywallDisabled } from '@/lib/billing/credits';
import { refundIfSystemFailure } from '@/lib/ops/refund';
import { getConfigValue } from '@/lib/config/appConfig';
import { composeLuanGiaiAll, composerEnabled, type ComposeAllOutcome } from '@/lib/composer';
import { LUAN_GIAI_TUVI_TOOL_ID as TOOL_ID, luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
import { ltvOrderGrantsSlug } from '@/lib/billing/ltv-orders';
import { orderTokenOf } from '@/lib/billing/ltv-http';

export interface LuanGiaiTuviDeps {
  compose: typeof composeLuanGiaiAll;
  /** true = chạy. CÙNG công tắc `luan_giai.composer` với /api/lasotuvi (một nguồn: `composerEnabled`). */
  composerOn: () => Promise<boolean>;
}

export const defaultDeps: LuanGiaiTuviDeps = {
  compose: composeLuanGiaiAll,
  composerOn: () => composerEnabled(() => getConfigValue('luan_giai.composer', 'on')),
};

/** Số chương đọc miễn phí. Chương ≤ số này gửi nguyên văn ở lượt xem thử; còn lại chỉ gửi mục lục. */
export const FREE_CHAPTERS = 1;

/** Bản xem thử: đọc lá số → ghép → cắt. Không đăng nhập, không đụng tiền. */
async function handlePreview(
  input: { laSoText: string; gioiTinh: 'nam' | 'nu'; namXem: number; birth: unknown },
  deps: LuanGiaiTuviDeps,
) {
  let on = true;
  try {
    on = await deps.composerOn();
  } catch (e) {
    console.error('[luan-giai-tuvi] preview: đọc công tắc composer hỏng, cứ chạy:', (e as Error).message);
  }
  if (!on) return err('Bản luận đang tạm dừng để bảo trì, bạn vui lòng quay lại sau ít phút.', 503);
  let r: ComposeAllOutcome;
  try {
    r = deps.compose(input);
  } catch (e) {
    console.error('[luan-giai-tuvi] preview: bộ ghép ném lỗi:', (e as Error).message);
    r = { ok: false, reason: 'exception' };
  }
  if (!r.ok) {
    console.error(`[luan-giai-tuvi] preview: không dựng được bản đầy đủ (${r.reason})`);
    return err('Chưa dựng được bản luận cho lá số này.', 500);
  }
  const free = r.chapters.filter((c) => c.n <= FREE_CHAPTERS);
  // Mục lục chương khoá: CHỈ số + khoá + tiêu đề. Tuyệt đối không kèm `markdown`.
  const locked = r.chapters.filter((c) => c.n > FREE_CHAPTERS).map((c) => ({ n: c.n, key: c.key, title: c.title }));
  return ok({ success: true, engine: 'composer', preview: true, namXem: input.namXem, chapters: free, locked, ms: r.ms });
}

export async function handleLuanGiaiTuvi(request: NextRequest, deps: LuanGiaiTuviDeps = defaultDeps) {
  const body = await parseBody(request);
  const laSoText = typeof body.laSoText === 'string' ? body.laSoText : '';
  const gioiTinh = body.gioiTinh === 'nam' || body.gioiTinh === 'nu' ? body.gioiTinh : '';
  const namXem = Number(body.namXem);
  const slug = typeof body.slug === 'string' ? body.slug : '';
  const missing = !laSoText || !gioiTinh || !Number.isInteger(namXem) || !body.birth;

  // Đường MIỄN PHÍ đi tách hẳn, TRƯỚC bước đăng nhập — không có nhánh nào của nó chạm sổ tiền.
  if (body.preview === true) {
    if (missing || !gioiTinh) return err('Thiếu dữ liệu lá số.', 400);
    return handlePreview({ laSoText, gioiTinh, namXem, birth: body.birth }, deps);
  }

  // ĐƯỜNG MÃ ĐƠN (Đợt 4 — mua lẻ bằng email + PayPal, không tài khoản): mã mở lại ký HMAC, ràng ĐÚNG slug này, đơn
  // phải đang `paid` (hoàn tiền ⇒ chết). Thứ tự giữ nguyên luật: ràng slug với lá số → chốt quyền → mới ghép. Đường này
  // không trừ/hoàn Lượng (tiền đi PayPal); ghép hỏng ⇒ 5xx, mã vẫn còn để mở lại. Mã hụt ⇒ rơi về đường đăng nhập cũ.
  const orderToken = orderTokenOf(request, body);
  if (orderToken && !missing && slug === luanGiaiTuviSlug(laSoText, gioiTinh as 'nam' | 'nu', namXem)) {
    if (await ltvOrderGrantsSlug(orderToken, slug)) {
      return composePaid({ laSoText, gioiTinh: gioiTinh as 'nam' | 'nu', namXem, birth: body.birth }, deps, async (m, s) => err(m, s));
    }
  }

  const auth = await authUserFromRequest(request);
  if ('error' in auth) return err(auth.error, auth.status);
  if (missing) return err('Thiếu dữ liệu lá số.', 400);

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

  return composePaid({ laSoText, gioiTinh: gioiTinh as 'nam' | 'nu', namXem, birth: body.birth }, deps, failed);
}

/** Bước 2–3 (công tắc → ghép đủ 23 chương) của một lượt ĐÃ CHỐT QUYỀN. `failed` quyết có hoàn Lượng hay không. */
async function composePaid(
  input: { laSoText: string; gioiTinh: 'nam' | 'nu'; namXem: number; birth: unknown },
  deps: LuanGiaiTuviDeps,
  failed: (message: string, status?: number) => Promise<Response>,
): Promise<Response> {
  const { namXem } = input;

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
    r = deps.compose(input);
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
