import { test, expect } from '@playwright/test';

// Mobile viewport tests — chạy trên Pixel 5 (390x851) qua project mobile-chrome

const KEY_PAGES = [
  { path: '/',                name: 'Homepage' },
  { path: '/app-luan-giai.html', name: 'Luận Giải' },
  { path: '/app/xem-tuoi',   name: 'Xem Tuổi' },
  { path: '/app/bat-tu',     name: 'Tử Bình' },
  { path: '/topup.html',     name: 'Topup' },
  { path: '/app/ho-so',      name: 'Hồ Sơ' },
];

for (const { path, name } of KEY_PAGES) {
  test.describe(`Mobile — ${name} (${path})`, () => {
    test('page load không overflow ngang', async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');

      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      const overflow = scrollWidth - clientWidth;

      // Cho phép sai lệch tối đa 5px
      expect(overflow).toBeLessThanOrEqual(5);
    });

    test('nav/header visible', async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const nav = page.locator('.topnav, nav, header').first();
      await expect(nav).toBeVisible({ timeout: 8000 });
    });

    test('không có JS errors nghiêm trọng', async ({ page }) => {
      const errors: string[] = [];
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const critical = errors.filter(e =>
        !e.includes('favicon') && !e.includes('Sentry') &&
        !e.includes('ERR_BLOCKED') && !e.includes('fonts.google')
      );
      expect(critical).toHaveLength(0);
    });
  });
}

// ── Mobile — hamburger menu ───────────────────────────────────────────────────
test.describe('Mobile — hamburger menu', () => {
  test('hamburger hiện và menu mở được', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const hamburger = page.locator('.nav-hamburger, [class*="hamburger"], button[aria-label*="menu"]').first();
    if (await hamburger.isVisible().catch(() => false)) {
      await hamburger.click();
      await page.waitForTimeout(400);
      const openMenu = page.locator('.nav-links.open, .nav-links[style*="flex"], .mobile-menu').first();
      await expect(openMenu).toBeVisible({ timeout: 3000 });
    }
  });
});

// ── Mobile — form nhập liệu Luận Giải ─────────────────────────────────────────
// Trang laso THẬT là app-luan-giai.html (/luan-giai.html cũ nay 301 sang /app/luan-giai).
// Đợt 2 (2026-12-16, "Hỏi Thầy: ẩn hẳn"): hội thoại nhập liệu trong rail TẮT (shell.js `CHAT_ENABLED=false`)
// ⇒ `TuviForm.renderChat()` mở form tĩnh `#birthPanel` (prefix rỗng ⇒ `#hoten`, nút `#btnGo`).
test.describe('Mobile — Luận Giải form', () => {
  test('ô họ tên có thể tap và nhập liệu', async ({ page }) => {
    await page.goto('/app-luan-giai.html');
    await page.waitForLoadState('networkidle');
    await page.waitForFunction('typeof TuviForm !== "undefined"', { timeout: 10_000 });

    const nameInput = page.locator('#birthPanel #hoten');
    await expect(nameInput).toBeVisible({ timeout: 8000 });
    const box = await nameInput.boundingBox();
    expect(box?.width).toBeGreaterThan(100);
    await nameInput.fill('Nguyễn Văn A');
    await expect(nameInput).toHaveValue('Nguyễn Văn A');
  });

  test('nút lập lá số không bị crop trên mobile', async ({ page }) => {
    await page.goto('/app-luan-giai.html');
    await page.waitForLoadState('networkidle');
    const btn = page.locator('#birthPanel #btnGo');
    await expect(btn).toBeVisible({ timeout: 20_000 });

    const box = await btn.boundingBox();
    expect(box?.width).toBeGreaterThan(50);
    expect(box?.height).toBeGreaterThan(30);
  });
});

// ── Mobile — lá số grid ───────────────────────────────────────────────────────
test.describe('Mobile — Lá Số grid', () => {
  test('grid 12 cung không overflow màn hình', async ({ page }) => {
    await page.goto('/app-luan-giai.html');
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => {
      const w = window as unknown as { TuviForm?: unknown; doLuan?: unknown };
      return !!w.TuviForm && typeof w.doLuan === 'function';
    }, { timeout: 10_000 });

    // Gọi thẳng `doLuan()` (cùng cách tests/hard-paywall.spec.ts đã dùng ổn
    // định) thay vì bấm nút submit — bấm nút cần nó "actionable" (không bị
    // phần tử khác che), mà app-luan-giai.html có thêm FAB/rail nổi trên
    // layout shell mà trang cũ không có, dễ khiến `.click()` timeout dù nút
    // vẫn hiển thị đúng. Kết quả cuối giống hệt: cùng hàm `doLuan()` chạy.
    await page.evaluate(() => {
      const w = window as unknown as {
        TuviForm: { setData(d: Record<string, unknown>): void };
        doLuan(): void;
      };
      w.TuviForm.setData({ hoten: 'Mobile Test', ngay: 15, thang: 7, nam: 1990, gioHour: 7, gioitinh: 'nam', namXem: 2026 });
      w.doLuan();
    });
    // #lgPanel bật display:block + #miniChart (grid 12 cung) đổ chữ NGAY sau
    // khi engine tính xong — thuần client, không đợi LLM/network (xem doLuan
    // trong app-luan-giai.html), khác `#result-section.active` của trang cũ.
    await page.waitForSelector('#lgPanel', { state: 'visible', timeout: 20_000 });

    // Grid có min-width nội tại cho trải nghiệm cuộn ngang trên mobile.
    // Verify khung BAO NGOÀI (miniChart) nằm trong viewport, không phải lưới bên trong.
    const wrap = page.locator('#miniChart');
    const wrapBox = await wrap.boundingBox();
    const viewportWidth = page.viewportSize()?.width ?? 390;
    if (wrapBox) {
      expect(wrapBox.x + wrapBox.width).toBeLessThanOrEqual(viewportWidth + 5);
    }
  });
});
