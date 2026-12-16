// app/api/lasotuvi/route.ts
// ============================================================
// 🔴 2026-12 "Gọn 0 token": route này CHỈ còn bộ ghép rule-based (lib/composer, 0 token model).
//   • KHÔNG còn đường LLM lùi: phần 1-23 do composer dựng; composer hỏng ⇒ báo lỗi + hoàn Lượng, không gọi model.
//   • Phần 24 (Tiểu Vận Năm Xem — chỉ có bản LLM) ⇒ 410, không còn cung cấp.
//   • `action=chat` (rail cũ) ⇒ 410. Hỏi Thầy đã ẩn, rail đi /api/v1/chat (có công tắc llm.runtime).
//   • Ngôn ngữ ≠ vi ⇒ 422: thư viện composer chỉ có tiếng Việt.
// Trang /app/luan-giai và /app/chu-trinh-cuoc-doi đã chuyển 308 sang /app/luan-giai-tuvi (next.config.mjs);
// route giữ lại cho trang/tab cũ còn mở. Bản LLM cũ: xem lịch sử git trước commit "Gọn 0 token".
// ============================================================
export const maxDuration = 60;

import { NextRequest } from 'next/server';
import { ok, err, options, parseBody } from '@/lib/cors';
import { requestLocale } from '@/lib/llm/locale';
import { withToolOutcome } from '@/lib/ops/tool-outcome';
import { refundIfSystemFailure } from '@/lib/ops/refund';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { previewEnabled, previewGateFor, previewIpHash } from '@/lib/billing/anon-preview';
import { hasAnySlugAccess, paywallDisabled, hasToppedUp } from '@/lib/billing/credits';
import { composeLuanGiaiPhan, composerEnabled, COMPOSER_PHAN_MIN, COMPOSER_PHAN_MAX } from '@/lib/composer';
import { getConfigValue } from '@/lib/config/appConfig';

const GONE = { error: 'tam_ngung', message: 'Phần này không còn cung cấp. Mời bạn xem bản Luận Giải Tử Vi đầy đủ.', redirect: '/app/luan-giai-tuvi' };

// ─── Route handlers ───────────────────────────────────────────
export async function OPTIONS() { return options(); }

async function runPost(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const body = await parseBody(request);

  // Rail chat cũ của route này (LLM) — đã gỡ.
  if (action === 'chat') return ok(GONE, 410);

  const { laSoText, phan, gioiTinh, slug, bundleSlug, namXem, anonId, birth } = body as {
    laSoText?: string; phan?: number; gioiTinh?: string;
    slug?: string; bundleSlug?: string; namXem?: number; anonId?: string;
    // Giờ/nơi sinh — composer cần để tự dựng lá số và đối chiếu `laSoText`. Xem lib/composer/index.ts ComposerBirthIn.
    birth?: unknown;
  };
  if (!laSoText || !phan) return err('Thiếu dữ liệu', 400);
  const phanNum = Number(phan);
  // Kiểm HỢP LỆ trước mọi cổng tiền: phần/ngôn ngữ composer không phủ thì từ chối thẳng, không thu gì.
  if (!Number.isInteger(phanNum) || phanNum < COMPOSER_PHAN_MIN || phanNum > COMPOSER_PHAN_MAX) return ok(GONE, 410);
  const locale = requestLocale(request);
  if (locale !== 'vi') return ok({ error: 'tam_ngung', message: 'Bản luận hiện chỉ có tiếng Việt.' }, 422);
  if (!birth) return err('Thiếu giờ/nơi sinh — bạn tải lại trang rồi lập lá số lại giúp nhé.', 400);

  // Chốt chặn thanh toán PHÍA SERVER — thiếu bước này thì gọi thẳng endpoint
  // (biết laSoText, tự sinh miễn phí từ an sao) là dựng bản luận 13/11 phần
  // KHÔNG GIỚI HẠN mà không cần trả tiền hay đăng nhập. Trước bản vá này route
  // KHÔNG có gate nào — thanh toán chỉ tồn tại ở CLIENT (`requireCredits` gọi
  // MỘT LẦN cho cả bó trước khi lặp fetch từng phần), server tin tuyệt đối.
  //
  // Phần 1 (tổng quan) CỐ Ý giữ MIỄN PHÍ, không đổi — đó là bản xem trước sản
  // phẩm đã có từ đầu (client không khoá phần 1 trong UI). Phần 2+ (laso) và
  // toàn bộ 14-24 (chu-trinh-cuoc-doi) đòi sở hữu MỘT trong hai slug: PHẦN vừa
  // mua lẻ (`slug` — CHỈ laso có, tiền tố `laso-p<NN>-`, tool mới sinh sau bản
  // vá này) hoặc cả BÓ (`bundleSlug` — slug ĐỊNH DẠNG CŨ, không tiền tố, giữ
  // NGUYÊN như trước bản vá: đổi định dạng slug bó sẽ mồ côi cache nội dung
  // `laso_public` VÀ quyền sở hữu của mọi người đã mua trước đây — xem
  // `lasoKey` trong CLAUDE.md, cùng họ bẫy). Cả hai trường có thể trống tuỳ
  // ngữ cảnh (mua lẻ chỉ có `slug`; mua bó/đã mở cả bó chỉ cần `bundleSlug`).
  //
  // Dùng `hasAnySlugAccess` (khớp CHÍNH XÁC từng slug), KHÔNG qua
  // `toolPaymentDenied` — hàm đó còn có đường lùi khớp THEO TIỀN TỐ tool_id
  // (`hasRecentToolPayment`, "vừa trả tiền cho tool này trong 20 phút"). Với
  // tool CHIA PHẦN, "vừa trả cho laso" không có nghĩa là "đã trả cho ĐÚNG
  // lá số/phần này" — bật đường lùi đó là cho qua mọi phần khác của MỌI lá số
  // khác trong 20 phút sau một lượt mua bất kỳ, vì slug PHẦN giờ bắt đầu bằng
  // "laso-" nên đường lùi kia SẼ khớp được nếu lỡ đi qua `toolPaymentDenied`.
  //
  // 🔴 HARD PAYWALL (2026-09-06) — LẰN RANH FREE DỜI TỪ 1 PHẦN SANG 2.
  // `FREE_PHAN` là bản xem trước: model chạy THẬT trên lá số của chính khách
  // TRƯỚC khi họ trả đồng nào, vì đó mới là thứ tạo được cái móc "đúng vl" mà
  // bảng điểm deterministic không bao giờ tạo được. Phần 3+ vẫn khoá cứng.
  //
  // 🔴 (2026-09-07, nới 2026-09-07) Chu Trình Cuộc Đời (phần 14-24, dùng CHUNG
  // route này) nay có HAI phần xem trước: ENGINE PHẦN 14 ("Tổng quan đại vận",
  // phần cục bộ 1) + PHẦN 15 ("Đại Vận 1", phần cục bộ 2) — cùng lằn ranh
  // 1→2 phần mà Henry đã chốt cho tool "laso" (xem `FREE_PHAN` ngay trên).
  // 9 phần còn lại (16-24) vẫn khoá cứng như trước — khối locked của client
  // (app-chu-trinh-cuoc-doi.html) nay gộp CHUNG một tường blur, KHÔNG còn nút
  // mở riêng từng phần, nên KHÔNG generalize xa hơn 15. `preview.free_runs`/
  // `ip_daily_cap`/`global_daily_cap` (_patches/migration-anon-preview.sql) là
  // NGÂN SÁCH DÙNG CHUNG cho mọi tool_id xem trước (laso/chu-trinh-cuoc-doi/
  // day-con/...) — một người đã hết suất ĐỜI ở tool này thì cũng hết ở tool
  // kia, đây là THIẾT KẾ (một ngân sách "làm quen sản phẩm" cho cả trang),
  // không phải bug cần tách theo tool_id.
  //
  // 🔴 (2026-09-18) DỜI LẠI TỪ 2 XUỐNG 1 — riêng cho "laso". Tầng hook kể
  // chuyện (`/api/hook-narrative`, xem hook-prompt.ts) đi CHUNG ngân sách
  // `preview.free_runs` này (`_tryHookNarrative` ở app-luan-giai.html), nên
  // giữ FREE_PHAN=2 nghĩa là một lượt submit giờ tốn 3/3 suất đời (phần 1 +
  // phần 2 + hook) — hết ngay lượt đầu. Henry chốt: bớt phần 2 văn xuôi free,
  // để hook (rẻ hơn, ~66-370đ so với ~350đ/phần) chiếm đúng suất đó — quay
  // lại đúng tổng 2 suất/lượt như trước khi có hook. KHÔNG đụng
  // `FREE_PHAN_CTCD_MIN/MAX` — hai hằng số đó của "chu-trinh-cuoc-doi", độc
  // lập với hằng số này, không đọc lại nó.
  const FREE_PHAN = 1;
  const FREE_PHAN_CTCD_MIN = 14;
  const FREE_PHAN_CTCD_MAX = 15;
  const isCtcdPreview = phanNum >= FREE_PHAN_CTCD_MIN && phanNum <= FREE_PHAN_CTCD_MAX;
  let isPreview = phanNum <= FREE_PHAN || isCtcdPreview;
  const previewToolId = isCtcdPreview ? 'chu-trinh-cuoc-doi' : 'laso';

  // 🐞 (2026-09-07, phát hiện lúc chạy final-test thật; 2026-09-10 mở rộng
  // sang phần 1-2 của laso — CÙNG lỗi, khác chỗ) Phần xem-trước KHÔNG chỉ là
  // "trước khi mua" — chúng còn NẰM TRONG phần/bó đã bán (phần 1-2 của laso
  // bán lẻ qua `slug`, phần 14-15 của Chu Trình Cuộc Đời nằm trong `bundleSlug`).
  // Khách ĐÃ MUA mà cache thiếu đúng các phần này (lượt sinh trước bị ngắt
  // giữa chừng, hoặc trước đây phần 2 còn thuộc diện trả phí) sẽ bị cầu dao
  // xem-trước (ngân sách CHUNG toàn site, trần ĐỜI) chặn MÃI MÃI dù đã trả
  // tiền — nút "↻ Thử lại" không bao giờ qua được vì suất đã hết. Khách ĐÃ SỞ
  // HỮU slug/bundleSlug thì không còn là "xem trước" nữa — cho đi thẳng đường
  // trả-tiền-thường, đừng tiêu một suất quota vốn không phải để dành cho ca này.
  const ownedSlugsForPreview = (isCtcdPreview ? [bundleSlug] : [slug, bundleSlug])
    .filter((s): s is string => !!s);
  if (isPreview && ownedSlugsForPreview.length) {
    const previewAuth = await authUserFromRequest(request);
    if (!('error' in previewAuth) && (await hasAnySlugAccess(previewAuth.user.id, ownedSlugsForPreview))) {
      isPreview = false;
    }
  }

  // Giữ lại danh tính của đường TRẢ PHÍ (không phải xem trước) để hoàn Lượng
  // nếu lượt này hỏng SAU khi đã xác nhận đã thanh toán — `paidErr` bên dưới
  // đọc biến này. Đường preview không gán biến này → không có gì để hoàn.
  let paidAuth: { id: string; isAnonymous: boolean } | null = null;
  if (!isPreview && !paywallDisabled()) {
    const auth = await authUserFromRequest(request);
    if ('error' in auth) return err(auth.error, auth.status);
    const owns = await hasAnySlugAccess(auth.user.id, [slug, bundleSlug].filter((s): s is string => !!s));
    if (!owns) return err('Lượt dùng này chưa được thanh toán.', 402);
    paidAuth = { id: auth.user.id, isAnonymous: auth.user.isAnonymous };
  }
  // S3 (track COO) — Henry 2026-09-09: một phần trong 24 phần Luận Giải hỏng
  // SAU khi đã trả tiền thì phải tự hoàn Lượng, không bắt khách tự phát hiện.
  // Không biết trước lượt mua đi qua slug PHẦN lẻ hay slug CẢ BÓ nên thử cả
  // hai — `refundIfSystemFailure` tự bỏ qua slug nào không có gì để hoàn.
  const paidErr = async (message: string, status = 500): Promise<Response> => {
    const res = err(message, status);
    if (!paidAuth) return res;
    return refundIfSystemFailure(res, {
      toolId: 'lasotuvi',
      userId: paidAuth.id,
      slug: [slug, bundleSlug].filter((s): s is string => !!s),
      isAnonymous: paidAuth.isAnonymous,
    });
  };

  // ── Đường XEM TRƯỚC: cầu dao ngân sách xem trước (không còn cache LLM — bộ ghép tự dựng lại, 0 token) ──
  // `pKey` = danh tính đã XÁC THỰC nếu có, ngược lại `anonId` client tự khai.
  // ⚠️ `anonId` KHÔNG phải danh tính (xoá localStorage là có cái mới) — nó chỉ
  // là lớp trần thứ nhất; hai lớp IP/ngày và toàn-hệ-thống/ngày trong RPC mới
  // là thứ chặn người cố tình. Xem _patches/migration-anon-preview.sql.
  if (isPreview && !paywallDisabled()) {
    // Xem trước đã TẮT (Henry 2026-12-07): chặn cả đường cache — cache trúng cũng là đọc miễn phí.
    if (!(await previewEnabled())) return ok({ error: 'Phần này cần thanh toán.', reason: 'disabled' }, 402);
    const auth = await authUserFromRequest(request);
    const pKey = 'error' in auth ? (anonId || '') : auth.user.id;
    // User đã TỪNG nạp tiền thật → bỏ qua hẳn cầu dao 3-lượt-đời (cùng luật
    // với /api/hook-narrative): tầng xem trước là phần thưởng đi kèm, không
    // phải sản phẩm bán riêng, và không được lẫn quota của khách đã trả tiền
    // với quota của khách ẩn danh. SỬA 2026-09-22: `getBalance(...) > 0` SAI
    // vì mọi user mới đăng ký đã có `signup_bonus` ngay từ đầu — xem
    // `hasToppedUp` (lib/billing/credits.ts).
    const toppedUp = 'error' in auth ? false : await hasToppedUp(auth.user.id);
    const gate = await previewGateFor(toppedUp, pKey, previewIpHash(request), previewToolId, request.headers.get('user-agent'));
    if (!gate.allowed) {
      // 402 chứ không 429: với client đây KHÔNG phải "thử lại sau" mà là "hết
      // phần miễn phí, tới lúc trả tiền" — và trang phải dựng đúng tấm tường đó
      // thay vì hiện một lỗi kỹ thuật. `reason` để phân biệt khi đọc log:
      // 'key_cap' là người này hết suất (bình thường, đúng thiết kế), còn
      // 'global_cap'/'error' là cầu dao ngân sách hoặc DB hỏng — hai thứ cần
      // biết ngay chứ không được lẫn vào nhau.
      console.error(`[lasotuvi] xem trước bị chặn (${gate.reason}) phần ${phanNum}`);
      // `reason` đi kèm response — client dùng nó để phân biệt "hết suất xem
      // trước" (key_cap/ip_cap/global_cap, đáng hiện popup mời trả phí) với lỗi
      // hệ thống thật (disabled/error, phải im lặng theo triết lý "Hỏng thì IM"
      // ở đầu `_runFreePreview`). KHÔNG đổi status/message cho client cũ chưa đọc `reason`.
      return ok({ error: 'Đã hết lượt xem trước miễn phí.', reason: gate.reason }, 402);
    }
  }

  // ── Bộ ghép rule-based — ĐỨNG SAU mọi cổng (xem trước · sở hữu slug) nên paywall không đổi một chữ ──
  if (!(await composerEnabled(() => getConfigValue('luan_giai.composer', 'on')))) {
    return paidErr('Bản luận đang tạm dừng để bảo trì, bạn vui lòng quay lại sau ít phút — lượt đã mua vẫn còn nguyên.', 503);
  }
  const c = composeLuanGiaiPhan({ phan: phanNum, laSoText, gioiTinh, namXem, birth });
  if (c.ok) return ok({ luanGiai: c.text, phan, engine: 'composer' });
  console.error(`[lasotuvi] composer không dựng được phần ${phanNum} (${c.reason}) — không còn đường LLM lùi`);
  return paidErr('Chưa dựng được phần luận này cho lá số của bạn. Bạn tải lại trang thử lại giúp nhé.');
}

// S1 (track COO) — bọc để tự ghi lượt chạy thành công/hỏng vào `events`.
// Chỉ QUAN SÁT: ngoại lệ vẫn ném lại nguyên vẹn, Response trả về không đổi.
export async function POST(request: NextRequest) {
  return withToolOutcome('lasotuvi', () => runPost(request));
}
