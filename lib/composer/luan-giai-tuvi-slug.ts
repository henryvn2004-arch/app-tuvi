// lib/composer/luan-giai-tuvi-slug.ts
// Slug thanh toán của tool "Luận Giải Tử Vi" (tool_id = luan-giai-tuvi).
//
// 🔴 Luật tiền: slug PHẢI bắt đầu bằng đúng `tool_id` (lưới an toàn `hasRecentToolPayment`), dài hơn thì được.
// Phần đuôi là BĂM của (văn bản lá số, giới tính, năm xem) — ràng slug với ĐÚNG lá số đang hiển thị: người đã mua
// lá số A không thể đem slug của A để mở bản luận của lá số B (route tự tính lại từ `laSoText` nó nhận, so với slug
// client khai). Client tính cùng công thức bằng `crypto.subtle` (public/app-luan-giai-tuvi.html `lgtSlug`) — đổi
// công thức ở đây là đổi CẢ hai nơi, nếu không người đã mua bị tính tiền lần hai.
import { createHash } from 'crypto';

export const LUAN_GIAI_TUVI_TOOL_ID = 'luan-giai-tuvi';

export function luanGiaiTuviSlug(laSoText: string, gioiTinh: string, namXem: number): string {
  const h = createHash('sha256').update(`${laSoText}|${gioiTinh}|${namXem}`).digest('hex').slice(0, 24);
  return `${LUAN_GIAI_TUVI_TOOL_ID}-${h}`;
}
