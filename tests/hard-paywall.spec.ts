// Hard paywall — luồng khách từ quảng cáo trên /app/luan-giai (2026-09-06).
//
// KHÔNG gọi model thật: mọi API bị `page.route` chặn và trả shape đầy đủ, nên
// bài kiểm chạy được trên preview/prod mà không tốn một đồng token nào và không
// đụng vào `preview.free_runs` của người thật.
//
// ⚠️ Stub bảng giá PHẢI có dữ liệu thật: đọc hụt giá thì paywall fail-closed,
// `lockPreview` bỏ dựng tường — mà `#lgUnlock` là div rỗng khai sẵn trong HTML
// nên mọi assert "tường tồn tại" vẫn xanh. Đó là đo nhầm đường lùi.
//
// ⚠️ CỐ Ý KHÔNG giả cờ `navigator.webdriver`: để `track.js` tự no-op đúng như
// khi người thật chặn đo. Định danh cho cầu dao xem trước phải sống được trong
// ca đó (xem `_previewAnonId` trong app-luan-giai.html) — chính bài kiểm này
// bắt được lỗi khi nó còn đọc `Track.anonId`.

import { test, expect, type Page } from '@playwright/test';

// 🔴 CHẠY Ở TRẠNG THÁI CHƯA ĐĂNG NHẬP — bắt buộc, không phải cho tiện.
// `playwright.config.ts` gắn `storageState: tests/.auth/user.json` cho project
// chromium, tức mặc định MỌI bài kiểm chạy như người ĐÃ đăng nhập. Nhưng luồng
// PR này dựng cho khách nguội từ quảng cáo, và `_renderUnlockBlock` rẽ HAI
// nhánh khác hẳn theo `_lgLoggedIn()`: đã đăng nhập → một nút phẳng; chưa →
// `TuviPaywall.lockPreview` dựng `.tpw-lock`. Để mặc định thì bài kiểm đo nhánh
// KHÔNG phải nhánh nó nói tới, và đỏ trên CI trong khi xanh ở máy.
//
// 🪤 CÁCH SAI ĐÃ THỬ (đo trên CI, 5/5 đỏ): `test.use({ storageState: {cookies:
// [], origins: []} })`. Cùng cái file `tests/.auth/user.json` đó chở HAI thứ —
// phiên đăng nhập của APP **và cookie `_vercel_jwt`**, tức vé qua cửa Vercel
// Authentication của preview (xem `tests/auth.setup.ts`). Xoá sạch storageState
// là vứt luôn vé, mọi lượt `goto` đâm vào tường đăng nhập của Vercel.
//
// 🪤 Xoá phiên khỏi localStorage cũng KHÔNG đủ: `auth.js` có đường lùi sang
// cookie JS rồi cookie server khi localStorage trống (chống iOS ITP).
//
// CÁCH ĐÚNG: khoá `window.Auth` ở trạng thái CHƯA đăng nhập bằng
// `defineProperty writable:false` — đúng kỹ thuật CLAUDE.md ghi cho việc ghim
// `Auth` (gán thường bị chính `auth.js` đè lúc nó nạp). Cookie Vercel giữ
// nguyên, chỉ trạng thái đăng nhập của APP bị ghim.

/** Các lượt gọi `/api/lasotuvi` mà stub bắt được, gắn vào chính `page`. */
type PreviewCall = { phan: number; anonId?: string };
type PageWithCalls = Page & { __calls: PreviewCall[] };
const calls = (page: Page): PreviewCall[] => (page as PageWithCalls).__calls;

// Stub ĐẦY ĐỦ shape mà client đọc — stub thiếu trường thì bài kiểm xanh oan vì
// nó đo đường lùi chứ không đo đường thật (bẫy đã ghi trong CLAUDE.md).
async function stubApis(page: Page, opts?: { blockPreview?: boolean; blockReason?: string }) {
  opts = opts || {};
  const recorded: PreviewCall[] = [];
  (page as PageWithCalls).__calls = recorded;

  // Catch-all ĐỨNG TRƯỚC (page.route đăng ký SAU được ưu tiên).
  await page.route('**/rest/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  // 🪤 Bảng giá phải trả DỮ LIỆU THẬT: đọc hụt giá thì paywall fail-closed —
  // `lockPreview` bỏ dựng tường và mở hộp "Chưa đọc được bảng giá". Bài kiểm
  // vẫn xanh vì `#lgUnlock` là div rỗng có sẵn ⇒ đo nhầm đường lùi.
  await page.route('**/rest/v1/tool_pricing**', (r) => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([{ tool_id: 'laso', label: 'Luận Giải Lá Số', credits: 150, credits_per_part: 12, parts: 13, is_free: false, sort_order: 1 }]) }));
  await page.route('**/rest/v1/credit_packages**', (r) => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([{ package_id: '50', credits: 250, amount_vnd: 199000, label: 'Khởi Đầu' }]) }));
  await page.route('**/api/search', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ docs: '' }) }));
  // Pha 4 (2026-09-17, hard-paywall.spec.ts): phần khoá nay hiện văn MẪU thật
  // bị blur (`buildLockedPlaceholderHtml` → `_laSoDummy`) thay vì vạch xám —
  // stub CỐ ĐỊNH, không phụ thuộc `public/samples/laso-dummy.json` thật (nội
  // dung đó do LLM sinh, đổi theo lượt gen-tool-sample.mjs).
  const DUMMY_PHAN = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  const laSoDummy: Record<string, string> = {};
  for (const p of DUMMY_PHAN) laSoDummy[String(p)] = `**Câu mẫu phần ${p}**\n\nVăn mẫu của lá số MẪU cho phần ${p}, đủ dài để không rỗng.`;
  await page.route('**/samples/laso-dummy.json', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(laSoDummy) }));
  await page.route('**/api/payment**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ hasAccess: false, balance: 0 }) }));
  await page.route('**/api/track**', (r) => r.fulfill({ status: 200, body: '{}' }));
  // Tầng hook kể chuyện (`HookLayer.run()`, 2026-09-17) tự gọi
  // `/api/hook-narrative` ngay sau `mountHook()` — KHÔNG stub thì bài kiểm gọi
  // THẬT tới model và tiêu THẬT một suất `preview.free_runs`, đúng cái luật ở
  // đầu file cấm. `allowed:false` không kèm `reason` cầu dao là đủ: client tự
  // ẨN HẲN khối hook (2026-09-21, bỏ fallback fact-card deterministic cũ),
  // không đổi gì các assertion phía dưới (không bài kiểm nào đo tầng hook).
  await page.route('**/api/hook-narrative**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ allowed: false }) }));

  await page.route('**/api/lasotuvi**', async (r) => {
    const body = JSON.parse(r.request().postData() || '{}');
    recorded.push(body);
    if (opts.blockPreview && body.phan <= 1) {
      const denyBody: { error: string; reason?: string } = { error: 'Đã hết lượt xem trước miễn phí.' };
      if (opts.blockReason) denyBody.reason = opts.blockReason;
      return r.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify(denyBody) });
    }
    return r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ luanGiai: '**Chữ AI của phần ' + body.phan + '**\n\nNội dung thật.', chartData: null, phan: body.phan }),
    });
  });
}

async function run(page: Page) {
  // Ghim CHƯA đăng nhập — xem khối chú thích đầu file. Phủ đúng 8 hàm mà trang
  // + shell + paywall thật sự gọi (`grep -oh 'Auth\.[a-zA-Z]*'`), không nhiều
  // hơn: stub thừa thì che mất lỗi, stub thiếu thì trang ném lỗi ở chỗ khác.
  await page.addInitScript(() => {
    const loggedOut = {
      isLoggedIn: () => false,
      isRestoring: () => false,
      getUser: () => null,
      getSession: () => null,
      getFreshToken: async () => null,
      refresh: async () => null,
      require: (cb?: () => void) => { void cb; },
      signInAnonymously: async () => false,
    };
    Object.defineProperty(window, 'Auth', { value: loggedOut, writable: false, configurable: false });
  });
  // KHÔNG giả cờ webdriver: để track.js no-op ĐÚNG như khi người thật chặn đo.
  // Đây chính là ca phải chạy được — anonId của paywall không được phụ thuộc Track.
  await page.goto('/app-luan-giai.html');
  // Điền qua `TuviForm.setData` chứ không gõ vào từng ô: ngày/tháng/năm là
  // <select> do tuvi-form.js dựng, và hình dạng form đó đổi thì bài kiểm gãy vì
  // một lý do chẳng liên quan gì tới paywall.
  await page.waitForFunction(() => {
    const w = window as unknown as { TuviForm?: unknown; doLuan?: unknown };
    return !!w.TuviForm && typeof w.doLuan === 'function';
  });
  await page.evaluate(() => {
    const w = window as unknown as {
      TuviForm: { setData(d: Record<string, unknown>): void };
      doLuan(): void;
    };
    w.TuviForm.setData({ hoten: 'Kiểm Thử', gioitinh: 'nam', ngay: 15, thang: 6, nam: 1990, gioHour: 9, gioPhut: 0, gioIdx: 5 });
    w.doLuan();
  });
  await page.waitForSelector('#lgBody .sec', { timeout: 15000 });
}

// 💰 Pha 2 (2026-09-14): auto-open GỠ dựa trên số đo (docs/nhat-ky/2026-09.md
// mục "Pha 2 vá phễu conversion") — laso 30 ngày chỉ ~6% người mở trang nhập
// được form vì bản mẫu tự bung chiếm màn hình đầu. Sau đó (2026-09-17) bỏ hẳn
// box "Xem bản mẫu" tương tác (`#sampCta`/`#sampBar`/`#btnSample`) khỏi trang
// — nó trùng với box "Tải PDF" tĩnh cùng cột phụ (xem mục "Dọn 3 chỗ trùng
// xem/tải bản mẫu" trong nhật ký). Bài kiểm chỉ còn giữ phần vẫn đúng: form
// là màn hình đầu khi vào trang, và `#sampCta` không còn tồn tại trong DOM.
// Bước 6 (2026-09-22): #birthPanel chuyển ẩn mặc định — hội thoại trong rail
// (#chat) mới là màn hình đầu THẬT (chat-first, xem nhật ký "Chat-first bước
// 6"). Form cũ vẫn tồn tại nguyên vẹn, chỉ lùi thành đường "Sửa" sau kết quả.
// Đợt 2 (2026-12-16, Henry "Hỏi Thầy: ẩn hẳn"): lối chat tắt (shell.js `CHAT_ENABLED=false`) ⇒ rail bị giấu và
// `TuviForm.renderChat()` mở lại form tĩnh `#birthPanel` — form mới là màn hình đầu.
test('form tĩnh là màn hình đầu khi vào trang, rail chat bị giấu', async ({ page }) => {
  await stubApis(page);
  await page.goto('/app-luan-giai.html');
  await expect(page.locator('#birthPanel')).toBeVisible();
  await expect(page.locator('#birthPanel #btnGo')).toBeVisible();
  await expect(page.locator('#shell-rail')).toBeHidden();
  await expect(page.locator('#sampCta')).toHaveCount(0);
});

test('phần 1 sinh chữ THẬT, phần 2+ hiện văn MẪU bị blur', async ({ page }) => {
  await stubApis(page);
  await run(page);
  await expect(page.locator('#claude-content-1')).toContainText('Chữ AI của phần 1', { timeout: 15000 });

  // Đúng 1 lượt gọi model (FREE_PHAN=1 — dời từ 2, xem lasotuvi/route.ts
  // 2026-09-18: tầng hook kể chuyện giờ chiếm suất mà phần 2 văn xuôi từng
  // dùng), đúng phần 1, có mang anonId.
  const parts = calls(page).map((c: PreviewCall) => c.phan).sort();
  expect(parts).toEqual([1]);
  expect(calls(page)[0].anonId).toBeTruthy();

  // Phần 2+: văn MẪU (từ /samples/laso-dummy.json, stub ở trên) bị mờ bằng
  // .tpw-real-lock — KHÔNG còn vạch xám .tpw-ph, và KHÔNG phải dữ liệu THẬT
  // của chính lá số vừa nhập (điểm số, tên "Kiểm Thử").
  await expect(page.locator('#sec-2 .tpw-real-lock')).toBeVisible();
  await expect(page.locator('#sec-2 .tpw-real-lock')).toContainText('Câu mẫu phần 2');
  const sec2 = await page.locator('#sec-2 .card').innerText();
  expect(sec2).not.toMatch(/\/10/);
  expect(sec2).not.toContain('Kiểm Thử');
  expect(await page.locator('#lgBody .tpw-real-lock').count()).toBe(12);
  expect(await page.locator('#lgBody .tpw-ph').count()).toBe(0);
});

test('văn mẫu chưa nạp được (lỗi mạng) → về đúng ô giữ chỗ cũ, không chặn trang', async ({ page }) => {
  await stubApis(page);
  await page.route('**/samples/laso-dummy.json', (r) => r.fulfill({ status: 500, body: 'err' }));
  await run(page);
  await expect(page.locator('#sec-2 .tpw-ph')).toBeVisible();
  expect(await page.locator('#lgBody .tpw-real-lock').count()).toBe(0);
});

test('tường + câu căng thẳng đứng NGAY DƯỚI phần 1', async ({ page }) => {
  await stubApis(page);
  await run(page);
  await expect(page.locator('#lgTension')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#lgTension')).toContainText('/10');
  // Tường phải DỰNG THẬT, không phải cái div rỗng khai sẵn trong HTML.
  await expect(page.locator('#lgUnlock .tpw-lock')).toBeVisible();
  await expect(page.locator('#lgUnlock')).toContainText('150 Lượng');   // khách vô danh cũng phải thấy GIÁ
  await expect(page.locator('.tpw-overlay')).toHaveCount(0);   // không có hộp "chưa đọc được bảng giá"

  const order = await page.evaluate(() => {
    const ids = ['sec-1', 'lgTension', 'lgUnlock', 'sec-2'];
    const els = ids.map((i) => document.getElementById(i));
    if (els.some((e) => !e)) return 'MISSING';
    const seq = els as HTMLElement[];
    return seq.every((e, i) => i === 0 || !!(seq[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING))
      ? 'OK' : 'SAI THỨ TỰ';
  });
  expect(order).toBe('OK');
});

test('cầu dao chặn xem trước không rõ lý do → im lặng, tường vẫn nguyên', async ({ page }) => {
  await stubApis(page, { blockPreview: true });
  await run(page);
  await page.waitForTimeout(1200);
  // Hỏng phần 1 thì KHÔNG đốt tiếp phần 2.
  expect(calls(page).map((c: PreviewCall) => c.phan)).toEqual([1]);
  await expect(page.locator('#claude-content-1')).toBeHidden();
  await expect(page.locator('#lgUnlock')).toBeVisible();
  await expect(page.locator('.laso-error')).toHaveCount(0);
  // Không `reason` (giả lập lỗi hệ thống/mạng, không phải hết quota CHẮC
  // CHẮN) → KHÔNG bật popup mời trả phí. Xem luật "Hỏng thì IM" ở đầu
  // `_runFreePreview` (app-luan-giai.html) — chỉ 3 lý do key_cap/ip_cap/
  // global_cap mới đủ chắc để phá vỡ sự im lặng đó.
  await expect(page.locator('.tpw-overlay')).toHaveCount(0);
});

test('hết trần đời xem trước (key_cap) → bật popup mời trả phí', async ({ page }) => {
  await stubApis(page, { blockPreview: true, blockReason: 'key_cap' });
  await run(page);
  await page.waitForTimeout(1200);
  expect(calls(page).map((c: PreviewCall) => c.phan)).toEqual([1]);
  await expect(page.locator('#claude-content-1')).toBeHidden();
  await expect(page.locator('#lgUnlock')).toBeVisible();
  // Popup chỉ giải thích + dẫn thẳng vào trả phí — TUYỆT ĐỐI không được hứa
  // thêm lượt xem miễn phí nào (trần đời khoá theo CHUNG một pKey, đăng nhập
  // không sinh thêm suất ở policy hiện tại).
  await expect(page.locator('.tpw-overlay')).toBeVisible();
  await expect(page.locator('.tpw-overlay')).not.toContainText(/đăng nhập để (xem|có) thêm|thêm lượt|miễn phí thêm/i);
  await page.locator('.tpw-overlay .tpw-btn.ok').click();
  await expect(page.locator('.tpw-overlay')).toHaveCount(0);
  // CTA cuộn tới đúng tấm tường thật (`#lgUnlock`), không dựng UI trả phí
  // riêng — tường đã có sẵn giá + nút mở khoá thật.
  await expect(page.locator('#lgUnlock')).toBeInViewport();
});

test('trả tiền xong: KHÔNG sinh lại phần đã đọc free, tường không bị xoá', async ({ page }) => {
  await stubApis(page);
  await page.route('**/api/save-laso', (r) => r.fulfill({ status: 200, body: '{}' }));
  await run(page);
  await expect(page.locator('#claude-content-1')).toContainText('Chữ AI của phần 1', { timeout: 15000 });
  calls(page).length = 0;

  // Bỏ qua requireCredits (đã có bài kiểm riêng cho đường tiền) — cái cần đo ở
  // đây là chuyện xảy ra SAU khi trừ tiền thành công.
  await page.evaluate(() => (window as unknown as { _startLuanGiaiAI(): Promise<void> })._startLuanGiaiAI());
  await page.waitForFunction(() => /hoàn tất|lỗi/.test(document.getElementById('lgProgress')!.textContent!), { timeout: 30000 });

  const parts = calls(page).map((c: PreviewCall) => c.phan).sort((a: number, b: number) => a - b);
  expect(parts).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);   // chỉ phần 1 KHÔNG chạy lại (FREE_PHAN=1)

  // renderLuan(...,true) ghi đè #lgBody — hai node tĩnh phải sống sót.
  await expect(page.locator('#lgUnlock')).toHaveCount(1);
  await expect(page.locator('#lgTension')).toHaveCount(1);
  await expect(page.locator('#claude-content-1')).toContainText('Chữ AI của phần 1');
  await expect(page.locator('#claude-content-2')).toContainText('Chữ AI của phần 2');
  await expect(page.locator('#lgBody .tpw-ph')).toHaveCount(0);          // hết ô giữ chỗ
  await expect(page.locator('#lgBody .tpw-real-lock')).toHaveCount(0);   // hết văn mẫu bị mờ
});
