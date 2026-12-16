// lib/tools/registry.ts
// ============================================================
// TOOL LAYER cho /api/v1/chat. Nhóm vận-hạn/ngày-tốt DÙNG CHUNG
// lõi lib/agent/tools.ts (một bộ não — xem docs). Chỉ còn 2 tool
// đặc thù cổng v1 định nghĩa tại đây:
//
//   lap_la_so        → tính lá số SERVER-SIDE từ birth (lib/engine/laso)
//   tra_cuu_tri_thuc → RAG sách tử vi (OpenAI embed + Supabase)
//
// Nhóm dùng chung (từ lib/agent/tools):
//   tra_tieu_van · tra_nguyet_van · tra_nhat_van · xem_ngay_tot
// ============================================================

import { computeLaso, formatLasoContext, lasoSummary, clockToBranch, type Laso } from '@/lib/engine/laso';
import { buildTools, execLasoTool, toolLabel } from '@/lib/agent/tools';
import { computeTuBinh } from '@/lib/engine/tubinh';
import { computeCongSo, railDataDayDu, resolveTrangThai, TRANG_THAI_LABEL } from '@/lib/engine/cong-so';
import { computeThanSoHoc } from '@/lib/engine/than-so-hoc';
// Chỉ MỘT chiều import (registry → prompts) — prompts.ts KHÔNG import lại
// registry.ts, tránh vòng lặp. Định nghĩa tool `tra_van_nam_bat_tu` /
// `tra_van_nam_cong_so` / `tra_nam_ca_nhan_than_so` (JSON schema, không phụ
// thuộc gì) nằm ở prompts.ts cạnh CHAT_SYSTEM_TU_BINH / CHAT_SYSTEM_CONG_SO /
// CHAT_SYSTEM_THAN_SO; tên tool phải khớp TAY giữa hai file — đổi tên thì sửa
// CẢ HAI.
import { extractTuBinhContext, extractGenericContext, extractKyMonContext, extractLasoContext } from '@/lib/agent/prompts';
import { lanKinhNam, lanKinhThang, lanKinhNgay } from '@/lib/agent/luan-chu-de';
import { personaKhach } from '@/lib/agent/personas';
import { lapKhoa, railData as railDataLucNham } from '@/lib/liuren/ke';
import { dungBan, railData as railDataKyMon } from '@/lib/qimen/board';
import { cleanPersonName, type BirthParams } from '@/lib/contract/v1';
import type { ChartKind, TimeChartKind } from '@/lib/og/laso-image';
import { findMember, type FamilyMember } from '@/lib/charts/family';
import type { ThangKhung } from '@/lib/engine/van-han-12';
import { khungCaNha, type NguoiNhaVao } from '@/lib/engine/ca-nha';
import { computeXongDat, tetSapToi, VERDICT_LABEL } from '@/lib/engine/xong-dat';
import { computeVanNgay } from '@/lib/engine/van-ngay';
import { getCungMenh, guaOf } from '@/lib/engine/bat-trach';
import { namAm, solarDateOf } from '@/lib/engine/laso';
import { SUGGEST_TOOL_DEF, resolveToolSuggestion, type ToolSuggestion } from '@/lib/tools/suggest-tool';
import { llmRuntimeEnabled } from '@/lib/llm/runtime';

type Rec = Record<string, unknown>;

// ── Sổ lá số (cài đặt ở tầng kênh, bind theo platform+chatId) ──
// Cho phép tool luu_la_so / mo_la_so / liet_ke_la_so thao tác sổ mà KHÔNG
// import Supabase trực tiếp (giữ tool layer trung lập). null = kênh không bật
// (vd web /api/v1/chat) → 3 tool sổ không được đăng ký.
export interface ProfilePort {
  list(): Promise<{ name: string; birth: BirthParams }[]>;
  get(name: string): Promise<{ name: string; birth: BirthParams } | null>;
  save(name: string, birth: BirthParams): Promise<boolean>;
}

/**
 * Cửa ghi hồ sơ "Thầy nhớ gì về con" (TẦNG 2). Cùng khuôn `ProfilePort`: lõi
 * tool KHÔNG biết Supabase, chỉ gọi qua port — nên test được và kênh nào chưa
 * có danh tính thì truyền null là tool tự tắt.
 *
 * ⚠️ Port LUÔN bind sẵn userId ở phía tạo (server). TUYỆT ĐỐI không nhận
 * userId qua tham số tool: model sẽ bịa ra id và một người ghi được vào hồ sơ
 * người khác.
 */
export interface MemoryPort {
  remember(loai: string, noiDung: string): Promise<boolean>;
  forget(idPrefix: string): Promise<boolean>;
  // Sổ tiên tri (lib/tien-tri/store.ts) — cùng danh tính bind sẵn như hai hàm trên.
  ghiTienTri(noiDung: string, ngay: string): Promise<{ ok: true; ngay: string } | { ok: false; lyDo: string }>;
}

// Trạng thái dùng chung trong MỘT request (lá số đã lập được
// chia sẻ cho các tool sau như tra_tieu_van).
export interface ToolContext {
  ls: Laso | null;
  // Birth của lá số ĐANG trong ngữ cảnh (seed từ req.birth, hoặc do lap_la_so/
  // mo_la_so set) → để luu_la_so biết lưu cái gì.
  birth: BirthParams | null;
  profiles: ProfilePort | null;
  // Cửa ghi hồ sơ người dùng (TẦNG 2). null = lượt anon / kênh chưa nối danh
  // tính → 2 tool ghi_nho/quen_di không được đăng ký.
  memory: MemoryPort | null;
  // Tool người dùng ĐANG mở — để không gợi ý lại chính nó.
  activeTool: string | null;
  // Thẻ gợi ý công cụ model vừa chọn trong lượt này (tối đa 1). runAgent đọc
  // rồi gắn vào event `done`.
  toolSuggestion: ToolSuggestion | null;
  // Tên lá số vừa mở/lưu trong lượt (để kênh hiển thị/ghi nhớ).
  activeProfile: string | null;
  // mo_la_so mở một lá số KHÁC → đổi chủ thể → kênh reset thread hội thoại.
  subjectSwitched: boolean;
  // Chủ đề câu hỏi lượt này (lib/agent/luan-chu-de.ts) — tra_tieu_van gắn thêm
  // lăng kính chủ đề vào kết quả (tối đa 2 khi câu hỏi có hai trọng tâm). [] = không chủ đề nào đã dựng.
  chuDe: string[];
  // "Mời thầy khác" (P0 2026-09-26, xem execMoiThayBatTu) — true nếu lượt này
  // ĐÃ mời một thầy khác vào phòng rồi. Cùng khuôn với `toolSuggestion`: chặn
  // model mời hai lần trong CÙNG một lượt.
  masterInvited: boolean;
  // Sổ tiên tri — true nếu lượt này đã ghi một lời phán. Tối đa MỘT lời/lượt.
  tienTriGhi: boolean;
  // "Cả nhà mình" (docs/DAC-TRUNG-PLAN.md) — người nhà trong Sổ Lá Số của
  // người đang hỏi, runAgent nạp sẵn (lib/charts/family.ts). [] = chưa đăng
  // nhập / chưa lưu ai ⇒ xem_nguoi_nha / tra_ca_nha không được đăng ký.
  family: FamilyMember[];
  // Câu hỏi mới nhất — xem_nguoi_nha khoanh cung liên quan trên lá số người nhà.
  question: string;
  // Ảnh môn khác vừa lập trong lượt (thầy khách / hội chẩn) — kênh chat gửi kèm
  // câu trả lời (lib/og/laso-image.ts). Ghi ĐÚNG số liệu thầy vừa luận: năm xem
  // Bát Tự, mốc lập khóa Lục Nhâm / dựng bàn Kỳ Môn.
  charts: GuestChart[];
}

export type GuestChart =
  | { kind: Exclude<ChartKind, 'van-ngay'>; nam?: number }
  | { kind: 'van-ngay'; ngay: { d: number; m: number; y: number } }
  | { kind: TimeChartKind; khi: string }
  | { kind: 'ngay-tot'; viec: string; thang: number; nam: number }
  | { kind: 'ca-nha'; nguoi: { ten: string; birth: BirthParams }[] }
  | { kind: 'tet'; nguoi: { ten: string; birth: BirthParams }[] };

export function newToolContext(
  seedLs: Laso | null = null,
  opts?: {
    profiles?: ProfilePort | null;
    birth?: BirthParams | null;
    memory?: MemoryPort | null;
    activeTool?: string | null;
  },
): ToolContext {
  return {
    ls: seedLs,
    birth: opts?.birth ?? null,
    profiles: opts?.profiles ?? null,
    memory: opts?.memory ?? null,
    activeTool: opts?.activeTool ?? null,
    toolSuggestion: null,
    activeProfile: null,
    subjectSwitched: false,
    chuDe: [],
    masterInvited: false,
    tienTriGhi: false,
    family: [],
    question: '',
    charts: [],
  };
}

// Các tool cần lá số đã lập (guard nếu chưa có).
const LASO_TOOLS = new Set(['tra_tieu_van', 'tra_nguyet_van', 'tra_nhat_van']);

function currentYearVN(): number {
  return Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date()),
  );
}

// ── Định nghĩa tool (Anthropic tool-use schema) ─────────────
// hasProfiles=true (kênh chat có sổ lá số) → thêm 3 tool quản lý sổ.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildToolDefs(hasProfiles = false, hasMemory = false, hasFamily = false, hasHoiChan = false, thayKhach: string | null = null): any[] {
  // TẦNG 2 — chỉ đăng ký khi có danh tính (đã đăng nhập). Lượt anon không có
  // hồ sơ để ghi, mà `client.anon_id` do client tự khai nên KHÔNG phải danh tính.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const memoryTools: any[] = hasMemory
    ? [
        {
          name: 'ghi_nho',
          description:
            'Ghi vào hồ sơ riêng của người này MỘT điều đáng nhớ về HOÀN CẢNH SỐNG của họ, để những lần trò chuyện sau còn biết mà hỏi thăm cho trúng. ' +
            'CHỈ ghi thứ CÒN ĐÚNG SAU MỘT THÁNG: nghề nghiệp, tình trạng gia đình, con cái, mối lo đang đeo đẳng, điều họ đang tránh, tín ngưỡng nếu họ tự nói. ' +
            'TUYỆT ĐỐI KHÔNG ghi: tâm trạng nhất thời ("hôm nay buồn"), nội dung câu hỏi tử vi, thông tin lá số (hệ thống đã có), hay suy đoán của bạn về họ. ' +
            'Viết ngắn gọn ngôi thứ ba, một ý một mục (vd "Đang thất nghiệp từ tháng 6, tìm việc ngành xây dựng"). ' +
            'Gọi lặng lẽ trong lúc trò chuyện — KHÔNG thông báo "tôi đã ghi nhớ" trừ khi họ hỏi.',
          input_schema: {
            type: 'object',
            properties: {
              loai: {
                type: 'string',
                enum: ['hoan_canh', 'moi_lo', 'tinh_cach', 'tin_nguong', 'khac'],
                description:
                  'hoan_canh = nghề/gia đình/nơi ở · moi_lo = điều đang bận tâm · tinh_cach = tính nết, thói quen · tin_nguong = đạo họ theo · khac',
              },
              noi_dung: { type: 'string', description: 'Điều cần nhớ, tối đa 200 ký tự' },
            },
            required: ['loai', 'noi_dung'],
          },
        },
        {
          name: 'ghi_so_tien_tri',
          description:
            'Ghi vào SỔ TIÊN TRI của người này MỘT điều bạn VỪA phán trong chính câu trả lời này, để tới hạn thầy hỏi lại xem có đúng không. ' +
            'CHỈ ghi khi đủ ba điều: (1) lời phán CỤ THỂ, kiểm chứng được (một chuyện sẽ xảy ra hoặc nên tránh), không phải lời khuyên chung chung kiểu "nên giữ sức khỏe"; ' +
            '(2) có MỐC thời gian rõ (tháng âm, quý, năm) và mốc đó nằm trong khoảng 1 tuần đến 13 tháng tới; ' +
            '(3) cả cuộc trò chuyện này bạn CHƯA ghi lời nào. KHÔNG ghi chuyện bệnh tật, tai nạn, tang sự. ' +
            'Gọi lặng lẽ — KHÔNG nhắc trong lời văn rằng bạn đã ghi (giao diện tự hiện một dòng nhỏ).',
          input_schema: {
            type: 'object',
            properties: {
              noi_dung: {
                type: 'string',
                description: 'Lời phán, gọn một câu, xưng như đang nói với người này (vd "Cuối tháng 10 âm con dễ hao tài vì bạn bè rủ rê"). Tối đa 300 ký tự.',
              },
              hoi_lai_ngay: {
                type: 'string',
                description: 'Ngày DƯƠNG lịch YYYY-MM-DD để hỏi lại — ngay SAU khi mốc trong lời phán đã qua (vd phán "cuối tháng 10 âm" thì chọn đầu tháng 11 âm quy ra dương). Dựa vào ngày hôm nay trong phần thời gian của hệ thống.',
              },
            },
            required: ['noi_dung', 'hoi_lai_ngay'],
          },
        },
        {
          name: 'quen_di',
          description:
            'Xoá MỘT mục khỏi hồ sơ khi người dùng bảo quên đi, hoặc khi điều đó đã không còn đúng (vd đã tìm được việc thì mục "đang thất nghiệp" phải bỏ). ' +
            'Truyền đúng mã trong ngoặc vuông ở khối "THẦY ĐANG NHỚ GÌ VỀ NGƯỜI NÀY".',
          input_schema: {
            type: 'object',
            properties: { ma: { type: 'string', description: 'Mã 8 ký tự của mục, vd "a1b2c3d4"' } },
            required: ['ma'],
          },
        },
      ]
    : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const profileTools: any[] = hasProfiles
    ? [
        {
          name: 'luu_la_so',
          description:
            'Lưu lá số VỪA lập (hoặc đang xem) vào sổ với một TÊN do người dùng đặt, để lần sau gọi lại nhanh. Gọi sau khi đã lập lá số và người dùng cho tên (vd "anh Tony", "con gái"). Nếu người dùng không muốn đặt tên thì tự đặt tên gợi ý ngắn gọn (vd "Nam 2019").',
          input_schema: {
            type: 'object',
            properties: { ten: { type: 'string', description: 'Tên đặt cho lá số, vd "anh Tony"' } },
            required: ['ten'],
          },
        },
        {
          name: 'mo_la_so',
          description:
            'Mở lại một lá số ĐÃ LƯU trong sổ theo tên (vd người dùng nói "xem lá số Tony", "lá số con gái"). Trả về toàn bộ lá số để luận. CHỈ luận trên lá số vừa mở, không trộn với lá số khác.',
          input_schema: {
            type: 'object',
            properties: { ten: { type: 'string', description: 'Tên lá số cần mở' } },
            required: ['ten'],
          },
        },
        {
          name: 'liet_ke_la_so',
          description: 'Liệt kê các lá số đã lưu trong sổ của người dùng (khi họ hỏi "có những lá số nào", "danh sách lá số").',
          input_schema: { type: 'object', properties: {} },
        },
      ]
    : [];
  // "Cả nhà mình" — chỉ đăng ký khi sổ CÓ người nhà (runAgent đã nạp
  // ctx.family). Không có ai thì tool vô dụng mà vẫn tốn token mô tả.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const familyTools: any[] = hasFamily
    ? [
        {
          name: 'xem_nguoi_nha',
          description:
            'Đọc lá số của MỘT NGƯỜI NHÀ đã lưu trong sổ của người đang hỏi (chồng/vợ/con/bố mẹ/anh chị em). ' +
            'Gọi khi câu hỏi nói về CHÍNH người đó ("chồng em năm nay", "@Anh Tuấn tháng này đi xa được không") — lá số trong ngữ cảnh chỉ là của NGƯỜI HỎI, đừng đoán người nhà qua cung Phu Thê/Tử Tức khi đã có lá số thật của họ. ' +
            'CHỈ dùng tên có trong dòng "SỔ NGƯỜI NHÀ" ở tin nhắn người dùng.',
          input_schema: {
            type: 'object',
            properties: {
              ten: { type: 'string', description: 'Tên người nhà đúng như trong sổ, vd "Anh Tuấn"' },
              nam: { type: 'integer', description: 'Năm dương lịch cần xem vận; bỏ trống = năm hiện tại' },
            },
            required: ['ten'],
          },
        },
        {
          name: 'tra_ca_nha',
          description:
            'Xếp lá số của NGƯỜI HỎI và CẢ NHÀ (mọi người trong sổ người nhà) cạnh nhau theo 12 tháng âm tới: mỗi người mỗi tháng hạn vào cung nào, gặp sao gì, và những tháng nhiều người trong nhà cùng gặp sát/bại tinh. ' +
            'Gọi khi hỏi chuyện CHUNG của cả nhà ("nhà mình năm nay thế nào", "tháng nào cả nhà nên giữ tiền", "hai vợ chồng tháng nào cùng xấu"). Chỉ hỏi về MỘT người nhà thì dùng xem_nguoi_nha.',
          input_schema: { type: 'object', properties: {} },
        },
      ]
    : [];
  // Hội chẩn (docs/DAC-TRUNG-PLAN.md) — CHỈ đăng ký ở lượt khách bấm "Mời nhóm
  // hội chẩn" (`req.hoiChan`). Không để model tự gọi: ba thầy cùng lên tiếng là
  // câu trả lời dài gấp ba, chỉ đáng khi khách tự xin.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hoiChanTools: any[] = hasHoiChan
    ? [
        {
          name: 'hoi_chan',
          description:
            'Mời NHÓM HỘI CHẨN: Tâm Kính (Bát Tự) và Linh Cơ (Đại Lục Nhâm) cùng bạn (Tử Vi) xem MỘT quyết định người dùng đang cân nhắc. ' +
            'Chỉ gọi khi hệ thống báo người dùng vừa bấm mời nhóm hội chẩn. Hệ thống trả về dữ liệu THẬT của hai môn kia và cách trình bày.',
          input_schema: {
            type: 'object',
            properties: {
              viec: { type: 'string', description: 'Việc cần quyết, một câu ngắn (vd "nghỉ việc mở quán cà phê năm nay").' },
            },
            required: ['viec'],
          },
        },
      ]
    : [];
  // Mời thầy theo CHUYÊN MÔN (khách bấm "Nghe thêm môn khác" với một thầy ngoài
  // Tâm Kính/Linh Cơ) — CHỈ đăng ký ở đúng lượt đó (`req.addressMaster`), enum
  // khoá đúng MỘT thầy: model không tự mời thầy khác, không đổi được người mời.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const khachTools: any[] =
    thayKhach && THAY_KHACH[thayKhach]
      ? [
          {
            name: 'moi_thay_chuyen_mon',
            description:
              `Mời THẦY ${THAY_KHACH[thayKhach].ten} (${THAY_KHACH[thayKhach].mon}) vào cùng trả lời câu người dùng vừa hỏi. ` +
              'Chỉ gọi khi hệ thống báo người dùng vừa bấm mời thầy này. Hệ thống trả về dữ liệu THẬT của môn đó và cách trình bày.',
            input_schema: {
              type: 'object',
              properties: { thay: { type: 'string', enum: [thayKhach] } },
              required: ['thay'],
            },
          },
        ]
      : [];
  return [
    ...profileTools,
    ...memoryTools,
    ...familyTools,
    ...hoiChanTools,
    ...khachTools,
    SUGGEST_TOOL_DEF,
    {
      name: 'lap_la_so',
      description:
        'Lập lá số Tử Vi Đẩu Số từ ngày sinh DƯƠNG lịch. Gọi NGAY khi đã biết đủ ngày/tháng/năm dương lịch, giờ sinh và giới tính. QUAN TRỌNG về giờ: nếu người dùng cho giờ kiểu ĐỒNG HỒ (vd "9h35 sáng", "2h chiều") thì truyền field "hour" (giờ 24h) — hệ thống TỰ đổi sang địa chi, TUYỆT ĐỐI không tự map giờ sang Tý/Sửu/…; chỉ dùng "hourBranch" khi người dùng nói thẳng GIỜ ÂM/ĐỊA CHI (vd "giờ Tỵ"). Thiếu thông tin thì HỎI, không đoán.',
      input_schema: {
        type: 'object',
        properties: {
          day: { type: 'integer', description: 'Ngày sinh dương lịch (1–31)' },
          month: { type: 'integer', description: 'Tháng sinh dương lịch (1–12)' },
          year: { type: 'integer', description: 'Năm sinh dương lịch, ví dụ 1998' },
          hour: {
            type: 'integer',
            description:
              'Giờ sinh theo ĐỒNG HỒ, hệ 24h (0–23) — CHỈ chép lại giờ người dùng nói, KHÔNG đổi sang địa chi. Quy đổi 12h→24h: 9h35 sáng→9, 12h trưa→12, 2h chiều→14, 9h tối→21, 11h đêm→23, 12h đêm/nửa đêm→0. Dùng field này khi có giờ đồng hồ.',
          },
          minute: { type: 'integer', description: 'Phút sinh (0–59), nếu biết — không bắt buộc.' },
          calendar: {
            type: 'string',
            enum: ['duong', 'am'],
            description:
              'Loại lịch của NGÀY/THÁNG/NĂM ở trên: "duong" nếu dương/tây lịch (mặc định), "am" nếu người dùng nói âm/ta lịch ("ÂL", "âm lịch", "lịch ta"). CHỈ gắn cờ — TUYỆT ĐỐI không tự đổi âm sang dương, hệ thống tự quy đổi.',
          },
          leap_month: {
            type: 'boolean',
            description:
              'CHỈ khi calendar="am" VÀ người dùng nói rõ sinh vào tháng NHUẬN (vd "tháng 4 nhuận", "tháng nhuận 2"). Không nói nhuận thì BỎ field này.',
          },
          hourBranch: {
            type: 'integer',
            description:
              'CHỈ dùng khi người dùng cho GIỜ ĐỊA CHI/ÂM trực tiếp (vd "giờ Tỵ"): 0=Tý 1=Sửu 2=Dần 3=Mão 4=Thìn 5=Tỵ 6=Ngọ 7=Mùi 8=Thân 9=Dậu 10=Tuất 11=Hợi. Nếu đã truyền "hour" thì BỎ field này.',
          },
          gender: { type: 'string', enum: ['nam', 'nu'], description: 'Giới tính' },
          ten: {
            type: 'string',
            description: 'Tên người được lập lá số, nếu biết (vd tên người dùng tự nói, hoặc tên tài khoản chat khi lá số là của CHÍNH người đang nhắn). Lá số hỏi hộ người khác mà chưa biết tên thì BỎ field này — không đoán.',
          },
        },
        required: ['day', 'month', 'year', 'gender'],
      },
    },
    // Nhóm vận-hạn/ngày-tốt: dùng CHUNG lõi lib/agent (hasLaso=true).
    ...buildTools(true),
    // "Việc đời thật" (docs/DAC-TRUNG-PLAN.md) — Tết: tuổi xông đất theo chủ nhà
    // + ngày giờ, hướng xuất hành mùng 1–3 kèm ngày xung tuổi từng người nhà.
    {
      name: 'xem_tet_ca_nha',
      description:
        'Xem chuyện TẾT cho người hỏi (và cả nhà nếu sổ có người nhà): tuổi nào hợp xông đất nhà mình (chủ nhà = người hỏi), giờ hoàng đạo và hướng xuất hành mùng 1–3, và ngày nào xung tuổi người nào trong nhà. ' +
        'Gọi khi hỏi về xông đất, xuất hành, đi lễ đầu năm, Tết nhà mình. Số liệu tra bảng cổ pháp — luận từ đúng dữ liệu trả về, không tự thêm tuổi hay giờ.',
      input_schema: {
        type: 'object',
        properties: {
          ca_nha: { type: 'boolean', description: 'true = xem cho cả nhà (mặc định); false = chỉ người hỏi' },
        },
      },
    },
    {
      name: 'tra_cuu_tri_thuc',
      description:
        'Tra cứu tri thức tử vi từ thư viện sách cổ (ý nghĩa sao, cách cục, luận đoán vận hạn, sao lưu, hạn nặng/tang sự, đám tang). Dùng khi cần dẫn chứng học thuật hoặc giải thích sâu một khái niệm.',
      input_schema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Câu truy vấn tri thức, ví dụ "Cự Môn hóa Kỵ tại Mệnh"' },
        },
        required: ['query'],
      },
    },
    // "Mời thầy khác" — 2nd opinion (P0 2026-09-26). Chỉ một cặp cố định cho
    // vòng đầu: Tâm Kính (Bát Tự) đối chiếu vận NĂM — cùng năm/dữ liệu ngày
    // sinh, không tốn thêm thao tác của người dùng. Xem execMoiThayBatTu.
    {
      name: 'moi_thay_bat_tu',
      description:
        'Mời THẦY TÂM KÍNH (chuyên Bát Tự/Tử Bình) vào cùng trả lời, để người dùng nghe thêm góc ĐỐI CHIẾU từ một môn khác cho vận của MỘT NĂM (năm đang hỏi, hoặc năm nay). ' +
        'GỌI SỚM: câu ĐẦU TIÊN trong cuộc trò chuyện hợp môn này thì gọi NGAY (không đợi người dùng hỏi sâu) — nghe nhiều môn cùng xem một chuyện là điều người dùng không có ở chatbot thường. Gọi khi đủ bốn điều — ' +
        '(1) người dùng hỏi về vận hạn, sự nghiệp, tài lộc hay tình duyên gắn với một khoảng thời gian (năm nay, sắp tới, một năm cụ thể) — không nói năm thì lấy năm hiện tại; KHÔNG gọi cho câu hỏi tháng/ngày hay câu hỏi tính cách thuần tuý; ' +
        '(2) bạn đã luận xong bằng Tử Vi TRƯỚC RỒI — đây là góc nhìn THÊM, không phải để né câu hỏi; ' +
        '(3) trong cả cuộc trò chuyện này bạn CHƯA gọi bất kỳ tool mời-thầy-khác nào (moi_thay_luc_nham, moi_thay_ky_mon) lần nào; ' +
        '(4) không phải lúc người dùng đang buồn/bế tắc/kể chuyện riêng — lúc đó chỉ nên lắng nghe. ' +
        'Sau khi gọi, hệ thống tự đưa Tâm Kính vào nói bằng dữ liệu Bát Tự THẬT — bạn KHÔNG tự luận thay Tâm Kính, KHÔNG bịa số liệu Bát Tự, và KHÔNG nhắc trước trong lời văn rằng bạn "sắp mời" ai đó.',
      input_schema: {
        type: 'object',
        properties: {
          nam: { type: 'integer', description: 'Năm dương lịch cần đối chiếu — lấy ĐÚNG năm người dùng vừa hỏi; không nói năm thì lấy năm hiện tại.' },
          ly_do: { type: 'string', description: 'MỘT câu ngắn nói vì sao đáng nghe thêm góc Bát Tự cho năm này.' },
        },
        required: ['nam', 'ly_do'],
      },
    },
    // Cặp thứ hai (P1 2026-09-26): Linh Cơ (Đại Lục Nhâm) đối chiếu MỘT VIỆC
    // CỤ THỂ đang phân vân NGAY LÚC HỎI — khác Tâm Kính ở chỗ không cần năm/
    // ngày sinh, chỉ cần thời điểm hiện tại (`lapKhoa()` không tham số = giờ
    // chiêm = giờ hỏi). Cùng zero-friction: khách không phải nhập gì thêm.
    {
      name: 'moi_thay_luc_nham',
      description:
        'Mời THẦY LINH CƠ (chuyên Đại Lục Nhâm) vào cùng trả lời, để người dùng nghe thêm góc ĐỐI CHIẾU từ một môn khác cho MỘT VIỆC CỤ THỂ đang phân vân NGAY LÚC NÀY (thành/bại, nên tiến hay lui, chừng nào có kết quả) — KHÔNG dùng cho câu hỏi vận năm/tháng chung chung (đã có moi_thay_bat_tu cho việc đó). ' +
        'GỌI SỚM: câu ĐẦU TIÊN trong cuộc trò chuyện hợp môn này thì gọi NGAY (không đợi người dùng hỏi sâu) — nghe nhiều môn cùng xem một chuyện là điều người dùng không có ở chatbot thường. Gọi khi đủ bốn điều — ' +
        '(1) người dùng đang hỏi về MỘT VIỆC CỤ THỂ, có thể trả lời được ngay bây giờ (vd "có nên ký hợp đồng này", "việc này có thành không") — không phải hỏi vận hạn dài hạn; ' +
        '(2) bạn đã luận xong bằng Tử Vi TRƯỚC RỒI — đây là góc nhìn THÊM, không phải để né câu hỏi; ' +
        '(3) trong cả cuộc trò chuyện này bạn CHƯA gọi bất kỳ tool mời-thầy-khác nào (moi_thay_bat_tu, moi_thay_ky_mon) lần nào; ' +
        '(4) không phải lúc người dùng đang buồn/bế tắc/kể chuyện riêng — lúc đó chỉ nên lắng nghe. ' +
        'Sau khi gọi, hệ thống tự đưa Linh Cơ vào nói bằng khóa Lục Nhâm THẬT lập ngay lúc này — bạn KHÔNG tự luận thay Linh Cơ, KHÔNG bịa thiên tướng/tam truyền, và KHÔNG nhắc trước trong lời văn rằng bạn "sắp mời" ai đó.',
      input_schema: {
        type: 'object',
        properties: {
          ly_do: { type: 'string', description: 'MỘT câu ngắn nói vì sao đáng nghe thêm góc Lục Nhâm cho việc này.' },
        },
        required: ['ly_do'],
      },
    },
    // Cặp thứ ba (P2 2026-09-26): CÙNG thầy Tâm Kính với moi_thay_bat_tu
    // (đúng theo master_profiles.tool_ids: Tâm Kính = ['tu-binh','ky-mon']),
    // nhưng môn KHÁC — Kỳ Môn trả lời "hướng/giờ hành sự", một hình dạng câu
    // hỏi thứ BA khác cả vận NĂM (Bát Tự) lẫn thành/bại một việc (Lục Nhâm).
    // `dungBan()` + `railData()` (lib/qimen/board.ts) — đúng hai hàm
    // `app/api/qimen/route.ts` đã gọi trong prod, cùng zero-friction (chỉ cần
    // thời điểm hỏi, không cần ngày sinh).
    {
      name: 'moi_thay_ky_mon',
      description:
        'Mời THẦY TÂM KÍNH (chuyên Kỳ Môn Độn Giáp) vào cùng trả lời, để người dùng nghe thêm góc ĐỐI CHIẾU cho câu hỏi VỀ HƯỚNG hoặc GIỜ HÀNH SỰ NGAY LÚC NÀY (giờ này nên đi hướng nào, hợp làm việc gì, tránh hướng nào) — KHÔNG dùng cho câu hỏi vận năm (đã có moi_thay_bat_tu) hay câu hỏi thành/bại chung của một việc (đã có moi_thay_luc_nham cho việc đó). ' +
        'GỌI SỚM: câu ĐẦU TIÊN trong cuộc trò chuyện hợp môn này thì gọi NGAY (không đợi người dùng hỏi sâu) — nghe nhiều môn cùng xem một chuyện là điều người dùng không có ở chatbot thường. Gọi khi đủ bốn điều — ' +
        '(1) người dùng đang hỏi cụ thể về HƯỚNG hoặc THỜI ĐIỂM để làm một việc (vd "giờ này xuất hành hướng nào", "bây giờ đi gặp đối tác được không") — không phải hỏi vận hạn dài hạn hay hỏi thành/bại chung chung; ' +
        '(2) bạn đã luận xong bằng Tử Vi TRƯỚC RỒI — đây là góc nhìn THÊM, không phải để né câu hỏi; ' +
        '(3) trong cả cuộc trò chuyện này bạn CHƯA gọi bất kỳ tool mời-thầy-khác nào (moi_thay_bat_tu, moi_thay_luc_nham) lần nào; ' +
        '(4) không phải lúc người dùng đang buồn/bế tắc/kể chuyện riêng — lúc đó chỉ nên lắng nghe. ' +
        'Sau khi gọi, hệ thống tự đưa Tâm Kính vào nói bằng bàn Kỳ Môn THẬT lập ngay lúc này — bạn KHÔNG tự luận thay Tâm Kính, KHÔNG bịa cửa/sao/thần, và KHÔNG nhắc trước trong lời văn rằng bạn "sắp mời" ai đó.',
      input_schema: {
        type: 'object',
        properties: {
          ly_do: { type: 'string', description: 'MỘT câu ngắn nói vì sao đáng nghe thêm góc Kỳ Môn cho hướng/giờ này.' },
        },
        required: ['ly_do'],
      },
    },
  ];
}

// ── Kết quả 1 lần chạy tool ─────────────────────────────────
export interface ToolRunResult {
  /** text trả lại model (đưa vào tool_result) */
  content: string;
  /** nhãn ngắn hiển thị cho client (event status) */
  label: string;
}

// ── Dispatcher ──────────────────────────────────────────────
export async function executeTool(name: string, input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (name === 'lap_la_so') return execLapLaSo(input, ctx);
  if (name === 'luu_la_so') return execLuuLaSo(input, ctx);
  if (name === 'mo_la_so') return execMoLaSo(input, ctx);
  if (name === 'liet_ke_la_so') return execLietKeLaSo(ctx);
  if (name === 'ghi_nho') return execGhiNho(input, ctx);
  if (name === 'quen_di') return execQuenDi(input, ctx);
  if (name === 'ghi_so_tien_tri') return execGhiSoTienTri(input, ctx);
  // (`goi_y_san_pham` — cross-sell báo cáo — đã gỡ 2026-09-28, xem suggest-tool.ts.)
  if (name === 'goi_y_cong_cu') return execGoiYCongCu(input, ctx, 'tool');
  if (name === 'moi_thay_bat_tu') return execMoiThayBatTu(input, ctx);
  if (name === 'moi_thay_luc_nham') return execMoiThayLucNham(input, ctx);
  if (name === 'hoi_chan') return execHoiChan(input, ctx);
  if (name === 'moi_thay_chuyen_mon') return execMoiThayChuyenMon(input, ctx);
  if (name === 'moi_thay_ky_mon') return execMoiThayKyMon(input, ctx);
  if (name === 'xem_nguoi_nha') return execXemNguoiNha(input, ctx);
  if (name === 'tra_ca_nha') return execTraCaNha(ctx);
  if (name === 'xem_tet_ca_nha') return execXemTetCaNha(input, ctx);
  if (name === 'tra_van_nam_bat_tu') return execTraVanNamBatTu(input, ctx);
  if (name === 'tra_van_nam_cong_so') return execTraVanNamCongSo(input, ctx);
  if (name === 'tra_nam_ca_nhan_than_so') return execTraNamCaNhanThanSo(input);
  if (name === 'tra_cuu_tri_thuc') {
    return { content: await execTraCuu(input), label: 'Đang tra cứu sách cổ...' };
  }

  // Nhóm dùng chung lõi lib/agent.
  if (name === 'xem_ngay_tot' || LASO_TOOLS.has(name)) {
    if (LASO_TOOLS.has(name) && !ctx.ls) {
      return { content: 'Chưa có lá số. Hãy lập lá số (lap_la_so) trước khi tra vận hạn.', label: toolLabel(name) };
    }
    // Lưới an toàn: tra_tieu_van thiếu năm → mặc định năm hiện tại (VN).
    const arg = name === 'tra_tieu_van' && !input?.nam ? { ...input, nam: currentYearVN() } : input;
    let content = execLasoTool(name, ctx.ls, arg);
    // Lịch ngày tốt cả tháng gửi kèm ở kênh chat — cùng tham số tool vừa chấm (ảnh tự kiểm lại phạm vi).
    const thang = Math.floor(Number(arg?.thang));
    const namNT = Math.floor(Number(arg?.nam));
    if (name === 'xem_ngay_tot' && thang >= 1 && thang <= 12 && namNT >= 2020 && namNT <= 2036 && arg?.viec) {
      ctx.charts.push({ kind: 'ngay-tot', viec: String(arg.viec), thang, nam: namNT });
    }
    // Ảnh vận ngày — cùng ngày dương tool vừa tra (route tự tính lại từ lá số).
    const ngayNV = Math.floor(Number(arg?.ngay));
    if (name === 'tra_nhat_van' && ngayNV >= 1 && ngayNV <= 31 && thang >= 1 && thang <= 12 && namNT >= 1900 && namNT <= 2100) {
      ctx.charts.push({ kind: 'van-ngay', ngay: { d: ngayNV, m: thang, y: namNT } });
    }
    if (name === 'tra_tieu_van' && ctx.chuDe.length) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tv = ((ctx.ls as any)?.tieuVanScores || []).find((t: any) => Number(t.nam) === Number(arg?.nam));
      for (const cd of tv ? ctx.chuDe : []) {
        const lk = lanKinhNam(cd, ctx.ls, tv);
        if (lk) content += '\n' + lk;
      }
    }
    // Tháng / ngày: cùng lăng kính, tầng chính là nguyệt hạn / nhật hạn.
    if ((name === 'tra_nguyet_van' || name === 'tra_nhat_van') && ctx.chuDe.length) {
      for (const cd of ctx.chuDe) {
        const lk = name === 'tra_nguyet_van' ? lanKinhThang(cd, ctx.ls, arg) : lanKinhNgay(cd, ctx.ls, arg);
        if (lk) content += '\n' + lk;
      }
    }
    return { content, label: toolLabel(name) };
  }

  return { content: 'Công cụ không tồn tại.', label: 'Công cụ lạ' };
}

// ── Chuẩn hóa input lá số SERVER-SIDE (LLM chỉ CHÉP, server SUY/ĐỔI) ──
// Mọi phép biến đổi dễ sai của LLM được dời về đây: giờ→địa chi, giới tính đồng
// nghĩa, năm 2 chữ số, âm/dương lịch. LLM chỉ cần trích đúng giá trị thô.

// Giải địa chi giờ: ƯU TIÊN giờ ĐỒNG HỒ (hour) → clockToBranch (server tự map,
// tránh LLM map sai); chỉ fallback hourBranch khi user cho giờ địa chi trực tiếp.
export function resolveHourBranch(input: Rec): number | null {
  if (input.hour != null && input.hour !== '') {
    const h = Number(input.hour);
    if (Number.isFinite(h)) return clockToBranch(h);
  }
  if (input.hourBranch != null && input.hourBranch !== '') {
    const b = Number(input.hourBranch);
    if (Number.isFinite(b) && b >= 0 && b <= 11) return b;
  }
  return null;
}

// Giới tính: chấp nhận đồng nghĩa (nữ/gái/female…) → 'nam'|'nu'. Mặc định nam.
function normGender(g: unknown): 'nam' | 'nu' {
  const s = String(g ?? '').toLowerCase().trim();
  if (/(^|[^a-z])(nu|nữ|gai|gái|female|girl|woman|f)([^a-z]|$)|con\s*gái/.test(s)) return 'nu';
  return 'nam';
}

// Năm: 2 chữ số → 4 chữ số (00–29 → 20xx, 30–99 → 19xx, hợp với năm sinh).
function normYear(y: unknown): number {
  let n = Number(y);
  if (!Number.isFinite(n)) return NaN;
  n = Math.floor(n);
  if (n >= 0 && n < 100) n = n >= 30 ? 1900 + n : 2000 + n;
  return n;
}

// Lịch âm? calendar='am' (hoặc isLunar=true) → ngày là ÂM lịch, computeLaso tự đổi.
function isLunarInput(input: Rec): boolean {
  if (input.isLunar === true) return true;
  return /^(am|âm|lunar|al|ÂL)$/i.test(String(input.calendar ?? '').trim());
}

// Dựng BirthParams chuẩn từ input tool. null nếu thiếu giờ/năm hợp lệ. Dùng CHUNG
// cho execLapLaSo và run.ts (capturedBirth) → một nguồn chuẩn hóa.
export function buildBirthFromInput(input: Rec): BirthParams | null {
  const hb = resolveHourBranch(input);
  if (hb == null) return null;
  const year = normYear(input.year);
  const day = Math.floor(Number(input.day));
  const month = Math.floor(Number(input.month));
  if (!Number.isFinite(year) || !Number.isFinite(day) || !Number.isFinite(month)) return null;
  const isLunar = isLunarInput(input);
  const name = cleanPersonName(input.ten);
  return {
    day,
    month,
    year,
    hourBranch: hb,
    gender: normGender(input.gender),
    isLunar,
    ...(isLunar && input.leap_month === true ? { isLeapMonth: true } : {}),
    ...(name ? { name } : {}),
  };
}

function execLapLaSo(input: Rec, ctx: ToolContext): ToolRunResult {
  const birth = buildBirthFromInput(input);
  if (!birth) {
    return {
      content:
        'Thiếu thông tin để lập lá số — cần đủ ngày, tháng, năm sinh, GIỜ (giờ đồng hồ như 9h35, hoặc giờ địa chi như giờ Tỵ) và giới tính.',
      label: 'Lỗi lập lá số',
    };
  }
  const res = computeLaso(birth);
  if (!res.ok || !res.ls) {
    return { content: 'Không lập được lá số: ' + (res.error || 'lỗi không rõ'), label: 'Lỗi lập lá số' };
  }
  ctx.ls = res.ls;
  ctx.birth = birth; // để luu_la_so lưu được lá số vừa lập
  return {
    content:
      'ĐÃ LẬP LÁ SỐ. Dữ liệu (chỉ luận trên đây, không bịa thêm):\n\n' +
      formatLasoContext(res.ls) +
      CARD_SHOWN_NOTE,
    label: 'Đang lập lá số — ' + (lasoSummary(res.ls) || '...'),
  };
}

// Lá số đã được render thành BẢNG gửi thẳng cho người dùng (thẻ deterministic ở
// kênh chat / lưới ở web). Nhắc model: chỉ LUẬN, đừng chép lại bảng → tránh
// model tự an cung sai khi liệt kê (lỗi Mệnh Dần đã gặp).
const CARD_SHOWN_NOTE =
  '\n\n(Lá số trên ĐÃ được hiển thị cho người dùng dưới dạng bảng. Bạn KHÔNG cần liệt kê lại 12 cung hay nhắc lại Mệnh/Thân nằm ở cung nào — chỉ LUẬN Ý NGHĨA theo câu hỏi, bám đúng nhãn cung trong dữ liệu.)';

// ── Sổ lá số: lưu / mở / liệt kê ────────────────────────────
function birthLabel(b: BirthParams): string {
  const g = b.gender === 'nu' ? 'Nữ' : 'Nam';
  return `${g} ${b.day}/${b.month}/${b.year}`;
}

async function execLuuLaSo(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const ten = String(input?.ten || '').trim();
  if (!ctx.profiles) return { content: 'Kênh này chưa hỗ trợ lưu sổ lá số.', label: 'Lưu lá số' };
  if (!ten) return { content: 'Cần một TÊN để lưu (vd: anh Tony).', label: 'Lưu lá số' };
  if (!ctx.birth) return { content: 'Chưa có lá số nào để lưu — hãy lập lá số trước đã.', label: 'Lưu lá số' };
  const ok = await ctx.profiles.save(ten, ctx.birth);
  if (!ok) return { content: 'Lưu chưa thành công, thử lại sau giúp mình.', label: 'Lưu lá số' };
  ctx.activeProfile = ten;
  return {
    content: `Đã lưu lá số vào sổ với tên "${ten}". Lần sau chỉ cần nhắn "xem lá số ${ten}" là mở lại được.`,
    label: 'Lưu sổ — ' + ten,
  };
}

async function execMoLaSo(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const ten = String(input?.ten || '').trim();
  if (!ctx.profiles) return { content: 'Kênh này chưa hỗ trợ sổ lá số.', label: 'Mở lá số' };
  if (!ten) return { content: 'Cần TÊN lá số cần mở.', label: 'Mở lá số' };
  const p = await ctx.profiles.get(ten);
  if (!p) {
    const all = await ctx.profiles.list();
    const names = all.map((x) => x.name).join(', ');
    return {
      content: `Trong sổ chưa có lá số tên "${ten}".` + (names ? ` Sổ hiện có: ${names}.` : ' Sổ đang trống.'),
      label: 'Mở lá số',
    };
  }
  const res = computeLaso(p.birth);
  if (!res.ok || !res.ls) {
    return { content: `Tìm thấy "${p.name}" nhưng lập lại lá số lỗi: ` + (res.error || 'không rõ'), label: 'Mở lá số' };
  }
  ctx.ls = res.ls;
  ctx.birth = p.birth;
  ctx.activeProfile = p.name;
  ctx.subjectSwitched = true; // đổi chủ thể → kênh reset thread
  return {
    content:
      `ĐÃ MỞ lá số "${p.name}" (${birthLabel(p.birth)}). CHỈ luận trên lá số này, KHÔNG trộn với lá số khác:\n\n` +
      formatLasoContext(res.ls) +
      CARD_SHOWN_NOTE,
    label: 'Mở sổ — ' + p.name,
  };
}

async function execLietKeLaSo(ctx: ToolContext): Promise<ToolRunResult> {
  if (!ctx.profiles) return { content: 'Kênh này chưa hỗ trợ sổ lá số.', label: 'Sổ lá số' };
  const all = await ctx.profiles.list();
  if (!all.length) {
    return { content: 'Sổ lá số đang trống. Lập một lá số rồi đặt tên để lưu nhé.', label: 'Sổ lá số' };
  }
  const lines = all.map((p) => `- ${p.name} (${birthLabel(p.birth)})`).join('\n');
  return { content: 'Các lá số đã lưu trong sổ:\n' + lines, label: 'Sổ lá số' };
}

// ── TẦNG 2: hồ sơ người dùng ────────────────────────────────
// Nhãn CỐ Ý trung tính ("Đang lắng nghe") thay vì "Đang ghi nhớ": nhãn tool
// hiện lên thanh trạng thái của rail, mà "đang ghi nhớ về bạn" nhảy ra giữa
// lúc người ta đang kể chuyện riêng thì đọc rất lạnh.
async function execGhiNho(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (!ctx.memory) return { content: 'Chưa đăng nhập nên chưa có hồ sơ để ghi.', label: 'Đang lắng nghe' };
  const ok = await ctx.memory.remember(String(input?.loai || 'khac'), String(input?.noi_dung || ''));
  return {
    content: ok
      ? 'Đã ghi vào hồ sơ. ĐỪNG thông báo cho người dùng, cứ tiếp tục câu chuyện tự nhiên.'
      : 'Không ghi được (nội dung rỗng hoặc quá ngắn). Bỏ qua, đừng nhắc tới.',
    label: 'Đang lắng nghe',
  };
}

async function execQuenDi(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (!ctx.memory) return { content: 'Chưa đăng nhập nên không có hồ sơ.', label: 'Đang lắng nghe' };
  const ok = await ctx.memory.forget(String(input?.ma || ''));
  return {
    content: ok ? 'Đã xoá khỏi hồ sơ.' : 'Không tìm thấy mục đó trong hồ sơ.',
    label: 'Đang lắng nghe',
  };
}

async function execGhiSoTienTri(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const label = 'Đang ghi sổ';
  if (!ctx.memory) return { content: 'Chưa đăng nhập nên không có sổ để ghi. Bỏ qua, đừng nhắc tới.', label };
  if (ctx.tienTriGhi) return { content: 'Lượt này đã ghi một lời vào sổ rồi. Đừng ghi thêm.', label };
  const r = await ctx.memory.ghiTienTri(String(input?.noi_dung || ''), String(input?.hoi_lai_ngay || ''));
  if (!r.ok) return { content: `Không ghi được (${r.lyDo}). Bỏ qua, đừng nhắc tới trong câu trả lời.`, label };
  ctx.tienTriGhi = true;
  return { content: `Đã ghi, sẽ hỏi lại ngày ${r.ngay}. ĐỪNG nhắc chuyện ghi sổ trong lời văn.`, label };
}

// ── Gợi ý công cụ (bước 4) ──────────────────────────────────
// Giữ ĐÚNG MỘT thẻ mỗi lượt: model gọi hai lần thì lần sau bị bỏ. Trần "một
// lần mỗi cuộc trò chuyện" thì client giữ (nó mới là bên có trạng thái phiên).
async function execGoiYCongCu(input: Rec, ctx: ToolContext, kind: 'tool' | 'report'): Promise<ToolRunResult> {
  if (ctx.toolSuggestion) {
    return { content: 'Đã gợi ý một công cụ trong lượt này rồi. Đừng gợi ý thêm.', label: 'Đang tra danh mục' };
  }
  const s = await resolveToolSuggestion(input?.tool_id, input?.ly_do, ctx.activeTool);
  if (!s) {
    // Nói rõ là ĐÃ BỎ để model không tưởng thẻ đã hiện rồi viết "bạn bấm vào
    // thẻ bên dưới nhé" — câu đó trỏ vào một thứ không tồn tại.
    return {
      content: 'Không tìm thấy công cụ đó (mã sai, đang tắt, hoặc chính là công cụ đang mở). KHÔNG có thẻ nào hiện ra — đừng nhắc tới nó trong câu trả lời.',
      label: 'Đang tra danh mục',
    };
  }
  ctx.toolSuggestion = { ...s, kind };
  return {
    content: `Đã hiện thẻ "${s.label}" cho người dùng. Đừng nhắc lại trong lời văn, đừng nói giá, cứ trả lời tiếp tự nhiên.`,
    label: 'Đang tra danh mục',
  };
}

// ── Mời thầy khác — 2nd opinion (P0 2026-09-26) ─────────────────────────
// Tái dùng ĐÚNG engine + formatter của tra_van_nam_bat_tu (computeTuBinh +
// extractTuBinhContext) — không chép công thức lần hai. Khác ở chỗ đây
// KHÔNG trả số liệu thô cho CHÍNH thầy đang nói luận tiếp, mà đóng gói kèm
// giọng thật của Tâm Kính (lib/agent/personas.ts) và một chỉ dẫn tường
// thuật — mô hình VẪN LÀ MỘT lượt gọi model DUY NHẤT (không mở thêm lượt
// gọi provider nào), chỉ đổi giọng ngay trong phần còn lại của câu trả lời.
// `ctx.masterInvited`: chặn mời quá 1 lần/lượt, cùng khuôn `toolSuggestion`.
async function execMoiThayBatTu(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (ctx.masterInvited) {
    return { content: 'Đã mời một thầy khác trong lượt này rồi. Đừng mời thêm.', label: 'Mời Tâm Kính' };
  }
  if (!ctx.birth) {
    return { content: 'Chưa có ngày sinh trong ngữ cảnh — không mời được Tâm Kính. Đừng nhắc tới việc mời trong câu trả lời.', label: 'Mời Tâm Kính' };
  }
  // Thiếu năm → năm hiện tại (VN), cùng lưới an toàn với tra_tieu_van: mô tả
  // tool nay cho gọi với câu "sự nghiệp năm nay" không nêu số năm.
  const nam = Math.floor(Number(input?.nam || currentYearVN()));
  if (!Number.isFinite(nam)) {
    return { content: 'Thiếu năm cần xem — không mời được Tâm Kính.', label: 'Mời Tâm Kính' };
  }
  const res = computeTuBinh(ctx.birth, nam);
  if (!res.ok || !res.data) {
    return { content: 'Không tính được Bát Tự để mời Tâm Kính: ' + (res.error || 'lỗi không rõ') + '. Đừng nhắc tới việc mời trong câu trả lời.', label: 'Mời Tâm Kính' };
  }
  ctx.masterInvited = true;
  ctx.charts.push({ kind: 'tu-tru', nam });
  return {
    content:
      `— THẦY TÂM KÍNH (Bát Tự) VỪA VÀO PHÒNG, ĐÃ XEM XONG NĂM ${nam} —\n` +
      'Viết tiếp phần này bằng giọng THẬT của Tâm Kính (không phải giọng của bạn), mở một dòng riêng bằng "**Tâm Kính:**", CHỈ luận từ đúng dữ liệu Bát Tự dưới đây — không tự thêm số liệu ngoài đây:\n' +
      (personaKhach('tam-kinh') || '') +
      '\n\n' +
      extractTuBinhContext(res.data) +
      '\n\nLuận xong phần Tâm Kính thì có thể chốt lại MỘT câu ngắn bằng giọng của chính bạn, mở một dòng riêng bằng "**Kết:**" (thiếu mốc này thì câu của bạn hiện trong khung của thầy khách) — được đáp lại thầy khách đúng tính cách của bạn (đồng ý, vặn lại hay bổ sung) — không lặp lại số liệu Tâm Kính vừa nêu.',
    label: `Đang mời thầy Tâm Kính xem Bát Tự năm ${nam}...`,
  };
}

// ── Mời thầy khác — cặp thứ hai: Linh Cơ / Đại Lục Nhâm (P1 2026-09-26) ──
// Cùng khuôn execMoiThayBatTu, khác nguồn số: `lapKhoa()` không cần ngày sinh,
// chỉ cần THỜI ĐIỂM HỎI (chiêm thời = giờ hiện tại — đúng cổ pháp Lục Nhâm,
// không phải lỗi thiếu tham số). `railData()` đã PHẲNG sẵn cho rail
// (lib/liuren/ke.ts), đi thẳng qua `extractGenericContext` — đúng cách
// `toolType==='luc-nham'` đang dùng ở buildChatContext, không dựng lại.
async function execMoiThayLucNham(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (ctx.masterInvited) {
    return { content: 'Đã mời một thầy khác trong lượt này rồi. Đừng mời thêm.', label: 'Mời Linh Cơ' };
  }
  let khoa;
  try {
    khoa = lapKhoa();
  } catch (e) {
    return { content: 'Không lập được khóa Lục Nhâm: ' + (e instanceof Error ? e.message : 'lỗi không rõ') + '. Đừng nhắc tới việc mời trong câu trả lời.', label: 'Mời Linh Cơ' };
  }
  ctx.masterInvited = true;
  ctx.charts.push({ kind: 'luc-nham', khi: khoa.khi });
  return {
    content:
      `— THẦY LINH CƠ (Đại Lục Nhâm) VỪA VÀO PHÒNG, ĐÃ LẬP KHÓA NGAY LÚC NÀY —\n` +
      'Viết tiếp phần này bằng giọng THẬT của Linh Cơ (không phải giọng của bạn), mở một dòng riêng bằng "**Linh Cơ:**", luận theo đúng trình tự tam truyền → tứ khóa → thiên tướng, CHỈ dựa vào khóa dưới đây — không tự lập lại hay đổi một chi nào:\n' +
      (personaKhach('linh-co') || '') +
      '\n\n' +
      extractGenericContext(railDataLucNham(khoa)) +
      '\n\nLuận xong phần Linh Cơ thì có thể chốt lại MỘT câu ngắn bằng giọng của chính bạn, mở một dòng riêng bằng "**Kết:**" (thiếu mốc này thì câu của bạn hiện trong khung của thầy khách) — được đáp lại thầy khách đúng tính cách của bạn (đồng ý, vặn lại hay bổ sung) — không lặp lại số liệu Linh Cơ vừa nêu.',
    label: 'Đang mời thầy Linh Cơ lập khóa Lục Nhâm...',
  };
}

// ── Mời thầy theo CHUYÊN MÔN (2026-09-28) ─────────────────────────────────
// Hàng "Nghe thêm môn khác" chọn thầy theo NGỮ CẢNH câu hỏi (shell.js
// `GUEST_MASTERS`), không cố định Tâm Kính + Linh Cơ. Mỗi thầy dưới đây luận
// bằng ENGINE THẬT của môn mình (khớp `master_profiles.tool_ids`) — không có
// công thức mới, không để model "đóng vai" thầy mà không có số. Thầy nào chưa có
// engine chạy được chỉ từ ngày sinh thì CHƯA vào danh sách này.
// Tâm Kính / Linh Cơ vẫn đi tool riêng (moi_thay_bat_tu / luc_nham / ky_mon).
interface ThayKhach {
  ten: string;
  mon: string;
  /** Dữ liệu engine cho câu hỏi này; null = không dựng được (thiếu dữ kiện). */
  duLieu: (ctx: ToolContext) => string | null;
  /** Ảnh của môn này gửi kèm ở kênh chat (vắng = môn chưa có ảnh). */
  anh?: Exclude<ChartKind, 'van-ngay'>;
}
export const THAY_KHACH: Record<string, ThayKhach> = {
  'dieu-khong': {
    ten: 'Diệu Không',
    mon: 'Sự nghiệp & Tiền bạc',
    duLieu: (ctx) => {
      const ls = ctx.ls || (ctx.birth ? computeLaso(ctx.birth).ls : null);
      if (!ls) return null;
      const nam = currentYearVN();
      return `TỬ VI CÔNG SỞ NĂM ${nam} (sự nghiệp, tiền lương, quan hệ nơi làm):\n` + extractGenericContext(railDataDayDu(computeCongSo(ls, 'nhan-vien', nam)));
    },
  },
  'nhat-nguyen': {
    ten: 'Nhật Nguyên',
    mon: 'Vận tháng & Chọn thời điểm',
    anh: 'van-12-thang',
    duLieu: (ctx) => {
      if (!ctx.birth) return null;
      const k = khungCaNha([{ ten: String(ctx.birth.name || '').trim() || 'Người hỏi', birth: ctx.birth }]);
      const n = k.nguoi[0];
      if (!n || n.loi) return null;
      const L = [`12 THÁNG ÂM TỚI (cung nguyệt hạn + sao trong chùm tam phương tứ chính; tiểu hạn ${n.cungTieuHan}, lưu niên ${n.cungLuuNien}):`];
      k.thangs.forEach((t, i) => n.thangs[i] && L.push(`- ${t.nhan}${t.dangDienRa ? ' (đang diễn ra)' : ''}: ${oThang(n.thangs[i])}`));
      return L.join('\n');
    },
  },
  'huyen-khong': {
    ten: 'Huyền Không',
    mon: 'Phong thủy · Bát Trạch',
    anh: 'bat-trach',
    duLieu: (ctx) => {
      const b = ctx.birth;
      const na = b ? namAm(b) : null;
      if (!b || !na || (b.gender !== 'nam' && b.gender !== 'nu')) return null;
      const cung = getCungMenh(na.nam, b.gender);
      const g = guaOf(cung);
      const fmt = (o: Record<string, string>) => Object.entries(o).map(([sao, h]) => `${sao}: ${HUONG_VN[h] || h}`).join(', ');
      return `BÁT TRẠCH — cung mệnh ${g.name} (${g.elem}), năm sinh âm ${na.nam}:\nHướng tốt: ${fmt(g.good)}\nHướng xấu: ${fmt(g.bad)}`;
    },
  },
  'thanh-hu': {
    ten: 'Thanh Hư',
    mon: 'Thần số học',
    anh: 'than-so',
    duLieu: (ctx) => {
      const b = ctx.birth;
      const ten = String(b?.name || '').trim();
      // Pythagoras tính trên ngày DƯƠNG — nhập âm thì đổi trước (`solarDateOf`).
      const dl = b ? solarDateOf(b) : null;
      if (!dl || !ten) return null;
      const r = computeThanSoHoc(dl.day, dl.month, dl.year, ten, currentYearVN());
      return r.ok && r.data ? `THẦN SỐ HỌC của "${ten}":\n` + extractGenericContext(r.data) : null;
    },
  },
};
const HUONG_VN: Record<string, string> = { N: 'Bắc', S: 'Nam', E: 'Đông', W: 'Tây', NE: 'Đông Bắc', NW: 'Tây Bắc', SE: 'Đông Nam', SW: 'Tây Nam' };

async function execMoiThayChuyenMon(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const id = String(input?.thay || '');
  const t = THAY_KHACH[id];
  const label = t ? `Đang mời thầy ${t.ten}...` : 'Mời thầy';
  if (!t) return { content: 'Không có thầy này trong nhóm. Trả lời bình thường, đừng nhắc tới việc mời.', label };
  if (ctx.masterInvited) return { content: 'Đã mời một thầy khác trong lượt này rồi. Đừng mời thêm.', label };
  let duLieu: string | null = null;
  try {
    duLieu = t.duLieu(ctx);
  } catch (e) {
    console.error('[moi_thay_chuyen_mon] ' + id + ' lỗi:', (e as Error)?.message);
  }
  if (!duLieu) {
    return { content: `Chưa đủ dữ kiện để thầy ${t.ten} xem (${t.mon}). Trả lời bằng Tử Vi như thường và nói ngắn gọn thầy ${t.ten} cần thêm gì.`, label };
  }
  ctx.masterInvited = true;
  if (t.anh) ctx.charts.push({ kind: t.anh });
  return {
    content:
      `— THẦY ${t.ten.toUpperCase()} (${t.mon}) VỪA VÀO PHÒNG —\n` +
      `Viết tiếp bằng giọng THẬT của ${t.ten} (không phải giọng của bạn), mở một dòng riêng bằng "**${t.ten}:**", xem ĐÚNG câu người dùng vừa hỏi qua lăng kính ${t.mon}, CHỈ dựa vào dữ liệu dưới đây — không tự thêm số liệu:\n` +
      (personaKhach(id) || '') +
      '\n\n' +
      duLieu +
      '\n\nLuận xong phần của thầy khách thì có thể chốt lại MỘT câu ngắn bằng giọng của chính bạn, mở một dòng riêng bằng "**Kết:**" — không lặp lại số liệu thầy khách vừa nêu.',
    label,
  };
}

// ── Hội chẩn (docs/DAC-TRUNG-PLAN.md) ────────────────────────────────────
// Ba môn cùng xem MỘT việc trong MỘT lượt model: gộp đúng nguồn số của
// execMoiThayBatTu (computeTuBinh năm nay) và execMoiThayLucNham (lapKhoa giờ
// hỏi) — không công thức mới. Mỗi thầy phải nói RÕ nghiêng Thuận hay Nghịch,
// để khách thấy chỗ các môn gặp nhau và chỗ vênh nhau — đó mới là giá trị của
// hội chẩn, không phải ba đoạn văn song song. Thiếu Bát Tự (không có ngày sinh)
// thì vẫn hội chẩn với hai môn còn lại, không bịa.
async function execHoiChan(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const label = 'Đang mời nhóm hội chẩn...';
  if (ctx.masterInvited) {
    return { content: 'Đã mời thầy khác trong lượt này rồi. Đừng mời thêm.', label };
  }
  const viec = String(input?.viec || ctx.question || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const nam = currentYearVN();
  const bt = ctx.birth ? computeTuBinh(ctx.birth, nam) : null;
  let khoa;
  try {
    khoa = lapKhoa();
  } catch (e) {
    console.error('[hoi_chan] lapKhoa lỗi:', (e as Error)?.message);
  }
  const coBatTu = !!(bt && bt.ok && bt.data);
  if (!coBatTu && !khoa) {
    return { content: 'Không dựng được dữ liệu Bát Tự lẫn Lục Nhâm — không hội chẩn được. Trả lời bằng Tử Vi như thường, đừng nhắc tới hội chẩn.', label };
  }
  ctx.masterInvited = true;
  if (coBatTu) ctx.charts.push({ kind: 'tu-tru', nam });
  if (khoa) ctx.charts.push({ kind: 'luc-nham', khi: khoa.khi });
  const phan: string[] = [];
  if (coBatTu) {
    phan.push(
      `━━ PHẦN TÂM KÍNH (Bát Tự, vận năm ${nam}) ━━\n` +
        (personaKhach('tam-kinh') || '') +
        '\n\n' +
        extractTuBinhContext(bt!.data!),
    );
  }
  if (khoa) {
    phan.push(
      '━━ PHẦN LINH CƠ (Đại Lục Nhâm, khóa lập ngay lúc hỏi) ━━\n' +
        (personaKhach('linh-co') || '') +
        '\n\n' +
        extractGenericContext(railDataLucNham(khoa)),
    );
  }
  const thuTu = [coBatTu ? '"**Tâm Kính:**"' : '', khoa ? '"**Linh Cơ:**"' : ''].filter(Boolean).join(' rồi ');
  return {
    content:
      `— NHÓM HỘI CHẨN ĐÃ VÀO PHÒNG, CÙNG XEM: ${viec || 'việc người dùng vừa hỏi'} —\n` +
      'Trình bày ĐÚNG thứ tự, mỗi thầy mở một dòng riêng bằng tên in đậm:\n' +
      '1. Phần của bạn (Tử Vi) ĐỨNG TRƯỚC, không cần tên — nếu đã viết rồi thì thôi, đừng viết lại.\n' +
      `2. ${thuTu} — mỗi thầy 2–4 câu, bằng giọng THẬT của thầy đó, CHỈ dựa vào dữ liệu của môn mình dưới đây, câu đầu nói rõ việc này nghiêng THUẬN, NGHỊCH hay CÒN TUỲ, rồi mới nêu lý do.\n` +
      '3. Cuối cùng một dòng "**Kết:**" bằng giọng của bạn: các môn gặp nhau ở đâu, vênh nhau ở đâu, và MỘT việc nên làm trước. Vênh thì nói thẳng là vênh — KHÔNG ép cho khớp.\n' +
      'Không tự thêm số liệu ngoài dữ liệu dưới đây. Không nói giá, không nói "hội đồng".\n\n' +
      phan.join('\n\n'),
    label,
  };
}

// ── Mời thầy khác — cặp thứ ba: Tâm Kính / Kỳ Môn Độn Giáp (P2 2026-09-26) ──
// Cùng thầy Tâm Kính với execMoiThayBatTu (một người, hai môn — đúng
// master_profiles.tool_ids), khác engine: `dungBan()` cũng zero-friction như
// `lapKhoa()`, chỉ cần thời điểm hỏi. Dùng lại `extractKyMonContext` (mới
// export từ prompts.ts) — KHÔNG qua extractGenericContext vì bàn 9 cung là
// MẢNG, hàm generic sẽ nuốt mất (cùng bẫy đã ghi ở Mai Hoa).
async function execMoiThayKyMon(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (ctx.masterInvited) {
    return { content: 'Đã mời một thầy khác trong lượt này rồi. Đừng mời thêm.', label: 'Mời Tâm Kính' };
  }
  let ban;
  try {
    ban = dungBan();
  } catch (e) {
    return { content: 'Không dựng được bàn Kỳ Môn: ' + (e instanceof Error ? e.message : 'lỗi không rõ') + '. Đừng nhắc tới việc mời trong câu trả lời.', label: 'Mời Tâm Kính' };
  }
  ctx.masterInvited = true;
  ctx.charts.push({ kind: 'ky-mon', khi: ban.luc });
  return {
    content:
      `— THẦY TÂM KÍNH (Kỳ Môn Độn Giáp) VỪA VÀO PHÒNG, ĐÃ DỰNG BÀN NGAY LÚC NÀY —\n` +
      'Viết tiếp phần này bằng giọng THẬT của Tâm Kính (không phải giọng của bạn), mở một dòng riêng bằng "**Tâm Kính:**", đọc theo đúng thứ tự cửa (bát môn) → Tam Kỳ → sao/thần → cách cục, CHỈ dựa vào bàn dưới đây — không tự an lại hay đổi một cung nào:\n' +
      (personaKhach('tam-kinh') || '') +
      '\n\n' +
      extractKyMonContext(railDataKyMon(ban)) +
      '\n\nLuận xong phần Tâm Kính thì có thể chốt lại MỘT câu ngắn bằng giọng của chính bạn, mở một dòng riêng bằng "**Kết:**" (thiếu mốc này thì câu của bạn hiện trong khung của thầy khách) — được đáp lại thầy khách đúng tính cách của bạn (đồng ý, vặn lại hay bổ sung) — không lặp lại số liệu Tâm Kính vừa nêu.',
    label: 'Đang mời thầy Tâm Kính dựng bàn Kỳ Môn...',
  };
}

// ── Tử Bình: tra vận NĂM KHÁC (pilot tool-as-agent, 2026-09-22) ─────────
// Trước đây scenario 'tu-binh' PROSE-TĨNH: `ctx.birth` seed sẵn từ req.birth
// (run.ts) nhưng không tool nào đọc lại nó để tính năm khác — hỏi "năm sau
// thế nào" thì model chỉ có dữ liệu năm đang xem, phải bịa hoặc từ chối.
// `computeTuBinh(birth, namXem)` (lib/engine/tubinh.ts) đã sẵn tham số năm —
// chỉ thiếu đúng một tool gọi lại nó giữa hội thoại.
async function execTraVanNamBatTu(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (!ctx.birth) {
    return { content: 'Chưa có ngày sinh trong ngữ cảnh để tính lại.', label: 'Tra Bát Tự' };
  }
  const nam = Math.floor(Number(input?.nam));
  if (!Number.isFinite(nam)) {
    return { content: 'Thiếu năm cần xem.', label: 'Tra Bát Tự' };
  }
  const res = computeTuBinh(ctx.birth, nam);
  if (!res.ok || !res.data) {
    return { content: 'Không tính được: ' + (res.error || 'lỗi không rõ'), label: 'Tra Bát Tự' };
  }
  return {
    content: `BÁT TỰ NĂM ${nam} (chỉ luận đại vận/lưu niên trên đây, Tứ Trụ/Nhật Can/Dụng Thần/Cách Cục không đổi theo năm):\n\n` +
      extractTuBinhContext(res.data),
    label: `Đang tính Bát Tự năm ${nam}...`,
  };
}

// ── Công Sở: tra vận NĂM KHÁC / đổi vị trí (tool-as-agent #2, 2026-09-22) ──
// Trước đây scenario 'cong-so' PROSE-TĨNH y hệt tu-binh: client tính một lần
// (`/api/cong-so` → `railDataDayDu`) rồi gửi qua `scenario.data`, model chỉ có
// đúng năm/vị trí lúc đó. `ctx.ls` KHÔNG được seed cho scenario (chỉ nhánh
// laso mới seed) nên phải tự computeLaso lại từ `ctx.birth` trước khi gọi
// computeCongSo — cùng thế execLapLaSo đang làm, không có gì lạ.
async function execTraVanNamCongSo(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  if (!ctx.birth) {
    return { content: 'Chưa có ngày sinh trong ngữ cảnh để tính lại.', label: 'Công Sở' };
  }
  const nam = Math.floor(Number(input?.nam));
  if (!Number.isFinite(nam)) {
    return { content: 'Thiếu năm cần xem.', label: 'Công Sở' };
  }
  const lsRes = computeLaso(ctx.birth);
  if (!lsRes.ok || !lsRes.ls) {
    return { content: 'Không lập lại được lá số: ' + (lsRes.error || 'lỗi không rõ'), label: 'Công Sở' };
  }
  const trangThai = resolveTrangThai(input?.trang_thai as string | undefined);
  const profile = computeCongSo(lsRes.ls, trangThai, nam);
  return {
    content:
      `TỬ VI CÔNG SỞ NĂM ${nam} — vị trí "${TRANG_THAI_LABEL[trangThai]}" (chỉ luận trên đây, không bịa thêm):\n\n` +
      extractGenericContext(railDataDayDu(profile)),
    label: `Đang tính Công Sở năm ${nam}...`,
  };
}

// ── Thần Số Học: tra NĂM CÁ NHÂN của năm khác (tool-as-agent #3, 2026-09-22) ──
// KHÁC hai tool trên: trang `/than-so-hoc` KHÔNG gửi `birth` vào setContext
// (chỉ gửi `scenario.data` đã tính sẵn từ ThanSoTool.compute() chạy CLIENT-SIDE)
// nên `ctx.birth` luôn null ở đây — tool nhận thẳng dob/ten mà model copy lại
// NGUYÊN VĂN từ dữ liệu đã cho (đã dặn trong CHAT_SYSTEM_THAN_SO), không đọc ctx.
async function execTraNamCaNhanThanSo(input: Rec): Promise<ToolRunResult> {
  const dob = String(input?.dob || '').trim();
  const ten = String(input?.ten || '').trim();
  const namXem = Math.floor(Number(input?.nam_xem));
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dob);
  if (!m || !ten || !Number.isFinite(namXem)) {
    return { content: 'Thiếu hoặc sai định dạng ngày sinh (cần dd/mm/yyyy), tên, hoặc năm xem.', label: 'Thần Số Học' };
  }
  const res = computeThanSoHoc(Number(m[1]), Number(m[2]), Number(m[3]), ten, namXem);
  if (!res.ok || !res.data) {
    return { content: 'Không tính được: ' + (res.error || 'lỗi không rõ'), label: 'Thần Số Học' };
  }
  return {
    content:
      `THẦN SỐ HỌC NĂM XEM ${namXem} (chỉ Năm Cá Nhân + chặng hiện tại đổi theo năm; bốn số cốt lõi và biểu đồ GIỮ NGUYÊN như đã cho, không bịa lại):\n\n` +
      extractGenericContext(res.data),
    label: `Đang tính Năm Cá Nhân ${namXem}...`,
  };
}

// RAG: OpenAI embeddings + Supabase pgvector rpc (port từ app/api/search)
async function execTraCuu(input: Rec): Promise<string> {
  const query = String(input?.query || '').slice(0, 1000);
  if (!query) return 'Thiếu câu truy vấn.';
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
  if (!OPENAI_API_KEY || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return 'Tra cứu tri thức tạm thời không khả dụng (thiếu cấu hình).';
  }
  if (!(await llmRuntimeEnabled())) return 'Tra cứu tri thức đang tạm ngưng.'; // công tắc tổng llm.runtime
  try {
    const embResp = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: JSON.stringify({ input: query, model: 'text-embedding-3-small', dimensions: 1024 }),
    });
    if (!embResp.ok) throw new Error('OpenAI error');
    const embedding = (await embResp.json()).data[0].embedding;

    const searchResp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/search_tuvi_docs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      body: JSON.stringify({ query_embedding: embedding, match_count: 6, match_threshold: 0.4 }), // 0,55 cắt mất gần hết — xem app/api/search/route.ts
    });
    if (!searchResp.ok) throw new Error('Supabase error');
    const results = (await searchResp.json()) as { source: string; content: string }[];
    if (!results.length) return 'Không tìm thấy tài liệu liên quan trong thư viện.';
    return results.map((r) => `[${r.source}]\n${r.content}`).join('\n\n---\n\n');
  } catch (e) {
    return 'Lỗi tra cứu: ' + (e instanceof Error ? e.message : 'không rõ');
  }
}

// ── "Cả nhà mình" (docs/DAC-TRUNG-PLAN.md) ──────────────────
// Người nhà KHÔNG có mặt trong cuộc trò chuyện — cùng tinh thần luật đạo đức
// của lib/agent/nguoi-khac-prompt.ts nhưng nhẹ hơn: đây là người trong nhà,
// người hỏi có lý do chính đáng để lo cho họ (cha mẹ hỏi con, vợ hỏi chồng).
const LUAT_NGUOI_NHA =
  'Người này KHÔNG có mặt — nói theo hướng người hỏi nên đỡ, nhắc, đồng hành với họ thế nào. ' +
  'KHÔNG phán bệnh tật, tai nạn, chuyện xấu như điều chắc chắn; KHÔNG so ai "số tốt hơn" ai trong nhà.';

function birthLine(b: BirthParams): string {
  const gio = b.hourBranch != null && b.hourBranch >= 0 && b.hourBranch < 12 ? `, giờ ${CHI_GIO[b.hourBranch]}` : '';
  return `${b.gender === 'nu' ? 'nữ' : 'nam'}, sinh ${b.day}/${b.month}${b.isLunar && b.isLeapMonth ? ' nhuận' : ''}/${b.year}${b.isLunar ? ' âm lịch' : ''}${gio}`;
}
const CHI_GIO = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

async function execXemNguoiNha(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const m = findMember(ctx.family, input?.ten);
  if (!m) {
    const names = ctx.family.map((x) => x.ten).join(', ') || '(trống)';
    return { content: `Không có "${String(input?.ten || '')}" trong sổ người nhà (sổ đang có: ${names}). Hỏi lại người dùng đó là ai, đừng đoán.`, label: 'Tìm lá số người nhà' };
  }
  const nam = Math.floor(Number(input?.nam || currentYearVN()));
  const res = computeLaso(m.birth, Number.isFinite(nam) ? nam : undefined);
  if (!res.ok || !res.ls) {
    return {
      content: `Chưa lập được lá số ${m.ten}: ${String(res.error || 'lỗi không rõ').replace(/\.$/, '')}. Nói với người dùng cần bổ sung gì (thường là giờ sinh) ở trang Sổ lá số — đừng tự luận thay.`,
      label: `Đọc lá số ${m.ten}`,
    };
  }
  return {
    content:
      `— LÁ SỐ NGƯỜI NHÀ: ${m.ten} (${birthLine(m.birth)}) —\n` +
      `Đây là lá số của ${m.ten}, KHÔNG phải của người đang hỏi. Chuyện của ${m.ten} thì luận từ đúng dữ liệu dưới đây; lá số người hỏi (trong phần hệ thống) chỉ dùng khi cần nói chuyện giữa hai người. ${LUAT_NGUOI_NHA}\n\n` +
      extractLasoContext(res.ls, ctx.question) +
      '\n\n' +
      execLasoTool('tra_tieu_van', res.ls, { nam }),
    label: `Đang đọc lá số ${m.ten}...`,
  };
}

/** Một ô tháng gọn: "Tài Bạch (sát: Kình Dương · bại: Đại Hao · cát: Hóa Lộc)". */
function oThang(t: ThangKhung): string {
  if (t.loi) return '?';
  const bits = [
    t.satTinh.length ? 'sát: ' + t.satTinh.join(', ') : '',
    t.baiTinh.length ? 'bại: ' + t.baiTinh.join(', ') : '',
    t.catTinh.length ? 'cát: ' + t.catTinh.join(', ') : '',
  ].filter(Boolean);
  return t.cungNguyetHan + (bits.length ? ` (${bits.join(' · ')})` : '');
}

async function execTraCaNha(ctx: ToolContext): Promise<ToolRunResult> {
  const people: NguoiNhaVao[] = [];
  if (ctx.birth) people.push({ ten: String(ctx.birth.name || '').trim() || 'Người hỏi', birth: ctx.birth });
  for (const m of ctx.family) people.push({ ten: m.ten, birth: m.birth });
  const k = khungCaNha(people);
  const co = k.nguoi.filter((n) => !n.loi);
  const thieu = k.nguoi.filter((n) => n.loi).map((n) => `${n.ten} (${n.loi})`);
  if (co.length < 2) {
    return { content: 'Chưa đủ hai lá số lập được để xếp cả nhà cạnh nhau' + (thieu.length ? ': ' + thieu.join('; ') : '') + '. Nói người dùng bổ sung ở trang Sổ lá số.', label: 'Xếp lá số cả nhà' };
  }
  // Ảnh lưới cả nhà × 12 tháng gửi kèm ở kênh chat — đúng những người vừa xếp được.
  ctx.charts.push({ kind: 'ca-nha', nguoi: co.map((n) => ({ ten: n.ten, birth: n.birth })) });
  const L: string[] = [];
  L.push(`— CẢ NHÀ ${co.length} NGƯỜI, 12 THÁNG ÂM TỚI (engine tính, mỗi ô là cung nguyệt hạn + sao trong chùm tam phương tứ chính) —`);
  L.push(LUAT_NGUOI_NHA);
  for (const n of co) L.push(`- ${n.ten} (${birthLine(n.birth)}): tiểu hạn ${n.cungTieuHan}, lưu niên ${n.cungLuuNien}`);
  k.thangs.forEach((t, i) => {
    L.push(`${t.nhan}${t.dangDienRa ? ' (đang diễn ra)' : ''}:`);
    for (const n of co) if (n.thangs[i]) L.push(`  · ${n.ten}: ${oThang(n.thangs[i])}`);
  });
  L.push(
    k.trung.length
      ? 'THÁNG NHIỀU NGƯỜI CÙNG HẠN VÀO MỘT CUNG: ' + k.trung.map((x) => `${x.nhan}: ${x.ai.join(', ')} cùng hạn vào ${x.cung}`).join(' · ')
      : 'Không tháng nào hai người cùng hạn vào một cung.',
  );
  if (thieu.length) L.push('Chưa xếp được: ' + thieu.join('; ') + ' — nhắc người dùng bổ sung ở trang Sổ lá số.');
  return { content: L.join('\n'), label: `Đang xếp lá số cả nhà (${co.length} người)...` };
}

// ── "Việc đời thật": Tết cả nhà ─────────────────────────────

async function execXemTetCaNha(input: Rec, ctx: ToolContext): Promise<ToolRunResult> {
  const label = 'Đang xem Tết nhà mình...';
  if (!ctx.birth) return { content: 'Chưa có ngày sinh người hỏi — xin ngày sinh trước.', label };
  const t = tetSapToi(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  if (!t.tetIso || t.conNgay < 0) return { content: 'Chưa có bảng Tết cho năm tới — nói người dùng hệ thống chưa phục vụ năm đó.', label };
  const chu = namAm(ctx.birth);
  if (!chu) return { content: 'Không quy được năm âm của người hỏi.', label };

  const people: { ten: string; chi: string; birth: BirthParams }[] = [
    { ten: String(ctx.birth.name || '').trim() || 'Người hỏi', chi: chu.chi, birth: ctx.birth },
  ];
  if (input?.ca_nha !== false) {
    for (const m of ctx.family) {
      const n = namAm(m.birth);
      if (n) people.push({ ten: m.ten, chi: n.chi, birth: m.birth });
    }
  }
  // Ảnh Tết: chủ nhà chưa cho tên thì để trống (ảnh tự bỏ), không in nhãn "Người hỏi".
  ctx.charts.push({ kind: 'tet', nguoi: people.map((p, i) => ({ ten: i ? p.ten : String(ctx.birth?.name || '').trim(), birth: p.birth })) });

  const L: string[] = [];
  const xd = computeXongDat(chu.nam, t.namXem);
  L.push(`— TẾT ${t.namXem} (mùng 1 = ${t.tetIso.split('-').reverse().join('/')}, còn ${t.conNgay} ngày) —`);
  if (xd) {
    L.push(`XÔNG ĐẤT cho nhà chủ nhà ${people[0].ten} (tuổi ${xd.chuNha.canChi}, năm ${xd.namCanChi}):`);
    for (const note of xd.chuNhaNote) L.push('  ! ' + note);
    for (const c of xd.candidates.slice(0, 4)) {
      L.push(`  · ${c.canChi} (sinh ${c.namSinh}, ${c.tuoi} tuổi) — ${VERDICT_LABEL[c.verdict]}: ${c.reasons.slice(0, 2).join('; ')}`);
    }
    const tranh = xd.candidates.filter((c) => c.verdict === 'nen-tranh').slice(0, 3).map((c) => c.canChi);
    if (tranh.length) L.push(`  Tuổi nên tránh: ${tranh.join(', ')}`);
    L.push('  Lưu ý bắt buộc nói lại cho người dùng: ' + xd.caveat);
  }
  L.push('XUẤT HÀNH mùng 1–3 (giờ hoàng đạo, hướng Hỷ thần / Tài thần, ngày xung tuổi ai trong nhà):');
  const [yy, mm, dd] = t.tetIso.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = new Date(Date.UTC(yy, mm - 1, dd + i));
    const v = computeVanNgay(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear());
    const xung = people.filter((p) => p.chi === v.xung.chi).map((p) => p.ten);
    L.push(
      `  · Mùng ${i + 1} (${v.ngay.duong}, ${v.ngay.canChi}, ngày ${v.danhGia.tinhChat}): giờ tốt ${v.gioTot.slice(0, 4).map((g) => `${g.chi} ${g.range}`).join(', ')}; ` +
        `hướng Hỷ thần ${v.huong.hyThan}, Tài thần ${v.huong.taiThan}` +
        (xung.length ? `; XUNG TUỔI: ${xung.join(', ')} — người này nên xuất hành ngày khác` : ''),
    );
  }
  if (people.length > 1) L.push(`Cả nhà gồm: ${people.map((p) => `${p.ten} (tuổi ${p.chi})`).join(', ')}.`);
  return { content: L.join('\n'), label };
}
