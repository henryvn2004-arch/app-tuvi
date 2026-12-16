// app/api/v1/chat/route.ts
// ============================================================
// CỔNG AGENT DUY NHẤT — Contract v1 (xem lib/contract/v1.ts)
//
// Phase 0 / Sprint 0.3: CONFIG RUNTIME + PAYWALL hợp nhất.
//   - Prompt / model / max_rounds / max_tokens / giá Lượng đọc từ
//     bảng app_config (lib/config/appConfig.ts) — sửa ở DB, không deploy.
//   - Paywall/Lượng gộp về đây (lib/billing/credits.ts): pre-check
//     auth + số dư TRƯỚC khi stream; trừ Lượng SAU khi trả lời xong.
//   - Agent loop tách ra lib/agent/run.ts (dùng CHUNG với adapter kênh
//     khác: Telegram, Zalo OA...). Engine tool-use chạy SERVER-SIDE.
//   - Stream SSE 5-event: status → tool_call → text → done | error.
//
// Tách biệt /api/lasotuvi đang chạy. Lật ruột client sang đây ở Phase 1.
// ============================================================

import { NextRequest } from 'next/server';
import { CORS_HEADERS, options } from '@/lib/cors';
import {
  CONTRACT_VERSION,
  sse,
  validateChatRequest,
  type ChatRequestV1,
  type DoneEvent,
} from '@/lib/contract/v1';
import { buildToolDefs } from '@/lib/tools/registry';
import { runAgent } from '@/lib/agent/run';
import { requestLocale } from '@/lib/llm/locale';
import { llmRuntimeEnabled, TAM_NGUNG_MESSAGE } from '@/lib/llm/runtime';
import { getChatConfig, getConfigValue } from '@/lib/config/appConfig';
import { getRailPrice } from '@/lib/billing/pricing';
import { chatLogOutcome, chatLoadSession, chatSaveSession } from '@/lib/channels/store';
import {
  paywallDisabled,
  extractToken,
  getUserFromToken,
  getBalance,
  deductCredits,
  logTransaction,
} from '@/lib/billing/credits';
import { railFreeRemaining, railFreeConsume } from '@/lib/billing/viral-budget';
import { anonTrialConsume, clientIpHash } from '@/lib/billing/anon-trial';

export const runtime = 'nodejs';
// 🔴 60 → 300 (2026-08-20, vá "chat rail bị cắt giữa chừng" Henry báo). Kimi K3
// primary → Opus 5 backup-1 → Gemini Flash backup-2 (lib/agent/run.ts) có thể
// thử TỚI 3 PROVIDER TUẦN TỰ trong một lượt trước khi trả lời xong, mỗi
// provider tự retry lỗi tạm thời — cộng thêm trần token vừa nâng 50%, một lượt
// rail nhiều vòng tool-use dễ vượt 60s. Hàm bị Vercel cắt ngang giữa chừng
// stream là đúng triệu chứng "cắt giữa chừng" — SSE chết ngang, không có
// event 'error' hay 'done' nào kịp gửi để client biết mà báo lỗi tử tế.
export const maxDuration = 300;

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY!;

const SSE_HEADERS = {
  ...CORS_HEADERS,
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
  'X-Contract-Version': CONTRACT_VERSION,
};

export async function OPTIONS() {
  return options();
}

export async function GET() {
  return new Response(
    JSON.stringify({
      service: 'tuvi-chat-agent',
      contract: CONTRACT_VERSION,
      status: 'live',
      tools: buildToolDefs().map((t) => t.name),
    }),
    { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('bad_request', 'Body không phải JSON hợp lệ', 400);
  }

  const parsed = validateChatRequest(body);
  if (!parsed.ok) return jsonError('bad_request', parsed.error, 400);
  // Công tắc tổng llm.runtime (lib/llm/runtime.ts) — TRƯỚC Bậc 0, lượt dùng thử anon, quà free lẫn paywall:
  // tắt thì không tiêu một suất/Lượng nào. Hỏi Thầy đang ẩn (2026-12, site 0 token).
  if (!(await llmRuntimeEnabled())) {
    return jsonError('tam_ngung', TAM_NGUNG_MESSAGE, 503, { error: 'tam_ngung', redirect: '/app/luan-giai-tuvi' });
  }
  if (!ANTHROPIC_API_KEY) return jsonError('internal', 'Thiếu cấu hình ANTHROPIC_API_KEY', 500);

  // Ngôn ngữ do SERVER quyết (header proxy → Referer của trang), đè mọi giá trị client gửi — i18n W8.
  const rawReq: ChatRequestV1 = { ...parsed.value, locale: requestLocale(request) };
  const cfg = await getChatConfig();

  // ── Đọc từ session (2026-09-22, bước 2 hướng tới session thật) ─────────
  // `historyMode:'delta'`: `messages` chỉ chứa tin MỚI, ghép với lịch sử đã
  // lưu ở `chat_sessions` (shadow-write từ PR #999, cùng `session_id`). Gán
  // đè `req` MỘT LẦN ở đây — mọi nhánh phía dưới (gate Bậc 0, paywall,
  // runAgent, chatSaveSession) đọc `req.messages`/`req.birth` như cũ, không
  // sửa gì thêm. Session rỗng (lượt đầu / chưa từng lưu) → `req` giữ nguyên
  // `rawReq`, hệt hành vi trước khi có field này.
  let req: ChatRequestV1 = rawReq;
  if (rawReq.historyMode === 'delta') {
    const stored = await chatLoadSession('web', rawReq.session_id);
    if (stored.messages.length) {
      req = {
        ...rawReq,
        messages: [...stored.messages, ...rawReq.messages],
        birth: rawReq.birth ?? stored.birth ?? undefined,
      };
    }
  }

  // ── Bậc 0: chưa có lá số/scenario mà hội thoại đã dài ──────────
  // Vì sao ĐẶT TRƯỚC paywall pre-check: chặn ở đây tiết kiệm CẢ HAI ngân sách
  // (lượt dùng thử anon lẫn Lượng balance) — chặn sau khi đã tiêu là quá muộn.
  // KHÔNG chặn ngay tin đầu: `CHAT_SYSTEM_GENERAL` được thiết kế để chủ động
  // hỏi ngày sinh NGAY trong hội thoại rồi tự gọi `lap_la_so` — chặn cứng từ
  // tin đầu là đá vào chính cơ chế onboarding này. Chỉ chặn khi đã quá
  // `rail.no_context_msg_cap` tin mà vẫn chưa hội tụ về một lá số/kịch bản —
  // đúng lúc mô tả "thói quen vào là chat, chưa nhập thông tin" kéo dài thật.
  // `scenario` (tool phi-lá-số: xem-tuoi, tu-binh, …) đã có context ngay từ
  // tin đầu nên KHÔNG bao giờ chạm cổng này.
  if (!req.birth && !req.scenario) {
    const userMsgCount = (req.messages || []).filter((m) => m.role === 'user').length;
    const noContextCap = await getConfigValue<number>('rail.no_context_msg_cap', 3);
    if (noContextCap > 0 && userMsgCount > noContextCap) {
      return jsonError(
        'need_birth_info',
        'Nhập ngày sinh ở form phía trên để thầy luận đúng trên lá số của bạn nhé — hỏi chung chung hoài thì không khác gì hỏi một chatbot thường.',
        422,
      );
    }
  }

  // ── Paywall pre-check (trước khi mở stream) ───────────────────
  // Chỉ tính phí khi paywall bật VÀ giá cấu hình > 0. Trừ Lượng SAU
  // khi trả lời xong (giữ userId ở đây để dùng lại trong stream).
  let chargeUserId: string | null = null;
  let freeTurnLeft = 0;
  // Lượt DÙNG THỬ của khách chưa đăng nhập: null = không phải lượt anon.
  let anonTrialLeft: number | null = null;
  // Giá rail = tool_pricing['rail-message'] (nguồn thật, admin sửa được);
  // fallback cfg.cost (app_config 'chat.cost') nếu chưa có row / đọc hụt.
  // Dùng CHUNG một hàm với 3 bot để không kênh nào thu lệch giá.
  const cost = await getRailPrice(cfg.cost);
  // Cấp một lượt DÙNG THỬ theo anon_id; trả Response khi phải chặn, null khi cho qua.
  const consumeAnonTrial = async (): Promise<Response | null> => {
    const hasImages = (req.messages || []).some(
      (m) => Array.isArray((m as { images?: unknown[] }).images) && ((m as { images?: unknown[] }).images as unknown[]).length > 0,
    );
    if (hasImages) {
      return jsonError('unauthorized', 'Cần đăng nhập để gửi ảnh', 401);
    }
    const trial = await anonTrialConsume(req.client?.anon_id || '', clientIpHash(request));
    if (!trial.allowed) {
      // Mọi lý do (hết lượt / chạm trần IP / chạm trần ngày / tắt) đều trả CÙNG
      // một mã cho client: lời mời đăng ký. Nói ra "hôm nay hệ thống hết ngân
      // sách dùng thử" thì vừa khó hiểu vừa mời người ta thử lại lúc khác thay
      // vì đăng ký ngay.
      return jsonError('anon_trial_exhausted', 'Đăng nhập để hỏi tiếp', 401, {
        anonTrial: { left: 0, reason: trial.reason },
      });
    }
    anonTrialLeft = trial.left;
    return null;
  };
  if (!paywallDisabled() && cost > 0) {
    const token = extractToken(request);
    if (!token) {
      // ── KHÁCH CHƯA ĐĂNG NHẬP: cấp vài câu DÙNG THỬ ──────────
      // Trước đây chỗ này 401 cứng, nên người vừa an sao xong (miễn phí) không
      // hỏi được câu nào. Nay cho hỏi trước, tường đăng ký hiện SAU khi họ đã
      // thấy giá trị — 25 Lượng quà đăng ký lúc đó mới thành phần thưởng cụ thể.
      //
      // CHẶN ẢNH ở lượt anon: ảnh đẩy input token lên nhiều lần so với câu chữ,
      // mà cầu dao được tính theo LƯỢT. Cho ảnh vào thì một lượt có thể đắt gấp
      // chục lần lượt khác và trần mất nghĩa.
      const blocked = await consumeAnonTrial();
      if (blocked) return blocked;
      // Lượt anon KHÔNG tính phí và KHÔNG có chargeUserId → bỏ qua toàn bộ
      // nhánh trừ Lượng bên dưới.
    } else {
      const user = await getUserFromToken(token);
      if (!user) return jsonError('unauthorized', 'Phiên đăng nhập không hợp lệ', 401);
      // Lượt rail TẶNG (sau khi vẽ chân dung xong) tiêu trước Lượng — nếu còn
      // lượt tặng thì không chặn dù ví rỗng. Đây đúng là tình huống nó sinh ra
      // để cứu: quà đăng ký vừa đủ 1 lượt vẽ, vẽ xong là ví về 0.
      freeTurnLeft = await railFreeRemaining(user.id);
      const balance = await getBalance(user.id);
      if (freeTurnLeft <= 0 && balance < cost) {
        // Phiên ẩn danh (guest checkout) mở ra chỉ vì khách BẤM nút trả phí một
        // tool — ví 0 — trước đây rơi vào đây và mất sạch câu dùng thử theo
        // anon_id dù chưa trả đồng nào. Ví chưa đủ thì vẫn là khách dùng thử.
        if (user.isAnonymous) {
          const blocked = await consumeAnonTrial();
          if (blocked) return blocked;
        } else {
          // Trả kèm `price` để client dịch được sang "còn N câu hỏi" / "cần thêm N
          // câu" — nói bằng CÂU thì người dùng hiểu ngay, nói bằng Lượng thì không.
          return jsonError('paywall', `Không đủ Lượng (cần ${cost}, còn ${balance})`, 402, { balance, price: cost });
        }
      } else {
        chargeUserId = user.id;
      }
    }
  }

  // ── Danh tính cho TẦNG 2 (hồ sơ "Thầy nhớ gì về con") ─────────
  // 🔴 TÁCH KHỎI NHÁNH TÍNH PHÍ. `chargeUserId` chỉ được gán bên trong
  // `if (!paywallDisabled() && cost > 0)`, nên hạ chat.cost về 0 (hoặc bật
  // PAYWALL_DISABLED) là trí nhớ IM LẶNG chết theo — một cần gạt giá tự dưng
  // tắt mất một tính năng chẳng liên quan. Giải lại ở đây khi nhánh kia bỏ qua.
  // Vẫn LUÔN từ token đã xác thực; khách chưa đăng nhập → null (không hồ sơ).
  let memoryUserId: string | null = chargeUserId;
  if (!memoryUserId) {
    const t = extractToken(request);
    if (t) memoryUserId = (await getUserFromToken(t))?.id ?? null;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => controller.enqueue(encoder.encode(chunk));
      // Hạ tầng SESSION (2026-09-22): gom lại câu trả lời ĐẦY ĐỦ từ các event
      // 'text' để lưu vào `chat_sessions` sau khi lượt xong — CỬA DUY NHẤT ghi
      // phiên rail hiện có (`chatSaveSession`, lib/channels/store.ts), đã chạy
      // thật cho Telegram/Messenger/WhatsApp, giờ dùng luôn cho web
      // (`platform='web'`, `chat_id=session_id`). `req` ở đây đã là bản ĐỌC-TỪ-
      // SESSION (xem merge `historyMode:'delta'` phía trên request) nên lưu
      // đúng lịch sử đầy đủ dù client chỉ gửi tin mới. Hình dạng frame SSE CỐ
      // ĐỊNH — do chính `sseEvent()` (lib/contract/v1.ts) dựng, không phải input
      // người dùng, nên cắt chuỗi trực tiếp AN TOÀN.
      const TEXT_PREFIX = 'event: text\ndata: ';
      let assistantText = '';
      const sendAndCollect = (chunk: string) => {
        if (chunk.startsWith(TEXT_PREFIX)) {
          try {
            const json = chunk.slice(TEXT_PREFIX.length, chunk.length - 2); // bỏ '\n\n' cuối
            assistantText += (JSON.parse(json) as { delta?: string }).delta || '';
          } catch {
            /* mảnh SSE dở — bỏ qua, không chặn stream thật */
          }
        }
        send(chunk);
      };
      try {
        const { toolsUsed, suggestions, toolSuggest, familyInvite, tienTri, birth } = await runAgent(req, cfg, sendAndCollect, null, memoryUserId);
        if (assistantText) {
          void chatSaveSession(
            'web',
            req.session_id,
            [...(req.messages || []), { role: 'assistant', content: assistantText }],
            birth ?? req.birth ?? null,
          );
        }

        // ── Trừ Lượng sau khi trả lời thành công ──────────────────
        let paywall: DoneEvent['paywall'] = { blocked: false };
        if (chargeUserId && cost > 0) {
          // Tiêu lượt TẶNG trước, và chỉ khi thật sự còn (kiểm tra lại atomic ở
          // DB — số đọc lúc pre-check có thể đã cũ nếu người dùng mở 2 tab).
          const usedFreeTurn = freeTurnLeft > 0 && (await railFreeConsume(chargeUserId));
          if (usedFreeTurn) {
            // KHÔNG ghi credit_transactions: không có Lượng nào đổi chủ, ghi
            // giao dịch 0 đồng chỉ làm bẩn báo cáo doanh thu/chi phí.
            paywall = {
              blocked: false,
              balance: await getBalance(chargeUserId),
              price: cost,
              freeTurns: await railFreeRemaining(chargeUserId),
            };
          } else {
            const newBal = await deductCredits(chargeUserId, cost);
            if (newBal != null) {
              await logTransaction({
                userId: chargeUserId,
                amount: -cost,
                type: 'chat',
                description: 'Lượt luận giải /api/v1/chat',
              });
              paywall = { blocked: false, balance: newBal, price: cost, freeTurns: freeTurnLeft };
            }
          }
        } else if (anonTrialLeft != null) {
          // Lượt DÙNG THỬ: không trừ gì, nhưng phải cho client biết còn mấy câu
          // để đồng hồ hiện "còn N câu dùng thử".
          paywall = { blocked: false, price: cost, anonTrialLeft };
        } else if (cost > 0) {
          // Paywall tắt nhưng vẫn nên cho client biết giá, để đồng hồ đếm câu
          // không phải đoán.
          paywall = { blocked: false, price: cost };
        }
        send(sse.done({ tools_used: toolsUsed, paywall, suggestions,
          // Thẻ gợi ý công cụ — vắng mặt ở hầu hết lượt. `?? undefined` để
          // không bắn `toolSuggest: null` xuống client mỗi lượt cho tốn byte.
          toolSuggest: toolSuggest ?? undefined,
          familyInvite: familyInvite ?? undefined,
          tienTri: tienTri ?? undefined }));
        void chatLogOutcome('web', req.session_id, true);
      } catch (e) {
        send(sse.error({ code: 'internal', message: e instanceof Error ? e.message : 'Lỗi không xác định' }));
        void chatLogOutcome('web', req.session_id, false, e instanceof Error ? e.message.slice(0, 200) : 'unknown_exception');
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { status: 200, headers: SSE_HEADERS });
}

// ── helpers ──────────────────────────────────────────────────
function jsonError(code: string, message: string, status: number, extra?: Record<string, unknown>) {
  return new Response(JSON.stringify({ code, message, ...extra }), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
