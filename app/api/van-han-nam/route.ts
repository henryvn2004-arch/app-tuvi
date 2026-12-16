// app/api/van-han-nam/route.ts
// 🔴 60 → 300 (2026-08-20, vá lỗi Henry báo: "chạy hơn 60s xong báo Lỗi phần 1:
// Unexpected token 'A', "An error o"... is not valid JSON"). Chuỗi Kimi K3
// primary → Opus 5 backup-1 → Gemini Flash backup-2 (llmTextFull) có thể thử
// TỚI 3 PROVIDER TUẦN TỰ trong một lượt (mỗi provider tự retry lỗi tạm thời
// trước khi coi là hỏng), cộng thêm trần token của phần 1/2 vừa nâng 50%
// (3000/4500) → tổng thời gian dễ vượt 60s. Vercel timeout ở mức hàm thì trả
// về trang lỗi NỀN TẢNG dạng text ("An error occurred with your deployment"),
// KHÔNG PHẢI JSON — client `JSON.parse` vỡ ngay chữ "A" đầu tiên, đúng thông
// điệp Henry dán lại. Đồng bộ với các route LLM nặng khác (300).
export const maxDuration = 300;

import { NextRequest } from 'next/server';
import { ok, err, options, parseBody } from '@/lib/cors';
import { computeLaso, formatLaSoV2, makeLasoSlug, CHI_NAMES, type Laso } from '@/lib/engine/laso';
import { buildPromptCached } from '@/lib/agent/luan-giai-doc';
import { buildPromptThang } from '@/lib/agent/van-han-thang';
import { nguoiXemLine } from '@/lib/agent/prompts';
import { buildKhung12Thang, spans12, nhanThangALDay, SO_THANG } from '@/lib/engine/van-han-12';
import type { LunarMonthSpan } from '@/lib/engine/van-ngay';
import { llmTextFull } from '@/lib/llm/complete';
import { requestLocale, withLang, type LangLocale } from '@/lib/llm/locale';
import { readLuanI18n } from '@/lib/laso/luan-i18n';
import { logLlmUsage } from '@/lib/agent/usage';
import { withToolOutcome } from '@/lib/ops/tool-outcome';
import { authUserFromRequest } from '@/lib/api/tool-helpers';
import { hasAnySlugAccess, paywallDisabled } from '@/lib/billing/credits';
import type { BirthParams } from '@/lib/contract/v1';
import { llmGateResponse } from '@/lib/llm/runtime';

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRec = Record<string, any>;

// ─── Bố cục 16 phần ────────────────────────────────────────────
// 4 phần đầu KHÔNG có prompt riêng — chúng gọi ĐÚNG `buildPrompt` của bản Luận
// Giải (lib/agent/luan-giai-doc.ts). Tool này là LÁT CẮT SÂU của bản luận đó,
// nên nói khác đi ở cùng một phần là hai bản trôi khỏi nhau.
//   1 → phần 1  Tổng quan lá số
//   2 → phần 14 Hành trình cuộc đời (9 đại vận)
//   3 → phần 14+n Đại vận HIỆN TẠI (n = số thứ tự đại vận đang đi)
//   4 → phần 24 Tiểu vận năm nay
//   5..16 → 12 nguyệt vận theo THÁNG ÂM (MỚI — prompt ở `buildPromptThang` dưới)
const TONG_PHAN = 4 + SO_THANG;
const PHAN_THANG_DAU = 5;

/** Số thứ tự (1-based) của đại vận đang đi. Không tra được → 1 (đại vận đầu). */
function dvHienTaiSo(ls: Laso): number {
  const dvs = (ls.daiVans as AnyRec[]) || [];
  const cur = ls.daiVanHienTai as AnyRec | undefined;
  if (!cur) return 1;
  const i = dvs.findIndex((d) => d && d.cungIdx === cur.cungIdx && d.tuoiStart === cur.tuoiStart);
  // Bản luận chỉ có prompt cho ĐV1–ĐV9 (phần 15–23). Đại vận thứ 10+ (trên 90
  // tuổi) không có khối chấm điểm nên kẹp về 9 thay vì trỏ vào phần không tồn tại.
  return i >= 0 ? Math.min(i + 1, 9) : 1;
}

/** Nhãn 16 phần — client dựng mục lục từ đây (qua `action=khung`), KHÔNG chép
 *  tay bản thứ hai. CỐ Ý không `export`: Next App Router chỉ nhận GET/POST/… làm
 *  export của route file, thêm export lạ là gãy bản dựng. */
function phanLabels(ls: Laso | null, spans: LunarMonthSpan[]): string[] {
  const dv = ls ? ((ls.daiVans as AnyRec[]) || [])[dvHienTaiSo(ls) - 1] : null;
  return [
    '',
    'Tổng quan lá số',
    'Hành trình cuộc đời',
    dv ? `Đại vận hiện tại (${dv.tuoiStart}–${dv.tuoiEnd}t)` : 'Đại vận hiện tại',
    'Tiểu vận năm nay',
    ...spans.map((s) => nhanThangALDay(s)),
  ];
}

// ─── Vá lỗ trùng: phần 1-4 = ĐÚNG 4 phần của Luận Giải 24 phần ──
// Đo được (CLAUDE.md, track Tối Ưu Chi Phí Opus): ai đã mua/xem bản Luận Giải
// cho CHÍNH lá số này ở CHÍNH năm xem này thì 4 phần đó ĐÃ NẰM SẴN trong
// `laso_public.luan_giai` — gọi LLM lại là trả tiền lần thứ hai cho một thứ
// đã có. Đọc lại thay vì gọi LLM: 0đ, không đụng một chữ prompt.
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY!;

/**
 * Tra `laso_public` theo ĐÚNG slug lá số này + ĐÚNG năm xem (`nam_xem`) — một
 * số phần (đặc biệt phần 24 "Tiểu vận & năm xem") phụ thuộc năm xem nên KHÔNG
 * được đoán, phải khớp tuyệt đối. `toolType` chọn TOOL nào đang giữ phần đó:
 * 🔴 phần 1 (tổng quan) thuộc "Luận Giải Tử Vi" (`laso`, slug KHÔNG tiền tố);
 * phần 14/14+n/24 (đại vận + tiểu vận) đã TÁCH sang "Chu Trình Cuộc Đời"
 * (`chu-trinh-cuoc-doi`, slug CÓ tiền tố) — xem CLAUDE.md track tách tool.
 * Tra sai slug là cache-miss VĨNH VIỄN cho lá số tính từ lúc tách, không phải
 * lỗi ồn ào gì — chỉ âm thầm mất tối ưu, nên dễ bỏ sót.
 * Trả về đúng văn bản của `phanLaso` (khoá số trong object `luan_giai`, khoá
 * theo ĐÚNG engine phan 1..24 — không phải số thứ tự nội bộ của tool nào) nếu
 * có; không có/không khớp/lỗi mạng → trả `null` (rơi về gọi LLM như cũ, KHÔNG
 * chặn lượt của người dùng vì bước này chỉ là tối ưu chi phí).
 */
async function readCachedLuanGiaiPhan(
  ls: Laso, birth: BirthParams, tuNam: number, phanLaso: number, toolType: string,
  locale: LangLocale = 'vi',
): Promise<string | null> {
  try {
    const gioChi = birth.hourBranch != null ? (CHI_NAMES[birth.hourBranch] || '') : '';
    const slug = makeLasoSlug(
      String((ls as AnyRec).canChiNam || ''),
      birth.gender === 'nu' ? 'nu' : 'nam',
      String(birth.day), String(birth.month), String(birth.year),
      gioChi, toolType,
    );
    // Ngôn ngữ ≠ vi: bản luận cùng slug nằm ở `laso_public_i18n` (i18n W17) — cùng luật khớp năm xem.
    // Bảng chưa có/hụt ⇒ null ⇒ gọi LLM như cũ. `laso_public` (bản Việt) KHÔNG bao giờ trả cho locale này.
    if (locale !== 'vi') {
      const row = await readLuanI18n(slug, locale);
      if (!row || row.namXem !== tuNam) return null;
      const t = row.luanGiai[String(phanLaso)];
      return typeof t === 'string' && t.trim() ? t : null;
    }
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/laso_public?slug=eq.${encodeURIComponent(slug)}` +
        '&select=nam_xem,luan_giai&limit=1',
      {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        cache: 'no-store',
      },
    );
    if (!r.ok) return null;
    const rows = (await r.json()) as AnyRec[];
    const row = rows?.[0];
    if (!row || row.nam_xem !== tuNam) return null;
    const store = row.luan_giai as Record<string, unknown> | null;
    const text = store ? store[String(phanLaso)] : null;
    return typeof text === 'string' && text.trim() ? text : null;
  } catch {
    return null;
  }
}

// ─── Handlers ─────────────────────────────────────────────────
export async function OPTIONS() { return options(); }

function readBirth(b: AnyRec): BirthParams | null {
  const birth = b?.birth as AnyRec | undefined;
  if (!birth) return null;
  return {
    day: Number(birth.day), month: Number(birth.month), year: Number(birth.year),
    hourBranch: birth.hourBranch != null ? Number(birth.hourBranch) : undefined,
    gender: birth.gender === 'nu' ? 'nu' : 'nam',
    isLunar: !!birth.isLunar,
    name: birth.name ? String(birth.name) : undefined,
    // Lịch âm theo nơi sinh (i18n W3) — chỉ chuyển tiếp; computeLaso tự lọc giá trị lạ (`lichOf`).
    ...(typeof birth.lich === 'string' ? { lich: birth.lich as BirthParams['lich'] } : {}),
  } as BirthParams;
}

async function runPost(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const body = (await parseBody(request)) as AnyRec;

  const birth = readBirth(body);
  if (!birth) return err('Thiếu thông tin ngày sinh.', 400);
  // Mốc là NGÀY DƯƠNG người dùng đang đứng — phải có ngày, không chỉ tháng:
  // tháng âm đổi ở giữa tháng dương, nên hai ngày trong cùng một tháng dương có
  // thể thuộc hai tháng âm khác nhau ⇒ hai khung 12 tháng khác nhau.
  const tuNgay = Number(body.tuNgay), tuThang = Number(body.tuThang), tuNam = Number(body.tuNam);
  if (!(tuNgay >= 1 && tuNgay <= 31) || !(tuThang >= 1 && tuThang <= 12) || !(tuNam >= 1900 && tuNam <= 2100)) {
    return err('Thiếu hoặc sai ngày/tháng/năm bắt đầu.', 400);
  }
  // Năm xem = năm DƯƠNG người dùng đang đứng → đại vận/tiểu hạn "hiện tại" khớp
  // đúng thời điểm mở tool (cùng quy ước `currentNamXem()` của cả repo).
  const r = computeLaso(birth, tuNam);
  if (!r.ok || !r.ls) return err(r.error || 'Không lập được lá số.', 400);
  const ls = r.ls;

  // ── Khung 12 tháng — DETERMINISTIC, MIỄN PHÍ, không cần đăng nhập ──
  // Cùng lý do với tầng tra bảng của các tool khác: 0 lượt LLM, 0đ. Tường chỉ
  // đứng trên phần CHỮ do hệ thống viết.
  if (action === 'khung') {
    return ok({
      khung: buildKhung12Thang(ls as AnyRec, tuNgay, tuThang, tuNam),
      labels: phanLabels(ls, spans12(tuNgay, tuThang, tuNam)),
      tongPhan: TONG_PHAN,
      dvHienTai: dvHienTaiSo(ls),
    });
  }

  const phan = Number(body.phan);
  if (!(phan >= 1 && phan <= TONG_PHAN)) return err('Phần không hợp lệ.', 400);
  // Ngôn ngữ bản luận (i18n W8) — theo trang khách đang đứng.
  const locale = requestLocale(request);
  const docs = body.docs ? String(body.docs) : undefined;

  // 🔴 CHỐT CHẶN THANH TOÁN PHÍA SERVER (2026-09-07) — route này KHÔNG có gate
  // nào từ lúc sinh ra, thanh toán chỉ tồn tại ở CLIENT (`requireCredits`/
  // `ensureCredits` gọi TRƯỚC khi fetch). Curl thẳng endpoint (biết ngày sinh,
  // KHÔNG cần đăng nhập) sinh TRỌN 16 phần AI, không giới hạn, 0đ — đúng lỗ đã
  // vá ở app/api/lasotuvi/route.ts (Chốt chặn thanh toán PHÍA SERVER). 0 phần
  // xem trước cho tool này — client bán TRỌN phần 1 trong bó ("không bán lẻ
  // tổng quan, bấm là mở cả bó", xem app-van-han-nam.html `render`), khác
  // Luận Giải nên KHÔNG copy `FREE_PHAN` sang đây.
  //
  // Dùng `hasAnySlugAccess` (khớp CHÍNH XÁC), KHÔNG `toolPaymentDenied` — lý do
  // giống hệt chú thích ở lasotuvi/route.ts: tool CHIA PHẦN (bó 250 Lượng HOẶC
  // lẻ 16 Lượng/phần) nên "vừa trả cho van-han-nam" (đường lùi theo tiền tố
  // tool_id của `toolPaymentDenied`) không chứng minh được đã trả cho ĐÚNG lá
  // số + đúng phần này.
  const slug = body.slug ? String(body.slug) : '';
  const bundleSlug = body.bundleSlug ? String(body.bundleSlug) : '';
  if (!paywallDisabled()) {
    const auth = await authUserFromRequest(request);
    if ('error' in auth) return err(auth.error, auth.status);
    const owns = await hasAnySlugAccess(auth.user.id, [slug, bundleSlug].filter(Boolean));
    if (!owns) return err('Lượt dùng này chưa được thanh toán.', 402);
  }

  // Phần 1-4 trùng Y HỆT 4 phần của Luận Giải/Chu Trình Cuộc Đời — thử đọc lại
  // trước khi gọi LLM. Phần 1 (tổng quan) tra slug 'laso'; phần 2-4 (đại vận +
  // tiểu vận, đã tách khỏi Luận Giải) tra slug 'chu-trinh-cuoc-doi' — 2 tool
  // KHÁC slug nhau nên phải tra ĐÚNG bên đang giữ nội dung, xem
  // readCachedLuanGiaiPhan().
  const laSoPhanMap: Record<number, number> = { 1: 1, 2: 14, 3: 14 + dvHienTaiSo(ls), 4: 24 };
  const laSoToolMap: Record<number, string> = { 1: 'laso', 2: 'chu-trinh-cuoc-doi', 3: 'chu-trinh-cuoc-doi', 4: 'chu-trinh-cuoc-doi' };
  // `laso_public.luan_giai` chỉ giữ bản TIẾNG VIỆT ⇒ khách ngôn ngữ khác đọc ngăn của CHÍNH ngôn ngữ đó
  // (`laso_public_i18n`, i18n W17) — không bao giờ nhận chữ Việt dưới giao diện Nhật/Hàn/Trung/Anh.
  if (phan <= 4) {
    const cached = await readCachedLuanGiaiPhan(ls, birth, tuNam, laSoPhanMap[phan]!, laSoToolMap[phan]!, locale);
    if (cached) return ok({ luanGiai: cached, phan });
  }

  // Prompt caching (Code #1, xem CLAUDE.md track tối ưu chi phí Opus — mục vá
  // "Vận Hạn 12 Tháng Tới"): mọi `phan` (1-16) của MỘT lá số/năm xem đều dùng
  // chung `cachedSystemFor(...)` làm `system` — byte-for-byte GIỐNG NHAU dù là
  // 1 trong 4 phần đầu (trùng Luận Giải, qua `buildPromptCached`) hay 1 trong
  // 12 phần THÁNG (riêng của tool này, qua `buildPromptThang`). TRƯỚC ĐÂY chỉ
  // phan<=4 cache; 12 phần tháng gửi lá số trần bên trong `prompt` nên KHÔNG
  // chia sẻ được prefix với 4 phần đầu lẫn với NHAU — mỗi lượt trả tiền y hệt
  // như không cache dù cả 16 lượt cùng lặp lại đúng một lá số 15-27K ký tự.
  // Nay cả 16 lượt chia đúng MỘT breakpoint: khi Anthropic phục vụ (primary
  // hay fallback), lượt ĐẦU TIÊN ghi cache (~1,25×), 15 lượt sau chỉ đọc
  // (~0,1×). Gemini/Kimi (`buildGeminiBody`/`buildKimiMessages` trong
  // lib/llm/complete.ts) BỎ QUA cờ `cacheSystem` — tổng nội dung gửi đi với
  // hai provider đó vẫn y hệt trước, chỉ khác CHỖ ĐẶT (system vs prompt) nên
  // 0 rủi ro hồi quy khi Gemini đang primary.
  let systemForLLM: string;
  const cacheSystem = true;
  let prompt: string;
  try {
    const nx = nguoiXemLine(birth.name, birth.gender);
    if (phan <= 4) {
      // Chỉ chạm nhánh LLM này khi readCachedLuanGiaiPhan (Code #2) cache-miss
      // ở trên; đa số lượt đã được DB cache chặn từ trước, không tới đây.
      const laSoVi = formatLaSoV2(ls);
      const cached = buildPromptCached(laSoPhanMap[phan]!, laSoVi, docs);
      systemForLLM = cached.system;
      prompt = withLang((nx ? nx + '\n' : '') + cached.prompt, locale, [laSoVi]);
    } else {
      const stt = phan - PHAN_THANG_DAU + 1;
      // Chỉ cần bảng LỊCH để biết tháng âm thứ stt — không dựng cả khung (khớp
      // 958 cách cục × 12 tháng) chỉ để lấy một mốc.
      const span = spans12(tuNgay, tuThang, tuNam)[stt - 1]!;
      const built = buildPromptThang(ls, span, stt, docs);
      systemForLLM = built.system;
      prompt = withLang((nx ? nx + '\n' : '') + built.prompt, locale, [formatLaSoV2(ls)]);
    }
  } catch (e: unknown) {
    return err('buildPrompt error: ' + (e as Error).message);
  }

  try {
    // Trần token mượn đúng mức của phần tương ứng bên Luận Giải; phần tháng
    // (140–180 từ) dùng chung mức của phần cung/đại vận.
    // Nâng 50% cùng đợt với lasotuvi/route.ts (Henry chốt 2026-08-20).
    // THINK_BUDGET: cùng lý do và cùng số đo với lasotuvi/route.ts — Opus 5 tự
    // bật thinking, token nghĩ ăn chung trần này (chú thích dài ở route kia).
    const THINK_BUDGET = 900;
    const maxTok = THINK_BUDGET + (phan === 1 ? 3000 : phan === 2 ? 4500 : phan === 4 ? 2100 : 1800);
    // EFFORT: cùng lý do và cùng số đo với lasotuvi/route.ts (chú thích dài ở
    // đó và ở `effort` trong lib/llm/complete.ts). Hai route dùng CHUNG cơ chế
    // trần token nên phải đi cùng mức, lệch nhau là hai đường tiền khác giá.
    const EFFORT = 'low' as const;
    // 🔻 GỠ ép `provider:'anthropic'` (chốt Henry 2026-09-03) — Gemini 3.8
    // Flash primary, Opus 5 lùi xuống lưới đỡ ngay sau. Số đo và lý do đầy đủ
    // ở app/api/lasotuvi/route.ts (cùng lượt chốt). Lật ngược không cần deploy:
    // `chat.standalone_provider` trong app_config.
    // 2026-09-29: `luanGiai:true` ⇒ Opus 5.5 primary, Gemini backup (`chat.luan_giai_provider`).
    let rr = await llmTextFull({ luanGiai: true, system: systemForLLM, prompt, maxTokens: maxTok, cacheSystem, effort: EFFORT });
    // Cùng lớp lỗi với lasotuvi/route.ts (xem chú thích dài ở đó): output chạm
    // trần `max_tokens` là bị API cắt GIỮA CÂU, mà trước 2026-09 không nhánh
    // provider nào đọc `stop_reason` nên bản cụt đi thẳng tới khách đã trả tiền.
    // Tool này dùng CHUNG cơ chế trần token đó nên dính y hệt — vá một route mà
    // bỏ route kia là để nguyên lỗi ở nửa còn lại.
    if (rr.truncated) {
      console.error(`[van-han-nam] phần ${phan} bị cắt ở trần ${maxTok} — sinh lại với ${maxTok * 2}`);
      try {
        const retry = await llmTextFull({ luanGiai: true, system: systemForLLM, prompt, maxTokens: maxTok * 2, cacheSystem, effort: EFFORT });
        if (!retry.truncated || retry.text.length > rr.text.length) rr = retry;
      } catch (e) {
        console.error(`[van-han-nam] sinh lại phần ${phan} hỏng, giữ bản đầu:`, (e as Error).message);
      }
    }
    // tool_id = ĐÚNG `tool_pricing.tool_id` để bucket chi phí ghép được với
    // bucket doanh thu (xem tool_canon() trong CLAUDE.md).
    void logLlmUsage(
      'van-han-nam',
      rr.model,
      {
        input_tokens: rr.usage.input_tokens,
        cache_creation_input_tokens: rr.usage.cache_creation_input_tokens,
        cache_read_input_tokens: rr.usage.cache_read_input_tokens,
        output_tokens: rr.usage.output_tokens,
      },
      rr.durationMs,
    );
    const luanGiai = rr.text.replace(/```chartdata[\s\S]*?```/, '').trim();
    return ok({ luanGiai, phan });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

export async function POST(request: NextRequest) {
  // Công tắc tổng llm.runtime (lib/llm/runtime.ts): tắt ⇒ 503 `tam_ngung` TRƯỚC mọi cổng tiền/quota/model.
  const llmOff = await llmGateResponse();
  if (llmOff) return llmOff;
  return withToolOutcome('van-han-nam', () => runPost(request));
}
