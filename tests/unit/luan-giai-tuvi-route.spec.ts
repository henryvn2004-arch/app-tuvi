// Trang "Luận Giải Tử Vi" — route /api/luan-giai-tuvi. Thuần Node: fetch (Supabase) bị thay bằng bản giả.
// Khoá 4 luật tiền: (1) chưa đăng nhập ⇒ 401, (2) slug phải ràng với ĐÚNG lá số, (3) CHỐT THANH TOÁN TRƯỚC khi ghép
// (chưa trả + lá số hỏng vẫn là 402, không phải 5xx), (4) đã thu mà không dựng được bản đủ ⇒ ẩn bài luận + hoàn Lượng qua add_credits.
import './_sb-env';
import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { join } from 'path';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/luan-giai-tuvi/route';
import { handleLuanGiaiTuvi, defaultDeps, type LuanGiaiTuviDeps } from '@/lib/composer/luan-giai-tuvi-handler';
import { luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
import { computeLaso, formatLaSoV2 } from '@/lib/engine/laso';

const req = createRequire(join(process.cwd(), 'package.json'));
const VT = req('./public/tools-shared/vn-timezone.js');

const NAM_XEM = 2026;
const G = 'nu' as const;
const vn = VT.toVnHour(8, 30, 420, 15, 3, 1990);
const BIRTH = { day: 15, month: 3, year: 1990, hour: vn.h, minute: vn.m, country: 'VN', tz: null };
const TEXT = formatLaSoV2(
  computeLaso({ day: 15, month: 3, year: 1990, hourBranch: VT.hourMinToGioIdx(vn.h, vn.m), gender: G, lich: 'vn' }, NAM_XEM).ls!,
);

interface Net {
  calls: string[];
  owned: Set<string>;
  charged: number;
  addCredits: { p_user_id: string; p_amount: number }[];
}
let net: Net;
const realFetch = globalThis.fetch;

test.beforeEach(() => {
  net = { calls: [], owned: new Set(), charged: 190, addCredits: [] };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    net.calls.push(url);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
    if (url.includes('/auth/v1/user')) {
      const h = new Headers(init?.headers);
      return h.get('authorization') === 'Bearer good' ? json({ id: 'u1', is_anonymous: false }) : json({}, 401);
    }
    if (url.includes('/rpc/add_credits')) {
      net.addCredits.push(JSON.parse(String(init?.body)));
      return json({});
    }
    if (url.includes('app_config?key=eq.ops.auto_refund')) return json([{ value: { enabled: true, dailyCapCredits: 100000 } }]);
    if (url.includes('credit_transactions')) {
      if (url.includes('type=eq.refund')) return json([]); // chưa hoàn lần nào
      if (url.includes('slug=in.(')) {
        // hasAnySlugAccess
        const hit = [...net.owned].some((s) => decodeURIComponent(url).includes(`"${s}"`));
        return json(hit ? [{ id: 1 }] : []);
      }
      if (url.includes('amount=lt.0')) return json([{ amount: -net.charged }]); // chargedFor
      if (init?.method === 'POST') return json({});
      return json([]);
    }
    return json([]);
  }) as typeof fetch;
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

function call(body: Record<string, unknown>, auth: string | null = 'good') {
  return POST(
    new NextRequest('http://localhost/api/luan-giai-tuvi', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
      body: JSON.stringify(body),
    }),
  );
}
const good = (over: Record<string, unknown> = {}) => ({
  slug: luanGiaiTuviSlug(TEXT, G, NAM_XEM),
  laSoText: TEXT,
  gioiTinh: G,
  namXem: NAM_XEM,
  birth: BIRTH,
  ...over,
});

test('slug bắt đầu bằng đúng tool_id và ràng với lá số/giới tính/năm xem', () => {
  const s = luanGiaiTuviSlug(TEXT, G, NAM_XEM);
  expect(s.startsWith('luan-giai-tuvi-')).toBe(true);
  expect(luanGiaiTuviSlug(TEXT, 'nam', NAM_XEM)).not.toBe(s);
  expect(luanGiaiTuviSlug(TEXT, G, NAM_XEM + 1)).not.toBe(s);
  expect(luanGiaiTuviSlug(TEXT + ' ', G, NAM_XEM)).not.toBe(s);
});

test('chưa đăng nhập ⇒ 401, không đụng sổ tiền', async () => {
  const res = await call(good(), null);
  expect(res.status).toBe(401);
  expect(net.calls.some((u) => u.includes('credit_transactions'))).toBe(false);
});

test('slug của lá số khác ⇒ 400 (không đem slug đã mua sang lá số khác)', async () => {
  net.owned.add(luanGiaiTuviSlug('lá số khác', G, NAM_XEM));
  const res = await call(good({ slug: luanGiaiTuviSlug('lá số khác', G, NAM_XEM) }));
  expect(res.status).toBe(400);
});

test('CHƯA TRẢ ⇒ 402 và KHÔNG có chương nào — kể cả khi lá số sẽ hỏng (thanh toán chốt TRƯỚC khi ghép)', async () => {
  const bad = 'lá số hỏng không khớp';
  const res = await call(good({ laSoText: bad, slug: luanGiaiTuviSlug(bad, G, NAM_XEM) }));
  expect(res.status).toBe(402); // không phải 500 ⇒ chưa chạy tới bước ghép
  expect(JSON.stringify(await res.json())).not.toContain('chapters');
  expect(net.addCredits).toHaveLength(0);
});

test('ĐÃ TRẢ ⇒ 200 với đủ 23 chương theo thứ tự, không tự trừ/hoàn gì', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const res = await call(good());
  expect(res.status).toBe(200);
  const d = await res.json();
  expect(d.engine).toBe('composer');
  expect(d.chapters).toHaveLength(23);
  expect(d.chapters.map((c: { n: number }) => c.n)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));
  for (const c of d.chapters) {
    expect(c.markdown.trim().length, `chương ${c.n} rỗng`).toBeGreaterThan(100);
    expect(c.key && c.title).toBeTruthy();
    expect(c.markdown).not.toMatch(/\{[a-z_]+\}|undefined|NaN|\[object/);
  }
  expect(net.addCredits).toHaveLength(0);
  // Mở lại cùng lá số: vẫn 200, vẫn không động tới ví (route không bao giờ trừ — việc trừ là của /api/payment).
  expect((await call(good())).status).toBe(200);
  expect(net.addCredits).toHaveLength(0);
});

test('ĐÃ TRẢ nhưng lá số client lệch server ⇒ ẩn bài luận + HOÀN Lượng qua add_credits', async () => {
  const bad = TEXT.replace('Cục:', 'Cục (sửa):');
  const slug = luanGiaiTuviSlug(bad, G, NAM_XEM);
  net.owned.add(slug);
  const res = await call(good({ laSoText: bad, slug }));
  expect(res.status).toBeGreaterThanOrEqual(500);
  const d = await res.json();
  expect(d.chapters).toBeUndefined();
  // Cờ `refunded` trong body do refundIfSystemFailure gắn bằng `import('next/server')` động — trình chạy test thuần Node
  // không resolve được import đó (chỉ ở môi trường test, prod bundle bình thường), nên khoá bằng chính lệnh hoàn tiền:
  expect(net.addCredits).toEqual([{ p_user_id: 'u1', p_amount: 190 }]);
});

test('ĐÃ TRẢ nhưng thiếu birth/ngoài bảng âm lịch ⇒ cũng hoàn, không hiện bản thiếu', async () => {
  for (const over of [{ birth: { ...BIRTH, year: 1899 } }, { birth: { ...BIRTH, hour: 'x' } }]) {
    net.addCredits.length = 0;
    net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
    const res = await call(good(over));
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect((await res.json()).chapters).toBeUndefined();
    expect(net.addCredits).toHaveLength(1);
  }
});

// ── Nhánh KHÔNG tới được bằng dữ liệu thật: tiêm `compose` / công tắc vào handler (mặc định = bản thật) ──
function callWith(deps: Partial<LuanGiaiTuviDeps>, body: Record<string, unknown> = good()) {
  return handleLuanGiaiTuvi(
    new NextRequest('http://localhost/api/luan-giai-tuvi', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer good' },
      body: JSON.stringify(body),
    }),
    { ...defaultDeps, ...deps },
  );
}
const stub = (r: ReturnType<LuanGiaiTuviDeps['compose']>) => (() => r) as LuanGiaiTuviDeps['compose'];

test('compose báo thiếu khối (thong_ke.thieu>0 ⇒ ok:false) ⇒ ẩn bài + HOÀN 190 qua add_credits', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const res = await callWith({ compose: stub({ ok: false, reason: 'thieu-khoi:3' }) });
  expect(res.status).toBe(500);
  expect((await res.json()).chapters).toBeUndefined();
  expect(net.addCredits).toEqual([{ p_user_id: 'u1', p_amount: 190 }]);
});

test('compose báo chương rỗng ⇒ ẩn + hoàn', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const res = await callWith({ compose: stub({ ok: false, reason: 'chuong-rong:7' }) });
  expect(res.status).toBe(500);
  expect(net.addCredits).toHaveLength(1);
});

test('compose NÉM lỗi ⇒ ẩn + hoàn (không để lọt 500 trần không hoàn)', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const res = await callWith({
    compose: () => {
      throw new Error('boom');
    },
  });
  expect(res.status).toBe(500);
  expect((await res.json()).chapters).toBeUndefined();
  expect(net.addCredits).toEqual([{ p_user_id: 'u1', p_amount: 190 }]);
});

test('công tắc luan_giai.composer=off ⇒ 503 + hoàn, KHÔNG gọi compose', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  let composed = 0;
  const res = await callWith({
    composerOn: async () => false,
    compose: (() => {
      composed++;
      return { ok: false, reason: 'x' };
    }) as LuanGiaiTuviDeps['compose'],
  });
  expect(res.status).toBe(503);
  expect((await res.json()).error).toMatch(/tạm dừng/);
  expect(composed).toBe(0);
  expect(net.addCredits).toEqual([{ p_user_id: 'u1', p_amount: 190 }]);
});

test('công tắc off nhưng CHƯA TRẢ ⇒ vẫn 402 (thanh toán chốt trước công tắc), không hoàn gì', async () => {
  const res = await callWith({ composerOn: async () => false });
  expect(res.status).toBe(402);
  expect(net.addCredits).toHaveLength(0);
});

test('đọc công tắc ném lỗi ⇒ cứ chạy bình thường (người đã trả không kẹt vì config lỗi)', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const res = await callWith({
    composerOn: async () => {
      throw new Error('config down');
    },
  });
  expect(res.status).toBe(200);
  expect((await res.json()).chapters).toHaveLength(23);
  expect(net.addCredits).toHaveLength(0);
});

// ── Chương 1 miễn phí (`preview:true`): không đăng nhập, không chạm sổ tiền, chương khoá không rời server ──
test('XEM THỬ không đăng nhập ⇒ 200, đúng chương 1 có chữ, 22 chương còn lại CHỈ có mục lục, không đụng sổ tiền', async () => {
  const res = await call(good({ preview: true, slug: undefined }), null);
  expect(res.status).toBe(200);
  const d = await res.json();
  expect(d.preview).toBe(true);
  expect(d.chapters).toHaveLength(1);
  expect(d.chapters[0].n).toBe(1);
  expect(d.chapters[0].markdown.trim().length).toBeGreaterThan(100);
  expect(d.locked.map((c: { n: number }) => c.n)).toEqual(Array.from({ length: 22 }, (_, i) => i + 2));
  for (const c of d.locked) {
    expect(Object.keys(c).sort()).toEqual(['key', 'n', 'title']);
    expect(c.title).toBeTruthy();
  }
  expect(net.calls.some((u) => u.includes('credit_transactions') || u.includes('add_credits'))).toBe(false);
  expect(net.addCredits).toHaveLength(0);
});

test('XEM THỬ: chữ của chương 2–23 KHÔNG có trong phản hồi (so với bản đầy đủ đã trả)', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const full = await (await call(good())).json();
  const raw = await (await call(good({ preview: true }), null)).text();
  for (const c of full.chapters.filter((x: { n: number }) => x.n > 1)) {
    // lấy một đoạn văn thân bài dài (không phải dòng meta) làm dấu vân tay
    const para = c.markdown.split(/\n{2,}/).map((s: string) => s.trim()).filter((s: string) => s.length > 80 && !/^[|>*]/.test(s))[0];
    if (para) expect(raw, `chương ${c.n} rò chữ`).not.toContain(JSON.stringify(para.slice(0, 60)).slice(1, -1));
  }
});

test('XEM THỬ khi bộ ghép hỏng ⇒ 500, không hoàn/không trừ gì; công tắc off ⇒ 503', async () => {
  const r1 = await callWith({ compose: stub({ ok: false, reason: 'thieu-khoi:1' }) }, good({ preview: true }));
  expect(r1.status).toBe(500);
  const r2 = await callWith({ composerOn: async () => false }, good({ preview: true }));
  expect(r2.status).toBe(503);
  expect(net.addCredits).toHaveLength(0);
  expect(net.calls.some((u) => u.includes('credit_transactions'))).toBe(false);
});

test('XEM THỬ thiếu lá số ⇒ 400', async () => {
  const res = await call({ preview: true, gioiTinh: G, namXem: NAM_XEM }, null);
  expect(res.status).toBe(400);
});

test('preview khác `true` (chuỗi "1") KHÔNG mở đường miễn phí — chưa đăng nhập vẫn 401', async () => {
  const res = await call(good({ preview: '1' }), null);
  expect(res.status).toBe(401);
});
