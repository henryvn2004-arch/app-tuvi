// lib/agent/run.ts
// ============================================================
// AGENT LOOP — "bộ não" dùng CHUNG cho mọi kênh (Contract v1).
//
// Tách khỏi app/api/v1/chat/route.ts để các adapter kênh khác
// (Telegram, Zalo OA, ...) gọi IN-PROCESS cùng một loop — không
// viết trùng, không self-HTTP. Signature giữ nguyên: runAgent(req,
// cfg, send) với send nhận chuỗi SSE đã format (lib/contract/v1).
//
// Web (/api/v1/chat) bọc send → ghi thẳng ra ReadableStream.
// Bot (Telegram) bọc send → gom các event 'text' thành 1 tin nhắn.
// ============================================================

import {
  sse,
  cleanPersonName,
  type ChatRequestV1,
  type ChatMessage,
  type ScenarioInput,
  type BirthParams,
} from '@/lib/contract/v1';
import { buildToolDefs, executeTool, newToolContext, buildBirthFromInput, THAY_KHACH, type ProfilePort, type GuestChart } from '@/lib/tools/registry';
import { ghiLoiTienTri } from '@/lib/tien-tri/store';
import { listFamily, vaiTroTrongCau, canMoiThem, type VaiTro } from '@/lib/charts/family';
import { type ToolSuggestion } from '@/lib/tools/suggest-tool';
import { computeLaso, renderLasoCard } from '@/lib/engine/laso';
import { computeTuBinh } from '@/lib/engine/tubinh';
import { computeSinhCon, computeChonNgay, computeDatTen, computeDatTenDn } from '@/lib/engine/diachi';
// Template prompt + context formatter dùng CHUNG với /api/lasotuvi (một bộ não).
import { CHAT_SYSTEM_LASO, CHAT_SYSTEM_GENERAL, extractLasoContext, buildChatContext, focusHint, nguoiXemLine, RAIL_MAX_TOKENS, LASO_MAX_TOKENS, HOI_CHAN_MAX_TOKENS, apMauThay } from '@/lib/agent/prompts';
import { tinhNhip, nhipHint } from '@/lib/agent/nhip';
import { cacChuDe, khoiChuDe } from '@/lib/agent/luan-chu-de';
import { personaVoice, PERSONAS } from '@/lib/agent/personas';
import { TOOLS_INSTRUCTION } from '@/lib/agent/tools';
import { type ChatConfig } from '@/lib/config/appConfig';
import {
  GEMINI_MODEL,
  type GeminiUsage,
  geminiEligible,
  geminiProseCapable,
  streamGemini,
  geminiToolsEligible,
  geminiToolsCapable,
  streamGeminiTurn,
  toGeminiTools,
  toGeminiContents,
} from '@/lib/agent/providers/gemini';
import {
  KIMI_MODEL_ID,
  kimiConfigured,
  streamKimi,
  toKimiMessages,
  toKimiTools,
  streamKimiTurn,
  kimiToolResultMessage,
} from '@/lib/agent/providers/kimi';
import { logLlmUsage, type LlmUsage } from '@/lib/agent/usage';
import { buildCompanionLayer } from '@/lib/agent/companion';
import { listMemory, rememberFact, forgetFact, formatMemoryForPrompt } from '@/lib/memory/store';
import { computePastLife } from '@/lib/engine/past-life';
import { pastLifeRailWrapper } from '@/lib/agent/past-life-story';
import { computeGroupBond, groupPairAsBond } from '@/lib/engine/past-life-bond';
import { bondRailWrapper, groupRailWrapper, MAX_BOND_MEMBERS } from '@/lib/agent/past-life-bond-story';
import { computeNguoiKhac, resolveQuanHe } from '@/lib/engine/nguoi-khac';
import { nguoiKhacRailWrapper } from '@/lib/agent/nguoi-khac-prompt';
import { computeDayCon, resolveMoiLo } from '@/lib/engine/day-con';
import { dayConRailWrapper } from '@/lib/agent/day-con-prompt';
import {
  computeHuongNghiepTre,
  resolveMoiLo as resolveMoiLoTre,
} from '@/lib/engine/huong-nghiep-tre';
import { huongNghiepTreRailWrapper } from '@/lib/agent/huong-nghiep-tre-prompt';
import { resolveAvatarId } from '@/lib/media/tool-avatar-prompt';
import { langBlock } from '@/lib/llm/locale';
import { khoiTenTheoNgonNgu } from '@/lib/engine/past-life-ten';
import { assertLlmRuntime } from '@/lib/llm/runtime';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY!;

const ANTHROPIC_HEADERS = {
  'Content-Type': 'application/json',
  'x-api-key': ANTHROPIC_API_KEY,
  'anthropic-version': '2023-06-01',
  'anthropic-beta': 'prompt-caching-2024-07-31,extended-cache-ttl-2025-04-11',
};

// Mã lỗi TẠM THỜI của Anthropic (rate limit / quá tải / lỗi server) → đáng thử
// lại. Gọi qua fetch thô (không qua SDK) nên KHÔNG có auto-retry; tự retry ở
// đây để 1 cú 529 (overloaded) thoáng qua không làm hỏng cả lượt — nghi phạm
// chính khiến tin follow-up trả "gặp trục trặc".
const ANTHROPIC_RETRYABLE = new Set([429, 500, 502, 503, 529]);
const ANTHROPIC_MAX_TRIES = 3;

// POST lên Anthropic, thử lại khi gặp lỗi tạm thời (backoff 0.5s/1s). Trả về
// Response để caller tự đọc body (json/stream). Lỗi non-retryable hoặc thành
// công → trả ngay; hết lượt thử → trả Response cuối (caller xử lý non-ok).
async function postAnthropic(payload: unknown): Promise<Response> {
  let lastResp: Response | null = null;
  for (let attempt = 0; attempt < ANTHROPIC_MAX_TRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** (attempt - 1)));
    }
    const resp = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: ANTHROPIC_HEADERS,
      body: JSON.stringify(payload),
    });
    if (resp.ok || !ANTHROPIC_RETRYABLE.has(resp.status)) return resp;
    lastResp = resp;
    console.error(
      `[runAgent] Anthropic ${resp.status} (lần ${attempt + 1}/${ANTHROPIC_MAX_TRIES}) — thử lại`,
    );
  }
  return lastResp!;
}

// Log hiệu quả prompt-cache để theo dõi trên prod (xác nhận hit, bắt
// silent-invalidator). read>0 ở các lượt sau = cache đang trúng.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function logCacheUsage(where: string, usage: any): void {
  if (!usage) return;
  const read = usage.cache_read_input_tokens ?? 0;
  const write = usage.cache_creation_input_tokens ?? 0;
  const uncached = usage.input_tokens ?? 0;
  console.log(`[runAgent.cache] ${where} read=${read} write=${write} uncached=${uncached}`);
}

// Số ảnh tối đa xử lý mỗi tin nhắn (chặn payload phình + chi phí).
const MAX_IMAGES_PER_MSG = 3;

// Hướng dẫn luận ẢNH — chèn vào system khi tin nhắn có ảnh. Gộp 2 nghiệp
// vụ ảnh (nhân tướng + phong thủy) vào CÙNG ô chat; model tự nhận diện.
const VISION_INSTRUCTION = `

=== XEM ẢNH (Nhân tướng học / Phong thủy) ===
Người dùng vừa GỬI ẢNH. Quan sát kỹ rồi luận đúng nghiệp vụ:
• Ảnh KHUÔN MẶT (nhân tướng): nhận xét tam đình (trán/mũi/cằm), ngũ quan (mắt, mũi, miệng, tai, lông mày), thần sắc, nốt ruồi/đặc điểm nổi bật → luận tính cách, sự nghiệp, tình duyên, tài lộc theo nhân tướng học Á Đông. Điềm đạm, có cơ sở; KHÔNG phán tuyệt đối hay hù dọa.
• Ảnh KHÔNG GIAN / NHÀ CỬA (phong thủy): nhận xét bố cục, hướng, ánh sáng, vật phẩm, điểm được và chưa được → gợi ý hóa giải, sắp đặt hợp phong thủy.
• Nếu KHÔNG rõ ảnh là mặt người hay không gian: mô tả những gì thấy rồi hỏi lại người dùng muốn xem theo hướng nào.
TUYỆT ĐỐI không bịa chi tiết không có trong ảnh. Ảnh mờ/thiếu sáng thì nói thẳng và xin ảnh rõ hơn.`;

// Kết quả 1 lượt agent. Tách thành interface có TÊN (thay vì object literal
// inline trong chữ ký) để các nhánh provider bên trong tham chiếu lại được —
// trước đây phải viết Awaited<ReturnType<typeof runAgent>>, mà kiểu tự tham
// chiếu đó bị tsc hạ xuống 'any', nuốt luôn lỗi kiểu ở nhánh fallback.
export interface AgentResult {
  toolsUsed: string[];
  birth: BirthParams | null;
  activeProfile: string | null;
  subjectSwitched: boolean;
  // Thẻ lá số deterministic (engine render) khi vừa LẬP/MỞ lá số trong lượt —
  // kênh chat chèn lên đầu câu trả lời để người dùng nhận BẢN CHUẨN, không phụ
  // thuộc LLM. null nếu lượt này không lập/mở lá số (follow-up).
  lasoCard: string | null;
  // Gợi ý câu hỏi tiếp theo do LLM sinh (bám câu trả lời) → chip động ở rail.
  suggestions: string[];
  // Thẻ "công cụ này giúp được" (bước 4). null ở hầu hết lượt — model được dặn
  // mặc định là IM. Kênh bot bỏ qua field này (chỉ web dựng thẻ bấm được).
  toolSuggest?: ToolSuggestion | null;
  // Ảnh môn khác thầy khách vừa lập trong lượt (Bát Tự, Lục Nhâm, …) — kênh chat
  // gửi kèm câu trả lời; web bỏ qua (web có trang công cụ riêng).
  charts?: GuestChart[];
  // "Cả nhà mình" GĐ2 — câu hỏi nhắc tới một người nhà mà sổ CHƯA có lá số
  // người đó ⇒ web dựng thẻ mời thêm ngay dưới câu trả lời. Vắng ở hầu hết lượt.
  familyInvite?: { vaiTro: VaiTro } | null;
  // Sổ tiên tri — lượt này vừa ghi một lời phán; web hiện "hỏi lại con ngày …".
  tienTri?: { ngay: string } | null;
}

/** Kết cục một lượt thử provider. `midStream` = đã stream chữ/chạy tool rồi mới
 *  hỏng → TUYỆT ĐỐI không được thử provider khác (sẽ ra hai câu trả lời chồng
 *  nhau trên màn hình người dùng). */
/** Cờ phụ của một lượt, gom ở MỘT chỗ thay vì gắn vào từng điểm return. */
type TurnSide = { familyInvite?: { vaiTro: VaiTro }; tienTri?: { ngay: string } };

type ProviderOutcome = { ok: true; result: AgentResult } | { ok: false; midStream: boolean };

// ── Agent loop ──────────────────────────────────────────────
/**
 * Sổ đo chi phí của MỘT lượt rail — cộng dồn qua mọi vòng tool-use VÀ mọi lần
 * rơi provider, rồi ghi đúng MỘT dòng `llm_usage` ở `finally` của `runAgent`.
 *
 * 🔴 VÌ SAO PHẢI LÀ MỘT Ổ DUY NHẤT NGOÀI THÂN HÀM (đây là bug thật đã ghi sổ
 * SAI suốt từ lúc có nhánh Gemini, phát hiện 2026-09-06):
 *
 *  1. Thân hàm có **9 điểm return** (2 nhánh Gemini, 2 nhánh Kimi, 4 nhánh
 *     fallback-ngược, 1 nhánh Anthropic) mà lời gọi `logLlmUsage` chỉ nằm ở
 *     ĐÚNG MỘT điểm — điểm cuối của loop Anthropic. Tám đường còn lại thoát ra
 *     mà KHÔNG ghi một dòng nào ⇒ mọi lượt rail đi Gemini **vô hình** trong
 *     bảng chi phí.
 *  2. Dòng ghi ấy còn chép tay `cfg.model` — tức `app_config['chat.model']`
 *     = 'claude-opus-5' — BẤT KỂ provider nào thật sự chạy. Nên đúng cái nhánh
 *     DUY NHẤT có ghi sổ lại dán nhãn Opus cho mọi thứ, và `cost_vnd` tính
 *     theo bảng giá Opus ($5/$25) cho cả những lượt Gemini ($0.75/$3.75).
 *
 * Hai lỗi đó cộng lại làm bảng chi phí nói ngược hẳn sự thật: rail hiện ra là
 * "100% Opus, ~5.400đ/lượt" trong khi route đã sang Gemini từ 2026-09-03. Đây
 * đúng họ bẫy mà chính file này cảnh báo ở `callLLMTools` ("chỗ gọi mà chép
 * tay tên model là ghi sai") — cảnh báo đã có, chỗ gọi vẫn phạm.
 *
 * `model` khởi tạo bằng model Anthropic (nhánh mặc định); MỌI nhánh provider
 * phải tự gán đè khi nó thật sự chạy — xem các chỗ gán `meter.model`.
 */
interface TurnMeter {
  usage: LlmUsage;
  model: string;
  t0: number;
  // Tổng số VÒNG tool-use thật đã chạy trong lượt này — cộng dồn qua CẢ BA
  // loop (Gemini/Kimi/Anthropic) VÀ mọi lần rơi provider, cùng ổ với `usage`.
  // Trước bản này `llm_usage` chỉ có TỔNG token/lượt (219k trung bình đo
  // 2026-09) mà không ai biết nó gồm mấy vòng — nên không đo nổi `chat.max_rounds`
  // (4) có đang thật sự bị CHẠM hay chỉ là trần thừa. Có trường này rồi mới
  // đổi trần bằng SỐ ĐO thay vì đoán (xem docs/nhat-ky/2026-09.md).
  rounds: number;
}

export async function runAgent(
  req: ChatRequestV1,
  cfgIn: ChatConfig,
  send: (s: string) => void,
  profiles: ProfilePort | null = null,
  // TẦNG 2 — danh tính do SERVER giải, KHÔNG bao giờ lấy từ `req`: client tự
  // khai userId là ghi/đọc được hồ sơ người khác. null = khách chưa đăng nhập
  // → không đọc, không ghi hồ sơ (và `client.anon_id` KHÔNG phải danh tính).
  userId: string | null = null,
): Promise<AgentResult> {
  // Công tắc tổng llm.runtime (lib/llm/runtime.ts): tắt ⇒ ném LlmDisabledError TRƯỚC mọi byte tới provider.
  // Caller (/api/v1/chat, kênh chat) đã chặn sớm trước cổng tiền; đây là lưới cuối.
  await assertLlmRuntime('runAgent');
  const meter: TurnMeter = {
    usage: { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 },
    model: cfgIn.model,
    // Đo TRỌN lượt (gồm mọi vòng tool-use và mọi lần rơi provider), vì đó mới
    // là thời gian người dùng thật sự ngồi chờ — không phải một lượt gọi model.
    t0: Date.now(),
    rounds: 0,
  };
  try {
    // `side` gom cờ phụ mà runAgentInner đặt ở MỘT chỗ — thân hàm có 9 điểm
    // return (xem TurnMeter), gắn vào từng điểm là sót.
    const side: TurnSide = {};
    const r = await runAgentInner(req, cfgIn, send, profiles, userId, meter, side);
    return { ...r, ...side };
  } finally {
    // Tag cost theo scenario.type nếu có (khớp tool_pricing), ngược lại 'chat' —
    // CHÍNH type mà /api/v1/chat + gate.ts ghi vào credit_transactions cho MỌI
    // lượt rail (kể cả có lá số) → bucket cost khớp thẳng bucket doanh thu thật.
    // `finally` chứ không phải sau `return`: lượt ném lỗi giữa chừng VẪN đã tiêu
    // token thật, bỏ nó là ghi hụt chi phí đúng lúc hệ thống đang hỏng.
    // 0 token = lượt chưa từng chạm model (thoát sớm, hoặc provider chết trước
    // byte đầu). Ghi dòng rỗng chỉ làm phình `n` của mọi phép chia chi phí —
    // và `n` sai thì "trung bình mỗi lượt" sai theo, im lặng.
    const u = meter.usage;
    if (u.input_tokens || u.output_tokens || u.cache_read_input_tokens || u.cache_creation_input_tokens) {
      void logLlmUsage(req.scenario?.type || 'chat', meter.model, u, Date.now() - meter.t0, meter.rounds, cfgIn.maxRounds);
    }
  }
}

async function runAgentInner(
  req: ChatRequestV1,
  cfgIn: ChatConfig,
  send: (s: string) => void,
  profiles: ProfilePort | null,
  userId: string | null,
  meter: TurnMeter,
  side: TurnSide,
): Promise<AgentResult> {
  // Trần token của MỘT lượt rail. 🔴 Trước đây runAgent dùng THẲNG cfg.maxTokens
  // (app_config['chat.max_tokens'], prod = 3000) và BỎ QUA con số mà
  // buildChatContext trả về — nên mọi trần per-prompt chỉ có tác dụng cho route
  // legacy /api/lasotuvi, còn rail thật sự chạy tới 3000. Đo trên `events`: một
  // lượt rail `cong-so` THẬT trả về 1.982 token output cho một câu hỏi. Nay lấy
  // min(cfg, per-prompt) → con số per-prompt mới thật sự chặn, và admin vẫn
  // siết thêm được bằng cách HẠ chat.max_tokens (không nâng ngược lên được —
  // độ dài rail là quyết định sản phẩm, nằm ở code).
  let railMaxTokens = RAIL_MAX_TOKENS;
  let hoiChan = false;
  // Seed ctx với birth đang xem (req.birth) → "lưu lá số này tên X" chạy được cả
  // khi lượt này không gọi lại lap_la_so. profiles bật 3 tool sổ (kênh chat).
  // Port hồ sơ đã BIND SẴN userId → tool chỉ truyền nội dung, không truyền
  // danh tính. Đây là chỗ chặn "model bịa id của người khác".
  const memoryPort = userId
    ? {
        remember: (loai: string, noiDung: string) =>
          rememberFact(userId, loai, noiDung).then((r) => r.ok),
        forget: (idPrefix: string) => forgetFact(userId, idPrefix),
        // Ghi thành công mới báo client (qua `side` → done.tienTri) — `tool_call`
        // bắn TRƯỚC khi tool chạy nên không dùng được để nói "đã ghi".
        ghiTienTri: async (noiDung: string, ngay: string) => {
          const r = await ghiLoiTienTri(userId, noiDung, ngay, { authorId: req.authorId ?? null, sessionId: req.session_id });
          if (r.ok) side.tienTri = { ngay: r.ngay };
          return r;
        },
      }
    : null;
  const ctx = newToolContext(null, {
    profiles, birth: req.birth ?? null, memory: memoryPort,
    // Tool ĐANG mở — để không gợi ý lại chính nó. Có scenario thì lấy thẳng
    // scenario.type (chắc chắn đúng — client TỰ mở đúng scenario đó). Nhánh
    // lá số/GENERAL không có scenario: `client.page` (giai đoạn 3, best-effort,
    // xem chú thích trong lib/contract/v1.ts) cho biết ACTUAL trang đang gửi —
    // 🐞 trước đây rơi cứng về 'laso' cho MỌI trang birth-only (kể cả trang
    // KHÔNG phải Luận Giải, vd /app#chat tâm sự), khiến `goi_y_san_pham`
    // KHÔNG BAO GIỜ gợi ý được 'laso' dù đang đứng ở trang nào đi nữa. Kênh
    // chưa gửi `client.page` (bot/app cũ) → rơi về đúng hành vi cũ, không hỏng.
    // `resolveAvatarId` quy `client.page` (SHELL_ACTIVE, vd 'luan-giai') về
    // ĐÚNG tool_id thật ('laso') — thiếu bước này thì so sánh với tool_id luôn
    // trật (TOOL_AVATAR_ALIAS, lib/media/tool-avatar-prompt.ts — nguồn CHUNG
    // với alias hiển thị avatar, không chép tay lần ba).
    activeTool: req.scenario?.type || (req.client?.page ? resolveAvatarId(req.client.page) : null) || 'laso',
  });
  const toolsUsed: string[] = [];
  // Birth đã biết (req.birth truyền sẵn) hoặc do agent lập qua tool lap_la_so
  // trong lượt này → trả về để adapter (Telegram) lưu theo phiên, đỡ hỏi lại.
  let capturedBirth: BirthParams | null = req.birth ?? null;

  // Câu hỏi mới nhất — để extractLasoContext khoanh cung liên quan.
  const lastQ = (req.messages as ChatMessage[])[req.messages.length - 1]?.content || '';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let tools: any[];
  let system: string;
  // Gợi ý trọng tâm theo câu hỏi — nhét vào TIN NHẮN (không vào system) để
  // system mang full lá số giữ byte ổn định → prompt-cache trúng qua mọi lượt.
  let focusHintText = '';
  // Văn bản lá số (tiếng Việt) đang luận — để chọn ĐÚNG phần thuật ngữ cho khối ngôn ngữ (i18n W8).
  let lasoTermSrc = '';
  // Nhân vật tiền kiếp của vỏ rail (W30f-9): để nối bảng "tên Việt → chữ hiển thị" vào USER message theo ngôn ngữ.
  let wrapNhanVat: Parameters<typeof khoiTenTheoNgonNgu>[1] = [];

  const scenario = req.scenario;
  if (scenario && scenario.type) {
    // ── Kịch bản PHI-LÁ-SỐ (Sprint 1.2): tương hợp, tử bình, sinh con,
    // chọn ngày, đặt tên. Dùng CHUNG buildChatContext (một bộ não) → prompt
    // + tool y hệt /api/lasotuvi; client gửi context đã tính sẵn trong
    // scenario.data. Không có lá số → ctx.ls null, tool chỉ còn xem_ngay_tot.
    let scn = scenario;
    // Sprint 1.3: TỬ BÌNH tính SERVER-SIDE từ birth (Zalo/native không cần
    // tự tính). Có birth → engine server lập bát tự, đè scenario.data; còn
    // không → dùng data client gửi (web có engine sẵn, vẫn chạy).
    if (scenario.type === 'tu-binh' && req.birth) {
      const tb = computeTuBinh(req.birth);
      if (tb.ok && tb.data) {
        scn = { ...scenario, data: tb.data as Record<string, unknown> };
      }
    }
    // Sprint 1.4: TƯƠNG HỢP (xem-tuoi/xem-lam-an) tính SERVER-SIDE — chỉ là
    // 2 lá số (computeLaso ×2, engine đã có, parity sẵn). Có birthA+birthB
    // trong data → server lập 2 lá số, đè data; còn không → dùng lsA/lsB
    // client gửi.
    // tuong-hop = tương hợp HAI NGƯỜI BẤT KỲ (bạn/người thân/đối tác/đôi lứa) —
    // CÙNG cơ chế 2 lá số như xem-tuoi/xem-lam-an, chỉ khác khung luận (neutral).
    if (scenario.type === 'xem-tuoi' || scenario.type === 'xem-lam-an' || scenario.type === 'tuong-hop') {
      const d = (scenario.data || {}) as Record<string, unknown>;
      if (d.birthA && d.birthB) {
        const a = computeLaso(d.birthA as BirthParams);
        const b = computeLaso(d.birthB as BirthParams);
        if (a.ok && a.ls && b.ok && b.ls) {
          scn = { ...scenario, data: { lsA: a.ls, lsB: b.ls, nameA: d.nameA, nameB: d.nameB } };
        }
      }
    }
    // Sprint 1.5: SINH CON / CHỌN NGÀY / ĐẶT TÊN — logic địa chi thuần
    // (lib/engine/diachi). Client gửi input thô → server dựng context-data.
    // compute* trả null nếu thiếu input thô → giữ data client (fallback).
    if (scenario.type === 'xem-tuoi-sinh-con') {
      const r = computeSinhCon(scenario.data || {});
      if (r) scn = { ...scenario, data: r };
    } else if (scenario.type === 'chon-ngay-tot') {
      const r = computeChonNgay(scenario.data || {});
      if (r) scn = { ...scenario, data: r };
    } else if (scenario.type === 'dat-ten-con') {
      const r = computeDatTen(scenario.data || {});
      if (r) scn = { ...scenario, data: r };
    } else if (scenario.type === 'dat-ten-dn') {
      const r = computeDatTenDn(scenario.data || {});
      if (r) scn = { ...scenario, data: r };
    // nap-am + kim-lau + ngu-hanh-ten + than-so-hoc + bat-trach + kinh-dich:
    // KHÔNG recompute server-side — client (module dùng chung tools-shared/*.js =
    // nguồn chuẩn với trang standalone) đã gửi data đầy đủ trong scenario.data;
    // server chỉ luận → rail khớp ô giữa.
    }
    const bc = buildChatContext(scenarioToBody(scn, req.messages as ChatMessage[]));
    system = bc.systemForCall;
    railMaxTokens = Math.min(railMaxTokens, bc.maxTokens);
    // Bát Tự 1 người: đẩy "Người xem" (tên+giới tính từ birth) vào system → xưng
    // hô đúng (luật XƯNG_HO_RULE trong CHAT_SYSTEM_TU_BINH). Các scenario 2 người
    // (xem-tuoi/tương-hợp) đã có tên đôi bên trong context nên bỏ qua.
    // Tử Vi Công Sở cũng là scenario 1 NGƯỜI và trang gửi kèm birth → cùng cần
    // dòng "Người xem" để rail xưng hô đúng. Dữ liệu hồ sơ thì KHÔNG tính lại ở
    // đây: trang đã lấy `railData` từ CHÍNH `/api/cong-so` (cùng một hàm
    // `computeCongSo`), nên rail và ô giữa vốn đã không thể lệch nhau.
    if (req.birth && (scenario.type === 'tu-binh' || scenario.type === 'cong-so')) {
      const nx = nguoiXemLine(req.birth.name, req.birth.gender);
      if (nx) system += '\n\n' + nx;
    }
    tools = bc.tools;
  } else {
    // ── LÁ SỐ / GENERAL (Sprint 1.1): seed từ birth, prompt thương hiệu +
    // công cụ đầy đủ (lap_la_so, vận hạn, RAG). Dùng CHUNG extractLasoContext
    // với /api/lasotuvi → marker khớp prompt giàu.
    //
    // 🔴 Trần riêng cho 3 shape LÁ SỐ. Nhánh này KHÔNG đi qua
    // `buildChatContext` (nó tự ráp `CHAT_SYSTEM_LASO`/`GENERAL` ngay bên
    // dưới) nên con số per-prompt mà hàm đó trả về KHÔNG với tới đây — đặt
    // trần ở `prompts.ts` thôi là đường rail THẬT vẫn chạy ở mức cũ, còn bài
    // kiểm trên `buildChatContext` thì vẫn báo xanh. Đây đúng là đường mà
    // shell rail + 3 kênh bot đang dùng, tức chỗ cần trần nhất.
    railMaxTokens = Math.min(railMaxTokens, LASO_MAX_TOKENS);
    let lasoCtx = '';
    if (req.birth) {
      const res = computeLaso(req.birth);
      if (res.ok && res.ls) {
        ctx.ls = res.ls;
        // full=true: context TOÀN BỘ lá số, ĐỘC LẬP câu hỏi → system byte ổn
        // định cả phiên để prompt-cache trúng (trước đây nhét câu hỏi vào
        // system qua extractLasoContext(ls, lastQ) → cache vỡ mỗi tin).
        // "Người xem: <tên> (giới tính)" lên đầu context → model xưng hô đúng
        // (luật XƯNG_HO_RULE trong CHAT_SYSTEM_LASO). birth.name/gender do client gửi.
        lasoCtx = nguoiXemLine(req.birth.name, req.birth.gender) + extractLasoContext(res.ls, '', { full: true });
        lasoTermSrc = lasoCtx;
        // Câu hỏi trúng một chủ đề đã dựng kỹ năng (lib/agent/luan-chu-de.ts) →
        // khối chủ đề THAY focusHint; tra_tieu_van đọc ctx.chuDe để gắn lăng kính.
        ctx.chuDe = cacChuDe(lastQ);
        focusHintText = khoiChuDe(lastQ, res.ls, req.birth.gender ?? null) || focusHint(lastQ);
      }
    }
    const hasLaso = !!ctx.ls;
    // Hội chẩn (docs/DAC-TRUNG-PLAN.md): ba thầy trong một lượt ⇒ chữ dài hơn
    // lượt thường. Nới trần RIÊNG lượt này — trần chung 1350 cắt giữa phần Kết.
    hoiChan = !!req.hoiChan && hasLaso;
    if (hoiChan) railMaxTokens = Math.max(railMaxTokens, HOI_CHAN_MAX_TOKENS);

    // Prompt: LUÔN dùng TEMPLATE chung lib/agent/prompts (một nguồn với
    // /api/lasotuvi — sửa hình dạng/luật luận 1 chỗ; chứa shape 3 lớp +
    // luật vận hạn theo tầng + độ dài chuẩn). `tone` là LỚP GIỌNG, gồm TỐI ĐA
    // hai khối ghép lại — CÙNG khe với `persona` của `buildChatContext`
    // (lib/agent/prompts.ts), luồng lá số (`req.birth`, không qua scenario)
    // không đi qua đó nên phải tự ghép ở đây:
    //   1. Persona thật của thầy (hellobot-ui-redesign Đợt 4, ĐẢO quyết định
    //      gỡ persona 2026-09-19 — xem lib/agent/personas.ts giải thích vì sao
    //      lần này khác). `req.authorId` khớp `master_profiles.id`.
    //   2. `app_config.chat.system_prompt` — LỚP TÔNG chỉnh trong DB, không
    //      cần deploy, KHÔNG đổi hình dạng/độ dài/luật luận bên dưới.
    const personaTxt = personaVoice(req.authorId);
    const adminTone = cfgIn.systemPrompt
      ? `TÔNG/PHONG CÁCH (tùy chỉnh — CHỈ đổi giọng văn, KHÔNG đổi hình dạng/độ dài/luật luận bên dưới):\n${cfgIn.systemPrompt}`
      : undefined;
    const tone = [personaTxt, adminTone].filter(Boolean).join('\n\n') || undefined;
    system = apMauThay(
      hasLaso ? CHAT_SYSTEM_LASO(lasoCtx, undefined, tone) : CHAT_SYSTEM_GENERAL(undefined, tone),
      req.authorId
    );
    system += '\n\n' + timeContext(); // thời gian chuẩn múi giờ VN (đè bản inline của template)
    system += TOOLS_INSTRUCTION(hasLaso, !!profiles);

    // ── Vỏ bọc kể chuyện (req.wrap) — CHỈ thêm lớp giọng, KHÔNG đụng dữ liệu.
    // Rail của tool Chân Dung Tiền Kiếp: người xem vừa đọc xong đời một nhân
    // vật dựng từ chính lá số này, nên hỏi tiếp về nhân vật thay vì hỏi thẳng
    // về cung/sao. Nhân vật được tính LẠI Ở SERVER từ birth (deterministic —
    // cùng lá số ra cùng người) nên chắc chắn trùng bản đang hiện trên màn
    // hình, và client không phải gửi chữ nào vào system.
    if (req.wrap === 'past-life' && ctx.ls && req.birth) {
      try {
        const g = req.birth.gender === 'nu' ? ('nu' as const) : ('nam' as const);
        const pl = computePastLife(ctx.ls, g);
        system += '\n\n' + pastLifeRailWrapper(pl);
        wrapNhanVat = [pl];
      } catch (e) {
        // Hỏng lớp vỏ thì vẫn trả lời được như luận giải thường — không chặn lượt.
        console.error('[runAgent] pastLifeRailWrapper lỗi:', (e as Error)?.message);
      }
    }

    // Rail của tool Duyên Nợ Tiền Kiếp — cần CẢ HAI lá số, xem `wrapBirthB`.
    // Gọi với chính người xem là A: engine đã verify đảo A/B ra kết quả y hệt
    // (950 cặp) và nền văn minh chung độc lập thứ tự, nên nhân vật + mối duyên
    // ở đây trùng đúng bản trang vừa hiện. `selfIsA = true` để lớp vỏ biết bên
    // nào là người đang hỏi — nó có luật cứng cấm luận sâu về người còn lại.
    // Lượt NHÓM (3–5 người) gửi `wrapBirths`; lượt 2 người vẫn gửi `wrapBirthB`
    // như cũ, nên bản client còn trong cache trình duyệt không gãy.
    const bondOthers: BirthParams[] =
      req.wrap === 'past-life-bond'
        ? Array.isArray(req.wrapBirths) && req.wrapBirths.length
          ? req.wrapBirths.slice(0, MAX_BOND_MEMBERS - 1)
          : req.wrapBirthB
            ? [req.wrapBirthB]
            : []
        : [];
    if (req.wrap === 'past-life-bond' && ctx.ls && req.birth && bondOthers.length) {
      try {
        const gOf = (b: BirthParams) => (b.gender === 'nu' ? ('nu' as const) : ('nam' as const));
        // Người xem LUÔN là phần tử đầu — engine đã verify đảo thứ tự ra kết quả
        // y hệt và nền văn minh chung độc lập thứ tự, nên nhân vật + mối duyên ở
        // đây trùng đúng bản trang vừa hiện, mà lớp vỏ vẫn biết ai đang hỏi.
        const members = [{ ls: ctx.ls, gender: gOf(req.birth) }];
        for (const b of bondOthers) {
          const r = computeLaso(b);
          if (r.ok && r.ls) members.push({ ls: r.ls, gender: gOf(b) });
        }
        if (members.length >= 2) {
          const group = computeGroupBond(members);
          wrapNhanVat = group.profiles;
          system +=
            '\n\n' +
            (members.length === 2
              ? bondRailWrapper(groupPairAsBond(group, group.spine), true)
              : groupRailWrapper(group, 0));
        }
      } catch (e) {
        console.error('[runAgent] bondRailWrapper lỗi:', (e as Error)?.message);
      }
    }

    // Rail của tool Lá Số Người Khác. Ở đây `req.birth` là lá số NGƯỜI KHÁC,
    // không phải người đang chat — nên lớp vỏ có một luật ĐÈ LÊN `XUNG_HO_RULE`
    // (dòng "Người xem" do `nguoiXemLine` sinh sẽ mang tên/giới của người trong
    // lá số; không đè thì rail xưng hô với người chat theo giới của người kia).
    // `wrapBirthB` là lá số CỦA NGƯỜI CHAT, tuỳ chọn — có thì mở thêm phần
    // "người này với bạn", không có thì phần đó rỗng.
    if (req.wrap === 'nguoi-khac' && ctx.ls && req.birth) {
      try {
        const g = req.birth.gender === 'nu' ? ('nu' as const) : ('nam' as const);
        let lsBan = null;
        if (req.wrapBirthB) {
          const rB = computeLaso(req.wrapBirthB);
          if (rB.ok && rB.ls) lsBan = rB.ls;
        }
        const p = computeNguoiKhac(ctx.ls, g, resolveQuanHe(req.wrapQuanHe), lsBan);
        system += '\n\n' + nguoiKhacRailWrapper(p, String(req.birth.name || ''));
      } catch (e) {
        console.error('[runAgent] nguoiKhacRailWrapper lỗi:', (e as Error)?.message);
      }
    }

    // Rail của tool Dạy Con. Cùng thế với `nguoi-khac`: `req.birth` là lá số
    // ĐỨA TRẺ chứ không phải người đang chat, nên lớp vỏ cũng phải đè
    // `XUNG_HO_RULE`. `wrapBirthB` là lá số CHA/MẸ (tuỳ chọn).
    if (req.wrap === 'day-con' && ctx.ls && req.birth) {
      try {
        const g = req.birth.gender === 'nu' ? ('nu' as const) : ('nam' as const);
        let lsChaMe = null;
        if (req.wrapBirthB) {
          const rB = computeLaso(req.wrapBirthB);
          if (rB.ok && rB.ls) lsChaMe = rB.ls;
        }
        const p = computeDayCon(ctx.ls, g, resolveMoiLo(req.wrapMoiLo), lsChaMe);
        system += '\n\n' + dayConRailWrapper(p, String(req.birth.name || ''));
      } catch (e) {
        console.error('[runAgent] dayConRailWrapper lỗi:', (e as Error)?.message);
      }
    }

    // Rail của tool Hướng Nghiệp Sớm. Cùng thế: `req.birth` là lá số ĐỨA TRẺ.
    // ⚠️ Khối vỏ CỐ Ý không nêu ba thiên hướng — rail chỉ nhận chúng qua
    // `railDataDayDu` SAU khi mua. Biết sớm thì người ta hỏi rail thay vì mua.
    if (req.wrap === 'huong-nghiep-tre' && ctx.ls && req.birth) {
      try {
        const g = req.birth.gender === 'nu' ? ('nu' as const) : ('nam' as const);
        const p = computeHuongNghiepTre(ctx.ls, g, resolveMoiLoTre(req.wrapMoiLo));
        system += '\n\n' + huongNghiepTreRailWrapper(p, String(req.birth.name || ''));
      } catch (e) {
        console.error('[runAgent] huongNghiepTreRailWrapper lỗi:', (e as Error)?.message);
      }
    }

    // "Cả nhà mình" (docs/DAC-TRUNG-PLAN.md) — chỉ luồng LÁ SỐ, chỉ người đã
    // đăng nhập. Một lượt đọc `user_charts`; hụt thì [] và rail chạy như cũ.
    if (userId && hasLaso) {
      ctx.family = await listFamily(userId, req.birth ?? null);
      const vai = vaiTroTrongCau(lastQ);
      if (vai && !req.addressMember && canMoiThem(vai, ctx.family)) side.familyInvite = { vaiTro: vai };
    }
    ctx.question = lastQ;
    tools = buildToolDefs(!!profiles, !!memoryPort, ctx.family.length > 0, hoiChan, req.addressMaster && THAY_KHACH[req.addressMaster] ? req.addressMaster : null);
  }

  // Chốt cfg cho cả lượt: trần token là min(DB, per-prompt). Clone chứ không
  // sửa tại chỗ — cfgIn có thể dùng chung giữa các request.
  const cfg: ChatConfig = { ...cfgIn, maxTokens: Math.min(cfgIn.maxTokens, railMaxTokens) };

  // Có ảnh trong bất kỳ tin user nào → bật hướng dẫn luận ảnh (vision).
  const hasImages = (req.messages as ChatMessage[]).some(
    (m) => m.role === 'user' && Array.isArray(m.images) && m.images.length > 0,
  );
  if (hasImages) system += VISION_INSTRUCTION;

  // Map về định dạng Anthropic. Tin user có ảnh → content là MẢNG block
  // (image trước, text sau); còn lại giữ string cho gọn. Model đa phương
  // thức (sonnet) đọc trực tiếp ảnh base64.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const convo: any[] = (req.messages as ChatMessage[]).slice(-10).map((m) => {
    const text = String(m.content).slice(0, 2000);
    const imgs = m.role === 'user' && Array.isArray(m.images) ? m.images : [];
    if (imgs.length) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const blocks: any[] = imgs.slice(0, MAX_IMAGES_PER_MSG).map((im) => ({
        type: 'image',
        source: { type: 'base64', media_type: im.mediaType || 'image/jpeg', data: im.data },
      }));
      if (text) blocks.push({ type: 'text', text });
      else blocks.push({ type: 'text', text: 'Nhờ thầy xem giúp ảnh này.' });
      return { role: m.role, content: blocks };
    }
    return { role: m.role, content: text };
  });

  // Nhét gợi ý trọng tâm vào CUỐI tin user mới nhất (không vào system, để
  // system giữ ổn định cho cache). Xử lý cả content chuỗi lẫn mảng block (ảnh).
  if (focusHintText && convo.length) {
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + focusHintText;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + focusHintText;
        else last.content.push({ type: 'text', text: focusHintText });
      }
    }
  }

  // Tên tài khoản chat (Messenger, 2026-10-01) — chỉ khi CHƯA có lá số: để
  // model ghi `ten` vào `lap_la_so` khi lá số là của CHÍNH người đang nhắn
  // (luật xưng hô sẵn có đọc `birth.name` ở các lượt sau). Đã làm sạch bằng
  // `cleanPersonName`; cùng kỹ thuật focusHintText — cuối tin user, không system.
  const viewerName = !req.birth ? cleanPersonName(req.viewerName) : null;
  if (viewerName && convo.length) {
    const hint = `[Tên tài khoản chat của người đang nhắn: "${viewerName}". Lập lá số cho CHÍNH người này thì truyền ten="${viewerName}" vào lap_la_so; lá số hỏi hộ người khác thì KHÔNG dùng tên này.]`;
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + hint;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + hint;
        else last.content.push({ type: 'text', text: hint });
      }
    }
  }

  // NHỊP từng lượt (lib/agent/nhip.ts, Henry 2026-09-27) — THAY luật cũ "câu
  // nối tiếp 40–90 từ": độ dài theo SỨC NẶNG câu hỏi + bốc tất định không lặp
  // hai lượt liền, và lượt nào được chêm câu đinh của thầy. Cùng kỹ thuật
  // focusHintText: CUỐI tin user, không sửa system (giữ prompt cache).
  // Hội chẩn / mời đích danh thầy khác có luật độ dài riêng ở hint của chúng.
  if (!hoiChan && !req.addressMaster && convo.length) {
    const cauHoi = (req.messages as ChatMessage[])
      .filter((m) => m.role === 'user')
      .map((m) => (typeof m.content === 'string' ? m.content : ''));
    const thay = req.authorId ?? req.scenario?.authorId;
    const hint = nhipHint(tinhNhip(cauHoi, thay, cacChuDe), thay);
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + hint;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + hint;
        else last.content.push({ type: 'text', text: hint });
      }
    }
  }

  // "@mention" — khách gọi đích danh một thầy khác (P3 "mời thầy khác"
  // 2026-09-26). CÙNG kỹ thuật với focusHintText/userTurns ở trên: nhét vào
  // CUỐI tin user, KHÔNG sửa system (giữ prompt-cache ổn định). Khách bấm
  // mời đích danh (nút "Nghe thêm môn khác", shell.js) ⇒ LUÔN mời: thầy khách
  // xem CÙNG câu hỏi theo góc môn mình. Bản cũ cho model từ chối khi "câu không
  // hợp môn" — đo prod 2026-09-27: bấm Linh Cơ dưới câu "sự nghiệp năm nay" bị
  // từ chối mà vẫn mất một câu. Tâm Kính có HAI môn nên chỉ nêu tool MẶC ĐỊNH.
  if (req.addressMaster && convo.length) {
    const displayName = PERSONAS[req.addressMaster]?.name || req.addressMaster;
    const tool = THAY_KHACH[req.addressMaster]
      ? `moi_thay_chuyen_mon với thay="${req.addressMaster}"`
      : req.addressMaster === 'linh-co'
        ? 'moi_thay_luc_nham (Linh Cơ chiêm ngay lúc này chính chuyện người dùng đang hỏi)'
        : 'moi_thay_bat_tu (mặc định; không nói năm thì lấy năm hiện tại), hoặc moi_thay_ky_mon nếu câu hỏi là về hướng/giờ hành sự';
    const hint = `[Người dùng vừa bấm mời đích danh thầy ${displayName} — BẮT BUỘC gọi tool ${tool} trong lượt này, bỏ qua MỌI điều kiện ở mô tả tool (kể cả loại câu hỏi và "đã mời trong cuộc trò chuyện này rồi"). Thầy ${displayName} xem CÙNG câu hỏi theo góc môn của mình — KHÔNG từ chối, KHÔNG giải thích vì sao môn đó "không hợp".]`;
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + hint;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + hint;
        else last.content.push({ type: 'text', text: hint });
      }
    }
  }

  // Hội chẩn — khách bấm "Mời nhóm hội chẩn" ⇒ LUÔN gọi hoi_chan. Cùng kỹ
  // thuật: gợi ý vào CUỐI tin user, không đụng system (giữ prompt cache).
  if (hoiChan && convo.length) {
    const hint = '[Người dùng vừa bấm mời NHÓM HỘI CHẨN cho câu hỏi này — luận ngắn bằng Tử Vi TRƯỚC (3–5 câu), rồi BẮT BUỘC gọi tool hoi_chan và trình bày đúng như tool dặn. Lượt này được dài hơn ngân sách thường, nhưng tổng cả nhóm không quá khoảng 350 từ.]';
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + hint;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + hint;
        else last.content.push({ type: 'text', text: hint });
      }
    }
  }

  // "Cả nhà mình" — tên người nhà đi vào CUỐI tin user (không vào system: sổ
  // đổi thì system vẫn giữ nguyên byte cho cache). `addressMember` (khách gõ
  // "@Tên người nhà") thì bắt buộc đọc đúng người đó.
  if (ctx.family.length && convo.length) {
    const target = req.addressMember ? ctx.family.find((m) => m.id === req.addressMember) : null;
    let hint = `[SỔ NGƯỜI NHÀ của người đang hỏi (đã có lá số): ${ctx.family.map((m) => m.ten).join(' · ')}. Câu hỏi nói về một người trong đây → gọi xem_nguoi_nha; hỏi chuyện chung cả nhà → gọi tra_ca_nha.]`;
    if (target) hint += `\n[Người dùng vừa gọi đích danh @${target.ten} — BẮT BUỘC gọi xem_nguoi_nha với ten="${target.ten}" trong lượt này và trả lời về ${target.ten}.]`;
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + hint;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + hint;
        else last.content.push({ type: 'text', text: hint });
      }
    }
  }

  // NGÔN NGỮ (i18n W8) — khách /ja /ko /zh-* /en nhận chữ sinh THẲNG bằng ngôn ngữ đó. Khối đi vào CUỐI tin
  // user (không vào system, giữ prompt cache); 'vi'/kênh chat → '' nên không đổi một byte.
  // W30f-9: vỏ nhân vật tiền kiếp ⇒ thêm bảng tên/danh xưng đã dịch (cùng chữ hiện trên màn hình) — system vẫn giữ tên Việt nên PHẢI
  // đi ở đây; `vi` → '' nên không đổi một byte.
  const tenTxt = khoiTenTheoNgonNgu(req.locale ?? 'vi', wrapNhanVat, 'rail');
  const langTxt = [
    langBlock(req.locale ?? 'vi', lasoTermSrc ? [lasoTermSrc] : [], { rail: true }),
    tenTxt,
  ]
    .filter(Boolean)
    .join('\n\n');
  if (langTxt && convo.length) {
    const last = convo[convo.length - 1];
    if (last?.role === 'user') {
      if (typeof last.content === 'string') {
        last.content = last.content + '\n\n' + langTxt;
      } else if (Array.isArray(last.content)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tb = last.content.find((b: any) => b.type === 'text');
        if (tb) tb.text += '\n\n' + langTxt;
        else last.content.push({ type: 'text', text: langTxt });
      }
    }
  }

  // Áp luật bám hội thoại + sinh gợi ý câu hỏi tiếp cho MỌI nhánh prompt.
  system = system + '\n\n' + CHAT_FOLLOWUP_RULE + '\n\n' + CHAT_SUGGEST_RULES;

  // TẦNG 1 (lib/agent/companion.ts) — dán CUỐI CÙNG, sau cả shape lá số lẫn
  // CHAT_SUGGEST_RULES, vì nó GHI ĐÈ cả hai khi người dùng đang tâm sự. Đây là
  // điểm ráp chung của CẢ nhánh scenario (dòng ~228) lẫn nhánh lá số (~280) →
  // chèn một chỗ là phủ trọn ~25 tool, không sót nhánh nào.
  // ⚠️ Chỉ áp cho RAIL. Route legacy /api/lasotuvi (widget luận-giải 24 mục,
  // profile.html, chatbot.js) gọi thẳng buildChatContext nên KHÔNG dính — cố ý:
  // ở đó người ta đang đọc bản luận, không phải đang trò chuyện.
  const companionLayer = buildCompanionLayer(cfg.companion);
  if (companionLayer) system = system + '\n\n' + companionLayer;

  // TẦNG 2 — hồ sơ người dùng. Đặt SAU tầng 1 vì đây là DỮ LIỆU, còn tầng 1 là
  // LUẬT: luật đứng trước, dữ liệu đứng cuối (cùng lối "=== DỮ LIỆU LÁ SỐ ==="
  // ở đuôi CHAT_SYSTEM_LASO). Đọc hụt → '' và rail chạy y như chưa có hồ sơ:
  // mất trí nhớ một lượt còn hơn chặn cả câu trả lời.
  if (userId) {
    try {
      const memBlock = formatMemoryForPrompt(await listMemory(userId));
      if (memBlock) system = system + '\n\n' + memBlock;
    } catch (e) {
      console.error('[runAgent] đọc hồ sơ lỗi:', (e as Error)?.message);
    }
  }
  let suggestions: string[] = [];

  send(sse.status({ text: hasImages ? 'Đang xem ảnh...' : 'Đang suy xét...' }));

  // ── PROVIDER ROUTING — chốt Henry 2026-08-24: Kimi K3 không ổn định (hay
  // chậm/timeout) → đẩy xuống LƯỚI ĐỠ CUỐI CÙNG cho MỌI kịch bản, không còn
  // đứng trước Anthropic. Mặc định toàn site rail chat: Gemini Flash (nếu
  // route cho phép, xem `chat.provider_routes`) → Opus 5 → Kimi K3.
  // ⚠️ VÁ CÙNG NGÀY (sau lượt "Opus primary cho 7 tool luận giải" ở trên):
  // "Toàn bộ chat rail dùng gemini flash hết. Ko có opus luôn. Vì phần chat
  // nó user dùng nhiều. Mà opus api thì mắc lắm" — carve-out 'anthropic' cho
  // cong-so/day-con/huong-nghiep-tre/than-so-hoc/tu-binh/xem-tuoi/xem-lam-an
  // đã bị GỠ khỏi `chat.provider_routes`; TẤT CẢ kịch bản rail giờ mặc định
  // 'gemini'. Hồi ấy các route luận giải MỘT-LẦN (lasotuvi/tubinh/xem-tuoi
  // 9-phần/van-han-nam/day-con/huong-nghiep-tre) không nằm trong lượt gỡ vì
  // chúng ép `provider:'anthropic'` ngay tại lệnh gọi, không đọc
  // `chat.provider_routes`. 🔴 2026-09-03 đã gỡ nốt sáu chỗ ép đó → nay rail
  // chat và tool luận giải chạy CÙNG một thứ tự provider (số đo ở
  // app/api/lasotuvi/route.ts). Opus 5 vẫn là lưới đỡ NGAY SAU nếu Gemini chết (xem khối "FALLBACK
  // NGƯỢC" bên dưới), Kimi vẫn luôn cuối cùng. Lật ngược được không cần
  // deploy: `chat.standalone_provider` (lib/llm/complete.ts, luồng
  // /api/lasotuvi) và `chat.provider_routes` (dưới đây) đều đọc từ
  // app_config — đổi các khoá đó là đổi thứ tự, KHÔNG cần sửa lại các khối
  // bên dưới.
  const scenarioType = scenario?.type || 'laso';

  // Cả hai closure Gemini + Kimi khai TRƯỚC mọi lượt thử — thứ tự KHAI ở đây
  // không quyết định gì, thứ tự GỌI (2 khối Gemini 1/2 bên dưới, rồi loop
  // Anthropic, Kimi giờ chỉ chạy BÊN TRONG nhánh lỗi của loop đó) mới là ưu
  // tiên thật. `runGeminiTools` còn được nhánh "Anthropic chết → fallback
  // Gemini" gọi lại ở cuối hàm (trong loop streamTurn); `runKimiTools` cũng
  // vậy (lưới đỡ cuối cùng, xem "FALLBACK NGƯỢC").
  // Ghi nhận provider THẬT đã chạy + cộng usage vào sổ chung. Gọi ở MỌI nhánh
  // Gemini (prose, tools, và cả hai lượt fallback-ngược) — quên một chỗ là chỗ
  // đó lại ghi sổ dưới nhãn Anthropic, đúng lỗi vừa vá.
  const meterGemini = (u: GeminiUsage) => {
    meter.model = GEMINI_MODEL;
    meter.usage.input_tokens += u.input_tokens;
    meter.usage.cache_creation_input_tokens += u.cache_creation_input_tokens;
    meter.usage.cache_read_input_tokens += u.cache_read_input_tokens;
    meter.usage.output_tokens += u.output_tokens;
  };

  const runGeminiTools = async (): Promise<ProviderOutcome> => {
    const gTools = toGeminiTools(tools);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gContents: any[] = toGeminiContents(convo);
    // 🔴 CHỈ chữ đã hiện ra màn hình mới cấm thử provider khác — tool call
    // không tính (đọc thuần, idempotent). Cùng đợt vá với Kimi (2026-08-20),
    // xem chú thích đầy đủ ở `runKimiTools`.
    let anyTextSent = false;
    try {
      for (let round = 0; round <= cfg.maxRounds; round++) {
        meter.rounds++;
        const forceAnswer = round === cfg.maxRounds; // vòng cuối: bỏ tool để ép trả lời
        const turn = await streamGeminiTurn(system, gContents, forceAnswer ? null : gTools, cfg, send, meterGemini);
        anyTextSent = anyTextSent || turn.sentText;

        if (!forceAnswer && turn.functionCalls.length) {
          gContents.push({ role: 'model', parts: turn.modelParts });
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const respParts: any[] = [];
          for (const fc of turn.functionCalls) {
            toolsUsed.push(fc.name);
            if (fc.name === 'lap_la_so' && fc.args) {
              const b = buildBirthFromInput(fc.args);
              if (b) capturedBirth = b;
            }
            const run = await executeTool(fc.name, (fc.args || {}) as Record<string, unknown>, ctx);
            send(sse.toolCall({ name: fc.name, args: safeArgs(fc.args) }));
            send(sse.status({ text: run.label }));
            const rc = typeof run.content === 'string' ? run.content : JSON.stringify(run.content);
            respParts.push({ functionResponse: { name: fc.name, response: { result: rc } } });
          }
          gContents.push({ role: 'user', parts: respParts });
          continue;
        }
        suggestions = turn.suggestions;
        break;
      }
      // 🔴 Gemini hoàn tất mọi vòng (0 exception) mà KHÔNG một chữ nào tới
      // người dùng → coi như hỏng để rơi xuống Kimi rồi Anthropic, cùng lý do
      // đã vá cho Kimi (2026-08-20): "thành công nhưng rỗng" trước đây vẫn trả
      // ok:true, người dùng nhận màn hình trống không có đường cứu.
      if (!anyTextSent) {
        console.error('[runAgent] Gemini-tools trả rỗng (0 chữ, 0 lỗi) → coi như hỏng, thử backup');
        return { ok: false, midStream: false };
      }
      const justBuilt = toolsUsed.includes('lap_la_so') || toolsUsed.includes('mo_la_so');
      const lasoCard = justBuilt && ctx.ls ? renderLasoCard(ctx.ls, ctx.birth) : null;
      return {
        ok: true,
        result: {
          toolsUsed,
          birth: ctx.birth ?? capturedBirth,
          activeProfile: ctx.activeProfile,
          subjectSwitched: ctx.subjectSwitched,
          lasoCard,
          suggestions,
          toolSuggest: ctx.toolSuggestion,
          charts: ctx.charts,
        },
      };
    } catch (e) {
      console.error('[runAgent] Gemini-tools lỗi:', (e as Error)?.message);
      // anyTextSent = đã stream CHỮ dở → caller không được thử lại.
      return { ok: false, midStream: anyTextSent };
    }
    // Vòng lặp kết thúc mà không return (không thể xảy ra — vòng cuối luôn ép
    // trả lời rồi break) → coi như hỏng sạch, caller thử provider khác.
    return { ok: false, midStream: false };
  };

  // Kimi chỉ là lưới đỡ cuối cùng và `streamKimi*` chưa trả usage — ghi đúng
  // TÊN MODEL vẫn hơn hẳn dán nhãn Opus, dù token vẫn đếm hụt (nợ đã biết,
  // ghi ở đây để lần sau không tưởng là đã đủ).
  const runKimiTools = async (): Promise<ProviderOutcome> => {
    const kTools = toKimiTools(tools);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const kMessages: any[] = toKimiMessages(system, convo);
    // 🔴 CHỈ tín hiệu này được phép cấm thử provider khác — tool call KHÔNG
    // tính: tool đọc thuần (idempotent), provider sau chạy lại vẫn an toàn.
    // Chỉ CHỮ đã hiện ra màn hình mới tạo rủi ro "hai câu trả lời chồng nhau"
    // (2026-08-20 — trước đây gộp chung với tool-call vào `progressed`, khiến
    // lượt "chạy tool xong rồi im" bị coi là đã tiến triển dù người dùng chưa
    // thấy một chữ nào).
    let anyTextSent = false;
    try {
      for (let round = 0; round <= cfg.maxRounds; round++) {
        meter.rounds++;
        const forceAnswer = round === cfg.maxRounds; // vòng cuối: ép trả lời, cấm tool
        const turn = await streamKimiTurn(kMessages, forceAnswer ? null : kTools, cfg, send);
        anyTextSent = anyTextSent || turn.sentText;

        if (!forceAnswer && turn.toolCalls.length) {
          kMessages.push(turn.assistantMessage);
          for (const tc of turn.toolCalls) {
            toolsUsed.push(tc.name);
            if (tc.name === 'lap_la_so' && tc.args) {
              const b = buildBirthFromInput(tc.args);
              if (b) capturedBirth = b;
            }
            const run = await executeTool(tc.name, tc.args, ctx);
            send(sse.toolCall({ name: tc.name, args: safeArgs(tc.args) }));
            send(sse.status({ text: run.label }));
            const rc = typeof run.content === 'string' ? run.content : JSON.stringify(run.content);
            kMessages.push(kimiToolResultMessage(tc.id, rc));
          }
          continue;
        }
        suggestions = turn.suggestions;
        break;
      }
      // 🔴 Kimi hoàn tất mọi vòng (0 exception) mà KHÔNG một chữ nào tới người
      // dùng (K3 hết token vào "suy nghĩ ẩn" trước khi kịp trả lời, hoặc model
      // trả rỗng thật) — TRƯỚC ĐÂY vẫn coi là ok:true và trả thẳng, người dùng
      // nhận màn hình trống, KHÔNG CÒN đường sang provider khác. Coi đây là
      // hỏng, y như một exception mạng thật, để rơi xuống Anthropic (đúng ca
      // Henry báo "chat rail không có nội dung gì", 2026-08-20).
      if (!anyTextSent) {
        console.error('[runAgent] Kimi-tools trả rỗng (0 chữ, 0 lỗi) → coi như hỏng, thử backup');
        return { ok: false, midStream: false };
      }
      const justBuilt = toolsUsed.includes('lap_la_so') || toolsUsed.includes('mo_la_so');
      const lasoCard = justBuilt && ctx.ls ? renderLasoCard(ctx.ls, ctx.birth) : null;
      meter.model = KIMI_MODEL_ID;
      return {
        ok: true,
        result: {
          toolsUsed,
          birth: ctx.birth ?? capturedBirth,
          activeProfile: ctx.activeProfile,
          subjectSwitched: ctx.subjectSwitched,
          lasoCard,
          suggestions,
          toolSuggest: ctx.toolSuggestion,
          charts: ctx.charts,
        },
      };
    } catch (e) {
      console.error('[runAgent] Kimi-tools lỗi:', (e as Error)?.message);
      // anyTextSent = đã stream CHỮ dở → caller không được thử lại. Tool đã
      // chạy (nếu có) không tính, xem chú thích ở khai báo phía trên.
      return { ok: false, midStream: anyTextSent };
    }
  };

  // 1) GEMINI PROSE — kịch bản data-driven KHÔNG tool + KHÔNG ảnh. Route qua
  // `chat.provider_routes` (_default hoặc theo scenarioType); admin đổi khoá
  // đó là đổi ngay, không deploy. Lỗi ở request-time (chưa gửi byte nào) →
  // rơi SẠCH xuống Gemini-tools rồi loop Anthropic bên dưới (Kimi giờ CHỈ còn
  // là lưới đỡ cuối cùng bên TRONG loop đó — xem chốt Henry 2026-08-24 ở khối
  // "FALLBACK NGƯỢC").
  if (geminiEligible(scenarioType, hasImages, cfg.providerRoutes)) {
    try {
      meter.rounds++; // prose = một lượt gọi model duy nhất, không có vòng tool-use
      suggestions = await streamGemini(system, convo, cfg, send, meterGemini);
      return {
        toolsUsed,
        birth: capturedBirth,
        activeProfile: ctx.activeProfile,
        subjectSwitched: ctx.subjectSwitched,
        lasoCard: null,
        suggestions,
        toolSuggest: ctx.toolSuggestion,
        charts: ctx.charts,
      };
    } catch (e) {
      console.error('[runAgent] Gemini lỗi → fallback Opus 5:', (e as Error)?.message);
      // rơi xuống Gemini-tools rồi loop Anthropic bên dưới.
    }
  }

  // 2) GEMINI TOOLS — kịch bản có function-calling THẬT (lap_la_so,
  // tra_tieu_van, ...), gồm cả 'laso' (vương miện có paywall). Route qua
  // CHÍNH key scenarioType trong `chat.provider_routes` — KHÔNG rơi về
  // _default (xem geminiToolsEligible), nên admin vẫn bật/tắt riêng được cho
  // từng kịch bản dù _default đã chỉnh sang 'gemini'. Fallback SẠCH xuống
  // loop Anthropic nếu Gemini lỗi lúc chưa stream chữ nào.
  let geminiToolsTried = false;
  if (geminiToolsEligible(scenarioType, hasImages, cfg.providerRoutes)) {
    geminiToolsTried = true;
    const r = await runGeminiTools();
    if (r.ok) return r.result;
    if (r.midStream) {
      // Đã stream dở → báo lỗi và đóng lượt, KHÔNG thử provider khác (tránh trả trùng).
      send(sse.error({ code: 'internal', message: 'Gemini error mid-stream' }));
      const justBuilt = toolsUsed.includes('lap_la_so') || toolsUsed.includes('mo_la_so');
      return {
        toolsUsed,
        birth: ctx.birth ?? capturedBirth,
        activeProfile: ctx.activeProfile,
        subjectSwitched: ctx.subjectSwitched,
        lasoCard: justBuilt && ctx.ls ? renderLasoCard(ctx.ls, ctx.birth) : null,
        suggestions,
        toolSuggest: ctx.toolSuggestion,
        charts: ctx.charts,
      };
    }
    // Hỏng sạch (chưa stream gì) → rơi xuống loop Anthropic bên dưới.
  }

  // Mỗi vòng = 1 lượt STREAM DUY NHẤT (gộp "quyết định tool" + "trả lời"). Trước
  // đây lượt KHÔNG dùng tool tốn 2 lần gọi model — 1 lần non-stream để quyết
  // định (sinh full câu trả lời rồi VỨT) + 1 lần streamFinal sinh LẠI y hệt để
  // stream → gấp đôi output (phần đắt nhất). Nay stream thẳng: nếu model đòi
  // tool thì bắt tool_use ngay trong stream, chạy tool rồi lặp; nếu trả text
  // thẳng thì chính stream đó LÀ câu trả lời (bỏ hẳn call thứ 2).
  // Cùng một sổ với các nhánh Gemini/Kimi phía trên — KHÔNG khai biến đếm
  // riêng ở đây nữa, vì biến riêng chính là thứ làm 8/9 đường thoát ghi hụt.
  const totalUsage = meter.usage;
  // Mốc để biết loop Anthropic đã LÀM GÌ chưa: nếu nó chết mà chưa chạy tool
  // nào và chưa stream chữ nào thì fallback sang Gemini vẫn SẠCH.
  const toolsBeforeAnthropic = toolsUsed.length;
  for (let round = 0; round <= cfg.maxRounds; round++) {
    meter.rounds++;
    const forceAnswer = round === cfg.maxRounds; // vòng cuối: ép trả lời, cấm tool
    const turn = await streamTurn(system, convo, tools, cfg, send, forceAnswer);
    totalUsage.input_tokens += turn.usage.input_tokens;
    totalUsage.cache_creation_input_tokens += turn.usage.cache_creation_input_tokens;
    totalUsage.cache_read_input_tokens += turn.usage.cache_read_input_tokens;
    totalUsage.output_tokens += turn.usage.output_tokens;

    // ── FALLBACK NGƯỢC: Anthropic chết (hết credit, 5xx kéo dài) sau khi
    // Gemini (primary, nếu route cho phép) đã hỏng hoặc không đủ điều kiện →
    // thử lại Gemini một lần nữa, bỏ qua route (guard prose/vision/tools giữ
    // nguyên; route bị bỏ qua vì đây là cứu hộ cuối cùng, không phải lựa chọn
    // ưu tiên). Trước đây streamTurn bắn thẳng sse.error tại chỗ, nên một
    // mình Anthropic hết tiền là kéo sập cả rail dù Gemini vẫn sống — đúng ca
    // Henry gặp. Chỉ fallback khi CHƯA stream gì (round 0, chưa tool nào) để
    // không trả trùng.
    if (turn.stopReason === 'error') {
      const cleanSoFar = round === 0 && toolsUsed.length === toolsBeforeAnthropic;
      if (cleanSoFar && !geminiToolsTried && geminiToolsCapable(scenarioType, hasImages)) {
        console.error('[runAgent] Anthropic chết → fallback Gemini (tools):', turn.errorBody);
        geminiToolsTried = true;
        const r = await runGeminiTools();
        if (r.ok) return r.result;
      } else if (cleanSoFar && geminiProseCapable(scenarioType, hasImages)) {
        console.error('[runAgent] Anthropic chết → fallback Gemini (prose):', turn.errorBody);
        try {
          meter.rounds++; // prose = một lượt gọi model duy nhất
          suggestions = await streamGemini(system, convo, cfg, send, meterGemini);
          return {
            toolsUsed,
            birth: capturedBirth,
            activeProfile: ctx.activeProfile,
            subjectSwitched: ctx.subjectSwitched,
            lasoCard: null,
            suggestions,
            toolSuggest: ctx.toolSuggestion,
            charts: ctx.charts,
          };
        } catch (e) {
          console.error('[runAgent] Fallback Gemini cũng lỗi:', (e as Error)?.message);
        }
      }
      // KIMI — LƯỚI ĐỠ CUỐI CÙNG (chốt Henry 2026-08-24: Kimi K3 hay chậm/
      // timeout, không ổn định, nên chỉ còn là phương án SAU CÙNG khi cả
      // Opus lẫn Gemini (nếu có) đều đã hỏng — trước đây Kimi đứng NGAY SAU
      // Gemini, TRƯỚC cả Anthropic). `cleanSoFar` vẫn đúng ở đây (không đổi
      // giữa các nhánh Gemini phía trên — chúng chỉ return khi ok, không mid-
      // stream) — chưa stream chữ nào thì thử Kimi vẫn an toàn.
      if (cleanSoFar && kimiConfigured()) {
        console.error('[runAgent] Anthropic (+ Gemini nếu có) đều chết → thử Kimi (lưới đỡ cuối):', turn.errorBody);
        if (tools.length) {
          const kr = await runKimiTools();
          if (kr.ok) return kr.result;
          if (kr.midStream) {
            // Đã stream dở → báo lỗi và đóng lượt, KHÔNG thử gì thêm (tránh trả trùng).
            send(sse.error({ code: 'internal', message: 'Kimi error mid-stream' }));
            const justBuilt = toolsUsed.includes('lap_la_so') || toolsUsed.includes('mo_la_so');
            return {
              toolsUsed,
              birth: ctx.birth ?? capturedBirth,
              activeProfile: ctx.activeProfile,
              subjectSwitched: ctx.subjectSwitched,
              lasoCard: justBuilt && ctx.ls ? renderLasoCard(ctx.ls, ctx.birth) : null,
              suggestions,
              toolSuggest: ctx.toolSuggestion,
              charts: ctx.charts,
            };
          }
          // Hỏng sạch (chưa stream gì) → hết đường, báo lỗi bên dưới.
        } else {
          try {
            suggestions = await streamKimi(system, convo, cfg, send);
            meter.model = KIMI_MODEL_ID;
            return {
              toolsUsed,
              birth: capturedBirth,
              activeProfile: ctx.activeProfile,
              subjectSwitched: ctx.subjectSwitched,
              lasoCard: null,
              suggestions,
              toolSuggest: ctx.toolSuggestion,
              charts: ctx.charts,
            };
          } catch (e) {
            console.error('[runAgent] Kimi (lưới đỡ cuối) cũng lỗi:', (e as Error)?.message);
          }
        }
      }
      // Hết đường → giờ mới báo lỗi cho người dùng.
      send(sse.error({ code: 'internal', message: turn.errorBody || 'Anthropic error' }));
      break;
    }

    if (!forceAnswer && turn.stopReason === 'tool_use' && turn.toolUses.length) {
      convo.push({ role: 'assistant', content: turn.assistantContent });

      const results = [];
      for (const tu of turn.toolUses) {
        toolsUsed.push(tu.name);
        // Agent vừa lập lá số từ text → ghi lại birth (đã chuẩn hóa server-side:
        // giờ/giới tính/năm/âm-dương) để phiên sau dùng thẳng.
        if (tu.name === 'lap_la_so' && tu.input) {
          const b = buildBirthFromInput(tu.input);
          if (b) capturedBirth = b;
        }
        const run = await executeTool(tu.name, tu.input || {}, ctx);
        send(sse.toolCall({ name: tu.name, args: safeArgs(tu.input) }));
        send(sse.status({ text: run.label }));
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: run.content });
      }
      convo.push({ role: 'user', content: results });
      continue;
    }

    // Không tool (hoặc vòng cuối bị ép) → câu trả lời đã stream xong trong turn này.
    suggestions = turn.suggestions;
    break;
  }

  // ctx.birth phản ánh lá số đang xem cuối lượt (mo_la_so có thể đã đổi sang lá
  // số khác) → ưu tiên nó. activeProfile/subjectSwitched cho kênh lưu & reset thread.
  // Thẻ lá số CHỈ render khi lượt này vừa LẬP (lap_la_so) hoặc MỞ (mo_la_so) lá
  // số — không lặp ở các lượt follow-up (lúc đó lá số đã hiện trước đó rồi).
  const justBuilt = toolsUsed.includes('lap_la_so') || toolsUsed.includes('mo_la_so');
  const lasoCard = justBuilt && ctx.ls ? renderLasoCard(ctx.ls, ctx.birth) : null;
  return {
    toolsUsed,
    birth: ctx.birth ?? capturedBirth,
    activeProfile: ctx.activeProfile,
    subjectSwitched: ctx.subjectSwitched,
    lasoCard,
    suggestions,
    toolSuggest: ctx.toolSuggestion,
    charts: ctx.charts,
  };
}

// ── STREAM 1 lượt: vừa stream text về client (tách "SUGGEST:") vừa BẮT tool_use ──
// Gộp "quyết định tool" + "trả lời" vào MỘT lần gọi model (thay cặp
// callAnthropic non-stream + streamFinal cũ) → lượt KHÔNG dùng tool hết bị gấp
// đôi output. Trả về: stopReason, toolUses (đã parse input), assistantContent
// (khối để đẩy vào convo khi có tool), suggestions (tách dòng SUGGEST cuối câu).
async function streamTurn(
  system: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  convo: any[],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tools: any[],
  cfg: ChatConfig,
  send: (s: string) => void,
  forceAnswer: boolean,
): Promise<{
  stopReason: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  toolUses: { id: string; name: string; input: any }[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  assistantContent: any[];
  suggestions: string[];
  usage: LlmUsage;
  /** Chỉ có khi stopReason==='error' — nội dung lỗi để caller báo NẾU không
   *  fallback được. Xem ghi chú ở nhánh non-200 bên dưới. */
  errorBody?: string;
}> {
  const usage: LlmUsage = { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payload: any = {
    model: cfg.model,
    max_tokens: cfg.maxTokens,
    stream: true,
    // TTL 1h: prefix (tools + system, gồm full lá số) giữ ấm qua khoảng nghỉ giữa
    // các tin → follow-up đọc cache 0.1×. Cần beta 'extended-cache-ttl-2025-04-11'.
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral', ttl: '1h' } }],
    messages: convo,
  };
  if (tools.length) {
    payload.tools = tools;
    // Vòng cuối: cấm tool để ÉP model trả lời (tránh lặp tool vô hạn).
    if (forceAnswer) payload.tool_choice = { type: 'none' };
  }
  const resp = await postAnthropic(payload);
  if (!resp.ok) {
    const body = (await resp.text()).slice(0, 500);
    console.error(`[runAgent.streamTurn] Anthropic non-200: ${resp.status} — ${body}`);
    // CỐ Ý KHÔNG gửi sse.error ở đây. Trước đây gửi ngay tại chỗ, nghĩa là mọi
    // lỗi Anthropic (hết credit, 5xx kéo dài) đều đập thẳng vào mặt người dùng
    // và KHÔNG còn đường cứu — dù Gemini vẫn sống. Nay trả lỗi lên cho caller:
    // caller thử fallback sang Gemini trước, chỉ khi hết đường mới báo lỗi.
    return {
      stopReason: 'error',
      errorBody: 'Anthropic error: ' + body,
      toolUses: [],
      assistantContent: [],
      suggestions: [],
      usage,
    };
  }

  const reader = resp.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let stopReason = 'end_turn';
  // Khối nội dung theo index (text tích lũy text_delta; tool_use tích lũy input_json_delta).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blocks: any[] = [];

  // ── Tách dòng "SUGGEST: q1 | q2 | q3" ở CUỐI câu trả lời (y hệt bản cũ) ──
  const MARKER = 'SUGGEST:';
  const GUARD = 24; // giữ đuôi để bắt marker bị cắt ngang nhiều delta
  let full = '';
  let sentLen = 0;
  let markerAt = -1;
  const flushSafe = () => {
    if (markerAt >= 0) return;
    const safe = full.length - GUARD;
    if (safe > sentLen) {
      send(sse.text({ delta: full.slice(sentLen, safe) }));
      sentLen = safe;
    }
  };
  const onText = (t: string) => {
    full += t;
    if (markerAt < 0) {
      const i = full.indexOf(MARKER);
      if (i >= 0) {
        markerAt = i;
        let cut = i;
        while (cut > sentLen && /\s/.test(full[cut - 1])) cut--;
        if (cut > sentLen) {
          send(sse.text({ delta: full.slice(sentLen, cut) }));
          sentLen = cut;
        }
      } else {
        flushSafe();
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const json = line.slice(6).trim();
      if (json === '[DONE]') continue;
      try {
        const evt = JSON.parse(json);
        if (evt.type === 'message_start') {
          logCacheUsage('streamTurn', evt.message?.usage);
          const u = evt.message?.usage;
          if (u) {
            usage.input_tokens = u.input_tokens || 0;
            usage.cache_creation_input_tokens = u.cache_creation_input_tokens || 0;
            usage.cache_read_input_tokens = u.cache_read_input_tokens || 0;
          }
        } else if (evt.type === 'content_block_start') {
          const cb = evt.content_block || {};
          blocks[evt.index] =
            cb.type === 'tool_use'
              ? { type: 'tool_use', id: cb.id, name: cb.name, partial: '' }
              : { type: 'text', text: '' };
        } else if (evt.type === 'content_block_delta') {
          const b = blocks[evt.index];
          if (evt.delta?.type === 'text_delta') {
            if (b) b.text += evt.delta.text;
            onText(evt.delta.text);
          } else if (evt.delta?.type === 'input_json_delta') {
            if (b) b.partial += evt.delta.partial_json;
          }
        } else if (evt.type === 'message_delta') {
          if (evt.delta?.stop_reason) stopReason = evt.delta.stop_reason;
          if (evt.usage?.output_tokens != null) usage.output_tokens = evt.usage.output_tokens;
        }
      } catch {
        /* mảnh JSON dở — bỏ qua */
      }
    }
  }

  // Hết stream: xả nốt đuôi text nếu chưa gặp marker.
  if (markerAt < 0 && full.length > sentLen) {
    send(sse.text({ delta: full.slice(sentLen) }));
    sentLen = full.length;
  }
  // AN TOÀN: chưa stream ký tự nào mà VẪN có nội dung (marker rơi đầu) → xả nguyên văn.
  let suppressSuggest = false;
  if (sentLen === 0 && full.trim()) {
    console.warn(
      `[runAgent.streamTurn] câu trả lời hiển thị rỗng sau khi tách SUGGEST (fullLen=${full.length}, markerAt=${markerAt}) — xả nguyên văn`,
    );
    send(sse.text({ delta: full }));
    suppressSuggest = true;
  } else if (sentLen === 0 && !full.trim() && stopReason !== 'tool_use') {
    console.warn(`[runAgent.streamTurn] model trả completion RỖNG (fullLen=${full.length})`);
  }

  // Dựng assistantContent + toolUses từ các khối (input_json_delta → object).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const assistantContent: any[] = [];
  const toolUses: { id: string; name: string; input: unknown }[] = [];
  for (const b of blocks) {
    if (!b) continue;
    if (b.type === 'tool_use') {
      let input: unknown = {};
      try {
        input = b.partial ? JSON.parse(b.partial) : {};
      } catch {
        input = {};
      }
      assistantContent.push({ type: 'tool_use', id: b.id, name: b.name, input });
      toolUses.push({ id: b.id, name: b.name, input });
    } else if (b.type === 'text' && b.text) {
      assistantContent.push({ type: 'text', text: b.text });
    }
  }

  // W4 item 3 (docs/UX-AUDIT-PLAN.md): tối đa 3 chip — CHAT_SUGGEST_RULES đã
  // dặn model đúng 3, đây là lưới an toàn khi model lỡ ghi thêm.
  const suggestions =
    suppressSuggest || markerAt < 0
      ? []
      : full
          .slice(markerAt + MARKER.length)
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3);

  return { stopReason, toolUses, assistantContent, suggestions, usage };
}

// ── Luật sinh gợi ý câu hỏi tiếp theo (chip động) ────────────
// Model kết thúc bằng 1 dòng "SUGGEST: q1 | q2 | q3"; streamTurn cắt dòng này
// KHÔNG cho lộ ra câu trả lời, trả về mảng cho client làm chip gợi ý bám hội thoại.
// Xử lý tin NGẮN/TIẾP NỐI: chống lỗi model coi "ok/ừ/có" là câu hỏi mới rồi luận
// lại từ đầu. Lịch sử hội thoại ĐÃ được gửi kèm (10 tin gần nhất) → model có đủ
// bối cảnh, chỉ cần buộc nó BÁM vào. Áp cho mọi nhánh (lá số/kịch bản/general).
const CHAT_FOLLOWUP_RULE =
  'BÁM HỘI THOẠI (QUAN TRỌNG): Các tin phía trên là bối cảnh — đọc kỹ và nối tiếp tự nhiên như một cuộc trò chuyện. ' +
  'Nếu tin CUỐI của người dùng là lời đồng ý / tiếp nối NGẮN ("ok", "ừ", "có", "vâng", "được", "ừ đi", "tiếp", "tiếp đi", ' +
  '"đồng ý", "sao nữa", "còn gì", "kể tiếp", "chi tiết hơn", "rồi sao"...) hoặc trỏ ngược ("cái đó", "vụ đó", "phần đó") — ' +
  'đó là ĐỒNG Ý / yêu cầu nói tiếp về CHÍNH câu hỏi hay đề nghị mà CHÍNH BẠN vừa nêu ở lượt trả lời TRƯỚC. ' +
  'Hãy luận TIẾP đúng chủ đề đó ngay, TUYỆT ĐỐI không hỏi lại "bạn muốn xem gì", không luận lại từ đầu, không đổi chủ đề.';

// ⚠️ VÍ DỤ Ở ĐÂY LÀ THỨ MODEL BẮT CHƯỚC — nên nó phải theo cùng luật thuật ngữ
// với `arcCore`. Bản cũ nêu "Cung Quan Lộc ra sao?": chip gợi ý là thứ ĐẦU TIÊN
// người dùng nhìn thấy sau câu trả lời, mà phần lớn họ không rành bộ môn — mời
// bằng jargon là mời vào chỗ họ không hiểu. Ba ví dụ mới cố ý viết bằng lời
// thường và hỏi về ĐỜI, khớp với arc vừa nhân ra cho cả 25 tool.
const CHAT_SUGGEST_RULES =
  'CUỐI CÙNG, sau khi luận xong, xuống dòng và ghi ĐÚNG một dòng bắt đầu bằng "SUGGEST: " ' +
  'gồm 3 gợi ý ngắn (mỗi câu ≤ 12 từ), ngăn cách bằng " | ". Cả 3 LUÔN là lời NGƯỜI DÙNG sẽ tự gõ để gửi cho bạn — ' +
  'TUYỆT ĐỐI không phải lời của BẠN (thầy), và TUYỆT ĐỐI không lặp lại hay diễn lại chính câu bạn vừa hỏi người dùng. ' +
  'Câu trả lời VỪA RỒI của bạn có kết bằng một câu hỏi ngược lại người dùng (cần họ kể/xác nhận thêm thông tin) → ' +
  '3 gợi ý PHẢI là CÂU TRẢ LỜI ngắn, gọn cho đúng câu hỏi đó (vd bạn hỏi "chuyện này kéo dài bao lâu rồi" → gợi ý ' +
  '"Mấy tháng nay rồi" / "Mới đây thôi" / "Cả năm nay rồi" — không phải hỏi lại nguyên câu đó). ' +
  'Nếu câu trả lời của bạn KHÔNG kết bằng câu hỏi ngược thì 3 gợi ý là CÂU HỎI TIẾP mà người dùng muốn hỏi bạn, bám sát nội dung vừa luận — ' +
  'xếp theo thứ tự: gợi ý 1 ĐÀO SÂU thêm đúng chủ đề vừa luận (hỏi chi tiết/diễn biến tiếp theo của CHÍNH chủ đề đó), ' +
  'gợi ý 2 sang một CHỦ ĐỀ KẾ BÊN có liên quan nhưng khác góc (vd vừa luận công việc thì gợi ý 2 hỏi về tài chính hoặc sức khoẻ), ' +
  'gợi ý 3 tự do, bám sát hội thoại. ' +
  'Viết bằng LỜI THƯỜNG như người dùng sẽ tự gõ — không mở đầu bằng tên riêng ' +
  'chuyên môn (tên sao, cung, quẻ, can chi…), trừ khi họ vừa hỏi thẳng về đúng thứ đó. ' +
  'Ví dụ khi hỏi tiếp: SUGGEST: Công việc năm sau thế nào? | Có nên đổi nghề không? | Tiền bạc thì sao? ' +
  'Ví dụ khi trả lời câu bạn vừa hỏi ngược: SUGGEST: Mấy tháng nay rồi | Mới đây thôi | Cả năm nay rồi. ' +
  'Dòng này KHÔNG phải nội dung luận (hệ thống tách ra làm nút gợi ý, không hiển thị). Không ghi gì sau 3 câu đó.';

// ── Thời gian thực (múi giờ VN) tiêm vào prompt ──────────────
// Không để trong app_config: prompt DB là text tĩnh, còn ngày phải
// tính mỗi request. LLM dùng đây để hiểu "năm nay / hôm nay".
function timeContext(): string {
  const now = new Date();
  const TZ = 'Asia/Ho_Chi_Minh';
  const dateStr = new Intl.DateTimeFormat('vi-VN', {
    timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(now);
  const year = new Intl.DateTimeFormat('en', { timeZone: TZ, year: 'numeric' }).format(now);
  return (
    `THÔNG TIN THỜI GIAN (server cung cấp, CHÍNH XÁC): Hôm nay là ngày ${dateStr}, năm hiện tại là ${year}. ` +
    `Khi user hỏi "năm nay/hôm nay là năm/ngày mấy" — trả lời thẳng theo đây, KHÔNG nói không biết. ` +
    `Khi user nói "năm nay" hãy hiểu là năm ${year}, "năm sau" là ${Number(year) + 1}; ` +
    `gọi công cụ tra vận hạn với đúng năm đó, không dùng năm mặc định khác.`
  );
}

// ── Map ScenarioInput → body cho buildChatContext (một bộ não) ──
// Mỗi kịch bản đẩy context qua đúng field mà extract* trong prompts.ts
// đang đọc — KHÔNG đổi shape so với /api/lasotuvi (giữ parity tuyệt đối).
const SCENARIO_FIELD: Record<string, string> = {
  'xem-tuoi': 'compatData',
  'xem-lam-an': 'compatData',
  'tuong-hop': 'compatData',
  'tu-binh': 'tuBinhData',
  'xem-tuoi-sinh-con': 'sinhConData',
  'chon-ngay-tot': 'chonNgayData',
  'dat-ten-con': 'datTenData',
  'dat-ten-dn': 'datTenDnData',
  'nap-am': 'napAmData',
  'kim-lau': 'kimLauData',
  'ngu-hanh-ten': 'nguHanhTenData',
  'than-so-hoc': 'thanSoData',
  'bat-trach': 'batTrachData',
  'kinh-dich': 'kinhDichData',
  'mai-hoa': 'maiHoaData',
  'ky-mon': 'kyMonData',
  'hoang-dao': 'hoangDaoData',
  'ngay-tot': 'ngayTotData',
  'luc-nham': 'lucNhamData',
  'ban-do-sao': 'banDoSaoData',
  'cong-so': 'congSoData',
  'nhan-mach': 'nhanMachData',
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scenarioToBody(scenario: ScenarioInput, messages: ChatMessage[]): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: any = {
    toolType: scenario.type,
    messages,
    docs: scenario.docs,
    authorName: scenario.authorName,
    authorStyle: scenario.authorStyle,
    // hellobot-ui-redesign Đợt 4: khoá tra persona thật — xem buildChatContext
    // trong lib/agent/prompts.ts + lib/agent/personas.ts.
    authorId: scenario.authorId,
  };
  const field = SCENARIO_FIELD[scenario.type];
  if (field) body[field] = scenario.data;
  return body;
}

// Chỉ giữ vài field an toàn để hiển thị nhãn tool_call cho client.
function safeArgs(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const o = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of ['nam', 'thang', 'ngay', 'viec', 'gender', 'year']) {
    if (o[k] != null) out[k] = o[k];
  }
  return out;
}
