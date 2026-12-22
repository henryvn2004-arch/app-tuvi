/* storefront.js — "chế độ bán bản luận giải" (Gumroad-ready, 2026-12-17).
 *
 * Mục tiêu: khi app_config['storefront.reading_mode'] = true, khách chỉ thấy "trả tiền cho MỘT bản luận giải rồi đọc/tải
 * về" — KHÔNG thấy Hỏi Thầy (chat), Lượng, số dư, nạp, gói, mời bạn nhận Lượng, nhiệm vụ nhận Lượng.
 *
 * Cách làm (cố ý mỏng, một chỗ, không chép số giá nào):
 *   • Cờ lấy từ GET /api/storefront (CDN 60s), nhớ ở localStorage để lần sau áp NGAY từ lúc nạp (khỏi nháy).
 *   • Cờ TẮT hoặc đọc hụt ⇒ file này không làm gì ⇒ giao diện cũ nguyên vẹn.
 *   • Ẩn bằng CSS gắn vào `html.sf-reading`; vài chỗ cần đổi chữ/đích link thì làm bằng JS (có MutationObserver
 *     vì sidebar/paywall/modal do JS dựng muộn).
 *   • Giá: số USD đọc từ ToolPrices.usdLabel (nguồn DUY NHẤT, cùng tool-prices.js) — file này KHÔNG chứa số tiền.
 *   • Chữ mới: dùng SF.t(vi, en) — KHÔNG qua từ điển i18n (không chạy được bộ dịch ở đây); ja/ko/zh tạm hiện bản en.
 * Nạp bởi nav.js (mọi trang). Nguồn cờ: lib/config/storefront.ts.
 */
(function () {
  'use strict';
  if (window.__SF) return;

  var KEY = 'tvmb_sf_reading';
  var KEY_CO = 'tvmb_sf_checkout';
  var lang = String(document.documentElement.getAttribute('lang') || 'vi').toLowerCase();
  var path = location.pathname.replace(/^\/(en|ja|ko|zh-cn|zh-tw|zh)(?=\/|$)/, '') || '/';

  var SF = (window.__SF = {
    reading: false,
    checkout: false,
    t: function (vi, en, more) { return lang.indexOf('vi') === 0 ? vi : (more && more[lang]) || en; },
    href: function (p) { var I = window.I18n; return I && I.href ? I.href(p) : p; },
  });

  // Không đụng trang quản trị / trang chat đã chia sẻ cho người cũ — chỉ giao diện bán hàng.
  if (/^\/admin/.test(path)) return;

  var CSS = [
    // Hỏi Thầy: nav, footer, ô hỏi dựng sẵn trên trang SEO + hộp cuối trang người nổi tiếng, trang chủ, rail, sidebar.
    'html.sf-reading .ft-col a[href$="/app"]',
    'html.sf-reading section.ask, html.sf-reading .ask-bar, html.sf-reading .ask-zalo, html.sf-reading .ask-zalo-line',
    'html.sf-reading section.ask-sec',
    'html.sf-reading #shell-rail, html.sf-reading [onclick*="openRail"]',
    'html.sf-reading .sbn-zalo, html.sf-reading .sbn-sec, html.sf-reading .sbn-recent, html.sf-reading .ws-fab',
    'html.sf-reading .sbn-item[data-sbn="new"]',
    'html.sf-reading a[href$="/app/tro-chuyen"], html.sf-reading a[href$="/app/thay"]',
    // Lượng: nạp, số dư, nhiệm vụ nhận Lượng, mời bạn, phần "(N Lượng)" cạnh giá USD, ghi chú trong paywall.
    'html.sf-reading a[href$="/app/nap-luong"], html.sf-reading .sbn-bal, html.sf-reading #sbBalance',
    'html.sf-reading a[href*="ho-so#nhiemvu"], html.sf-reading a[href*="ho-so#moiban"]',
    'html.sf-reading .tpw-sub, html.sf-reading .tpw-hint, html.sf-reading .tpw-inv-d, html.sf-reading [data-sf="credits"]',
    'html.sf-reading .cb-sub, html.sf-reading .cb-r, html.sf-reading .hl-lg, html.sf-reading .tool-price-credits',
    'html.sf-reading [data-i18n="taikhoan.ho-so-vi-luong-ket-noi"] span, html.sf-reading [data-i18n="taikhoan.quan-ly-vi-luong-nhan-them"]',
    'html.sf-reading .tab-btn[data-tab="credits"], html.sf-reading .tab-btn[data-tab="ketnoi"], html.sf-reading #tab-credits, html.sf-reading #tab-ketnoi',
    // Trang /topup: chỉ còn ô "số tiền" đã điền sẵn đúng giá bản luận.
    'html.sf-reading body.sf-topup #statusSlot, html.sf-reading body.sf-topup #packages, html.sf-reading body.sf-topup .page-header p',
    'html.sf-reading body.sf-topup section.panel, html.sf-reading body.sf-topup #pendingBanner, html.sf-reading body.sf-topup #pmNeed',
  ].join(',\n') + '{display:none !important}\n' +
    // Mua thẳng BẬT (không còn nạp): ô "Lượng · Xu / số dư / Nạp" trong menu tài khoản + hộp "Mời bạn — nhận thêm Lượng".
    'html.sf-checkout .sf-credit-row, html.sf-checkout .ivc{display:none !important}\n' +
    // Khối chữ viết tay chỉ hiện ở chế độ bán bản luận giải (`data-sf-only`), vi/en theo <html lang>.
    'html.sf-reading [data-sf-only]{display:revert !important}\n' +
    'html[lang^="vi"] [data-sf-lang="en"],html:not([lang^="vi"]) [data-sf-lang="vi"]{display:none !important}\n' +
    '@media(min-width:901px){html.sf-reading .shell{grid-template-columns:var(--sb-w) 1fr}}\n';

  function css() {
    if (document.getElementById('sf-style')) return;
    var s = document.createElement('style');
    s.id = 'sf-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  var LANDING = '/app/luan-giai-tuvi';

  function usd(credits) {
    try {
      return window.ToolPrices && window.ToolPrices.usdLabel ? window.ToolPrices.usdLabel(credits) : '';
    } catch (e) { return ''; }
  }

  // Quy tắc đổi đích: các cửa chat/ví không còn bán ⇒ đưa khách về bản luận giải.
  function redirectIfNeeded() {
    var p = path.replace(/\/+$/, '') || '/';
    if (p === '/app' || p === '/app/tro-chuyen' || p === '/app/thay' || /^\/(luan-duong|app\/thay)\//.test(p)) {
      location.replace(SF.href(LANDING));
      return true;
    }
    return false;
  }

  // ── Mua thẳng BẬT: không còn nạp Lượng ────────────────────────────────────────────────────────────────────────────
  // Server đã chuyển /topup.html · /topup · /app/nap-luong về LANDING (lib/billing/reading-redirect.ts); đây là phần chữ/link
  // đã nằm sẵn trong trang hoặc do JS dựng muộn: link trỏ tới các đường nạp ⇒ trỏ LANDING, chữ nói chuyện nạp/gói/Lượng ⇒ "Mua bản luận giải".
  var TOPUP_PATH = /^\/(?:(?:en|ja|ko|zh-cn|zh-tw)\/)?(?:topup(?:\.html)?|app\/nap-luong)\/?$/;
  var NAP_TXT = /(nạp|mua gói|xem các gói|các gói|credit|lượng|top.?up|チャージ|クレジット|충전|크레딧|儲值|充值|點數|点数)/i;
  var BUY = { ja: '鑑定書を購入 →', ko: '풀이서 구매 →', 'zh-tw': '購買解讀 →', 'zh-cn': '购买解读 →' };
  var PAID = { ja: 'お支払いが完了しました！', ko: '결제가 완료되었습니다!', 'zh-tw': '付款成功！', 'zh-cn': '付款成功！' };
  function sweepCheckout() {
    document.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.getAttribute('href') || '';
      var p;
      try { p = new URL(h, location.href).pathname; } catch (e) { return; }
      if (!TOPUP_PATH.test(p)) return;
      a.setAttribute('href', SF.href(LANDING));
      // Chỉ đổi chữ khi link là chữ thuần (link có icon/thẻ con giữ nguyên cấu trúc, chỉ đổi đích).
      if (a.children.length === 0 && NAP_TXT.test(a.textContent || '')) {
        a.textContent = SF.t('Mua bản luận giải →', 'Buy a reading →', BUY);
      }
    });
    // Trang payment-success (đường PayPal cũ): "Nạp credits thành công!" / "Quay lại nạp credits" không còn đúng.
    document.querySelectorAll('.title').forEach(function (el) {
      if (el.children.length === 0 && /nạp credits|credits (?:top|added)/i.test(el.textContent || '')) el.textContent = SF.t('Thanh toán thành công!', 'Payment received!', PAID);
    });
  }

  // Nút/link còn lại phải nói bằng ngôn ngữ "bản luận giải", không "Hỏi Thầy"/"Nạp Lượng".
  var UNIT = /^\s*(Lượng|credits?|クレジット|両|크레딧|냥|点数|點數)/i;
  function sweep() {
    // Nav: CTA "Hỏi Thầy" → "Luận Giải".
    var cta = document.querySelector('a.nav-cta-ld');
    if (cta && !cta.getAttribute('data-sf')) {
      cta.setAttribute('data-sf', 'reading');
      cta.setAttribute('href', SF.href(LANDING));
      cta.setAttribute('title', SF.t('Lập lá số và đọc bản luận giải', 'Create your chart and read your reading'));
      cta.textContent = '✦ ' + SF.t('Luận Giải', 'Your Reading');
    }
    // Logo sidebar vẫn trỏ /app (đã chuyển hướng) — trỏ thẳng cho nhanh.
    document.querySelectorAll('a.sbn-brand[href$="/app"]').forEach(function (a) { a.setAttribute('href', SF.href(LANDING)); });

    // Giá: chỉ còn số USD. Ô [data-tvp-price] vốn là SỐ LƯỢNG; tool-prices.js (fillSlots) đã điền USD khi cờ bật —
    // ở đây chỉ dọn chữ đơn vị ("Lượng"/"credits"/…) đứng ngay sau ô, và ô nào còn là số trần thì đổi sang USD.
    document.querySelectorAll('[data-tvp-price]').forEach(function (el) {
      var par = el.parentElement;
      if (par && par.matches('.cb-sub,.hl-lg,.tpw-sub')) return; // vỏ này đã bị CSS ẩn, cạnh nó có ô USD riêng
      var txt = (el.textContent || '').trim();
      if (!/^[~≈]?\$/.test(txt)) {
        var n = Number(window.ToolPrices && window.ToolPrices.get ? window.ToolPrices.get(el.getAttribute('data-tvp-price')) : NaN);
        if (!isFinite(n) || n <= 0) return; // chưa có giá ⇒ để "…", không đoán
        var lbl = usd(n);
        if (!lbl) return;
        el.textContent = lbl;
      }
      var nx = el.nextSibling;
      if (nx && nx.nodeType === 3 && UNIT.test(nx.nodeValue)) nx.nodeValue = nx.nodeValue.replace(UNIT, '');
    });

    // Trang /topup: đổi nhãn sang "thanh toán".
    if (/^\/topup(\.html)?$/.test(path)) {
      document.body.classList.add('sf-topup');
      var h1 = document.querySelector('main.wrap h1');
      if (h1 && h1.getAttribute('data-sf') !== 'reading') {
        h1.setAttribute('data-sf', 'reading');
        h1.removeAttribute('data-i18n');
        h1.textContent = SF.t('Thanh toán bản luận giải', 'Pay for your reading');
        var ey = document.querySelector('.page-header .eyebrow');
        if (ey) { ey.removeAttribute('data-i18n'); ey.textContent = SF.t('Thanh toán một lần', 'One-time payment'); }
        var sl = document.querySelector('.section-head .section-label');
        if (sl) { sl.removeAttribute('data-i18n'); sl.textContent = SF.t('Số tiền', 'Amount'); }
        var cl = document.querySelector('.custom-label strong');
        if (cl) { cl.removeAttribute('data-i18n'); cl.textContent = SF.t('Số tiền thanh toán', 'Amount to pay'); }
        var rn = document.getElementById('customRateNote');
        if (rn) rn.style.display = 'none';
      }
      var pv = document.getElementById('customPreview');
      if (pv) pv.style.display = 'none';
      // Hộp thoại "Bạn đang mở khoá …": viết lại câu có Lượng thành "trả $X một lần".
      var need = document.getElementById('pmNeed');
      if (need && need.getAttribute('data-sf') !== 'reading') {
        var m = (need.textContent || '').match(/\$\s?[\d.,]+/g);
        if (m && m.length) {
          need.setAttribute('data-sf', 'reading');
          need.textContent = SF.t('Thanh toán ', 'Pay ') + m[m.length - 1].replace(/\s/g, '') + SF.t(' một lần, bản luận giải mở ra ngay sau khi thanh toán xong.', ' once — your reading opens right after payment.');
          need.style.display = 'block'; // CSS ở trên ẩn #pmNeed cho bản chữ cũ; bản đã viết lại thì hiện
          need.style.setProperty('display', 'block', 'important');
        }
      }
    }

    if (SF.checkout) sweepCheckout();

    // Hồ sơ: mở thẳng tab "Cài đặt" (tab Ví Lượng/Kết nối đã ẩn).
    var acc = document.querySelector('.tab-btn[data-tab="account"]');
    var active = document.querySelector('.tab-btn.active');
    if (acc && active && /^(credits|ketnoi)$/.test(active.getAttribute('data-tab') || '')) acc.click();
  }

  var mo = null;
  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(function () { pending = false; try { sweep(); } catch (e) { /* trang vẫn chạy */ } }, 60);
  }

  function apply(on) {
    SF.reading = !!on;
    document.documentElement.classList.toggle('sf-reading', SF.reading);
    if (!SF.reading) return;
    css();
    if (redirectIfNeeded()) return;
    var go = function () {
      sweep();
      if (!mo && window.MutationObserver) {
        mo = new MutationObserver(schedule);
        mo.observe(document.body, { childList: true, subtree: true });
      }
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    try { window.dispatchEvent(new Event('sf:reading')); } catch (e) { /* IE cũ — bỏ */ }
  }

  // Cờ mua thẳng chỉ có nghĩa khi đang ở chế độ bán bản luận (server đã AND hai cờ); tắt ⇒ gỡ lớp, chữ/đường cũ trở lại sau lần tải kế.
  function applyCheckout(on) {
    SF.checkout = !!on && SF.reading;
    document.documentElement.classList.toggle('sf-checkout', SF.checkout);
    if (SF.checkout) schedule();
  }

  // 1) Áp ngay từ cờ đã nhớ (đồng bộ, trước khi trang vẽ).
  var cached = false, cachedCo = false;
  try { cached = localStorage.getItem(KEY) === '1'; cachedCo = localStorage.getItem(KEY_CO) === '1'; } catch (e) { /* bị chặn ⇒ coi như tắt */ }
  if (cached) { apply(true); applyCheckout(cachedCo); }

  // 2) Hỏi server — nguồn thật. Lỗi mạng ⇒ giữ nguyên trạng thái đã áp.
  try {
    fetch('/api/storefront', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || typeof j.readingMode !== 'boolean') return;
        try {
          localStorage.setItem(KEY, j.readingMode ? '1' : '0');
          localStorage.setItem(KEY_CO, j.readingMode && j.checkout === true ? '1' : '0');
        } catch (e) { /* bỏ */ }
        if (j.readingMode !== SF.reading) {
          if (j.readingMode) apply(true);
          else { document.documentElement.classList.remove('sf-reading'); SF.reading = false; }
        }
        applyCheckout(j.readingMode && j.checkout === true);
      })
      .catch(function () { /* giữ nguyên */ });
  } catch (e) { /* trình duyệt quá cũ — bỏ */ }
})();
