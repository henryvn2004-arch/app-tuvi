// app/api/reading-pay/route.ts
// GET  ?product=<tool_id>                       — giá USD của MỘT bản luận + có đang mở không.
// POST { product, slug, returnPath }            — tạo đơn pending + đơn PayPal, trả { approvalUrl }.
// POST { action:'capture', orderId }            — trình duyệt quay về: capture + chốt (idempotent, chung cửa với webhook).
// Giá KHÔNG bao giờ lấy từ client. Tắt công tắc ⇒ GET/POST tạo đơn trả "không mở"; capture vẫn chạy cho đơn đã tạo.
import { NextRequest } from 'next/server';
import { ok, err, options, parseBody } from '@/lib/cors';
import { extractToken, getUserFromToken, hasSlugAccess } from '@/lib/billing/credits';
import { getToolPrice } from '@/lib/billing/pricing';
import { usdPerCredit } from '@/lib/billing/packages';
import { luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
import { ledgerTypeFor, safeReturnPath, usdCentsFor, usdLabelFromCents, validSlugFor } from '@/lib/billing/dodo';
import {
  createPayPalReadingOrder, insertReadingOrder, readingCheckoutEnabled, setPayPalOrderId, settleReadingOrder,
} from '@/lib/billing/reading';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const SITE_URL = 'https://www.tuviminhbao.com';
const TOOL_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

export async function OPTIONS() { return options(); }

/** Đầu vào để link email dựng lại bản luận: chỉ nhận đúng khuôn của trang, và phải khớp slug đang mua. */
function orderInput(toolId: string, slug: string, v: unknown): Record<string, unknown> | null {
  if (toolId !== 'luan-giai-tuvi' || !v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  const { laSoText, gioiTinh, namXem, birth, hoTen, ngaySinh } = b;
  if (typeof laSoText !== 'string' || (gioiTinh !== 'nam' && gioiTinh !== 'nu') || !birth) return null;
  if (JSON.stringify(b).length > 40_000 || luanGiaiTuviSlug(laSoText, gioiTinh, Number(namXem)) !== slug) return null;
  return { slug, laSoText, gioiTinh, namXem: Number(namXem), birth, hoTen: String(hoTen || '').slice(0, 100), ngaySinh: String(ngaySinh || '').slice(0, 100) };
}

async function quote(toolId: string): Promise<{ credits: number; cents: number } | null> {
  if (!TOOL_RE.test(toolId)) return null;
  const credits = await getToolPrice(toolId);
  if (credits == null || credits <= 0) return null;
  const cents = usdCentsFor(credits, await usdPerCredit());
  return cents > 0 ? { credits, cents } : null;
}

export async function GET(request: NextRequest) {
  if (!(await readingCheckoutEnabled())) return ok({ enabled: false });
  const q = await quote((request.nextUrl.searchParams.get('product') || '').trim());
  if (!q) return ok({ enabled: false });
  return ok({ enabled: true, usdCents: q.cents, label: usdLabelFromCents(q.cents) });
}

export async function POST(request: NextRequest) {
  const body = await parseBody(request);

  if (body.action === 'capture') {
    try {
      const out = await settleReadingOrder(String(body.orderId || ''));
      return out.ok ? ok({ settled: out.settled }) : err(out.reason, out.status === 202 ? 409 : out.status);
    } catch (e) {
      console.error('[reading] capture lỗi', (e as Error).message);
      return err('temporary', 500);
    }
  }

  if (!(await readingCheckoutEnabled())) return err('disabled', 404);
  const user = await getUserFromToken(extractToken(request));
  if (!user) return err('Cần đăng nhập để thanh toán.', 401);

  const toolId = String(body.product || '').trim();
  const slug = String(body.slug || '').trim();
  if (!TOOL_RE.test(toolId) || !validSlugFor(toolId, slug)) return err('Yêu cầu không hợp lệ.', 400);
  const q = await quote(toolId);
  if (!q) return err('Bản luận giải này chưa mở bán.', 400);
  if (await hasSlugAccess(user.id, slug)) return err('already_owned', 409);

  const rowId = await insertReadingOrder({
    userId: user.id, toolId, toolType: ledgerTypeFor(toolId), slug, usdCents: q.cents, credits: q.credits,
    input: orderInput(toolId, slug, body.input),
  });
  const retry = 'Chưa mở được trang thanh toán. Bạn thử lại sau giây lát nhé.';
  if (!rowId) return err(retry, 503);
  try {
    const path = safeReturnPath(body.returnPath);
    // Preview (thử sandbox) quay về đúng deploy đang thử, không nhảy sang prod.
    const origin = process.env.VERCEL_ENV === 'preview' ? request.nextUrl.origin : SITE_URL;
    const back = origin + path + (path.includes('?') ? '&' : '?');
    const o = await createPayPalReadingOrder({
      rowId, slug, usdCents: q.cents, returnUrl: back + 'read=return', cancelUrl: back + 'read=cancel',
    });
    await setPayPalOrderId(rowId, o.orderId);
    return ok({ approvalUrl: o.approvalUrl, label: usdLabelFromCents(q.cents) });
  } catch (e) {
    console.error('[reading] tạo đơn thất bại, row=' + rowId, (e as Error).message);
    return err(retry, 502);
  }
}
