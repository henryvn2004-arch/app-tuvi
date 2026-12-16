// app/api/luan-giai-tuvi/order/route.ts
// Mua lẻ "Luận Giải Tử Vi" bằng email + PayPal USD, KHÔNG cần tài khoản (Đợt 4, 2026-12). Logic tiền: lib/billing/ltv-orders.ts.
//
//   GET                → { enabled, priceUsd }: công tắc `luan_giai_tuvi.guest_checkout` + giá SERVER quyết (client chỉ hiện lại).
//   GET ?token=<mã>    → dữ liệu lá số của đơn ĐÃ TRẢ (link "mở lại" trong email dựng lại đúng form).
//   POST               → kiểm slug/email/đồng ý điều khoản/giá ⇒ ghi dòng đơn (giá chốt lên đơn) ⇒ tạo đơn PayPal ⇒ { approvalUrl }.
//
// Thứ tự chặn ở POST: công tắc → dữ liệu + slug ràng ĐÚNG lá số (slug bắt đầu bằng tool_id) → email/đồng ý → khoá ký
// mã (fail-closed: không ký được mã thì không bán) → giá → lá số dựng được bản đủ (không bán thứ không giao được) → ghi đơn.
import { NextRequest } from 'next/server';
import { err, ok, options, parseBody } from '@/lib/cors';
import { luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
import { composeLuanGiaiAll } from '@/lib/composer';
import {
  createLtvOrder,
  guestCheckoutEnabled,
  ltvOrderFromToken,
  ltvPriceUsd,
  normalizeEmail,
  sameMoney,
  type LtvPayload,
} from '@/lib/billing/ltv-orders';
import { ltvTokenReady } from '@/lib/billing/ltv-token';
import { PayPalError, humanIssueMessage } from '@/lib/billing/paypal';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const noStore = <T extends Response>(r: T): T => {
  r.headers.set('cache-control', 'no-store');
  return r;
};

export async function OPTIONS() {
  return options();
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  if (token) {
    try {
      const out = await ltvOrderFromToken(token);
      if (!out.ok) {
        const msg =
          out.error === 'expired'
            ? 'Link đã hết hạn. Dùng mục "Gửi lại link" để nhận link mới qua email.'
            : out.error === 'revoked'
              ? 'Đơn này đã được hoàn tiền nên bản luận không còn mở được.'
              : 'Link không hợp lệ. Dùng mục "Gửi lại link" để nhận link mới qua email.';
        return noStore(err(msg, out.error === 'config' ? 503 : out.error === 'expired' ? 410 : 403));
      }
      const p = out.order.payload;
      return noStore(ok({ slug: out.order.slug, namXem: p.namXem, gioiTinh: p.gioiTinh, form: p.form, hoTen: p.hoTen }));
    } catch (e) {
      console.error('[ltv-order] đọc đơn theo mã hỏng:', (e as Error).message);
      return noStore(err('Chưa đọc được đơn, bạn thử lại sau ít phút.', 500));
    }
  }
  const enabled = await guestCheckoutEnabled();
  return noStore(ok({ enabled, priceUsd: enabled ? await ltvPriceUsd() : null, currency: 'USD' }));
}

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

export async function POST(request: NextRequest) {
  if (!(await guestCheckoutEnabled())) return noStore(err('Thanh toán trực tiếp chưa mở.', 403));
  const body = await parseBody(request);

  const laSoText = typeof body.laSoText === 'string' ? body.laSoText : '';
  const gioiTinh = body.gioiTinh === 'nam' || body.gioiTinh === 'nu' ? body.gioiTinh : '';
  const namXem = Number(body.namXem);
  const slug = typeof body.slug === 'string' ? body.slug : '';
  const form = body.form && typeof body.form === 'object' && !Array.isArray(body.form) ? (body.form as Record<string, unknown>) : null;
  if (!laSoText || laSoText.length > 120_000 || !gioiTinh || !Number.isInteger(namXem) || !body.birth) {
    return noStore(err('Thiếu dữ liệu lá số.', 400));
  }
  if (JSON.stringify(body.birth).length > 1_000 || (form && JSON.stringify(form).length > 4_000)) {
    return noStore(err('Dữ liệu lá số không hợp lệ.', 400));
  }
  // Slug phải ĐÚNG slug của lá số này (bắt đầu bằng tool_id, đuôi băm lá số) — server tự tính lại, không tin client.
  if (slug !== luanGiaiTuviSlug(laSoText, gioiTinh, namXem)) return noStore(err('Mã lượt dùng không khớp lá số.', 400));

  const email = normalizeEmail(body.email);
  if (!email) return noStore(err('Email chưa đúng định dạng.', 400));
  if (body.consent !== true) return noStore(err('Bạn cần đồng ý Điều khoản dịch vụ trước khi thanh toán.', 400));

  // Không ký được mã mở lại thì khách trả tiền xong không mở được gì ⇒ không bán (fail-closed).
  if (!ltvTokenReady()) {
    console.error('[ltv-order] thiếu ORDER_LINK_SECRET — từ chối tạo đơn');
    return noStore(err('Thanh toán đang tạm dừng, bạn thử lại sau ít phút.', 503));
  }

  const priceUsd = await ltvPriceUsd();
  if (!priceUsd) return noStore(err('Chưa đọc được giá, bạn thử lại sau ít phút.', 503));
  // Client chỉ HIỆN giá server đưa; lệch nghĩa là trang đã cũ ⇒ không tạo gì, trả giá mới để trang hiện lại.
  if (!sameMoney(body.expectedPriceUsd, priceUsd)) {
    return noStore(Response.json({ error: 'Giá vừa được cập nhật, bạn xem lại rồi bấm thanh toán lần nữa.', priceUsd }, { status: 409 }));
  }

  // Không nhận tiền cho lá số không dựng được bản đủ (0 token, tất định — cùng phép route chính sẽ chạy lúc mở).
  let composable = false;
  try {
    composable = composeLuanGiaiAll({ laSoText, gioiTinh, namXem, birth: body.birth }).ok;
  } catch (e) {
    console.error('[ltv-order] bộ ghép ném lỗi lúc kiểm trước khi bán:', (e as Error).message);
  }
  if (!composable) {
    return noStore(err('Lá số này chưa dựng được bản luận đầy đủ nên hệ thống chưa nhận thanh toán. Bạn kiểm tra lại ngày giờ sinh.', 400));
  }

  const payload: LtvPayload = {
    laSoText,
    gioiTinh,
    namXem,
    birth: body.birth,
    hoTen: str(body.hoTen, 100),
    ngaySinh: str(body.ngaySinh, 100),
    form,
  };
  try {
    const out = await createLtvOrder({ slug, email, amountUsd: priceUsd, payload, landing: body.landing === 'card' ? 'card' : 'paypal' });
    return noStore(ok({ orderId: out.orderId, approvalUrl: out.approvalUrl, priceUsd }));
  } catch (e) {
    if (e instanceof PayPalError) return noStore(err(humanIssueMessage(e.issue), 502)); // issue + debug_id đã log
    console.error('[ltv-order] tạo đơn hỏng:', (e as Error).message);
    return noStore(err('Chưa tạo được đơn thanh toán, bạn thử lại sau ít phút.', 500));
  }
}
