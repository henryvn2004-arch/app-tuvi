// lib/llm/runtime.ts
// ============================================================
// CÔNG TẮC TỔNG "0 token lúc chạy" — `app_config['llm.runtime']`.
//
// Chủ trương (2026-12): site chạy KHÔNG tốn một token model nào lúc phục vụ khách. Sản phẩm duy nhất là
// "Luận Giải Tử Vi" (bộ ghép rule-based `lib/composer/`). Mọi lượt gọi model (văn bản, công cụ, stream,
// chép lời thoại, sinh ảnh, embeddings) phải qua cổng này.
//
// Ngữ nghĩa giá trị (value là JSONB): 'on' / true ⇒ BẬT; MỌI giá trị khác ⇒ TẮT.
// 🔴 THIẾU KHOÁ / đọc DB hỏng / thiếu env Supabase ⇒ TẮT (fail-CLOSED). Chủ đích là 0 token: quên chạy migration
//    hay DB chập chờn không được lén mở lại đường đốt tiền. Muốn bật lại: `update app_config set value='"on"'`.
// Ghi đè bằng env `LLM_RUNTIME=on|off` (đọc trước DB) — cho script/máy dev không có Supabase; KHÔNG đặt trên Vercel
// trừ khi cố ý bật lại toàn bộ.
//
// Hai lớp chặn:
//   1. CHỐT CỔ CHAI (`assertLlmRuntime`) trong `lib/llm/complete.ts`, `lib/agent/run.ts` `runAgent`,
//      `lib/image/openai-image.ts` và các chỗ gọi embeddings — ném `LlmDisabledError`.
//   2. CHẶN SỚM ở route khách gọi (`llmGateResponse`) — đứng TRƯỚC cổng tiền/quota, trả 503 `tam_ngung`.
//      Riêng cổng trừ Lượng (`/api/payment` deduct) từ chối mọi tool dùng model (`LLM_TOOL_IDS`) — chặn đúng
//      chỗ chưa đụng ví ai (luật tiền: chốt thanh toán đứng trước bước gọi model).
// ============================================================
import { CORS_HEADERS } from '@/lib/cors';
import { getConfigValue } from '@/lib/config/appConfig';

export const LLM_RUNTIME_KEY = 'llm.runtime';
export const TAM_NGUNG_MESSAGE = 'Tính năng này đang tạm ngưng.';
/** Kênh chat (Telegram/Messenger/WhatsApp/Zalo) khi công tắc tắt: không chạy model, trỏ sang Luận Giải Tử Vi (0 token). */
export const LLM_OFF_CHANNEL_MSG =
  'Thầy tạm ngưng trả lời tin nhắn. Bạn xem trọn bản Luận Giải Tử Vi theo lá số của mình tại https://tuviminhbao.com/app/luan-giai-tuvi nhé.';

/** Lượt gọi model bị công tắc `llm.runtime` từ chối. Caller bắt riêng được qua `isLlmDisabledError`. */
export class LlmDisabledError extends Error {
  readonly code = 'llm_disabled';
  constructor(where: string) {
    super(`[llm.runtime=off] chặn lượt gọi model: ${where}`);
    this.name = 'LlmDisabledError';
  }
}

export function isLlmDisabledError(e: unknown): e is LlmDisabledError {
  return e instanceof LlmDisabledError || (!!e && typeof e === 'object' && (e as { code?: unknown }).code === 'llm_disabled');
}

/** Giá trị JSONB/env → bật? CHỈ 'on'/true là bật. */
export function parseLlmRuntime(v: unknown): boolean {
  if (v === true) return true;
  return typeof v === 'string' && v.trim().toLowerCase() === 'on';
}

// TTL ngắn như `luan_giai.composer` (30s): đủ rẻ cho đường nóng, đủ nhanh để tắt khẩn không cần deploy.
const TTL_MS = 30_000;
let at = 0;
let on = false;

export async function llmRuntimeEnabled(): Promise<boolean> {
  const env = process.env.LLM_RUNTIME;
  if (env != null && env.trim() !== '') return parseLlmRuntime(env);
  const now = Date.now();
  if (now - at < TTL_MS) return on;
  // getConfigValue không bao giờ ném; thiếu khoá/lỗi ⇒ fallback 'off' (fail-closed).
  on = parseLlmRuntime(await getConfigValue<unknown>(LLM_RUNTIME_KEY, 'off'));
  at = now;
  return on;
}

/** Chốt cổ chai: ném `LlmDisabledError` khi công tắc tắt. Gọi NGAY đầu mọi hàm sắp chạm provider. */
export async function assertLlmRuntime(where: string): Promise<void> {
  if (!(await llmRuntimeEnabled())) throw new LlmDisabledError(where);
}

/** Phản hồi 503 chuẩn cho route khách gọi. */
export function llmDisabledResponse(): Response {
  return new Response(JSON.stringify({ error: 'tam_ngung', code: 'tam_ngung', message: TAM_NGUNG_MESSAGE }), {
    status: 503,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Chặn sớm ở route: `const g = await llmGateResponse(); if (g) return g;` — đặt TRƯỚC cổng tiền/quota. */
export async function llmGateResponse(): Promise<Response | null> {
  return (await llmRuntimeEnabled()) ? null : llmDisabledResponse();
}

/**
 * tool_id (đúng `tool_pricing.tool_id`) mà route của nó gọi model. Cổng trừ Lượng từ chối các tool này khi tắt.
 * Dựng từ bảng trang↔route (product của `TuviPaywall.init` ↔ `/api/*` trang đó gọi) — xem nhật ký 2026-12
 * "Gọn 0 token". Combo chứa tool dùng model cũng chặn (combo-laso-tubinh, combo-tron-bo).
 */
export const LLM_TOOL_IDS: ReadonlySet<string> = new Set([
  'laso', // /api/lasotuvi phần 24 + hook-narrative (laso đã gộp vào luan-giai-tuvi)
  'chu-trinh-cuoc-doi', // /api/lasotuvi 14-24 (gộp vào luan-giai-tuvi)
  'van-han-nam',
  'tu-binh',
  'xem-tuoi',
  'xem-lam-an',
  'chon-ngay-tot',
  'dat-ten-con',
  'dat-ten-dn',
  'phong-thuy',
  'phong-thuy-render',
  'mau-sac-hop-menh',
  'trang-phuc-theo-ngay',
  'ban-lam-viec',
  'cua-hang-phong-thuy',
  'chan-dung-tien-kiep',
  'chan-dung-vo-chong',
  'duyen-no-tien-kiep',
  'day-con',
  'huong-nghiep-tre',
  'nguoi-khac',
  'nhan-mach',
  'dien-tuong',
  'nhan-tuong',
  'thu-tuong',
  'thanh-tuong',
  'thanh-tuong-pro',
  'khi-sac',
  'personal-color',
  'personal-color-tryon',
  'kieu-toc-phan-tich',
  'kieu-toc-tryon',
  'trang-diem-phan-tich',
  'trang-diem-tryon',
  'trang-phuc-tryon',
  'da-lieu-ai',
  'but-tuong',
  'tuong-mat',
  'rail-message', // lượt Hỏi Thầy
  'chat',
  'combo-laso-tubinh',
  'combo-tron-bo',
]);

/** Cổng trừ Lượng hỏi: tool này có bị chặn vì công tắc tắt không? (tool không dùng model ⇒ không bao giờ chặn) */
export async function llmToolBlocked(...toolIds: string[]): Promise<boolean> {
  if (!toolIds.some((t) => t && LLM_TOOL_IDS.has(t))) return false;
  return !(await llmRuntimeEnabled());
}
