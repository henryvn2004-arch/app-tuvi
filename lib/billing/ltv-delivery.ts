// lib/billing/ltv-delivery.ts
// Giao hàng cho đơn mua lẻ Luận Giải Tử Vi SAU khi `settleLtvOrder` đã chốt dòng `paid` (lib/billing/ltv-orders.ts):
// email xác nhận + link mở lại + PDF đính kèm. Mọi thư đi qua lib/email/send.ts (`sendTransactionalEmail`, mutex
// `email_log` theo `dedupeKey`) ⇒ trình duyệt và webhook cùng gọi vẫn chỉ MỘT thư cho mỗi đơn.
// Best-effort: lỗi ở đây KHÔNG đụng tới tiền hay quyền mở (đã chốt xong), chỉ `console.error` — khách còn link trên
// trang và mục "Gửi lại link".
import { sendTransactionalEmail } from '@/lib/email/send';
import { renderLtvOrderMail, renderLtvResendMail } from '@/lib/email/i18n';
import { signLtvToken } from './ltv-token';
import { reopenUrl, type LtvOrderRow } from './ltv-orders';

export interface DeliveryDeps {
  /** Dựng PDF từ payload đã lưu trên đơn; null = không dựng được (thư vẫn đi, không kèm PDF). */
  renderPdf: (order: LtvOrderRow) => Promise<{ filename: string; base64: string } | null>;
}

async function realRenderPdf(order: LtvOrderRow): Promise<{ filename: string; base64: string } | null> {
  // Nạp trễ: bộ dựng PDF + composer nặng, webhook nạp đường hoàn tiền không cần chúng.
  const [{ composeLuanGiaiAll }, { chaptersToPhans, LUAN_GIAI_TUVI_PDF_TITLE, LUAN_GIAI_TUVI_PDF_FILENAME }, { renderLuanGiaiPdf }] =
    await Promise.all([import('@/lib/composer'), import('@/lib/composer/luan-giai-tuvi-pdf'), import('@/lib/pdf/luan-giai')]);
  const p = order.payload;
  const r = composeLuanGiaiAll({ laSoText: p.laSoText, gioiTinh: p.gioiTinh, namXem: p.namXem, birth: p.birth });
  if (!r.ok) {
    console.error(`[ltv-delivery] đơn ${order.id}: không soạn lại được bản đầy đủ (${r.reason})`);
    return null;
  }
  const pdf = await renderLuanGiaiPdf({
    toolId: 'laso',
    title: LUAN_GIAI_TUVI_PDF_TITLE,
    locale: 'vi',
    hoTen: p.hoTen,
    ngaySinh: p.ngaySinh,
    gioiTinh: p.gioiTinh === 'nam' ? 'Nam' : 'Nữ',
    phans: chaptersToPhans(r.chapters),
  });
  return { filename: LUAN_GIAI_TUVI_PDF_FILENAME, base64: pdf.toString('base64') };
}

/** Object (không phải hằng hàm) để bài kiểm thay được `renderPdf` cho các lượt giao chạy nền từ route. */
export const defaultDeliveryDeps: DeliveryDeps = { renderPdf: realRenderPdf };

/** Thư xác nhận của MỘT đơn. Khoá chống trùng theo id đơn ⇒ gọi lại (webhook gửi lại, hai tab) không ra thư thứ hai. */
export async function deliverLtvOrder(order: LtvOrderRow, deps: DeliveryDeps = defaultDeliveryDeps): Promise<'sent' | 'duplicate' | 'failed'> {
  if (!process.env.RESEND_API_KEY) {
    // Không gửi được thư thì đừng tốn công dựng PDF; khách vẫn mở bản luận ngay trên trang + tải PDF ở đó.
    console.error(`[ltv-delivery] đơn ${order.id}: thiếu RESEND_API_KEY — không gửi thư xác nhận`);
    return 'failed';
  }
  try {
    let pdf: { filename: string; base64: string } | null = null;
    try {
      pdf = await deps.renderPdf(order);
    } catch (e) {
      console.error(`[ltv-delivery] đơn ${order.id}: dựng PDF hỏng, gửi thư không kèm PDF:`, (e as Error).message);
    }
    const mail = renderLtvOrderMail({
      hoTen: order.payload?.hoTen || '',
      reopenUrl: reopenUrl(signLtvToken(order.id, order.slug)),
      amountUsd: String(order.amount_usd),
      hasPdf: !!pdf,
    });
    const out = await sendTransactionalEmail({
      dedupeKey: `ltv-paid-${order.id}`,
      template: 'luan-giai-tuvi-order',
      to: order.email,
      subject: mail.subject,
      html: mail.html,
      locale: 'vi',
      ...(pdf ? { attachments: [{ filename: pdf.filename, content: pdf.base64 }] } : {}),
    });
    if (out.ok) return 'sent';
    if (out.reason === 'duplicate') return 'duplicate';
    console.error(`[ltv-delivery] đơn ${order.id}: thư xác nhận không gửi được (${out.reason})`);
    return 'failed';
  } catch (e) {
    console.error(`[ltv-delivery] đơn ${order.id}: lỗi giao hàng`, (e as Error).message);
    return 'failed';
  }
}

/** Thư "Gửi lại link": một thư cho mọi đơn đã trả của email; mã MỚI (hạn mới). Khoá chống trùng theo dòng log. */
export async function sendLtvResendMail(email: string, logId: number, orders: LtvOrderRow[]): Promise<boolean> {
  if (!orders.length) return false;
  const mail = renderLtvResendMail(
    orders.map((o) => ({ hoTen: o.payload?.hoTen || '', url: reopenUrl(signLtvToken(o.id, o.slug)) })),
  );
  const out = await sendTransactionalEmail({
    dedupeKey: `ltv-resend-${logId}`,
    template: 'luan-giai-tuvi-resend',
    to: email,
    subject: mail.subject,
    html: mail.html,
    locale: 'vi',
  });
  if (!out.ok) console.error(`[ltv-delivery] thư gửi lại link không đi (${out.reason})`);
  return out.ok;
}
