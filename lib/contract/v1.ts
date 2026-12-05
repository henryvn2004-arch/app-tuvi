// lib/contract/v1.ts
// ============================================================
// CONTRACT v1 — biên giới giữa "bộ não" (server) và mọi client
// (web, Zalo, TikTok, Android, iOS, bot chat).
//
// NGUYÊN TẮC: chỉ THÊM, không PHÁ (additive-only).
// App native đã cài trên máy user không hot-update được — mọi
// thay đổi phải tương thích ngược. Thêm field optional / thêm
// loại event mới thì OK; đổi nghĩa / xóa field thì KHÔNG.
//
// Xem docs/KIEN-TRUC-VA-LO-TRINH.md mục 2.
// ============================================================

export const CONTRACT_VERSION = 'v1' as const;

// Phiên bản client tối thiểu được phục vụ. Client cũ hơn → server
// có thể trả event 'error' code 'client_too_old' để ép cập nhật.
export const MIN_SUPPORTED_CLIENT = '0.0.0' as const;

// ── Nền tảng client ─────────────────────────────────────────
export type ClientPlatform =
  | 'web'
  | 'pwa'
  | 'zalo-mini'
  | 'zalo-oa'
  | 'tiktok-mini'
  | 'android'
  | 'ios'
  | 'telegram'
  | 'messenger'
  | 'whatsapp';

// ── Ảnh đính kèm tin nhắn (additive — tướng mặt / phong thủy) ──
// base64 KHÔNG kèm tiền tố "data:...;base64," (chỉ phần dữ liệu).
// Chỉ áp dụng cho message role 'user'. Client cũ không gửi field này.
export interface ChatImage {
  data: string;
  /** 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' */
  mediaType: string;
}

// ── Tin nhắn hội thoại (client gửi role + content [+ images]) ──
export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** Ảnh đính kèm (vision) — additive, optional, chỉ role 'user'. */
  images?: ChatImage[];
}

// ── Tham số sinh (để engine lập lá số server-side) ──────────
// Client thu thập rồi gửi lên; server tính. Không bắt buộc —
// agent có thể hỏi lại nếu thiếu (slot-filling).
/** Truyền thống lịch âm — xem `BirthParams.lich`. */
export type LichAm = 'vn' | 'cn' | 'kr' | 'jp';

export interface BirthParams {
  /** Ngày sinh dương lịch */
  day?: number;
  month?: number;
  year?: number;
  /** Giờ sinh: 0..11 theo địa chi Tý..Hợi, hoặc -1 nếu không rõ */
  hourBranch?: number;
  /**
   * Giờ:phút sinh chính xác (0..23, 0..59), CÙNG hệ giờ với day/month/year (thêm
   * 2026-11, i18n W3b). Chỉ Bát Tự lịch cn/kr/jp đọc — trụ tháng/năm quyết bằng
   * thời điểm vào tiết khí. Thiếu/lệch canh với hourBranch ⇒ đầu canh giờ.
   */
  hour?: number;
  minute?: number;
  /** 'nam' | 'nu' */
  gender?: 'nam' | 'nu';
  /** true nếu day/month/year đã là ÂM lịch (mặc định false = dương) */
  isLunar?: boolean;
  /** true nếu tháng âm ở trên là tháng NHUẬN (chỉ có nghĩa khi isLunar) */
  isLeapMonth?: boolean;
  /**
   * Truyền thống LỊCH ÂM theo nơi sinh (i18n W3, thêm 2026-11): 'vn' (mặc định)
   * · 'cn' (Trung/Đài/HK/Ma Cao + SG/MY/TH/ID, UTC+8) · 'kr' · 'jp'. Khác 'vn' thì
   * day/month/year/hourBranch là giờ dân sự CỦA LỊCH ĐÓ — form đã quy đổi từ giờ
   * nơi sinh qua `public/tools-shared/noi-sinh.js`; isLunar thì day/month/year
   * là ngày âm theo lịch đó. Thiếu/giá trị lạ ⇒ server coi như 'vn' (y như cũ).
   */
  lich?: LichAm;
  /** Mã nước nơi sinh (ISO 3166-1, vd 'TW') — chỉ để ghi nhận/hiển thị; engine đọc `lich`. */
  noiSinh?: string;
  /** Tên hiển thị (tùy chọn) */
  name?: string;
}

// ── Thông tin client kèm mỗi request ────────────────────────
export interface ClientInfo {
  platform: ClientPlatform;
  /** semver, ví dụ "1.0.0" */
  version: string;
  /**
   * Định danh khách CHƯA ĐĂNG NHẬP (localStorage `tvmb_anon`, do track.js sinh).
   * Dùng để cấp vài lượt rail dùng thử trước khi bắt đăng ký.
   *
   * KHÔNG phải danh tính đáng tin — client tự khai và xoá localStorage là có mã
   * mới. Nó chỉ là lớp trần THÂN THIỆN (đếm đúng cho người dùng bình thường);
   * lớp chống lạm dụng thật là trần theo IP/ngày + trần toàn hệ thống/ngày ở
   * server. Đừng bao giờ dùng field này cho quyền hạn hay tính phí.
   */
  anon_id?: string;
  /**
   * `window.SHELL_ACTIVE` của trang đang gửi (giai đoạn 3 chat-first,
   * 2026-09-23) — TÍN HIỆU BEST-EFFORT, không phải danh tính (client tự khai).
   * DÙNG DUY NHẤT để chặn tự-gợi-ý chính tool đang mở khi gợi ý sản phẩm
   * (`goi_y_cong_cu`, lib/agent/run.ts `activeTool`): nhánh LÁ SỐ/GENERAL
   * không gửi `scenario` nên trước đây KHÔNG có tín hiệu nào biết đang đứng ở
   * trang nào — `activeTool` rơi về mặc định `'laso'` CHO MỌI TRANG birth-only
   * (kể cả trang KHÔNG phải Luận Giải), khiến 'laso' không bao giờ gợi ý được.
   * Thiếu field này (kênh bot/app cũ chưa gửi) → rơi về đúng hành vi mặc định
   * cũ, không hỏng gì. Đừng dùng cho quyền hạn/tính phí — cùng lý do `anon_id`.
   */
  page?: string;
}

// ── Kịch bản phi-lá-số (additive — Sprint 1.2) ──────────────
// Các công cụ KHÔNG dựa trên lá số tử vi (tương hợp, tử bình, sinh
// con, chọn ngày, đặt tên). `data` là context ĐÃ TÍNH SẴN (deterministic)
// — client tính bây giờ, sau này có thể chuyển server-side, contract
// không đổi. Bộ não dùng chung buildChatContext để chọn prompt + tool.
export type ScenarioType =
  | 'xem-tuoi'
  | 'xem-lam-an'
  | 'tuong-hop'
  | 'tu-binh'
  | 'xem-tuoi-sinh-con'
  | 'chon-ngay-tot'
  | 'dat-ten-con'
  | 'dat-ten-dn'
  | 'xem-tuong'
  | 'phong-thuy'
  | 'nap-am'
  | 'kim-lau'
  | 'ngu-hanh-ten'
  | 'than-so-hoc'
  | 'bat-trach'
  | 'kinh-dich'
  | 'mai-hoa'
  | 'ky-mon'
  | 'hoang-dao'
  | 'ngay-tot'
  | 'ban-do-sao'
  | 'cong-so'
  | 'nhan-mach'
  | 'luc-nham'
  | 'so-dep'
  | 'so-dep-goi-y';

export interface ScenarioInput {
  type: ScenarioType;
  /** Context kịch bản đã tính (shape tùy type — khớp buildChatContext). */
  data: Record<string, unknown>;
  /** Tài liệu RAG kèm theo (tùy chọn — kịch bản không có tool tra cứu). */
  docs?: string;
  /** Persona tác giả (tùy chọn) — tên/câu mô tả để HIỂN THỊ (avatar, tên trên
   *  rail), KHÔNG dùng để đổi giọng — server không tin chuỗi tự do từ client. */
  authorName?: string;
  authorStyle?: string;
  /**
   * hellobot-ui-redesign Đợt 4 (additive): khoá thật để ĐỔI GIỌNG, tra vào
   * `lib/agent/personas.ts` (PERSONAS), khớp `master_profiles.id` — vd.
   * 'tu-nguyen', 'thanh-hu'. Id lạ/rỗng ⇒ không có persona, KHÔNG lỗi.
   */
  authorId?: string;
}

// ── REQUEST: POST /api/v1/chat ──────────────────────────────
export interface ChatRequestV1 {
  /** Định danh phiên để lưu/nối hội thoại. Client tự sinh uuid. */
  session_id: string;
  messages: ChatMessage[];
  /**
   * 'delta' (bước 2 hướng tới session thật, 2026-09-22): `messages` chỉ chứa
   * tin MỚI của lượt này — server ghép với lịch sử đã lưu ở `chat_sessions`
   * (cùng `session_id`, shadow-write từ PR #999). Vắng mặt / 'full' (mặc
   * định, client cũ) → giữ NGUYÊN hành vi gốc: `messages` phải là TOÀN BỘ
   * lịch sử, server dùng thẳng, không đụng session. Additive — client cũ
   * không gửi field này vẫn chạy y hệt trước.
   */
  historyMode?: 'full' | 'delta';
  /**
   * Ngôn ngữ trả lời (i18n W8, additive): 'vi' (mặc định) · 'en' · 'ja' · 'ko' · 'zh-tw' · 'zh-cn'.
   * DO SERVER điền từ request (`requestLocale`, lib/llm/locale.ts: header `x-tvmb-locale` rồi `Referer`
   * của trang) — giá trị client gửi trong body bị ghi đè. Kênh chat (Telegram/Zalo/Messenger) gọi
   * `runAgent` trực tiếp không đặt field này ⇒ luôn tiếng Việt. Khác 'vi' thì câu chỉ định ngôn ngữ
   * đi vào TIN USER, không vào system (giữ prompt cache).
   */
  locale?: 'vi' | 'en' | 'ja' | 'ko' | 'zh-tw' | 'zh-cn';
  /** true → SSE stream; false → JSON một lần. Mặc định true. */
  stream?: boolean;
  /** Tham số sinh nếu đã có (đỡ phải hỏi lại) — luồng LÁ SỐ. */
  birth?: BirthParams;
  /** Kịch bản phi-lá-số (loại trừ với birth). */
  scenario?: ScenarioInput;
  /** Persona tác giả cho luồng LÁ SỐ (birth). Với scenario, đặt trong scenario. */
  authorName?: string;
  authorStyle?: string;
  /** Đợt 4: khoá đổi giọng thật cho luồng LÁ SỐ — xem chú thích ở ScenarioInput. */
  authorId?: string;
  /**
   * "Vỏ bọc" kể chuyện cho luồng LÁ SỐ — KHÔNG đổi dữ liệu, chỉ đổi cách nói.
   *
   * `past-life`: rail của tool Chân Dung Tiền Kiếp. Người dùng vừa đọc xong
   * truyện về một nhân vật dựng từ chính lá số của họ, nên câu hỏi tiếp theo
   * bật ra tự nhiên là hỏi VỀ NHÂN VẬT ("ông ấy có giàu không?", "lấy vợ thế
   * nào?") — mà bản chất chính là luận lá số của họ. Cờ này bật lớp đóng vai,
   * KHÔNG đụng tới lá số nạp vào system (vẫn full như tool Luận Giải).
   *
   * CỐ Ý là ENUM chứ không phải chuỗi tự do: nếu cho client gửi prose để ghép
   * vào system thì mở toang cửa prompt-injection. Nội dung nhân vật do SERVER
   * tự tính lại từ birth (computePastLife deterministic) — vừa an toàn, vừa
   * chắc chắn trùng nhân vật đang hiện trên màn hình.
   */
  wrap?: 'past-life' | 'past-life-bond' | 'nguoi-khac' | 'day-con' | 'huong-nghiep-tre';
  /**
   * Quan hệ với người trong lá số — chỉ dùng với `wrap: 'nguoi-khac'`.
   *
   * Vẫn là ENUM: server chạy qua `resolveQuanHe` (danh sách trắng 8 giá trị),
   * chuỗi lạ rơi về mặc định. Không có đường nào cho client đẩy prose vào
   * system, đúng như chú thích của `wrap` ở trên.
   */
  wrapQuanHe?: string;
  /**
   * Điều cha mẹ đang lo — chỉ dùng với `wrap: 'day-con'`.
   *
   * Cũng là ENUM (`resolveMoiLo`, danh sách trắng 6 giá trị). Cố ý KHÔNG gộp
   * vào `wrapQuanHe`: hai trường hai danh sách trắng khác nhau, gộp lại là sớm
   * muộn có giá trị của bên này lọt qua cửa của bên kia.
   */
  wrapMoiLo?: string;
  /**
   * Lá số của NGƯỜI THỨ HAI — chỉ dùng với `wrap: 'past-life-bond'`.
   *
   * Vì sao phải có: mối duyên (và nền văn minh chung của cả hai) suy từ QUAN HỆ
   * giữa hai lá số. Thiếu lá số này thì rail chỉ tính được nhân vật một người,
   * mà nền văn minh của bản một người do `pickEraForLaso` bốc riêng — tức rail
   * sẽ kể một thế giới KHÁC với thế giới đang hiện trên màn hình. Người dùng
   * nhìn ra ngay, và đó là loại mâu thuẫn phá sạch lòng tin vào cả tool.
   *
   * Vẫn chỉ là DỮ LIỆU LÁ SỐ (ngày/tháng/năm/giờ/giới), không phải prose — cửa
   * prompt-injection vẫn đóng như chú thích của `wrap` ở trên.
   */
  wrapBirthB?: BirthParams;
  /**
   * Lá số của NHỮNG NGƯỜI CÒN LẠI — chỉ dùng với `wrap: 'past-life-bond'` khi
   * lượt đó có từ 3 người trở lên. `wrapBirthB` vẫn chạy như cũ cho lượt 2
   * người, nên bản client cũ còn trong cache trình duyệt không gãy.
   *
   * Cũng chỉ là DỮ LIỆU LÁ SỐ, không phải prose — cửa prompt-injection vẫn đóng.
   * Server tự chặn ở `MAX_BOND_MEMBERS`, không tin số lượng client gửi lên.
   */
  wrapBirths?: BirthParams[];
  /**
   * "@mention" — khách gõ đích danh một thầy khác trong nhóm ("@Tâm Kính",
   * "@Linh Cơ") ở luồng LÁ SỐ (P3 "mời thầy khác" 2026-09-26). Server chèn một
   * gợi ý NGẮN vào cuối tin user (kỹ thuật giống `focusHintText`/`khoiChuDe`,
   * KHÔNG vào system — giữ prompt-cache ổn định) nói model nên gọi tool
   * `moi_thay_*` của ĐÚNG thầy này nếu câu hỏi hợp, bỏ qua điều kiện "DÙNG RẤT
   * DÈ" thường lệ.
   *
   * CỐ Ý là ENUM chứ không phải chuỗi tự do (cùng lý do `wrap`): chỉ liệt kê
   * ID những thầy ĐÃ có tool mời thật (`lib/tools/registry.ts`). Thêm thầy mới
   * có tool riêng thì thêm ID vào đây VÀ vào whitelist trong `validateChatRequest`.
   */
  addressMaster?: 'tam-kinh' | 'linh-co' | 'dieu-khong' | 'nhat-nguyen' | 'huyen-khong' | 'thanh-hu';
  /**
   * "Cả nhà mình" (additive, 2026-09-27) — khách gõ "@Tên người nhà": id của
   * mục `user_charts` (nhóm gia_dinh) ⇒ server bắt model đọc lá số người đó
   * (xem_nguoi_nha). Server chỉ khớp trong sổ CỦA CHÍNH người đăng nhập — id
   * lạ/của người khác thì bị bỏ qua im lặng, không lộ gì.
   */
  addressMember?: number;
  /**
   * Hội chẩn (additive, docs/DAC-TRUNG-PLAN.md) — khách bấm "Mời nhóm hội chẩn"
   * dưới một câu hỏi quyết định lớn ⇒ server đăng ký tool `hoi_chan` và bắt
   * model gọi nó: thầy chính (Tử Vi) + Tâm Kính (Bát Tự) + Linh Cơ (Lục Nhâm)
   * cùng xem MỘT việc trong MỘT lượt. Chỉ có tác dụng ở luồng LÁ SỐ.
   */
  hoiChan?: boolean;
  /**
   * Tên hiển thị của người đang nhắn trên nền tảng chat (additive, 2026-10-01 —
   * Messenger lấy qua Graph API). Chỉ gửi khi phiên CHƯA có lá số. Server chèn
   * một gợi ý NGẮN vào cuối tin user (không vào system) để model truyền `ten`
   * vào `lap_la_so` khi lá số là của CHÍNH người này — lá số hỏi hộ người khác
   * thì không dùng. Đây là chữ người dùng tự đặt ⇒ server LUÔN qua
   * `cleanPersonName` (chỉ giữ chữ cái/khoảng trắng, ≤40 ký tự) trước khi dùng.
   */
  viewerName?: string;
  client: ClientInfo;
}

/** Làm sạch một tên người do người dùng tự đặt (tên Facebook, `ten` của
 *  `lap_la_so`) trước khi đưa vào prompt/lá số: chỉ giữ chữ cái (mọi ngôn ngữ,
 *  kể cả dấu tổ hợp), khoảng trắng, `.`, `'`, `-`; gộp khoảng trắng; ≤40 ký tự.
 *  Rỗng sau khi lọc → null. */
export function cleanPersonName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\s.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
    .trim();
  return s || null;
}

// ── SSE EVENTS (server → client) ────────────────────────────
// Mọi nền tảng đọc chung 5 loại event. Client cũ gặp event lạ
// thì BỎ QUA (forward-compatible).

export type SSEEventName = 'status' | 'tool_call' | 'text' | 'done' | 'error';

/** event: status — tiến trình cho UX ("Đang lập lá số...") */
export interface StatusEvent {
  text: string;
}

/** event: tool_call — minh bạch agent đang gọi tool gì */
export interface ToolCallEvent {
  name: string;
  /** tham số tool (đã rút gọn, an toàn để hiển thị) */
  args?: Record<string, unknown>;
}

/** event: text — luận giải, stream từng mảnh */
export interface TextEvent {
  delta: string;
}

/** event: done — kết thúc lượt */
export interface DoneEvent {
  usage?: { input_tokens?: number; output_tokens?: number };
  tools_used?: string[];
  /** thông tin paywall nếu bị chặn/cảnh báo hết lượt */
  paywall?: {
    blocked: boolean;
    reason?: string;
    balance?: number;
    /**
     * Giá MỘT lượt rail (Lượng) và số lượt TẶNG còn lại — additive, thêm để
     * client đếm được "còn N câu hỏi" thay vì hiện số Lượng trừu tượng.
     * Không có hai số này thì client phải tự đoán giá, và đoán sai là nói sai
     * với người dùng ngay trên đồng hồ đếm.
     */
    price?: number;
    freeTurns?: number;
    /**
     * Số câu DÙNG THỬ còn lại của khách chưa đăng nhập. Chỉ có ở lượt anon —
     * người đã đăng nhập thì field này vắng mặt (đừng suy ra 0 là "hết lượt").
     */
    anonTrialLeft?: number;
  };
  /** gợi ý câu hỏi tiếp theo do LLM sinh, bám câu trả lời vừa rồi (chip động) */
  suggestions?: string[];
  /**
   * Thẻ "công cụ này giúp được" khi model thấy câu hỏi cần một phép tính rail
   * không làm được. Vắng mặt ở hầu hết lượt — model được dặn mặc định là IM.
   *
   * Gắn vào `done` chứ KHÔNG thêm một loại SSE event mới: adapter bot
   * (createSSECollector) chỉ gom event `text`, thêm event lạ là rủi ro không
   * đổi lấy gì — và thẻ hiện SAU câu trả lời mới đúng nhịp.
   *
   * ⛔ KHÔNG có trường giá, cố ý. Xem lib/tools/suggest-tool.ts.
   */
  toolSuggest?: { toolId: string; label: string; path: string; lyDo: string; kind?: 'tool' | 'report' };
  /**
   * "Cả nhà mình" GĐ2 (additive) — câu vừa hỏi nhắc tới một người nhà mà Sổ
   * lá số CHƯA có ⇒ client dựng thẻ "thêm lá số người nhà" dưới câu trả lời.
   * Chỉ có ở lượt đã đăng nhập, luồng lá số. Kênh bot bỏ qua.
   */
  familyInvite?: { vaiTro: 'chong' | 'vo' | 'con' | 'bo' | 'me' };
  /**
   * Sổ tiên tri (additive) — lượt này thầy vừa ghi một lời phán có mốc thời
   * gian; `ngay` = ngày (dương, YYYY-MM-DD) sẽ hỏi lại. Chỉ lượt đã đăng nhập.
   */
  tienTri?: { ngay: string };
}

/** event: error — lỗi có mã để client xử lý */
export interface ErrorEvent {
  code:
    | 'bad_request'
    | 'unauthorized'
    | 'client_too_old'
    | 'rate_limited'
    | 'paywall'
    | 'internal';
  message: string;
}

// ── Serialize 1 event SSE đúng khung ────────────────────────
// Định dạng SSE: "event: <name>\ndata: <json>\n\n"
export function sseEvent(name: SSEEventName, data: unknown): string {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

// Tiện ích tạo từng loại event (giữ type-safe ở chỗ gọi)
export const sse = {
  status: (d: StatusEvent) => sseEvent('status', d),
  toolCall: (d: ToolCallEvent) => sseEvent('tool_call', d),
  text: (d: TextEvent) => sseEvent('text', d),
  done: (d: DoneEvent) => sseEvent('done', d),
  error: (d: ErrorEvent) => sseEvent('error', d),
};

// ── Validate request tối thiểu (server dùng) ────────────────
export function validateChatRequest(body: unknown):
  | { ok: true; value: ChatRequestV1 }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Body phải là JSON object' };
  const b = body as Record<string, unknown>;

  if (typeof b.session_id !== 'string' || !b.session_id) {
    return { ok: false, error: 'Thiếu session_id' };
  }
  if (!Array.isArray(b.messages) || b.messages.length === 0) {
    return { ok: false, error: 'Thiếu messages' };
  }
  for (const m of b.messages) {
    const mm = m as Record<string, unknown>;
    if (mm.role !== 'user' && mm.role !== 'assistant') {
      return { ok: false, error: 'messages.role không hợp lệ' };
    }
    if (typeof mm.content !== 'string') {
      return { ok: false, error: 'messages.content phải là string' };
    }
    // images optional (additive) — nếu có phải là mảng {data, mediaType}.
    if (mm.images != null) {
      if (!Array.isArray(mm.images)) {
        return { ok: false, error: 'messages.images phải là mảng' };
      }
      for (const im of mm.images) {
        const ii = im as Record<string, unknown>;
        if (typeof ii.data !== 'string' || !ii.data) {
          return { ok: false, error: 'images.data phải là base64 string' };
        }
        if (ii.mediaType != null && typeof ii.mediaType !== 'string') {
          return { ok: false, error: 'images.mediaType phải là string' };
        }
      }
    }
  }
  const client = b.client as Record<string, unknown> | undefined;
  if (!client || typeof client.platform !== 'string' || typeof client.version !== 'string') {
    return { ok: false, error: 'Thiếu client.platform / client.version' };
  }
  if (b.historyMode != null && b.historyMode !== 'full' && b.historyMode !== 'delta') {
    return { ok: false, error: 'historyMode không hợp lệ' };
  }

  // 🪤 Thêm giá trị `wrap` mới thì PHẢI thêm cả ở đây, không chỉ ở kiểu union
  // phía trên — kiểu chỉ chặn lúc biên dịch, còn cửa thật là hàm này. Đã vấp
  // một lần: hai tool vision thiếu trong danh sách và rail của chúng ăn 400.
  if (
    b.wrap != null &&
    b.wrap !== 'past-life' &&
    b.wrap !== 'past-life-bond' &&
    b.wrap !== 'nguoi-khac' &&
    b.wrap !== 'day-con' &&
    b.wrap !== 'huong-nghiep-tre'
  ) {
    return { ok: false, error: 'wrap không hợp lệ' };
  }
  if (b.wrapQuanHe != null && typeof b.wrapQuanHe !== 'string') {
    return { ok: false, error: 'wrapQuanHe không hợp lệ' };
  }
  if (b.wrapMoiLo != null && typeof b.wrapMoiLo !== 'string') {
    return { ok: false, error: 'wrapMoiLo không hợp lệ' };
  }
  if (b.wrapBirthB != null && typeof b.wrapBirthB !== 'object') {
    return { ok: false, error: 'wrapBirthB không hợp lệ' };
  }
  if (b.wrapBirths != null && !Array.isArray(b.wrapBirths)) {
    return { ok: false, error: 'wrapBirths không hợp lệ' };
  }
  // 🪤 Thêm thầy mới có tool mời riêng (`moi_thay_*`, lib/tools/registry.ts)
  // thì thêm ID vào đây — kiểu union ở trên chỉ chặn lúc biên dịch.
  // (thêm 2026-09-28: 4 thầy của `THAY_KHACH` — tool `moi_thay_chuyen_mon`.)
  if (b.addressMaster != null && !['tam-kinh', 'linh-co', 'dieu-khong', 'nhat-nguyen', 'huyen-khong', 'thanh-hu'].includes(b.addressMaster as string)) {
    return { ok: false, error: 'addressMaster không hợp lệ' };
  }

  if (b.hoiChan != null && typeof b.hoiChan !== 'boolean') {
    return { ok: false, error: 'hoiChan không hợp lệ' };
  }

  if (b.addressMember != null && !(Number.isInteger(b.addressMember) && (b.addressMember as number) > 0)) {
    return { ok: false, error: 'addressMember không hợp lệ' };
  }

  if (b.viewerName != null && typeof b.viewerName !== 'string') {
    return { ok: false, error: 'viewerName không hợp lệ' };
  }

  if (b.scenario != null) {
    const s = b.scenario as Record<string, unknown>;
    // NGUỒN DUY NHẤT phải khớp ScenarioType union trên — xưa thiếu xem-tuong/
    // phong-thuy nên rail 2 tool vision bị chặn 400. Giữ đủ mọi type ở đây.
    const types: ScenarioType[] = ['xem-tuoi', 'xem-lam-an', 'tuong-hop', 'tu-binh', 'xem-tuoi-sinh-con', 'chon-ngay-tot', 'dat-ten-con', 'dat-ten-dn', 'xem-tuong', 'phong-thuy', 'nap-am', 'kim-lau', 'ngu-hanh-ten', 'than-so-hoc', 'bat-trach', 'kinh-dich', 'mai-hoa', 'ky-mon', 'hoang-dao', 'ngay-tot', 'luc-nham', 'ban-do-sao', 'cong-so', 'nhan-mach', 'so-dep', 'so-dep-goi-y'];
    if (!types.includes(s.type as ScenarioType)) {
      return { ok: false, error: 'scenario.type không hợp lệ' };
    }
    if (!s.data || typeof s.data !== 'object') {
      return { ok: false, error: 'scenario.data phải là object' };
    }
  }

  return { ok: true, value: b as unknown as ChatRequestV1 };
}
