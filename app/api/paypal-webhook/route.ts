// app/api/paypal-webhook/route.ts
// ============================================================
// Webhook PayPal — lưới đỡ cho việc cộng Lượng.
//
// VÌ SAO CẦN: việc cộng Lượng vốn phụ thuộc HOÀN TOÀN vào chuyện trình duyệt
// khách quay về `payment-success.html` rồi gọi `?action=capture`. Khách trả
// tiền xong mà đóng tab, rớt mạng, hay máy hết pin thì đơn nằm ở `APPROVED`
// rồi hết hạn: tiền không bị trừ thật (intent là CAPTURE) nhưng khách vẫn nhớ
// là mình đã bấm trả tiền và không thấy Lượng đâu. Ở mức sandbox thì không sao,
// ở mức tiền thật đó là ticket hỗ trợ đều đặn.
//
// Webhook đi cùng một cửa `settlePayPalTopup` với trình duyệt, và cửa đó chịu
// được gọi trùng (xem `_patches/migration-paypal-webhook.sql`), nên hai đường
// chạm cùng một đơn cùng lúc vẫn chỉ cộng Lượng MỘT lần.
//
// Đợt 4 (2026-12): đơn mua lẻ Luận Giải Tử Vi (`custom_id = ltv|<uuid>`) rẽ sang `handleLtv` → cửa chốt riêng
// `settleLtvOrder` (lib/billing/ltv-orders.ts); thêm DENIED/REFUNDED cho riêng loại đơn đó. Đơn nạp Lượng không đổi.
// ============================================================
import { NextRequest } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { settlePayPalTopup, verifyPayPalWebhook } from '@/lib/billing/paypal';
import {
  finalizeLtvPayPalOrder,
  getLtvOrder,
  markLtvDenied,
  markLtvRefunded,
  settleLtvOrder,
} from '@/lib/billing/ltv-orders';
import { deliverLtvOrder } from '@/lib/billing/ltv-delivery';

export const maxDuration = 60;

/** Các sự kiện đáng chốt đơn. Mọi loại khác đều bỏ qua có chủ ý. */
const HANDLED = new Set([
  // Khách đã bấm duyệt nhưng trình duyệt có thể không bao giờ quay về.
  'CHECKOUT.ORDER.APPROVED',
  // Tiền đã thu xong — chốt chặn cuối, phòng khi lượt capture của trình duyệt
  // thu được tiền rồi mới chết ở bước ghi sổ.
  'PAYMENT.CAPTURE.COMPLETED',
  // Hai loại dưới CHỈ có tác dụng với đơn mua lẻ Luận Giải Tử Vi (`custom_id = ltv|<id>`); đơn nạp Lượng bỏ qua
  // như trước. DENIED: ghi lại (khách còn thử nguồn tiền khác được). REFUNDED: thu hồi quyền mở bản luận.
  'PAYMENT.CAPTURE.DENIED',
  'PAYMENT.CAPTURE.REFUNDED',
]);

/**
 * Đơn mua lẻ Luận Giải Tử Vi mang `custom_id = ltv|<uuid dòng ltv_orders>` (lib/billing/ltv-orders.ts). Trả uuid đó,
 * `''` nếu custom_id là của đơn khác (nạp Lượng: `topup-…|<userId>`), hoặc null nếu gói tin không có custom_id.
 * Gói tin ĐÃ qua cửa chữ ký mới được đọc tới đây.
 */
function ltvRowIdOf(eventType: string, resource: Record<string, any>): string | null {
  const raw =
    eventType === 'CHECKOUT.ORDER.APPROVED' ? resource?.purchase_units?.[0]?.custom_id : resource?.custom_id;
  if (raw == null || raw === '') return null;
  const m = /^ltv\|([0-9a-f-]{36})$/i.exec(String(raw));
  return m ? m[1].toLowerCase() : '';
}

/** Capture mà một refund trỏ về: link `up` = /v2/payments/captures/<id>. */
function captureIdOfRefund(resource: Record<string, any>): string {
  const up = (resource?.links as { rel: string; href: string }[] | undefined)?.find((l) => l.rel === 'up')?.href || '';
  return up.split('/captures/')[1]?.split(/[/?]/)[0] || '';
}

/** Nhánh đơn mua lẻ Luận Giải Tử Vi. 5xx = trục trặc phía mình ⇒ PayPal gửi lại; còn lại 200 để PayPal thôi gửi. */
async function handleLtv(eventType: string, rowId: string | null, resource: Record<string, any>): Promise<Response> {
  if (eventType === 'PAYMENT.CAPTURE.REFUNDED') {
    const captureId = captureIdOfRefund(resource);
    const hit = captureId ? await markLtvRefunded(captureId) : false;
    if (!hit) console.log('[paypal-webhook] REFUNDED không khớp đơn Luận Giải nào', captureId || '(không có capture id)');
    return Response.json({ success: true, revoked: hit });
  }
  const order = rowId ? await getLtvOrder(rowId) : null;
  if (!order) {
    console.error('[paypal-webhook]', eventType, 'cho đơn Luận Giải không tồn tại', rowId);
    return Response.json({ message: 'unknown ltv order' });
  }
  if (eventType === 'PAYMENT.CAPTURE.DENIED') {
    await markLtvDenied(order.id);
    return Response.json({ success: true });
  }
  let out;
  if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
    const ppOrder = resource?.supplementary_data?.related_ids?.order_id;
    if (ppOrder && order.paypal_order_id && ppOrder !== order.paypal_order_id) {
      console.error('[paypal-webhook] capture', resource?.id, 'không thuộc đơn PayPal của dòng', order.id);
      return Response.json({ message: 'order mismatch' });
    }
    out = await settleLtvOrder({
      orderId: order.id,
      capture: { id: String(resource?.id || ''), status: String(resource?.status || ''), amount: resource?.amount },
      origin: 'webhook',
    });
  } else {
    out = await finalizeLtvPayPalOrder(order, 'webhook');
  }
  if (!out.ok) {
    console.error('[paypal-webhook]', eventType, 'đơn Luận Giải', order.id, '→', out.code);
    return Response.json({ message: out.code });
  }
  // Webhook là lưới đỡ: kể cả khi trình duyệt đã chốt trước ('already'), vẫn gọi giao hàng — mutex `email_log`
  // theo id đơn bảo đảm chỉ MỘT thư, còn nếu lượt giao của trình duyệt đã chết giữa chừng thì lượt này gửi bù.
  waitUntil(deliverLtvOrder(out.order));
  console.log('[paypal-webhook]', eventType, 'đơn Luận Giải', order.id, out.state === 'settled' ? 'đã chốt' : 'đã chốt trước đó');
  return Response.json({ success: true, state: out.state });
}

/** Moi order id ra khỏi resource — mỗi loại sự kiện để nó một chỗ khác nhau. */
function orderIdOf(eventType: string, resource: Record<string, any>): string {
  if (eventType === 'CHECKOUT.ORDER.APPROVED') return String(resource?.id || '');
  // Với PAYMENT.CAPTURE.COMPLETED thì `resource.id` là id của CAPTURE, không
  // phải của đơn; id đơn nằm ở supplementary_data.
  const fromSupp = resource?.supplementary_data?.related_ids?.order_id;
  if (fromSupp) return String(fromSupp);
  // Đường lùi: link `up` trỏ về chính đơn.
  const up = (resource?.links as { rel: string; href: string }[] | undefined)
    ?.find(l => l.rel === 'up')?.href || '';
  return up.split('/checkout/orders/')[1]?.split('/')[0] || '';
}

/**
 * Bóc vài trường ĐỊNH DANH ra khỏi thân gói tin CHƯA xác thực, để ghi log.
 *
 * ⚠️ Dữ liệu ở đây do phía gửi khai và CHƯA qua cửa chữ ký — chỉ được dùng để
 * chẩn đoán, TUYỆT ĐỐI không dùng để quyết định gì. Mỗi giá trị phải khớp một
 * mẫu hẹp mới được ghi, nếu không thì bỏ: log là thứ người ta đọc và grep, nên
 * một chuỗi tuỳ ý từ Internet chèn được vào đó là chèn được cả dòng giả.
 */
function peekUnverified(raw: string): string {
  let o: Record<string, any>;
  try { o = JSON.parse(raw); } catch { return `(không phải JSON, dài ${raw.length})`; }
  const safe = (v: unknown) => {
    const t = String(v ?? '');
    return /^[A-Za-z0-9._:+-]{1,64}$/.test(t) ? t : '(bỏ)';
  };
  return [
    `event_type=${safe(o?.event_type)}`,
    `event_id=${safe(o?.id)}`,
    `create_time=${safe(o?.create_time)}`,
  ].join(' ');
}

export async function POST(request: NextRequest) {
  // Chữ ký phải soát trên ĐÚNG chuỗi byte đã nhận. Đọc `.json()` rồi
  // `JSON.stringify` lại là đổi thứ tự khoá / khoảng trắng ⇒ chữ ký sai.
  const raw = await request.text();

  if (!(await verifyPayPalWebhook(request.headers, raw))) {
    // Phía TRẢ VỀ vẫn không nói gì — đây là cửa mở ra Internet. Phía LOG thì
    // ngược lại: một gói tin trượt chữ ký là thứ khó chẩn nhất, và khi không
    // biết nó là sự kiện gì thì không phân biệt nổi "code sai" với "gói tin cũ
    // ký bằng webhook đã xoá, thử lại mãi mãi" — hai thứ đòi hai cách xử lý
    // khác hẳn nhau.
    console.error('[paypal-webhook] 401 —', peekUnverified(raw));
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: Record<string, any>;
  try {
    event = JSON.parse(raw);
  } catch {
    console.error('[paypal-webhook] thân gói tin không phải JSON hợp lệ, dài', raw.length);
    return Response.json({ error: 'Bad JSON' }, { status: 400 });
  }

  const eventType = String(event.event_type || '');
  // Ghi MỌI gói tin đã qua cửa chữ ký. Nhánh "bỏ qua" trước đây trả 200 lặng
  // thinh, nên khi webhook đăng ký `All Events` thì gần như mọi lượt giao đều
  // vô hình trong log — đúng lúc cần biết "PayPal có gửi không" thì không có
  // gì để đọc. Một dòng cho mỗi gói tin là cái giá rẻ để câu hỏi đó trả lời
  // được bằng log thay vì bằng suy đoán.
  console.log('[paypal-webhook] nhận', eventType || '(không có event_type)');
  if (!HANDLED.has(eventType)) {
    return Response.json({ message: 'ignored', eventType });
  }

  // Đơn mua lẻ Luận Giải Tử Vi đi nhánh riêng; mọi thứ khác GIỮ NGUYÊN đường nạp Lượng như trước.
  const ltvRowId = ltvRowIdOf(eventType, event.resource || {});
  if (ltvRowId || (ltvRowId === null && eventType === 'PAYMENT.CAPTURE.REFUNDED')) {
    try {
      return await handleLtv(eventType, ltvRowId, event.resource || {});
    } catch (e) {
      console.error('[paypal-webhook] lỗi nhánh Luận Giải', eventType, ltvRowId, e);
      return Response.json({ error: 'ltv handler failed' }, { status: 500 });
    }
  }
  if (eventType === 'PAYMENT.CAPTURE.DENIED' || eventType === 'PAYMENT.CAPTURE.REFUNDED') {
    // Đơn nạp Lượng: hai loại này chưa bao giờ được xử lý ⇒ bỏ qua như cũ.
    return Response.json({ message: 'ignored', eventType });
  }

  const orderId = orderIdOf(eventType, event.resource || {});
  if (!orderId) {
    console.error('[paypal-webhook] không tìm được orderId trong', eventType);
    // 200: không có orderId thì PayPal gửi lại bao nhiêu lần cũng vậy.
    return Response.json({ message: 'no order id', eventType });
  }

  try {
    const out = await settlePayPalTopup(orderId);
    if (!out.ok) {
      // 4xx của mình = gói tin này không bao giờ chốt được (đơn không phải
      // topup, thiếu userId…) ⇒ trả 200 để PayPal thôi gửi lại. Còn 5xx là
      // trục trặc phía mình ⇒ trả 500 để PayPal thử lại.
      const retriable = out.status >= 500;
      console.error('[paypal-webhook]', eventType, orderId, '→', out.error, retriable ? '(sẽ thử lại)' : '(bỏ qua)');
      return Response.json({ message: out.error }, { status: retriable ? 500 : 200 });
    }
    console.log('[paypal-webhook]', eventType, orderId,
      out.credited ? `đã cộng ${out.credits} Lượng` : 'đơn đã được chốt trước đó');
    return Response.json({ success: true, credited: out.credited, credits: out.credits });
  } catch (e) {
    console.error('[paypal-webhook] lỗi khi chốt', orderId, e);
    return Response.json({ error: 'settle failed' }, { status: 500 });
  }
}

// PayPal không gọi GET, nhưng có người sẽ mở thử bằng trình duyệt lúc đi tìm
// xem URL đã sống chưa.
export async function GET() {
  return Response.json({ message: 'PayPal webhook endpoint. POST only.' }, { status: 405 });
}
