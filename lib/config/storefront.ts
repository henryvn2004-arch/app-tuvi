// lib/config/storefront.ts
// ============================================================
// "Chế độ bán bản luận giải" (Gumroad-ready, 2026-12-17) — hai công tắc app_config, sửa bằng SQL, KHÔNG deploy:
//   • storefront.reading_mode  (mặc định FALSE) — bật ⇒ khách chỉ thấy "trả tiền cho MỘT bản luận giải rồi tải về":
//     ẩn Hỏi Thầy, ẩn Lượng/số dư/nạp/mời bạn/nhiệm vụ nhận Lượng khỏi giao diện (xem public/storefront.js).
//   • storefront.chat_enabled  (mặc định TRUE) — tắt ⇒ /api/v1/chat và các kênh chat từ chối câu hỏi tự do.
//     Bật reading_mode ĐỒNG THỜI tắt chat (một cần gạt, khỏi quên nửa).
// Thiếu khoá / đọc hụt ⇒ mặc định (reading_mode=false, chat_enabled=true) = hành vi cũ, không ai bị khoá oan.
// Sổ Lượng nội bộ KHÔNG đổi: chỉ là kế toán, khách không còn thấy.
// ============================================================
import { getConfigValue } from '@/lib/config/appConfig';

export interface Storefront {
  readingMode: boolean;
  chatEnabled: boolean;
}

export async function getStorefront(): Promise<Storefront> {
  const [reading, chat] = await Promise.all([
    getConfigValue<boolean>('storefront.reading_mode', false),
    getConfigValue<boolean>('storefront.chat_enabled', true),
  ]);
  const readingMode = reading === true;
  return { readingMode, chatEnabled: !readingMode && chat !== false };
}

export async function chatEnabled(): Promise<boolean> {
  return (await getStorefront()).chatEnabled;
}
