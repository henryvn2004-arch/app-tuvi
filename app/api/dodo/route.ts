// app/api/dodo/route.ts
// GET  /api/dodo?product=<tool_id>   — báo giá USD của MỘT bản luận (server tính) + Dodo có đang mở không.
// POST /api/dodo                     — { product, slug, returnPath } → tạo đơn pending + phiên Dodo, trả { checkoutUrl }.
//
// Fail-CLOSED: công tắc `billing.dodo_enabled` thiếu/đọc hụt, chế độ bán bản luận tắt, hay thiếu khoá ⇒ 404 `disabled`.
// Giá KHÔNG bao giờ lấy từ client: `tool_pricing` (đã áp khuyến mãi) × `usdPerCredit()`, làm tròn LÊN cent.
// Lượng không xuất hiện ở bất cứ chuỗi nào trả cho khách.
import { NextRequest } from 'next/server';
import { ok, err, options, parseBody } from '@/lib/cors';
import { extractToken, getUserFromToken, hasSlugAccess } from '@/lib/billing/credits';
import { getToolPrice } from '@/lib/billing/pricing';
import { usdPerCredit } from '@/lib/billing/packages';
import {
  createDodoCheckout, dodoProductFor, safeReturnPath, DODO_SITE_TAG, ledgerTypeFor, usdCentsFor, usdLabelFromCents, validSlugFor,
} from '@/lib/billing/dodo';
import { dodoEnabled, insertPendingOrder, setSessionId } from '@/lib/billing/dodo-orders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const SITE_URL = 'https://www.tuviminhbao.com';
const TOOL_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

export async function OPTIONS() { return options(); }

async function quote(toolId: string): Promise<{ credits: number; cents: number } | null> {
  if (!TOOL_RE.test(toolId)) return null;
  const credits = await getToolPrice(toolId);
  if (credits == null || credits <= 0) return null;
  const cents = usdCentsFor(credits, await usdPerCredit());
  return cents > 0 ? { credits, cents } : null;
}

export async function GET(request: NextRequest) {
  if (!(await dodoEnabled())) return ok({ enabled: false });
  const toolId = (request.nextUrl.searchParams.get('product') || '').trim();
  const q = await quote(toolId);
  if (!q || !dodoProductFor(toolId)) return ok({ enabled: false });
  return ok({ enabled: true, usdCents: q.cents, label: usdLabelFromCents(q.cents) });
}

export async function POST(request: NextRequest) {
  if (!(await dodoEnabled())) return err('disabled', 404);

  const user = await getUserFromToken(extractToken(request));
  if (!user) return err('Cần đăng nhập để thanh toán.', 401);

  const body = await parseBody(request);
  const toolId = String(body.product || '').trim();
  const slug = String(body.slug || '').trim();
  if (!TOOL_RE.test(toolId) || !validSlugFor(toolId, slug)) return err('Yêu cầu không hợp lệ.', 400);

  const productId = dodoProductFor(toolId);
  const q = await quote(toolId);
  if (!productId || !q) return err('Bản luận giải này chưa mở bán.', 400);

  // Đã sở hữu đúng lá số này rồi ⇒ KHÔNG thu lần hai.
  if (await hasSlugAccess(user.id, slug)) return err('already_owned', 409);

  const email = !user.isAnonymous && user.email && !/@chat\.tuviminhbao\.com$/i.test(user.email) ? user.email : null;
  const orderId = await insertPendingOrder({
    userId: user.id, toolId, toolType: ledgerTypeFor(toolId), slug, usdCents: q.cents, credits: q.credits, email,
  });
  if (!orderId) return err('Chưa tạo được đơn thanh toán. Bạn thử lại sau giây lát nhé.', 503);

  try {
    const sep = safeReturnPath(body.returnPath);
    const returnUrl = SITE_URL + sep + (sep.includes('?') ? '&' : '?') + 'dodo=return';
    const s = await createDodoCheckout({
      productId, usdCents: q.cents, returnUrl, email,
      metadata: { site: DODO_SITE_TAG, order_id: orderId, tool_id: toolId },
    });
    await setSessionId(orderId, s.sessionId);
    return ok({ checkoutUrl: s.checkoutUrl, usdCents: q.cents, label: usdLabelFromCents(q.cents) });
  } catch (e) {
    // createDodoCheckout đã log lỗi HTTP; dòng này bắt phần còn lại (JSON hỏng, mạng) — đường tiền không được nuốt im.
    console.error('[dodo] tạo phiên thất bại, order=' + orderId, (e as Error).message);
    return err('Chưa mở được trang thanh toán. Bạn thử lại sau giây lát nhé.', 502);
  }
}
