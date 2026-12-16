// lib/composer/luan-giai-tuvi-pdf.ts
// PDF / email PDF của trang "Luận Giải Tử Vi" (tool_id = luan-giai-tuvi) — MỘT cửa chuẩn bị cho cả hai route.
//
// Trang này KHÔNG lưu kết quả (không có dòng `laso_public`), nên PDF được SOẠN LẠI bằng `composeLuanGiaiAll`
// (deterministic: cùng đầu vào ⇒ cùng 23 chương, 0 token) thay vì đọc DB. Luật tiền, theo đúng thứ tự của
// `app/api/luan-giai-tuvi/route.ts`: slug phải bằng slug tự tính từ `laSoText` (400) → `hasAnySlugAccess` khớp CHÍNH XÁC
// slug (402; CỐ Ý không dùng `toolPaymentDenied` — đường lùi 20 phút mở lá số khác) → mới soạn. KHÔNG bao giờ trừ tiền:
// PDF/email là phần của lượt đã mua. Soạn thiếu/lỗi ⇒ 500, không phát hành bản thiếu (không có gì để hoàn — chưa thu thêm).
import { hasAnySlugAccess, paywallDisabled } from '@/lib/billing/credits';
import { composeLuanGiaiAll, type ComposedChapter } from '@/lib/composer';
import { luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
import type { LuanGiaiPdfInput } from '@/lib/pdf/luan-giai';
import { ltvOrderGrantsSlug } from '@/lib/billing/ltv-orders';

export const LUAN_GIAI_TUVI_PDF_TITLE = 'Luận Giải Tử Vi';
export const LUAN_GIAI_TUVI_PDF_FILENAME = 'luan-giai-tu-vi-minh-bao.pdf';

export type PrepareResult =
  | { ok: true; slug: string; input: LuanGiaiPdfInput }
  | { ok: false; status: 400 | 402 | 500; error: string };

/** Markdown của một chương → văn thường cho PDF (đoạn cách nhau bằng dòng trống; bảng đại vận → mỗi hàng một dòng). */
export function chapterToPlain(markdown: string): string {
  const plain = (s: string) =>
    s
      .replace(/→/g, '›')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .trim();
  return markdown
    .split(/\n{2,}/)
    .map((raw) => {
      const block = raw.trim();
      if (!block) return '';
      if (block.charAt(0) === '|') {
        return block
          .split('\n')
          .filter((r) => !/^\|[\s|:-]+\|$/.test(r.trim()))
          .map((r) => plain(r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).join(' · ')))
          .join('\n');
      }
      return plain(block.split('\n').map((l) => l.trim().replace(/^>\s?/, '')).join(' '));
    })
    .filter(Boolean)
    .join('\n\n');
}

export function chaptersToPhans(chapters: ComposedChapter[]): { title: string; text: string }[] {
  return chapters
    .slice()
    .sort((a, b) => a.n - b.n)
    .map((c) => ({ title: c.title, text: chapterToPlain(c.markdown) }));
}

/** Quyền của người gọi: `userId` (đã đăng nhập, mua bằng Lượng) và/hoặc `orderToken` (đơn mua lẻ PayPal, Đợt 4).
 *  Chuỗi trần = userId (giữ chữ ký cũ cho email-pdf). Một trong hai đủ quyền là được. */
export type PdfAccess = string | { userId?: string; orderToken?: string };

export async function prepareLuanGiaiTuviPdf(access: PdfAccess, body: Record<string, unknown>): Promise<PrepareResult> {
  const laSoText = typeof body.laSoText === 'string' ? body.laSoText : '';
  const gioiTinh = body.gioiTinh === 'nam' || body.gioiTinh === 'nu' ? body.gioiTinh : '';
  const namXem = Number(body.namXem);
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!laSoText || !gioiTinh || !Number.isInteger(namXem) || !body.birth) return { ok: false, status: 400, error: 'Thiếu dữ liệu lá số.' };
  if (slug !== luanGiaiTuviSlug(laSoText, gioiTinh, namXem)) return { ok: false, status: 400, error: 'Mã lượt dùng không khớp lá số.' };

  // 1) CHỐT QUYỀN TRƯỚC khi soạn — khớp CHÍNH XÁC slug.
  const a = typeof access === 'string' ? { userId: access } : access;
  const allowed =
    (!!a.userId && (paywallDisabled() || (await hasAnySlugAccess(a.userId, [slug])))) ||
    (!!a.orderToken && (await ltvOrderGrantsSlug(a.orderToken, slug))); // đơn mua lẻ: mã ràng ĐÚNG slug + đơn `paid`
  if (!allowed) {
    return { ok: false, status: 402, error: 'Lượt dùng này chưa được thanh toán.' };
  }

  // 2) Soạn lại đủ 23 chương; thiếu/lệch ⇒ không phát hành.
  const r = composeLuanGiaiAll({ laSoText, gioiTinh, namXem, birth: body.birth });
  if (!r.ok) {
    console.error(`[luan-giai-tuvi/pdf] không dựng được bản đầy đủ (${r.reason})`);
    return { ok: false, status: 500, error: 'Chưa dựng được bản PDF đầy đủ cho lá số này.' };
  }
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  return {
    ok: true,
    slug,
    input: {
      toolId: 'laso',
      title: LUAN_GIAI_TUVI_PDF_TITLE,
      locale: 'vi',
      hoTen: str(body.hoTen, 100),
      ngaySinh: str(body.ngaySinh, 100),
      gioiTinh: gioiTinh === 'nam' ? 'Nam' : 'Nữ',
      phans: chaptersToPhans(r.chapters),
    },
  };
}
