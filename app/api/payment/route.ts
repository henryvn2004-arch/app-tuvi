// app/api/payment/route.ts
// GET  /api/payment?action=balance&userId=xxx
// GET  /api/payment?action=check&slug=xxx&userId=xxx
// POST /api/payment?action=topup    { packageId, userId }
// POST /api/payment?action=capture  { orderId, slug, userId }
// POST /api/payment?action=deduct   (Authorization: Bearer <token>) { amount, toolType, slug, description }
export const maxDuration = 15;

import { NextRequest } from 'next/server';
import { localeFromCookieHeader, saveUserLocale } from '@/lib/email/locale';
import { requestLocale } from '@/lib/llm/locale';
import { localePrefix } from '@/lib/i18n/locales';
import { waitUntil } from '@vercel/functions';
import { ok, err, options, parseBody } from '@/lib/cors';
import { createPayOSOrder } from '@/lib/billing/payos-order';
import { signMomoCreate, MOMO_CREATE_ENDPOINT } from '@/lib/billing/momo';
import { getPackages, quoteCustomUsd, quoteCustomVnd, usdPerCredit, vndPerCredit } from '@/lib/billing/packages';
// Mọi thứ chạm PayPal ở MỘT chỗ (lib/billing/paypal) — webhook dùng chung bản
// đó, nên không có hai đường tiền song song để mà trôi lệch.
import { CUSTOM_USD_MIN, CUSTOM_USD_MAX, PAYPAL_BASE, PAYPAL_CURRENCY, VND_PER_USD, getPayPalToken, humanIssueMessage, settlePayPalTopup } from '@/lib/billing/paypal';
import { getToolPrice, getToolParts } from '@/lib/billing/pricing';
import { hasSlugAccess } from '@/lib/billing/credits';
import { recordUserReport } from '@/lib/reports/userReports';
import { freeGenGate, FREE_GEN_CAP_MESSAGE, railFreeRemaining, railFreeGrant, railBonusTurnsPerPurchase, railSignupFreeTurns } from '@/lib/billing/viral-budget';
import { anonTrialStatus } from '@/lib/billing/anon-trial';
import { voucherListActive, voucherConsume, pickBestVoucher } from '@/lib/billing/vouchers';
import { getToolRevenue } from '@/lib/marketing/tool-profit';
import { syncOnboardingTasks, KHOI_HANH_STEPS } from '@/lib/onboarding/tasks';
import { getConfigValue } from '@/lib/config/appConfig';
import {
  CRON_RUNS_LIMIT,
  JOBS,
  evaluateJobs,
  fetchPgcronRuns,
  fetchRecentCronRuns,
  syncJobFirstSeen,
  type CronRun,
} from '@/lib/ops/jobs';
import { checkEnv } from '@/lib/ops/preflight';
import { logCronRun } from '@/lib/cron/log';
import { tgSendMessage } from '@/lib/channels/telegram';
import { zaloConfigured } from '@/lib/channels/zalo';
import { sendPayQrToUserChats } from '@/lib/channels/notify';
import { parseFirebaseServiceAccount, sendFcmPush } from '@/lib/channels/push';
import { getGa4Breakdown } from '@/lib/analytics/ga4';
import { getAdminUser } from '@/lib/admin/auth';
import { generateContentSuggestions } from '@/lib/marketing/content-suggestions';
import { generateContentPackText } from '@/lib/marketing/content-pack';
import { SUPPORTED_CHANNELS } from '@/lib/media/publish';
import { sbGet as blGet, sbPatch as blPatch, sbDelete as blDelete } from '@/lib/backlinks/db';
import { buildContentDrafts, type Prospect as BlProspect, type ProspectKind as BlKind } from '@/lib/backlinks/content';
import { runProspecting } from '@/lib/backlinks/prospecting';
import { runLinkCheck } from '@/lib/backlinks/tracker';
import { runBrokenLinkScan } from '@/lib/backlinks/broken-links';
import { discoverBingBacklinks } from '@/lib/backlinks/bing-webmaster';
import { runGrowthAccounts, type GrowthAccount } from '@/lib/growth/accounts';
import { runEmbedCheck, type EmbedHit } from '@/lib/growth/embeds';
import {
  listMemory, rememberFact, forgetFact, editFact,
  MEMORY_KIND_LABELS, MAX_MEMORY_ITEMS, MAX_MEMORY_LEN,
} from '@/lib/memory/store';
import { llmDisabledResponse, llmToolBlocked } from '@/lib/llm/runtime';

const SUPABASE_URL  = process.env.SUPABASE_URL!;
const SUPABASE_KEY  = process.env.SUPABASE_SERVICE_KEY!;
const SITE_URL      = 'https://www.tuviminhbao.com';

// ── Gói nạp ───────────────────────────────────────────────────
// Nguồn thật = bảng credit_packages (lib/billing/packages), admin sửa được;
// module tự fallback hardcode nếu DB hụt. Tỷ giá tham chiếu 1 USD = 25.000đ.

// ── BIN ngân hàng → tên hiển thị ──────────────────────────────
// PayOS KHÔNG trả tên ngân hàng, chỉ trả `bin` (mã Napas 6 số). Bản cũ vá
// bằng cách in cứng "MB Bank" trong `topup.html` — đúng đúng MỘT lần, vì
// tài khoản nhận lúc đó là MB. Đổi tài khoản nhận sang ngân hàng khác thì
// dòng đó nói dối người đang cầm điện thoại chuyển tiền, mà KHÔNG có gì đỏ:
// QR vẫn đúng (dựng từ `bin`), số TK vẫn đúng, chỉ mỗi tên ngân hàng sai.
// Cùng họ bệnh với "client chép số giá" — số CŨ nguy hiểm hơn ô đang tải.
// BIN lạ ⇒ trả `null`, client in thẳng mã BIN thay vì đoán một cái tên.
const BANK_BY_BIN: Record<string, string> = {
  '970400': 'Saigonbank',      '970403': 'Sacombank',
  '970405': 'Agribank',        '970406': 'DongA Bank',
  '970407': 'Techcombank',     '970408': 'GPBank',
  '970409': 'BacA Bank',       '970410': 'Standard Chartered',
  '970412': 'PVcomBank',       '970414': 'Oceanbank',
  '970415': 'VietinBank',      '970416': 'ACB',
  '970418': 'BIDV',            '970419': 'NCB',
  '970422': 'MB Bank',         '970423': 'TPBank',
  '970424': 'Shinhan Bank',    '970425': 'ABBANK',
  '970426': 'MSB',             '970427': 'VietABank',
  '970428': 'Nam A Bank',      '970429': 'SCB',
  '970430': 'PGBank',          '970431': 'Eximbank',
  '970432': 'VPBank',          '970433': 'VietBank',
  '970434': 'Indovina Bank',   '970436': 'Vietcombank',
  '970437': 'HDBank',          '970438': 'BaoViet Bank',
  '970439': 'Public Bank',     '970440': 'SeABank',
  '970441': 'VIB',             '970442': 'Hong Leong Bank',
  '970443': 'SHB',             '970444': 'CBBank',
  '970446': 'Co-opBank',       '970448': 'OCB',
  '970449': 'LPBank',          '970452': 'KienlongBank',
  '970454': 'BVBank',          '970457': 'Woori Bank',
  '970458': 'UOB',             '546034': 'CAKE by VPBank',
  '546035': 'Ubank by VPBank', '963388': 'TNEX',
};

// 🔑 Mã app VietQR (dùng để dựng deep link `dl.vietqr.io/pay?...&ba=<so_tk>@<ma>`)
// — KHÁC bảng tên hiển thị ở trên, tra từ `https://api.vietqr.io/v2/banks` (field `code`).
const BANK_CODE_BY_BIN: Record<string, string> = {
  '970400': 'sgicb',  '970403': 'stb',
  '970405': 'vba',    '970406': 'vikki',
  '970407': 'tcb',    '970408': 'gpb',
  '970409': 'bab',    '970410': 'scvn',
  '970412': 'pvcb',   '970414': 'mbv',
  '970415': 'icb',    '970416': 'acb',
  '970418': 'bidv',   '970419': 'ncb',
  '970422': 'mb',     '970423': 'tpb',
  '970424': 'shbvn',  '970425': 'abb',
  '970426': 'msb',    '970427': 'vab',
  '970428': 'nab',    '970429': 'scb',
  '970430': 'pgb',    '970431': 'eib',
  '970432': 'vpb',    '970433': 'vietbank',
  '970434': 'ivb',    '970436': 'vcb',
  '970437': 'hdb',    '970438': 'bvb',
  '970439': 'pbvn',   '970440': 'seab',
  '970441': 'vib',    '970442': 'hlbvn',
  '970443': 'shb',    '970444': 'cbb',
  '970446': 'coopbank', '970448': 'ocb',
  '970449': 'lpb',    '970452': 'klb',
  '970454': 'vccb',   '970457': 'wvn',
  '970458': 'uob',    '546034': 'cake',
  '546035': 'ubank',  '963388': 'timo',
};

// ── Helpers ───────────────────────────────────────────────────
const SB_HEADERS = {
  'Content-Type': 'application/json',
  'apikey': SUPABASE_KEY,
  'Authorization': `Bearer ${SUPABASE_KEY}`,
};

// ⚠️ `cache:'no-store'` BẮT BUỘC: Next bọc `fetch` toàn cục và nhớ kết quả kể
// cả trong route động. Đây là CỬA XÁC THỰC của toàn bộ /api/payment — gồm cả
// nhánh admin — nên một phản hồi bị nhớ lại nghĩa là phiên đã huỷ / quyền vừa
// bị gỡ vẫn qua cửa. Cùng bài học đã trả giá ở `hasSlugAccess`.
async function getUserFromToken(token: string): Promise<{ id: string; email?: string; created_at?: string; is_anonymous?: boolean } | null> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  return await res.json();
}

// Cửa sổ coi là "tài khoản vừa đăng ký" cho mã giới thiệu (xem handleReferralRegister).
const REFERRAL_NEW_ACCOUNT_MS = 24 * 60 * 60 * 1000;

/** Ghi 1 dòng vào bảng events (service key, bỏ qua RLS). Best-effort — beacon
 *  hành vi không bao giờ được làm hỏng luồng nghiệp vụ gọi nó. */
async function logEvent(row: Record<string, unknown>): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/events`, {
      method: 'POST',
      headers: { ...SB_HEADERS, 'Prefer': 'return=minimal' },
      body: JSON.stringify({ platform: 'web', ...row }),
    });
  } catch { /* best-effort */ }
}

async function getBalance(userId: string): Promise<number> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/user_credits?user_id=eq.${encodeURIComponent(userId)}&select=balance&limit=1`,
    { cache: 'no-store', headers: SB_HEADERS }
  );
  if (!res.ok) return 0;
  const rows = await res.json();
  return rows[0]?.balance ?? 0;
}

async function rpc(fn: string, params: Record<string, unknown>): Promise<number> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: SB_HEADERS,
    body: JSON.stringify(params),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(text);
  return JSON.parse(text);
}

async function logTransaction(p: {
  userId: string; amount: number; type: string;
  description?: string; slug?: string; paypalOrderId?: string;
  amountVnd?: number; gateway?: string;
}) {
  await fetch(`${SUPABASE_URL}/rest/v1/credit_transactions`, {
    method: 'POST',
    headers: { ...SB_HEADERS, 'Prefer': 'resolution=ignore-duplicates' },
    body: JSON.stringify({
      user_id:         p.userId,
      amount:          p.amount,
      type:            p.type,
      description:     p.description   || null,
      slug:            p.slug          || null,
      paypal_order_id: p.paypalOrderId || null,
      amount_vnd:      p.amountVnd      ?? null,
      gateway:         p.gateway        || null,
      created_at:      new Date().toISOString(),
    }),
  });
}

// hasSlugAccess đã chuyển sang lib/billing/credits.ts (nguồn DUY NHẤT) để các
// route tool trả phí dùng chung cho chốt chặn thanh toán server-side — xem
// `toolPaymentDenied`. Logic không đổi.

// ── Admin: verify token belongs to an active admin_users row ──
// Nhiều admin (Google sign-in), không còn hardcode 1 email — tra bảng
// admin_users (xem lib/admin/auth.ts + _patches/migration-admin-users.sql).
async function verifyAdmin(
  token: string
): Promise<{ id: string; email: string; role: 'owner' | 'member'; team: string | null } | null> {
  const user = await getUserFromToken(token);
  if (!user) return null;
  const email = (user as any).email || '';
  if (!email) return null;
  const admin = await getAdminUser(email);
  if (!admin) return null;
  return { id: (user as any).id, email, role: admin.role, team: admin.team };
}

// ── Cửa chủ ví: số dư / tạo đơn nạp chỉ cho CHÍNH chủ `userId` ─────────
// Trước đây `balance`, `create-bank`, `create-momo`, `topup` tin `userId` client
// tự khai ⇒ ai có UUID là đọc được số dư người khác. Nay bắt Bearer và so khớp.
// Trả Response lỗi, hoặc null = qua cửa.
async function denyUnlessOwner(request: NextRequest, claimedUserId: string | null): Promise<Response | null> {
  const h = request.headers.get('authorization') || '';
  const token = h.replace(/^Bearer\s+/i, '').trim();
  const user = token ? await getUserFromToken(token) : null;
  if (!user?.id) return err('Cần đăng nhập', 401);
  if (claimedUserId && claimedUserId !== user.id) return err('Không đúng tài khoản', 403);
  return null;
}

// ── GET: balance ──────────────────────────────────────────────────
async function handleBalance(sp: URLSearchParams): Promise<Response> {
  const userId = sp.get('userId') || '';
  if (!userId) return err('Missing userId', 400);
  if (process.env.PAYWALL_DISABLED === 'true') return ok({ balance: 99999, _dev: 'paywall_disabled' });
  try {
    return ok({ balance: await getBalance(userId) });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: signup-bonus (CÔNG KHAI, không cần đăng nhập) ────────
// Quà đăng ký sống trong `app_config` và đã đổi vài lần (A/B [20,30,40] → [25]).
// Trang topup trước đây hoặc nói lửng lơ "tặng Lượng miễn phí", hoặc — nguy hiểm
// hơn — viết cứng một con số sẽ lệch ngay lần chỉnh giá kế tiếp. Đây là con số
// hứa với người CHƯA có tài khoản nên không thể yêu cầu token; chỉ lộ đúng mức
// quà thấp nhất, không lộ gì khác của app_config.
async function handleSignupBonus(): Promise<Response> {
  const raw = await getConfigValue<unknown>('credits.signup_bonus_variants', null);
  const variants = (Array.isArray(raw) ? raw : [raw])
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
  // Không đọc được → null, để giao diện lùi về câu chung chung thay vì hứa sai.
  // `freeTurns`: câu hỏi Thầy TẶNG khi đăng ký (cấp ở /api/signup-signal).
  return ok({ bonus: variants.length ? Math.min(...variants) : null, freeTurns: await railSignupFreeTurns() });
}

// ── GET: khoi-hanh-defs — CÔNG KHAI, cùng lý do handleSignupBonus. Khách VÔ
// DANH (bậc 0) chưa có token nên không gọi được `onboarding-sync`, nhưng thẻ
// "Khởi Hành" ở public/app-home.html vẫn phải hiện 3 bước cho họ (tiến độ tính
// ở máy — xem localKhoiHanhSteps trong app-home.html). Tiêu đề/mô tả lấy từ
// ĐÚNG một nguồn (`KHOI_HANH_STEPS`, lib/onboarding/tasks.ts) thay vì chép tay
// lần hai ở client — bài học "bảng dịch dựng từ một nguồn chỉ phủ nguồn đó" đã
// cắn repo này 3 lần (xem CLAUDE.md).
async function handleKhoiHanhDefs(): Promise<Response> {
  const rewards = await getConfigValue<Record<string, number>>('onboarding.task_rewards', {
    khoi_hanh: 15,
  });
  const credits = Number(rewards?.khoi_hanh) || 15;
  return ok({
    steps: KHOI_HANH_STEPS.map((s) => ({
      key: s.key,
      title: s.title,
      desc: s.desc,
      cta: s.cta,
      href: s.href,
    })),
    credits,
  });
}

// ── GET: social-proof-info — CÔNG KHAI, cùng lý do handleSignupBonus: modal
// "Khoe Kết Quả" phải nói ĐÚNG con số trước khi người dùng bấm nộp (luật V2.3
// đã chốt, không hứa lửng lơ), và con số đó chỉnh được bằng SQL nên không được
// viết cứng ở client. ──
async function handleSocialProofInfo(): Promise<Response> {
  const rewardCredits = await getConfigValue('social_proof.reward_credits', 20);
  const cooldownDays  = await getConfigValue('social_proof.cooldown_days', 7);
  return ok({ rewardCredits, cooldownDays });
}

// ── GET: check slug access ────────────────────────────────────
async function handleCheck(sp: URLSearchParams): Promise<Response> {
  const slug   = sp.get('slug')   || '';
  const userId = sp.get('userId') || '';
  if (!slug || !userId) return ok({ hasAccess: false });
  if (process.env.PAYWALL_DISABLED === 'true') return ok({ hasAccess: true, _dev: 'paywall_disabled' });
  try {
    return ok({ hasAccess: await hasSlugAccess(userId, slug) });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: topup ───────────────────────────────────────────────
// `locPrefix` (W21): '' (vi) hoặc '/ja'… — PayPal trả khách về đúng bản ngôn ngữ đang mua.
async function handleTopup(body: Record<string, unknown>, locPrefix = ''): Promise<Response> {
  const packageId        = String(body.packageId        || '');
  const userId           = String(body.userId           || '');
  // W5: nạp lẻ PayPal gửi `customAmountUsd` (USD là tiền bán). `customAmountVnd`
  // còn nhận để trang topup.html CŨ đang mở trong trình duyệt khách không gãy
  // giữa lúc deploy — đơn kiểu đó vẫn chốt được (nhánh `custom-` ở paypal.ts).
  const customAmountUsd  = parseFloat(String(body.customAmountUsd || '0'));
  const customAmountVnd  = parseFloat(String(body.customAmountVnd || body.customAmount || '0'));
  // `landing: 'card'` = khách chọn "Thẻ" ⇒ PayPal mở THẲNG form nhập thẻ (khách
  // không cần tài khoản PayPal). Cần "PayPal Account Optional" BẬT trong tài
  // khoản business (mặc định bật) — tắt thì PayPal lặng lẽ rơi về trang đăng nhập.
  const landingPage      = body.landing === 'card' ? 'BILLING' : 'NO_PREFERENCE';

  // Resolve package
  let pkg: { amount: string; credits: number; label: string };
  let slug: string;

  if (packageId === 'custom' && customAmountUsd) {
    if (!(customAmountUsd >= CUSTOM_USD_MIN && customAmountUsd <= CUSTOM_USD_MAX))
      return err(`Số tiền tùy chỉnh phải từ $${CUSTOM_USD_MIN} đến $${CUSTOM_USD_MAX}`, 400);
    const cents = Math.round(customAmountUsd * 100);
    // Đơn giá suy từ bậc gói USD (xem quoteCustomUsd) — CÙNG hàm lượt chốt đơn
    // dùng lại trên số tiền THẬT của đơn, nên số Lượng hứa = số Lượng cộng.
    const { credits } = await quoteCustomUsd(cents / 100);
    if (credits <= 0) return err('Không quy đổi được số Lượng cho số tiền này', 500);
    pkg  = { amount: (cents / 100).toFixed(2), credits, label: `Nap Tuy Chinh – ${credits} Luong` };
    // Slug vẫn bắt đầu bằng `topup-` (luật slug thanh toán); `custom-usd-` tách
    // khỏi kiểu cũ `custom-<N>k` để lượt chốt biết quy đổi theo tiền nào.
    slug = `topup-custom-usd-${cents}`;
  } else if (packageId === 'custom') {
    if (!customAmountVnd || customAmountVnd < 50_000 || customAmountVnd > 5_000_000)
      return err('Số tiền tùy chỉnh phải từ 50.000đ đến 5.000.000đ', 400);
    // Đơn giá suy từ bậc gói (xem quoteCustomVnd) — KHÔNG chia cứng nữa.
    const { credits } = await quoteCustomVnd(customAmountVnd);
    if (credits <= 0) return err('Không quy đổi được số Lượng cho số tiền này', 500);
    // PayPal cần USD: convert VND → USD ở rate VND_PER_USD
    const usdAmount = Math.round((customAmountVnd / VND_PER_USD) * 100) / 100;
    pkg  = { amount: usdAmount.toFixed(2), credits, label: `Nap Tuy Chinh – ${credits} Luong` };
    slug = `topup-custom-${Math.round(customAmountVnd / 1000)}k`;
  } else {
    const pkgs  = await getPackages();
    const found = pkgs[packageId];
    if (!found) return err(`packageId không hợp lệ. Dùng: ${Object.keys(pkgs).join(', ')} hoặc "custom"`, 400);
    pkg  = { amount: found.amountUsd, credits: found.credits, label: `${found.label} – ${found.credits} Luong` };
    slug = `topup-${packageId}`;
  }
  try {
    const ppToken = await getPayPalToken();
    const orderRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        'Authorization':     `Bearer ${ppToken}`,
        'Content-Type':      'application/json',
        'PayPal-Request-Id': `tuvi-topup-${packageId}-${userId.slice(0, 8)}-${Date.now()}`,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: slug,
          description:  `Tử Vi Minh Bảo – Nạp ${pkg.credits} Credits`,
          amount: { currency_code: PAYPAL_CURRENCY, value: pkg.amount },
          custom_id: `${slug}|${userId}`,
        }],
        application_context: {
          brand_name:   'Tu Vi Minh Bao',
          // KHÔNG ép `locale` nữa (từng là 'vi-VN'): khách Nhật/Hàn/Đài nhận
          // trang PayPal theo ngôn ngữ trình duyệt của chính họ.
          landing_page: landingPage,
          user_action:  'PAY_NOW',
          return_url: `${SITE_URL}${locPrefix}/payment-success.html?slug=${encodeURIComponent(slug)}&userId=${encodeURIComponent(userId)}`,
          cancel_url:  `${SITE_URL}${locPrefix}/topup.html?payment=cancelled`,
        },
      }),
    });
    if (!orderRes.ok) {
      // Cùng lý do như ở bước capture (lib/billing/paypal.ts): `message` của
      // PayPal là câu chung chung, lý do thật ở `details[0].issue` + `debug_id`.
      const e = await orderRes.json().catch(() => ({}) as Record<string, any>);
      console.error('[paypal] tạo đơn thất bại', 'HTTP', orderRes.status, JSON.stringify(e));
      // Mã lỗi ở lại log; khách nhận câu nói rõ phải làm gì tiếp.
      throw new Error(humanIssueMessage(e.details?.[0]?.issue || ''));
    }
    const order = await orderRes.json();
    const approvalUrl = order.links?.find((l: { rel: string }) => l.rel === 'approve')?.href;
    if (!approvalUrl) throw new Error('No approval URL');
    return ok({ orderId: order.id, approvalUrl });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: capture ─────────────────────────────────────────────
// Toàn bộ việc chốt đơn nằm ở `settlePayPalTopup` (lib/billing/paypal) — CÙNG
// một cửa mà webhook đi qua. Route này chỉ còn là lớp vỏ HTTP: nhận gợi ý
// slug/userId từ trình duyệt rồi trả về đúng hình dạng mà `payment-success.html`
// đang đọc (`success` · `credits` · `balance`).
async function handleCapture(body: Record<string, unknown>): Promise<Response> {
  const orderId = String(body.orderId || '');
  const slug    = String(body.slug    || '');
  if (!orderId || !slug) return err('Missing orderId or slug', 400);

  try {
    const out = await settlePayPalTopup(orderId, {
      slug,
      userId: String(body.userId || '') || undefined,
    });
    if (!out.ok) return err(out.error, out.status);
    // `credited=false` nghĩa là webhook (hoặc một tab khác) đã chốt trước —
    // với người vừa trả tiền thì đó vẫn là THÀNH CÔNG, không phải lỗi. Khác
    // nhánh `already_completed` cũ ở chỗ nay trả kèm số dư thật, nên trang cảm
    // ơn không còn hiện "Số dư hiện tại: 0".
    return ok({
      success: true,
      credits: out.credits,
      balance: out.balance,
      amountVnd: out.amountVnd,
      ...(out.credited ? {} : { status: 'already_completed' }),
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── Combo (Đợt 4 phần 2, 2026-09): mua gộp nhiều tool trong MỘT lượt trừ.
// Giá đọc như tool thường (tool_pricing.credits, qua getToolPrice) — combo
// KHÔNG có logic giá riêng, chỉ khác ở chỗ MỞ KHOÁ nhiều slug cùng lúc.
// Whitelist CỨNG, không suy từ tên: thêm combo mới phải sửa ở đây, tránh
// một `product` lạ bị hiểu nhầm là combo rồi mở khoá bậy.
const COMBO_MEMBERS: Record<string, string[]> = {
  'combo-laso-tubinh': ['laso', 'tu-binh'],
  'combo-tron-bo': ['laso', 'tu-binh', 'chu-trinh-cuoc-doi', 'van-han-nam'],
};
// use_laso/use_tubinh — PHẢI khớp đúng TOOL_TYPE mỗi tool tự khai (xem
// tuvi-paywall.js TOOL_TYPE và app-chu-trinh-cuoc-doi.html/app-van-han-nam.html
// khai tay) — sai một chữ là dòng log ghi type khác tool thật, chỉ ảnh hưởng
// thống kê/lịch sử hiển thị, KHÔNG ảnh hưởng quyền truy cập (đó là theo slug).
const COMBO_MEMBER_TYPE: Record<string, string> = {
  'laso': 'use_laso',
  'tu-binh': 'use_tubinh',
  'chu-trinh-cuoc-doi': 'use_chu_trinh_cuoc_doi',
  'van-han-nam': 'use_van_han_nam',
};

// ── POST: deduct ──────────────────────────────────────────────
async function handleDeduct(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const authHeader = request.headers.get('Authorization') || '';
  const userToken  = authHeader.replace('Bearer ', '').trim();
  if (!userToken) return err('Missing Authorization token', 401);

  const clientAmount = parseInt(String(body.amount || '0'));
  const toolType     = String(body.toolType    || '');
  const product      = String(body.product     || ''); // tool_id để tra giá server-side
  const slug         = String(body.slug        || '');
  const description  = String(body.description || toolType);
  // Mua MỘT PHẦN của tool chia nhỏ (vd laso: 1/13 phần thay vì trọn bó) —
  // `part` VẮNG MẶT giữ NGUYÊN hành vi mua-trọn cũ, không đổi gì.
  const partNum      = body.part != null ? parseInt(String(body.part), 10) : null;
  const comboMembers = COMBO_MEMBERS[product] || null;

  if (!toolType) return err('Missing toolType', 400);

  // Công tắc tổng llm.runtime (lib/llm/runtime.ts): tool dùng model mà công tắc tắt ⇒ từ chối TRƯỚC khi trừ ví.
  // Đây là chốt tiền thật — route tool chạy SAU khi client đã trừ Lượng ở đây, chặn ở route là quá muộn.
  // ⚠️ `getToolPrice` rơi về giá client khi tool `enabled=false`, nên tắt dòng tool_pricing KHÔNG thay được chốt này.
  if (await llmToolBlocked(product, ...(comboMembers || []))) return llmDisabledResponse();

  // Combo: cần ĐỦ slug thật của TỪNG tool thành viên (client tự tính bằng
  // đúng công thức của trang tool đó — server không đoán/tái tạo). Thiếu một
  // slug thì từ chối THẲNG, không mở khoá thiếu.
  let comboSlugs: Record<string, string> | null = null;
  if (comboMembers) {
    const raw = (body.slugs && typeof body.slugs === 'object' ? body.slugs : {}) as Record<string, unknown>;
    comboSlugs = {};
    for (const m of comboMembers) {
      const s = typeof raw[m] === 'string' ? String(raw[m]).trim() : '';
      if (!s) return err(`Thiếu slug cho tool "${m}" trong combo.`, 400);
      comboSlugs[m] = s;
    }
  }

  let amount: number;
  if (product && partNum != null && partNum > 0) {
    // Giá PHẦN LẺ do server quyết theo `tool_pricing.credits_per_part` — tool
    // không hỗ trợ chia phần thì từ chối THẲNG, KHÔNG rơi về tin `amount`
    // client gửi (đó là đường dành riêng cho tool CHƯA có trong bảng giá,
    // một tình huống khác hẳn "tool có giá nhưng không bán lẻ").
    const parts = await getToolParts(product);
    if (!parts) return err('Tool này không bán theo phần.', 400);
    if (partNum > parts.parts) return err('Phần không hợp lệ.', 400);
    amount = parts.creditsPerPart;
  } else {
    // GIÁ THẬT do server quyết theo tool_pricing (KHÔNG tin amount client gửi).
    // Tool không có trong bảng / bị tắt → fallback amount client (tương thích ngược).
    const serverPrice = product ? await getToolPrice(product) : null;
    amount = serverPrice != null ? serverPrice : clientAmount;
    if (amount < 0 || (serverPrice == null && (!clientAmount || clientAmount <= 0)))
      return err('Invalid amount', 400);
  }

  if (process.env.PAYWALL_DISABLED === 'true') {
    return ok({ success: true, balance: 99999, _dev: 'paywall_disabled' });
  }

  try {
    const user = await getUserFromToken(userToken);
    if (!user) return err('Invalid or expired token', 401);

    // Giá server = 0 (tool miễn phí) → cho qua, không trừ.
    if (amount === 0) return ok({ success: true, balance: await getBalance(user.id), free: true });

    if (slug) {
      const already = await hasSlugAccess(user.id, slug);
      if (already) return ok({ success: true, alreadyPaid: true });
    }
    // Combo: đã trả cho ĐỦ mọi slug thành viên rồi (mua rời trước, hoặc mua
    // combo này rồi bấm lại) → không trừ lần hai. Trả `alreadyPaid` giống
    // đường tool đơn — client tự biết mở khoá cả 2/4 trang.
    if (comboSlugs) {
      const owned = await Promise.all(
        comboMembers!.map((m) => hasSlugAccess(user.id, comboSlugs![m])),
      );
      if (owned.every(Boolean)) return ok({ success: true, alreadyPaid: true });
    }

    // ── CẦU DAO NGÂN SÁCH ẢNH FREE (V2.2) ──
    // Chặn ở ĐÂY, trước `deduct_credits`: đây là điểm cuối cùng còn chặn được
    // mà chưa đụng vào ví ai. Chặn ở route tool thì đã trừ Lượng rồi — người
    // dùng mất Lượng để đổi lấy một lời từ chối.
    // Chỉ chạm tới người tiêu Lượng QUÀ TẶNG; ai đã nạp không bao giờ bị chặn.
    if (product) {
      const gate = await freeGenGate(user.id, product);
      if (!gate.allowed) {
        return ok({ success: false, capReached: true, message: FREE_GEN_CAP_MESSAGE,
          balance: await getBalance(user.id) });
      }
    }

    // ── VÍ ƯU ĐÃI: tự áp voucher lợi nhất, KHÔNG cần client chọn tay ──
    // Chỉ áp khi có `product` (tool_id thật) — giống điều kiện `freeGenGate`
    // ở trên. Giảm giá không bao giờ làm khách trả NHIỀU hơn `amount` gốc.
    let voucherPick: ReturnType<typeof pickBestVoucher> = null;
    if (product) {
      try {
        const vouchers = await voucherListActive(user.id);
        voucherPick = pickBestVoucher(vouchers, product, amount);
      } catch {
        // best-effort — lỗi đọc voucher thì tính giá gốc, không chặn mua
      }
    }
    const chargeAmount = voucherPick ? amount - voucherPick.discount : amount;

    let newBal: number;
    try {
      newBal = await rpc('deduct_credits', { p_user_id: user.id, p_amount: chargeAmount });
    } catch (e: unknown) {
      if ((e as Error).message?.includes('insufficient_balance')) {
        return ok({ success: false, insufficientBalance: true, balance: await getBalance(user.id) });
      }
      throw e;
    }

    if (comboSlugs) {
      // Một lượt trừ (`chargeAmount`), NHIỀU dòng sổ — mỗi dòng khớp ĐÚNG slug
      // thật của một tool thành viên để `hasSlugAccess` của TRANG TOOL ĐÓ
      // (không đổi gì ở 2 trang) nhận ra "đã trả tiền". Chia đều chargeAmount
      // cho N thành viên (dư đưa vào các thành viên ĐẦU) — chỉ để SỔ giải
      // thích được tổng tiền, không ảnh hưởng quyền truy cập (đó là theo slug,
      // không theo amount).
      const n = comboMembers!.length;
      const base = Math.floor(chargeAmount / n);
      const extra = chargeAmount - base * n;
      await Promise.all(
        comboMembers!.map((m, i) =>
          logTransaction({
            userId: user.id,
            amount: -(base + (i < extra ? 1 : 0)),
            type: COMBO_MEMBER_TYPE[m] || `use_${m.replace(/-/g, '_')}`,
            description: `${description} — mở khoá ${m}`,
            slug: comboSlugs![m],
          }),
        ),
      );
      for (const m of comboMembers!) {
        recordUserReport({ userId: user.id, toolId: m, reportKey: comboSlugs[m], slug: comboSlugs[m] });
      }
    } else {
      await logTransaction({
        userId: user.id,
        amount: -chargeAmount,
        type: toolType,
        description: voucherPick
          ? `${description} [voucher ${voucherPick.voucher.voucherId} -${voucherPick.discount}L]`
          : description,
        slug: slug || undefined,
      });

      // Tab "Tủ Báo Cáo": chỉ 4 tool này build slug TẤT ĐỊNH từ lá số (không có
      // Date.now()) nên slug tái dùng được làm report_key — coi
      // _patches/migration-user-reports.sql. Các tool khác dùng slug có
      // Date.now(), không phản ánh "cùng một report" giữa các lượt mua nên CỐ Ý
      // không ghi ở đây.
      if (slug && (product === 'laso' || product === 'tu-binh' || product === 'chu-trinh-cuoc-doi' || product === 'van-han-nam')) {
        recordUserReport({ userId: user.id, toolId: product, reportKey: slug, slug });
      }
    }

    // Tiêu voucher SAU khi đã trừ tiền thành công — CỐ Ý, không đảo thứ tự.
    // Nếu bước này thất bại (đua 2 tab cùng bấm cùng lúc, hiếm), khách ĐÃ trả
    // đúng giá đã giảm rồi và không bị hoàn tác: thà "hào phóng nhầm" một lần
    // còn hơn thu đủ giá gốc mà vẫn đốt mất voucher hợp lệ của họ.
    if (voucherPick) {
      try {
        const r = await voucherConsume(user.id, voucherPick.voucher.userVoucherId, amount, slug || product);
        if (!r.ok) {
          console.error('[voucher_consume] không tiêu được sau khi đã trừ giá giảm:', r.reason, voucherPick.voucher.voucherId, user.id);
        }
      } catch (e: unknown) {
        console.error('[voucher_consume] lỗi:', (e as Error).message);
      }
    }

    // Quà kèm: mọi lượt mua tool THÀNH CÔNG tặng thêm lượt rail (dùng CHUNG
    // cơ chế "lượt rail tặng" đã có, xem ghi chú ở viral-budget.ts) — biến
    // rail thành đặc quyền đi kèm sản phẩm thật thay vì bán lẻ đơn thuần.
    // Fire-and-forget SAU khi đã trả lời client: không được để một RPC phụ
    // trễ hay lỗi làm chậm/hỏng phản hồi thanh toán chính.
    void railBonusTurnsPerPurchase().then((n) => railFreeGrant(user.id, n)).catch(() => {});

    return ok({
      success: true,
      balance: newBal,
      ...(voucherPick ? { voucherApplied: { id: voucherPick.voucher.voucherId, discount: voucherPick.discount } } : {}),
    });

  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin grant credits ────────────────────────────────
// Headers: Authorization: Bearer <admin_token>
// Body: { targetEmail?, targetUserId?, amount, description? }
async function handleAdminGrant(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const amount      = parseInt(String(body.amount || '0'));
  const targetEmail = String(body.targetEmail || '');
  const targetId    = String(body.targetUserId || '');
  const description = String(body.description || 'Admin grant');

  if (!amount || amount <= 0) return err('Invalid amount', 400);
  if (!targetEmail && !targetId) return err('Need targetEmail or targetUserId', 400);

  try {
    // Resolve userId from email if needed
    let userId = targetId;
    if (!userId && targetEmail) {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(targetEmail)}`, { cache: 'no-store',
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      if (!r.ok) return err('User not found', 404);
      const data = await r.json();
      userId = data.users?.[0]?.id || '';
      if (!userId) return err(`No user found with email: ${targetEmail}`, 404);
    }

    const newBal = await rpc('add_credits', { p_user_id: userId, p_amount: amount });
    await logTransaction({ userId, amount, type: 'admin_grant', description });
    return ok({ success: true, balance: newBal, userId });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin set config (app_config upsert) ────────────────
// Body: { key, value, note? }   value = JSON (số / mảng / chuỗi) → cột jsonb.
async function handleAdminSetConfig(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const key = String(body.key || '').trim();
  if (!key) return err('Missing key', 400);
  if (!('value' in body)) return err('Missing value', 400);

  const row: Record<string, unknown> = { key, value: body.value };
  if (body.note != null) row.note = String(body.note);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/app_config`, {
      method: 'POST',
      headers: { ...SB_HEADERS, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(await res.text());
    return ok({ success: true });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin save credit package (upsert) ──────────────────
async function handleAdminSavePackage(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const packageId = String(body.package_id || body.packageId || '').trim();
  if (!packageId) return err('Missing package_id', 400);

  const row: Record<string, unknown> = { package_id: packageId, updated_at: new Date().toISOString() };
  if (body.credits     != null) row.credits     = parseInt(String(body.credits));
  if (body.amount_vnd  != null) row.amount_vnd  = parseInt(String(body.amount_vnd));
  if (body.amount_usd  != null) row.amount_usd  = Number(body.amount_usd);
  if (body.label       != null) row.label       = String(body.label);
  if (body.enabled     != null) row.enabled     = !!body.enabled;
  if (body.sort_order  != null) row.sort_order  = parseInt(String(body.sort_order));
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/credit_packages`, {
      method: 'POST',
      headers: { ...SB_HEADERS, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(await res.text());
    return ok({ success: true });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin create user ───────────────────────────────────
// Headers: Authorization: Bearer <admin_token>
// Body: { email, password, credits? }
async function handleAdminCreateUser(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const email    = String(body.email    || '').trim().toLowerCase();
  const password = String(body.password || '').trim();
  const credits  = parseInt(String(body.credits || '0'));

  if (!email || !password) return err('Need email and password', 400);
  if (password.length < 10) return err('Password min 10 chars (Supabase Auth)', 400);

  try {
    // Create user via Supabase Admin API
    const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    if (!createRes.ok) {
      const e = await createRes.json();
      throw new Error(e.message || e.msg || 'Create user failed');
    }
    const newUser = await createRes.json();
    const userId = newUser.id;

    // Grant initial credits if specified
    let balance = 0;
    if (credits > 0) {
      balance = await rpc('add_credits', { p_user_id: userId, p_amount: credits });
      await logTransaction({ userId, amount: credits, type: 'admin_grant', description: 'Khởi tạo credits khi tạo account' });
    }

    return ok({ success: true, userId, email, balance });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin list users (all auth users + balances) ────────
async function handleAdminUsers(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const perPage = 100;
    const MAX_PAGES = 100; // trần an toàn 10k user (tránh vòng lặp vô hạn)

    // Lấy TOÀN BỘ auth user (loop qua các trang tới khi hết) — bỏ trần 100 cũ.
    const authUsers: any[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const authRes = await fetch(
        `${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
        { cache: 'no-store', headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` } }
      );
      if (!authRes.ok) throw new Error(`Auth API failed: ${authRes.status}`);
      const authData = await authRes.json();
      const batch = authData.users || [];
      authUsers.push(...batch);
      if (batch.length < perPage) break; // trang cuối
    }

    // Fetch all credit balances
    const credRes = await fetch(
      `${SUPABASE_URL}/rest/v1/user_credits?select=user_id,balance`,
      { cache: 'no-store', headers: SB_HEADERS }
    );
    const credits: { user_id: string; balance: number }[] = credRes.ok ? await credRes.json() : [];
    const creditMap: Record<string, number> = {};
    credits.forEach((c) => { creditMap[c.user_id] = c.balance; });

    // Số lượt DÙNG TOOL trả phí = giao dịch trừ Lượng (amount < 0). Loại topup/
    // signup_bonus/admin_grant (đều amount > 0) → không còn thổi phồng như cũ.
    const spendRes = await fetch(
      `${SUPABASE_URL}/rest/v1/credit_transactions?select=user_id&amount=lt.0`,
      { cache: 'no-store', headers: SB_HEADERS }
    );
    const spends: { user_id: string }[] = spendRes.ok ? await spendRes.json() : [];
    const useCount: Record<string, number> = {};
    spends.forEach((t) => { useCount[t.user_id] = (useCount[t.user_id] || 0) + 1; });

    // Merge
    const users = authUsers.map((u: any) => ({
      id:           u.id,
      email:        u.email,
      name:         u.user_metadata?.full_name || u.user_metadata?.name || '',
      provider:     u.app_metadata?.provider || 'email',
      created_at:   u.created_at,
      last_sign_in: u.last_sign_in_at,
      balance:      creditMap[u.id] ?? 0,
      tool_uses:    useCount[u.id] || 0,
      confirmed:    !!u.email_confirmed_at,
    }));

    return ok({ users, total: users.length });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: create-bank (payOS) ────────────────────────────────
async function handleCreateBank(body: Record<string, unknown>): Promise<Response> {
  const packageId = String(body.packageId || '');
  const userId    = String(body.userId    || '');
  if (!userId) return err('Missing userId', 400);

  let amountVND: number;
  let credits: number;
  let label: string;

  if (packageId === 'custom') {
    // Frontend gửi customAmountVnd (VND), backward-compat customAmount (USD)
    const customAmountVnd = Number(body.customAmountVnd || 0);
    const customAmountUsd = Number(body.customAmount    || 0);
    if (customAmountVnd) {
      if (customAmountVnd < 50_000 || customAmountVnd > 5_000_000)
        return err('Custom amount must be 50.000đ – 5.000.000đ', 400);
      amountVND = customAmountVnd;
      credits   = (await quoteCustomVnd(customAmountVnd)).credits;  // đơn giá theo bậc gói
    } else {
      // Legacy USD path
      if (customAmountUsd < 5 || customAmountUsd > 500) return err('Custom amount must be 5-500 USD', 400);
      amountVND = Math.round(customAmountUsd * 25_000);
      credits   = (await quoteCustomVnd(amountVND)).credits;
    }
    if (credits <= 0) return err('Không quy đổi được số Lượng cho số tiền này', 500);
    label = `Nap ${credits} Luong`;
  } else {
    const pkgs  = await getPackages();
    const found = pkgs[packageId];
    if (!found) return err(`Invalid packageId. Use: ${Object.keys(pkgs).join(', ')}`, 400);
    amountVND = found.amountVnd;
    credits   = found.credits;
    label     = `${found.label} – ${found.credits} Luong`;
  }

  try {
    // Tạo đơn + ghi bank_orders: nguồn chung với kênh chat (lib/billing/payos-order).
    const o = await createPayOSOrder({ userId, packageId, amountVND, credits, label });
    // Hộp QR tại chỗ của trang tool (`tuvi-paywall.js`) xin gửi kèm QR vào
    // chat — khách đến từ Messenger/Zalo đọc bản xem trước trong trình duyệt
    // của app chat, lỡ đóng trang thì đơn vẫn nằm trong cuộc trò chuyện.
    // Không có `chat_links` thì hàm tự thôi. Trang /topup.html không gửi cờ này.
    if (body.notifyChat === true) waitUntil(sendPayQrToUserChats(userId, o));
    const bin = o.bin;
    const bankName = BANK_BY_BIN[bin] || null;
    const bankCode = BANK_CODE_BY_BIN[bin] || null;
    if (bin && !bankName) console.warn('[create-bank] BIN chua co trong BANK_BY_BIN:', bin);
    return ok({ orderCode: o.orderCode, checkoutUrl: o.checkoutUrl, accountNumber: o.accountNumber,
      accountName: o.accountName, bin: o.bin, bankName, bankCode, amountVND,
      // Chuỗi VietQR payOS phát ra — client vẽ thành ảnh để khách LƯU rồi quét
      // bằng chính app ngân hàng trên cùng máy (`bank-deeplink.js`).
      qrCode: o.qrCode,
      credits, label, description: o.description });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: create-momo ────────────────────────────────────────
// Cùng khuôn với `handleCreateBank` — chỉ khác cổng. Đứng riêng thay vì gọi
// chung một hàm: hai cổng có tham số ký khác nhau, gộp lại chỉ để tiết kiệm
// vài dòng đổi lại thành một hàm chung phải if/else theo cổng ở giữa, khó đọc
// hơn hai hàm thẳng.
async function handleCreateMomo(body: Record<string, unknown>): Promise<Response> {
  const partnerCode = process.env.MOMO_PARTNER_CODE || '';
  const accessKey   = process.env.MOMO_ACCESS_KEY   || '';
  const secretKey   = process.env.MOMO_SECRET_KEY   || '';
  if (!partnerCode || !accessKey || !secretKey) return err('MoMo chưa được cấu hình', 501);

  const packageId = String(body.packageId || '');
  const userId    = String(body.userId    || '');
  if (!userId) return err('Missing userId', 400);

  let amountVND: number;
  let credits: number;
  let label: string;

  if (packageId === 'custom') {
    const customAmountVnd = Number(body.customAmountVnd || 0);
    if (customAmountVnd < 50_000 || customAmountVnd > 5_000_000)
      return err('Custom amount must be 50.000đ – 5.000.000đ', 400);
    amountVND = customAmountVnd;
    credits   = (await quoteCustomVnd(customAmountVnd)).credits;
    if (credits <= 0) return err('Không quy đổi được số Lượng cho số tiền này', 500);
    label = `Nap ${credits} Luong`;
  } else {
    const pkgs  = await getPackages();
    const found = pkgs[packageId];
    if (!found) return err(`Invalid packageId. Use: ${Object.keys(pkgs).join(', ')}`, 400);
    amountVND = found.amountVnd;
    credits   = found.credits;
    label     = `${found.label} – ${found.credits} Luong`;
  }

  const orderId     = `TVMBMM${Date.now()}`;
  const requestId    = orderId;
  const orderInfo    = 'Nap Luong tuviminhbao.com';
  const redirectUrl  = `${SITE_URL}/topup.html?payment=success&method=momo&orderId=${orderId}`;
  // MoMo gọi IPN NGƯỢC LẠI server này — phải là URL công khai (prod), không
  // gọi được vào preview/dev. Cùng ràng buộc với `PAYPAL_WEBHOOK_ID`/webhook payOS.
  const ipnUrl       = `${SITE_URL}/api/momo-webhook`;
  const requestType  = 'payWithMethod';
  const extraData    = ''; // Không dùng để chốt đơn (xem lib/billing/momo.ts) — để trống là hợp lệ.

  const signature = signMomoCreate(
    { accessKey, amount: amountVND, extraData, ipnUrl, orderId, orderInfo, partnerCode, redirectUrl, requestId, requestType },
    secretKey,
  );

  try {
    const res = await fetch(MOMO_CREATE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partnerCode, partnerName: 'Tử Vi Minh Bảo', storeId: 'TuviMinhBao',
        requestId, amount: amountVND, orderId, orderInfo, redirectUrl, ipnUrl,
        lang: 'vi', extraData, requestType, signature, autoCapture: true, orderGroupId: '',
      }),
    });
    const momoData = await res.json();
    if (Number(momoData.resultCode) !== 0) return err(momoData.message || 'MoMo error');

    await fetch(`${SUPABASE_URL}/rest/v1/momo_orders`, {
      method: 'POST',
      headers: { ...SB_HEADERS, 'Prefer': 'resolution=ignore-duplicates' },
      body: JSON.stringify({
        order_id: orderId, user_id: userId, package_id: packageId,
        amount_vnd: amountVND, credits, label,
        status: 'pending', created_at: new Date().toISOString(),
      }),
    });

    return ok({
      orderId, payUrl: momoData.payUrl || null,
      // `deeplink` mở THẲNG app MoMo (nếu khách đã cài) — đường 1-click thật
      // sự tự điền sẵn số tiền/nội dung, nhưng chỉ chạy khi khách có app MoMo
      // (ví MoMo hoặc thẻ đã liên kết). `payUrl` là trang web MoMo dựng, luôn
      // mở được, tự đề nghị mở app nếu máy có cài.
      deeplink: momoData.deeplink || null,
      qrCodeUrl: momoData.qrCodeUrl || null,
      amountVND, credits, label,
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: momo-status ─────────────────────────────────────────
// Client cần biết CÓ hiện nút MoMo hay không TRƯỚC khi vẽ nút — chưa có
// MOMO_PARTNER_CODE/MOMO_ACCESS_KEY/MOMO_SECRET_KEY (Henry chưa đăng ký xong
// merchant) mà vẫn hiện nút cho khách thật bấm thì ra lỗi "chưa cấu hình"
// giữa lúc khách đang cố trả tiền — tệ hơn không có nút. Chỉ trả CÓ/KHÔNG,
// đúng luật `lib/ops/preflight.ts`: không rò giá trị biến môi trường.
async function handleMomoStatus(): Promise<Response> {
  const configured = !!(process.env.MOMO_PARTNER_CODE && process.env.MOMO_ACCESS_KEY && process.env.MOMO_SECRET_KEY);
  // W5: MoMo là rail VNĐ — ẩn theo cùng cờ với chuyển khoản QR (xem handlePayMethods).
  return ok({ available: configured && (await vndRailsEnabled()) });
}

// ── GET: pay-methods ─────────────────────────────────────────
// W5 (Henry chốt: thu bằng PayPal USD, bỏ VNĐ ở mọi chỗ khách thấy): các rail
// VNĐ (chuyển khoản QR payOS/VietQR · MoMo) ẨN khỏi giao diện bằng cờ
// `app_config['billing.vnd_rails_enabled']` — code giữ nguyên, bật lại bằng
// SQL không cần deploy. Thiếu khoá / đọc hụt ⇒ `false` (ẩn): PayPal luôn còn
// nên ẩn nhầm không chặn ai trả tiền, còn hiện nhầm là lộ giá VNĐ cho khách
// nước ngoài. CHỈ ẩn UI web — route `create-bank`/`create-momo` và kênh chat
// (VietQR trong Zalo/Messenger) không bị chặn ở đây.
async function vndRailsEnabled(): Promise<boolean> {
  return (await getConfigValue<boolean>('billing.vnd_rails_enabled', false)) === true;
}
async function handlePayMethods(): Promise<Response> {
  const bank = await vndRailsEnabled();
  const res = ok({ paypal: true, card: true, bank, customUsdMin: CUSTOM_USD_MIN, customUsdMax: CUSTOM_USD_MAX });
  // Paywall hỏi câu này ở MỌI trang tool lúc nạp — CDN giữ 60s để không biến
  // mỗi lượt xem trang thành một lượt đọc Supabase. Lật cờ thì chậm ≤ 1 phút.
  res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res;
}

// ── GET: check-momo ────────────────────────────────────────────
async function handleCheckMomo(sp: URLSearchParams): Promise<Response> {
  const orderId = sp.get('orderId') || '';
  if (!orderId) return err('Missing orderId', 400);
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/momo_orders?order_id=eq.${encodeURIComponent(orderId)}&select=status,credits,amount_vnd&limit=1`,
    { cache: 'no-store', headers: SB_HEADERS }
  );
  const rows: { status: string; credits: number; amount_vnd: number }[] = res.ok ? await res.json() : [];
  if (!rows.length) return err('Order not found', 404);
  return ok({ paid: rows[0].status === 'paid', credits: rows[0].credits, amountVND: rows[0].amount_vnd });
}

// ── GET: check-bank ───────────────────────────────────────────
async function handleCheckBank(sp: URLSearchParams): Promise<Response> {
  const orderCode = sp.get('orderCode') || '';
  if (!orderCode) return err('Missing orderCode', 400);
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/bank_orders?order_code=eq.${encodeURIComponent(orderCode)}&select=status,credits,amount_vnd&limit=1`,
    { cache: 'no-store', headers: SB_HEADERS }
  );
  const rows: { status: string; credits: number; amount_vnd: number }[] = res.ok ? await res.json() : [];
  if (!rows.length) return err('Order not found', 404);
  return ok({ paid: rows[0].status === 'paid', credits: rows[0].credits, amountVND: rows[0].amount_vnd });
}

// ── Route handlers ────────────────────────────────────────────
// ── Cron & Jobs (Vận Hành) ────────────────────────────────────
// Đọc log cron_runs (admin) + trigger tay 1 job. cron_runs khoá RLS →
// chỉ đọc/ghi qua service key ở đây. Job Vercel tự log qua withCronLog;
// edge (auto-pipeline) log tay trong trigger.
const CRON_SECRET = process.env.CRON_SECRET || '';
// 🔑 SUY TỪ SỔ JOB, không chép tay nữa.
//
// Bản trước là một bảng riêng ở đây, và chú thích của chính nó đã ghi: *"Bảng
// này TRƯỚC ĐÂY cũng chỉ có 5 mục như sổ cũ trong admin.html, nên nút Chạy ngay
// của 5 job mới thêm không hoạt động — cùng một kiểu trôi lệch giữa hai danh
// sách chép tay."* Tức lỗi đã xảy ra một lần, được vá bằng cách CHÉP TAY lại
// cho khớp — rồi trôi tiếp: tới 11/08 sổ khai 20 job có nút, bảng này biết 11,
// nên `yt-drain`/`media-build`/`content-metrics`… bấm ra "Unknown job".
//
// Vá bằng cách chép tay lần thứ ba là hẹn lần trôi thứ ba. Đường dẫn nay nằm
// TRONG sổ (`JobSpec.path`/`edge`), map này chỉ là phép chiếu.
const CRON_TRIGGERS: Record<string, { path?: string; edge?: string }> = Object.fromEntries(
  JOBS.filter((j) => j.path || j.edge).map((j) => [j.key, { path: j.path, edge: j.edge }]),
);

async function handleAdminCronRuns(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);
  try {
    // Trang này là trung tâm VẬN HÀNH của admin (track COO) — trả kèm sức khoẻ
    // tool để panel không phải gọi thêm một vòng API nữa.
    const [r, health24, health7d, alerts, pgcronRuns, recentRuns] = await Promise.all([
      // `cache: 'no-store'` KHÔNG phải tuỳ chọn ở đây: Next nhớ kết quả GET kể
      // cả trong route động, nên panel Vận Hành có thể vẽ lại một bức ảnh cũ
      // của `cron_runs` và nói "mọi job đúng lịch" trong lúc một job đã chết —
      // đúng ca đã đo ngày 30/07 (xem lib/marketing/anomaly-alerts.ts).
      // Đây là log THÔ hiển thị trực tiếp (bảng "Cron & Jobs") — cố ý vẫn lấy
      // top-N TOÀN BẢNG theo thời gian, vì mục đích là "hoạt động gần đây" chứ
      // không phải "đánh giá từng job" (việc đó dùng `recentRuns` bên dưới).
      fetch(
        `${SUPABASE_URL}/rest/v1/cron_runs?select=job_key,source,status,started_at,finished_at,duration_ms,note` +
          `&order=started_at.desc&limit=${CRON_RUNS_LIMIT}`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      // Sức khoẻ tool là THÔNG TIN THÊM: hỏng thì trả mảng rỗng chứ không được
      // làm sập cả trang Cron vốn đã chạy tốt từ trước.
      toolHealth(24),
      toolHealth(24 * 7),
      opsAlerts(),
      // Job pg_cron không ghi cron_runs — xem lib/ops/jobs.ts.
      fetchPgcronRuns(),
      // N dòng gần nhất CHO MỖI job_key — dùng riêng cho `evaluateJobs`, KHÔNG
      // dùng cho bảng log thô ở trên. Top-N TOÀN BẢNG (limit dùng chung phía
      // trên) bị job chạy mỗi 15 phút chiếm hết cửa sổ trong vài ngày, đẩy job
      // TUẦN ra ngoài và làm `evaluateJobs` phán sai "CHƯA HỀ chạy".
      fetchRecentCronRuns(),
    ]);
    const runs = r.ok ? await r.json() : [];
    const reconcile = await rpcSafe('payment_reconcile', { p_days: 30 });
    return ok({
      runs,
      toolHealth24: health24,
      toolHealth7d: health7d,
      opsAlerts: alerts,
      reconcile,
      // S4: sổ job giờ ở SERVER (lib/ops/jobs.ts) — sổ hardcode cũ trong
      // admin.html đã trôi khỏi thực tế (khai 5 job trong khi có 9).
      // Đánh giá job dùng `recentRuns` (N dòng/job_key) + pg_cron, KHÔNG dùng
      // `runs` (log thô top-N toàn bảng) — xem chú thích ở Promise.all trên.
      jobs: evaluateJobs([...recentRuns, ...pgcronRuns], await syncJobFirstSeen()),
      env: checkEnv(),
      digest: await latestOpsDigest(),
      // S6: rà bảo mật. `rpcSafe` để panel không sập nếu RPC chưa được áp.
      security: await rpcSafe('security_audit', {}),
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

/**
 * Cảnh báo vận hành 48h gần nhất (events.event_type='ops_alert', do cron
 * anomaly-alerts ghi). Panel hiện chúng ngay cả khi Telegram chưa cấu hình —
 * trang admin là mặt bằng giám sát chính, Telegram chỉ là đường đẩy thêm.
 */
async function opsAlerts(): Promise<unknown[]> {
  try {
    const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/events?event_type=eq.ops_alert&ts=gte.${encodeURIComponent(since)}` +
        `&select=ts,meta&order=ts.desc&limit=50`,
      // no-store: cảnh báo mới bắn 5 phút trước phải hiện ra ngay, không đợi
      // cache hết hạn — cùng lý do với cron_runs ở trên.
      { headers: SB_HEADERS, cache: 'no-store' },
    );
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

/** Bản Digest Vận Hành gần nhất (S5) — hiện trên panel kể cả khi chưa đẩy được. */
async function latestOpsDigest(): Promise<unknown | null> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/events?event_type=eq.ops_digest&select=ts,meta&order=ts.desc&limit=1`,
      { headers: SB_HEADERS, cache: 'no-store' },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as unknown[];
    return rows[0] || null;
  } catch {
    return null;
  }
}

/** Gọi một RPC trả bảng — best-effort, lỗi trả mảng rỗng (panel phụ không được
 *  làm sập trang Cron vốn đã chạy tốt từ trước). */
async function rpcSafe(fn: string, params: Record<string, unknown>): Promise<unknown[]> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: SB_HEADERS,
      body: JSON.stringify(params),
    });
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

const toolHealth = (hours: number) => rpcSafe('tool_health', { p_hours: hours });

async function handleAdminCronTrigger(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);
  const job = String(body.job || '');
  const t = CRON_TRIGGERS[job];
  if (!t) return err('Unknown job', 400);

  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  try {
    let res: Response;
    if (t.path) {
      // Job Vercel: gọi chính endpoint prod với CRON_SECRET → tự log qua withCronLog.
      res = await fetch(`${SITE_URL}${t.path}`, { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
    } else {
      // Edge fn (Supabase): gọi thẳng, log tay bên dưới.
      res = await fetch(`${SUPABASE_URL}/functions/v1/${t.edge}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-cron-secret': CRON_SECRET, Authorization: `Bearer ${SUPABASE_KEY}` },
        body: '{}',
      });
    }
    const data = await res.json().catch(() => ({}));
    if (t.edge) {
      await logCronRun({ job_key: job, source: 'edge', status: res.ok ? 'ok' : 'error', started_at: startedAt, finished_at: new Date().toISOString(), duration_ms: Date.now() - t0, note: 'manual · ' + (res.ok ? 'ok' : `HTTP ${res.status}`) });
    }
    return ok({ triggered: job, httpStatus: res.status, result: data });
  } catch (e: unknown) {
    if (t.edge) await logCronRun({ job_key: job, source: 'edge', status: 'error', started_at: startedAt, duration_ms: Date.now() - t0, note: 'manual · ' + String(e) });
    return err((e as Error).message);
  }
}

// ── GET: admin-channels (trạng thái kênh chat + push, Command Center S4) ──
// Đọc trực tiếp bảng generic chat_* (nguồn thật hiện tại — telegram_* cũ đã
// "mồ côi" từ migration-channels-multiplatform).
const CHANNEL_PLATFORMS = ['telegram', 'messenger', 'whatsapp', 'zalo-oa'] as const;

async function countExact(path: string): Promise<number> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { cache: 'no-store',
      headers: { ...SB_HEADERS, Prefer: 'count=exact' },
    });
    return parseInt(res.headers.get('content-range')?.split('/')[1] || '0', 10);
  } catch { return 0; }
}

async function handleAdminChannels(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  try {
    const [sessionsRes, linksRes, usageRes, webPush, nativeTotal, nativeEnabled] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/chat_sessions?select=platform,chat_id,updated_at&limit=5000`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/chat_links?select=platform&limit=5000`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/chat_usage?select=platform,count,day&day=gte.${sevenDaysAgo}&limit=5000`, { cache: 'no-store', headers: SB_HEADERS }),
      countExact('push_subscriptions?select=id&limit=1'),
      countExact('push_tokens?select=token&limit=1'),
      countExact('push_tokens?select=token&enabled=eq.true&limit=1'),
    ]);
    const sessions = sessionsRes.ok ? await sessionsRes.json() : [];
    const links = linksRes.ok ? await linksRes.json() : [];
    const usage = usageRes.ok ? await usageRes.json() : [];

    type ChannelStat = { platform: string; configured: boolean; users: number; linked: number; msgs7d: number; lastActive: string | null };
    const channels: ChannelStat[] = CHANNEL_PLATFORMS.map((p) => {
      const rows = (sessions as { platform: string; chat_id: string; updated_at: string }[]).filter((r) => r.platform === p);
      const linked = (links as { platform: string }[]).filter((r) => r.platform === p).length;
      const msgs7d = (usage as { platform: string; count: number }[]).filter((r) => r.platform === p).reduce((s, r) => s + (r.count || 0), 0);
      const lastActive = rows.reduce<string | null>((max, r) => (!max || r.updated_at > max ? r.updated_at : max), null);
      const configured = p === 'telegram' ? !!process.env.TELEGRAM_BOT_TOKEN
        : p === 'messenger' ? !!process.env.MESSENGER_PAGE_ACCESS_TOKEN
        : p === 'zalo-oa' ? zaloConfigured()
        : !!(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TOKEN);
      return { platform: p, configured, users: rows.length, linked, msgs7d, lastActive };
    });

    return ok({
      channels,
      push: { webSubscriptions: webPush, nativeTokensTotal: nativeTotal, nativeTokensEnabled: nativeEnabled },
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-channel-broadcast (gửi tin thủ công tới toàn bộ user 1 kênh) ──
// Hiện chỉ hỗ trợ Telegram (Bot API gửi tự do). Messenger/WhatsApp cần
// template đã duyệt / trong cửa sổ 24h theo policy Meta → chưa làm.
async function handleAdminChannelBroadcast(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const platform = String(body.platform || '');
  const text = String(body.text || '').trim();
  if (!text) return err('Thiếu nội dung', 400);
  if (platform === 'email') return handleAdminChannelBroadcastEmail(admin, body, text);
  if (platform !== 'telegram') return err('Kênh này chưa hỗ trợ gửi broadcast', 400);
  if (!process.env.TELEGRAM_BOT_TOKEN) return err('Chưa cấu hình TELEGRAM_BOT_TOKEN', 400);

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/chat_sessions?platform=eq.telegram&select=chat_id&limit=5000`, { cache: 'no-store', headers: SB_HEADERS });
    const rows: { chat_id: string }[] = res.ok ? await res.json() : [];
    const chatIds = Array.from(new Set(rows.map((r) => r.chat_id)));

    let sentCount = 0, failed = 0;
    const BATCH = 20;
    for (let i = 0; i < chatIds.length; i += BATCH) {
      const batch = chatIds.slice(i, i + BATCH);
      const results = await Promise.allSettled(batch.map((id) => tgSendMessage(id, text)));
      for (const r of results) { if (r.status === 'fulfilled') sentCount++; else failed++; }
    }
    return ok({ targeted: chatIds.length, sent: sentCount, failed });
  } catch (e: unknown) { return err((e as Error).message); }
}

// Email chỉ NẠP hàng đợi ở đây — cron `email-broadcast-drain` mới thực gửi
// (xem lý do tách ở đầu _patches/migration-email-broadcast-queue.sql: route
// này có maxDuration=30s, không đủ cho hàng nghìn người trong một request).
async function handleAdminChannelBroadcastEmail(admin: { email: string }, body: Record<string, unknown>, text: string): Promise<Response> {
  const subject = String(body.subject || '').trim() || 'Thông báo từ Tử Vi Minh Bảo';
  const html = text.includes('<') ? text : `<p style="font-size:14px;color:#333;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</p>`;

  try {
    const perPage = 100;
    const MAX_PAGES = 100; // trần an toàn 10k user, cùng mốc handleAdminUsers
    const recipients: { email: string; user_id: string }[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const authRes = await fetch(
        `${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
        { cache: 'no-store', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
      );
      if (!authRes.ok) throw new Error(`Auth API failed: ${authRes.status}`);
      const batch = (await authRes.json()).users || [];
      for (const u of batch) if (u.email) recipients.push({ email: u.email, user_id: u.id });
      if (batch.length < perPage) break;
    }
    if (!recipients.length) return err('Không có user nào để gửi', 400);

    const insRes = await fetch(`${SUPABASE_URL}/rest/v1/email_broadcast_queue`, {
      method: 'POST',
      headers: { ...SB_HEADERS, Prefer: 'return=representation' },
      body: JSON.stringify({ subject, html, created_by: admin.email, recipients, total: recipients.length }),
    });
    if (!insRes.ok) throw new Error(await insRes.text());
    const [row] = await insRes.json();
    return ok({ queued: recipients.length, queueId: row?.id });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-nudge-user (M0.4, track Marketing Autopilot — nhắc 1 user sắp
// rời bỏ). Thao tác TAY, không tự động/cron: admin chọn user từ bảng "Sắp Rời
// Bỏ" (dashboard_at_risk), soạn/sửa nội dung ở client trước khi bấm gửi — nội
// dung không cố định cứng ở server, admin duyệt mỗi lần. Cooldown 24h/user
// (đọc lại events event_type=retention_nudge) né spam nếu bấm nhầm/lặp. ──
async function handleAdminNudgeUser(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const userId = String(body.userId || '').trim();
  const channel = String(body.channel || '').trim();
  const text = String(body.text || '').trim();
  if (!userId) return err('Thiếu userId', 400);
  if (channel !== 'telegram' && channel !== 'push') return err('Kênh không hợp lệ', 400);
  if (!text) return err('Thiếu nội dung', 400);

  try {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const cooldownRes = await fetch(
      `${SUPABASE_URL}/rest/v1/events?user_id=eq.${userId}&event_type=eq.retention_nudge&ts=gte.${since}&select=id&limit=1`,
      { cache: 'no-store', headers: SB_HEADERS },
    );
    const cooldownRows: unknown[] = cooldownRes.ok ? await cooldownRes.json() : [];
    if (cooldownRows.length) return err('Đã nhắc user này trong 24h qua — đợi thêm để tránh spam', 429);

    if (channel === 'telegram') {
      if (!process.env.TELEGRAM_BOT_TOKEN) return err('Chưa cấu hình TELEGRAM_BOT_TOKEN', 400);
      const linkRes = await fetch(
        `${SUPABASE_URL}/rest/v1/chat_links?platform=eq.telegram&user_id=eq.${userId}&select=external_id&limit=1`,
        { cache: 'no-store', headers: SB_HEADERS },
      );
      const linkRows: { external_id: string }[] = linkRes.ok ? await linkRes.json() : [];
      if (!linkRows.length) return err('User chưa liên kết Telegram', 400);
      await tgSendMessage(linkRows[0].external_id, text);
    } else {
      const FIREBASE_SA = process.env.FIREBASE_SERVICE_ACCOUNT || '';
      if (!FIREBASE_SA) return err('Chưa cấu hình FIREBASE_SERVICE_ACCOUNT', 400);
      const tokRes = await fetch(
        `${SUPABASE_URL}/rest/v1/push_tokens?user_id=eq.${userId}&enabled=eq.true&select=token`,
        { cache: 'no-store', headers: SB_HEADERS },
      );
      const tokRows: { token: string }[] = tokRes.ok ? await tokRes.json() : [];
      if (!tokRows.length) return err('User chưa có thiết bị đăng ký nhận Push', 400);
      const sa = parseFirebaseServiceAccount(FIREBASE_SA);
      const result = await sendFcmPush(sa, tokRows.map((r) => r.token), 'Tử Vi Minh Bảo', text, { url: '/app', kind: 'retention' });
      if (result.dead.length) {
        await fetch(`${SUPABASE_URL}/rest/v1/push_tokens?token=in.(${result.dead.map((t) => `"${t}"`).join(',')})`, {
          method: 'PATCH', headers: SB_HEADERS, body: JSON.stringify({ enabled: false }),
        });
      }
      if (!result.sent) return err('Gửi Push thất bại (thiết bị có thể đã gỡ app)', 500);
    }

    await fetch(`${SUPABASE_URL}/rest/v1/events`, {
      method: 'POST',
      headers: { ...SB_HEADERS, Prefer: 'return=minimal' },
      body: JSON.stringify({ event_type: 'retention_nudge', user_id: userId, meta: { channel, admin_email: admin.email } }),
    });

    return ok({ success: true });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-seo (kho seo_pages/laso_pregen + sức khỏe sitemap) ──
const SITEMAP_PATHS = ['/sitemap.xml', '/sitemap-hubs.xml', '/sitemap-pregen.xml', '/sitemap-ngay-tot.xml'];

async function handleAdminSeo(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [statsRes, sitemaps] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_seo_stats`, { method: 'POST', headers: SB_HEADERS, body: '{}' }),
      Promise.all(SITEMAP_PATHS.map(async (path) => {
        const t0 = Date.now();
        try {
          const r = await fetch(`${SITE_URL}${path}`, { method: 'HEAD' });
          return { path, ok: r.ok, status: r.status, ms: Date.now() - t0 };
        } catch (e: unknown) {
          return { path, ok: false, status: 0, ms: Date.now() - t0, error: String(e) };
        }
      })),
    ]);
    if (!statsRes.ok) throw new Error(await statsRes.text());
    const stats = await statsRes.json();
    return ok({ stats, sitemaps });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── CONTENT BOARD / KHẢO LUẬN / NGHIÊN CỨU (Command Center S3) ──
// 3 pipeline nội dung tự động (cron viết → lưu → xuất bản ngay, KHÔNG có bước
// duyệt thủ công) + YouTube Studio (van_dap, có publish_status thật). "Board"
// ở đây phản ánh trạng thái THẬT của hàng đợi (topic_queue: pending/processing/
// done/error), không phải quy trình draft→review→scheduled bịa ra — 2 pipeline
// tự viết không có bước duyệt tay.
const MASTER_IDS_15 = ['huyen-khong', 'tu-nguyen', 'linh-son', 'dau-nam', 'ngoc-tinh', 'thien-an', 'thanh-hu', 'bac-minh', 'thai-hu', 'tam-kinh', 'co-nguyet', 'linh-co', 'nhat-nguyen', 'dieu-khong', 'tinh-quang'];

function parseTopicLines(text: string): string[] {
  return String(text || '')
    .split('\n')
    .map((l) => l.replace(/^["']|["']$/g, '').replace(/^\d+[.,]\s*/, '').trim())
    .filter((l) => l.length > 5 && !l.toLowerCase().startsWith('topic') && !l.toLowerCase().startsWith('chủ đề'));
}

async function queueCounts(typeFilter: string): Promise<Record<string, number>> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/topic_queue?${typeFilter}&select=status&limit=5000`, { cache: 'no-store', headers: SB_HEADERS });
  const rows: { status: string }[] = res.ok ? await res.json() : [];
  const counts: Record<string, number> = { pending: 0, processing: 0, done: 0, error: 0 };
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
  return counts;
}

// ── GET: admin-content-board ──
async function handleAdminContentBoard(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [khCounts, ncCounts, khRes, ncRes, ytRes] = await Promise.all([
      queueCounts('type=not.in.(master-article,tai-lieu)'),
      queueCounts('type=eq.master-article'),
      fetch(`${SUPABASE_URL}/rest/v1/khao_luan?select=slug,title,category,created_at&order=created_at.desc&limit=8`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/master_articles?select=slug,title,master_id,created_at&order=created_at.desc&limit=8`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/van_dap?publish_status=eq.published&select=id,title,chu_de,created_at&order=created_at.desc&limit=8`, { cache: 'no-store', headers: SB_HEADERS }),
    ]);
    const khItems = (khRes.ok ? await khRes.json() : []) as { slug: string; title: string; category: string; created_at: string }[];
    const ncItems = (ncRes.ok ? await ncRes.json() : []) as { slug: string; title: string; master_id: string; created_at: string }[];
    const ytItems = (ytRes.ok ? await ytRes.json() : []) as { id: string; title: string; chu_de: string; created_at: string }[];

    type BoardItem = { source: string; title: string; sub: string; createdAt: string; link: string | null };
    const recent: BoardItem[] = [
      ...khItems.map((i) => ({ source: 'khao-luan', title: i.title, sub: i.category, createdAt: i.created_at, link: `/kien-thuc/${i.slug}` })),
      ...ncItems.map((i) => ({ source: 'nghien-cuu', title: i.title, sub: i.master_id, createdAt: i.created_at, link: `/nghien-cuu/${i.slug}` })),
      ...ytItems.map((i) => ({ source: 'youtube', title: i.title, sub: i.chu_de, createdAt: i.created_at, link: null })),
    ].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 20);

    return ok({
      pipelines: { khaoLuan: khCounts, nghienCuu: ncCounts },
      recent,
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-khao-luan ──
async function handleAdminKhaoLuan(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [queueCountsRes, allRes, recentRes] = await Promise.all([
      queueCounts('type=not.in.(master-article,tai-lieu)'),
      fetch(`${SUPABASE_URL}/rest/v1/khao_luan?select=category,created_at&limit=2000`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/khao_luan?select=slug,title,category,master_id,created_at&order=created_at.desc&limit=40`, { cache: 'no-store', headers: SB_HEADERS }),
    ]);
    const all = (allRes.ok ? await allRes.json() : []) as { category: string; created_at: string }[];
    const recent = recentRes.ok ? await recentRes.json() : [];

    const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const byCategory: Record<string, number> = {};
    let last7d = 0;
    for (const r of all) {
      byCategory[r.category] = (byCategory[r.category] || 0) + 1;
      if (r.created_at > sevenDaysAgo) last7d++;
    }
    const categories = Object.entries(byCategory).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);

    return ok({ total: all.length, last7d, categories, queue: queueCountsRes, recent });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-khao-luan-topics (bulk add vào topic_queue, type='khao-luan') ──
async function handleAdminKhaoLuanTopics(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const topics = parseTopicLines(String(body.text || ''));
  if (!topics.length) return err('Không tìm thấy chủ đề hợp lệ (mỗi dòng 1 chủ đề, >5 ký tự)', 400);

  const rows = topics.map((topic) => ({ topic: topic.slice(0, 500), type: 'khao-luan', priority: 5, status: 'pending' }));
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/topic_queue`, {
      method: 'POST',
      headers: { ...SB_HEADERS, Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(await res.text());
    return ok({ inserted: rows.length });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-nghien-cuu ──
async function handleAdminNghienCuu(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [queueCountsRes, profilesRes, allRes, recentRes] = await Promise.all([
      queueCounts('type=eq.master-article'),
      fetch(`${SUPABASE_URL}/rest/v1/master_profiles?select=id,display_name,primary_article_type,specialty_topics&order=display_name.asc`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/master_articles?select=master_id,word_count,created_at&limit=2000`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/master_articles?select=slug,title,master_id,category,word_count,created_at&order=created_at.desc&limit=40`, { cache: 'no-store', headers: SB_HEADERS }),
    ]);
    const profiles = (profilesRes.ok ? await profilesRes.json() : []) as { id: string; display_name: string; primary_article_type: string; specialty_topics: string[] }[];
    const all = (allRes.ok ? await allRes.json() : []) as { master_id: string; word_count: number; created_at: string }[];
    const recent = recentRes.ok ? await recentRes.json() : [];

    const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const byMaster: Record<string, number> = {};
    let last7d = 0, totalWords = 0;
    for (const r of all) {
      byMaster[r.master_id] = (byMaster[r.master_id] || 0) + 1;
      totalWords += r.word_count || 0;
      if (r.created_at > sevenDaysAgo) last7d++;
    }
    const authors = profiles.map((p) => ({ ...p, articleCount: byMaster[p.id] || 0 })).sort((a, b) => b.articleCount - a.articleCount);
    const avgWords = all.length ? Math.round(totalWords / all.length) : 0;

    return ok({ total: all.length, last7d, avgWords, authors, queue: queueCountsRes, recent });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-nghien-cuu-topics (bulk add vào topic_queue, type='master-article') ──
async function handleAdminNghienCuuTopics(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const topics = parseTopicLines(String(body.text || ''));
  if (!topics.length) return err('Không tìm thấy chủ đề hợp lệ (mỗi dòng 1 chủ đề, >5 ký tự)', 400);
  const masterId = body.masterId ? String(body.masterId) : '';
  const articleType = body.articleType ? String(body.articleType) : 'hoc-thuat';

  const rows = topics.map((topic, i) => ({
    topic: topic.slice(0, 500),
    type: 'master-article',
    priority: 5,
    status: 'pending',
    master_id: masterId || MASTER_IDS_15[i % MASTER_IDS_15.length],
    article_type: articleType,
    subject_name: '',
  }));
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/topic_queue`, {
      method: 'POST',
      headers: { ...SB_HEADERS, Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(await res.text());
    return ok({ inserted: rows.length });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-topic-queue (giám sát hàng đợi — list, KHÔNG có bảng này
// trước PR khao-luan-tamly) ──
// Dùng CHUNG filter `type` với `queueCounts()` của từng bề mặt — số dòng trả
// về vì thế khớp đúng con số "Đang Chờ Viết"/"Lỗi" trên thẻ stat phía trên.
// Trả cả pending/processing/error (không chỉ pending): dòng lỗi cũng cần
// thấy được để xoá hoặc để nguyên chờ cron thử lại — không có retry tự động.
// Gộp CẢ chủ đề Gemini tự sinh (có bằng chứng nhu cầu) LẪN chủ đề admin gõ
// tay vào cùng một danh sách vì `topic_queue` không phân biệt nguồn gốc ở
// cột nào — đúng ý Henry: "vừa do gemini auto gen ra, mà tao cũng vừa add
// thêm vào dc".
async function handleAdminTopicQueueList(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const surface = (new URL(request.url).searchParams.get('surface') || 'khao-luan').trim();
  const typeFilter = surface === 'nghien-cuu' ? 'type=eq.master-article' : 'type=not.in.(master-article,tai-lieu)';

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/topic_queue?${typeFilter}&status=in.(pending,processing,error)&select=id,topic,type,priority,status,master_id,article_type,created_at,used_at&order=priority.asc,created_at.asc&limit=200`,
      { cache: 'no-store', headers: SB_HEADERS },
    );
    if (!res.ok) throw new Error(await res.text());
    const rows = await res.json();
    return ok({ rows });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-topic-queue-delete (xoá 1 dòng khỏi hàng đợi) ──
// Chỉ xoá dòng CHƯA xong (pending/processing/error) — dòng `done` là bằng
// chứng bài đã viết, xoá nó chỉ mất dấu vết đối soát chứ không rút được bài
// đã đăng. FAIL-CLOSED: id không khớp dòng hợp lệ nào → báo lỗi rõ, không im
// lặng — PostgREST DELETE không tự báo lỗi khi 0 dòng khớp bộ lọc.
async function handleAdminTopicQueueDelete(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const id = Number(body.id);
  if (!Number.isFinite(id) || id <= 0) return err('id không hợp lệ', 400);

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/topic_queue?id=eq.${id}&status=in.(pending,processing,error)`, {
      method: 'DELETE',
      headers: { ...SB_HEADERS, Prefer: 'return=representation' },
    });
    if (!res.ok) throw new Error(await res.text());
    const deleted = await res.json();
    if (!Array.isArray(deleted) || deleted.length === 0) return err('Không tìm thấy dòng hợp lệ (đã xong hoặc đã xoá)', 404);
    return ok({ deleted: deleted.length });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── API & KEYS (Command Center) ────────────────────────────────
// MCP self-serve keys/usage (mcp_keys/mcp_usage — RLS chỉ service_role,
// KHÔNG có admin_read policy như app_config → phải qua route này, không
// đọc thẳng bằng sbGet) + trạng thái configured của provider/infra keys
// (chỉ trả boolean, KHÔNG BAO GIỜ trả giá trị thật của secret).
const ENV_KEY_GROUPS: { label: string; items: { key: string; label: string }[] }[] = [
  { label: 'Nhà cung cấp mô hình', items: [
    { key: 'ANTHROPIC_API_KEY', label: 'Anthropic (Claude — agent chat)' },
    { key: 'GEMINI_API_KEY', label: 'Google Gemini (route rời + backup)' },
    { key: 'OPENAI_API_KEY', label: 'OpenAI (embeddings RAG)' },
    { key: 'REPLICATE_API_KEY', label: 'Replicate (sinh/ghép ảnh)' },
  ]},
  { label: 'Thanh Toán', items: [
    { key: 'PAYPAL_CLIENT_ID', label: 'PayPal Client ID' },
    { key: 'PAYPAL_CLIENT_SECRET', label: 'PayPal Client Secret' },
    { key: 'PAYPAL_MODE', label: 'PayPal Mode (thiếu = sandbox)' },
    { key: 'PAYPAL_WEBHOOK_ID', label: 'PayPal Webhook ID' },
    { key: 'PAYOS_CLIENT_ID', label: 'PayOS Client ID' },
    { key: 'PAYOS_API_KEY', label: 'PayOS API Key' },
    { key: 'PAYOS_CHECKSUM_KEY', label: 'PayOS Checksum Key' },
  ]},
  { label: 'Hạ Tầng', items: [
    { key: 'SUPABASE_URL', label: 'Supabase URL' },
    { key: 'SUPABASE_SERVICE_KEY', label: 'Supabase Service Key' },
    { key: 'CRON_SECRET', label: 'Cron Secret (bảo vệ /api/cron-*)' },
    { key: 'ADMIN_SECRET', label: 'Admin Secret' },
    { key: 'SIGNUP_SIGNAL_SALT', label: 'Signup Signal Salt (anti-fraud)' },
    { key: 'FIREBASE_SERVICE_ACCOUNT', label: 'Firebase (push notification)' },
  ]},
];

async function handleAdminEnvStatus(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const groups = ENV_KEY_GROUPS.map((g) => ({
    label: g.label,
    items: g.items.map((it) => ({ key: it.key, label: it.label, configured: !!process.env[it.key] })),
  }));
  return ok({ groups });
}

// ── GET: admin-mcp (MCP self-serve keys + usage) ──
async function handleAdminMcp(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [keysRes, usageRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/mcp_keys?select=key,tier,label,charts_allowed,backtest_years,future_years,active,created_at,user_id&order=created_at.desc&limit=500`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/mcp_usage?select=key,tool,created_at&order=created_at.desc&limit=5000`, { cache: 'no-store', headers: SB_HEADERS }),
    ]);
    if (!keysRes.ok) throw new Error(await keysRes.text());
    type McpKeyRow = { key: string; tier: string; label: string | null; charts_allowed: number; backtest_years: number; future_years: number; active: boolean; created_at: string; user_id: string | null };
    const keys = (await keysRes.json()) as McpKeyRow[];
    const usage = (usageRes.ok ? await usageRes.json() : []) as { key: string; tool: string; created_at: string }[];

    const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const callsByKey: Record<string, number> = {};
    const toolCounts: Record<string, number> = {};
    let calls7d = 0;
    for (const u of usage) {
      callsByKey[u.key] = (callsByKey[u.key] || 0) + 1;
      toolCounts[u.tool] = (toolCounts[u.tool] || 0) + 1;
      if (u.created_at > sevenDaysAgo) calls7d++;
    }

    // Resolve user_id → email (chỉ user thật sự có key, thường ít — fetch từng
    // id thay vì loop hết auth users như handleAdminUsers, tránh tốn quota).
    const userIds = Array.from(new Set(keys.map((k) => k.user_id).filter((v): v is string => !!v)));
    const emailMap: Record<string, string> = {};
    await Promise.all(userIds.map(async (uid) => {
      try {
        const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, { cache: 'no-store',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
        });
        if (r.ok) { const u = await r.json(); if (u?.email) emailMap[uid] = u.email; }
      } catch { /* bỏ qua, hiện user_id thô */ }
    }));

    const maskKey = (k: string) => (k.length > 14 ? `${k.slice(0, 10)}…${k.slice(-4)}` : k);
    const keysOut = keys.map((k) => ({
      key: maskKey(k.key),
      rawKeyForAction: k.key, // cần nguyên vẹn để admin-mcp-update PATCH đúng dòng
      tier: k.tier,
      label: k.label,
      email: k.user_id ? (emailMap[k.user_id] || null) : null,
      chartsAllowed: k.charts_allowed,
      backtestYears: k.backtest_years,
      futureYears: k.future_years,
      active: k.active,
      createdAt: k.created_at,
      calls: callsByKey[k.key] || 0,
    }));

    return ok({
      stats: { totalKeys: keys.length, activeKeys: keys.filter((k) => k.active).length, totalCalls: usage.length, calls7d },
      keys: keysOut,
      toolCounts,
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-mcp-update (đổi tier / khoá-mở key MCP) ──
async function handleAdminMcpUpdate(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const key = String(body.key || '').trim();
  if (!key) return err('Missing key', 400);

  const row: Record<string, unknown> = {};
  if (body.tier != null) {
    const tier = String(body.tier);
    if (!['free', 'paid', 'master'].includes(tier)) return err('Invalid tier', 400);
    row.tier = tier;
  }
  if (body.active != null) row.active = !!body.active;
  if (Object.keys(row).length === 0) return err('Nothing to update', 400);

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/mcp_keys?key=eq.${encodeURIComponent(key)}`, {
      method: 'PATCH',
      headers: { ...SB_HEADERS, Prefer: 'return=minimal' },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(await res.text());
    return ok({ success: true });
  } catch (e: unknown) { return err((e as Error).message); }
}

export async function OPTIONS() { return options(); }

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  if (action === 'balance')      return (await denyUnlessOwner(request, searchParams.get('userId'))) ?? handleBalance(searchParams);
  if (action === 'check')        return handleCheck(searchParams);
  if (action === 'signup-bonus') return handleSignupBonus();
  if (action === 'khoi-hanh-defs') return handleKhoiHanhDefs();
  if (action === 'social-proof-info') return handleSocialProofInfo();
  if (action === 'promo-info')   return handlePromoInfo(searchParams);
  if (action === 'tool-popularity') return handleToolPopularity(searchParams);
  if (action === 'admin-promo-list') return handleAdminPromoList(request);
  if (action === 'admin-users')  return handleAdminUsers(request, searchParams);
  if (action === 'admin-users-list') return handleAdminUsersList(request);
  if (action === 'admin-login-attempts') return handleAdminLoginAttempts(request);
  if (action === 'admin-user-detail') return handleAdminUserDetail(request, searchParams);
  if (action === 'admin-marketing') return handleAdminMarketing(request, searchParams);
  if (action === 'admin-marketing-suggestions') return handleAdminMarketingSuggestions(request, searchParams);
  if (action === 'admin-dashboard-v2') return handleAdminDashboardV2(request);
  if (action === 'admin-autopilot-log') return handleAdminAutopilotLog(request);
  if (action === 'admin-cron-runs') return handleAdminCronRuns(request);
  if (action === 'admin-channels') return handleAdminChannels(request);
  if (action === 'admin-seo')      return handleAdminSeo(request);
  if (action === 'admin-content-board') return handleAdminContentBoard(request);
  if (action === 'admin-khao-luan') return handleAdminKhaoLuan(request);
  if (action === 'admin-nghien-cuu') return handleAdminNghienCuu(request);
  if (action === 'admin-topic-queue') return handleAdminTopicQueueList(request);
  if (action === 'admin-mcp') return handleAdminMcp(request);
  if (action === 'admin-env-status') return handleAdminEnvStatus(request);
  if (action === 'my-referral') return handleMyReferral(request, searchParams);
  if (action === 'my-social-proof') return handleMySocialProof(request);
  if (action === 'my-shares') return handleMyShares(request);
  if (action === 'my-memory')   return handleMyMemory(request);
  if (action === 'rail-status') return handleRailStatus(request, searchParams);
  if (action === 'signup-bonus') return handleSignupBonus();
  if (action === 'admin-viral') return handleAdminViral(request, searchParams);
  if (action === 'admin-tool-funnel') return handleAdminToolFunnel(request, searchParams);
  if (action === 'admin-growth') return handleAdminGrowth(request);
  if (action === 'admin-content-catalog') return handleAdminContentCatalog(request, searchParams);
  if (action === 'admin-content-one') return handleAdminContentOne(request, searchParams);
  if (action === 'admin-content-pack') return handleAdminContentPack(request, searchParams);
  if (action === 'admin-media-queue') return handleAdminMediaQueue(request, searchParams);
  if (action === 'admin-seeding') return handleAdminSeeding(request);
  if (action === 'admin-social-proof') return handleAdminSocialProofList(request, searchParams);
  if (action === 'admin-backlinks') return handleAdminBacklinks(request);
  if (action === 'check-bank')  return handleCheckBank(searchParams);
  if (action === 'check-momo')  return handleCheckMomo(searchParams);
  if (action === 'momo-status') return handleMomoStatus();
  if (action === 'pay-methods') return handlePayMethods();
  return err('Invalid action.', 400);
}

// ── Quản trị viên (admin_users) — CHỈ owner mới xem/sửa được ─────
// v1: role owner = toàn quyền, member = gắn theo team (metadata, dùng để lọc
// sidebar phía client). Enforcement server-side theo team CHƯA làm ở đây —
// việc gắn từng action/RLS theo team là bước sau, khi thật sự có member
// không-owner cần giới hạn (xem trao đổi PR).
async function handleAdminUsersList(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);
  if (admin.role !== 'owner') return err('Chỉ Owner mới xem được danh sách quản trị viên', 403);

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/admin_users?select=email,display_name,team,role,active,invited_by,created_at&order=created_at.asc`,
    { cache: 'no-store', headers: SB_HEADERS }
  );
  if (!res.ok) return err('Lỗi tải danh sách', 500);
  return ok({ users: await res.json() });
}

// GET admin-login-attempts: audit log đăng nhập admin (owner-only — chứa
// email/IP thử đăng nhập, xem _patches/migration-admin-login-attempts.sql).
async function handleAdminLoginAttempts(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);
  if (admin.role !== 'owner') return err('Chỉ Owner mới xem được audit log đăng nhập', 403);

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/admin_login_attempts?select=email,ip,success,method,detail,created_at&order=created_at.desc&limit=200`,
    { cache: 'no-store', headers: SB_HEADERS }
  );
  if (!res.ok) return err('Lỗi tải audit log', 500);
  return ok({ attempts: await res.json() });
}

async function handleAdminUsersUpsert(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);
  if (admin.role !== 'owner') return err('Chỉ Owner mới thêm/sửa được quản trị viên', 403);

  const email = String(body.email || '').trim().toLowerCase();
  const displayName = String(body.display_name || '').trim() || null;
  const team = String(body.team || '').trim() || null;
  const role = body.role === 'owner' ? 'owner' : 'member';
  if (!email || !email.includes('@')) return err('Email không hợp lệ', 400);

  const res = await fetch(`${SUPABASE_URL}/rest/v1/admin_users`, {
    method: 'POST',
    headers: { ...SB_HEADERS, Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ email, display_name: displayName, team, role, active: true, invited_by: admin.email }),
  });
  if (!res.ok) return err(`Lỗi lưu: ${await res.text()}`, 500);
  const rows = await res.json();
  return ok({ user: rows[0] });
}

async function handleAdminUsersSetActive(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);
  if (admin.role !== 'owner') return err('Chỉ Owner mới thay đổi được trạng thái', 403);

  const email = String(body.email || '').trim().toLowerCase();
  const active = !!body.active;
  if (!email) return err('Thiếu email', 400);
  if (!active && email === admin.email) return err('Không thể tự khoá chính mình', 400);

  if (!active) {
    // Chặn khoá owner CUỐI CÙNG — tránh khoá hết quyền quản trị.
    const r = await fetch(`${SUPABASE_URL}/rest/v1/admin_users?role=eq.owner&active=eq.true&select=email`, { cache: 'no-store',
      headers: SB_HEADERS,
    });
    const owners = r.ok ? await r.json() : [];
    if (owners.length <= 1 && owners.some((o: { email: string }) => o.email === email)) {
      return err('Không thể khoá Owner cuối cùng', 400);
    }
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/admin_users?email=eq.${encodeURIComponent(email)}`, {
    method: 'PATCH',
    headers: SB_HEADERS,
    body: JSON.stringify({ active }),
  });
  if (!res.ok) return err(`Lỗi cập nhật: ${await res.text()}`, 500);
  return ok({ ok: true });
}

// ── GET: admin-user-detail (hồ sơ đầy đủ 1 user cho drawer) ──────
async function handleAdminUserDetail(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);
  const userId = String(sp.get('userId') || '');
  if (!userId) return err('Missing userId', 400);
  const uid = encodeURIComponent(userId);

  try {
    const [txnRes, attrRes, evRes, credRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/credit_transactions?user_id=eq.${uid}&order=created_at.desc&limit=100&select=amount,type,description,slug,created_at`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/user_attribution?user_id=eq.${uid}&limit=1&select=*`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/events?user_id=eq.${uid}&order=ts.desc&limit=2000&select=event_type,tool_id,ts`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/user_credits?user_id=eq.${uid}&limit=1&select=balance,referral_code`, { cache: 'no-store', headers: SB_HEADERS }),
    ]);

    const transactions = txnRes.ok ? await txnRes.json() : [];
    const attribution = attrRes.ok ? (await attrRes.json())[0] || null : null;
    const events = evRes.ok ? await evRes.json() : [];
    const cred = credRes.ok ? (await credRes.json())[0] || null : null;

    // Tổng hợp tiền/Lượng.
    let spent = 0, toppedUp = 0;
    for (const t of transactions as { amount: number }[]) {
      if (t.amount < 0) spent += -t.amount; else if ((t as any).type === 'topup') toppedUp += t.amount;
    }

    // Tổng hợp hoạt động từ events.
    const byType: Record<string, number> = {};
    const toolTally: Record<string, number> = {};
    let lastActive: string | null = null;
    for (const e of events as { event_type: string; tool_id?: string; ts: string }[]) {
      byType[e.event_type] = (byType[e.event_type] || 0) + 1;
      if (e.tool_id && (e.event_type === 'tool_run' || e.event_type === 'tool_open')) {
        toolTally[e.tool_id] = (toolTally[e.tool_id] || 0) + 1;
      }
      if (!lastActive) lastActive = e.ts;
    }
    const topTools = Object.entries(toolTally).sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([tool_id, count]) => ({ tool_id, count }));

    return ok({
      balance: cred?.balance ?? 0,
      referral_code: cred?.referral_code ?? null,
      attribution,
      transactions,
      totals: { spent, topped_up: toppedUp, events: events.length },
      activity: { by_type: byType, top_tools: topTools, last_active: lastActive },
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-marketing (funnel + sources theo cửa sổ ngày) ──────
// Dashboard Marketing đọc events/user_attribution/credit_transactions qua RPC
// aggregate (marketing_funnel + marketing_sources). Chỉ admin (service key gọi RPC).
async function handleAdminMarketing(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  // from/to là ISO date (YYYY-MM-DD). Mặc định 30 ngày gần nhất → hết hôm nay.
  const to = sp.get('to') ? new Date(sp.get('to') as string) : new Date();
  const from = sp.get('from') ? new Date(sp.get('from') as string) : new Date(Date.now() - 30 * 864e5);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return err('Invalid date range', 400);
  // to = cuối ngày (exclusive nửa mở ở +1 ngày) để bao trọn ngày 'to'.
  const toExcl = new Date(to.getTime() + 864e5);
  const params = { p_from: from.toISOString(), p_to: toExcl.toISOString() };

  const callRpc = async (fn: string) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: SB_HEADERS, body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`${fn}: ${await res.text()}`);
    return res.json();
  };

  // Cohort dùng tham số số TUẦN (không theo from/to) — số tuần suy từ khoảng ngày,
  // kẹp 4..16 để bảng không quá rộng.
  const cohortWeeks = Math.min(16, Math.max(4, Math.ceil((toExcl.getTime() - from.getTime()) / (7 * 864e5))));
  const callCohorts = async () => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/marketing_cohorts`, {
      method: 'POST', headers: SB_HEADERS, body: JSON.stringify({ p_weeks: cohortWeeks }),
    });
    if (!res.ok) throw new Error(`marketing_cohorts: ${await res.text()}`);
    return res.json();
  };

  try {
    const [funnel, sources, acquisition, campaigns, traffic, revenue, cohorts, ga4, trafficQuality] =
      await Promise.all([
        callRpc('marketing_funnel'),
        callRpc('marketing_sources'),
        callRpc('marketing_acquisition'),
        callRpc('marketing_campaigns'),
        callRpc('marketing_traffic'),
        callRpc('marketing_revenue'),
        callCohorts(),
        getGa4Breakdown(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)),
        // Phân loại chất lượng lưu lượng — CÙNG RPC mà CMO digest đã dùng, cố ý
        // KHÔNG viết một phép đếm "khách thật" thứ hai ở đây: `traffic_quality`
        // đã định nghĩa `engaged` và digest đang luận trên đó, hai định nghĩa
        // song song thì sớm muộn cũng trôi khỏi nhau (bệnh đã trả giá ở #409).
        //
        // best-effort như GA4: đây là LỚP CHỒNG LÊN phễu, hỏng thì mất một dòng
        // chú thích chứ không được kéo sập cả trang Marketing.
        callRpc('traffic_quality').catch((e) => {
          console.warn('[admin-marketing] traffic_quality lỗi:', (e as Error).message);
          return null;
        }),
      ]);
    // Bậc 'visitors' của phễu = NGƯỜI THẬT (`visitors_human`, đã trừ đội máy —
    // xem _patches/migration-bot-filter.sql). Cùng một định nghĩa "máy" với
    // `traffic_quality` ngay trên: cả hai đi qua `bot_anon_ids()`, không có bản
    // luật thứ hai.
    //
    // 🔴 CỐ Ý KHÔNG lấy GA4 sessions làm bậc này nữa (trước đây có). GA4 đo ở
    // phía Google nên KHÔNG lọc được bot lẫn CI Playwright, và không có bản
    // `_human` nào để đối chiếu. Đo ngày 17/08/2026: GA4 báo 1.831 phiên trong
    // khi người thật là 98 ⇒ mọi tỉ lệ chuyển đổi chia cho nó đều bị bóp nhỏ
    // ~19 lần, tức panel càng nhiều traffic rác thì càng báo là mình càng kém.
    // GA4 KHÔNG mất đi: nó vẫn nguyên trong panel "GA4 vs Nội Bộ" — đó mới là
    // chỗ để so hai nguồn, và chính chênh lệch đó là thứ cần nhìn.
    const internalVisitors = funnel.visitors;
    funnel.visitors_raw = internalVisitors; // số thô, để badge nói rõ đã trừ bao nhiêu
    if (funnel.visitors_human != null) {
      funnel.visitors = funnel.visitors_human;
      funnel.visitorsSource = 'human';
    } else {
      funnel.visitorsSource = 'internal';
    }
    return ok({
      funnel, sources, acquisition, campaigns, traffic, revenue, cohorts, cohortWeeks,
      trafficQuality,
      ga4: ga4 ? { ...ga4, internalVisitors } : null,
      from: from.toISOString(), to: to.toISOString(),
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-viral (V2.4 — panel "Vòng Lặp Viral") ─────────────
// Phễu gen → chia sẻ → người mở link → bấm CTA → đăng ký qua mã giới thiệu,
// kèm K-factor từng tool + chi phí/user đăng ký. CÙNG khoảng ngày trang
// Marketing đang xem (client truyền from/to y hệt admin-marketing).
async function handleAdminViral(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const to = sp.get('to') ? new Date(sp.get('to') as string) : new Date();
  const from = sp.get('from') ? new Date(sp.get('from') as string) : new Date(Date.now() - 30 * 864e5);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return err('Invalid date range', 400);
  const toExcl = new Date(to.getTime() + 864e5);

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/viral_loop_funnel`, {
      method: 'POST', headers: SB_HEADERS,
      body: JSON.stringify({ p_from: from.toISOString(), p_to: toExcl.toISOString() }),
    });
    if (!res.ok) throw new Error(`viral_loop_funnel: ${await res.text()}`);
    return ok({ viral: await res.json(), from: from.toISOString(), to: to.toISOString() });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-content-catalog (Kho Nội Dung) ────────────────────
// Gom 6 bảng nội dung (khảo luận · nghiên cứu · video hỏi-đáp · từ điển · tài
// liệu · sách) về MỘT bảng đọc, kèm cột "đã ra kênh nào".
//
// CHỈ ĐỌC — không có đường ghi ngược về 6 bảng nguồn. Sửa nội dung vẫn ở trang
// Sản Xuất của từng pipeline; kho này để NHÌN, và để thấy phần lớn kho chưa
// từng ra khỏi website.
//
// Action RIÊNG (không nhét vào `admin-marketing`) theo đúng tiền lệ
// `admin-viral`/`admin-tool-funnel`: chỗ đó đã gánh 8 RPC + một lượt GA4.
async function handleAdminContentCatalog(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const limit = Math.min(Math.max(Number(sp.get('limit') || 50) || 50, 1), 200);
  const offset = Math.max(Number(sp.get('offset') || 0) || 0, 0);

  const rpc = async (fn: string, body: unknown) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: SB_HEADERS, body: JSON.stringify(body), cache: 'no-store',
    });
    if (!r.ok) throw new Error(`${fn}: ${await r.text()}`);
    return r.json();
  };

  try {
    const [stats, list, metrics] = await Promise.all([
      rpc('content_catalog_stats', {}),
      rpc('content_catalog_list', {
        p_kind: sp.get('kind') || null,
        p_channel: sp.get('channel') || null,
        p_status: sp.get('status') || null,
        p_q: sp.get('q') || null,
        p_limit: limit,
        p_offset: offset,
        p_sort: sp.get('sort') || null,
        p_pub: sp.get('pub') || null,
      }),
      rpc('content_metrics_overview', { p_days: 30 }),
    ]);
    return ok({ stats, list, metrics, limit, offset });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: admin-content-edit / admin-content-status ──────────────
// Sửa nội dung + gỡ xuống / đăng lại, ngay trong Kho.
//
// 🔴 CHỖ NGUY HIỂM NHẤT của tính năng này: `table` do CLIENT gửi. Ghép thẳng
// vào đường dẫn PostgREST là mở cửa cho phiên admin ghi vào BẤT KỲ bảng nào
// (`user_credits`, `admin_users`…). Nên có ALLOWLIST cứng ở dưới, và cả tên
// CỘT cũng phải nằm trong danh sách trắng — không nhận bừa khoá từ body.
const EDITABLE: Record<string, { pk: string; cols: string[]; status?: boolean }> = {
  khao_luan:       { pk: 'id', cols: ['title', 'excerpt', 'category', 'content'], status: true },
  master_articles: { pk: 'id', cols: ['title', 'excerpt', 'category', 'content'], status: true },
  tai_lieu:        { pk: 'id', cols: ['title', 'excerpt', 'category', 'content'] },
  tu_dien:         { pk: 'id', cols: ['ten', 'seo_title', 'seo_desc', 'content'] },
  sach_library:    { pk: 'id', cols: ['title', 'author', 'excerpt', 'content'] },
  // ⛔ `van_dap` CỐ Ý không có ở đây: nó đã có trang soạn riêng (YouTube
  // Studio) với kịch bản/TTS/mix. Dựng bộ sửa thứ hai cho cùng dữ liệu là hai
  // bản trôi khỏi nhau.
};
const PUBLISH_STATES = ['published', 'draft', 'hidden'];

/** Nạp NGUYÊN một bài để sửa. Kho chỉ có tiêu đề; thân bài mới là thứ người ta
 *  vào đây để sửa, mà kéo `content` cho cả 50 dòng danh sách thì phí. */
async function handleAdminContentOne(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const table = sp.get('table') || '';
  const id = sp.get('id') || '';
  const spec = EDITABLE[table];
  if (!spec) return err(`Không đọc được bảng "${table}" từ Kho`, 400);
  if (!id) return err('Thiếu id', 400);

  const cols = [spec.pk, ...spec.cols, ...(spec.status ? ['publish_status', 'updated_at', 'updated_by'] : [])];
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?${encodeURIComponent(spec.pk)}=eq.${encodeURIComponent(id)}` +
        `&select=${cols.join(',')}&limit=1`,
      { headers: SB_HEADERS, cache: 'no-store' },
    );
    if (!r.ok) throw new Error(await r.text());
    const rows = (await r.json()) as unknown[];
    if (!rows.length) return err('Không tìm thấy bản ghi', 404);
    return ok({ row: rows[0] });
  } catch (e: unknown) { return err((e as Error).message); }
}

async function handleAdminContentEdit(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const table = String(body.table || '');
  const id = String(body.id || '');
  const spec = EDITABLE[table];
  if (!spec) return err(`Không sửa được bảng "${table}" từ Kho`, 400);
  if (!id) return err('Thiếu id', 400);

  const patch: Record<string, unknown> = {};
  for (const c of spec.cols) {
    if (body[c] !== undefined) patch[c] = body[c] === null ? null : String(body[c]);
  }
  if (body.publish_status !== undefined) {
    if (!spec.status) return err(`Bảng "${table}" không có trạng thái xuất bản`, 400);
    const st = String(body.publish_status);
    if (!PUBLISH_STATES.includes(st)) return err('Trạng thái không hợp lệ', 400);
    patch.publish_status = st;
  }
  if (!Object.keys(patch).length) return err('Không có gì để sửa', 400);

  // Chỉ hai bảng đó có `updated_at`/`updated_by` — hỏi cột không tồn tại là
  // PostgREST trả 400 và lượt sửa hỏng nguyên.
  if (spec.status) {
    patch.updated_at = new Date().toISOString();
    patch.updated_by = admin.email || 'admin';
  }

  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?${encodeURIComponent(spec.pk)}=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { ...SB_HEADERS, Prefer: 'return=representation' },
        body: JSON.stringify(patch),
        cache: 'no-store',
      },
    );
    if (!r.ok) throw new Error(await r.text());
    const rows = (await r.json()) as unknown[];
    if (!rows.length) return err('Không tìm thấy bản ghi', 404);
    return ok({ updated: Object.keys(patch), row: rows[0] });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-tool-funnel (D1 — panel "Phễu Theo Tool") ─────────
// Trả lời đúng một câu hỏi: TOOL NÀO CÓ NGƯỜI XEM MÀ KHÔNG AI MUA.
//
// CỐ Ý là action RIÊNG chứ không nhét vào `admin-marketing`: chỗ đó đã gánh 8
// RPC + một lượt GA4, thêm nữa là mỗi lần mở trang Marketing lại chậm thêm cho
// một panel không phải ai cũng đọc. Cùng tiền lệ với `admin-viral`.
async function handleAdminToolFunnel(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const to = sp.get('to') ? new Date(sp.get('to') as string) : new Date();
  const from = sp.get('from') ? new Date(sp.get('from') as string) : new Date(Date.now() - 30 * 864e5);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return err('Invalid date range', 400);
  const toExcl = new Date(to.getTime() + 864e5);
  const body = JSON.stringify({ p_from: from.toISOString(), p_to: toExcl.toISOString() });

  const rpc = async (fn: string) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: SB_HEADERS, body });
    if (!r.ok) throw new Error(`${fn}: ${await r.text()}`);
    return r.json();
  };

  try {
    const [rows, lac] = await Promise.all([rpc('tool_funnel'), rpc('tool_funnel_lac')]);
    return ok({ rows, lac, from: from.toISOString(), to: to.toISOString() });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-growth (tab "Tăng Trưởng") — tổng hợp hiệu quả 3 trigger
// voucher tự động (chào sân 48h/hồi sinh 7 ngày/đơn rơi 24h — xem
// lib/billing/vouchers.ts), đoạn "đơn rơi" đang chờ nhắc, và trạng thái 3 job
// email liên quan (bật/tắt qua app_config + lần chạy gần nhất) — để Henry
// quyết bật công tắc nào mà không phải tự vào Supabase chạy SQL.
//
// CỐ Ý không tạo RPC mới: `voucher_defs`/`user_vouchers`/`email_log` đều nhỏ
// (tính năng mới ra ngày 2026-09-15) nên gộp thẳng trong TypeScript rẻ hơn
// một migration cho một bảng tổng hợp sẽ lỗi thời ngay khi thêm voucher thứ 4.
async function handleAdminGrowth(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const since30d = new Date(Date.now() - 30 * 864e5).toISOString();
  // Đúng 3 job email marketing hiện có (lib/ops/jobs.ts) — không dùng
  // `email-broadcast-drain` (không liên quan trigger voucher).
  const EMAIL_JOB_KEYS = ['email-reminder-idle', 'email-cross-sell', 'email-abandoned-checkout'];

  try {
    const [defsRes, uvRes, abandoned, cfgRes, logRes, runsRes] = await Promise.all([
      fetch(
        `${SUPABASE_URL}/rest/v1/voucher_defs?select=id,label,kind,value,max_discount_credits,enabled&order=id`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      fetch(
        `${SUPABASE_URL}/rest/v1/user_vouchers?select=voucher_id,redeemed_at,redeemed_discount_credits&limit=1000`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      rpcSafe('dashboard_abandoned_checkout', { p_limit: 10 }),
      fetch(
        `${SUPABASE_URL}/rest/v1/app_config?key=in.(marketing.email_reminder_idle,marketing.email_cross_sell,marketing.email_abandoned_checkout)&select=key,value`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      fetch(
        `${SUPABASE_URL}/rest/v1/email_log?select=template,status&kind=eq.marketing&created_at=gte.${since30d}&limit=1000`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      fetch(
        `${SUPABASE_URL}/rest/v1/cron_runs?job_key=in.(${EMAIL_JOB_KEYS.join(',')})&select=job_key,status,started_at&order=started_at.desc&limit=300`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
    ]);

    const defs = (defsRes.ok ? await defsRes.json() : []) as {
      id: string; label: string; kind: string; value: number; max_discount_credits: number | null; enabled: boolean;
    }[];
    const uv = (uvRes.ok ? await uvRes.json() : []) as {
      voucher_id: string; redeemed_at: string | null; redeemed_discount_credits: number | null;
    }[];
    const cfgRows = (cfgRes.ok ? await cfgRes.json() : []) as { key: string; value: unknown }[];
    const logRows = (logRes.ok ? await logRes.json() : []) as { template: string; status: string }[];
    const runs = (runsRes.ok ? await runsRes.json() : []) as CronRun[];

    const cfgByKey = new Map(cfgRows.map((r) => [r.key, r.value]));

    // Hiệu quả từng voucher: cấp/tiêu đọc thẳng từ user_vouchers, KHÔNG tự tính
    // lại số Lượng giảm — `redeemed_discount_credits` do RPC voucher_consume ghi,
    // đây chỉ CỘNG lại con số đã có (đúng luật "server quyết, không suy diễn").
    const vouchers = defs.map((d) => {
      const granted = uv.filter((u) => u.voucher_id === d.id);
      const redeemed = granted.filter((u) => u.redeemed_at);
      const discountCreditsTotal = redeemed.reduce((s, u) => s + Number(u.redeemed_discount_credits || 0), 0);
      return {
        id: d.id, label: d.label, kind: d.kind, value: d.value, maxDiscount: d.max_discount_credits,
        enabled: d.enabled, granted: granted.length, redeemed: redeemed.length, discountCreditsTotal,
      };
    });

    // Config raw theo TỪNG khoá app_config — `null` nghĩa là chưa có dòng
    // trong DB, tức đang chạy fallback mặc định TẮT trong chính module đó
    // (lib/marketing/email-reminder.ts v.v.), không phải "lỗi đọc".
    const emailConfig: Record<string, unknown> = {
      'email-reminder-idle': cfgByKey.get('marketing.email_reminder_idle') ?? null,
      'email-cross-sell': cfgByKey.get('marketing.email_cross_sell') ?? null,
      'email-abandoned-checkout': cfgByKey.get('marketing.email_abandoned_checkout') ?? null,
    };

    const emailSent30d: Record<string, { sent: number; failed: number }> = {};
    for (const r of logRows) {
      const c = emailSent30d[r.template] || { sent: 0, failed: 0 };
      if (r.status === 'sent') c.sent++;
      else if (r.status === 'failed') c.failed++;
      emailSent30d[r.template] = c;
    }

    const jobs = evaluateJobs(runs).filter((j) => EMAIL_JOB_KEYS.includes(j.key));

    return ok({ vouchers, abandonedSegment: abandoned, emailConfig, emailSent30d, jobs });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-marketing-suggestions (M0.5, track Marketing Autopilot — đề
// xuất content/campaign ADVISORY). Sinh ON-DEMAND (nút trong dashboard
// Marketing), CÙNG khoảng ngày admin đang xem — không cron, không tự chạy gì. ──
async function handleAdminMarketingSuggestions(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const to = sp.get('to') ? new Date(sp.get('to') as string) : new Date();
  const from = sp.get('from') ? new Date(sp.get('from') as string) : new Date(Date.now() - 30 * 864e5);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return err('Invalid date range', 400);
  const toExcl = new Date(to.getTime() + 864e5);

  try {
    const text = await generateContentSuggestions(from.toISOString(), toExcl.toISOString());
    return ok({ text });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-content-pack (V4, track Viral Loop) — kịch bản TikTok soạn
// sẵn cho các bản chân dung đã được chia sẻ công khai. CÙNG hàm mà cron tuần
// dùng, chỉ khác là bấm lúc nào ra lúc đó: cron gửi Telegram sáng Chủ Nhật,
// lỡ tin thì phải đợi tuần sau — nút này gỡ đúng chỗ kẹt đó. THUẦN SOẠN,
// không đăng đi đâu. ──
async function handleAdminContentPack(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const days = Math.min(90, Math.max(1, Number(sp.get('days')) || 7));
  try {
    const text = await generateContentPackText(days);
    return ok({ text, days });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-media-queue (M2+M3, track Media Pipeline) — NHẬT KÝ bài đăng
// mạng xã hội. Khâu duyệt tay đã bỏ (Henry chốt: dựng xong đăng luôn), nên
// panel này giờ là chỗ THEO DÕI chứ không phải chỗ phê duyệt: xem bài nào đã
// lên, bài nào lỗi, và đăng lại được bài lỗi. Vẫn đọc kèm asset để nhìn thấy
// ảnh thật đã đi ra ngoài, không phải đoán qua caption. ──
async function handleAdminMediaQueue(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const status = (sp.get('status') || '').trim();
  const statusFilter = /^[a-z]+$/.test(status) ? `&status=eq.${status}` : '';
  try {
    const [rowsRes, cfgRes] = await Promise.all([
      fetch(
        `${SUPABASE_URL}/rest/v1/media_posts?select=id,created_at,channel,caption,hashtags,link_url,status,published_at,external_url,error,media_assets(url,width,height,source_type,meta)${statusFilter}&order=created_at.desc&limit=60`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      fetch(`${SUPABASE_URL}/rest/v1/app_config?key=like.social.*&select=key,value`, {
        headers: SB_HEADERS,
        cache: 'no-store',
      }),
    ]);
    const rows = rowsRes.ok ? await rowsRes.json() : [];
    const cfgRows: { key: string; value: unknown }[] = cfgRes.ok ? await cfgRes.json() : [];
    const cfg: Record<string, unknown> = {};
    for (const r of cfgRows) cfg[r.key] = r.value;

    return ok({
      posts: rows,
      autopostEnabled: cfg['social.autopost_enabled'] === true,
      channels: cfg['social.channels'] || [],
      buildDaily: cfg['social.build_daily'] ?? 0,
      publishDaily: cfg['social.publish_daily'] ?? 0,
      // Kênh được cấu hình mà chưa có adapter thì bài sẽ nằm lại mãi — nói ra ở
      // đây để lỗi cấu hình lộ ngay trên panel thay vì im lặng trong DB.
      supportedChannels: SUPPORTED_CHANNELS,
    });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-media-decide (M3) — thao tác VẬN HÀNH trên một bài, KHÔNG
// phải phê duyệt. Khâu duyệt đã bỏ; hai lối ra còn lại đều là để xử lý bài đã
// hỏng: `retry` xếp lại hàng cho lượt cron sau đăng lại, `skip` dừng hẳn để nó
// thôi chiếm chỗ. CỐ Ý vẫn KHÔNG có "đăng ngay" — đăng là việc của cron, một
// cú bấm nhầm không được phép tự nó đẩy bài lên trang công khai. ──
async function handleAdminMediaDecide(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const postId = String(body.postId || '').trim();
  const decision = String(body.decision || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return err('postId không hợp lệ', 400);
  if (decision !== 'retry' && decision !== 'skip') return err('decision phải là retry hoặc skip', 400);

  const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
  const patch: Record<string, unknown> = {
    status: decision === 'retry' ? 'queued' : 'skipped',
    updated_at: new Date().toISOString(),
  };
  // Sửa caption rồi đăng lại — thường là cách nhanh nhất chữa một bài lỗi vì
  // nội dung, nhanh hơn bỏ đi rồi chờ cron viết bản khác hôm sau.
  if (caption) patch.caption = caption;
  // Xếp lại hàng thì xoá dấu lỗi cũ, nếu không panel vẫn đỏ dù bài đã lên.
  if (decision === 'retry') patch.error = null;

  try {
    // KHÔNG đụng được bài đã lên (`live`) hay đang đăng dở (`publishing`):
    // đăng lại một bài đã live là đăng trùng lên trang công khai.
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/media_posts?id=eq.${postId}&status=in.(queued,approved,error,skipped)`,
      {
        method: 'PATCH',
        headers: { ...SB_HEADERS, Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      },
    );
    if (!res.ok) return err(await res.text());
    const rows = (await res.json()) as unknown[];
    if (!rows.length) return err('Không tìm thấy bài đang chờ/lỗi với id đó (bài đã đăng thì không sửa được)', 404);
    return ok({ updated: true, status: patch.status });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── GET: admin-seeding — trợ lý seeding group. Trả danh sách group (kèm nhịp
// + mốc lần dán gần nhất) và các bài ĐÃ SOẠN đang chờ người dán.
//
// KHÔNG có action nào đăng bài ở đây, và đó là chủ đích chứ không phải thiếu:
// Meta gỡ Groups API khỏi mọi phiên bản từ 22/04/2024 nên không còn đường hợp
// lệ để máy đăng vào group. Panel này rút việc xuống còn Copy → Mở group →
// dán. Xem đầu `lib/media/seeding.ts`. ──
async function handleAdminSeeding(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [groupsRes, draftsRes, cfgRes] = await Promise.all([
      fetch(
        `${SUPABASE_URL}/rest/v1/seeding_groups?select=id,name,url,platform,topic,angle,every_days,enabled,member_count,notes,last_posted_at&order=enabled.desc,last_posted_at.asc.nullsfirst&limit=200`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      // Bài chờ dán lên trước; phần đã xử lý giữ lại một ít làm nhật ký.
      fetch(
        `${SUPABASE_URL}/rest/v1/seeding_drafts?select=id,created_at,group_id,source_type,title,quote,caption,hashtags,link_url,image_url,status,posted_at&order=status.asc,created_at.desc&limit=80`,
        { headers: SB_HEADERS, cache: 'no-store' },
      ),
      fetch(`${SUPABASE_URL}/rest/v1/app_config?key=eq.seeding.daily_cap&select=key,value`, {
        headers: SB_HEADERS,
        cache: 'no-store',
      }),
    ]);
    const groups = groupsRes.ok ? await groupsRes.json() : [];
    const drafts = draftsRes.ok ? await draftsRes.json() : [];
    const cfgRows: { key: string; value: unknown }[] = cfgRes.ok ? await cfgRes.json() : [];

    return ok({ groups, drafts, dailyCap: cfgRows[0]?.value ?? 5 });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-seeding-group — thêm/sửa/xoá một group trong sổ seeding. ──
async function handleAdminSeedingGroup(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const op = String(body.op || 'save').trim();
  const id = String(body.id || '').trim();
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return err('id không hợp lệ', 400);

  try {
    if (op === 'delete') {
      if (!id) return err('Thiếu id', 400);
      const res = await fetch(`${SUPABASE_URL}/rest/v1/seeding_groups?id=eq.${id}`, {
        method: 'DELETE',
        headers: { ...SB_HEADERS, Prefer: 'return=minimal' },
      });
      if (!res.ok) return err(await res.text());
      return ok({ deleted: true });
    }

    const name = String(body.name || '').trim();
    const url = String(body.url || '').trim();
    if (!name) return err('Thiếu tên group', 400);
    // Chỉ nhận URL http(s) — ô này đổ thẳng vào thẻ <a target="_blank">, nhận
    // chuỗi tự do là mở cửa cho `javascript:` chạy trong trang admin.
    if (!/^https?:\/\/[^\s]+$/i.test(url)) return err('URL group phải bắt đầu bằng http:// hoặc https://', 400);

    const everyRaw = Number(body.everyDays);
    // Kẹp trùng đúng ràng buộc CHECK dưới DB để lỗi hiện thành câu tiếng Việt
    // thay vì một thông điệp Postgres thô.
    const everyDays = Number.isFinite(everyRaw) ? Math.min(60, Math.max(1, Math.round(everyRaw))) : 7;
    const memberRaw = Number(body.memberCount);

    const row: Record<string, unknown> = {
      name,
      url,
      platform: String(body.platform || 'facebook').trim() || 'facebook',
      topic: String(body.topic || '').trim() || null,
      angle: String(body.angle || '').trim() || null,
      every_days: everyDays,
      enabled: body.enabled !== false,
      member_count: Number.isFinite(memberRaw) && memberRaw > 0 ? Math.round(memberRaw) : null,
      notes: String(body.notes || '').trim() || null,
      updated_at: new Date().toISOString(),
    };

    const res = id
      ? await fetch(`${SUPABASE_URL}/rest/v1/seeding_groups?id=eq.${id}`, {
          method: 'PATCH',
          headers: { ...SB_HEADERS, Prefer: 'return=representation' },
          body: JSON.stringify(row),
        })
      : await fetch(`${SUPABASE_URL}/rest/v1/seeding_groups`, {
          method: 'POST',
          headers: { ...SB_HEADERS, Prefer: 'return=representation' },
          body: JSON.stringify(row),
        });
    if (!res.ok) {
      const t = await res.text();
      if (t.includes('seeding_groups_url_uniq')) return err('Group này đã có trong sổ rồi', 409);
      return err(t);
    }
    const rows = (await res.json()) as unknown[];
    if (!rows.length) return err('Không tìm thấy group với id đó', 404);
    return ok({ saved: true });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-seeding-draft — chốt số phận một bài đã soạn.
//
// `posted` = người thật đã dán bài vào group → đây MỚI là lúc đặt
// `last_posted_at` cho group, vì nhịp seeding đo bằng bài thực sự ra ngoài chứ
// không phải bài máy soạn ra. Bấm nhầm thì chỉ trượt một nhịp, không có gì lên
// mạng ngoài ý muốn — panel này không có đường nào đăng được cả. ──
async function handleAdminSeedingDraft(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const draftId = String(body.draftId || '').trim();
  const decision = String(body.decision || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(draftId)) return err('draftId không hợp lệ', 400);
  if (decision !== 'posted' && decision !== 'skip') return err('decision phải là posted hoặc skip', 400);

  const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: decision === 'posted' ? 'posted' : 'skipped',
    updated_at: nowIso,
  };
  if (decision === 'posted') patch.posted_at = nowIso;
  // Giữ lại bản chữ đã sửa tay: lần sau đọc nhật ký mới biết cái gì thật sự
  // được dán, chứ không phải bản LLM viết ra.
  if (caption) patch.caption = caption;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/seeding_drafts?id=eq.${draftId}&status=eq.ready`, {
      method: 'PATCH',
      headers: { ...SB_HEADERS, Prefer: 'return=representation' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return err(await res.text());
    const rows = (await res.json()) as { group_id?: string }[];
    if (!rows.length) return err('Không tìm thấy bài đang chờ với id đó (có thể đã xử lý rồi)', 404);

    if (decision === 'posted' && rows[0].group_id) {
      await fetch(`${SUPABASE_URL}/rest/v1/seeding_groups?id=eq.${rows[0].group_id}`, {
        method: 'PATCH',
        headers: { ...SB_HEADERS, Prefer: 'return=minimal' },
        body: JSON.stringify({ last_posted_at: nowIso, updated_at: nowIso }),
      });
    }
    return ok({ updated: true, status: patch.status });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ============================================================
// TRACK BACKLINK — admin đọc/ghi 3 bảng backlink_prospects/backlink_content/
// backlink_links. Nguồn logic ở lib/backlinks/*; ở đây chỉ auth + validate +
// CRUD mỏng, cùng khuôn với admin-seeding-* ngay phía trên.
//
// KHÔNG có action nào gọi ra ngoài (đăng/gửi) — xem đầu
// _patches/migration-backlinks.sql. `admin-backlink-run` chỉ chạy LẠI đúng
// những hàm cron 3 route /api/cron/backlink-* đã gọi, để Henry bấm thử ngay
// thay vì đợi lịch, không phải một đường mới.
// ============================================================

const BL_PROSPECT_KINDS: BlKind[] = [
  'directory', 'resource_page', 'broken_link', 'guest_post', 'guest_blog',
  'press', 'kol', 'partner', 'web2', 'social_profile', 'unlinked_mention', 'other',
];

// ── GET: admin-backlinks — toàn bộ dữ liệu cho panel Backlink. ──
async function handleAdminBacklinks(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const [prospects, content, links, accounts, embeds] = await Promise.all([
      blGet<BlProspect>(
        'backlink_prospects?select=id,kind,name,url,topic,contact_email,notes,status,priority,source,created_at,updated_at,last_contacted_at,follow_up_at,reply' +
          '&order=status.asc,priority.desc,created_at.desc&limit=300',
      ),
      blGet<Record<string, unknown>>(
        'backlink_content?select=id,prospect_id,kind,title,body,meta,status,created_at' +
          '&order=status.asc,created_at.desc&limit=150',
      ),
      blGet<Record<string, unknown>>(
        'backlink_links?select=id,prospect_id,source_url,target_url,anchor_text,rel,status,first_seen_at,last_checked_at,notes' +
          '&order=status.asc,last_checked_at.asc.nullsfirst&limit=300',
      ),
      // Sổ Tài Khoản & Entity — cùng trang admin nên gộp vào MỘT lượt gọi,
      // không mở endpoint thứ hai cho một bảng nhỏ.
      blGet<GrowthAccount>(
        'growth_accounts?select=id,platform,label,category,url,submit_url,handle,status,priority,same_as,automation,notes,last_checked_at,last_ok,check_note' +
          '&order=category.asc,priority.desc,label.asc&limit=200',
      ),
      // Widget nhúng — ai đang dùng đồ của mình, và họ có giữ dòng ghi nguồn
      // không. Xếp `attribution_ok` LÊN ĐẦU theo chiều false-trước: trang
      // đang dùng widget mà KHÔNG ghi nguồn chính là cơ hội ấm nhất, phải
      // đập vào mắt trước, không nằm cuối bảng.
      blGet<EmbedHit>(
        'embed_hits?select=id,domain,tool,hits,attribution_ok,attribution_url,last_checked_at,check_note,first_seen_at,last_seen_at' +
          '&order=attribution_ok.asc.nullslast,hits.desc&limit=200',
      ),
    ]);
    return ok({ prospects, content, links, accounts, embeds });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-backlink-prospect — thêm/sửa/xoá một cơ hội. ──
async function handleAdminBacklinkProspect(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const op = String(body.op || 'save').trim();
  const id = String(body.id || '').trim();
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return err('id không hợp lệ', 400);

  // CRM-lite (#14): đánh dấu đã liên hệ + hẹn nhắc lại + ghi họ trả lời gì.
  // TÁCH khỏi form sửa, cùng lý do `status` có action riêng — đây là việc làm
  // hằng ngày trên một hàng, không phải sửa hồ sơ.
  if (op === 'followup') {
    if (!id) return err('Thiếu id', 400);
    const reply = String(body.reply || '').trim();
    if (reply && !['none', 'positive', 'negative', 'later'].includes(reply)) {
      return err('reply không hợp lệ', 400);
    }
    const fu = String(body.followUpAt || '').trim();
    if (fu && !/^\d{4}-\d{2}-\d{2}$/.test(fu)) return err('Ngày nhắc lại phải dạng YYYY-MM-DD', 400);
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.markContacted) patch.last_contacted_at = new Date().toISOString();
    if (reply) patch.reply = reply;
    // Chuỗi rỗng = XOÁ hẹn (người dùng bỏ trống ô ngày), khác với không gửi
    // trường này — không phân biệt hai ca thì không bao giờ gỡ được cái hẹn.
    if (Object.prototype.hasOwnProperty.call(body, 'followUpAt')) patch.follow_up_at = fu || null;
    const okP = await blPatch('backlink_prospects', `id=eq.${id}`, patch);
    if (!okP) return err('Không lưu được');
    return ok({ saved: true });
  }

  if (op === 'delete') {
    if (!id) return err('Thiếu id', 400);
    const okDel = await blDelete('backlink_prospects', `id=eq.${id}`);
    if (!okDel) return err('Không xoá được');
    return ok({ deleted: true });
  }

  const name = String(body.name || '').trim();
  const url = String(body.url || '').trim();
  const kind = String(body.kind || '').trim() as BlKind;
  if (!name) return err('Thiếu tên', 400);
  // Chỉ nhận http(s) — URL này đổ thẳng vào <a href> trong admin.html.
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return err('URL phải bắt đầu bằng http:// hoặc https://', 400);
  if (!BL_PROSPECT_KINDS.includes(kind)) return err('kind không hợp lệ', 400);

  const priorityRaw = Number(body.priority);
  const row: Record<string, unknown> = {
    kind,
    name,
    url,
    topic: String(body.topic || '').trim() || null,
    contact_email: String(body.contactEmail || '').trim() || null,
    notes: String(body.notes || '').trim() || null,
    priority: Number.isFinite(priorityRaw) ? Math.round(priorityRaw) : 0,
    updated_at: new Date().toISOString(),
  };
  // Tạo mới thêm status/source mặc định; sửa thì KHÔNG đụng status — đổi
  // status có action riêng, tránh gộp hai việc khác nhau vào một form.
  if (!id) {
    row.status = 'new';
    row.source = 'manual';
  }

  try {
    const res = await fetch(
      id ? `${SUPABASE_URL}/rest/v1/backlink_prospects?id=eq.${id}` : `${SUPABASE_URL}/rest/v1/backlink_prospects`,
      {
        method: id ? 'PATCH' : 'POST',
        headers: { ...SB_HEADERS, Prefer: 'return=representation' },
        body: JSON.stringify(row),
        cache: 'no-store',
      },
    );
    if (!res.ok) {
      const t = await res.text();
      if (t.includes('backlink_prospects_url_uniq')) return err('URL này đã có trong sổ rồi', 409);
      return err(t);
    }
    const rows = (await res.json()) as unknown[];
    if (id && !rows.length) return err('Không tìm thấy cơ hội với id đó', 404);
    return ok({ saved: true });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-backlink-content — chốt số phận một bản nháp (used/skip),
// hoặc thêm 1 mục cho phép SỬA TAY nội dung trước khi Copy. ──
async function handleAdminBacklinkContent(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const contentId = String(body.contentId || '').trim();
  const decision = String(body.decision || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(contentId)) return err('contentId không hợp lệ', 400);
  if (decision !== 'used' && decision !== 'skip') return err('decision phải là used hoặc skip', 400);

  const bodyText = typeof body.body === 'string' ? body.body.trim() : '';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const patch: Record<string, unknown> = { status: decision === 'used' ? 'used' : 'skipped', updated_at: new Date().toISOString() };
  // Giữ lại bản đã sửa tay — nhật ký phải nói đúng thứ THẬT SỰ được dùng.
  if (bodyText) patch.body = bodyText;
  if (title) patch.title = title;

  const rows = await fetch(`${SUPABASE_URL}/rest/v1/backlink_content?id=eq.${contentId}&status=eq.draft`, {
    method: 'PATCH',
    headers: { ...SB_HEADERS, Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  });
  if (!rows.ok) return err(await rows.text());
  const updated = (await rows.json()) as { prospect_id?: string }[];
  if (!updated.length) return err('Không tìm thấy bản nháp đang chờ với id đó (có thể đã xử lý rồi)', 404);

  // used → cơ hội coi như đã đi (Henry tự tay nộp/gửi rồi); skip → quay lại
  // 'new' để lượt content sau soạn phương án khác, không kẹt mãi ở content_ready.
  if (updated[0].prospect_id) {
    await blPatch('backlink_prospects', `id=eq.${updated[0].prospect_id}`, {
      status: decision === 'used' ? 'submitted' : 'new',
      updated_at: new Date().toISOString(),
    });
  }
  return ok({ updated: true, status: patch.status });
}

// ── POST: admin-backlink-link — thêm/xoá một link đang theo dõi bằng tay. ──
async function handleAdminBacklinkLink(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const op = String(body.op || 'save').trim();
  const id = String(body.id || '').trim();
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return err('id không hợp lệ', 400);

  if (op === 'delete') {
    if (!id) return err('Thiếu id', 400);
    const okDel = await blDelete('backlink_links', `id=eq.${id}`);
    if (!okDel) return err('Không xoá được');
    return ok({ deleted: true });
  }

  const sourceUrl = String(body.sourceUrl || '').trim();
  const targetUrl = String(body.targetUrl || 'https://www.tuviminhbao.com/').trim();
  if (!/^https?:\/\/[^\s]+$/i.test(sourceUrl)) return err('URL nguồn phải bắt đầu bằng http:// hoặc https://', 400);
  if (!/^https?:\/\/[^\s]+$/i.test(targetUrl)) return err('URL đích không hợp lệ', 400);

  const row: Record<string, unknown> = {
    source_url: sourceUrl,
    target_url: targetUrl,
    anchor_text: String(body.anchorText || '').trim() || null,
    notes: String(body.notes || '').trim() || null,
  };
  const prospectId = String(body.prospectId || '').trim();
  if (prospectId && /^[0-9a-f-]{36}$/i.test(prospectId)) row.prospect_id = prospectId;

  try {
    const res = await fetch(id ? `${SUPABASE_URL}/rest/v1/backlink_links?id=eq.${id}` : `${SUPABASE_URL}/rest/v1/backlink_links`, {
      method: id ? 'PATCH' : 'POST',
      headers: { ...SB_HEADERS, Prefer: 'return=representation' },
      body: JSON.stringify(row),
      cache: 'no-store',
    });
    if (!res.ok) {
      const t = await res.text();
      if (t.includes('backlink_links_uniq')) return err('Link này đã được theo dõi rồi', 409);
      return err(t);
    }
    const rows = (await res.json()) as unknown[];
    if (id && !rows.length) return err('Không tìm thấy link với id đó', 404);
    return ok({ saved: true });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-backlink-run — bấm chạy tay MỘT trong bốn việc cron làm sẵn.
// Dùng lại ĐÚNG hàm mà route cron gọi — không phải một đường thứ hai. `check`
// gọi thêm discoverBingBacklinks() TRƯỚC runLinkCheck(), khớp đúng thứ tự
// app/api/cron/backlink-check/route.ts đang làm. ──
async function handleAdminBacklinkRun(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const kind = String(body.kind || '').trim();
  try {
    if (kind === 'prospect') return ok(await runProspecting());
    if (kind === 'content') return ok(await buildContentDrafts());
    if (kind === 'check') {
      const bing = await discoverBingBacklinks();
      const r = await runLinkCheck();
      return ok({ bing, ...r });
    }
    if (kind === 'brokenlinks') return ok(await runBrokenLinkScan());
    if (kind === 'accounts') return ok(await runGrowthAccounts());
    if (kind === 'embedcheck') return ok(await runEmbedCheck());
    return err('kind phải là prospect, content, check, brokenlinks, accounts hoặc embedcheck', 400);
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── POST: admin-growth-account — sửa/thêm/xoá một dòng sổ Tài Khoản & Entity.
// ⚠️ `url` ở đây KHÔNG chỉ hiện trong admin — nó đổ thẳng vào JSON-LD
// `sameAs` của trang công khai (lib/seo/same-as.ts). Nên chỉ nhận http(s),
// chặn cứng mọi scheme khác. ──
const GA_CATEGORIES = ['entity', 'social', 'web2', 'community', 'registry'];
const GA_STATUSES = ['todo', 'registered', 'verified', 'rejected', 'skip'];

async function handleAdminGrowthAccount(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const op = String(body.op || 'save').trim();
  const id = String(body.id || '').trim();
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return err('id không hợp lệ', 400);

  if (op === 'delete') {
    if (!id) return err('Thiếu id', 400);
    const okDel = await blDelete('growth_accounts', `id=eq.${id}`);
    if (!okDel) return err('Không xoá được');
    return ok({ deleted: true });
  }

  const url = String(body.url || '').trim();
  if (url && !/^https?:\/\/[^\s<>"']+$/i.test(url)) {
    return err('URL phải bắt đầu bằng http:// hoặc https:// và không chứa ký tự lạ', 400);
  }
  const status = String(body.status || 'todo').trim();
  if (!GA_STATUSES.includes(status)) return err('status không hợp lệ', 400);
  const priorityRaw = Number(body.priority);
  const priority = Number.isFinite(priorityRaw) ? Math.min(3, Math.max(1, Math.round(priorityRaw))) : 2;

  const row: Record<string, unknown> = {
    url: url || null,
    handle: String(body.handle || '').trim() || null,
    status,
    priority,
    same_as: body.sameAs === true,
    notes: String(body.notes || '').trim() || null,
    updated_at: new Date().toISOString(),
  };

  // Tạo mới: cần thêm platform/label/category. Cho phép Henry tự thêm nền
  // tảng ngoài danh sách seed mà không phải sửa code.
  if (!id) {
    const platform = String(body.platform || '').trim().toLowerCase();
    const label = String(body.label || '').trim();
    const category = String(body.category || '').trim();
    if (!/^[a-z0-9-]{2,40}$/.test(platform)) return err('platform chỉ gồm a-z, 0-9, gạch ngang (2-40 ký tự)', 400);
    if (!label) return err('Thiếu tên hiển thị', 400);
    if (!GA_CATEGORIES.includes(category)) return err('category không hợp lệ', 400);
    const submitUrl = String(body.submitUrl || '').trim();
    if (submitUrl && !/^https?:\/\/[^\s<>"']+$/i.test(submitUrl)) return err('URL đăng ký không hợp lệ', 400);
    row.platform = platform;
    row.label = label;
    row.category = category;
    row.submit_url = submitUrl || null;
  }

  try {
    const res = await fetch(
      id ? `${SUPABASE_URL}/rest/v1/growth_accounts?id=eq.${id}` : `${SUPABASE_URL}/rest/v1/growth_accounts`,
      {
        method: id ? 'PATCH' : 'POST',
        headers: { ...SB_HEADERS, Prefer: 'return=representation' },
        body: JSON.stringify(row),
        cache: 'no-store',
      },
    );
    if (!res.ok) {
      const t = await res.text();
      if (t.includes('growth_accounts_platform_uniq')) return err('Nền tảng này đã có trong sổ rồi', 409);
      return err(t);
    }
    const rows = (await res.json()) as unknown[];
    if (id && !rows.length) return err('Không tìm thấy dòng với id đó', 404);
    return ok({ saved: true });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── GET: admin-autopilot-log (M0.6, track Marketing Autopilot) — nhật ký
// hành động autopilot (shadow/live) + trạng thái cấu hình hiện tại. THUẦN
// ĐỌC — không có action bật/tắt qua API này có chủ đích (rủi ro cao, Henry
// tự bật qua app_config/SQL, tránh bấm nhầm 1 click trên UI). ──
async function handleAdminAutopilotLog(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  try {
    const cfgKeys = ['marketing.autopilot_enabled', 'marketing.autopilot_price_bounds', 'marketing.autopilot_promo', 'marketing.autopilot_segment_nudge'];
    const [actionsRes, cfgRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/autopilot_actions?select=id,ts,action_type,mode,target,before,after,reason,meta&order=ts.desc&limit=100`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/app_config?key=in.(${cfgKeys.map((k) => `"${k}"`).join(',')})&select=key,value`, { cache: 'no-store', headers: SB_HEADERS }),
    ]);
    const actions = actionsRes.ok ? await actionsRes.json() : [];
    const cfgRows: { key: string; value: unknown }[] = cfgRes.ok ? await cfgRes.json() : [];
    const cfgMap: Record<string, unknown> = {};
    for (const row of cfgRows) cfgMap[row.key] = row.value;

    return ok({
      enabled: cfgMap['marketing.autopilot_enabled'] === true,
      config: {
        priceBounds: cfgMap['marketing.autopilot_price_bounds'] || {},
        promo: cfgMap['marketing.autopilot_promo'] || { budgetCreditsPerRun: 0 },
        segmentNudge: cfgMap['marketing.autopilot_segment_nudge'] || { enabledBudgetPerRun: 0 },
      },
      actions,
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: admin-dashboard-v2 (Engagement + Content Revenue + At-risk + Content Production) ──
// Đọc RPC dashboard_engagement/dashboard_content_revenue/dashboard_at_risk
// (migration-dashboard-v2.sql) + đếm nhanh 3 pipeline nội dung (count=exact,
// không tải nguyên bảng — khác handleAdminContentBoard vốn tải hàng để dựng
// "recent") + channel_error_rate + dashboard_margin + js_error_top (lỗi JS
// client, migration-js-error.sql — thay phần Sentry đang gỡ dần).
async function handleAdminDashboardV2(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const to = new Date();
  const from = new Date(Date.now() - 30 * 864e5);
  const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString();

  const callRpc = async (fn: string, params: Record<string, unknown>) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: SB_HEADERS, body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`${fn}: ${await res.text()}`);
    return res.json();
  };

  try {
    const [engagement, contentRevenue, atRisk, khTotal, kh7d, ncTotal, nc7d, ytTotal, yt7d, channelHealth, margin, jsErrors, toolRevenue] = await Promise.all([
      callRpc('dashboard_engagement', { p_days: 30 }),
      callRpc('dashboard_content_revenue', { p_from: from.toISOString(), p_to: to.toISOString() }),
      callRpc('dashboard_at_risk', { p_idle_days: 14, p_min_events: 3, p_limit: 20 }),
      countExact('khao_luan?select=slug&limit=1'),
      countExact(`khao_luan?select=slug&limit=1&created_at=gte.${sevenDaysAgo}`),
      countExact('master_articles?select=slug&limit=1'),
      countExact(`master_articles?select=slug&limit=1&created_at=gte.${sevenDaysAgo}`),
      countExact('van_dap?select=id&limit=1&publish_status=eq.published'),
      countExact(`van_dap?select=id&limit=1&publish_status=eq.published&created_at=gte.${sevenDaysAgo}`),
      callRpc('channel_error_rate', { p_hours: 24 }),
      callRpc('dashboard_margin', { p_from: from.toISOString(), p_to: to.toISOString() }),
      callRpc('js_error_top', { p_hours: 24, p_limit: 30 }),
      getToolRevenue(from.toISOString()),
    ]);

    // Ghép doanh thu (toolRevenue, đọc credit_transactions) vào `by_tool`
    // (cost-only, RPC dashboard_margin) — RPC KHÔNG có vế doanh thu riêng cho
    // từng tool (chỉ 'chat' có `chat_revenue_vnd` ở object cha). Union theo
    // tool_id CẢ HAI phía: một tool có doanh thu nhưng logging cost hụt (0
    // dòng llm_usage) vẫn phải HIỆN RA — biến mất là che giấu đúng lỗ hổng
    // cần thấy, không phải dọn bảng cho gọn.
    const byToolCost = (margin as { by_tool?: { tool_id: string; requests: number; cost_vnd: number }[] })?.by_tool || [];
    const allToolIds = new Set<string>([...byToolCost.map((t) => t.tool_id), ...toolRevenue.keys()]);
    const byToolProfit = [...allToolIds].map((toolId) => {
      const c = byToolCost.find((t) => t.tool_id === toolId);
      const r = toolRevenue.get(toolId);
      const costVnd = Number(c?.cost_vnd) || 0;
      const revenueVnd = r?.revenueVnd || 0;
      return {
        tool_id: toolId,
        requests: Number(c?.requests) || 0,
        cost_vnd: costVnd,
        spend_count: r?.spendCount || 0,
        revenue_vnd: revenueVnd,
        // null (không phải 0) khi tool này KHÔNG có dòng doanh thu nào —
        // "chưa đo được" khác hẳn "lợi nhuận bằng không". Admin đọc `—`
        // thay vì tưởng nhầm tool đang hoà vốn.
        profit_vnd: r ? revenueVnd - costVnd : null,
      };
    }).sort((a, b) => (b.profit_vnd ?? -Infinity) - (a.profit_vnd ?? -Infinity) || b.cost_vnd - a.cost_vnd);

    return ok({
      engagement,
      contentRevenue,
      atRisk,
      channelHealth,
      margin: { ...(margin as object), by_tool: byToolProfit },
      jsErrors,
      content: {
        khaoLuan:  { total: khTotal, last7d: kh7d },
        nghienCuu: { total: ncTotal, last7d: nc7d },
        youtube:   { total: ytTotal, last7d: yt7d },
      },
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: my-referral (mã giới thiệu + tiến độ của CHÍNH mình) ────
// Headers: Authorization: Bearer <user_token>. shell.js gọi để gắn ?ref=<mã>
// vào link chia sẻ. CỐ Ý là endpoint có auth chứ không nhét referral_code vào
// `action=balance` (endpoint đó nhận userId qua query, không xác thực — thêm mã
// vào đó là phát mã của người khác cho bất kỳ ai đoán được userId).
/**
 * GET ?action=rail-status — trạng thái ví cho ĐỒNG HỒ ĐẾM CÂU của rail chat.
 *
 * Vì sao cần một endpoint riêng: rail muốn hiện "còn N câu hỏi" NGAY khi mở,
 * trước khi người dùng hỏi câu nào — mà để tính N thì cần cả số dư, giá một lượt
 * rail, và số lượt tặng. Ba thứ đó nằm ở ba nơi (`user_credits`, `tool_pricing`,
 * RPC `rail_free_*`). Không có endpoint này thì `shell.js` phải nhúng anon key
 * để đọc `tool_pricing`, hoặc tự viết cứng giá — mà viết cứng giá là nói sai với
 * người dùng ngay lần đổi giá đầu tiên (đúng lỗi đã xảy ra ở topup.html: FAQ ghi
 * 5 Lượng khi DB là 10).
 *
 * Trả kèm `lasoPrice` để tường hết-Lượng nói được bằng LÁ SỐ ("xem trọn 24 mục
 * — 25 Lượng") thay vì "nạp Lượng" chung chung.
 */
async function handleRailStatus(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const userToken = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  // KHÁCH CHƯA ĐĂNG NHẬP: trả số câu DÙNG THỬ còn lại thay vì 401, để đồng hồ
  // rail hiện được ngay trước câu hỏi đầu tiên. Chỉ ĐỌC, không tiêu lượt nào.
  // Không cần auth vì `anon_id` do client tự khai và chẳng mở ra quyền gì —
  // biết được số câu thử của một anon_id lạ không giúp làm gì cả.
  if (!userToken) {
    const anonId = String(sp.get('anon') || '').slice(0, 64);
    const t = await anonTrialStatus(anonId);
    return ok({
      anon: true,
      anonTrialLeft: t.left,
      anonTrialCap: t.cap,
      railPrice: await getToolPrice('rail-message'),
      lasoPrice: await getToolPrice('luan-giai-tuvi'),
      vndPerCredit: await vndPerCredit(),
      // W5: để shell.js (vùng W4) chuyển đồng hồ rail sang USD — additive.
      usdPerCredit: await usdPerCredit(),
    });
  }
  try {
    const user = await getUserFromToken(userToken);
    if (!user) return err('Invalid token', 401);
    // KHÔNG đặt tên biến trùng `vndPerCredit`: const trong cùng scope che luôn
    // hàm import, nên chính lượt gọi ở dòng dưới rơi vào TDZ.
    const [balance, railPrice, lasoPrice, freeTurns, vndRate, usdRate] = await Promise.all([
      getBalance(user.id),
      getToolPrice('rail-message'),
      getToolPrice('luan-giai-tuvi'),
      railFreeRemaining(user.id),
      vndPerCredit(),
      usdPerCredit(),
    ]);
    // Phiên ẩn danh (guest checkout) mà ví chưa đủ một câu ⇒ vẫn là khách dùng
    // thử — cùng luật `/api/v1/chat`. Trước đây bấm nút trả phí một tool là mở
    // phiên này và đồng hồ rail nhảy thẳng "Đã dùng hết lượt hỏi".
    if (user.is_anonymous && freeTurns <= 0 && railPrice != null && balance < railPrice) {
      const t = await anonTrialStatus(String(sp.get('anon') || '').slice(0, 64));
      return ok({
        anon: true,
        anonTrialLeft: t.left,
        anonTrialCap: t.cap,
        railPrice,
        lasoPrice,
        vndPerCredit: vndRate,
        usdPerCredit: usdRate,
      });
    }
    return ok({
      balance,
      railPrice: railPrice != null ? railPrice : null,
      lasoPrice: lasoPrice != null ? lasoPrice : null,
      freeTurns,
      vndPerCredit: vndRate,
      usdPerCredit: usdRate,
    });
  } catch (e) {
    return err(e instanceof Error ? e.message : 'rail-status failed', 500);
  }
}

// ── Hồ sơ "Thầy nhớ gì về con" (TẦNG 2) ──────────────────────────
// Bốn action của CHÍNH CHỦ. Mọi lượt đều giải userId TỪ TOKEN rồi mới đụng DB
// — không nhận userId trong body, vì đó là đường một người sửa hồ sơ người
// khác. Tầng store cũng luôn kèm user_id trong bộ lọc (đai an toàn thứ hai).
async function memoryUser(request: NextRequest): Promise<{ id: string } | null> {
  const t = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!t) return null;
  const u = await getUserFromToken(t);
  return u ? { id: u.id } : null;
}

async function handleMyMemory(request: NextRequest): Promise<Response> {
  const u = await memoryUser(request);
  if (!u) return err('Invalid token', 401);
  const items = await listMemory(u.id);
  return ok({ items, kinds: MEMORY_KIND_LABELS, max: MAX_MEMORY_ITEMS, maxLen: MAX_MEMORY_LEN });
}

async function handleMemoryEdit(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const u = await memoryUser(request);
  if (!u) return err('Invalid token', 401);
  const done = await editFact(u.id, String(body?.id || ''), body?.noi_dung, body?.loai);
  return done ? ok({ ok: true }) : err('Không sửa được mục này.', 400);
}

async function handleMemoryDelete(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const u = await memoryUser(request);
  if (!u) return err('Invalid token', 401);
  const done = await forgetFact(u.id, String(body?.id || ''));
  return done ? ok({ ok: true }) : err('Không tìm thấy mục này.', 404);
}

async function handleMemoryAdd(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const u = await memoryUser(request);
  if (!u) return err('Invalid token', 401);
  // nguồn 'nguoi' — chính chủ tự khai thì không được lẫn với thứ máy đoán ra.
  const r = await rememberFact(u.id, body?.loai, body?.noi_dung, 'nguoi');
  return r.ok ? ok({ ok: true }) : err('Không thêm được (nội dung quá ngắn?).', 400);
}

async function handleMyReferral(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const userToken = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!userToken) return err('Missing Authorization token', 401);
  try {
    const user = await getUserFromToken(userToken);
    if (!user) return err('Invalid token', 401);
    const uid = encodeURIComponent(user.id);
    // `tool` (tuỳ chọn) — cho widget "mời bạn" tự tính được "còn thiếu bao nhiêu
    // Lượng / cần mời mấy người" trong MỘT lượt mạng, thay vì bắt trang tự đi
    // hỏi giá + số dư ở hai nơi khác nhau (và phải nhúng anon key để đọc
    // tool_pricing).
    const tool = String(sp.get('tool') || '').slice(0, 60);
    const [credRes, refRes, reward, cap, toolPrice] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/user_credits?user_id=eq.${uid}&limit=1&select=referral_code,balance`, { cache: 'no-store', headers: SB_HEADERS }),
      fetch(`${SUPABASE_URL}/rest/v1/referrals?referrer_user_id=eq.${uid}&select=status,signup_rewarded_at,credits_to_referrer`, { cache: 'no-store', headers: SB_HEADERS }),
      getConfigValue<number>('referral.signup_bonus_referrer', 10),
      getConfigValue<number>('referral.signup_reward_cap', 20),
      tool ? getToolPrice(tool) : Promise.resolve(null),
    ]);
    const cred = credRes.ok ? (await credRes.json())[0] || null : null;
    const refs: { status?: string; signup_rewarded_at?: string | null; credits_to_referrer?: number }[] =
      refRes.ok ? await refRes.json() : [];
    // Trần thưởng đếm theo CỬA SỔ 30 NGÀY (khớp process_referral_signup) — lấy
    // tổng mọi thời sẽ báo "hết lượt mời" cho người thật ra vẫn còn.
    const since = Date.now() - 30 * 864e5;
    const rewardedRecent = refs.filter(
      (r) => r.signup_rewarded_at && Date.parse(r.signup_rewarded_at) >= since,
    ).length;
    return ok({
      code: cred?.referral_code ?? null,
      balance: cred?.balance ?? 0,
      invited: refs.length,
      rewarded: refs.filter((r) => !!r.signup_rewarded_at).length,
      rewardedRecent,
      creditsEarned: refs.reduce((s, r) => s + (r.credits_to_referrer || 0), 0),
      rewardPerInvite: Number(reward) || 0,
      cap: Number(cap) || 0,
      toolPrice,
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── POST: onboarding-sync (M3) ─────────────────────────────────
// Headers: Authorization: Bearer <user_token>. Trả trạng thái 3 nhiệm vụ và
// CỘNG NGAY phần vừa hoàn thành (xem lib/onboarding/tasks.ts).
//
// Vì sao POST chứ không GET: lượt gọi này CÓ tác dụng phụ — nó cộng Lượng vào
// ví. Để ở GET là mời trình duyệt/CDN prefetch nó, mà prefetch một endpoint
// phát tiền là loại lỗi rất khó nhìn ra.
//
// Vì sao BẮT BUỘC auth: phần thưởng gắn vào một tài khoản cụ thể; nhận `userId`
// qua body như `action=balance` đang làm là để bất kỳ ai đoán được id cũng kích
// được lượt cộng Lượng cho người khác.
//
// Trả kèm `balance` để trang cập nhật số dư trong CÙNG một lượt mạng thay vì
// phải hỏi `action=balance` ngay sau đó.
async function handleOnboardingSync(request: NextRequest): Promise<Response> {
  const userToken = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!userToken) return err('Missing Authorization token', 401);
  try {
    const user = await getUserFromToken(userToken);
    if (!user) return err('Invalid token', 401);
    // Phiên "guest checkout" (Supabase Anonymous, xem lib/billing/packages.ts
    // hoặc public/auth.js signInAnonymously) chưa phải tài khoản thật — tạo
    // được bằng cách xoá cookie, không tốn công gì, nên KHÔNG được ăn quà
    // onboarding "Khởi Hành" (cày vô hạn nếu bỏ chốt này).
    if (user.is_anonymous) return err('Lưu tài khoản (thêm email) trước khi nhận thưởng này.', 403);
    const state = await syncOnboardingTasks(user.id);
    return ok({ ...state, balance: await getBalance(user.id) });
  } catch (e) {
    return err(e instanceof Error ? e.message : 'onboarding-sync failed', 500);
  }
}

// ── POST: referral-register ────────────────────────────────────
// Body: { refCode: string }   Headers: Authorization: Bearer <user_token>
// Frontend gọi sau khi user mới đăng ký xong + có ?ref=CODE trong URL/sessionStorage.
// INSERT pending referral. Reward sẽ trigger tự động khi user nạp lần đầu (Postgres trigger).
async function handleReferralRegister(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const authHeader = request.headers.get('Authorization') || '';
  const userToken  = authHeader.replace('Bearer ', '').trim();
  if (!userToken) return err('Missing Authorization token', 401);

  const refCode = String(body.refCode || '').toUpperCase().trim();
  if (!refCode || refCode.length !== 8) return err('Invalid referral code format', 400);
  // Nguồn của mã (referral.js đọc từ utm_campaign/utm_source của link chia sẻ) —
  // chỉ dùng để gắn nhãn event, KHÔNG ảnh hưởng việc thưởng.
  const srcTool = String(body.srcTool || '').slice(0, 60) || null;
  const srcSource = String(body.srcSource || '').slice(0, 60) || null;

  try {
    const user = await getUserFromToken(userToken);
    if (!user) return err('Invalid token', 401);
    // Phiên ẩn danh (guest checkout) tạo được bằng xoá cookie — nếu cho đăng
    // ký giới thiệu thì một script tạo N phiên rồi tự giới thiệu chéo nhau là
    // đường farm thưởng referral rẻ nhất, không giới hạn.
    if (user.is_anonymous) return err('Lưu tài khoản (thêm email) trước khi dùng mã giới thiệu.', 403);

    // Chỉ ghi nhận giới thiệu cho TÀI KHOẢN MỚI. Trước đây không có chốt này:
    // một người đã có tài khoản chỉ cần mở link ?ref= của bạn là referrer được
    // thưởng ngay — vô hại khi chưa ai chia sẻ, nhưng V2.1 vừa gắn ?ref= vào
    // MỌI link chia sẻ nên đó thành đường farm rẻ nhất. 24h đủ rộng cho luồng
    // thật (đáp trang → đăng ký → SIGNED_IN, tính bằng giây).
    const createdMs = user.created_at ? Date.parse(user.created_at) : NaN;
    if (Number.isFinite(createdMs) && Date.now() - createdMs > REFERRAL_NEW_ACCOUNT_MS) {
      return ok({ success: false, settled: true, skipped: 'existing_account',
        message: 'Mã giới thiệu chỉ áp dụng cho tài khoản đăng ký mới.' });
    }

    // Lookup referrer by code
    const lookupRes = await fetch(
      `${SUPABASE_URL}/rest/v1/user_credits?referral_code=eq.${encodeURIComponent(refCode)}&select=user_id&limit=1`,
      { cache: 'no-store', headers: SB_HEADERS }
    );
    const rows: { user_id: string }[] = lookupRes.ok ? await lookupRes.json() : [];
    if (!rows.length) return err('Referral code không tồn tại', 404);

    const referrerId = rows[0].user_id;
    if (referrerId === user.id) return err('Không thể tự refer chính mình', 400);

    // INSERT (UNIQUE constraint on referee_user_id sẽ block double-refer)
    const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/referrals`, {
      method: 'POST',
      headers: { ...SB_HEADERS, 'Prefer': 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify({
        referrer_user_id: referrerId,
        referee_user_id:  user.id,
        referral_code_used: refCode,
        status: 'pending',
      }),
    });

    if (!insertRes.ok) {
      const text = await insertRes.text();
      return err('Insert failed: ' + text.slice(0, 100));
    }
    const inserted = await insertRes.json();
    if (!inserted?.length) {
      // Đã có referral cho user này (UNIQUE conflict, ignored) — không phải lỗi
      return ok({ success: true, alreadyReferred: true });
    }

    // Tầng 1: thưởng NGAY cho người giới thiệu khi referee vừa đăng ký (best-effort,
    // có cap chống farm trong process_referral_signup). Tầng 2 (30 mỗi bên) vẫn fire
    // khi referee nạp lần đầu qua trigger_referral_check_on_topup.
    let rewarded = false, creditsGranted = 0;
    try {
      const r = (await rpc('process_referral_signup', { p_referee_user_id: user.id })) as unknown;
      const first = Array.isArray(r) ? (r[0] as Record<string, unknown> | undefined) : null;
      rewarded = first?.rewarded === true;
      creditsGranted = Number(first?.credits_granted) || 0;
    } catch (e) {
      // Best-effort: thưởng hỏng KHÔNG được chặn lượt đăng ký. Nhưng phải KÊU —
      // `catch {}` rỗng ở đây đã giấu một hàm chết hẳn (42702 ambiguous column)
      // suốt 6 ngày: referral vẫn ghi sổ, tiền thì không bao giờ tới tay ai, và
      // không có dòng log nào để lần ra. Im lặng ở đường phát tiền là kiểu hỏng
      // tệ nhất — nó trông y hệt lúc chạy đúng.
      console.error('[referral-register] process_referral_signup thất bại:', e);
    }

    // Mắt xích cuối của vòng lặp viral (V2.4): mã ĐÃ ăn. tool_id = tool của link
    // chia sẻ đưa người này tới → panel Vòng Lặp Viral tính được K-factor TỪNG
    // tool. Best-effort, không chặn phản hồi.
    void logEvent({
      event_type: 'referral_signup',
      user_id: user.id,
      tool_id: srcTool,
      utm_source: srcSource,
      utm_campaign: srcTool,
      meta: { referrer_user_id: referrerId, code: refCode, rewarded, credits_granted: creditsGranted },
    });

    return ok({ success: true, referrerId, rewarded, creditsGranted, message: 'Đã ghi nhận! Người giới thiệu vừa nhận thưởng chào mừng. Khi bạn nạp Lượng lần đầu, cả hai nhận thêm 30 Lượng.' });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── MÃ KHUYẾN MÃI ──────────────────────────────────────────────
// Đường phát tiền, nên mọi chốt chặn nằm dưới DB (`promo_code_redeem`): trần
// mỗi lượt, trần tổng lượt, hạn dùng, tuổi tài khoản, và chống-đổi-hai-lần
// bằng KHOÁ CHÍNH. Tầng này chỉ làm hai việc: xác thực người gọi và dịch mã
// lý do sang câu người đọc hiểu được.
//
// ⚠️ CỐ Ý không tự kiểm gì thêm ở đây. Kiểm ở hai tầng thì hai tầng sẽ trôi
// khỏi nhau — đúng lớp lỗi đã trả giá nhiều lần trong repo này.

/** Mã lý do từ RPC → câu cho người dùng. Không rò chi tiết cấu hình ra ngoài. */
const PROMO_REASONS: Record<string, string> = {
  not_found: 'Mã không đúng. Kiểm tra lại giúp bạn nhé.',
  disabled: 'Mã này đã ngừng áp dụng.',
  expired: 'Mã này đã hết hạn.',
  exhausted: 'Mã đã hết lượt. Cảm ơn bạn đã quan tâm!',
  already_redeemed: 'Tài khoản của bạn đã dùng mã khuyến mãi rồi — mỗi tài khoản chỉ dùng được một lần.',
  account_too_old: 'Mã này chỉ dành cho tài khoản mới đăng ký.',
  need_oauth: 'Mã này chỉ áp dụng cho tài khoản đăng nhập bằng Google hoặc Facebook.',
  invalid_input: 'Mã không hợp lệ.',
};

/**
 * Thông tin CÔNG KHAI của một mã: còn dùng được không, tặng bao nhiêu Lượng.
 *
 * Dùng để ô nhập mã nói được "mã này tặng 100 Lượng" TRƯỚC khi người ta bấm —
 * và quan trọng hơn, để con số hiện ra luôn khớp DB. Viết cứng "100 Lượng"
 * trên giao diện là đúng lớp lỗi `check:prices` sinh ra để chặn: một con số CŨ
 * nguy hiểm hơn hẳn một ô đang tải, vì người ta TIN nó.
 */
async function handlePromoInfo(sp: URLSearchParams): Promise<Response> {
  const code = (sp.get('code') || '').toUpperCase().trim();
  if (!code || code.length > 40) return ok({ found: false });
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/promo_codes?code=eq.${encodeURIComponent(code)}&select=code,credits,enabled,max_uses,used_count,expires_at&limit=1`,
      { cache: 'no-store', headers: SB_HEADERS }
    );
    const rows = res.ok ? await res.json() : [];
    const r = rows[0];
    if (!r) return ok({ found: false });
    const live =
      r.enabled === true &&
      (!r.expires_at || Date.parse(r.expires_at) > Date.now()) &&
      (r.max_uses === null || r.used_count < r.max_uses);
    // KHÔNG trả `used_count`/`max_uses` ra ngoài — đó là ngân sách nội bộ.
    return ok({ found: true, code: r.code, credits: r.credits, live });
  } catch { return ok({ found: false }); }
}

// ── GET: tool-popularity ("Bằng chứng xã hội cạnh nút mua") — số người ĐÃ
// MỞ trang tool này trong 30 ngày qua. Số THẬT, đọc từ
// dashboard_tool_viewcount() (migration-tool-viewcount.sql): event 'tool_open'
// đã lọc bot + distinct theo user/anon — KHÔNG BAO GIỜ bịa số.
//
// Dưới MIN_DISPLAY thì trả `show:false` — ẩn hẳn badge thay vì hiện một con
// số nhỏ trông thảm (hay tệ hơn, tự bịa số to lên). Công khai, không cần
// đăng nhập, giống hệt `promo-info`/`social-proof-info`.
const TOOL_POPULARITY_MIN_DISPLAY = 20;
async function handleToolPopularity(sp: URLSearchParams): Promise<Response> {
  const tool = (sp.get('tool') || '').trim();
  if (!tool || tool.length > 60) return ok({ show: false });
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/dashboard_tool_viewcount`, {
      method: 'POST',
      headers: SB_HEADERS,
      body: JSON.stringify({ p_tool_id: tool, p_days: 30 }),
    });
    if (!res.ok) return ok({ show: false });
    const count = await res.json();
    const n = typeof count === 'number' ? count : 0;
    if (n < TOOL_POPULARITY_MIN_DISPLAY) return ok({ show: false });
    return ok({ show: true, count: n });
  } catch { return ok({ show: false }); }
}

async function handleAdminPromoList(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);
  try {
    const [codesRes, redRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/promo_codes?select=*&order=created_at.desc`, {
        cache: 'no-store', headers: SB_HEADERS,
      }),
      fetch(
        `${SUPABASE_URL}/rest/v1/promo_redemptions?select=code,credits_granted,redeemed_at&order=redeemed_at.desc&limit=50`,
        { cache: 'no-store', headers: SB_HEADERS }
      ),
    ]);
    const codes = codesRes.ok ? await codesRes.json() : [];
    const recent = redRes.ok ? await redRes.json() : [];
    const granted = (codes as Array<{ credits: number; used_count: number }>).reduce(
      (s, c) => s + (Number(c.credits) || 0) * (Number(c.used_count) || 0), 0
    );
    return ok({ codes, recent, grantedCredits: granted, maxCreditsPerCode: 1000 });
  } catch (e: unknown) { return err((e as Error).message); }
}

async function handlePromoRedeem(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!token) return err('Missing Authorization token', 401);

  // Chỉ chặn ca vô lý rõ ràng (rỗng / dài bất thường) để khỏi gửi rác xuống DB.
  // KHÔNG kiểm độ dài cố định như referral (8 ký tự): mã khuyến mãi do người
  // đặt tên, `TUVIMINHBAO` đã 11 ký tự.
  const code = String(body.code || '').toUpperCase().trim();
  if (!code || code.length > 40) return err('Mã không hợp lệ', 400);

  try {
    const user = await getUserFromToken(token);
    if (!user) return err('Invalid token', 401);
    // Cùng lý do chặn ở onboarding-sync/referral-register: phiên ẩn danh tạo
    // được bằng xoá cookie, không tốn công gì — cho đổi mã ở đây là mở đường
    // cày quota mã khuyến mãi (mỗi mã thường có trần lượt dùng CHUNG).
    if (user.is_anonymous) return err('Lưu tài khoản (thêm email) trước khi dùng mã khuyến mãi.', 403);

    const rows = (await rpcSafe('promo_code_redeem', { p_user_id: user.id, p_code: code })) as Array<{
      ok: boolean; reason: string; credits: number; code: string;
    }>;
    // `rpcSafe` nuốt lỗi thành mảng rỗng. Ở đường phát tiền thì im lặng là tệ
    // nhất: người dùng gõ đúng mã mà không có gì xảy ra. Nói thẳng là hỏng.
    if (!rows.length) return err('Không đổi được mã lúc này, thử lại sau giúp bạn.', 503);

    const r = rows[0];
    if (!r.ok) {
      return ok({
        success: false,
        reason: r.reason,
        message: PROMO_REASONS[r.reason] || 'Không đổi được mã này.',
        balance: await getBalance(user.id),
      });
    }

    void logEvent({
      event_type: 'promo_redeem',
      user_id: user.id,
      meta: { code: r.code, credits: r.credits },
    });

    return ok({
      success: true,
      code: r.code,
      credits: r.credits,
      balance: await getBalance(user.id),
      message: `Đã cộng ${r.credits} Lượng vào tài khoản của bạn!`,
    });
  } catch (e: unknown) { return err((e as Error).message); }
}

/** Thêm/sửa một mã. Admin only. */
async function handleAdminPromoCode(request: NextRequest, body: Record<string, unknown>): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized — admin only', 403);

  const code = String(body.code || '').toUpperCase().trim();
  if (!code || !/^[A-Z0-9_-]{3,40}$/.test(code)) {
    return err('Mã chỉ gồm chữ HOA, số, gạch ngang/dưới; 3–40 ký tự', 400);
  }
  if (body.remove === true) {
    // Xoá thì phải để FK của `promo_redemptions` (on delete restrict) chặn —
    // mã đã có người đổi thì xoá là mất dấu vết một khoản đã phát.
    const res = await fetch(`${SUPABASE_URL}/rest/v1/promo_codes?code=eq.${encodeURIComponent(code)}`, {
      method: 'DELETE', headers: SB_HEADERS,
    });
    if (!res.ok) {
      return err('Không xoá được — nhiều khả năng mã đã có người đổi. Hãy TẮT mã thay vì xoá.', 400);
    }
    return ok({ success: true, removed: code });
  }

  const credits = Number(body.credits);
  if (!Number.isInteger(credits) || credits < 0 || credits > 1000) {
    // Cùng trần với `PROMO_MAX_CREDITS` trong RPC. Kiểm ở đây để admin nhận câu
    // lỗi đọc được, thay vì một exception Postgres thô.
    return err('Số Lượng phải là số nguyên 0–1000', 400);
  }
  const row: Record<string, unknown> = {
    code,
    credits,
    enabled: body.enabled !== false,
    max_uses: body.maxUses === null || body.maxUses === '' ? null : Number(body.maxUses),
    new_account_days:
      body.newAccountDays === null || body.newAccountDays === '' ? null : Number(body.newAccountDays),
    // Mặc định BẬT khi client không gửi — đây là chốt chống lạm dụng chính,
    // không được lặng lẽ tắt chỉ vì thiếu một trường trong payload.
    require_oauth: body.requireOauth !== false,
    expires_at: body.expiresAt ? String(body.expiresAt) : null,
    note: String(body.note || '').slice(0, 300) || null,
    updated_at: new Date().toISOString(),
  };
  if (row.max_uses !== null && !Number.isInteger(row.max_uses as number)) return err('Trần lượt không hợp lệ', 400);
  if (row.new_account_days !== null && !Number.isInteger(row.new_account_days as number)) {
    return err('Số ngày không hợp lệ', 400);
  }

  // ⚠️ KHÔNG đụng `used_count` — nó là số đếm THẬT, sửa tay là mất khả năng đối
  // soát ngân sách đã phát.
  const res = await fetch(`${SUPABASE_URL}/rest/v1/promo_codes?on_conflict=code`, {
    method: 'POST',
    headers: { ...SB_HEADERS, Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  if (!res.ok) return err('Lưu hỏng: ' + (await res.text()).slice(0, 200), 400);
  return ok({ success: true, code });
}

// ── "Khoe Kết Quả" — nộp bằng chứng đã đăng FB/IG/TikTok (docs/QUEST-PLAN.md
// §3.5.1). KHÔNG có cách nào xác minh tự động một lượt đăng — Instagram không
// lộ dữ liệu screenshot/story qua API cho bên thứ ba (đã nghiên cứu trước khi
// thiết kế) — nên đây LUÔN là: user tự nộp → admin xác nhận bằng mắt → duyệt
// mới cộng Lượng. Bảng `social_post_submissions` không có policy cho
// anon/authenticated, chỉ đi qua 2 route dưới đây (service key, tự gắn
// user_id từ token — KHÔNG tin user_id do client khai). ──

const SOCIAL_PROOF_PLATFORMS = ['facebook', 'instagram', 'tiktok', 'other'];
const SOCIAL_PROOF_MEDIA_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

async function handleSocialProofSubmit(
  request: NextRequest,
  body: Record<string, unknown>
): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const user = await getUserFromToken(token);
  if (!user) return err('Cần đăng nhập', 401);

  const platform = String(body.platform || '').trim().toLowerCase();
  if (!SOCIAL_PROOF_PLATFORMS.includes(platform)) return err('platform không hợp lệ', 400);

  const url = typeof body.url === 'string' ? body.url.trim().slice(0, 500) : '';
  const mediaType = typeof body.mediaType === 'string' ? body.mediaType : '';
  const screenshotBase64 = typeof body.screenshotBase64 === 'string' ? body.screenshotBase64 : '';
  const toolId = typeof body.toolId === 'string' ? body.toolId.trim().slice(0, 80) : null;
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : null;

  if (url && !/^https?:\/\//i.test(url)) return err('Link phải bắt đầu bằng http(s)://', 400);
  const ext = SOCIAL_PROOF_MEDIA_EXT[mediaType];
  if (!url && !(screenshotBase64 && ext)) {
    return err('Cần dán link công khai, hoặc gửi ảnh chụp màn hình (PNG/JPEG/WebP)', 400);
  }

  // Cooldown: chặn nộp lại mỗi tuần (nghỉ 10 giây thì vẫn nộp được — chặn TẦN
  // SUẤT, không chặn hành vi thật). Đọc từ app_config để chỉnh không cần deploy.
  const cooldownDays = await getConfigValue('social_proof.cooldown_days', 7);
  if (cooldownDays > 0) {
    const sinceIso = new Date(Date.now() - cooldownDays * 86400000).toISOString();
    const dupRes = await fetch(
      `${SUPABASE_URL}/rest/v1/social_post_submissions?user_id=eq.${user.id}&platform=eq.${platform}` +
        `&submitted_at=gte.${sinceIso}&select=id&limit=1`,
      { headers: SB_HEADERS, cache: 'no-store' }
    );
    if (dupRes.ok) {
      const dup = (await dupRes.json()) as unknown[];
      if (dup.length) {
        return err(`Bạn vừa nộp một lượt ${platform} gần đây — thử lại sau ${cooldownDays} ngày kể từ lượt trước.`, 429);
      }
    }
  }

  let screenshotUrl: string | null = null;
  if (!url && screenshotBase64 && ext) {
    let bytes: Buffer;
    try {
      bytes = Buffer.from(screenshotBase64, 'base64');
    } catch {
      return err('Ảnh không đọc được', 400);
    }
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) return err('Ảnh trống hoặc quá 8MB', 400);
    const path = `${user.id}/${Date.now()}.${ext}`;
    const upRes = await fetch(`${SUPABASE_URL}/storage/v1/object/social-proof/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${SUPABASE_KEY}`, apikey: SUPABASE_KEY, 'Content-Type': mediaType },
      body: new Uint8Array(bytes),
    });
    if (!upRes.ok) return err('Lỗi lưu ảnh: ' + (await upRes.text()).slice(0, 200), 500);
    screenshotUrl = `${SUPABASE_URL}/storage/v1/object/public/social-proof/${path}`;
  }

  const insRes = await fetch(`${SUPABASE_URL}/rest/v1/social_post_submissions`, {
    method: 'POST',
    headers: { ...SB_HEADERS, Prefer: 'return=representation' },
    body: JSON.stringify({
      user_id: user.id,
      platform,
      url: url || null,
      screenshot_url: screenshotUrl,
      tool_id: toolId,
      note,
      status: 'pending',
    }),
  });
  if (!insRes.ok) {
    const t = await insRes.text();
    // UNIQUE(url) trùng → 23505, đọc thành "link này đã nộp rồi" thay vì lỗi kỹ thuật.
    if (t.includes('23505')) return err('Link này đã được nộp trước đó (bởi bạn hoặc người khác).', 409);
    return err('Nộp hỏng: ' + t.slice(0, 200), 400);
  }
  const rows = (await insRes.json()) as { id: string }[];
  return ok({ submitted: true, id: rows[0]?.id || null });
}

// GET: admin-social-proof — hàng đợi duyệt. Mặc định chỉ `pending` (đúng khuôn
// Media Queue/Seeding — admin nhìn thấy việc cần làm, không phải toàn bộ lịch sử).
async function handleAdminSocialProofList(request: NextRequest, sp: URLSearchParams): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const status = (sp.get('status') || 'pending').trim();
  const statusFilter = /^[a-z]+$/.test(status) ? `&status=eq.${status}` : '';
  try {
    const rowsRes = await fetch(
      `${SUPABASE_URL}/rest/v1/social_post_submissions?select=*${statusFilter}&order=submitted_at.desc&limit=60`,
      { headers: SB_HEADERS, cache: 'no-store' }
    );
    const rows = rowsRes.ok ? await rowsRes.json() : [];

    const userIds = Array.from(new Set((rows as { user_id?: string }[]).map((r) => r.user_id).filter((v): v is string => !!v)));
    const emailMap: Record<string, string> = {};
    await Promise.all(userIds.map(async (uid) => {
      try {
        const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, { cache: 'no-store',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
        });
        if (r.ok) { const u = await r.json(); if (u?.email) emailMap[uid] = u.email; }
      } catch { /* bỏ qua, hiện user_id thô */ }
    }));

    const defaultCredits = await getConfigValue('social_proof.reward_credits', 20);
    return ok({
      submissions: (rows as { user_id?: string }[]).map((r) => ({ ...r, email: r.user_id ? emailMap[r.user_id] || null : null })),
      defaultCredits,
    });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

// ── GET: my-social-proof (lịch sử "Khoe Kết Quả" của CHÍNH mình) ────
// Tab Nhiệm Vụ (`/app/tai-khoan`) cần một nơi đọc lại trạng thái các lượt đã
// nộp — trước đây nộp xong (`social-proof-submit`) là mất dấu hoàn toàn phía
// người dùng, đường đọc lại DUY NHẤT là hàng đợi ADMIN
// (`handleAdminSocialProofList`, chỉ `verifyAdmin` gọi được). Endpoint này
// CÙNG khuôn `handleMyReferral`/`handleMyMemory`: tự giải user_id TỪ TOKEN,
// KHÔNG nhận qua query — đọc lịch sử của người khác là lỗi thiết kế.
async function handleMySocialProof(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!token) return err('Missing Authorization token', 401);
  try {
    const user = await getUserFromToken(token);
    if (!user) return err('Invalid token', 401);
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/social_post_submissions?user_id=eq.${user.id}` +
        `&select=id,platform,url,screenshot_url,tool_id,note,status,reward_credits,submitted_at,reviewed_at,reject_reason` +
        `&order=submitted_at.desc&limit=30`,
      { headers: SB_HEADERS, cache: 'no-store' }
    );
    const submissions = res.ok ? await res.json() : [];
    return ok({ submissions });
  } catch (e: unknown) { return err((e as Error).message); }
}

// ── GET: my-shares (lịch sử "Chia Sẻ" của CHÍNH mình) ────────────────
// #599 gỡ nút "Khoe kết quả" (nộp bằng chứng + chờ admin duyệt) khỏi
// `.ws-fab` — quest tương ứng trong tab Nhiệm Vụ đổi sang đọc lại
// `shared_results` (bảng có sẵn từ #595, ghi `owner_user_id` mỗi lần bấm nút
// "Chia sẻ" trong workspace, `view_count` +1 mỗi lượt `/ket-qua/<id>` được
// mở). CÙNG khuôn `handleMyReferral`/`handleMySocialProof`: tự giải user_id
// TỪ TOKEN, không nhận qua query.
//
// ⚠️ `view_count` là bộ đếm THÔ — cộng cả lượt owner tự mở lại link lẫn bot
// xem trước của Facebook/Zalo/WhatsApp (chúng tự tải link để dựng preview
// NGAY khi link được dán vào khung chat, trước khi có người thật bấm xem).
// Vì vậy CHƯA dùng số này để phát thưởng — chỉ hiện cho người dùng biết
// "đã chia sẻ gì, bao nhiêu lượt xem", đúng như wording ở dưới.
async function handleMyShares(request: NextRequest): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!token) return err('Missing Authorization token', 401);
  try {
    const user = await getUserFromToken(token);
    if (!user) return err('Invalid token', 401);
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/shared_results?owner_user_id=eq.${user.id}&revoked=eq.false` +
        `&select=id,tool_id,title,kind,view_count,created_at&order=created_at.desc&limit=30`,
      { headers: SB_HEADERS, cache: 'no-store' }
    );
    const shares = res.ok ? await res.json() : [];
    return ok({ shares });
  } catch (e: unknown) { return err((e as Error).message); }
}

// POST: admin-social-proof-decide — approve qua RPC nguyên tử (cộng Lượng +
// ghi sổ trong CÙNG transaction, xem migration), reject chỉ đổi trạng thái.
async function handleAdminSocialProofDecide(
  request: NextRequest,
  body: Record<string, unknown>
): Promise<Response> {
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  const admin = await verifyAdmin(token);
  if (!admin) return err('Unauthorized', 403);

  const submissionId = String(body.submissionId || '').trim();
  const decision = String(body.decision || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(submissionId)) return err('submissionId không hợp lệ', 400);
  if (decision !== 'approve' && decision !== 'reject') return err('decision phải là approve hoặc reject', 400);

  try {
    if (decision === 'reject') {
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : null;
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/social_post_submissions?id=eq.${submissionId}&status=eq.pending`,
        {
          method: 'PATCH',
          headers: { ...SB_HEADERS, Prefer: 'return=representation' },
          body: JSON.stringify({
            status: 'rejected', reviewed_at: new Date().toISOString(),
            reviewed_by: admin.email, reject_reason: reason,
          }),
        }
      );
      if (!res.ok) return err(await res.text());
      const rows = (await res.json()) as unknown[];
      if (!rows.length) return err('Không tìm thấy lượt nộp đang chờ với id đó', 404);
      return ok({ decided: true, status: 'rejected' });
    }

    const defaultCredits = await getConfigValue('social_proof.reward_credits', 20);
    const credits = body.credits === undefined || body.credits === null
      ? defaultCredits
      : Math.max(0, Math.min(200, Math.round(Number(body.credits) || 0)));
    const credited = await rpc('social_proof_approve', {
      p_submission_id: submissionId, p_credits: credits, p_reviewer: admin.email,
    });
    if (credited === 0) return err('Lượt nộp này không còn ở trạng thái chờ duyệt (đã duyệt/từ chối trước đó)', 409);
    return ok({ decided: true, status: 'approved', credited });
  } catch (e: unknown) {
    return err((e as Error).message);
  }
}

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const body   = await parseBody(request);
  if (action === 'promo-redeem')      return handlePromoRedeem(request, body);
  if (action === 'admin-promo-code')  return handleAdminPromoCode(request, body);
  if (action === 'topup') {
    const denied = await denyUnlessOwner(request, String(body.userId || ''));
    if (denied) return denied;
    // Hoá đơn sẽ gửi từ WEBHOOK PayPal (không có cookie) ⇒ ghi ngôn ngữ khách ĐANG dùng ngay lúc mua
    // (docs/luat/email.md "Ngôn ngữ email"). Best-effort, không chặn đơn.
    await saveUserLocale(String(body.userId || ''), localeFromCookieHeader(request.headers.get('cookie')));
    return handleTopup(body, localePrefix(requestLocale(request)));
  }
  if (action === 'capture')           return handleCapture(body);
  if (action === 'deduct')            return handleDeduct(request, body);
  if (action === 'admin-grant')       return handleAdminGrant(request, body);
  if (action === 'admin-set-config')  return handleAdminSetConfig(request, body);
  if (action === 'admin-save-package') return handleAdminSavePackage(request, body);
  if (action === 'admin-create-user') return handleAdminCreateUser(request, body);
  if (action === 'admin-cron-trigger') return handleAdminCronTrigger(request, body);
  if (action === 'admin-channel-broadcast') return handleAdminChannelBroadcast(request, body);
  if (action === 'admin-nudge-user') return handleAdminNudgeUser(request, body);
  if (action === 'admin-media-decide') return handleAdminMediaDecide(request, body);
  if (action === 'social-proof-submit') return handleSocialProofSubmit(request, body);
  if (action === 'admin-social-proof-decide') return handleAdminSocialProofDecide(request, body);
  if (action === 'admin-content-edit') return handleAdminContentEdit(request, body);
  if (action === 'admin-seeding-group') return handleAdminSeedingGroup(request, body);
  if (action === 'admin-seeding-draft') return handleAdminSeedingDraft(request, body);
  if (action === 'admin-backlink-prospect') return handleAdminBacklinkProspect(request, body);
  if (action === 'admin-backlink-content') return handleAdminBacklinkContent(request, body);
  if (action === 'admin-backlink-link') return handleAdminBacklinkLink(request, body);
  if (action === 'admin-backlink-run') return handleAdminBacklinkRun(request, body);
  if (action === 'admin-growth-account') return handleAdminGrowthAccount(request, body);
  if (action === 'admin-khao-luan-topics') return handleAdminKhaoLuanTopics(request, body);
  if (action === 'admin-nghien-cuu-topics') return handleAdminNghienCuuTopics(request, body);
  if (action === 'admin-topic-queue-delete') return handleAdminTopicQueueDelete(request, body);
  if (action === 'admin-mcp-update') return handleAdminMcpUpdate(request, body);
  if (action === 'admin-users-upsert') return handleAdminUsersUpsert(request, body);
  if (action === 'admin-users-set-active') return handleAdminUsersSetActive(request, body);
  if (action === 'create-bank')       return (await denyUnlessOwner(request, String(body.userId || ''))) ?? handleCreateBank(body);
  if (action === 'create-momo')       return (await denyUnlessOwner(request, String(body.userId || ''))) ?? handleCreateMomo(body);
  if (action === 'referral-register') return handleReferralRegister(request, body);
  if (action === 'onboarding-sync')   return handleOnboardingSync(request);
  if (action === 'memory-edit')       return handleMemoryEdit(request, body);
  if (action === 'memory-delete')     return handleMemoryDelete(request, body);
  if (action === 'memory-add')        return handleMemoryAdd(request, body);
  return err('Invalid action.', 400);
}
