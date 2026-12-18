/* ============================================================
   shell.js — Khung app-shell dùng chung cho mọi trang /app/*.
   Render sidebar + rail Trợ lý Luận Đường + command palette từ MỘT nguồn
   cấu hình TOOLS, lo chat SSE (/api/v1/chat), theme, mobile, auth.
   Trang tool chỉ cần: khai window.SHELL_ACTIVE = '<id>' rồi gọi
   Shell.setContext({...}) khi có lá số/kịch bản để bật rail.
   Cặp với shell.css. sourceType: script (không module).
   ============================================================ */
(function () {
  'use strict';

  // i18n (docs/i18n/QUY-UOC.md): T(khoá, chữViệt) cho chữ do JS dựng. Trang /<locale>/…
  // được server nhúng từ điển ⇒ có bản dịch ngay lúc dựng; trang vi ⇒ chữ Việt mặc định.
  // window.I18n (tools-shared/i18n.js) là nguồn DUY NHẤT; trang /<locale>/ được server chèn nó
  // + từ điển vào <head> TRƯỚC shell.js ⇒ vẽ lần đầu đã đúng chữ (không nháy chữ Việt).
  // T(khoá, chữViệt, {biến}) · H('/đường-dẫn') → link cùng ngôn ngữ (vi giữ nguyên).
  var T = function (k, d, v) {
    var I = window.I18n;
    if (I && I.tv) return I.tv(k, d, v);
    return v ? String(d).replace(/\{(\w+)\}/g, function (x, n) { return v[n] !== undefined ? v[n] : x; }) : d;
  };
  var H = function (p) { var I = window.I18n; return I && I.href ? I.href(p) : p; };
  // Chữ ĐỌC TỪ DB (nhãn công cụ, chuyên môn/lời chào thầy): dịch chỉ khi chữ DB còn trùng câu gốc của khoá (W27,
  // I18n.db). CHỈ để hiển thị — giá trị gốc vẫn là dữ liệu gửi server.
  var DB = function (k, v) { var I = window.I18n; return I && I.db ? I.db(k, v) : v; };
  // Tên sao/cung/can chi của ENGINE khi chèn vào câu HIỂN THỊ: qua TuviGlossary (W15). Chỉ dùng ở chỗ vẽ —
  // giá trị gốc vẫn là khoá tính toán/gửi server (luật W13c).
  var G = function (kind, v) { var g = window.TuviGlossary; return g && v ? g.t(kind, v) : v; };
  // "Kiến (cát)" / "Giác (hung)" từ HoangLich.railData: tên qua glossary, nhãn cát/hung/bình qua T(). CHỈ để hiển thị —
  // chuỗi gốc vẫn nằm trong scenario.data gửi server (luật W13c).
  // Kỳ Môn (W15c): "Dương độn cục 5" → khuôn theo ngôn ngữ; chỉ chỗ vẽ, b.rail gửi server giữ chữ Việt.
  var KMC = function (s) {
    var m = /^(Dương độn|Âm độn) cục (.+)$/.exec(s || '');
    return m ? T('js.shellui.km-cuc', '{dun} cục {n}', { dun: G('kymon', m[1]), n: m[2] }) : s;
  };
  var HLN = function (kind, v) {
    var m = /^(.+) \((cát|hung|bình)\)$/.exec(v || '');
    if (!m) return v;
    var lab = { 'cát': T('js.shellui.hl-cat', 'cát'), 'hung': T('js.shellui.hl-hung', 'hung'), 'bình': T('js.shellui.hl-binh', 'bình') };
    return G(kind, m[1]) + ' (' + lab[m[2]] + ')';
  };
  if (!window.TVMB_I18N && !document.querySelector('script[src^="/i18n.js"]')) {
    var i18nS = document.createElement('script');
    i18nS.src = '/i18n.js?v=4';
    i18nS.async = true;
    document.head.appendChild(i18nS);
  }

  // ── Google tag (GA4 + Google Ads) ─────────────────────────────────
  // Toàn bộ 35 trang /app/* nạp nav.js ở chế độ `data-icons-only`, mà chế độ
  // đó CỐ Ý bỏ qua khối gtag của nav.js (xem nav.js#298) — nhưng shell.js
  // (khung dùng chung cho đúng các trang đó) lại chưa bao giờ tự bù lại,
  // nên suốt từ trước tới giờ GA4/Google Ads KHÔNG THẤY GÌ trên toàn bộ mặt
  // sản phẩm chính, chỉ thấy các trang marketing/tools tĩnh nạp nav.js bình
  // thường. Lộ ra khi Google Ads quét `/app/luan-giai` tìm Google tag và báo
  // "Not installed yet" dù nav.js đã có sẵn đúng đoạn này ở nơi khác.
  // Mẫu bootstrap giống hệt nav.js#336 để dùng chung một breakpoint dataLayer;
  // `gtag-js` là ID chung nên nav.js/shell.js không nạp trùng nếu cả hai cùng
  // có mặt trên một trang. Bỏ qua navigator.webdriver — cùng lý do chặn bot
  // E2E như nav.js.
  // Hoãn tới lúc main thread RẢNH (requestIdleCallback, trần 2000ms) thay vì
  // chạy ngay trong lượt parse ban đầu — cùng lý do và cùng cách với nav.js.
  // Lighthouse mobile đo GTM+Clarity tự chiếm hàng trăm ms main-thread ngay
  // trong cửa sổ LCP/TTI trên /app/luan-giai (docs/nhat-ky/2026-09.md).
  var _loadTrackers = function () {
    if (!document.getElementById('gtag-js') && !window.navigator.webdriver) {
      var _ga = document.createElement('script'); _ga.id = 'gtag-js'; _ga.async = true;
      _ga.src = 'https://www.googletagmanager.com/gtag/js?id=G-F4XNRS2XT0'; document.head.appendChild(_ga);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', 'G-F4XNRS2XT0');
      window.gtag('config', 'AW-18419617290');
    }

    // ── Microsoft Clarity ──────────────────────────────────────────────
    // Cùng lý do như khối GA4 ở trên: nav.js#data-icons-only bỏ qua Clarity nên
    // shell.js phải tự bù cho toàn bộ trang /app/*. `clarity-js` là ID chung với
    // nav.js để không nạp trùng khi cả hai cùng có mặt.
    if (!document.getElementById('clarity-js') && !window.navigator.webdriver) {
      (function (c, l, a, r, i, t, y) {
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.id = 'clarity-js'; t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(window, document, 'clarity', 'script', 'yg15ejzyc6');
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(_loadTrackers, { timeout: 2000 });
  else setTimeout(_loadTrackers, 1500);

  // ── NGUỒN DUY NHẤT: danh sách công cụ (render cả sidebar lẫn Cmd+K) ──
  // ── DANH SÁCH CÔNG CỤ — dựng TỪ DỮ LIỆU, không còn mảng chép tay ──
  //
  // Trước đây đây là một mảng 34 công cụ xếp theo BỘ MÔN, và `/cong-cu` giữ một
  // mảng KHÁC xếp theo NHU CẦU với 58 công cụ. Cùng một sản phẩm nói hai kiểu
  // với cùng một người, và thêm công cụ mới là phải sửa tay ba chỗ.
  //
  // Nay nhóm lấy từ bảng `tool_groups`, công cụ lấy từ `tool_pricing`, đường dẫn
  // lấy từ cột `app_path`. Chỉ hai nhóm dưới đây là CỐ ĐỊNH vì chúng không phải
  // công cụ: lối về trang tổng quan, và khu tài khoản (có ô số dư).
  //
  // 2026-09-26 (navigation-ui-redesign): sidebar vẽ tay theo khuôn ChatGPT
  // (`SB_NAV`/`SB_MORE` ở renderSidebar), KHÔNG còn vẽ từ nhóm này — nhóm chỉ
  // còn để Cmd+K/mountToolIcon() tìm ra nhãn+icon+href của các trang khung.
  // Giữ nguyên id 'home'/'ho-so' để không phá mountToolIcon()/Cmd+K.
  var FIXED_TOP = { group: T('js.shellui.brand', 'Tử Vi Minh Bảo'), open: true, items: [
    { id: 'home', label: T('js.shell.hoi-thay-moi', 'Hỏi Thầy mới'), href: '/app', icon: 'pen-line' },
    { id: 'thay', label: T('js.shell.cac-thay', 'Các Thầy'), href: '/app/thay', icon: 'users' },
    { id: 'cong-cu', label: T('js.shell.cong-cu', 'Công cụ'), href: '/app/cong-cu', icon: 'layout-grid' },
    { id: 'bao-cao', label: T('js.shell.bao-cao', 'Báo cáo'), href: '/app/bao-cao', icon: 'file-text' },
    { id: 'tro-chuyen', label: T('js.shell.tat-ca-luot-hoi-thay', 'Tất cả lượt Hỏi Thầy'), href: '/app/tro-chuyen', icon: 'message-circle' },
  ] };
  // Nhóm này KHÔNG render thành nav (renderSidebar tự vẽ tay khối "Lá số đã
  // lưu") — chỉ để mountToolIcon()/Cmd+K/buildCmds() tìm ra icon+href đúng khi
  // ACTIVE rơi vào trang này, cùng cơ chế FIXED_TOP/FIXED_BOTTOM đã dùng.
  var FIXED_META = { group: T('js.shellui.so-la-so', 'Sổ lá số'), open: false, items: [
    { id: 'so-la-so', label: T('js.shell.la-so', 'Lá số'), href: '/app/so-la-so', icon: 'folder' },
  ] };
  var FIXED_BOTTOM = { group: T('js.shellui.tai-khoan', 'Tài khoản'), open: true, items: [
    { id: 'nap-luong', label: T('js.shell.nap-luong', 'Nạp Lượng'), href: '/app/nap-luong', icon: 'wallet', balance: true },
    // Nhiệm Vụ · Kết Nối · Tài Khoản & Cài Đặt giờ là tab bên trong trang này
    // (app-tai-khoan.html) — xem ghi chú 2026-09-24 ở FIXED_TOP.
    { id: 'ho-so',    label: T('js.shell.ho-so', 'Hồ Sơ'), href: '/app/ho-so', icon: 'settings' },
  ] };

  // Bắt đầu bằng CHỈ các nhóm cố định. Dữ liệu về thì `applyCatalog` chèn các
  // nhóm công cụ vào giữa rồi vẽ lại. Sidebar không bao giờ rỗng hoàn toàn —
  // mất điều hướng còn tệ hơn một danh sách đến chậm nửa giây.
  var TOOLS = [FIXED_TOP, FIXED_META, FIXED_BOTTOM];

  /** Dựng lại TOOLS từ danh mục (`d` = ToolPrices.load() hoặc navFallback).
   *  🔑 Danh mục công cụ vẫn nạp đầy đủ ở đây dù renderSidebar() không còn vẽ
   *  các nhóm này ra sidebar nữa (2026-09: danh sách công cụ đã hiện giữa
   *  trang Trang chủ, lặp lại trong sidebar là thừa) — TOOLS vẫn là NGUỒN DUY
   *  NHẤT cho Cmd+K và icon ws-top của từng trang tool. */
  function applyCatalog(d) {
    var groups = (d && d.groups) || [];
    var rows = (d && d.rows) || [];
    var inApp = rows.filter(function (r) { return r && r.app_path; });
    if (!groups.length || !inApp.length) return false;

    var seen = {};
    var out = [FIXED_TOP, FIXED_META];
    groups.forEach(function (g) {
      var items = inApp.filter(function (r) {
        return window.ToolPrices && ToolPrices.groupsOf(r, groups).indexOf(g.key) >= 0;
      });
      if (!items.length) return;
      items.forEach(function (r) { seen[r.tool_id] = 1; });
      out.push({ group: DB('js.nhom.' + g.key, g.title), open: false, items: items.map(toItem) });
    });
    // Công cụ không rơi vào nhóm nào vẫn phải NHÌN THẤY — tàng hình thì không
    // ai phát hiện ra là đã gán sai nhóm.
    var rest = inApp.filter(function (r) { return !seen[r.tool_id]; });
    if (rest.length) out.push({ group: T('js.shellui.khac', 'Khác'), open: false, items: rest.map(toItem) });
    out.push(FIXED_BOTTOM);
    TOOLS = out;
    return true;
  }

  /** Một dòng `tool_pricing` → một mục sidebar. `id` phải là SLUG của đường dẫn
   *  (không phải tool_id) vì `SHELL_ACTIVE` của mỗi trang khai theo slug. */
  function toItem(r) {
    return {
      id: String(r.app_path || '').replace(/^\/app\/?/, '') || 'home',
      label: DB('js.tool.' + r.tool_id, r.label),
      href: r.app_path,
      icon: r.icon || 'grid',
    };
  }

  var ICONS = {
    maximize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    'panel-left': '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
    'more-horizontal': '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" stroke-linecap="round"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
    rows: '<path d="M4 5h16M4 12h16M4 19h16"/>',
    doc: '<path d="M4 19V5a2 2 0 0 1 2-2h9l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M8 12h8"/>',
    wallet: '<path d="M2 7h20v12H2z"/><path d="M16 12h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    clock: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/>',
    bolt: '<path d="M13 2 3 14h7l-1 8 10-12h-7z"/>',
    dot: '<circle cx="12" cy="12" r="6"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 5.5"/><path d="M18.5 20a6 6 0 0 0-3-5.2"/>',
    heart: '<path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
    baby: '<circle cx="12" cy="6" r="3"/><path d="M12 9v4"/><path d="M6 21c1.2-4.5 3.4-6.5 6-6.5s4.8 2 6 6.5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    leaf: '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z"/><path d="M5 19c4-5 8-7 12-8"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/>',
    calcheck: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
    tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-3h4v3"/>',
    star: '<path d="m12 3 2.6 5.9 6.4.5-4.9 4.2 1.5 6.3L12 17l-5.6 3.4 1.5-6.3L3 9.9l6.4-.5z"/>',
    wave: '<path d="M2 12c2 0 2-6 4-6s2 12 4 12 2-12 4-12 2 6 4 6"/>',
    // Hoa mai năm cánh — Mai Hoa Dịch Số (梅花易數) lấy tên từ cành mai.
    flower: '<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8V4.6"/><path d="M14.1 10.7l3.7-3.7"/><path d="M14.2 13.3l4.9 1.6"/><path d="M10.8 14l-3 4.2"/><path d="M9.8 12.4L4.6 10.7"/>',
    yin: '<circle cx="12" cy="12" r="9"/><path d="M12 3a4.5 4.5 0 0 0 0 9 4.5 4.5 0 0 1 0 9 9 9 0 0 1 0-18z"/><circle cx="12" cy="7.5" r="1"/><circle cx="12" cy="16.5" r="1"/>',
    hash: '<path d="M9 3 7 21M17 3l-2 18M4 8h16M3 16h16"/>',
    hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V3.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V12m0 .5V10a1.5 1.5 0 0 1 3 0v5.5c0 3.6-2 6.5-6 6.5h-1.5c-2.6 0-3.6-.9-5.2-3.4L5 15c-.7-1.1.5-2.4 1.7-1.7L8 14"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.8"/><path d="m21 15-5-5-9 9"/>',
    temple: '<path d="m12 3 8 5H4z"/><path d="M3 8h18"/><path d="M6 8v9M18 8v9"/><path d="M10 17v-5h4v5"/><path d="M3 21h18"/>',
    // Lấy ĐÚNG path của nav.js (bộ icon dùng chung) — sidebar và trang Công Cụ
    // phải vẽ cùng một glyph cho cùng một công cụ.
    'heart-handshake': '<path d="M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762"/>',
  };
  /** Bóc phần bên trong `<svg>…</svg>` — dùng khi mượn icon đã bọc sẵn thẻ
   *  riêng (bộ dùng chung của nav.js) để nhét vào khung svg của chính mình. */
  function svgInner(html) {
    var m = /^<svg[^>]*>([\s\S]*)<\/svg>$/.exec(html || '');
    return m ? m[1] : '';
  }
  // 🔑 `tool_pricing.icon` phần lớn là EMOJI THÔ (🔮 🖼️ 🏯 ✍️ ☉ …), không phải
  // tên icon — bảng `ICONS` bên trên chỉ có ~30 mục nên hầu hết rơi vào
  // `fallback`. Trước khi trả fallback, mượn bộ giải mã DÙNG CHUNG của nav.js
  // (88 icon Lucide + bảng quy đổi emoji→icon) — nó đã nạp sẵn ở chế độ
  // chỉ-icon trên MỌI trang shell (`<script src="/nav.js" data-icons-only>`),
  // và `cong-cu.html` đã làm đúng việc này từ trước — sidebar chỉ quên làm
  // theo, nên mới sinh ra cảnh "cái hiện icon riêng, cái hiện chấm tròn".
  function iconInner(name, fallback) {
    if (ICONS[name]) return ICONS[name];
    if (window.iconHtml) {
      var got = svgInner(window.iconHtml(name));
      if (got) return got;
    }
    return fallback;
  }
  function svg(name, cls) {
    return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' + iconInner(name, ICONS.dot) + '</svg>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  var ACTIVE = window.SHELL_ACTIVE || '';
  // Zalo OA (xem khối ZALO OA) — khai ở đây vì sidebar dựng TRƯỚC khi chạy tới khối đó.
  // Đổi OA thì thay CẢ `ZALO_OA_URL` ở `lib/seo/ask-box.ts` + `zalo-oa-qr.png`.
  var ZALO_OA_URL = 'https://zalo.me/4164696755090443744';
  var ZL_CLOSED_KEY = 'tvmb_zalo_card_closed';
  var ZL_SNOOZE_MS = 7 * 864e5;
  function zlSnoozed() {
    var t = 0;
    try { t = +localStorage.getItem(ZL_CLOSED_KEY) || 0; } catch (e) { /* ignore */ }
    return Date.now() - t < ZL_SNOOZE_MS;
  }
  // Sidebar thu gọn (desktop) — gắn class lên <html> NGAY lúc file này chạy,
  // trước lần vẽ đầu, để cột không giật 260px → 60px sau khi trang đã hiện.
  try { if (localStorage.getItem('sb_mini_v1') === '1') document.documentElement.classList.add('sb-mini'); } catch (e) { /* ignore */ }

  // ── CHAT-FIRST (đảo vai Chat ↔ Workspace) ──
  // Bật per-tool bằng `window.SHELL_CHATFIRST = true` — CÙNG NẾP với
  // `SHELL_ACTIVE`/`SHELL_HISTORY`/`SHELL_INTRO` mà 53 trang đã khai sẵn.
  // Trang KHÔNG khai thì mọi thứ dưới đây là no-op tuyệt đối: đây là cửa duy
  // nhất, không có đường nào khác bật được chế độ này. Cố ý opt-in vì
  // `/app/luan-giai` nhận 100% click Google Ads — đổi phễu của nó phải là một
  // quyết định riêng, có đo, chứ không phải hệ quả kèm theo của một bản vá shell.
  //
  // Vì sao chỉ cần bấy nhiêu: `.shell` là lưới 3 cột với `.sb`/`.ws`/`.rail` là
  // BA ANH EM RUỘT, nên đảo vai = đổi `order` trong CSS, KHÔNG đụng DOM của
  // trang nào. Và `Shell.setContext()` — 51/53 trang đã gọi — rơi đúng vào
  // khoảnh khắc "dữ liệu deterministic đã tính xong", tức đúng lúc cần lật.
  var CHATFIRST = !!window.SHELL_CHATFIRST;
  // Bước 5: hội thoại từng bước thay form tĩnh (thay vì chỉ lật vai SAU khi có
  // kết quả như CHATFIRST). Trang tự dựng câu hỏi ngay trong #chat lúc boot,
  // nên rail phải là mặt chính TỪ ĐẦU — không đợi tới setContext(). Cờ RIÊNG
  // với CHATFIRST vì mở rail sớm cho 11 trang form-tĩnh còn lại sẽ chôn form
  // thật của họ vào cột artifact hẹp trước khi có gì để lật.
  var CHAT_INTAKE = !!window.SHELL_CHAT_INTAKE;
  // Màn chat trang chủ kiểu ChatGPT (`/app`, 2026-09-26): rail là CỘT CHÍNH
  // duy nhất (không `.ws`, không lớp phủ), câu đầu tiên đi qua Minh Bảo dẫn
  // đường (`navigate()`) để mời đúng thầy trước khi gọi model. Chỉ trang khai
  // `window.SHELL_CHAT_HOME = true` mới vào chế độ này.
  var CHAT_HOME = !!window.SHELL_CHAT_HOME;
  var _navDone = false;   // đã mời thầy xong trong cuộc trò chuyện này chưa
  var _skipEcho = false;  // lượt gửi sau khi mời thầy: câu hỏi đã hiện rồi
  var _ctxOpts = null;    // lời gọi setContext gần nhất — newChat() dựng lại màn chào

  // ── MARKETING TRACKING ──
  // Nạp /track.js (nếu trang chưa có) để có window.Track + page_view; phát các
  // event funnel (tool_open/tool_run/chat_msg) từ shell. Emit an toàn: nếu Track
  // chưa sẵn sàng thì xếp hàng, flush khi script tải xong. Không bao giờ ném lỗi.
  var _trackQ = [];
  function track(type, props) {
    try {
      if (window.Track && window.Track.event) window.Track.event(type, props || {});
      else { _trackQ.push([type, props || {}]); ensureTrackJs(); }
    } catch (e) { /* ignore */ }
  }
  function flushTrack() {
    if (!(window.Track && window.Track.event)) return;
    var q = _trackQ.splice(0);
    q.forEach(function (a) { try { window.Track.event(a[0], a[1]); } catch (e) { /* ignore */ } });
  }
  function ensureTrackJs() {
    if (window.Track) { flushTrack(); return; }
    if (document.getElementById('tvmb-track-js')) return;
    var s = document.createElement('script');
    s.id = 'tvmb-track-js'; s.src = '/track.js?v=8'; s.async = true;
    s.onload = flushTrack;
    (document.head || document.documentElement).appendChild(s);
  }

  // ── iOS SAFARI: BÀN PHÍM ẢO CHE KHUNG NHẬP CHAT ──
  // `.rail` mobile là position:fixed, bottom:calc(90px+safe-area) — số đó
  // tính theo LAYOUT viewport. Bàn phím ảo trên iOS Safari KHÔNG thu nhỏ
  // layout viewport, nó chỉ thu VÙNG NHÌN THẤY THẬT (`visualViewport`) —
  // đúng bẫy `window.innerHeight` đã ghi trong CLAUDE.md (trước giờ chỉ vá
  // cho overlay/popup, chưa vá cho `.rail`). Không đồng bộ thì `.rail-in`
  // (khung nhập, nằm cuối `.rail` vì `.rail` là flex column) bị bàn phím che
  // một phần hoặc toàn bộ. `covered` = phần layout viewport bị bàn phím (hoặc
  // scroll của chính visualViewport) nuốt mất — đẩy `bottom` của `.rail` lên
  // đúng bấy nhiêu để `.rail-in` luôn nổi ngay trên mép bàn phím.
  //
  // Chỉ can thiệp khi CHÊNH LỆCH THẬT SỰ lớn (> KB_MIN) — thanh địa chỉ
  // Safari tự thu/giãn cũng đổi `visualViewport.height` vài chục px, đừng
  // đọc nhầm thành "bàn phím vừa mở". Đóng bàn phím / desktop → xoá style
  // inline, trả lại đúng CSS gốc (90px dành cho tabbar nổi, xem nhật ký vá
  // "Panel chat đè nút Chat" 2026-09-23).
  var RAIL_KB_MIN = 150;
  function syncRailKeyboard() {
    var vv = window.visualViewport;
    var rail = document.getElementById('shell-rail');
    if (!vv || !rail) return;
    if (!window.matchMedia('(max-width:900px)').matches) { rail.style.bottom = ''; return; }
    var covered = window.innerHeight - vv.height - vv.offsetTop;
    rail.style.bottom = covered > RAIL_KB_MIN ? covered + 'px' : '';
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncRailKeyboard);
    window.visualViewport.addEventListener('scroll', syncRailKeyboard);
  }
  window.addEventListener('resize', syncRailKeyboard);

  // ── VÒNG LẶP GIỚI THIỆU (viral loop) ──
  // Người nhận link chia sẻ đáp xuống /app/<tool>?ref=CODE — trước đây CHỈ
  // homepage và /cong-cu bắt được ?ref=, nên mắt xích "A chia sẻ → B đăng ký →
  // A được thưởng" đứt ngay tại đây (bảng referrals 0 dòng dù backend thưởng đã
  // viết xong từ lâu). Nạp /referral.js để mọi trang /app bắt mã.
  function ensureReferralJs() {
    if (window.Referral) return;
    if (document.getElementById('tvmb-referral-js')) return;
    var s = document.createElement('script');
    s.id = 'tvmb-referral-js'; s.src = '/referral.js?v=1'; s.async = true;
    (document.head || document.documentElement).appendChild(s);
  }

  // ── GHI NGUỒN / CỔ PHÁP (tăng trust) ──
  // Nạp /tool-sources.js sớm ở boot() (fire-and-forget) để lúc trang tự gọi
  // ToolSources.noteHtml() sau khi tính xong đã sẵn sàng, không phải đợi
  // mạng lần đầu. introOnce() gọi lại có callback để điền khối giới thiệu
  // ngay cả khi script chưa kịp tải lúc render intro.
  function ensureToolSourcesJs(cb) {
    if (window.ToolSources) { cb(); return; }
    var id = 'tvmb-tool-sources-js';
    var s = document.getElementById(id);
    if (!s) {
      s = document.createElement('script');
      s.id = id; s.src = '/tool-sources.js?v=2'; s.async = true;
      (document.head || document.documentElement).appendChild(s);
    }
    s.addEventListener('load', function () { if (window.ToolSources) cb(); });
  }

  // SỔ LÁ SỐ theo tài khoản (U4) — nạp ĐỘNG và CHỈ khi đã đăng nhập.
  //
  // Vì sao không đưa thẻ <script> vào 7 trang có form: thêm tay thì sẽ sót, mà
  // sót trang nào là trang đó âm thầm không có sổ. Vì sao chỉ khi đăng nhập:
  // khách vãng lai không có sổ, nạp thêm một file cho họ là tốn băng thông đổi
  // lấy một thứ không dùng được.
  //
  // ⚠️ Toàn bộ phần này là LỚP THÊM. `rememberBirth`/`getRememberedBirth`/
  // `prefillForm` vẫn chạy đồng bộ trên localStorage y như trước — sổ hỏng,
  // mạng chết hay file không nạp được thì trang vẫn hoạt động nguyên vẹn.
  function ensureUserChartsJs() {
    if (!getToken()) return;
    var go = function () { try { window.UserCharts.mount(); } catch (e) { /* ignore */ } };
    if (window.UserCharts) return go();
    var el = document.getElementById('tvmb-charts-js');
    if (el) { el.addEventListener('load', go); return; }
    var s = document.createElement('script');
    s.id = 'tvmb-charts-js'; s.src = '/user-charts.js?v=3'; s.async = true;
    s.addEventListener('load', go);
    (document.head || document.documentElement).appendChild(s);
  }

  // ── GÓP Ý 👍/👎 DƯỚI BẢN LUẬN GIẢI ──
  // Nạp /feedback.js, CHỈ khi đã đăng nhập — cùng lý lẽ với sổ lá số ở trên:
  // gần như mọi bản luận giải đều nằm sau tường trả phí nên người đọc đã đăng
  // nhập sẵn, còn hiện nút cho khách vãng lai là mời họ bấm để ăn 401.
  //
  // Vì sao nạp TỪ ĐÂY chứ không thêm thẻ <script> vào 36 trang có tường trả
  // phí: thêm tay thì sẽ sót, mà sót trang nào là trang đó âm thầm không thu
  // được tín hiệu nào — đúng bài học đã ghi cho `ensureUserChartsJs`. Nạp một
  // chỗ thì tool MỚI cũng có sẵn, không phải nhớ.
  //
  // Widget tự tìm vùng kết quả theo `wsResultHost()` (cùng khối nút Chia sẻ
  // bám) và tự ẩn cho tới khi vùng đó thật sự có một bản luận giải, nên nạp
  // sớm ở boot() không làm hiện gì sai.
  function ensureFeedbackJs() {
    if (!getToken()) return;
    if (window.TuviFeedback) return;
    if (document.getElementById('tvmb-feedback-js')) return;
    var s = document.createElement('script');
    s.id = 'tvmb-feedback-js'; s.src = '/feedback.js?v=2'; s.async = true;
    (document.head || document.documentElement).appendChild(s);
  }

  // Mã giới thiệu CỦA CHÍNH người đang đăng nhập — nạp sẵn để lúc bấm "Chia sẻ"
  // gắn được ?ref= vào link mà không phải chờ thêm một vòng mạng.
  var _refCode = null, _refCodeBusy = false;
  function loadRefCode() {
    if (_refCode || _refCodeBusy) return;
    if (!getToken()) return;
    _refCodeBusy = true;
    freshToken().then(function (tk) {
      if (!tk) { _refCodeBusy = false; return; }
      return fetch('/api/payment?action=my-referral', { headers: { 'Authorization': 'Bearer ' + tk } })
      .then(function (r) { return r.json(); })
      .then(function (j) { _refCodeBusy = false; if (j && j.code) _refCode = j.code; })
      .catch(function () { _refCodeBusy = false; });
    }).catch(function () { _refCodeBusy = false; });
  }

  // Gắn mã giới thiệu + UTM vào link chia sẻ. utm_campaign = tool_id để panel
  // "Vòng Lặp Viral" tách được K-factor từng tool; ?ref= để người mở link đăng
  // ký thì người chia sẻ được thưởng. Chưa đăng nhập (hoặc chưa kịp có mã) thì
  // vẫn chia sẻ được, chỉ là không quy về ai — KHÔNG chặn luồng chia sẻ.
  // `opts.source`/`opts.medium` để tách ĐƯỜNG lan: link chia sẻ là share/link,
  // còn mã QR in trong ảnh tải về là poster/image. Gộp chung thì không bao giờ
  // biết ảnh có kéo được người thật về hay không — mà đó chính là câu hỏi.
  function withViralParams(url, toolId, opts) {
    try {
      var o = opts || {};
      var u = new URL(url);
      u.searchParams.set('utm_source', o.source || 'share');
      u.searchParams.set('utm_medium', o.medium || 'link');
      if (toolId) u.searchParams.set('utm_campaign', toolId);
      if (_refCode) u.searchParams.set('ref', _refCode);
      return u.toString();
    } catch (e) { return url; }
  }

  // Nạp `tool-prices.js` nếu trang chưa có. CÙNG id với bản của tuvi-paywall.js
  // nên hai bên không bao giờ nạp thành hai thẻ.
  function ensureToolPrices() {
    if (window.ToolPrices) return Promise.resolve();
    return new Promise(function (resolve) {
      var el = document.getElementById('_tvmb_prices_js');
      if (!el) {
        el = document.createElement('script');
        el.id = '_tvmb_prices_js';
        el.src = '/tool-prices.js?v=13';
        document.head.appendChild(el);
      }
      el.addEventListener('load', function () { resolve(); });
      el.addEventListener('error', function () { resolve(); });
    });
  }

  // Dựng menu: lấy ngay bản đọc được LẦN TRƯỚC (localStorage) để sidebar có
  // nội dung từ khung hình đầu, rồi mới hỏi mạng và vẽ lại nếu có gì đổi.
  // Mạng hỏng mà sidebar trống là mất đường đi khắp app — tệ hơn hẳn một danh
  // sách hơi cũ. Giá thì KHÔNG lấy từ lối lùi này (xem tool-prices.js).
  var _authorChosen = false;
  // Công cụ không có dòng nào trong `master_profiles.tool_ids` → thầy môn gốc của nó (khoá = SHELL_ACTIVE).
  var TOOL_DEFAULT_THAY = { 'luan-giai-tuvi': 'co-nguyet' };
  function loadCatalog() {
    return ensureToolPrices().then(function () {
      if (!window.ToolPrices) return;
      if (applyCatalog(ToolPrices.navFallback())) { renderSidebar(); buildCmds(); }
      return ToolPrices.load().then(function (d) {
        if (d && applyCatalog(d)) { renderSidebar(); buildCmds(); }
        // hellobot-ui-redesign Đợt 3: trang công cụ có thầy đứng tên (`Đợt 3`,
        // master_profiles.tool_ids) thì rail đổi sang ĐÚNG thầy đó, thay cho
        // lượt chọn ngẫu nhiên của pickAuthor() lúc boot (chưa có mạng để tra
        // ai đứng tên). Trang KHÔNG có thầy riêng (Trang chủ, Hồ Sơ, hoặc
        // công cụ chưa gán) giữ nguyên thầy đã chọn ngẫu nhiên/đã ghim trước.
        if (d && ACTIVE) {
          var m = ToolPrices.masterForTool(ACTIVE, d);
          // Thầy đã được CHỌN THEO CÂU HỎI/CHỦ ĐỀ ở lượt tải này (`chooseAuthor`/`joinThay`)
          // thì thắng thầy đứng tên công cụ — catalog về trễ mà ghi đè là hỏi tình duyên
          // lại gặp thầy sự nghiệp (QC 16/12).
          if (m && !_authorChosen) { setAuthor(m.id); fillIntroMaster(m); }
          // Công cụ CHƯA gán thầy nào trong `master_profiles.tool_ids`: đừng để thầy ghim từ
          // trang trước (vd Bắc Minh xem tướng) đứng tiếp ở trang luận lá số.
          else if (!m && !_authorChosen && TOOL_DEFAULT_THAY[ACTIVE]) setAuthor(TOOL_DEFAULT_THAY[ACTIVE]);
        }
      });
    });
  }

  // Icon cố định cạnh tên tool trên `.ws-top` (thanh tiêu đề sticky) — DÙNG
  // LẠI icon sẵn có của mỗi công cụ trong TOOLS (`tool_pricing.icon`, cùng
  // nguồn với sidebar/Cmd+K), không phải ảnh minh hoạ. Ảnh 1024×1024 thu nhỏ
  // xuống 32-40px thì mờ, không đọc được chi tiết — icon đơn sắc thì rõ ở mọi
  // cỡ. Gọi lại mỗi lần TOOLS cập nhật (renderSidebar) nên luôn khớp icon mới
  // nhất; không gắn với vòng đời ẩn/hiện của #introHost.
  function mountToolIcon() {
    var titleEl = document.querySelector('.ws-title');
    if (!titleEl || !titleEl.parentNode) return;
    var it = null;
    TOOLS.forEach(function (g) { g.items.forEach(function (x) { if (x.id === ACTIVE) it = x; }); });
    if (!it) return;
    var old = titleEl.parentNode.querySelector('.ws-avatar');
    if (old) old.remove();
    var box = document.createElement('div');
    box.className = 'ws-avatar';
    box.innerHTML = svg(it.icon || 'grid', 'ic');
    titleEl.parentNode.insertBefore(box, titleEl);
  }

  // ── SIDEBAR KIỂU CHATGPT (2026-09-26) ──
  // Mỗi mục là MỘT TRANG, bấm là đi — không còn nhóm xổ ra/gập lại. "Gần đây"
  // là hội thoại gộp MỌI công cụ (cùng nguồn với `/app/tro-chuyen`: localStorage
  // `app_hist_v1_*` + `/api/tuvi-chats`). Tài khoản dồn xuống đáy, bấm mở menu.
  // Bỏ hẳn tabbar dưới đáy điện thoại: mọi đích của nó đều nằm ở đây.
  // `href` phải khớp đường dẫn mà `shell-soft-nav.js` dùng để tô mục đang mở.
  var SB_NAV = [
    { id: 'luan-giai-tuvi', label: T('js.shell.luan-giai-sb', 'Luận Giải'), href: '/app/luan-giai-tuvi', icon: 'scroll-text' },
    { id: 'chu-trinh-cuoc-doi', label: T('js.shell.chu-trinh-sb', 'Chu Trình Cuộc Đời'), href: '/app/chu-trinh-cuoc-doi', icon: 'hourglass' },
    { id: 'thay', label: T('js.shell.cac-thay', 'Các Thầy'), href: '/app/thay', icon: 'users' },
    { id: 'cong-cu', label: T('js.shell.cong-cu', 'Công cụ'), href: '/app/cong-cu', icon: 'layout-grid' },
    { id: 'so-la-so', label: T('js.shell.la-so', 'Lá số'), href: '/app/so-la-so', icon: 'folder' },
    { id: 'bao-cao', label: T('js.shell.bao-cao', 'Báo cáo'), href: '/app/bao-cao', icon: 'file-text' },
    { id: 'thu-vien', label: T('js.shell.thu-vien', 'Thư viện'), href: '/thu-vien', icon: 'book-open' },
  ];
  var SB_MORE = [
    { id: 'tro-chuyen', label: T('js.shell.tat-ca-luot-hoi-thay', 'Tất cả lượt Hỏi Thầy'), href: '/app/tro-chuyen', icon: 'message-circle' },
    { id: 'nhiem-vu', label: T('js.shell.nhiem-vu-nhan-luong', 'Nhiệm vụ nhận Lượng'), href: '/app/ho-so#nhiemvu', icon: 'check-circle' },
    { id: 'moi-ban', label: T('js.shell.moi-ban-be', 'Mời bạn bè'), href: '/app/ho-so#moiban', icon: 'gift' },
    { id: 'nap-luong', label: T('js.shell.nap-luong', 'Nạp Lượng'), href: '/app/nap-luong', icon: 'wallet' },
  ];
  var SB_RECENT_MAX = 20;
  var SB_MINI_KEY = 'sb_mini_v1';
  function sbItem(it, extra) {
    return '<a class="sbn-item' + (it.id === ACTIVE ? ' active' : '') + '" href="' + H(it.href) + '" data-tip="' + esc(it.label) + '" aria-label="' + esc(it.label) + '"' + (extra || '') + '>' +
      svg(it.icon) + '<span class="sbn-tx">' + esc(it.label) + '</span></a>';
  }
  function renderSidebar() {
    var host = document.getElementById('shell-sidebar');
    if (!host) return;
    var h = '<div class="sbn-top">' +
      '<a class="sbn-brand" href="' + H('/app') + '"><img src="/seal-128.webp" alt="" width="28" height="28"><b>' + T('js.shell.minh-bao', 'Minh Bảo') + '</b></a>' +
      '<button class="sbn-ib" type="button" data-sbn="search" data-tip="' + esc(T('js.shell.tim-kiem-ctrl-k', 'Tìm kiếm (Ctrl K)')) + '" aria-label="' + esc(T('js.shell.tim-kiem', 'Tìm kiếm')) + '">' + svg('search') + '</button>' +
      '<button class="sbn-ib" type="button" data-sbn="collapse" data-tip="' + esc(T('js.shell.thu-gon-thanh-ben', 'Thu gọn thanh bên')) + '" aria-label="' + esc(T('js.shell.thu-gon-thanh-ben', 'Thu gọn thanh bên')) + '">' + svg('panel-left') + '</button>' +
      '</div><nav class="sbn-scroll" aria-label="' + esc(T('js.shell.dieu-huong', 'Điều hướng')) + '">' +
      '<a class="sbn-item" href="' + H('/app') + '" data-sbn="new" data-tip="' + esc(T('js.shell.hoi-thay-moi', 'Hỏi Thầy mới')) + '" aria-label="' + esc(T('js.shell.hoi-thay-moi', 'Hỏi Thầy mới')) + '">' + svg('pen-line') + '<span class="sbn-tx">' + T('js.shell.hoi-thay-moi', 'Hỏi Thầy mới') + '</span></a>';
    SB_NAV.forEach(function (it) { h += sbItem(it); });
    h += '<button class="sbn-item" type="button" data-sbn="more" aria-expanded="false">' + svg('more-horizontal') + '<span class="sbn-tx">' + T('js.shell.them', 'Thêm') + '</span></button>' +
      '<div class="sbn-more" hidden>';
    SB_MORE.forEach(function (it) { h += sbItem(it); });
    h += '</div>' +
      '<div class="sbn-sec"><span>' + T('js.shell.gan-day', 'Gần đây') + '</span><a href="' + H('/app/tro-chuyen') + '">' + T('js.shell.xem-tat-ca', 'Xem tất cả') + '</a></div>' +
      '<div class="sbn-recent" id="sbRecent"></div>' +
      '</nav>' +
      // Thẻ QR Zalo tĩnh — chỉ máy tính (CSS ẩn trên cảm ứng/màn thấp/sb-mini).
      // `loading=lazy`: ảnh trong khối display:none không bị tải.
      (zlSnoozed() ? '' :
        '<div class="sbn-zalo" id="sbZalo">' +
          '<button type="button" class="zl-x" aria-label="' + esc(T('js.shell.an', 'Ẩn')) + '">✕</button>' +
          '<b>' + T('js.shell.hoi-thay-qua-zalo', 'Hỏi thầy qua Zalo') + '</b><small>' + T('js.shell.quet-ma-bang-zalo-nhan-cau', 'Quét mã bằng Zalo, nhắn câu hỏi — thầy trả lời ngay') + '</small>' +
          '<img src="/zalo-oa-qr.png" width="132" height="132" loading="lazy" alt="' + esc(T('js.shell.ma-qr-zalo-oa-tu-vi', 'Mã QR Zalo OA Tử Vi Minh Bảo')) + '">' +
        '</div>') +
      '<div class="sbn-foot">' +
        '<div class="sbn-menu" id="sbMenu" hidden>' +
          '<div class="sbn-mail" id="sbMail"></div>' +
          '<a class="sbn-item" href="' + H('/app/ho-so') + '#account">' + svg('user') + '<span class="sbn-tx">' + T('js.shell.ho-so-cai-dat', 'Hồ sơ &amp; cài đặt') + '</span></a>' +
          '<a class="sbn-item" href="' + H('/app/nap-luong') + '">' + svg('wallet') + '<span class="sbn-tx">' + T('js.shell.nap-luong', 'Nạp Lượng') + '</span><span class="sbn-bal" id="sbBalance"></span></a>' +
          '<button class="sbn-item" type="button" data-act="theme">' + svg('moon') + '<span class="sbn-tx">' + T('js.shell.doi-nen-sang-toi', 'Đổi nền sáng/tối') + '</span></button>' +
          '<hr>' +
          '<a class="sbn-item" href="' + H('/contact.html') + '">' + svg('message-circle') + '<span class="sbn-tx">' + T('js.shell.ho-tro', 'Hỗ trợ') + '</span></a>' +
          // Mặc định ẨN — khách chưa đăng nhập thấy "Đăng xuất" là bịa ra một
          // hành động không có thật. `paintAuth()` tự hiện khi có session.
          // Khách ẩn danh (phiên Supabase is_anonymous): hiện "Đăng nhập" để mở
          // đúng luồng có sẵn cho người ĐÃ có tài khoản; không có "Đăng xuất".
          '<button class="sbn-item" type="button" data-act="login" id="sbLogin" style="display:none">' + svg('door-open') + '<span class="sbn-tx">' + T('js.auth.dang-nhap', 'Đăng nhập') + '</span></button>' +
          '<a class="sbn-item danger" href="#" data-act="signout" id="sbSignout" style="display:none">' + svg('door-open') + '<span class="sbn-tx">' + T('js.shell.dang-xuat', 'Đăng xuất') + '</span></a>' +
        '</div>' +
        '<div class="sbn-lang" data-lang-switcher data-dir="up" hidden></div>' +
        '<button class="sbn-item sbn-me" type="button" data-sbn="me" aria-haspopup="true" aria-expanded="false">' +
          '<span class="ava" id="sbAva">?</span>' +
          '<span class="sbn-tx"><b id="sbName">' + T('js.shell.khach', 'Khách') + '</b><span id="sbSub">' + T('js.shell.dang-nhap-de-luu-lich-su', 'Đăng nhập để lưu lịch sử') + '</span></span>' +
        '</button>' +
      '</div>';
    host.innerHTML = h;
    mountToolIcon();
    wireSidebar(host);
    if (window.TVMB_I18N) window.TVMB_I18N.mountAll();
    var zl = host.querySelector('#sbZalo');
    if (zl) {
      zl.querySelector('.zl-x').addEventListener('click', function () {
        zl.remove();
        try { localStorage.setItem(ZL_CLOSED_KEY, String(Date.now())); } catch (e) { /* ignore */ }
        zlTrack('sb_close');
      });
      if (getComputedStyle(zl).display !== 'none') zlTrack('sb_shown');
    }
    paintAuth();
    renderSidebarRecent();
  }
  function setSbMini(on) {
    document.documentElement.classList.toggle('sb-mini', on);
    try { localStorage.setItem(SB_MINI_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    var b = document.querySelector('[data-sbn="collapse"]');
    if (b) {
      var tip = on ? T('js.shellui.mo-thanh-ben', 'Mở thanh bên') : T('js.shell.thu-gon-thanh-ben', 'Thu gọn thanh bên');
      b.setAttribute('data-tip', tip); b.setAttribute('aria-label', tip);
    }
  }
  function wireSidebar(host) {
    var menu = host.querySelector('#sbMenu'), me = host.querySelector('[data-sbn="me"]');
    host.addEventListener('click', function (e) {
      var t = e.target.closest('[data-sbn],[data-act]');
      if (!t || !host.contains(t)) return;
      var k = t.getAttribute('data-sbn') || t.getAttribute('data-act');
      if (k === 'new' && CHAT_HOME) {
        // Đang ở màn chat rồi: "Hỏi Thầy mới" dọn tại chỗ, không tải trang.
        e.preventDefault(); newChat();
        if (window.matchMedia('(max-width:900px)').matches) { host.classList.remove('open'); syncBackdrop(); }
      } else if (k === 'collapse') {
        // Điện thoại: nút này là "đóng ngăn kéo"; desktop: thu gọn thành dải icon.
        if (window.matchMedia('(max-width:900px)').matches) { host.classList.remove('open'); syncBackdrop(); }
        else setSbMini(!document.documentElement.classList.contains('sb-mini'));
      } else if (k === 'search') {
        e.preventDefault(); openCmd();
      } else if (k === 'more') {
        var box = host.querySelector('.sbn-more');
        box.hidden = !box.hidden; t.setAttribute('aria-expanded', String(!box.hidden));
      } else if (k === 'me') {
        // Khách chưa đăng nhập: không có gì để mở — đưa thẳng tới trang đăng nhập.
        var s = window.Auth && Auth.getSession && Auth.getSession();
        if (!(s && s.user)) { location.href = H('/app/ho-so') + '#account'; return; }
        menu.hidden = !menu.hidden; me.setAttribute('aria-expanded', String(!menu.hidden));
      } else if (k === 'theme') {
        toggleTheme(); menu.hidden = true;
      } else if (k === 'login') {
        // Khách ẩn danh: Auth.require() bỏ qua modal khi đã có session, nên gọi thẳng.
        e.preventDefault(); menu.hidden = true;
        if (window.showAuthModal) window.showAuthModal(null, 'signin');
      } else if (k === 'signout') {
        e.preventDefault();
        try { window.Auth && Auth.signOut && Auth.signOut(); } catch (err) { /* ignore */ }
        location.href = H('/');
      }
    });
    document.addEventListener('click', function (e) {
      if (!menu.hidden && !menu.contains(e.target) && !me.contains(e.target)) { menu.hidden = true; me.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { menu.hidden = true; me.setAttribute('aria-expanded', 'false'); } });
    // Điện thoại: bấm một mục là đi — đóng ngăn kéo (soft-nav không tải lại trang).
    host.addEventListener('click', function (e) {
      if (e.target.closest('a[href]') && window.matchMedia('(max-width:900px)').matches) { host.classList.remove('open'); syncBackdrop(); }
    });
  }

  // ── "GẦN ĐÂY": hội thoại gộp mọi công cụ ──
  // CÙNG cách hợp nhất với `/app/tro-chuyen` (local + /api/tuvi-chats lọc type
  // 'app-'). Bản server chỉ xin MỘT lần mỗi tab rồi giữ trong sessionStorage
  // 10 phút — sidebar dựng trên MỌI trang, gọi API mỗi lượt chuyển trang là
  // bắt cả site chờ một danh sách phụ.
  var SB_RECENT_SS = 'sb_recent_srv_v1';
  function sbRecentLocal() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('app_hist_v1_') === 0) {
          var tool = k.slice(12);
          (JSON.parse(localStorage.getItem(k)) || []).forEach(function (s) { out.push({ id: s.id, tool: tool, title: s.title, updatedAt: s.updatedAt, q: sessTopic(s) }); });
        }
      }
    } catch (e) { /* ignore */ }
    return out;
  }
  // NGUỒN DUY NHẤT dựng link mở lại một phiên — `/app/tro-chuyen` và trang Hồ
  // sơ gọi qua `window.shellRestoreHref`. Mã tool (SHELL_ACTIVE) KHÔNG phải lúc
  // nào cũng là đường dẫn: tự ghép `/app/<tool>` là 404 (`/app/home` — chính là
  // lượt Hỏi Thầy phổ biến nhất). Thêm công cụ mà mã ≠ route thì khai ở đây.
  var RESTORE_ROUTE = { 'home': '/app', 'kieu-toc-phan-tich': '/app/kieu-toc', 'trang-diem-phan-tich': '/app/trang-diem' };
  function sbRecentHref(s) { return H(RESTORE_ROUTE[s.tool] || '/app/' + s.tool) + '?restore=' + encodeURIComponent(s.id); }
  window.shellRestoreHref = function (tool, id) { return sbRecentHref({ tool: tool, id: id }); };
  function paintSidebarRecent(list) {
    var el = document.getElementById('sbRecent');
    if (!el) return;
    var seen = {}, arr = [];
    list.forEach(function (s) { if (s && s.id && !seen[s.id]) { seen[s.id] = 1; arr.push(s); } });
    arr.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    if (!arr.length) { el.innerHTML = '<div class="sbn-empty">' + T('js.shell.cac-luot-hoi-thay-cua-ban', 'Các lượt Hỏi Thầy của bạn sẽ hiện ở đây.') + '</div>'; return; }
    var cur = sessionId;
    el.innerHTML = arr.slice(0, SB_RECENT_MAX).map(function (s) {
      var t = findToolItem(s.tool);
      var name = s.q || s.title || (t && t.label) || T('js.shellui.hoi-thay', 'Hỏi Thầy');
      return '<a class="sbn-item' + (s.id === cur ? ' active' : '') + '" href="' + sbRecentHref(s) + '"><span class="sbn-tx">' + esc(name) + '</span></a>';
    }).join('');
  }
  function renderSidebarRecent() {
    var loc = sbRecentLocal();
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(SB_RECENT_SS) || 'null'); } catch (e) { /* ignore */ }
    paintSidebarRecent(loc.concat(cached && cached.list ? cached.list : []));
    if (cached && Date.now() - cached.t < 600000) return;
    if (!getToken()) return; // khách vãng lai — chỉ có bản trên máy
    freshToken().then(function (tok) {
      if (!tok) return;
      return fetch('/api/tuvi-chats', { headers: { Authorization: 'Bearer ' + tok } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.chats) return;
          var srv = j.chats
            .filter(function (c) { return (c.type || '').indexOf('app-') === 0; })
            .map(function (c) { return { id: c.id, tool: (c.type || '').slice(4), title: c.label, updatedAt: +new Date(c.updated_at), q: c.last_msg ? String(c.last_msg).slice(0, 80) : '' }; });
          try { sessionStorage.setItem(SB_RECENT_SS, JSON.stringify({ t: Date.now(), list: srv })); } catch (e) { /* ignore */ }
          paintSidebarRecent(sbRecentLocal().concat(srv));
        });
    }).catch(function () { /* danh sách phụ — hỏng thì còn bản trên máy */ });
  }

  function findToolItem(id) {
    var found = null;
    TOOLS.forEach(function (g) { g.items.forEach(function (it) { if (it.id === id) found = it; }); });
    return found;
  }


  // ── KHUNG KẾT QUẢ KIỂU ARTIFACT (Claude, 2026-09-26) ──
  // Chat-first trên desktop: `.ws` là khung bên phải. Thêm vào đầu khung hai
  // nút như artifact của Claude — Mở rộng (`art-wide`, chat co về --rail-w) và
  // Đóng (`art-closed`, chat chiếm trọn). Trong chat có THẺ KẾT QUẢ để mở lại.
  // Điện thoại: `.ws` nằm DƯỚI lớp chat, thẻ kết quả = đóng lớp chat.
  function setArtWideLabel(wide) {
    var ab = document.querySelector('.rh-art');
    if (ab) {
      ab.textContent = wide ? T('js.shellui.thu-gon', 'Thu gọn') : T('js.shellui.ket-qua', 'Kết quả');
      var tip = wide ? T('js.shellui.thu-gon-ket-qua', 'Thu gọn kết quả') : T('js.shellui.xem-ket-qua', 'Xem kết quả');
      ab.setAttribute('data-tip', tip); ab.setAttribute('aria-label', tip);
    }
  }
  function openArtPanel() {
    if (window.matchMedia('(max-width:900px)').matches) { closeRailUI(); return; }
    document.body.classList.remove('art-closed');
    var ab = document.querySelector('.rh-art'); if (ab) ab.classList.remove('has-new');
  }
  function mountArtControls() {
    var top = document.querySelector('.ws-top');
    if (!top || top.querySelector('.ws-art-ctl')) return;
    var box = document.createElement('div');
    box.className = 'ws-art-ctl';
    box.innerHTML =
      ('<button type="button" class="ws-art-btn" data-art="wide" data-tip="' + T('js.shellui.mo-rong', 'Mở rộng') + '" aria-label="' + T('js.shellui.mo-rong', 'Mở rộng') + '">') + svg('maximize') + '</button>' +
      ('<button type="button" class="ws-art-btn" data-art="close" data-tip="' + T('js.shellui.dong', 'Đóng') + '" aria-label="' + T('js.shellui.dong', 'Đóng') + '">') + svg('x') + '</button>';
    top.appendChild(box);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-art]'); if (!b) return;
      if (b.getAttribute('data-art') === 'close') {
        document.body.classList.add('art-closed'); document.body.classList.remove('art-wide'); setArtWideLabel(false);
      } else {
        var wide = document.body.classList.toggle('art-wide'); setArtWideLabel(wide);
        var tip = wide ? T('js.shellui.thu-hep', 'Thu hẹp') : T('js.shellui.mo-rong', 'Mở rộng');
        b.setAttribute('data-tip', tip); b.setAttribute('aria-label', tip);
      }
    });
  }
  function appendArtCard() {
    var chat = document.getElementById('chat'); if (!chat) return;
    var old = chat.querySelector('.art-card'); if (old) old.remove();
    var card = document.createElement('button');
    card.type = 'button'; card.className = 'art-card';
    card.innerHTML = '<span class="art-ic">' + svg('file-text') + '</span><span class="art-tx"><b>' + esc(wsTitleText()) + T('js.shellui.ket-qua-bam-de-mo', '</b><span>Kết quả · Bấm để mở</span></span>');
    card.addEventListener('click', openArtPanel);
    chat.appendChild(card); chat.scrollTop = chat.scrollHeight;
  }

  // ── RENDER RAIL ──
  function renderRail() {
    var host = document.getElementById('shell-rail');
    if (!host) return;
    host.innerHTML =
      '<header class="rail-h">' +
      // ☰ mở sidebar trên điện thoại — từ 2026-09-26 không còn tabbar dưới
      // đáy, khung chat phủ toàn màn phải tự có lối vào điều hướng. Màn chat
      // trang chủ: đầu khung là MINH BẢO (ấn) cho tới khi một thầy được mời vào.
      ('<button class="rh-btn rh-menu mobile-only" type="button" data-act="sb-open" data-tip="' + T('js.shellui.mo-thanh-ben', 'Mở thanh bên') + '" aria-label="' + T('js.shellui.mo-thanh-ben', 'Mở thanh bên') + '">') + svg('menu') + '</button>' +
      '<img class="rail-ava" src="' + (CHAT_HOME && !_navDone ? '/seal-128.webp' : authorAva()) + ('" alt="' + T('js.shellui.hoi-thay', 'Hỏi Thầy') + '" data-tip="' + T('js.shellui.doi-thay-luan-giai', 'Đổi thầy luận giải') + '">') +
      // id="railHTitle": Henry 2026-09-23 — bấm gợi ý chuyển tool NGAY TRONG
      // rail (startInlineTool, không điều hướng trang) thì tiêu đề đổi sang
      // TÊN TOOL thay vì tên chung "Trợ lý Luận Đường", cho biết đang ở luồng
      // nào. Xem setHeaderTitle().
      '<div><b id="railHTitle">' + (CHAT_HOME ? (_navDone ? esc(authorLabel()) : T('js.shell.minh-bao', 'Minh Bảo')) : T('js.shellui.hoi-thay', 'Hỏi Thầy')) + '</b><span>' + (CHAT_HOME ? (_navDone ? T('js.shellui.dang-tiep-chuyen', 'Đang tiếp chuyện') : T('js.shellui.nguoi-dan-duong', 'Người dẫn đường')) : esc(authorLabel())) + '</span></div>' +
      '<div class="tools">' +
        // Đợt 0 (2026-09-24, đóng vai khách chụp màn hình thật): chat-first
        // trên mobile KHÔNG có đường lui rõ ràng — "Kết quả" đọc như một
        // ĐÍCH ĐẾN, không đọc như nút đóng, nên khách nhìn mãi mới thấy. Thêm
        // hẳn nút ← riêng, luôn nằm đầu tiên bên trái (chỗ khách quen tìm nút
        // back), làm ĐÚNG MỘT việc: đóng lớp chat, lộ `.ws` bên dưới — cùng
        // hành vi với `rail-close`/`closeRailUI()`. "Kết quả" giữ nguyên vai
        // trò nút hành động (đổi tên "Thu gọn" trên desktop), không kiêm
        // nhiệm làm nút back nữa.
        (CHAT_HOME
          ? ''
          : CHATFIRST
          ? ('<button class="rh-btn mobile-only rh-back" data-tip="' + T('js.shellui.dong-xem-ket-qua', 'Đóng, xem kết quả') + '" aria-label="' + T('js.shellui.dong-xem-ket-qua', 'Đóng, xem kết quả') + '" data-act="rail-back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px"><path d="M15 5 8 12l7 7"/></svg></button>') +
            ('<button class="rh-btn rh-art" data-tip="' + T('js.shellui.xem-ket-qua', 'Xem kết quả') + '" aria-label="' + T('js.shellui.xem-ket-qua', 'Xem kết quả') + '" data-act="artifact">' + T('js.shellui.ket-qua', 'Kết quả') + '</button>')
          : ('<button class="rh-btn mobile-only" data-tip="' + T('js.shellui.dong', 'Đóng') + '" aria-label="' + T('js.shellui.dong', 'Đóng') + '" data-act="rail-close">✕</button>')) +
        (HIST_ON && !CHAT_HOME ? ('<button class="rh-btn" data-tip="' + T('js.shellui.lich-su-hoi-thoai', 'Lịch sử hội thoại') + '" aria-label="' + T('js.shellui.lich-su-hoi-thoai', 'Lịch sử hội thoại') + '" data-act="history"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" style="width:15px;height:15px"><path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/></svg></button>') : '') +
        ('<button class="rh-btn" data-tip="' + T('js.shellui.chia-se-phien', 'Chia sẻ phiên') + '" aria-label="' + T('js.shellui.chia-se-phien', 'Chia sẻ phiên') + '" data-act="share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" style="width:15px;height:15px"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/></svg></button>') +
        ('<button class="rh-btn" data-tip="' + T('js.shellui.hoi-thoai-moi', 'Hội thoại mới') + '" aria-label="' + T('js.shellui.hoi-thoai-moi', 'Hội thoại mới') + '" data-act="newchat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" style="width:15px;height:15px"><path d="M12 5v14M5 12h14"/></svg></button>') +
      '</div></header>' +
      (HIST_ON ? '<div class="rail-hist" id="railHist" style="display:none"></div>' : '') +
      '<div class="ctx" id="railCtx" style="display:none"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="width:13px;height:13px;flex:0 0 auto"><path d="M13 2 3 14h7l-1 8 10-12h-7z"/></svg> <span id="railCtxTxt"></span></div>' +
      '<button type="button" class="rail-report" id="railReport" style="display:none"></button>' +
      '<div class="chat" id="chat">' +
        '<div class="rail-empty" id="railEmpty"><div class="ei"><img src="' + authorAva() + ('" alt=""></div>' + T('js.shellui.chua-co-la-so-nao', '<b>Chưa có lá số nào</b>')) +
        T('js.shellui.ban-lap-la-so-o-khung', '<p>Bạn lập lá số ở khung giữa xong, thầy trả lời liền —<br>chuyện sự nghiệp, tình duyên, năm nay, tháng tới, hỏi gì cũng được.</p></div>') +
      '</div>' +
      '<div class="rail-meter" id="railMeter" style="display:none"></div>' +
      '<div class="fam-strip" id="famStrip" style="display:none"></div>' +
      '<div class="rail-sugg" id="railSugg" style="display:none"></div>' +
      '<div class="rail-thumbs" id="railThumbs" style="display:none"></div>' +
      // Lối sang Zalo cho CẢM ỨNG: trên điện thoại rail phủ kín màn hình, che
      // mất nút Zalo của cụm FAB (xem khối ZALO OA). Máy tính ẩn bằng CSS.
      '<a class="rail-zalo" id="railZalo" href="' + ZALO_OA_URL + ('" target="_blank" rel="noopener"><span class="zl-badge" aria-hidden="true">' + T('js.shellui.zalo', 'Zalo') + '</span><span>' + T('js.shellui.hoac-nhan-thay-ngay-trong-zalo', 'Hoặc nhắn thầy ngay trong <b>Zalo</b>') + ' <span aria-hidden="true">→</span></span></a>') +
      '<div class="rail-in">' +
        ('<button class="rail-attach" id="railAttach" data-act="attach" data-tip="' + T('js.shellui.lap-la-so-truoc-da', 'Lập lá số trước đã') + '" aria-label="' + T('js.shellui.gui-anh', 'Gửi ảnh') + '" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:17px;height:17px"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.6"/><path d="m21 15-5-5L5 21"/></svg></button>') +
        '<input type="file" id="railFile" accept="image/*" multiple hidden>' +
        ('<textarea id="railInput" rows="1" placeholder="' + T('js.shellui.lap-la-so-de-bat-dau', 'Lập lá số để bắt đầu hỏi…') + '" disabled></textarea>') +
        ('<button class="send" id="railSend" disabled data-act="send" data-tip="' + T('js.shellui.gui', 'Gửi') + '" aria-label="' + T('js.shellui.gui', 'Gửi') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg></button></div>');
    host.querySelector('[data-act="send"]').addEventListener('click', sendMsg);
    host.querySelector('#railZalo').addEventListener('click', function () { zlTrack('rail'); });
    host.querySelector('[data-act="newchat"]').addEventListener('click', newChat);
    var _hb = host.querySelector('[data-act="history"]'); if (_hb) _hb.addEventListener('click', toggleHistPanel);
    var _shb = host.querySelector('[data-act="share"]'); if (_shb) _shb.addEventListener('click', shareSession);
    // 🪤 Ở chế độ chat-first nút này KHÔNG tồn tại (đã thay bằng `artifact`),
    // nên phải hỏi trước — `querySelector` trả `null` là ném ngay tại boot,
    // chết cả rail.
    var _rc = host.querySelector('[data-act="rail-close"]');
    if (_rc) _rc.addEventListener('click', closeRailUI);
    var _rb = host.querySelector('[data-act="rail-back"]');
    if (_rb) _rb.addEventListener('click', closeRailUI);
    // Nút "Kết quả" của chat-first làm HAI việc khác nhau tuỳ khổ màn, vì ở hai
    // khổ đó `.ws` nằm ở hai chỗ khác hẳn:
    //  · mobile (≤900px): `.ws` nằm DƯỚI rail (rail là lớp phủ) ⇒ đóng rail là
    //    thấy kết quả, y như nút ← (rail-back)/✕ cũ;
    //  · desktop: cả hai cột cùng hiện, `.ws` chỉ hẹp ⇒ nở nó ra (`art-wide`).
    var _ab = host.querySelector('[data-act="artifact"]');
    if (_ab) _ab.addEventListener('click', function () {
      _ab.classList.remove('has-new');
      if (window.matchMedia('(max-width:900px)').matches) { closeRailUI(); return; }
      // Khung kết quả đang ĐÓNG (nút ✕ của nó) thì bấm lần này là MỞ lại.
      if (document.body.classList.contains('art-closed')) { openArtPanel(); return; }
      var wide = document.body.classList.toggle('art-wide');
      // Nút CHỈ có chữ (không chứa <svg>) nên `textContent` ở đây an toàn —
      // xem luật "nút chỉ-icon cấm textContent" trong docs/ICONS.md.
      _ab.textContent = wide ? T('js.shellui.thu-gon', 'Thu gọn') : T('js.shellui.ket-qua', 'Kết quả');
      // `data-tip` và `aria-label` phải đổi CÙNG LÚC: đổi mỗi tooltip thì trình
      // đọc màn hình vẫn đọc nhãn cũ ("Xem kết quả") trong khi nút đã là "Thu
      // gọn". `npm run check:tooltip` canh đúng chỗ này — và đã bắt thật.
      var _tip = wide ? T('js.shellui.thu-gon-ket-qua', 'Thu gọn kết quả') : T('js.shellui.xem-ket-qua', 'Xem kết quả');
      _ab.setAttribute('data-tip', _tip); _ab.setAttribute('aria-label', _tip);
    });
    host.querySelector('.rail-ava').addEventListener('click', function () { openAuthorModal(CHAT_HOME ? joinThay : null); });
    var _sbo = host.querySelector('[data-act="sb-open"]');
    if (_sbo) _sbo.addEventListener('click', function () {
      var sb = document.getElementById('shell-sidebar'); if (sb) { sb.classList.add('open'); syncBackdrop(); }
    });
    host.querySelector('[data-act="attach"]').addEventListener('click', function () { var f = document.getElementById('railFile'); if (f) f.click(); });
    document.getElementById('railFile').addEventListener('change', onPickFiles);
    var ta = document.getElementById('railInput');
    ta.addEventListener('input', function () { autoGrow(ta); });
    mountMentionPicker(ta); // PHẢI đứng trước handler Enter — menu mở thì Enter là CHỌN, không phải gửi
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } });
  }

  // ── MENU "@" CHỌN THẦY (kiểu WhatsApp, Henry 2026-09-27) ──
  // Gõ "@" trong ô chat → sổ danh sách thầy CÓ MẶT trong cuộc trò chuyện:
  // thầy đang tiếp chuyện + các thầy môn khác mời được (GUEST_MASTERS — chỉ
  // họ có `addressMaster`, xem detectAddressMaster). Gõ tiếp để lọc, không cần
  // dấu ("@tam" → Tâm Kính). Chọn = thay "@chữ-đang-gõ" bằng "@Tên ". Chỉ ở
  // luồng lá số (`ctx.birth && !ctx.scenario`) — ngoài đó "@" không có nghĩa.
  function foldVi(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  // "Cả nhà mình" (docs/DAC-TRUNG-PLAN.md) — người nhà trong Sổ lá số (nhóm
  // gia_dinh) đứng ĐẦU menu "@": một cử chỉ gọi được cả người lẫn thầy. Tải
  // lười ở lần gõ "@" đầu tiên; chưa đăng nhập / lỗi mạng → [] im lặng.
  var _family = null, _familyLoading = false;
  function loadFamily(done) {
    if (_family || _familyLoading) return;
    var tk = getToken(); if (!tk) { _family = []; return; }
    _familyLoading = true;
    fetch('/api/charts', { headers: { Authorization: 'Bearer ' + tk } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var b = ctx && ctx.birth;
        _family = ((d && d.items) || []).filter(function (it) {
          var x = it.birth || {};
          if (it.relation !== 'gia_dinh' || !x.ngay) return false;
          // Lá số đang xem (chính người hỏi) không phải "người nhà".
          return !(b && +x.ngay === +b.day && +x.thang === +b.month && +x.nam === +b.year);
        }).map(function (it) {
          return { id: it.id, name: String(it.label || (it.birth && it.birth.hoten) || (T('js.shellui.nguoi-nha', 'Người nhà ') + it.birth.nam)).trim() };
        });
      })
      .catch(function () { _family = []; })
      .then(function () { _familyLoading = false; if (done) done(); });
  }
  // "@Tên người nhà" ở bất kỳ đâu trong câu → id `user_charts` (addressMember,
  // lib/contract/v1.ts). Tên dài khớp trước để "@Bé An" không bị "@Bé" nuốt.
  function detectAddressMember(text) {
    if (!_family || !_family.length) return null;
    var t = String(text || '').toLocaleLowerCase('vi-VN');
    var list = _family.slice().sort(function (a, b) { return b.name.length - a.name.length; });
    var best = null, at = -1;
    for (var i = 0; i < list.length; i++) {
      var k = t.indexOf('@' + list[i].name.toLocaleLowerCase('vi-VN'));
      if (k >= 0 && (at < 0 || k < at)) { at = k; best = list[i].id; }
    }
    return best;
  }
  // ── SỔ TIÊN TRI (docs/DAC-TRUNG-PLAN.md) ──
  // Server chỉ gắn `done.tienTri` khi GHI THÀNH CÔNG (lib/tien-tri/store.ts).
  // Lần ghi: một dòng rất nhỏ dưới câu trả lời, không giải thích gì thêm.
  // Tới hạn: thầy hỏi lại ngay trong màn chat chính (askTienTri) — một lần/phiên.
  function ngayVN(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? (+p[2]) + '/' + (+p[1]) + '/' + p[0] : iso; }
  function noteTienTri(t) {
    var chat = document.getElementById('chat');
    if (!chat || !t || !t.ngay) return;
    var d = document.createElement('div');
    d.className = 'tt-note';
    d.textContent = T('js.shellui.thay-ghi-vao-so-tien-tri', 'Thầy ghi vào Sổ tiên tri · hỏi lại con ngày ') + ngayVN(t.ngay);
    chat.appendChild(d);
    chat.scrollTop = chat.scrollHeight;
    try { track('cta_click', { tool_id: ACTIVE, slug: 'tien_tri_ghi' }); } catch (e) { /* ignore */ }
    askKenhNhac(t.ngay);
  }
  // "Thầy tự nhắn": hỏi ĐÚNG MỘT lần, ngay sau lần ghi sổ đầu tiên — lúc lý do
  // đã nằm sẵn trước mắt khách (ngày hỏi lại), không cần thuyết phục gì thêm.
  // Telegram → mở link nối bot (/api/channels/telegram/link); đã nối rồi thì
  // không hỏi. Web push theo người chưa có đường gửi nên chưa đưa ra lựa chọn.
  function askKenhNhac(ngay) {
    var tk = getToken(), chat = document.getElementById('chat');
    if (!tk || !chat) return;
    try { if (localStorage.getItem('tvmb_tt_kenh')) return; } catch (e) { return; }
    fetch('/api/channels/telegram/link', { headers: { Authorization: 'Bearer ' + tk } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (st) {
        if (!st) return; // mạng hỏng thì để lần ghi sau hỏi lại
        try { localStorage.setItem('tvmb_tt_kenh', '1'); } catch (e) { /* ignore */ }
        if (st.linked) return;
        var d = document.createElement('div');
        d.className = 'tt-kenh';
        d.innerHTML = T('js.shellui.den-ngay', '<span>Đến ngày ') + esc(ngayVN(ngay)) + T('js.shellui.con-muon-thay-nhan-qua-dau', ' con muốn thầy nhắn qua đâu?</span>') +
          ('<div class="tt-act"><button type="button" data-k="tg">' + T('js.shellui.telegram', 'Telegram') + '</button><button type="button" data-k="app">' + T('js.shellui.chi-khi-con-mo-app', 'Chỉ khi con mở app') + '</button></div>');
        chat.appendChild(d); chat.scrollTop = chat.scrollHeight;
        d.addEventListener('click', function (e) {
          var b = e.target.closest('button'); if (!b) return;
          var k = b.getAttribute('data-k');
          try { track('cta_click', { tool_id: ACTIVE, slug: 'tien_tri_kenh', meta: { kenh: k } }); } catch (e2) { /* ignore */ }
          if (k !== 'tg') { d.remove(); return; }
          // Mở tab TRƯỚC await — trình duyệt chặn window.open sau lời gọi mạng.
          var w = window.open('about:blank', '_blank');
          fetch('/api/channels/telegram/link', { method: 'POST', headers: { Authorization: 'Bearer ' + tk } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (res) {
              if (res && res.url) { if (w) w.location.href = res.url; else location.href = res.url; }
              else if (w) w.close();
              d.innerHTML = '<span>' + (res && res.url ? T('js.shellui.con-bam-start-trong-telegram-la', 'Con bấm Start trong Telegram là xong — tới ngày thầy nhắn.') : T('js.shellui.chua-mo-duoc-telegram-con-thu', 'Chưa mở được Telegram, con thử lại ở trang Hồ sơ nhé.')) + '</span>';
            })
            .catch(function () { if (w) w.close(); d.remove(); });
        });
      })
      .catch(function () { /* ignore */ });
  }
  function askTienTri() {
    var tk = getToken();
    if (!tk || streaming || messages.length) return;
    try { if (sessionStorage.getItem('tvmb_tt_asked')) return; sessionStorage.setItem('tvmb_tt_asked', '1'); } catch (e) { /* ignore */ }
    fetch('/api/tien-tri', { headers: { Authorization: 'Bearer ' + tk } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var it = d && d.item;
        var chat = document.getElementById('chat');
        if (!it) { if (!offerLichRieng()) offerTet(); return; } // không có gì để hỏi lại → mới tới lượt lời mời khác, MỖI PHIÊN MỘT
        if (!chat || streaming || messages.length) return;
        var hero = chat.querySelector('.home-hero'); if (hero) hero.remove();
        document.body.classList.remove('chat-empty');
        var a = (it.author_id && authorById(it.author_id)) || _author;
        var row = document.createElement('div'); row.className = 'msg a';
        row.innerHTML = '<img class="msg-ava" src="' + (a ? '/authors/' + a.id + '.jpg' : authorAva()) + '" alt=""><div class="msg-body">' +
          (a ? T('js.shellui.hom-thay-ten-noi', '<p>Hôm {ngay} thầy {ten} có nói: <i>“{noi}”</i></p>', { ngay: esc(ngayVN(String(it.created_at || '').slice(0, 10))), ten: esc(mn(a)), noi: esc(it.noi_dung) })
            : T('js.shellui.hom-thay-noi', '<p>Hôm {ngay} thầy có nói: <i>“{noi}”</i></p>', { ngay: esc(ngayVN(String(it.created_at || '').slice(0, 10))), noi: esc(it.noi_dung) })) +
          T('js.shellui.chuyen-do-the-nao-roi-con', '<p>Chuyện đó thế nào rồi con?</p>') +
          ('<div class="tt-act"><button type="button" data-k="dung">' + T('js.shellui.dung-roi-thay', 'Đúng rồi thầy') + '</button><button type="button" data-k="chua">' + T('js.shellui.chua-thay-gi', 'Chưa thấy gì') + '</button><button type="button" data-k="de_sau">' + T('js.shellui.de-sau', 'Để sau') + '</button></div></div>');
        chat.appendChild(row); chat.scrollTop = chat.scrollHeight;
        try { track('cta_click', { tool_id: ACTIVE, slug: 'tien_tri_hoi_lai' }); } catch (e) { /* ignore */ }
        row.querySelector('.tt-act').addEventListener('click', function (e) {
          var b = e.target.closest('button'); if (!b) return;
          var k = b.getAttribute('data-k');
          var act = row.querySelector('.tt-act'); if (act) act.remove();
          fetch('/api/tien-tri?id=' + encodeURIComponent(it.id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
            body: JSON.stringify({ ket_qua: k }),
          }).catch(function () { /* ignore — hỏi lại lần sau */ });
          try { track('cta_click', { tool_id: ACTIVE, slug: 'tien_tri_tra_loi', meta: { kq: k } }); } catch (e2) { /* ignore */ }
          if (k === 'de_sau') { row.remove(); return; }
          thayBubble(k === 'dung'
            ? T('js.shellui.thay-ghi-lai-roi-co-gi', '<p>Thầy ghi lại rồi. Có gì con cứ kể tiếp, thầy xem tiếp cho.</p>')
            : T('js.shellui.thay-ghi-lai-la-so-chi', '<p>Thầy ghi lại. Lá số chỉ nói chiều hướng, không phải chuyện chắc chắn xảy ra — chưa thấy gì cũng là điều tốt.</p>'));
        });
      })
      .catch(function () { /* im lặng — sổ hỏng thì màn chat vẫn như cũ */ });
  }

  // ── LỊCH RIÊNG (docs/DAC-TRUNG-PLAN.md) ──
  // Feed .ics ngày tốt / ngày xung tuổi của riêng lá số đang nhớ (app/api/lich,
  // lib/lich/feed.ts). Đăng ký một lần, ứng dụng lịch tự kéo lại mỗi ngày.
  // Lộ ra ở lần quay lại thứ 3 (ngày khác nhau) trên màn chat chính, sau khi
  // Sổ tiên tri không có gì để hỏi — mỗi phiên tối đa một thứ mới. "Để sau" im 14 ngày.
  function moLichRieng(kind) {
    var tk = getToken(), b = birthSnapshot();
    if (!tk || !b || !b.ngay) return Promise.resolve(false);
    // Mở tab TRƯỚC mọi lời gọi mạng — trình duyệt chặn window.open sau await.
    var w = kind === 'google' ? window.open('about:blank', '_blank') : null;
    var H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk };
    return fetch('/api/charts', { method: 'POST', headers: H, body: JSON.stringify({ birth: b, label: b.hoten || '' }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.item) throw new Error('chart');
        return fetch('/api/lich', { method: 'POST', headers: H, body: JSON.stringify({ chartId: d.item.id }) });
      })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.url) throw new Error('lich');
        try { track('cta_click', { tool_id: ACTIVE, slug: 'lich_rieng_them', meta: { kind: kind } }); } catch (e) { /* ignore */ }
        if (kind === 'google') { if (w) w.location.href = d.google; else location.href = d.google; }
        else location.href = d.webcal;
        return true;
      })
      .catch(function () { if (w) w.close(); return false; });
  }
  function offerLichRieng() {
    var chat = document.getElementById('chat');
    if (!chat || streaming || messages.length || !getToken() || !birthSnapshot()) return false;
    var today = new Date().toISOString().slice(0, 10), days = [];
    try {
      if (Number(localStorage.getItem('tvmb_lich_snooze') || 0) > Date.now()) return false;
      if (localStorage.getItem('tvmb_lich_done')) return false;
      days = JSON.parse(localStorage.getItem('tvmb_visit_days') || '[]');
      if (days.indexOf(today) < 0) { days.push(today); localStorage.setItem('tvmb_visit_days', JSON.stringify(days.slice(-10))); }
    } catch (e) { return false; }
    if (days.length < 3) return false;
    var hero = chat.querySelector('.home-hero'); if (hero) hero.remove();
    document.body.classList.remove('chat-empty');
    thayBubble(T('js.shellui.con-muon-thay-dua-ngay-tot', '<p>Con muốn thầy đưa ngày tốt, ngày xung tuổi của riêng con vào lịch điện thoại không? Mỗi sáng mở lịch là thấy.</p>') +
      ('<div class="tt-act lich-act"><button type="button" data-k="ical">' + T('js.shellui.iphone-mac', 'iPhone / Mac') + '</button><button type="button" data-k="google">' + T('js.shellui.google-lich', 'Google Lịch') + '</button><button type="button" data-k="de_sau">' + T('js.shellui.de-sau', 'Để sau') + '</button></div>'));
    try { track('cta_click', { tool_id: ACTIVE, slug: 'lich_rieng_moi' }); } catch (e) { /* ignore */ }
    var rows = chat.querySelectorAll('.msg.a'), act = rows.length ? rows[rows.length - 1].querySelector('.lich-act') : null;
    if (act) act.addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      var k = btn.getAttribute('data-k');
      if (k === 'de_sau') {
        try { localStorage.setItem('tvmb_lich_snooze', String(Date.now() + 14 * 864e5)); } catch (e2) { /* ignore */ }
        act.remove(); return;
      }
      try { localStorage.setItem('tvmb_lich_done', '1'); } catch (e2) { /* ignore */ }
      act.remove();
      moLichRieng(k).then(function (okk) {
        thayBubble(okk ? T('js.shellui.xong-roi-lich-tu-cap-nhat', '<p>Xong rồi. Lịch tự cập nhật mỗi ngày, con không phải làm gì thêm.</p>')
          : T('js.shellui.chua-them-duoc-lich-con-thu', '<p>Chưa thêm được lịch, con thử lại ở trang Cả nhà mình nhé.</p>'));
      });
    });
    return true;
  }
  // ── VIỆC ĐỜI THẬT (docs/DAC-TRUNG-PLAN.md): Tết ──
  // Trong 45 ngày trước Tết, thầy mời xem tuổi xông đất + giờ xuất hành cho cả
  // nhà (tool rail `xem_tet_ca_nha`). Một lần mỗi mùa Tết; "Để sau" im 14 ngày.
  // Số ngày tới Tết do server tính (/api/xong-dat?mua=1) — client không chép bảng Tết.
  function offerTet() {
    var chat = document.getElementById('chat');
    if (!chat || streaming || messages.length || !getToken() || !birthSnapshot()) return;
    try { if (Number(localStorage.getItem('tvmb_tet_snooze') || 0) > Date.now()) return; } catch (e) { return; }
    fetch('/api/xong-dat?mua=1')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (t) {
        if (!t || !(t.conNgay > 0 && t.conNgay <= 45) || streaming || messages.length) return;
        var key = 'tvmb_tet_done_' + t.namXem;
        try { if (localStorage.getItem(key)) return; } catch (e) { return; }
        var hero = chat.querySelector('.home-hero'); if (hero) hero.remove();
        document.body.classList.remove('chat-empty');
        thayBubble(T('js.shellui.con-25rm', '<p>Còn ') + t.conNgay + T('js.shellui.ngay-nua-la-tet-thay-xem', ' ngày nữa là Tết. Thầy xem tuổi xông đất hợp nhà con và giờ, hướng xuất hành mùng 1–3 cho cả nhà nhé?</p>') +
          ('<div class="tt-act tet-act"><button type="button" data-k="nha">' + T('js.shellui.xem-cho-ca-nha', 'Xem cho cả nhà') + '</button><button type="button" data-k="minh">' + T('js.shellui.chi-minh-con', 'Chỉ mình con') + '</button><button type="button" data-k="de_sau">' + T('js.shellui.de-sau', 'Để sau') + '</button></div>'));
        try { track('cta_click', { tool_id: ACTIVE, slug: 'tet_moi', meta: { con_ngay: t.conNgay } }); } catch (e) { /* ignore */ }
        var rows = chat.querySelectorAll('.msg.a'), act = rows.length ? rows[rows.length - 1].querySelector('.tet-act') : null;
        if (!act) return;
        act.addEventListener('click', function (e) {
          var btn = e.target.closest('button'); if (!btn) return;
          var k = btn.getAttribute('data-k');
          act.remove();
          try { track('cta_click', { tool_id: ACTIVE, slug: 'tet_chon', meta: { k: k } }); } catch (e2) { /* ignore */ }
          if (k === 'de_sau') { try { localStorage.setItem('tvmb_tet_snooze', String(Date.now() + 14 * 864e5)); } catch (e2) { /* ignore */ } return; }
          try { localStorage.setItem(key, '1'); } catch (e2) { /* ignore */ }
          var input = document.getElementById('railInput'); if (!input) return;
          input.value = k === 'nha' ? T('js.shellui.thay-xem-giup-con-tuoi-xong', 'Thầy xem giúp con tuổi xông đất và giờ, hướng xuất hành Tết năm nay cho cả nhà con.')
            : T('js.shellui.thay-xem-giup-con-tuoi-xong-jdse', 'Thầy xem giúp con tuổi xông đất và giờ, hướng xuất hành Tết năm nay cho con.');
          sendMsg();
        });
      })
      .catch(function () { /* ignore */ });
  }

  // ── "Cả nhà mình" GĐ2: thẻ mời thêm lá số người nhà + thanh "Cả nhà" ──
  // Server (lib/charts/family.ts `canMoiThem`) chỉ bắn `familyInvite` khi câu
  // vừa hỏi nhắc chồng/vợ/con/bố/mẹ mà sổ CHƯA có người đó. Ở đây thêm hai
  // chốt của luật giới thiệu: mỗi phiên tối đa một lần, bấm "Để sau" thì im
  // 14 ngày. Form là `TuviForm.renderChat` (một nguồn với mọi form trong chat).
  var FAM_VAI = {
    chong: { nhan: T('js.shellui.chong', 'Chồng'), cua: T('js.shellui.chong-con', 'chồng con'), goi: T('js.shellui.anh-ay', 'anh ấy'), gt: 'nam' },
    vo:    { nhan: T('js.shellui.vo', 'Vợ'),    cua: T('js.shellui.vo-con', 'vợ con'),    goi: T('js.shellui.chi-ay', 'chị ấy'), gt: 'nu' },
    con:   { nhan: 'Con',   cua: T('js.shellui.chau', 'cháu'),      goi: T('js.shellui.chau', 'cháu'),   gt: 'nam' },
    bo:    { nhan: T('js.shellui.bo', 'Bố'),    cua: T('js.shellui.bo-con', 'bố con'),    goi: T('js.shellui.ong', 'ông'),    gt: 'nam' },
    me:    { nhan: T('js.shellui.me', 'Mẹ'),    cua: T('js.shellui.me-con', 'mẹ con'),    goi: T('js.shellui.ba', 'bà'),     gt: 'nu' },
  };
  var FAM_SNOOZE = 'tvmb_canha_snooze', FAM_SHOWN = 'tvmb_canha_shown';
  function showFamilyInvite(inv, q) {
    var v = inv && FAM_VAI[inv.vaiTro];
    var chat = document.getElementById('chat');
    if (!v || !chat || !getToken()) return false;
    try {
      if (Number(localStorage.getItem(FAM_SNOOZE) || 0) > Date.now()) return false;
      if (sessionStorage.getItem(FAM_SHOWN)) return false;
      sessionStorage.setItem(FAM_SHOWN, '1');
    } catch (e) { /* ignore */ }
    var d = document.createElement('div');
    d.className = 'fam-inv';
    d.innerHTML =
      ('<div class="fi-t">' + T('js.shellui.thay-moi-nhin', 'Thầy mới nhìn') + ' ') + v.goi + T('js.shellui.qua-la-so-cua-con-thoi', ' qua lá số của con thôi. Cho thầy ngày sinh của ') + v.cua +
      T('js.shellui.thay-doc-thang-la-so', ', thầy đọc thẳng lá số ') + v.goi + '.</div>' +
      ('<div class="fi-d">' + T('js.shellui.luu-vao-so-la-so-mien', 'Lưu vào Sổ lá số, miễn phí. Lần sau gõ @ là gọi được.') + '</div>') +
      ('<div class="fi-act"><button type="button" class="fi-go">' + T('js.shellui.them-la-so', 'Thêm lá số') + ' ') + v.cua.replace(/ con$/, '') + '</button>' +
      ('<button type="button" class="fi-skip">' + T('js.shellui.de-sau', 'Để sau') + '</button></div>');
    chat.appendChild(d);
    chat.scrollTop = chat.scrollHeight;
    try { track('cta_click', { tool_id: ACTIVE, slug: 'family_invite_shown', meta: { vai: inv.vaiTro } }); } catch (e) { /* ignore */ }
    d.querySelector('.fi-skip').addEventListener('click', function () {
      try { localStorage.setItem(FAM_SNOOZE, String(Date.now() + 14 * 864e5)); } catch (e) { /* ignore */ }
      try { track('cta_click', { tool_id: ACTIVE, slug: 'family_invite_skip', meta: { vai: inv.vaiTro } }); } catch (e) { /* ignore */ }
      d.remove();
    });
    d.querySelector('.fi-go').addEventListener('click', function () {
      try { track('cta_click', { tool_id: ACTIVE, slug: 'family_invite_open', meta: { vai: inv.vaiTro } }); } catch (e) { /* ignore */ }
      d.remove();
      startFamilyForm(inv.vaiTro, v, q);
    });
    return true;
  }
  function startFamilyForm(vai, v, q) {
    var chat = document.getElementById('chat');
    ensureScripts(['/tools-shared/vn-timezone.js?v=1', '/tools-shared/noi-sinh.js?v=3'], function (e1) {
      ensureScripts(['/tuvi-form.js?v=16'], function (e2) {
        if (e1 || e2 || typeof TuviForm === 'undefined') {
          inlineErrorBubble(chat, T('js.shellui.chua-mo-duoc-form-ngay-sinh', 'chưa mở được form ngày sinh.'), '/app/so-la-so');
          return;
        }
        TuviForm.renderChat({
          prefix: 'canha',
          gioitinh: v.gt,
          savedPicker: false,
          q1: T('js.shellui.con-goi-la-gi', 'Con gọi {goi} là gì (vd "{vd}"), giới tính gì?', { goi: v.goi, vd: vai === 'chong' ? T('js.shellui.anh-tuan', 'Anh Tuấn') : vai === 'con' ? T('js.shellui.be-an', 'Bé An') : v.nhan }),
          q2: T('js.shellui.ngay-sinh-duong-lich-cua', 'Ngày sinh dương lịch của ') + v.goi + T('js.shellui.p-hoi', '?'),
          q3: T('js.shellui.gio-sinh-cua', 'Giờ sinh của ') + v.goi + T('js.shellui.la-may-gio', ' là mấy giờ?'),
          submitLabel: T('js.shellui.lap-la-so', 'Lập lá số →'),
          onDone: function (b) { saveFamilyChart(vai, v, b, q); },
        });
      });
    });
  }
  function saveFamilyChart(vai, v, b, q) {
    var chat = document.getElementById('chat');
    var ten = String(b.hoten || '').trim() || v.nhan;
    fetch('/api/charts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (getToken() || '') },
      body: JSON.stringify({ birth: Object.assign({}, b, { vaiTro: vai }), label: ten, relation: 'gia_dinh' }),
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (res) {
        if (!res || !res.item) { inlineErrorBubble(chat, T('js.shellui.chua-luu-duoc-la-so', 'chưa lưu được lá số ') + ten + T('js.shellui.con-thu-lai-o-so-la', '. Con thử lại ở Sổ lá số nhé.'), '/app/so-la-so'); return; }
        try { track('cta_click', { tool_id: ACTIVE, slug: 'family_invite_saved', meta: { vai: vai } }); } catch (e) { /* ignore */ }
        _family = null;
        loadFamily(function () {
          paintFamilyStrip();
          // Hỏi lại ĐÚNG câu gốc, lần này gọi đích danh người vừa thêm ⇒ thầy
          // đọc thẳng lá số của họ (addressMember → xem_nguoi_nha).
          var input = document.getElementById('railInput');
          if (!input || streaming) return;
          input.value = '@' + ten + ' ' + (q || (T('js.shellui.nam-nay', 'năm nay ') + v.goi + T('js.shellui.the-nao-thay', ' thế nào thầy?')));
          sendMsg();
        });
      })
      .catch(function () { inlineErrorBubble(chat, T('js.shellui.mang-chap-chon-chua-luu-duoc', 'mạng chập chờn, chưa lưu được lá số ') + ten + T('js.shellui.p-cham', '.'), '/app/so-la-so'); });
  }
  // Thanh "Cả nhà" trên ô nhập — chỉ hiện khi sổ ĐÃ có người nhà (làm trước,
  // gọi tên sau). Bấm tên = chèn "@Tên " vào đầu ô, cùng cử chỉ với menu "@".
  function paintFamilyStrip() {
    var el = document.getElementById('famStrip');
    if (!el) return;
    if (!ctx || !ctx.birth || ctx.scenario || !getToken()) { el.style.display = 'none'; return; }
    if (!_family) { loadFamily(paintFamilyStrip); return; }
    if (!_family.length) { el.style.display = 'none'; return; }
    // Nhãn "Cả nhà" là LINK sang trang Cả nhà mình (GĐ3) — tên tính năng chỉ
    // lộ ra SAU khi khách đã thấy thầy đọc người nhà (luật "làm trước, gọi tên sau").
    el.innerHTML = ('<a class="fs-l" href="/app/ca-nha">' + T('js.shellui.ca-nha', 'Cả nhà') + '</a>') + _family.map(function (m, i) {
      return '<button type="button" class="fs-c" data-i="' + i + '">@' + esc(m.name) + '</button>';
    }).join('');
    el.style.display = '';
    el.onclick = function (e) {
      var b = e.target.closest('.fs-c'); if (!b) return;
      var m = _family[Number(b.getAttribute('data-i'))]; var ta = document.getElementById('railInput');
      if (!m || !ta || ta.disabled) return;
      var tag = '@' + m.name + ' ';
      if (ta.value.indexOf(tag) !== 0) ta.value = tag + ta.value.replace(/^\s+/, '');
      ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); autoGrow(ta);
      try { track('cta_click', { tool_id: ACTIVE, meta: { from: 'family_strip' } }); } catch (e2) { /* ignore */ }
    };
  }
  function mentionCandidates() {
    var out = [];
    (_family || []).forEach(function (m) { out.push({ a: m, sub: T('js.shellui.nguoi-nha-rxn6', 'Người nhà'), member: true }); });
    if (_author) out.push({ a: _author, sub: T('js.shellui.dang-tiep-chuyen', 'Đang tiếp chuyện') });
    GUEST_MASTERS.forEach(function (g) {
      var a = authorById(g.id);
      if (a && (!_author || a.id !== _author.id) && guestDu(g)) out.push({ a: a, sub: g.mon });
    });
    return out;
  }
  function mountMentionPicker(ta) {
    var host = ta.parentNode; if (!host) return;
    var pop = document.createElement('div');
    pop.className = 'mention-pop'; pop.setAttribute('role', 'listbox'); pop.hidden = true;
    host.appendChild(pop);
    var items = [], sel = 0, start = -1;
    function close() { pop.hidden = true; items = []; start = -1; }
    function paint() {
      pop.innerHTML = items.map(function (x, i) {
        return '<div class="mp-it' + (i === sel ? ' on' : '') + '" role="option" aria-selected="' + (i === sel) + '" data-i="' + i + '">' +
          (x.member ? '<i class="mp-ini" aria-hidden="true">' + esc(x.a.name.replace(/^(anh|chị|em|bé|con|cô|chú|bác|ông|bà)\s+/i, '').charAt(0).toUpperCase()) + '</i>'
            : '<img src="/authors/' + x.a.id + '.jpg" alt="">') + '<span><b>' + esc(x.member ? x.a.name : mn(x.a)) + '</b><em>' + esc(x.sub) + '</em></span></div>';
      }).join('');
    }
    function update() {
      if (!ctx || !ctx.birth || ctx.scenario || ta.disabled) { close(); return; }
      var upto = ta.value.slice(0, ta.selectionStart || 0);
      var m = /(^|\s)@([^\s@]*)$/.exec(upto);
      if (!m) { close(); return; }
      if (!_family) loadFamily(update);
      var q = foldVi(m[2]);
      items = mentionCandidates().filter(function (x) { return !q || foldVi(x.a.name).indexOf(q) >= 0; });
      if (!items.length) { close(); return; }
      start = upto.length - m[2].length - 1; // vị trí dấu "@"
      if (sel >= items.length) sel = 0;
      paint(); pop.hidden = false;
    }
    function pick(i) {
      var x = items[i]; if (!x || start < 0) return;
      var caret = ta.selectionStart || 0;
      var ins = '@' + x.a.name + ' ';
      ta.value = ta.value.slice(0, start) + ins + ta.value.slice(caret);
      var pos = start + ins.length;
      ta.setSelectionRange(pos, pos);
      try { track('cta_click', { tool_id: ACTIVE, meta: x.member ? { from: 'mention_pick', member: true } : { from: 'mention_pick', master: x.a.id } }); } catch (e) { /* ignore */ }
      close(); autoGrow(ta); ta.focus();
    }
    ta.addEventListener('input', function () { sel = 0; update(); });
    ta.addEventListener('click', update);
    ta.addEventListener('blur', function () { setTimeout(close, 150); });
    ta.addEventListener('keydown', function (e) {
      if (pop.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; paint();
      } else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault(); e.stopImmediatePropagation(); pick(sel);
      } else if (e.key === 'Escape') {
        e.preventDefault(); close();
      }
    });
    // pointerdown + preventDefault: giữ focus ở ô nhập ⇒ bàn phím iOS không sập khi chạm chọn.
    pop.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pop.addEventListener('click', function (e) {
      var it = e.target.closest('.mp-it'); if (it) pick(Number(it.getAttribute('data-i')));
    });
  }

  // ── Ảnh đính kèm (vision): xem tướng / phong thủy qua ảnh ──
  var pendingImages = [];
  function onPickFiles(e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    e.target.value = '';
    files.slice(0, 4).forEach(function (f) {
      if (!/^image\//.test(f.type)) return;
      var rd = new FileReader();
      rd.onload = function () {
        var s = String(rd.result); var i = s.indexOf(',');
        pendingImages.push({ data: s.slice(i + 1), mediaType: f.type || 'image/jpeg', url: s });
        renderThumbs();
      };
      rd.readAsDataURL(f);
    });
  }
  function renderThumbs() {
    var host = document.getElementById('railThumbs'); if (!host) return;
    if (!pendingImages.length) { host.style.display = 'none'; host.innerHTML = ''; return; }
    host.style.display = '';
    host.innerHTML = pendingImages.map(function (im, i) {
      return '<div class="thumb"><img src="' + im.url + '" alt=""><button type="button" data-rm="' + i + ('" aria-label="' + T('js.shellui.bo-anh', 'Bỏ ảnh') + '">×</button></div>');
    }).join('');
    host.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () { pendingImages.splice(parseInt(b.getAttribute('data-rm')), 1); renderThumbs(); });
    });
  }

  // ── CHAT STATE ──
  var ctx = null;            // { birth } | { scenario }  (+ wrap tùy chọn)
  var ctxChips = [];         // gợi ý câu hỏi CÒN LẠI (đã bấm thì bỏ đi)
  var ctxChipsSrc = 'static'; // 'static' (trang khai) | 'suggest' (model gợi sau câu trả lời) — để đo
  var ctxChipsOrig = [];     // bản gốc để reset khi "hội thoại mới"
  var messages = [];
  var sessionId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('s' + Date.now());
  var streaming = false;

  // ── LỊCH SỬ HỘI THOẠI (per-tool) ─────────────────────────────────────────
  // Lưu mỗi thread rail để sau quay lại xem/hỏi tiếp — như lịch sử ChatGPT.
  // 2 lớp: localStorage (mọi user, kể cả khách) + đồng bộ server khi ĐĂNG NHẬP
  // (tái dùng bảng tuvi_chats + REST /api/tuvi-chats sẵn có; type='app-'+toolId
  // để KHÔNG trộn với lịch sử trang legacy tuvi-chat.html). Khôi phục = tính
  // lại center (deterministic, FREE) + replay transcript đã lưu; KHÔNG gọi
  // /api/v1/chat, KHÔNG trừ Lượng. Chỉ câu hỏi MỚI sau khi khôi phục mới tính
  // phí. Bật per-tool bằng window.SHELL_HISTORY=true (tool đã hỗ trợ khôi phục).
  var HIST_ON = !!window.SHELL_HISTORY;
  var HIST_CAP = 40;
  var newId = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('s' + Date.now() + Math.random().toString(36).slice(2, 8)); };
  var curMeta = null; // {restore,title,createdAt} của thread đang mở
  // Tool gọi rememberBirth = khai 'lá số này là CỦA CHÍNH người dùng'. Tool
  // đọc lá số NGƯỜI KHÁC (con, sếp, cả đội) cố ý KHÔNG gọi — xem (3) bên dưới.
  var birthOwned = false;
  var ctxCalls = 0;   // số lần tool đã gọi setContext (0 = trang chưa dựng được gì)
  // Tool đã gộp: đọc kèm phiên lịch sử của tool cũ (la-so đã gộp vào luan-giai).
  var HIST_ALIAS = { 'luan-giai': ['la-so'] };
  /* ── DẤU "ĐÃ DÙNG TOOL" (theo MÁY, không theo tài khoản) ──────────────────
     Ghi ở `setContext` — chokepoint DUY NHẤT báo "tool đã tính ra kết quả",
     cùng chỗ bắn event `tool_run`. Vì sao không đọc `events` từ server: 86/95
     người chạy tool là KHÁCH VÔ DANH (đo prod 23/08), họ không có tài khoản để
     mà tra; đọc ở máy thì gợi ý chạy được cho cả nhóm đó, 0 lượt mạng.

     ⚠️ Đây là tín hiệu GỢI Ý, không phải quyền sở hữu — đừng bao giờ dùng nó
     để quyết định ai được xem gì (xoá localStorage là mất). Quyền vẫn ở
     `credit_transactions` / `portrait_cache` phía server. */
  var USED_KEY = 'app_used_v1', USED_CAP = 60;
  function usedTools() {
    try { var o = JSON.parse(localStorage.getItem(USED_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  }
  function markToolUsed(id) {
    if (!id || id === 'home' || id === 'tai-khoan') return;
    try {
      var m = usedTools(); m[id] = Date.now();
      var ks = Object.keys(m);
      if (ks.length > USED_CAP) {
        ks.sort(function (a, b) { return m[b] - m[a]; }).slice(USED_CAP).forEach(function (k) { delete m[k]; });
      }
      localStorage.setItem(USED_KEY, JSON.stringify(m));
    } catch (e) { /* quota / private mode — gợi ý mất đi thì thôi, không được ném */ }
  }

  function histKey(t) { return 'app_hist_v1_' + t; }
  function histLocal(t) { try { return JSON.parse(localStorage.getItem(histKey(t)) || '[]') || []; } catch (e) { return []; } }
  function histWrite(t, arr) { try { localStorage.setItem(histKey(t), JSON.stringify(arr.slice(0, HIST_CAP))); } catch (e) { /* quota */ } }
  function histLocalDelete(t, id) { histWrite(t, histLocal(t).filter(function (s) { return s.id !== id; })); }
  // ── Chuẩn hoá NGÀY SINH về MỘT shape (shape của TuviForm) ──
  // Trong repo có 3 shape birth từng được lưu/truyền:
  //   (a) TuviForm  — {hoten,ngay,thang,nam,gioHour,gioPhut,gioIdx,gioitinh} ← chuẩn hiện tại
  //   (b) form cũ   — {name,dd,mm,yyyy,hh,pp,gender}   (trước khi 3 trang la-so/
  //                   luan-giai/bat-tu chuyển sang TuviForm dùng chung)
  //   (c) contract  — {name,day,month,year,hourBranch,gender} ← shape GỬI LÊN API
  // Phiên lịch sử lưu trước lúc chuyển sang TuviForm mang shape (b); đọc thẳng
  // bằng TuviForm.setData thì KHÔNG khớp field nào → form trống → trang không tự
  // luận lại được → bấm vào phiên cũ "không hiện gì". Nên MỌI lượt ĐỌC birth đều
  // đi qua đây; ghi vẫn ghi shape hiện tại.
  function normBirth(b) {
    if (!b || typeof b !== 'object') return b || null;
    var o = {}, k;
    for (k in b) if (Object.prototype.hasOwnProperty.call(b, k)) o[k] = b[k];
    var num = function (v) { var n = parseInt(v, 10); return isNaN(n) ? undefined : n; };
    if (o.ngay == null) o.ngay = num(b.dd != null ? b.dd : b.day);
    if (o.thang == null) o.thang = num(b.mm != null ? b.mm : b.month);
    if (o.nam == null) o.nam = num(b.yyyy != null ? b.yyyy : b.year);
    if (o.gioHour == null && b.hh != null) o.gioHour = num(b.hh);
    if (o.gioPhut == null && b.pp != null) o.gioPhut = num(b.pp);
    // hourBranch = chỉ số địa chi 0..11 (KHÁC giờ 0..23) → giữ đúng đường gioIdx.
    if (o.gioIdx == null && b.hourBranch != null && b.hourBranch >= 0) o.gioIdx = num(b.hourBranch);
    if (!o.hoten && b.name) o.hoten = b.name;
    if (!o.gioitinh && b.gender) o.gioitinh = b.gender;
    if (o.namxem == null && b.namXem != null) o.namxem = num(b.namXem);
    return o;
  }
  // Đổi sang shape contract để GỬI API (/api/v1/chat chỉ hiểu day/month/year/hourBranch).
  function birthToApi(b) {
    var n = normBirth(b);
    if (!n || !n.ngay || !n.thang || !n.nam) return null;
    var idx = n.gioIdx;
    if (idx == null && n.gioHour != null) idx = Math.floor(((+n.gioHour + 1) % 24) / 2);
    var out = { day: +n.ngay, month: +n.thang, year: +n.nam,
      hourBranch: (idx == null ? -1 : +idx), gender: n.gioitinh === 'nu' ? 'nu' : 'nam',
      name: n.hoten || undefined };
    // Nơi sinh ngoài VN (i18n W3/W3b): lịch âm + giờ:phút chính xác (giờ CỦA LỊCH) đi
    // theo, không thì phiên khôi phục lặng lẽ tính theo lịch VN / tiết theo ngày.
    // Lá số VN: y như cũ.
    if (n.lich && n.lich !== 'vn') {
      out.lich = n.lich;
      if (n.noiSinh) out.noiSinh = n.noiSinh;
      var h = n.hour != null ? n.hour : n.gioHour, m = n.minute != null ? n.minute : n.gioPhut;
      if (h != null && h !== '' && !isNaN(+h)) { out.hour = +h; out.minute = (m == null || m === '' || isNaN(+m)) ? 0 : +m; }
    }
    return out;
  }
  function birthSnapshot() { try { return normBirth(JSON.parse(localStorage.getItem('app_birth') || 'null')); } catch (e) { return null; } }
  // Chụp toàn bộ input/select/textarea (trừ rail + command palette) để khôi phục
  // form của bất kỳ tool nào mà KHÔNG cần liệt kê id từng tool.
  function snapshotForm() {
    var out = {}, els = document.querySelectorAll('input[id],select[id],textarea[id]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('#shell-rail') || el.closest('.cmdk-wrap')) continue;
      if (el.type === 'file' || el.type === 'button' || el.type === 'submit') continue;
      out[el.id] = el.value;
    }
    return out;
  }
  function stripImages(msgs) {
    var out = [];
    (msgs || []).forEach(function (m) {
      var c = m.content || (m.images && m.images.length ? T('js.shellui.da-gui-anh', '[đã gửi ảnh]') : '');
      if (c) out.push({ role: m.role, content: c });
    });
    return out;
  }
  // ── Phiên SỐNG trong TAB — reload cùng ngữ cảnh thì nối lại, KHÔNG mất chat ──
  // Khác "Lịch sử" (bấm chọn thủ công, sống mãi, mọi máy): đây tự động, sống
  // trong sessionStorage (chết khi đóng tab) — đúng nghĩa "làm mới trang thì
  // giữ, mở tab/máy khác thì sạch". Chỉ lưu CON TRỎ {id, fp} — bản ghi ĐẦY ĐỦ
  // (messages/restore/title) đã có sẵn trong `app_hist_v1_<tool>` do
  // `saveCurrent()` ghi, khỏi chép lại một bản nữa. fp (fingerprint) so khớp
  // birth+scenario+wrap: đổi ngữ cảnh (chọn lá số khác, đổi tool) thì KHÔNG
  // nối nhầm — sai khớp chỉ rơi về hành vi CŨ (khởi tạo phiên mới), an toàn.
  function sessFp(o) {
    try { return JSON.stringify({ b: normBirth(o.birth) || null, s: (o.scenario && o.scenario.type) || null, w: o.wrap || null }); }
    catch (e) { return ''; }
  }
  function sessLiveKey(t) { return 'app_livesess_v1_' + t; }
  function sessStash() {
    if (!HIST_ON || !ACTIVE || !ctx || !messages.length) return;
    try { sessionStorage.setItem(sessLiveKey(ACTIVE), JSON.stringify({ id: sessionId, fp: sessFp(ctx) })); }
    catch (e) { /* quota / private mode — mất thì reload không nối lại, không hỏng gì */ }
  }
  function histLocalUpsert(rec) {
    var arr = histLocal(rec.toolId).filter(function (s) { return s.id !== rec.id; });
    arr.unshift(rec); histWrite(rec.toolId, arr);
  }
  // ── Đồng bộ server (best-effort, KHÔNG bao giờ ném lỗi vào tool) ──
  function histSrvUpsert(rec) {
    if (!getToken()) return;
    try {
      freshToken().then(function (tk) {
      if (!tk) return;
      return fetch('/api/tuvi-chats', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tk },
        body: JSON.stringify({ id: rec.id, label: rec.title || 'Phiên', type: 'app-' + rec.toolId, laso_data: rec.restore || null,
          messages: rec.messages || [], last_msg: rec.lastMsg || '', updated_at: new Date(rec.updatedAt).toISOString() }) }).catch(function () {});
      }).catch(function () {});
    } catch (e) { /* ignore */ }
  }
  function histSrvDelete(id) {
    var tk = getToken(); if (!tk) return;
    try { fetch('/api/tuvi-chats?id=' + encodeURIComponent(id), { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + tk } }).catch(function () {}); } catch (e) { /* ignore */ }
  }
  function histSrvList(tool, cb) {
    if (!getToken()) { cb(null); return; }
    try {
      freshToken().then(function (tk) {
      if (!tk) { cb(null); return; }
      return fetch('/api/tuvi-chats', { headers: { 'Authorization': 'Bearer ' + tk } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.chats) { cb(null); return; }
          var want = 'app-' + tool, out = [];
          j.chats.forEach(function (c) {
            if (c.type !== want) return;
            out.push({ id: c.id, toolId: tool, title: c.label, restore: c.laso_data, messages: c.messages || [],
              lastMsg: c.last_msg || '', createdAt: +new Date(c.created_at || c.updated_at), updatedAt: +new Date(c.updated_at) });
          });
          cb(out);
        }).catch(function () { cb(null); });
      }).catch(function () { cb(null); });
    } catch (e) { cb(null); }
  }
  function histMerge(local, server) {
    var map = {}, i, k, arr = [];
    for (i = 0; i < (local || []).length; i++) map[local[i].id] = local[i];
    for (i = 0; i < (server || []).length; i++) { var s = server[i], e = map[s.id]; if (!e || s.updatedAt >= e.updatedAt) map[s.id] = s; }
    for (k in map) if (map.hasOwnProperty(k)) arr.push(map[k]);
    arr.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    return arr;
  }
  // Liệt kê hợp nhất: cb chạy ngay với local, rồi chạy lại khi có server.
  function histList(tool, cb) {
    var local = histLocal(tool);
    cb(local);
    histSrvList(tool, function (srv) {
      if (!srv) return;
      var merged = histMerge(local, srv);
      histWrite(tool, merged);
      cb(merged);
    });
  }
  // Như histList nhưng GỘP cả tool cũ đã sáp nhập (HIST_ALIAS) — histFind vốn đã
  // tra kèm alias, nhưng phần LIỆT KÊ thì chưa, nên phiên `la-so` cũ không bao
  // giờ hiện ra để mà bấm. Mỗi bucket vẫn ghi vào key riêng của nó.
  function histListAll(tool, cb) {
    var tools = [tool].concat(HIST_ALIAS[tool] || []);
    if (tools.length === 1) { histList(tool, cb); return; }
    var latest = {};
    tools.forEach(function (t) {
      histList(t, function (list) {
        latest[t] = list;
        var all = [];
        tools.forEach(function (x) { (latest[x] || []).forEach(function (s) { all.push(s); }); });
        cb(histMerge(all, []));
      });
    });
  }
  function histFind(tool, id, cb) {
    var tools = [tool].concat(HIST_ALIAS[tool] || []); // gồm cả tool cũ đã gộp
    var hit = null;
    tools.forEach(function (t) { histLocal(t).forEach(function (s) { if (s.id === id) hit = s; }); });
    if (hit) { cb(hit); return; }
    var idx = 0;
    (function next() {
      if (idx >= tools.length) { cb(null); return; }
      histSrvList(tools[idx++], function (srv) {
        var h = null; (srv || []).forEach(function (s) { if (s.id === id) h = s; });
        if (h) cb(h); else next();
      });
    })();
  }
  // Lưu thread hiện tại sau mỗi lượt trả lời xong.
  function saveCurrent() {
    if (!HIST_ON || !ACTIVE || !curMeta) return;
    var msgs = stripImages(messages);
    if (!msgs.length) return;
    var last = '';
    for (var i = msgs.length - 1; i >= 0; i--) { if (msgs[i].role === 'assistant') { last = msgs[i].content; break; } }
    // Tool thuần-rail (không form/birth/lines để dựng lại center — vd xem tướng /
    // phong thủy qua ảnh): title generic giống nhau → lấy CÂU HỎI ĐẦU làm title
    // cho dễ phân biệt phiên.
    var title = curMeta.title || T('js.shellui.phien', 'Phiên'), r = curMeta.restore || {};
    var hasCenter = (r.form && Object.keys(r.form).length) || r.birth || r.lines;
    if (!hasCenter) { for (var k = 0; k < msgs.length; k++) { if (msgs[k].role === 'user' && msgs[k].content) { title = msgs[k].content.slice(0, 50); break; } } }
    var rec = { id: sessionId, toolId: ACTIVE, title: title, restore: curMeta.restore || null,
      messages: msgs, lastMsg: (last || '').slice(0, 140), createdAt: curMeta.createdAt || Date.now(), updatedAt: Date.now() };
    histLocalUpsert(rec); histSrvUpsert(rec);
    renderRecentAll();
    paintSidebarRecent(sbRecentLocal());
  }
  function relTime(ts) {
    var s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return T('js.shellui.vua-xong', 'vừa xong');
    if (s < 3600) return Math.floor(s / 60) + T('js.shellui.phut-truoc', ' phút trước');
    if (s < 86400) return Math.floor(s / 3600) + T('js.shellui.gio-truoc', ' giờ trước');
    if (s < 2592000) return Math.floor(s / 86400) + T('js.shellui.ngay-truoc', ' ngày trước');
    return Math.floor(s / 2592000) + T('js.shellui.thang-truoc', ' tháng trước');
  }
  function toolLabel(id) {
    var lb = id;
    TOOLS.forEach(function (g) { g.items.forEach(function (it) { if (it.id === id) lb = it.label; }); });
    return lb;
  }
  function replay(msgs) {
    var chat = document.getElementById('chat'); if (!chat) return;
    var html = '';
    (msgs || []).forEach(function (m) {
      if (m.role === 'user') html += '<div class="msg u">' + esc(m.content) + '</div>';
      else html += '<div class="msg a"><img class="msg-ava" src="' + authorAva() + '" alt=""><div class="msg-body">' + mdLite(m.content) + '</div></div>';
    });
    chat.innerHTML = html; chat.scrollTop = chat.scrollHeight;
    if (CHAT_HOME && html) { _navDone = true; document.body.classList.remove('chat-empty'); }
  }
  // Khôi phục 1 phiên: nạp lại center bằng cách reload trang với ?auto=1 (tính
  // lại deterministic, FREE), transcript đưa qua sessionStorage cho setContext.
  function restoreSession(id) {
    if (!ACTIVE) return;
    histFind(ACTIVE, id, function (sess) {
      if (!sess) return;
      try {
        sessionStorage.setItem('app_restore', JSON.stringify({ id: sess.id, toolId: ACTIVE }));
        sessionStorage.setItem('app_restore_data', JSON.stringify(sess));
      } catch (e) { /* ignore */ }
      // Ghi lại đã CHUẨN HOÁ: phiên cũ lưu birth shape {dd,mm,yyyy} — để nguyên
      // thì prefillForm/TuviForm.setData không nhận ra field nào (xem normBirth).
      // Chỉ đồng bộ app_birth khi phiên đó là lá số CỦA CHÍNH người dùng.
      // selfBirth === false ⇒ tool đọc lá số người khác; ghi đè là lá số con/sếp
      // chiếm chỗ lá số của họ, kéo theo cả thẻ 'Vận hôm nay' ở trang chủ.
      // Phiên CŨ không có cờ này (undefined) ⇒ giữ nguyên hành vi trước đây.
      if (sess.restore && sess.restore.birth && sess.restore.selfBirth !== false) {
        try { localStorage.setItem('app_birth', JSON.stringify(normBirth(sess.restore.birth))); } catch (e) { /* ignore */ }
      }
      // Reload về ?auto=1 SẠCH (bỏ mọi query cũ như ?restore) → tránh lặp khi
      // đến từ deep-link hub Tài khoản; tool tự tính lại center + setContext replay.
      location.href = location.pathname + '?auto=1';
    });
  }
  // ── Lưới an toàn: phiên đã bấm mà tool KHÔNG dựng lại được phần giữa ──
  // Đường khôi phục chuẩn là: reload ?auto=1 → tool tự tính lại center → gọi
  // setContext → setContext replay transcript. Nếu tool không tự chạy được
  // (form đổi id, phiên thiếu ngày sinh, tool cần thao tác tay như gieo quẻ)
  // thì KHÔNG có ai gọi setContext: trang đứng im hệt như chưa bấm gì, mà cờ
  // trong sessionStorage còn nguyên → lượt chạy SAU đó bị nó chiếm chỗ và
  // replay nhầm transcript cũ. Nên: mở lại hội thoại bằng chính dữ liệu đã lưu.
  function restorePendingFallback() {
    if (!HIST_ON || !ACTIVE || ctxCalls) return;
    var m = null, d = null;
    try {
      m = JSON.parse(sessionStorage.getItem('app_restore') || 'null');
      d = JSON.parse(sessionStorage.getItem('app_restore_data') || 'null');
    } catch (e) { return; }
    if (!m || !d || m.toolId !== ACTIVE || !d.id) return;
    var r = d.restore || {};
    Shell.setContext({ birth: r.birth ? birthToApi(r.birth) : null, scenario: r.scenario || null,
      label: d.title || T('js.shellui.phien-da-luu', 'Phiên đã lưu') });
    // Không đủ dữ liệu để hỏi tiếp (không có cả lá số lẫn kịch bản): cho xem lại
    // hội thoại nhưng nói THẲNG là phải chạy lại tool, đừng để ô nhập trông như
    // dùng được rồi bấm gửi không có gì xảy ra.
    if (!ctx) {
      var ta = document.getElementById('railInput'), sb = document.getElementById('railSend');
      if (ta) { ta.disabled = true; ta.placeholder = T('js.shellui.chay-lai-cong-cu-de-hoi', 'Chạy lại công cụ để hỏi tiếp về phiên này.'); }
      if (sb) sb.disabled = true;
    }
  }
  // ── UI: panel lịch sử trong rail ──
  function histPanelHTML(list) {
    if (!list.length) return ('<div class="rh-empty">' + T('js.shellui.chua-co-phien-nao-duoc-luu', 'Chưa có phiên nào được lưu.') + '</div>');
    return list.map(function (s) {
      return '<div class="rh-item" data-id="' + esc(s.id) + '">' +
        '<div class="rh-main"><div class="rh-t">' + esc(s.title || T('js.shellui.phien', 'Phiên')) + '</div>' +
        '<div class="rh-sub">' + esc(relTime(s.updatedAt)) + (s.lastMsg ? ' · ' + esc(s.lastMsg.slice(0, 44)) : '') + '</div></div>' +
        '<button class="rh-del" data-del="' + esc(s.id) + ('" data-tip="' + T('js.shellui.xoa-phien', 'Xoá phiên') + '" aria-label="' + T('js.shellui.xoa-phien', 'Xoá phiên') + '">×</button></div>');
    }).join('');
  }
  function renderHistInto(el) {
    histListAll(ACTIVE, function (list) {
      el.innerHTML = ('<div class="rh-head"><span>' + T('js.shellui.lich-su', 'Lịch sử ·') + ' ') + esc(toolLabel(ACTIVE)) + ('</span><button class="rh-x" data-act="hist-close" aria-label="' + T('js.shellui.dong', 'Đóng') + '">×</button></div>') +
        '<div class="rh-list">' + histPanelHTML(list) + '</div>';
      wireHist(el);
    });
  }
  function wireHist(el) {
    el.querySelectorAll('.rh-item').forEach(function (it) {
      it.addEventListener('click', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-del') != null) return; restoreSession(it.getAttribute('data-id')); });
    });
    el.querySelectorAll('[data-del]').forEach(function (b) {
      // Xoá cả ở bucket tool cũ đã sáp nhập — danh sách nay gộp cả phiên của nó.
      b.addEventListener('click', function (e) {
        e.stopPropagation(); var id = b.getAttribute('data-del');
        [ACTIVE].concat(HIST_ALIAS[ACTIVE] || []).forEach(function (t) { histLocalDelete(t, id); });
        histSrvDelete(id); renderHistInto(el); renderRecentAll();
      });
    });
    var x = el.querySelector('[data-act="hist-close"]'); if (x) x.addEventListener('click', function () { el.style.display = 'none'; });
  }
  function openHistPanel() {
    var el = document.getElementById('railHist'); if (!el) return;
    el.style.display = 'block'; renderHistInto(el);
  }
  function toggleHistPanel() {
    var el = document.getElementById('railHist'); if (!el) return;
    if (!el.style.display || el.style.display === 'none') openHistPanel();
    else { el.style.display = 'none'; }
  }
  // ── UI: "Phiên gần đây" ở empty-state (tool đặt <div id="shellRecent">) ──
  // Nhãn phải mô tả CUỘC HỘI THOẠI, không phải lá số. Title do tool tự ghép từ
  // tên + ngày sinh (vd `'Luận giải '+ten+' · '+ngay+' · năm '+namxem`) nên nhiều
  // phiên KHÁC NHAU của cùng một lá số ra chuỗi y hệt — danh sách trông như bị
  // lặp, người dùng không phân biệt được nên không bấm. Mà `saveCurrent` chỉ lưu
  // phiên khi đã có ít nhất một lượt hỏi–đáp ⇒ thứ phân biệt chúng luôn tồn tại:
  // CÂU HỎI ĐẦU. Đưa nó lên dòng chính, tên/ngày sinh tụt xuống dòng phụ.
  function sessTopic(s) {
    var ms = s.messages || [];
    for (var i = 0; i < ms.length; i++) if (ms[i].role === 'user' && ms[i].content) return ms[i].content.slice(0, 120);
    return (s.lastMsg || s.title || T('js.shellui.phien', 'Phiên')).slice(0, 120);
  }
  // Dòng phụ dựng TỪ DỮ LIỆU LÁ SỐ, KHÔNG cắt chuỗi title: tiền tố title là chữ
  // mỗi tool tự viết, còn nhãn tool trong sidebar đọc từ `tool_pricing.label` —
  // hai bên khác hoa/thường ('Luận giải' vs 'Luận Giải') nên cắt theo chuỗi sẽ
  // trượt IM LẶNG, để lại đúng phần thừa mình định bỏ.
  function sessSubject(s) {
    var b = s.restore && s.restore.birth ? normBirth(s.restore.birth) : null;
    if (!b || !b.ngay || !b.thang || !b.nam) return '';
    var who = String(b.hoten || '').trim();
    return (who ? who + ' · ' : '') + (+b.ngay) + '/' + (+b.thang) + '/' + b.nam;
  }
  // Khoá gộp CỐ Ý bỏ TÊN: cùng một người hay bị gõ hai kiểu ('TL' vs 'Thuy Lưu')
  // → tính cả tên vào khoá thì đếm ra hai lá số khác nhau.
  function sessBirthKey(s) {
    var b = s.restore && s.restore.birth ? normBirth(s.restore.birth) : null;
    if (!b || !b.ngay || !b.thang || !b.nam) return '';
    return [b.nam, b.thang, b.ngay, b.gioIdx == null ? '?' : b.gioIdx, b.gioitinh || '?'].join('|');
  }
  var RECENT_SHOW = 2; // phần còn lại nằm sau "Tất cả (N)" → panel Lịch sử của rail
  function renderRecent(el) {
    if (!el || !ACTIVE || !HIST_ON) { if (el) { el.style.display = 'none'; el.innerHTML = ''; } return; }
    histListAll(ACTIVE, function (list) {
      if (!list.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
      el.style.display = '';
      // Đếm số phiên theo LÁ SỐ để nói "· 3 phiên" thay vì bày 3 dòng trông y hệt.
      var cnt = {};
      list.forEach(function (s) { var k = sessBirthKey(s); if (k) cnt[k] = (cnt[k] || 0) + 1; });
      el.innerHTML = ('<div class="recent-h"><span>' + T('js.shellui.phien-gan-day', 'Phiên gần đây') + '</span>') +
        (list.length > RECENT_SHOW ? ('<button type="button" class="recent-all" data-act="recent-all">' + T('js.shellui.tat-ca', 'Tất cả (')) + list.length + ') ›</button>' : '') +
        '</div><div class="recent-list">' +
        list.slice(0, RECENT_SHOW).map(function (s) {
          var k = sessBirthKey(s), sub = sessSubject(s);
          if (sub && k && cnt[k] > 1) sub += ' · ' + cnt[k] + T('js.shellui.phien-meij', ' phiên');
          return '<button class="recent-item" type="button" data-id="' + esc(s.id) + '">' +
            '<span class="ri-m"><span class="ri-t">' + esc(sessTopic(s)) + '</span>' +
            (sub ? '<span class="ri-b">' + esc(sub) + '</span>' : '') + '</span>' +
            '<span class="ri-s">' + esc(relTime(s.updatedAt)) + '</span></button>';
        }).join('') + '</div>';
      el.querySelectorAll('.recent-item').forEach(function (b) { b.addEventListener('click', function () { restoreSession(b.getAttribute('data-id')); }); });
      // Mở rail TRƯỚC rồi mới mở panel: trên mobile rail nằm ngoài màn hình, chỉ
      // bật panel thôi thì bấm xong không thấy gì xảy ra.
      var all = el.querySelector('[data-act="recent-all"]');
      if (all) all.addEventListener('click', function () { Shell.openRail(); openHistPanel(); });
    });
  }
  function renderRecentAll() { var el = document.getElementById('shellRecent'); if (el) renderRecent(el); }
  // Nạp lại lịch sử khi đăng nhập SẴN SÀNG. Token access ngắn hạn (~1h) nên khi
  // mở lại tab/hôm sau, lúc boot token thường HẾT HẠN → _session=null → lần nạp
  // đầu bỏ qua server (chỉ thấy local, mà iOS ITP hay xoá local) → tưởng "mất
  // lịch sử". Auth refresh bằng cookie chạy BẤT ĐỒNG BỘ; khi có token trở lại
  // ta nạp lại + merge server rồi vẽ lại cả "Phiên gần đây" lẫn panel lịch sử. ──
  function refreshHistoryUI() {
    if (!HIST_ON) return;
    renderRecentAll();
    var el = document.getElementById('railHist');
    if (el && el.style.display && el.style.display !== 'none') renderHistInto(el);
  }
  // Đẩy các phiên đang CHỈ có ở local (tạo lúc chưa đăng nhập) lên server sau khi
  // đăng nhập sẵn sàng → lịch sử bền vững qua thiết bị/khi iOS xoá local. Best-effort.
  function pushLocalToServer() {
    if (!HIST_ON || !ACTIVE || !getToken()) return;
    var tools = [ACTIVE].concat(HIST_ALIAS[ACTIVE] || []);
    tools.forEach(function (t) {
      histLocal(t).forEach(function (rec) { if (rec && rec.messages && rec.messages.length) histSrvUpsert(rec); });
    });
  }

  // ── Author persona (thầy) — CHUNG cơ chế + CHUNG localStorage key với
  // tuvi-chat: mỗi phiên/máy random 1 thầy (avatar /authors/<id>.jpg + văn
  // phong). Gửi authorName/authorStyle lên /api/v1/chat để đổi giọng luận. ──
  var AUTHOR_ROSTER = [
    { id: 'bac-minh',    name: 'Bắc Minh',    style: 'Hệ thống, rõ ràng, luôn nêu nguyên lý nền tảng trước khi luận sao — nhưng nêu gọn trong một vế câu, không giảng bài. Xuất thân dạy học lâu năm. Luôn có 1 câu khẳng định chắc nịch kiểu "quy luật là quy luật, không có ngoại lệ" — nghe hơi phũ nhưng đúng, không chừa đường lùi.' },
    { id: 'co-nguyet',   name: 'Cổ Nguyệt',   style: 'Nghiêng về vòng Tràng Sinh và triết học cổ đại, nghiên cứu Dịch lý/cổ thư nhiều năm, sống khép kín. Hay tung ra 1 câu nghịch lý gây sốc nhẹ kiểu "cái bạn tự hào nhất chính là thứ đang âm thầm hại bạn" khiến người nghe khựng lại.' },
    { id: 'dau-nam',     name: 'Đẩu Nam',     style: 'Chuyên về tình cảm, hôn nhân, phu thê. Mê văn học lãng mạn Việt Nam nhưng nhìn đời thực tế. Hay nói thẳng phũ phàng 1 sự thật ít ai muốn nghe về tình yêu (kiểu "nhiều khi người ta ở lại vì quen chứ chưa chắc vì yêu") rồi mới nhẹ nhàng gỡ lại.' },
    { id: 'dieu-khong',  name: 'Diệu Không',  style: 'Chuyên về nghề nghiệp, sự nghiệp, tài lộc. Từng làm kinh doanh/quản lý trước khi theo nghiệp xem số, ghét vòng vo. Phán thẳng 1 câu có thể gây khó chịu nhưng đúng trọng tâm, kiểu "đang lãng phí tài năng ở đúng vị trí này" — không nịnh, hơi sốc.' },
    { id: 'huyen-khong', name: 'Huyền Không', style: 'Nhìn tổng quan số mệnh, sắc bén và khái quát, từng làm hoạch định chiến lược. Luôn mở bằng 1 câu tóm cả vận mệnh nghe như phán quyết định mệnh, kiểu "đời là ván cờ mà đang tự thua vì nhìn sai quân cờ chính".' },
    { id: 'linh-co',     name: 'Linh Cơ',     style: 'Uyên thâm về Dịch lý, âm dương ngũ hành, nghiên cứu cổ thư sâu. Hay chốt mỗi đoạn bằng 1 câu ngắn kiểu tiên tri, hơi bí ẩn, đọc xong phải ngẫm 2 giây mới thấy đúng.' },
    { id: 'linh-son',    name: 'Linh Sơn',    style: 'Kết hợp lá số với tướng số, thực dụng, đi nhiều tiếp xúc đủ hạng người. Hay chỉ thẳng 1 tật xấu quen thuộc bằng giọng hài hước kiểu bạn bè trêu nhau, không nể nang.' },
    { id: 'ngoc-tinh',   name: 'Ngọc Tinh',   style: 'Học thuật, mê đọc truyện kiếm hiệp và nghiên cứu văn học/lịch sử. Hay so sánh với 1 hình mẫu mà người nghe không ngờ tới, tạo hiệu ứng "ơ mà đúng thật", thích kể chuyện hơn liệt kê khô khan.' },
    { id: 'nhat-nguyen', name: 'Nhật Nguyên', style: 'Chính xác về vòng sao và chu kỳ vận hạn ngắn hạn, tỉ mỉ với số liệu/lịch trình. Hay đếm ngược mốc thời gian như cảnh báo deadline gấp, tạo cảm giác khẩn trương phải hành động ngay.' },
    { id: 'tam-kinh',    name: 'Tâm Kính',    style: 'Chú trọng thần khê và những điều ẩn khuất trong lá số, có thời gian tu tập/thiền định. Dùng ẩn dụ nhẹ nhàng chậm rãi rồi kết bằng 1 câu bẻ lái bất ngờ khiến người nghe sững lại.' },
    { id: 'thai-hu',     name: 'Thái Hư',     style: 'Logic chặt chẽ về tương quan sinh khắc giữa các sao, thích phản biện/tranh biện. Hay mở đầu bằng cách bác thẳng giả định của người hỏi ("vấn đề không phải ở chỗ đó") trước khi đưa quan điểm riêng — hơi gắt nhưng cuốn.' },
    { id: 'thanh-hu',    name: 'Thanh Hư',    style: 'Nhẹ nhàng, gần gũi, trẻ trung, cập nhật xu hướng, hay xem phim/mạng xã hội hiện đại. Xưng hô gần gũi, chêm 1 câu troll dí dỏm kiểu bạn thân trêu chọc, không quá lố.' },
    { id: 'thien-an',    name: 'Thiên Ẩn',    style: 'Tỉ mỉ về ý nghĩa từng sao, cẩn thận kiểm định từng chi tiết. Liệt kê từng dấu hiệu tưởng vô hại rồi chốt 1 câu "nhưng gộp lại thì..." khiến người nghe bất ngờ vì không lường trước combo.' },
    { id: 'tinh-quang',  name: 'Tinh Quang',  style: 'Nhìn lá số như một chỉnh thể toàn diện, thích liên kết mọi thứ. Nói như vừa khám phá ra "bí mật lớn nhất" của cả lá số, giọng có phần long trọng, kịch tính.' },
    { id: 'tu-nguyen',   name: 'Tử Nguyên',   style: 'Súc tích, thực tế, chuyên về đại vận và tiểu vận, ưa hành động hơn lý thuyết. Chốt bằng 1 câu duy nhất như bản án, không giải thích thêm — ngắn, chắc, cực kỳ dễ trích dẫn.' },
  ];
  // Tên thầy HIỂN THỊ theo ngôn ngữ trang (W19, `I18n.master` — bảng ở tools-shared/i18n.js; vi/thiếu ⇒ tên Việt).
  // CHỈ ở chỗ vẽ: `a.name` vẫn là tên Việt cho authorName/@mention/splitBySpeaker/so khớp.
  function mn(a) { return (window.I18n && window.I18n.master) ? window.I18n.master(a.id, a.name) : a.name; }
  function mnById(id, vi) { return (window.I18n && window.I18n.master) ? window.I18n.master(id, vi) : vi; }
  // "Mời thầy khác" — CHỈ những thầy ĐÃ có tool mời thật phía server
  // (lib/tools/registry.ts: moi_thay_bat_tu/ky_mon = Tâm Kính, moi_thay_luc_nham
  // = Linh Cơ, 4 thầy còn lại qua `moi_thay_chuyen_mon` / `THAY_KHACH`). Thêm
  // thầy thì thêm vào ĐÂY + `GUEST_MASTERS` + whitelist `addressMaster`
  // (lib/contract/v1.ts) + `THAY_KHACH` — thiếu một chỗ là mời rồi không ai vào.
  var INVITE_MASTER_NAMES = [
    { n: 'tâm kính',    id: 'tam-kinh' },
    { n: 'linh cơ',     id: 'linh-co' },
    { n: 'diệu không',  id: 'dieu-khong' },
    { n: 'nhật nguyên', id: 'nhat-nguyen' },
    { n: 'huyền không', id: 'huyen-khong' },
    { n: 'thanh hư',    id: 'thanh-hu' },
  ];
  // @mention ở BẤT KỲ đâu trong câu ("năm sau con… @Tâm Kính xem giúp") →
  // server bắt model mời đúng thầy đó (xem addressMaster, lib/agent/run.ts).
  // Nhiều "@" thì lấy cái đứng TRƯỚC. Menu "@" (mountMentionPicker) chèn tên
  // ngay chỗ con trỏ nên không còn buộc đứng đầu câu.
  // KHÔNG cắt "@Tên" khỏi text gửi đi — giữ nguyên câu khách gõ.
  function detectAddressMaster(text) {
    var t = String(text || '').toLocaleLowerCase('vi-VN');
    var best = null, at = -1;
    for (var i = 0; i < INVITE_MASTER_NAMES.length; i++) {
      var k = t.indexOf('@' + INVITE_MASTER_NAMES[i].n);
      if (k >= 0 && (at < 0 || k < at)) { at = k; best = INVITE_MASTER_NAMES[i].id; }
    }
    return best;
  }
  // Đo click-through "mời thầy khác" (P4 2026-09-26) — khớp TÊN TOOL server
  // gọi (lib/tools/registry.ts) với thầy/môn để gắn nhãn khi bắn `master_invite`.
  var MOI_THAY_TOOLS = {
    moi_thay_bat_tu:   { master: 'tam-kinh', discipline: 'bat-tu' },
    moi_thay_luc_nham: { master: 'linh-co',  discipline: 'luc-nham' },
    moi_thay_ky_mon:   { master: 'tam-kinh', discipline: 'ky-mon' },
    // master = thầy khách bấm mời lượt này (`addressed`), xem chỗ bắn event.
    moi_thay_chuyen_mon: { master: null, discipline: 'chuyen-mon' },
    hoi_chan:          { master: 'nhom',     discipline: 'hoi-chan' },
  };
  // Tách câu trả lời thành nhiều "tiếng nói" theo mốc "**Tên thầy:**" đứng đầu
  // dòng — server (execMoiThay*, lib/tools/registry.ts) LUÔN dặn model mở một
  // dòng riêng đúng dạng này khi một thầy khác vừa được mời vào. Đoạn ĐẦU
  // (trước mốc đầu tiên, hoặc TOÀN BỘ nếu không có mốc nào) là của thầy chính.
  // "**Kết:**" (hội chẩn, tool `hoi_chan`) là lời chốt của THẦY CHÍNH ⇒ bong
  // bóng riêng mang avatar thầy chính, giữ nguyên chữ "Kết:" trong nội dung.
  function splitBySpeaker(text) {
    var re = /^\*\*(Tâm Kính|Linh Cơ|Diệu Không|Nhật Nguyên|Huyền Không|Thanh Hư|Kết):\*\*[ \t]*/gm;
    var marks = [], m;
    while ((m = re.exec(text))) {
      if (m[1] === 'Kết') marks.push({ name: null, host: true, start: m.index, contentStart: m.index });
      else marks.push({ name: m[1], start: m.index, contentStart: re.lastIndex });
    }
    if (!marks.length) return [{ name: null, text: text }];
    var segs = [{ name: null, text: text.slice(0, marks[0].start) }];
    for (var i = 0; i < marks.length; i++) {
      var end = (i + 1 < marks.length) ? marks[i + 1].start : text.length;
      segs.push({ name: marks[i].name, host: !!marks[i].host, text: text.slice(marks[i].contentStart, end) });
    }
    return segs;
  }
  var _author = null;
  function pickAuthor() {
    try {
      var saved = localStorage.getItem('tvc_author_v1');
      if (saved) { var f = AUTHOR_ROSTER.filter(function (a) { return a.id === saved; })[0]; if (f) { _author = f; return; } }
      _author = AUTHOR_ROSTER[Math.floor(Math.random() * AUTHOR_ROSTER.length)];
      localStorage.setItem('tvc_author_v1', _author.id);
    } catch (e) { _author = AUTHOR_ROSTER[0]; }
  }
  function authorAva() { return _author ? '/authors/' + _author.id + '.jpg' : '/authors/thai-hu.jpg'; }
  // Avatar của thầy KHÁCH vừa được mời vào (dùng cho splitBySpeaker) — tra
  // theo TÊN khớp AUTHOR_ROSTER, không phải theo `_author` (thầy chính).
  function avaForSpeaker(name) {
    var f = AUTHOR_ROSTER.filter(function (a) { return a.name === name; })[0];
    return f ? '/authors/' + f.id + '.jpg' : authorAva();
  }
  function authorLabel() { return _author ? ((window.I18n && window.I18n.masterTitle) ? window.I18n.masterTitle(_author.id, _author.name) : T('js.shellui.thay', 'Thầy ') + _author.name) : T('js.shellui.hieu-dung-la-so-dang-mo', 'Hiểu đúng lá số đang mở'); }
  function setAuthor(id) {
    var f = AUTHOR_ROSTER.filter(function (a) { return a.id === id; })[0];
    if (!f) return;
    _author = f;
    try { localStorage.setItem('tvc_author_v1', id); } catch (e) { /* ignore */ }
    var host = document.getElementById('shell-rail'); if (!host) return;
    var ava = host.querySelector('.rail-ava'); if (ava) ava.src = authorAva();
    var lbl = host.querySelector('.rail-h span'); if (lbl) lbl.textContent = authorLabel();
    var emptyAva = host.querySelector('#railEmpty img'); if (emptyAva) emptyAva.src = authorAva();
  }
  // Dòng "Thầy X đứng tên" trong `#introSrc` của thẻ giới thiệu công cụ —
  // cùng nguồn `master_profiles.tool_ids` với avatar rail ở trên, để thẻ và
  // khung chat luôn là MỘT thầy. Chỗ đã giữ sẵn bằng `min-height` (shell.css).
  function fillIntroMaster(m) {
    var el = document.getElementById('introSrc');
    if (!el || !m) return;
    el.innerHTML = '<div class="intro-thay"><img src="/authors/' + esc(m.id) + '.jpg" alt="" onerror="this.remove()">' +
      '<span>' + T('js.shellui.thay-ten-dung-ten', 'Thầy <b>{ten}</b> đứng tên', { ten: esc(mnById(m.id, m.display_name || '')) }) + (m.discipline ? ' · ' + esc(DB('js.thay.disc-' + m.id, m.discipline)) : '') + '</span></div>';
  }
  // Đóng overlay tự dựng bằng Esc — đường thoát KHÔNG PHỤ THUỘC vị trí, độc
  // lập với nút ✕/click-ra-ngoài đã có ở từng modal (CLAUDE.md: "mọi overlay
  // chặn đường phải có đường thoát không phụ thuộc vị trí — Esc"). Trả về một
  // hàm đóng THAY cho `closeFn` gốc — gọi hàm trả về (từ Esc HAY từ nút ✕/click
  // ra ngoài) đều tự gỡ listener, không rò rỉ dù đóng bằng đường nào.
  function _escCloses(closeFn) {
    function onEsc(e) { if (e.key === 'Escape') wrapped(); }
    function wrapped() { document.removeEventListener('keydown', onEsc); closeFn(); }
    document.addEventListener('keydown', onEsc);
    return wrapped;
  }
  function openAuthorModal(cb) {
    var rows = AUTHOR_ROSTER.map(function (a) {
      var sel = _author && _author.id === a.id;
      var tagline = a.style.split(/\.\s/)[0] + '.';
      return '<button class="sam-row' + (sel ? ' sel' : '') + '" data-id="' + a.id + '">' +
        '<img class="sam-ava" src="/authors/' + a.id + '.jpg" alt="">' +
        '<div class="sam-info"><b>' + esc(mn(a)) + '</b><span>' + esc(tagline) + '</span></div>' +
        (sel ? '<svg class="sam-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" style="width:16px;height:16px"><path d="M20 6 9 17l-5-5"/></svg>' : '') +
      '</button>';
    }).join('');
    var wrap = document.createElement('div');
    wrap.className = 'sh-share-modal';
    wrap.innerHTML =
      '<div class="sam-card">' +
        ('<button class="ssm-x" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
        ('<div class="ssm-t">' + T('js.shellui.chon-thay-luan-giai', 'Chọn thầy luận giải') + '</div>') +
        ('<div class="ssm-d">' + T('js.shellui.moi-thay-mot-van-phong-rieng', 'Mỗi thầy một văn phong riêng. Chọn thầy hợp gu, hoặc để hệ thống chọn ngẫu nhiên.') + '</div>') +
        ('<button class="sam-rand">' + T('js.shellui.de-he-thong-chon-ngau-nhien', '🎲 Để hệ thống chọn ngẫu nhiên') + '</button>') +
        '<div class="sam-list">' + rows + '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    var close = _escCloses(function () { wrap.remove(); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.querySelector('.ssm-x').addEventListener('click', close);
    wrap.querySelector('.sam-rand').addEventListener('click', function () {
      var pool = AUTHOR_ROSTER.filter(function (a) { return !_author || a.id !== _author.id; });
      var pick = pool[Math.floor(Math.random() * pool.length)] || AUTHOR_ROSTER[0];
      setAuthor(pick.id);
      close();
      if (cb) cb(pick.id);
    });
    wrap.querySelectorAll('.sam-row').forEach(function (btn) {
      btn.addEventListener('click', function () { var id = btn.getAttribute('data-id'); setAuthor(id); close(); if (cb) cb(id); });
    });
  }

  // ── CHIA SẺ PHIÊN (share full session như link ChatGPT) ──
  function _birthLabel() {
    try {
      var r = (curMeta && curMeta.restore) || {};
      if (r.scenario && r.scenario.data && (r.scenario.data.nameA || r.scenario.data.nameB))
        return (r.scenario.data.nameA || 'A') + ' × ' + (r.scenario.data.nameB || 'B');
      var bd = r.birth;
      if (bd && bd.dd) {
        var g = bd.gender === 'nu' ? T('js.shellui.nu', 'Nữ') : T('js.shellui.nam', 'Nam');
        var d = [bd.dd, bd.mm, bd.yyyy].filter(Boolean).join('/');
        return [(bd.name || '').trim(), d, g].filter(Boolean).join(' · ');
      }
    } catch (e) { /* ignore */ }
    return '';
  }
  function shareSession() {
    if (!messages || !messages.length) { alert(T('js.shellui.chua-co-noi-dung-de-chia', 'Chưa có nội dung để chia sẻ — hãy hỏi thầy vài câu trước.')); return; }
    var btn = document.querySelector('[data-act="share"]'); if (btn) btn.disabled = true;
    var payload = {
      toolId: ACTIVE || 'laso',
      title: (curMeta && curMeta.title) || T('js.shellui.hoi-thay', 'Hỏi Thầy'),
      ctxLabel: _birthLabel(),
      thay: _author ? { id: _author.id, name: _author.name } : null,
      // restore: khung giữa (lá số/kịch bản) để người nhận NỐI PHIÊN hỏi tiếp.
      restore: (curMeta && curMeta.restore) || null,
      messages: (messages || []).map(function (m) { return { role: m.role, content: String(m.content || '') }; })
    };
    var headers = { 'Content-Type': 'application/json' };
    var tk = getToken(); if (tk) headers['Authorization'] = 'Bearer ' + tk;
    fetch('/api/share-session', { method: 'POST', headers: headers, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (btn) btn.disabled = false;
        if (!j || !j.url) { alert(T('js.shellui.khong-tao-duoc-link-chia-se', 'Không tạo được link chia sẻ, thử lại sau.')); return; }
        var sessTool = ACTIVE || 'laso';
        var url = withViralParams(location.origin + j.url, sessTool);
        var onMedium = function (m) { track('share', { tool_id: sessTool, meta: { medium: m, kind: 'session', with_ref: !!_refCode } }); };
        // Điện thoại (iOS/Android): mở SHARE SHEET native của hệ điều hành —
        // đủ WhatsApp, Messages, AirDrop, Zalo… đúng trải nghiệm quen thuộc.
        // Người dùng bấm ✕ (AbortError) thì thôi; lỗi khác → rơi về modal tự dựng.
        var titleTxt = (curMeta && curMeta.title) || T('js.shellui.hoi-thay', 'Hỏi Thầy');
        var modalOpts = { title: T('js.shellui.chia-se-phien-hoi-thay', 'Chia sẻ phiên Hỏi Thầy'), desc: T('js.shellui.ai-co-link-deu-doc-duoc', 'Ai có link đều đọc được lá số và toàn bộ hỏi đáp trong phiên này.'), shareText: T('js.shellui.xem-phan-luan-giai-cua-thay', 'Xem phần luận giải của thầy cho lá số này: ') };
        shareLink(url, { title: titleTxt + T('js.shellui.tu-vi-minh-bao', ' — Tử Vi Minh Bảo'), text: T('js.shellui.xem-phan-luan-giai-cua-thay-6as2', 'Xem phần luận giải của thầy cho lá số này:'), url: url }, modalOpts, onMedium);
      })
      .catch(function () { if (btn) btn.disabled = false; alert(T('js.shellui.loi-mang-khi-tao-link-chia', 'Lỗi mạng khi tạo link chia sẻ.')); });
  }
  // opts: {title, desc, shareText} — cho phép tái dùng modal cho cả "chia sẻ
  // phiên rail" (shareSession) lẫn "chia sẻ kết quả khung giữa" (shareWorkspace).
  // ── Chia sẻ: chọn giữa share sheet native và modal tự dựng ────────────
  // BUG đã sửa: trước đây chỉ hỏi `if (navigator.share)`. Trên DESKTOP Chrome
  // hàm đó VẪN TỒN TẠI, nhưng ta gọi nó SAU `await fetch` — lúc đó "user
  // gesture" của cú click đã hết hạn, nên trình duyệt từ chối. Nhánh catch lại
  // return im lặng khi gặp AbortError → bấm Chia sẻ trên desktop KHÔNG RA GÌ.
  //
  // Nay: share sheet native CHỈ dùng trên thiết bị cảm ứng (nơi nó thật sự
  // tiện — Zalo/Messages/AirDrop). Desktop luôn mở modal có nút Sao chép +
  // Facebook/Zalo/WhatsApp. Bọc thêm try/catch vì vài bản Chrome ném lỗi ĐỒNG
  // BỘ chứ không trả promise lỗi.
  // OR các tín hiệu, KHÔNG ưu tiên cái nào: `userAgentData.mobile` chỉ đáng
  // tin khi nó TRUE (nhiều môi trường không set UA-CH nên trả false trên đúng
  // máy mobile — tự tay dính lúc test). `pointer: coarse` là tín hiệu chắc
  // nhất cho điện thoại/tablet thật. CỐ Ý không xét maxTouchPoints: laptop
  // Windows có màn cảm ứng vẫn là desktop, chuột vẫn là con trỏ chính.
  function isTouchDevice() {
    try {
      if (navigator.userAgentData && navigator.userAgentData.mobile === true) return true;
    } catch (e) { /* ignore */ }
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }
  //
  // onMedium(medium): gọi khi người dùng THẬT SỰ chọn một kênh để phát tán
  // (share sheet native / sao chép / Facebook / Zalo / WhatsApp). Bắn event
  // 'share' ở ĐÂY chứ không phải lúc tạo link — số dòng shared_results đã đếm
  // sẵn "link đã tạo", nên đo thêm ở đây mới tách được "tạo rồi bỏ" với "chia
  // sẻ thật", và không đếm trùng một lượt thành hai.
  function shareLink(url, payload, modalOpts, onMedium) {
    if (!navigator.share || !isTouchDevice()) { openShareModal(url, modalOpts, onMedium); return; }
    try {
      var p = navigator.share(payload);
      if (p && p.then) {
        p.then(function () { if (onMedium) onMedium('native'); },
          function (e) { if (e && e.name === 'AbortError') return; openShareModal(url, modalOpts, onMedium); });
      }
    } catch (e) {
      openShareModal(url, modalOpts, onMedium);
    }
  }

  function openShareModal(url, opts, onMedium) {
    opts = opts || {};
    var medium = function (m) { try { if (onMedium) onMedium(m); } catch (e) { /* ignore */ } };
    var mTitle = opts.title || T('js.shellui.chia-se', 'Chia sẻ');
    var mDesc = opts.desc || T('js.shellui.ai-co-link-deu-xem-duoc', 'Ai có link đều xem được nội dung này.');
    var shareText = opts.shareText || '';
    var enc = encodeURIComponent(url);
    var wrap = document.createElement('div');
    wrap.className = 'sh-share-modal';
    wrap.innerHTML =
      '<div class="ssm-card">' +
        ('<button class="ssm-x" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
        '<div class="ssm-t">' + esc(mTitle) + '</div>' +
        '<div class="ssm-d">' + esc(mDesc) + '</div>' +
        '<div class="ssm-row"><input class="ssm-in" readonly value="' + esc(url) + ('"><button class="ssm-copy">' + T('js.shellui.sao-chep-xpx5', 'Sao chép') + '</button></div>') +
        '<div class="ssm-share">' +
          '<a class="ssm-b fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=' + enc + '">Facebook</a>' +
          '<a class="ssm-b zl" target="_blank" rel="noopener" href="https://zalo.me/share/link?u=' + enc + '">Zalo</a>' +
          '<a class="ssm-b wa" target="_blank" rel="noopener" href="https://api.whatsapp.com/send?text=' + encodeURIComponent(shareText + url) + '">WhatsApp</a>' +
          '<a class="ssm-b" target="_blank" rel="noopener" href="' + esc(url) + ('">' + T('js.shellui.mo', 'Mở ↗') + '</a>') +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    var close = _escCloses(function () { wrap.remove(); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.querySelector('.ssm-x').addEventListener('click', close);
    wrap.querySelectorAll('.ssm-b').forEach(function (a) {
      a.addEventListener('click', function () {
        medium(a.classList.contains('fb') ? 'facebook'
          : a.classList.contains('zl') ? 'zalo'
            : a.classList.contains('wa') ? 'whatsapp' : 'open');
      });
    });
    var inp = wrap.querySelector('.ssm-in');
    wrap.querySelector('.ssm-copy').addEventListener('click', function () {
      medium('copy');
      inp.select();
      var done = function () { var b = wrap.querySelector('.ssm-copy'); b.textContent = T('js.shellui.da-chep', 'Đã chép ✓'); setTimeout(function () { b.textContent = T('js.shellui.sao-chep-xpx5', 'Sao chép'); }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ } });
      else { try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ } }
    });
  }

  // ── CHIA SẺ KẾT QUẢ KHUNG GIỮA (workspace) — dùng chung cho MỌI tool ──
  // ── Tóm tắt lá số cho trang chia sẻ ──────────────────────────────────
  // Người nhận link /ket-qua không có ngữ cảnh gì: không nói rõ lá số nào thì
  // kết quả thành vô danh (Henry bắt được ở tool Chân Dung Tiền Kiếp). Nên MỌI
  // tool có ngữ cảnh lá số đều tự kèm một dòng tóm tắt ở đầu bản chia sẻ.
  //
  // Shape birth KHÔNG thống nhất giữa các tool (tool tử vi dùng
  // {day,month,year,hourBranch,gender}, TuviForm.getData trả
  // {ngay,thang,nam,gioIdx,gioitinh}, vài chỗ dùng {dd,mm,yyyy}) nên đọc theo
  // nhiều tên; thiếu ngày/tháng/năm thì trả '' và KHÔNG chèn gì — thà không có
  // còn hơn hiện nửa vời.
  var SHARE_CHI = ['Tý','Sửu','Dần','Mão','Thìn','Tỵ','Ngọ','Mùi','Thân','Dậu','Tuất','Hợi'];
  var SHARE_GIO = ['23–01h','01–03h','03–05h','05–07h','07–09h','09–11h','11–13h','13–15h','15–17h','17–19h','19–21h','21–23h'];
  function pick2(o, a, b, c) {
    if (!o) return undefined;
    if (o[a] !== undefined && o[a] !== null && o[a] !== '') return o[a];
    if (o[b] !== undefined && o[b] !== null && o[b] !== '') return o[b];
    if (c && o[c] !== undefined && o[c] !== null && o[c] !== '') return o[c];
    return undefined;
  }
  function birthSummaryLine(b) {
    if (!b || typeof b !== 'object') return '';
    var d = Number(pick2(b, 'day', 'ngay', 'dd'));
    var m = Number(pick2(b, 'month', 'thang', 'mm'));
    var y = Number(pick2(b, 'year', 'nam', 'yyyy'));
    if (!d || !m || !y) return '';
    var g = pick2(b, 'gender', 'gioitinh');
    var parts = [];
    var nm = (b.hoten || b.name || '').trim();
    if (nm) parts.push(nm);
    if (g) parts.push(g === 'nu' ? T('js.shellui.nu', 'Nữ') : T('js.shellui.nam', 'Nam'));
    var lunar = b.isLunar === true || b.amlich === true || b.duongLich === false;
    parts.push(('0' + d).slice(-2) + '/' + ('0' + m).slice(-2) + '/' + y + (lunar ? T('js.shellui.am-lich', ' (âm lịch)') : T('js.shellui.duong-lich', ' (dương lịch)')));
    var hi = Number(pick2(b, 'hourBranch', 'gioIdx', 'gio'));
    if (hi >= 0 && hi < 12) parts.push(T('js.shellui.gio-chi', 'giờ {chi} ({khung})', { chi: G('chi', SHARE_CHI[hi]), khung: SHARE_GIO[hi] }));
    return parts.join(' · ');
  }

  /**
   * Khối "Lá số dùng để luận" của bản chia sẻ.
   *
   * Tool MỘT lá số truyền `birth` như cũ. Tool NHIỀU lá số (Duyên Nợ Tiền Kiếp)
   * truyền `births: [{label, birth}, ...]` — nếu chỉ nêu một cái thì người nhận
   * link tưởng bản luận chỉ nói về người đó. `label` là chỗ nói luôn phần nào
   * của kết quả gắn với lá số nào.
   */
  function shareBirthLines(o) {
    var arr = Array.isArray(o.births) ? o.births : null;
    if (arr && arr.length) {
      return arr
        .map(function (it) {
          var line = birthSummaryLine(it && it.birth ? it.birth : it);
          if (!line) return '';
          var lb = it && it.label ? String(it.label).trim() : '';
          return lb ? lb + ': ' + line : line;
        })
        .filter(Boolean)
        .join('\n');
    }
    return birthSummaryLine(o.birth || (ctx && ctx.birth) || null);
  }

  // ══════════════════════════════════════════════════════════════════════
  // CHIA SẺ WORKSPACE — VIỆC CỦA SHELL, KHÔNG PHẢI CỦA TỪNG TOOL
  // ══════════════════════════════════════════════════════════════════════
  //
  // Bản cũ bắt MỖI tool tự nhớ bốn việc: gọi `setShareable` đúng lúc có kết
  // quả · gọi `setShareable(null)` khi quay về form · tự chép `toolId` ·
  // và tự dựng một bản văn bản THỨ HAI song song với DOM đang hiện. 32 tool
  // × 4 nghĩa vụ = 128 chỗ để quên, không có gì canh. Và đã quên thật:
  //   · `day-con` KHÔNG có nút Chia sẻ từ lúc ra mắt tới khi Henry báo;
  //   · `thanh-tuong-pro` và `phong-thuy` không bao giờ gỡ nút → bấm Chia sẻ
  //     sau khi đổi ảnh là phát ra kết quả của LƯỢT TRƯỚC.
  //
  // 🔑 Nay đảo vai: shell theo dõi VÙNG KẾT QUẢ của workspace và tự bật/tắt
  // nút. Tool KHÔNG phải làm gì để có nút Chia sẻ. `setShareable` vẫn còn
  // nhưng đổi nghĩa — từ BẮT BUỘC thành LÀM GIÀU (ảnh AI, khối `blocks` có
  // cấu trúc, tiêu đề đắt hơn): tool đưa gì thì cái đó thắng bản shell tự suy.
  //
  // Giao ước DUY NHẤT của trang: đánh dấu vùng kết quả bằng `data-ws-result`.
  // Có đường lùi theo hai id đã thành lệ (`#resPanel` · `#resultCard`) nên
  // phần lớn trang chạy được mà không cần sửa; `scripts/check-shell-share.mjs`
  // chặn trang shell mới quên khai (chạy trong CI lint).
  var shareable = null; // payload TOOL đưa — làm giàu, được ưu tiên
  var autoShare = null; // payload SHELL tự suy từ DOM — lưới đỡ
  var _wsResVisible = false, _wsResObs = null, _wsResTimer = null;
  // Tool gọi thẳng `setShareable(null)` là một CÂU KHẲNG ĐỊNH ("lượt này không
  // có gì để chia sẻ" — vd fetch hỏng, khung kết quả đang hiện đúng câu báo
  // lỗi). Lời khai đó mạnh hơn phép suy từ DOM của shell, nên phải tắt hẳn
  // lưới đỡ tới lượt chạy SAU (khung kết quả ẩn rồi hiện lại).
  var _shareMuted = false;

  // `liveText:true` (tool khai qua `setShareable`) — text KHÔNG đóng băng lúc
  // tool gọi `setShareable`, mà đọc lại DOM MỖI LẦN currentShare() được hỏi (tức
  // ngay lúc người dùng bấm nút Chia Sẻ). Trước đây `shareable` một khi đã set
  // thì đóng băng vĩnh viễn, đè luôn `autoShare` — nên tool nào chốt sớm (ngay
  // lúc vừa tính lá số, TRƯỚC khi phần AI trả phí kịp mở khoá/stream xong) thì
  // dù người dùng có đọc hết bài trả phí rồi mới bấm Chia Sẻ vẫn chỉ share được
  // đúng bản chụp cũ. Đọc DOM sống tại đây thì Chia Sẻ luôn khớp ĐÚNG những gì
  // đang HIỂN THỊ trên màn hình người bấm (khoá-mini `.tpw-real-lock`/
  // `[data-tpw-seclock]` đã bị `domShareText` loại trừ ở `SHARE_SKIP_SEL`, nên
  // phần CHƯA trả tiền không lọt vào dù còn nằm trong DOM).
  function currentShare() {
    var s = shareable || autoShare;
    if (s && s.liveText && s.kind === 'text') {
      var host = wsResultHost();
      if (host) {
        // Tách theo TỪNG PHẦN (mỗi <h1-6> mở một block mới, khớp cấu trúc
        // <section class="sec"><div class="sec-h"><h3>Tên phần</h3>…) — thay vì
        // đổ hết vào MỘT chuỗi text phẳng (đọc được nhưng vỡ hết bố cục: card
        // điểm số, 12-13 phần luận giải dính liền không phân đoạn). `/ket-qua`
        // đã có sẵn layout `.blk`/`.blk-h` cho blocks có header — dùng lại, không
        // cần CSS mới. Không dùng innerHTML thô (xem lý do bảo mật ở
        // app/api/share-result/route.ts — endpoint công khai không nhận HTML).
        var liveBlocks = domShareBlocks(host);
        if (s.text && s.text.trim()) liveBlocks.unshift({ header: null, text: s.text.trim() });
        if (liveBlocks.length) s = Object.assign({}, s, { blocks: liveBlocks });
      }
    }
    return s;
  }

  // Vùng kết quả của workspace. `null` = trang chưa khai → shell KHÔNG tự
  // động gì cả, hành vi y hệt bản cũ (không hồi quy cho trang lạ).
  function wsResultHost() {
    return document.querySelector('[data-ws-result]')
      || document.getElementById('resPanel')
      || document.getElementById('resultCard');
  }
  // `offsetParent` null là ẩn KỂ CẢ khi cha ẩn — đúng thứ cần, vì mọi tool
  // đều ẩn/hiện bằng `display` trên chính khối cha. Kèm getClientRects cho
  // trường hợp position:fixed (offsetParent cũng null nhưng vẫn đang hiện).
  function shownEl(el) {
    return !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  }

  // Những gì KHÔNG được rơi vào bản chia sẻ tự suy: điều khiển (nút/ô nhập),
  // tường trả phí (chia sẻ ra ngoài đúng lời mời trả tiền thì vô nghĩa), thẻ
  // giới thiệu, và mọi khối trang tự khai là riêng tư bằng `data-share-skip`.
  // 🔑 `.tpw-real-lock` (luan-giai/chu-trinh-cuoc-doi/day-con/huong-nghiep-tre/
  // nguoi-khac — khoá-mini `tuvi-paywall.js`) chỉ LÀM MỜ bằng CSS, chữ thật vẫn
  // nằm nguyên trong DOM cho tới khi trả tiền — thiếu dòng này thì bản chia sẻ
  // tự suy phát free nội dung ĐÃ KHOÁ cho người chưa trả tiền. `[data-tpw-seclock]`
  // chỉ là nút mời mua (CTA), không phải nội dung.
  // 🔑 `#miniChart`/`.chart-wrap` (lưới 12 cung thu nhỏ), `.jump` (thanh pill
  // điều hướng — lặp lại nguyên văn tên 12-13 phần, chỉ có ích khi CÓ layout
  // để bấm), `.sec-n` (số thứ tự cung trong khung tròn), `.fold-toggle` (nút
  // "▾ Ẩn lá số") đều là ĐIỀU KHIỂN/TRANG TRÍ — đưa vào bản text là rác không
  // đọc được (đã đo: dump nguyên bảng tên sao viết hoa dính liền). `.hkl-gate`
  // là khối mời mua của tầng hook (`hook-layer.js`), cùng vai trò với
  // `.tpw-seclock` — không phải nội dung.
  var SHARE_SKIP_SEL = 'script,style,noscript,button,input,textarea,select,option,svg,form,canvas,' +
    '.ws-actions,.intro-card,.tpw-lock-veil,.tpw-lock-blur,.tpw-wall,.tpw-prev,.tpw-real-lock,' +
    '#miniChart,.chart-wrap,.jump,.sec-n,.fold-toggle,.hkl-gate,' +
    '[data-tpw-seclock],[data-share-skip],[aria-hidden="true"]';
  var SHARE_BLOCK_TAG = /^(P|DIV|SECTION|ARTICLE|HEADER|FOOTER|LI|TR|H1|H2|H3|H4|H5|H6|BLOCKQUOTE|PRE|TABLE|UL|OL|DL|DT|DD|BR|HR)$/;
  var SHARE_HEADING_TAG = /^H[1-6]$/;
  // 4000 cũ đủ cho kết quả 1 dòng (tương hợp, bát trạch…) nhưng cắt cụt giữa
  // câu với tool nhiều phần đã mở khoá (luận giải/bát tự/chu trình cuộc đời/xem
  // tuổi, xem `liveText` ở `currentShare()`) — server (`app/api/share-result`)
  // giữ cùng con số này, đổi một bên là bên kia cắt hụt trong im lặng.
  var SHARE_TEXT_CAP = 40000;
  // Trần SỐ BLOCK (không phải số ký tự) — luận giải/chu trình cuộc đời có tới
  // 13 phần + 1 block tiêu đề; server (`share-result/route.ts`) giữ cùng số.
  var SHARE_BLOCK_CAP = 30;

  function domShareText(host) {
    var buf = [], line = [], chars = 0;
    var flush = function () { if (line.length) { buf.push(line.join(' ')); line = []; } };
    var walk = function (el, depth) {
      if (depth > 24 || chars > SHARE_TEXT_CAP) return;
      var kids = el.childNodes;
      for (var i = 0; i < kids.length; i++) {
        if (chars > SHARE_TEXT_CAP) return;
        var n = kids[i];
        if (n.nodeType === 3) {
          var t = String(n.nodeValue).replace(/\s+/g, ' ').trim();
          if (t) { line.push(t); chars += t.length + 1; }
          continue;
        }
        if (n.nodeType !== 1) continue;
        try { if (n.matches && n.matches(SHARE_SKIP_SEL)) continue; } catch (e) { /* ignore */ }
        if (!shownEl(n)) continue;
        var isBlock = SHARE_BLOCK_TAG.test(n.tagName);
        if (isBlock) flush();
        walk(n, depth + 1);
        if (isBlock) flush();
      }
    };
    walk(host, 0);
    flush();
    return buf.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, SHARE_TEXT_CAP);
  }

  // Như `domShareText`, nhưng KHÔNG đổ tất cả vào một chuỗi — mỗi lần gặp
  // <h1-6> (đúng chỗ mọi tool đặt tên phần: `.sec-h h3`) thì ĐÓNG block đang
  // gom và MỞ block mới, header = chữ trong heading đó. `/ket-qua` render mỗi
  // block thành 1 thẻ `.blk` riêng — người nhận thấy 12-13 phần TÁCH BẠCH,
  // không phải một cục chữ dính liền như bản domShareText phẳng.
  // `textCap`/`blockCap` tuỳ chọn: bản chụp BÁO CÁO (`reportSnapshot`) cần
  // trọn bản luận dài, còn nút Chia sẻ giữ trần cũ (server share-result cắt ở đó).
  function domShareBlocks(host, textCap, blockCap) {
    var TEXT_CAP = textCap || SHARE_TEXT_CAP, BLOCK_CAP = blockCap || SHARE_BLOCK_CAP;
    var blocks = [], curHeader = null, line = [], buf = [], chars = 0;
    var flushLine = function () { if (line.length) { buf.push(line.join(' ')); line = []; } };
    var flushBlock = function () {
      flushLine();
      var t = buf.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      buf = [];
      if (t) blocks.push({ header: curHeader, text: t });
    };
    var stop = function () { return chars > TEXT_CAP || blocks.length > BLOCK_CAP; };
    var walk = function (el, depth) {
      if (depth > 24 || stop()) return;
      var kids = el.childNodes;
      for (var i = 0; i < kids.length; i++) {
        if (stop()) return;
        var n = kids[i];
        if (n.nodeType === 3) {
          var t = String(n.nodeValue).replace(/\s+/g, ' ').trim();
          if (t) { line.push(t); chars += t.length + 1; }
          continue;
        }
        if (n.nodeType !== 1) continue;
        try { if (n.matches && n.matches(SHARE_SKIP_SEL)) continue; } catch (e) { /* ignore */ }
        if (!shownEl(n)) continue;
        if (SHARE_HEADING_TAG.test(n.tagName)) {
          flushBlock();
          curHeader = String(n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) || null;
          continue; // đã lấy hết chữ của heading qua textContent, không cần đi sâu thêm
        }
        var isBlock = SHARE_BLOCK_TAG.test(n.tagName);
        if (isBlock) flushLine();
        walk(n, depth + 1);
        if (isBlock) flushLine();
      }
    };
    walk(host, 0);
    flushBlock();
    return blocks;
  }

  // Tiêu đề mặc định lấy từ CHÍNH thanh tiêu đề workspace — thứ người dùng
  // đang nhìn — thay vì bắt mỗi tool chép lại tên mình một lần nữa.
  function wsTitleText() {
    var b = document.querySelector('.ws-title b');
    var t = b ? String(b.textContent || '').trim() : '';
    return t || T('js.shellui.ket-qua-luan-giai', 'Kết quả luận giải');
  }

  // Chuẩn hoá payload — MỘT phép duy nhất cho cả hai đường (tool đưa / shell
  // tự suy), nên bản tự suy không bao giờ thiếu khối lá số hay lệch shape.
  function normalizeShare(o) {
    var kind = o.kind === 'image' ? 'image' : 'text';
    var blocks = Array.isArray(o.blocks) ? o.blocks.slice() : null;
    var text = o.text || null;
    // Lá số của CHÍNH lượt này: tool truyền thẳng (o.birth) hoặc lấy từ ngữ
    // cảnh tool đã set. CỐ Ý không đụng birthSnapshot()/localStorage — lá số
    // còn sót từ tool khác sẽ gắn nhầm chủ nhân cho bản chia sẻ.
    var bLine = shareBirthLines(o);
    if (bLine) {
      if (blocks) blocks.unshift({ header: T('js.shellui.la-so-dung-de-luan', 'Lá số dùng để luận'), text: bLine });
      else if (kind === 'text') text = bLine + '\n\n' + (text || '');
      else blocks = [{ header: T('js.shellui.la-so-dung-de-luan', 'Lá số dùng để luận'), text: bLine },
        { header: null, image: o.imageUrl || null, text: text }];
    }
    return {
      kind: kind,
      toolId: o.toolId || ACTIVE || 'app',
      title: String(o.title || T('js.shellui.ket-qua-luan-giai', 'Kết quả luận giải')).slice(0, 160),
      imageUrl: o.imageUrl || null,
      text: text,
      blocks: blocks,
      // `liveText:true` — xem chú thích ở `currentShare()`.
      liveText: !!o.liveText,
    };
  }

  function deriveShareable(host) {
    var text = domShareText(host);
    // Ngưỡng: dưới mức này thì khung mới có mỗi tiêu đề/spinner, chia sẻ ra là
    // một trang trống. Thà không có nút còn hơn phát một link rỗng.
    if (text.length < 60) return null;
    return normalizeShare({ kind: 'text', title: wsTitleText(), text: text });
  }

  // Chạy lại mỗi khi khung giữa đổi. Ba việc, theo đúng thứ tự:
  //   1. kết quả vừa BIẾN MẤT (hiện → ẩn) ⇒ vứt luôn payload tool đã đưa, nó
  //      thuộc về lượt trước — đây là chỗ vá lỗi "chia sẻ nhầm kết quả cũ";
  //   2. đang hiện ⇒ tự suy một payload dự phòng từ DOM;
  //   3. vẽ lại nút.
  function refreshWsShare() {
    var host = wsResultHost();
    if (!host) { renderShareBtn(); renderFbBtn(); return; } // trang chưa khai vùng kết quả → giữ lối cũ
    var vis = shownEl(host);
    if (_wsResVisible && !vis) shareable = null; // kết quả biến mất → payload lượt trước hết hiệu lực
    if (!_wsResVisible && vis) _shareMuted = false; // lượt chạy mới → mở lại lưới đỡ
    _wsResVisible = vis;
    autoShare = vis && !_shareMuted ? deriveShareable(host) : null;
    renderShareBtn();
    renderFbBtn();
    renderPdfBtn(vis);
    maybeAppendSrcNote(host);
    if (vis && currentShare()) scheduleReportSnapshot();
  }

  // ── LƯU BÁO CÁO cho trang Báo cáo (`/app/bao-cao`, 2026-09-28) ──
  // Henry: "báo cáo là những bản user đã bấm gen, kể cả xem trước lẫn đầy đủ;
  // bấm vào phải HIỆN RA báo cáo". Mỗi khi vùng kết quả có nội dung, shell chụp
  // ĐÚNG payload nút Chia sẻ (`currentShare()` — đã bỏ sẵn phần đang khoá
  // paywall) rồi POST /api/reports/snapshot. Server gộp theo (công cụ, lá số)
  // nên xem trước rồi mở khoá = cùng một dòng, lượt chụp sau ghi đè bản đầy đủ.
  // Chờ yên 6s sau lần đổi DOM cuối (luận giải stream hàng trăm lượt) và chỉ gửi
  // khi nội dung thật sự đổi. Không đăng nhập ⇒ không có Báo cáo ⇒ không gửi.
  var SNAP_DELAY = 6000, SNAP_TEXT_CAP = 110000, SNAP_BLOCK_CAP = 38;
  var _snapTimer = null, _snapSig = '';
  function scheduleReportSnapshot() {
    if (CHAT_HOME || !getToken()) return;
    clearTimeout(_snapTimer);
    _snapTimer = setTimeout(function () { _snapTimer = null; saveReportSnapshot(false); }, SNAP_DELAY);
  }
  function reportSnapshot() {
    var s = currentShare();
    if (!s) return null;
    var host = wsResultHost();
    var blocks;
    // Khối tool TỰ dựng (ảnh AI, bố cục riêng) thắng; còn lại đọc DOM với trần
    // lớn — bản Chia sẻ phẳng (`autoShare`) cắt ở 40.000 ký tự, không đủ cho
    // một bản luận giải đã mở khoá.
    if (s.blocks && s.blocks.length && !s.liveText) blocks = s.blocks.slice();
    else if (host && s.kind === 'text') {
      blocks = domShareBlocks(host, SNAP_TEXT_CAP, SNAP_BLOCK_CAP);
      var bl = shareBirthLines({});
      if (bl) blocks.unshift({ header: T('js.shellui.la-so-dung-de-luan', 'Lá số dùng để luận'), text: bl });
    } else blocks = [{ header: null, image: s.imageUrl || null, text: s.text || null }];
    blocks = blocks.map(function (b) { return { header: b.header || null, image: b.image || null, text: b.text || null }; })
      .filter(function (b) { return b.text || b.image; });
    if (!blocks.length) return null;
    var who = blocks.filter(function (b) { return b.header === 'Lá số dùng để luận'; })[0];
    var whoText = who && who.text ? String(who.text) : '';
    return {
      toolId: s.toolId || ACTIVE,
      toolLabel: wsTitleText(),
      title: s.title,
      subtitle: whoText ? whoText.split('\n')[0] : null,
      imageUrl: s.imageUrl || null,
      blocks: blocks,
      // Chủ thể = lá số đã dùng (cùng người ⇒ cùng dòng); công cụ không dùng
      // lá số thì theo PHIÊN, để mỗi lượt gieo quẻ/rút bài là một báo cáo riêng.
      subject: whoText ? { laso: whoText } : { phien: sessionId },
    };
  }
  function saveReportSnapshot(onLeave) {
    var p;
    try { p = reportSnapshot(); } catch (e) { console.error('[reportSnapshot]', e); return; }
    if (!p) return;
    var body = JSON.stringify(p);
    var sig = body.length + ':' + hashStr(body);
    if (sig === _snapSig) return;
    var send = function (tok) {
      if (!tok) return;
      _snapSig = sig;
      fetch('/api/reports/snapshot', {
        method: 'POST', keepalive: !!onLeave && body.length < 60000,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: body,
      }).then(function (r) { if (!r.ok) { _snapSig = ''; console.error('[reportSnapshot] save', r.status); } })
        .catch(function (e) { _snapSig = ''; console.error('[reportSnapshot] save', e); });
    };
    // Rời trang: không kịp chờ xoay token — dùng token hiện có (keepalive).
    if (onLeave) send(getToken());
    else freshToken().then(send).catch(function (e) { console.error('[reportSnapshot] token', e); });
  }
  function hashStr(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  // Đang chờ nhịp yên mà người dùng rời trang/ẩn tab ⇒ gửi ngay, đừng để mất.
  function flushReportSnapshot() {
    if (!_snapTimer) return;
    clearTimeout(_snapTimer); _snapTimer = null;
    saveReportSnapshot(true);
  }
  window.addEventListener('pagehide', flushReportSnapshot);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushReportSnapshot(); });
  // Điều hướng mềm (`shell-soft-nav.js`) thay #ws rồi mới bắn `tvmb:softnav` —
  // flush lúc đó là chụp nhầm trang MỚI. Chốt ngay lúc bấm link (pha capture,
  // chạy trước bộ chặn click của soft-nav), khi DOM còn là trang cũ.
  document.addEventListener('click', function (e) {
    if (_snapTimer && e.target && e.target.closest && e.target.closest('a[href]')) flushReportSnapshot();
  }, true);

  // Ghi nguồn/cổ pháp cuối kết quả — bám ĐÚNG cơ chế phát hiện "vùng kết quả"
  // vừa dùng cho Chia sẻ/PDF (`wsResultHost` + ngưỡng `currentShare()`), nên
  // KHÔNG tool nào phải tự khai gì thêm để có dòng này. Tool nào đã tự chèn
  // một khối `.tvmb-src-note` riêng (vd. bat-tu gọi thẳng `noteHtml()`, hoặc
  // day-con viết tay vào caveat tĩnh) thì bỏ qua — không chèn chồng lần hai.
  function maybeAppendSrcNote(host) {
    if (!host || !currentShare()) return; // chưa có gì đáng kể để nói "nguồn" cho nó (cùng ngưỡng Chia sẻ)
    if (host.querySelector('.tvmb-src-note')) return;
    ensureToolSourcesJs(function () {
      if (!host.isConnected || host.querySelector('.tvmb-src-note')) return; // đã chèn trong lúc đợi mạng, hoặc trang đã rời khỏi
      if (!window.ToolSources.line(ACTIVE)) return; // tool chưa có trong sổ nguồn → im lặng
      host.insertAdjacentHTML('beforeend', window.ToolSources.noteHtml(ACTIVE));
    });
  }
  function watchWsResult() {
    // 🪤 Bám `#ws` là SAI: `app.html` (tool Lá Số, `/app/la-so`) dùng
    // `<main class="ws">` KHÔNG có id — observer câm đúng trên tool đầu bảng
    // mà không có gì báo. Lấy gốc theo nhiều đường, cuối cùng là <body>.
    var ws = document.getElementById('ws') || document.querySelector('main.ws') || document.body;
    if (!ws || _wsResObs || typeof MutationObserver === 'undefined') { refreshWsShare(); return; }
    // Gộp nhịp: tool render kết quả bằng hàng trăm lượt đổi DOM liên tiếp;
    // đo lại sau mỗi lượt vừa tốn vừa bắt được trạng thái dựng dở.
    _wsResObs = new MutationObserver(function () {
      clearTimeout(_wsResTimer);
      _wsResTimer = setTimeout(refreshWsShare, 220);
    });
    _wsResObs.observe(ws, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    refreshWsShare();
  }

  // ── CỤM NÚT STICKY GÓC PHẢI DƯỚI ──────────────────────────────────────
  // Chia sẻ · Hỏi · Lưu PDF · Đăng Facebook trước đây nằm trong `.ws-top`,
  // một thanh CUỘN THEO trang — đọc xong một khối luận dài trên di động là
  // thanh đó đã trôi khỏi màn hình từ lâu, không ai bấm được nữa. Nay cả bốn
  // sống trong MỘT cụm `position:fixed` (`shell.css`), luôn ở đúng góc phải
  // dưới bất kể cuộn tới đâu — và KHÔNG phụ thuộc trang có khai `.ws-actions`
  // hay không (trước đây thiếu `.ws-actions` là nút Chia sẻ/PDF im lặng
  // không hiện gì cả). Neo theo `--rail-w` (`shell.css`), KHÔNG neo thẳng mép
  // viewport — nếu không cụm nút tràn đè lên cột rail trên desktop.
  //
  // Icon-only, tròn, cỡ đều (`shell.css` .ws-fab .btn) — chữ dồn hết vào
  // `data-tip`/`aria-label`, hiện thành tooltip qua module TOOLTIP DÙNG CHUNG
  // phía cuối file (node `.tip` ở body, không phải `::after` riêng của FAB
  // nữa). Mỗi hàm render CHỈ set 2 thuộc tính đó + innerHTML là SVG trơn
  // (không còn chữ + `margin-right` kèm theo trong chuỗi).
  function fabHost() {
    var host = document.getElementById('wsFab');
    if (host) return host;
    host = document.createElement('div');
    host.className = 'ws-fab'; host.id = 'wsFab';
    document.body.appendChild(host);
    return host;
  }

  // Nút MỚI của FAB phải vào TRƯỚC nút Hỏi, không phải `appendChild`.
  //
  // 🔴 VÌ SAO. `.ws-fab` neo theo `bottom` và xếp cột: mép DƯỚI đứng yên, khối
  // cao lên thì mép TRÊN dâng lên. Nút Hỏi có mặt từ lúc boot, còn Chia sẻ /
  // Facebook / PDF chỉ hiện khi đã có kết quả — `appendChild` đặt chúng BÊN
  // DƯỚI nút Hỏi nên nút Hỏi bị đẩy LÊN. Đo trên prod: khối 44px → 200px,
  // `prev [332,722,44,44] → cur [332,566,44,200]`, CLS 0,0049 ở /app/luan-giai.
  //
  // Và đây KHÔNG chỉ là chuyện điểm Lighthouse: cú nở xảy ra vài giây sau khi
  // người dùng bấm luận — quá xa cửa sổ 500ms của `hadRecentInput` — nên nó
  // tính vào CLS thật của MỌI lượt chạy tool, không riêng trang tự mở bản mẫu.
  //
  // Chèn trước nút Hỏi thì nút Hỏi nằm đáy và ĐỨNG YÊN, khối nở lên vùng trống
  // phía trên: nút mới xuất hiện ở chỗ trước đó không có gì ⇒ không cú nhảy nào.
  // Đây cũng là bố cục đúng hơn: thứ LUÔN có mặt thì ghim ở điểm neo cố định.
  function fabAdd(host, btn) {
    var ask = askBtnEl();
    // Trang không có nút Hỏi thì neo theo nút Zalo (cũng có mặt từ lúc boot,
    // nằm đáy cụm) — `appendChild` sẽ đặt nút mới DƯỚI nó và đẩy nó lên.
    var anchor = ask && ask.parentNode === host ? ask : document.getElementById('wsZaloBtn');
    if (anchor && anchor.parentNode === host) host.insertBefore(btn, anchor);
    else host.appendChild(btn);
  }

  // Cụm nút nổi trên MÀN HẸP đè lên nội dung đang đọc (lưới 12 cung, kết quả Nạp Âm — QC 16/12):
  // cuộn XUỐNG (đang đọc) ⇒ trượt khỏi mép phải; cuộn LÊN hoặc về đầu trang ⇒ hiện lại. Chỉ ≤900px
  // (cùng ngưỡng `shell.css` neo `right:14px`); desktop có cột rail riêng nên không đè gì.
  // `.ws-fab` cuộn trong `#ws` (không phải window) ⇒ nghe `scroll` ở pha capture trên `document`.
  // Chỉ đổi transform/opacity ⇒ không đổi rect của khối (CLS) — xem khối GIỮ CHỖ ở shell.css.
  var _fabTop = new WeakMap();
  document.addEventListener('scroll', function (e) {
    var t = e.target === document ? document.scrollingElement : e.target;
    if (!t || typeof t.scrollTop !== 'number' || !window.matchMedia('(max-width:900px)').matches) return;
    var top = t.scrollTop, prev = _fabTop.get(t) || 0, d = top - prev;
    if (Math.abs(d) < 8) return; // cuộn ngang (khung lưới) / rung nhẹ: bỏ qua
    _fabTop.set(t, top);
    var host = document.getElementById('wsFab'); if (!host) return;
    host.classList.toggle('fab-away', d > 0 && top > 120);
  }, true);

  // ── ZALO OA — "Hỏi thầy qua Zalo" ở góc phải dưới, MỌI trang shell ──────
  // Đo 7 ngày đến 2026-10-01: 85% người thật đáp vào `/app/*`, nơi chưa có
  // lối nào sang Zalo (QR chỉ nằm ở ô cuối trang SEO, `lib/seo/ask-box.ts`).
  // 83% dùng điện thoại — KHÔNG tự quét được màn hình mình ⇒ trên cảm ứng nút
  // là link mở thẳng app Zalo; chỉ máy tính (con trỏ chuột) mới có thẻ QR.
  // Nút đứng ĐÁY cụm, có mặt từ lúc boot ⇒ là điểm neo đứng yên (xem fabAdd).
  // 🪤 Thẻ nổi KHÔNG tự mở: bản đầu tự mở lúc tải trang và đè lên `#btnGo` của
  // form Xem Tuổi (Playwright đỏ 5 bài) — mà tự mở ở bất cứ lúc nào cũng đè được
  // nút Mở khoá của paywall trong vùng kết quả. Lời mời luôn-hiện trên máy tính
  // là thẻ tĩnh ở đáy sidebar (`#sbZalo`, renderSidebar), không đè lên gì cả.
  function zlDesktop() {
    return !!(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches);
  }
  function zlTrack(act) {
    try { track('cta_click', { tool_id: ACTIVE, slug: 'zalo_fab', meta: { act: act, desktop: zlDesktop(), in_zalo: /Zalo/i.test(navigator.userAgent || '') } }); } catch (e) { /* ignore */ }
  }
  function zaloCard(open) {
    var card = document.getElementById('wsZaloCard');
    if (!open) { if (card) card.classList.remove('on'); return; }
    if (!card) {
      // Dựng lười: ảnh QR chỉ tải khi thẻ thật sự mở.
      card = document.createElement('div');
      card.className = 'zl-card'; card.id = 'wsZaloCard';
      card.setAttribute('data-print-skip', '');
      card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', T('js.shell.hoi-thay-qua-zalo', 'Hỏi thầy qua Zalo'));
      card.innerHTML =
        ('<button type="button" class="zl-x" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
        '<div class="zl-h"><span class="zl-badge" aria-hidden="true">Zalo</span>' +
        T('js.shellui.hoi-thay-qua-zalo-quet-ma', '<div><b>Hỏi thầy qua Zalo</b><small>Quét mã bằng Zalo, nhắn câu hỏi — thầy trả lời ngay</small></div></div>') +
        ('<img class="zl-qr" src="/zalo-oa-qr.png" width="168" height="168" alt="' + T('js.shell.ma-qr-zalo-oa-tu-vi', 'Mã QR Zalo OA Tử Vi Minh Bảo') + '">') +
        '<a class="zl-go" href="' + ZALO_OA_URL + ('" target="_blank" rel="noopener">' + T('js.shellui.mo-zalo', 'Mở Zalo') + ' <b aria-hidden="true">→</b></a>');
      card.querySelector('.zl-x').addEventListener('click', function () { zaloCard(false); zlTrack('close'); });
      card.querySelector('.zl-go').addEventListener('click', function () { zlTrack('go'); });
      document.body.appendChild(card);
    }
    card.classList.add('on');
  }
  function renderZaloBtn() {
    // `/app` (chat-home): khung giữa trống, thẻ/nút nổi đè lên ô gõ + gợi ý —
    // ở đó chỉ dùng dòng `#railZalo` ngay trên ô gõ (renderRail).
    if (CHAT_HOME || document.getElementById('wsZaloBtn')) return;
    var host = fabHost();
    var a = document.createElement('a');
    a.className = 'btn fbtn-zl'; a.id = 'wsZaloBtn';
    a.href = ZALO_OA_URL; a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('data-tip', T('js.shell.hoi-thay-qua-zalo', 'Hỏi thầy qua Zalo')); a.setAttribute('aria-label', T('js.shell.hoi-thay-qua-zalo', 'Hỏi thầy qua Zalo'));
    a.innerHTML = '<span aria-hidden="true">Zalo</span>';
    a.addEventListener('click', function (ev) {
      if (!zlDesktop()) { zlTrack('open'); return; } // cảm ứng: để link mở app Zalo
      ev.preventDefault();
      var card = document.getElementById('wsZaloCard');
      var opening = !(card && card.classList.contains('on'));
      zaloCard(opening);
      zlTrack(opening ? 'qr' : 'close');
    });
    host.appendChild(a);
  }

  // ── LƯU PDF — cùng vòng đời với nút Chia sẻ ──────────────────────────
  // Trước đây đúng 3/33 tool có nút PDF, mỗi tool tự dựng một thanh riêng
  // trong nội dung + tự chép một khối @media print. Nay shell lo cả hai:
  // luật in nằm ở `shell.css`, nút nằm ở đây, và nó bám đúng mốc
  // `data-ws-result` sẵn có nên tool KHÔNG phải khai thêm gì.
  //
  // CỐ Ý dùng `window.print()` chứ không dựng PDF bằng thư viện: trình duyệt
  // đã cho chọn "Lưu thành PDF" ngay trong hộp thoại in, giữ được chữ thật
  // (chọn/tìm/copy được) và không thêm một byte JS nào. Bản dựng bằng canvas
  // chỉ ra ảnh, nặng hơn mà đọc kém hơn.
  function renderPdfBtn(visible) {
    var host = fabHost();
    var btn = document.getElementById('wsPdfBtn');
    if (!visible) { if (btn) btn.remove(); return; }
    if (btn) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn'; btn.id = 'wsPdfBtn';
    btn.setAttribute('data-tip', T('js.shellui.luu-pdf', 'Lưu PDF')); btn.setAttribute('aria-label', T('js.shellui.luu-pdf', 'Lưu PDF'));
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3v11m0 0 4-4m-4 4-4-4"/><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/></svg>';
    btn.addEventListener('click', printWorkspace);
    fabAdd(host, btn);
    ensureQrJs(function () {}); // nạp trước lặng lẽ — lúc bấm in thường đã sẵn
  }
  // Nạp `/tools-shared/qr.js` (window.QR) ĐỘNG, cùng lối `ensureToolSourcesJs`
  // ở trên — chỉ tool có nút "Lưu PDF" mới cần, không kéo vào mọi trang.
  function ensureQrJs(cb) {
    if (window.QR) { cb(); return; }
    var id = 'tvmb-qr-js';
    var s = document.getElementById(id);
    if (!s) {
      s = document.createElement('script');
      s.id = id; s.src = '/tools-shared/qr.js?v=1'; s.async = true;
      (document.head || document.documentElement).appendChild(s);
    }
    s.addEventListener('load', function () { if (window.QR) cb(); });
  }
  // ── TRÌNH DUYỆT NHÚNG TRONG APP (Zalo, Facebook/Messenger, Instagram…) ──
  // `window.print()` ở WKWebView (iOS) / WebView (Android) của app khác là
  // NO-OP IM LẶNG — không lỗi, không hộp thoại. Henry báo 2026-09-30: mở bản
  // luận giải từ link Zalo, bấm "Lưu PDF" không ra gì. Ở đó đi đường khác:
  // trang nào có bản PDF dựng ở SERVER (`Shell.setServerPdf`, hiện là Luận
  // Giải + Chu Trình qua report-delivery.js) thì mở file đó / gửi vào kênh
  // chat; còn lại chỉ bảo mở bằng Safari/Chrome — không giả vờ in.
  function isInAppBrowser() {
    var ua = navigator.userAgent || '';
    if (/Zalo|FBAN|FBAV|FB_IAB|FBIOS|Instagram|Line\/|TikTok|musical_ly|; wv\)/i.test(ua)) return true;
    // iOS: Safari, Chrome (CriOS), Firefox (FxiOS), Edge đều mang "Safari/";
    // WKWebView của app khác thì không. Web app đã thêm vào màn hình chính
    // (`navigator.standalone`) cũng thiếu token đó nhưng vẫn in được.
    return /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua) && !navigator.standalone;
  }
  function inAppName() {
    var ua = navigator.userAgent || '';
    if (/Zalo/i.test(ua)) return 'Zalo';
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
    if (/Instagram/i.test(ua)) return 'Instagram';
    return T('js.shellui.ung-dung-nay', 'ứng dụng này');
  }
  // {open(): Promise<{ok,url?,error?}>, toChat?(): Promise<{ok,error?}>, chatName?} | null
  var serverPdf = null;
  // Tài khoản tạo từ kênh chat (email bóng `<kênh>.<id>@chat.tuviminhbao.com`,
  // lib/channels/shadow-email.ts) ⇒ tên kênh để gửi PDF vào đó; còn lại null.
  function chatAccountName() {
    try {
      var u = window.Auth && Auth.getUser && Auth.getUser();
      var m = String((u && u.email) || '').toLowerCase().match(/^([a-z]+)[a-z0-9_-]*\.[^@]*@chat\.tuviminhbao\.com$/);
      return m ? ({ zalo: 'Zalo', messenger: 'Messenger', whatsapp: 'WhatsApp', telegram: 'Telegram' })[m[1]] || 'Zalo' : null;
    } catch (e) { return null; }
  }
  // Nguồn MẶC ĐỊNH cho mọi công cụ không tự khai `setServerPdf`: dựng PDF từ
  // bản chụp báo cáo (`reportSnapshot()`, cùng dữ liệu trang Báo cáo) qua
  // /api/reports/pdf. Cần phiên đăng nhập (kể cả phiên khách) — không có thì null.
  function snapshotPdfSource() {
    if (!getToken()) return null;
    var call = function (to) {
      var p = null;
      try { p = reportSnapshot(); } catch (e) { console.error('[reportSnapshot]', e); }
      if (!p) return Promise.resolve({ ok: false, error: T('js.shellui.ket-qua-nay-chua-co-noi', 'Kết quả này chưa có nội dung để lưu PDF.') });
      p.to = to;
      return freshToken().then(function (tok) {
        return fetch('/api/reports/pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
          body: JSON.stringify(p),
        }).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (d) {
            return { ok: res.ok && d.ok !== false, url: d.url, error: d.error };
          });
        });
      });
    };
    var chat = chatAccountName();
    return { open: function () { return call('open'); }, toChat: chat ? function () { return call('chat'); } : null, chatName: chat };
  }
  function inAppPdf() {
    try { track('pdf_download', { tool_id: ACTIVE, meta: { inapp: 1 } }); } catch (e) { /* ignore */ }
    var src = serverPdf || snapshotPdfSource();
    var wrap = document.createElement('div');
    wrap.className = 'sh-share-modal';
    wrap.innerHTML =
      '<div class="ssm-card">' +
        ('<button class="ssm-x" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
        ('<div class="ssm-t">' + T('js.shellui.luu-ban-pdf', 'Lưu bản PDF') + '</div>') +
        ('<div class="ssm-d">' + T('js.shellui.trinh-duyet-ben-trong', 'Trình duyệt bên trong') + ' ') + esc(inAppName()) + T('js.shellui.khong-in-luu-pdf-truc-tiep', ' không in/lưu PDF trực tiếp được') +
          (src ? T('js.shellui.chon-mot-cach-duoi-day', ' — chọn một cách dưới đây.') : T('js.shellui.sao-chep-link-mo-bang-safari', '. Sao chép link, mở bằng Safari hoặc Chrome rồi bấm Lưu PDF.')) + '</div>' +
        (src ? '<div class="ssm-acts">' +
          ('<button type="button" class="ssm-act pri" data-a="open">' + T('js.shellui.mo-file-pdf', 'Mở file PDF') + '</button>') +
          (src.toChat ? ('<button type="button" class="ssm-act" data-a="chat">' + T('js.shellui.gui-pdf-vao', 'Gửi PDF vào') + ' ') + esc(src.chatName || 'Zalo') + '</button>' : '') +
        '</div>' : '') +
        '<div class="ssm-note" hidden></div>' +
        '<div class="ssm-row"><input class="ssm-in" readonly value="' + esc(location.href) + ('"><button class="ssm-copy">' + T('js.shellui.sao-chep-link', 'Sao chép link') + '</button></div>') +
      '</div>';
    document.body.appendChild(wrap);
    var close = _escCloses(function () { wrap.remove(); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.querySelector('.ssm-x').addEventListener('click', close);
    var note = wrap.querySelector('.ssm-note');
    var say = function (msg) { note.textContent = msg; note.hidden = false; };
    wrap.querySelectorAll('.ssm-act').forEach(function (b) {
      b.addEventListener('click', function () {
        var isChat = b.getAttribute('data-a') === 'chat';
        var orig = b.textContent;
        b.disabled = true; b.textContent = isChat ? T('js.shellui.dang-gui', 'Đang gửi…') : T('js.shellui.dang-dung-pdf', 'Đang dựng PDF…');
        (isChat ? src.toChat() : src.open()).then(function (r) {
          b.disabled = false; b.textContent = orig;
          if (!r || !r.ok) { say((r && r.error) || T('js.shellui.chua-tao-duoc-pdf-thu-lai', 'Chưa tạo được PDF, thử lại sau ít phút.')); return; }
          if (isChat) { b.textContent = T('js.shellui.da-gui-mo', '✓ Đã gửi — mở ') + (src.chatName || 'Zalo') + T('js.shellui.de-xem', ' để xem'); b.disabled = true; return; }
          location.href = r.url; // điều hướng: webview iOS hiện thẳng file, Android tự tải về
        }, function () { b.disabled = false; b.textContent = orig; say(T('js.shellui.loi-mang-thu-lai-sau-it', 'Lỗi mạng, thử lại sau ít phút.')); });
      });
    });
    var inp = wrap.querySelector('.ssm-in');
    wrap.querySelector('.ssm-copy').addEventListener('click', function () {
      inp.select();
      var done = function () { wrap.querySelector('.ssm-copy').textContent = T('js.shellui.da-chep', 'Đã chép ✓'); };
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(done, function () { try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ } });
      else { try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ } }
    });
  }
  function printWorkspace() {
    if (isInAppBrowser()) { inAppPdf(); return; }
    try { track('pdf_download', { tool_id: ACTIVE }); } catch (e) { /* ignore */ }
    var isBook = ensurePrintBook();
    if (!isBook) ensurePrintHead(); // bìa sách đã tự mang tên+ngày sinh, khỏi lặp đầu trang cũ
    var host = wsResultHost();
    var done = false;
    var go = function () {
      if (done) return; done = true;
      ensurePrintFoot();
      window.print();
    };
    var pending = 1; // QR — luôn chờ, xem ensureQrJs bên dưới
    var release = function () { pending--; if (pending <= 0) go(); };
    ensureQrJs(release);
    // 🪤 2026-09-17: gate cũ `isBook &&` bỏ sót Xem Tuổi/Xem Tuổi Làm Ăn/Tương
    // Hợp — có `.lg-illus img` (9 khía cạnh minh hoạ, PR #830/#880) nhưng
    // KHÔNG có bìa sách (`ensurePrintBook()` false vì không có mục trong
    // `BOOK_QUOTES`) nên bị bỏ sót, ảnh vẫn `loading=lazy`, chưa từng được
    // yêu cầu tải ⇒ PDF ra khung trống (Henry báo qua bản mẫu xem-tuoi
    // thật). `forceEagerIllusImages` tự dò `.lg-illus img` trong DOM và
    // `cb()` ngay nếu không có — gọi VÔ ĐIỀU KIỆN cho mọi tool, không cần
    // (và không nên) tự đoán trước tool nào có ảnh ở tầng gọi.
    if (host) {
      pending++;
      forceEagerIllusImages(host, release);
    }
    // Trần cứng — mạng chậm/QR hoặc ảnh chưa kịp tải thì đừng giữ người dùng
    // chờ vô hạn. Tool không có ảnh thì `forceEagerIllusImages` trả `cb()`
    // gần như ngay lập tức (qua nhánh `pending`), trần dưới đây chỉ có tác
    // dụng với tool THẬT SỰ có ảnh đang tải — dùng chung một trần rộng cho
    // mọi tool thay vì đoán trước isBook.
    setTimeout(go, 2500);
  }
  // `loading="lazy"` trên ảnh phần 2 trở đi (xem `illusBannerHtml` ở các
  // trang tool) chỉ tải khi CUỘN TỚI — bấm "Lưu PDF" mà chưa từng cuộn qua
  // các phần sau thì ảnh CHƯA HỀ được yêu cầu tải, in ngay ra khung trống dù
  // ảnh gốc hoàn toàn tồn tại (Henry báo 2026-09-14: PDF thật có trang thiếu
  // ảnh). Gỡ `lazy` ngay trước khi in để trình duyệt tải NGAY bất kể có đang
  // hiện trên màn hình hay không, rồi CHỜ THẬT SỰ (không đoán mili giây) cho
  // tới khi tải xong hoặc lỗi mới gọi `cb`.
  // 🪤 2026-09-15: đợt đầu đổi sang `<picture><source media="print">` cho ảnh
  // minh hoạ — KHÔNG ăn thua. `<picture>` chọn nguồn NGAY LÚC chèn vào DOM
  // (lúc đó vẫn ở chế độ màn hình); `page.emulateMedia({media:'print'})` của
  // Playwright đổi SAU đó không kích hoạt lại thuật toán chọn nguồn — PDF vẫn
  // nhúng đúng ảnh màn hình cỡ lớn (đo lại: 42440KB → 42435KB, coi như không
  // đổi). Đổi hẳn sang tự SWAP `img.src` bằng JS ngay tại đây — chắc chắn với
  // cả Playwright (`page.pdf()`) lẫn khách thật bấm "Lưu PDF"/Ctrl+P, không
  // phụ thuộc thời điểm trình duyệt tự chọn nguồn. `data-print-src` do
  // `illusBannerHtml`-các-trang gắn sẵn (trỏ `<id>-print.webp`, nhỏ hơn hẳn —
  // xem `illus-match.js` `printUrl` + `scripts/gen-illus-print.mjs`).
  function forceEagerIllusImages(host, cb) {
    var imgs = Array.prototype.slice.call(host.querySelectorAll('.lg-illus img'));
    if (!imgs.length) { cb(); return; }
    var left = imgs.length;
    var settle = function () { left--; if (left <= 0) cb(); };
    var swapped = [];
    imgs.forEach(function (img) {
      if (img.dataset && img.dataset.printSrc && img.src !== img.dataset.printSrc) {
        img.dataset.screenSrc = img.src; // nhớ lại để phục hồi sau khi hộp thoại in đóng
        img.src = img.dataset.printSrc;
        swapped.push(img);
      }
      if (img.loading === 'lazy') img.loading = 'eager';
      if (img.complete) { settle(); return; }
      img.addEventListener('load', settle, { once: true });
      img.addEventListener('error', settle, { once: true }); // lỗi thì thôi — onerror riêng của ảnh đã tự gỡ khung, đừng giữ in mãi
    });
    // Trả lại ảnh cỡ lớn cho màn hình sau khi in xong — cùng mẫu
    // beforeprint/afterprint đã dùng cho `<details>` ở trên, không đụng cách
    // đó. Không fire được trong Playwright headless thì cũng vô hại (trang
    // đóng ngay sau khi chụp PDF, không cần phục hồi).
    if (swapped.length) {
      window.addEventListener('afterprint', function restore() {
        swapped.forEach(function (img) { if (img.dataset.screenSrc) img.src = img.dataset.screenSrc; });
      }, { once: true });
    }
  }
  // ── Bìa sách (6 tool có ảnh minh hoạ illus-match.js) ─────────────────
  // 2026-09-14: trước đây "Lưu PDF" chỉ in nguyên màn hình, không có bố cục.
  // Giờ 6 tool này có ảnh minh hoạ thật nên dựng thêm bìa + trang danh ngôn +
  // mục lục kiểu sách TRƯỚC nội dung — chỉ áp dụng đúng 6 id trong
  // `BOOK_QUOTES`, tool khác rơi về `ensurePrintHead()` cũ, không hồi quy
  // ~30 tool còn lại. Quote lấy từ chính văn cổ (Luận Ngữ/Mạnh Tử/Đạo Đức
  // Kinh/Tôn Tử Binh Pháp), không bịa.
  var BOOK_QUOTES = {
    'luan-giai': { vi: T('js.shellui.tan-ky-tam-gia-tri-ky', 'Tận kỳ tâm giả, tri kỳ tính dã; tri kỳ tính, tắc tri thiên hĩ.'), viet: T('js.shellui.nguoi-thau-tan-long-minh-thi', 'Người thấu tận lòng mình thì biết được tính mình; biết tính mình thì biết được lẽ trời.'), src: T('js.shellui.manh-tu-tan-tam-thuong', 'Mạnh Tử · Tận Tâm thượng') },
    'chu-trinh-cuoc-doi': { vi: T('js.shellui.tam-thap-nhi-lap-tu-thap', 'Tam thập nhi lập, tứ thập nhi bất hoặc, ngũ thập nhi tri thiên mệnh.'), viet: T('js.shellui.ba-muoi-tuoi-lap-than-bon', 'Ba mươi tuổi lập thân, bốn mươi tuổi hết nghi hoặc, năm mươi tuổi biết mệnh trời.'), src: T('js.shellui.khong-tu-luan-ngu-vi-chinh', 'Khổng Tử · Luận Ngữ, Vi Chính') },
    'van-han-nam': { vi: T('js.shellui.hoa-he-phuc-chi-so-y', 'Hoạ hề, phúc chi sở ỷ; phúc hề, hoạ chi sở phục.'), viet: T('js.shellui.trong-hoa-co-mam-phuc-trong', 'Trong hoạ có mầm phúc, trong phúc có mầm hoạ.'), src: T('js.shellui.lao-tu-dao-duc-kinh', 'Lão Tử · Đạo Đức Kinh') },
    'cong-so': { vi: T('js.shellui.tri-ky-tri-bi-bach-chien', 'Tri kỷ tri bỉ, bách chiến bất đãi.'), viet: T('js.shellui.biet-minh-biet-nguoi-tram-tran', 'Biết mình biết người, trăm trận không nguy.'), src: T('js.shellui.ton-tu-binh-phap', 'Tôn Tử · Binh Pháp') },
    'day-con': { vi: T('js.shellui.tinh-tuong-can-da-tap-tuong', 'Tính tương cận dã, tập tương viễn dã.'), viet: T('js.shellui.tinh-nguoi-von-gan-nhau-do', 'Tính người vốn gần nhau, do tập nhiễm mà xa nhau.'), src: T('js.shellui.khong-tu-luan-ngu-duong-hoa', 'Khổng Tử · Luận Ngữ, Dương Hoá') },
    'huong-nghiep-tre': { vi: T('js.shellui.tri-chi-gia-bat-nhu-hieu', 'Tri chi giả bất như hiếu chi giả; hiếu chi giả bất như lạc chi giả.'), viet: T('js.shellui.biet-ma-lam-khong-bang-thich', 'Biết mà làm không bằng thích mà làm; thích mà làm không bằng say mê mà làm.'), src: T('js.shellui.khong-tu-luan-ngu-ung-da', 'Khổng Tử · Luận Ngữ, Ung Dã') }
  };
  function toRomanUpper(n) {
    var map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    var out = '';
    for (var i = 0; i < map.length; i++) { while (n >= map[i][0]) { out += map[i][1]; n -= map[i][0]; } }
    return out || 'I';
  }
  // Mục lục đọc thẳng DOM đang hiện — dùng chung 1 hàm cho cả 3 dạng chương
  // đang có ở 6 tool (`.sec` của luận-giải/chu-trình/vận-hạn, `.cs-sec` của
  // công-sở, `.res-block` của dạy-con/hướng-nghiệp-trẻ), KHÔNG cần biết tool
  // nào dùng dạng nào — tự thử lần lượt, dạng nào có phần tử thì dùng dạng đó.
  // `shownEl` lọc đúng khối đang ẩn (chưa mở khoá/chưa tick), tránh mục lục
  // liệt kê chương không có trong bản in.
  function bookTocItems(host) {
    var items = [];
    host.querySelectorAll('.sec').forEach(function (sec) {
      var h = sec.querySelector('.sec-h h3');
      if (h && shownEl(sec)) items.push(h.textContent.trim());
    });
    if (!items.length) host.querySelectorAll('.cs-sec').forEach(function (sec) {
      var h = sec.querySelector('h3');
      if (h && shownEl(sec)) items.push(h.textContent.trim());
    });
    if (!items.length) host.querySelectorAll('.res-block').forEach(function (b) {
      var h = b.querySelector('.res-block-title');
      if (h && shownEl(b)) items.push(h.textContent.trim());
    });
    return items;
  }
  // Dựng bìa + trang danh ngôn + mục lục, chèn lên ĐẦU host. Trả `true` nếu
  // tool này có bật bìa sách (để `printWorkspace` biết bỏ qua đầu trang cũ).
  function ensurePrintBook() {
    var meta = BOOK_QUOTES[ACTIVE];
    var host = wsResultHost();
    if (!meta || !host) return false;
    host.classList.add('ws-book-mode');
    if (document.getElementById('wsBookCover')) return true; // đã dựng (bấm in lần 2)
    var sub = shareBirthLines({ birth: (ctx && ctx.birth) || null });
    var items = bookTocItems(host);
    var tocHtml = items.map(function (label, i) {
      return '<li><span class="wsb-toc-n">' + toRomanUpper(i + 1) + '</span><span class="wsb-toc-t">' + esc(label) + '</span><span class="wsb-toc-leader"></span></li>';
    }).join('');
    var wrap = document.createElement('div');
    wrap.id = 'wsBookCover';
    wrap.innerHTML =
      '<div class="wsb-cover">' +
        '<div class="wsb-spine"><svg viewBox="0 0 46 900" preserveAspectRatio="none">' +
          '<line x1="23" y1="120" x2="23" y2="780" stroke="rgba(249,244,235,.28)" stroke-width="1"/>' +
          '<line x1="12" y1="126" x2="34" y2="138" stroke="#F4EFE2" stroke-width="3" stroke-linecap="round"/>' +
          '<line x1="12" y1="330" x2="34" y2="342" stroke="#F4EFE2" stroke-width="3" stroke-linecap="round"/>' +
          '<line x1="12" y1="534" x2="34" y2="546" stroke="#F4EFE2" stroke-width="3" stroke-linecap="round"/>' +
          '<line x1="12" y1="738" x2="34" y2="750" stroke="#F4EFE2" stroke-width="3" stroke-linecap="round"/>' +
        '</svg></div>' +
        '<div class="wsb-label"><div class="wsb-label-in"><div class="wsb-label-t">' + esc(wsTitleText()) + '</div><img class="wsb-seal" src="/seal.webp" alt=""></div></div>' +
        (sub ? ('<div class="wsb-cover-cap">' + T('js.shellui.la-so-tron-doi', '<b>LÁ SỐ TRỌN ĐỜI</b>') + '<span>') + esc(sub) + '</span></div>' : '') +
        ('<div class="wsb-cover-foot"><div class="mk">✦</div>' + T('js.shellui.tu-vi-minh-bao-lbff', '<b>TỬ VI MINH BẢO</b>') + '<span>' + T('js.shellui.tuviminhbao-com', 'tuviminhbao.com') + '</span></div>') +
      '</div>' +
      '<div class="wsb-quote"><div class="wsb-quote-in">' +
        '<div class="wsb-qmark">“</div>' +
        '<div class="wsb-qtxt">' + esc(meta.vi) + '</div>' +
        '<div class="wsb-qviet">' + esc(meta.viet) + '</div>' +
        '<div class="wsb-qrule"></div>' +
        '<div class="wsb-qsrc">' + esc(meta.src) + '</div>' +
      '</div></div>' +
      (items.length ? (
        ('<div class="wsb-toc"><div class="wsb-toc-h">' + T('js.shellui.muc-luc', '<b>MỤC LỤC</b>') + '<h2>') + esc(wsTitleText()) + '</h2></div><div class="wsb-toc-rule"></div>' +
        '<ul class="wsb-toc-list">' + tocHtml + '</ul></div>'
      ) : '');
    host.insertBefore(wrap, host.firstChild);
    return true;
  }
  // Bản in không có `.ws-top` (đã ẩn) nên tự nó không nói được đây là kết quả
  // gì của ai. Dựng một khối CHỈ hiện lúc in, lấy đúng chữ đang có trên màn
  // hình + dòng lá số của chính lượt này — cùng nguồn với bản chia sẻ, nên hai
  // bản không nói khác nhau. Avatar là ẢNH ĐẠI DIỆN của chính tool (xem
  // `lib/media/tool-avatar-prompt.ts`), cùng nguồn với avatar trên `.ws-top`.
  function ensurePrintHead() {
    var host = wsResultHost();
    if (!host) return;
    var head = document.getElementById('wsPrintHead');
    if (!head) {
      head = document.createElement('div');
      head.className = 'ws-print-head'; head.id = 'wsPrintHead';
      host.insertBefore(head, host.firstChild);
    }
    var sub = shareBirthLines({ birth: (ctx && ctx.birth) || null });
    var avKey = (window.SHELL_INTRO && window.SHELL_INTRO.key) || ACTIVE;
    var avUrl = avKey ? Shell.avatarUrl(avKey) : '';
    head.innerHTML =
      (avUrl ? '<img class="ws-print-avatar" src="' + avUrl + '" alt="" onerror="this.remove()">' : '') +
      '<div class="ws-print-head-text"><b>' + esc(wsTitleText()) + '</b>' +
      (sub ? '<span>' + esc(sub) + '</span>' : '') +
      '<span>tuviminhbao.com</span></div>';
  }
  // Chân trang PDF: triện website + tên miền + ngày xuất bên trái, QR quét
  // về trang bên phải — cùng bố cục "triện + QR" đã dùng ở poster ảnh viral
  // (`poster.js`), giữ nhận diện nhất quán giữa ảnh chia sẻ và bản PDF.
  // Bìa sách (6 tool trong BOOK_QUOTES) dùng bản TRANG BÌA CUỐI riêng
  // (`ensurePrintBackCover`, seal+QR to bằng cả trang) thay cho thanh chân
  // trang mỏng này — tránh lặp seal+QR hai lần liền nhau ở cuối tài liệu.
  function ensurePrintFoot() {
    var host = wsResultHost();
    if (!host) return;
    if (host.classList.contains('ws-book-mode')) { ensurePrintBackCover(host); return; }
    var foot = document.getElementById('wsPrintFoot');
    if (!foot) {
      foot = document.createElement('div');
      foot.className = 'ws-print-foot'; foot.id = 'wsPrintFoot';
      host.appendChild(foot);
    }
    var d = new Date();
    var ngay = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
    foot.innerHTML =
      '<div class="ws-print-foot-l"><img src="/seal.webp" alt="" class="ws-print-seal">' +
      T('js.shellui.tu-vi-minh-bao-tuviminhbao-com-k389', '<div><b>Tử Vi Minh Bảo</b><span>紫微明寶 · tuviminhbao.com</span>') +
      T('js.shellui.in-ngay', '<span>In ngày ') + esc(ngay) + '</span></div></div>' +
      '<canvas class="ws-print-qr" id="wsPrintQrCv" width="120" height="120"></canvas>';
    var cv = document.getElementById('wsPrintQrCv');
    if (cv && window.QR) {
      var link = Shell.viralUrl('https://tuviminhbao.com/app', ACTIVE, { source: 'pdf', medium: 'print' });
      var cctx = cv.getContext('2d');
      cctx.clearRect(0, 0, 120, 120);
      window.QR.draw(cctx, link, 0, 0, 120);
    }
  }
  // Trang bìa cuối — khép lại quyển sách bằng đúng bộ nhận diện đã dùng ở bìa
  // trước (seal thật + QR thật), thay vì chỉ một thanh chân trang mỏng.
  function ensurePrintBackCover(host) {
    var back = document.getElementById('wsBookBack');
    if (!back) {
      back = document.createElement('div');
      back.id = 'wsBookBack';
      back.innerHTML =
        '<div class="wsb-back">' +
          '<img class="wsb-back-seal" src="/seal.webp" alt="">' +
          ('<div class="wsb-back-brand">' + T('js.shellui.tu-vi-minh-bao-lbff', '<b>TỬ VI MINH BẢO</b>') + '<span>紫微明寶</span></div>') +
          '<canvas class="wsb-back-qr" id="wsBookBackQrCv" width="140" height="140"></canvas>' +
          ('<div class="wsb-back-cap">' + T('js.shellui.quet-ma-de-quay-lai', 'Quét mã để quay lại') + '</div>') +
          '<div class="wsb-back-url">tuviminhbao.com</div>' +
        '</div>';
      host.appendChild(back);
    }
    var cv = document.getElementById('wsBookBackQrCv');
    if (cv && window.QR) {
      var link = Shell.viralUrl('https://tuviminhbao.com/app', ACTIVE, { source: 'pdf', medium: 'print' });
      var cctx = cv.getContext('2d');
      cctx.clearRect(0, 0, 140, 140);
      window.QR.draw(cctx, link, 0, 0, 140);
    }
  }

  // ── PDF phải MỞ HẾT phần "cơ sở tính toán" đang gấp lại ──────────────
  // Nhiều tool (Luận Giải · Dạy Con · Duyên Nợ Tiền Kiếp · Người Khác…) gói
  // phần deterministic (cách cục/điểm số/quy tắc — bằng chứng lá số đọc
  // đúng) trong <details> ĐÓNG mặc định để đỡ chiếm chỗ trên màn hình. Nhưng
  // <details> đóng thì trình duyệt KHÔNG render nội dung con dù `@media
  // print` có ép display:block — trình duyệt ẩn nó ở tầng khác `display`,
  // không cách nào ép bằng CSS. Người đọc bản PDF/bản in phải thấy TRỌN vẹn
  // cơ sở đó (đó chính là bằng chứng công cụ không bịa số) nên phải tự MỞ
  // bằng thuộc tính `open` ngay trước khi in, rồi trả lại đúng trạng thái cũ
  // sau khi hộp thoại in đóng — người dùng trên màn hình không mất thói quen
  // gấp/mở của họ. Đặt ở SHELL (không phải từng tool) vì đây là luật CHUNG,
  // và `beforeprint`/`afterprint` bắt được cả nút "Lưu PDF" lẫn Ctrl+P tay.
  var _pdfReopenedDetails = null;
  window.addEventListener('beforeprint', function () {
    _pdfReopenedDetails = [];
    document.querySelectorAll('details:not([open])').forEach(function (d) {
      d.open = true;
      _pdfReopenedDetails.push(d);
    });
  });
  window.addEventListener('afterprint', function () {
    if (!_pdfReopenedDetails) return;
    _pdfReopenedDetails.forEach(function (d) { d.open = false; });
    _pdfReopenedDetails = null;
  });

  // ══════════════════════════════════════════════════════════════════════
  // ORB TRÊN NÚT HỎI — lời mời, không phải đồ trang trí
  // ══════════════════════════════════════════════════════════════════════
  //
  // Đo trước khi làm: nút `✦ Hỏi` mang class `mobile-only`, tức trên desktop
  // KHÔNG tồn tại (rail vốn hiện sẵn ở cột phải). Nên đây là lời mời dành cho
  // MOBILE — chỗ rail nằm ngoài màn hình và người ta không biết là có nó.
  //
  // Ba luật, và luật thứ hai mới là phần đáng giá:
  //  1. Dùng LẠI orb của `ai-loading-steps.js` (#455/#457) — nó đã có 4 biến
  //     thể, keyframes và nhánh `prefers-reduced-motion`. Chép lại CSS đó vào
  //     `shell.css` là dựng bản thứ hai để rồi hai bản trôi khỏi nhau.
  //  2. CHỈ sáng khi có gì để hỏi (`ctx` đã set = tool ra kết quả) VÀ người
  //     dùng CHƯA mở rail lần nào trong phiên. Mở rồi là tắt hẳn. Sáng vĩnh
  //     viễn thì thành nhiễu — người ta học cách bỏ qua nó — và một animation
  //     chạy suốt trên mobile là ăn pin thật.
  //  3. Nạp module theo lối LƯỜI: `ai-loading-steps.js` mới có ở 24/33 trang.
  //     Thiếu nó thì nút giữ icon tĩnh, không vỡ gì.
  //
  // 🐞 Bug đã bắt: bản trước gán `el.style.display='inline-flex'` mỗi khi orb
  // BẬT — inline style thắng mọi rule trong stylesheet nên nó ĐÈ LUÔN
  // `.mobile-only{display:none}`, ép nút hiện ra cả trên desktop (rail đã
  // hiện sẵn ở đó, nút thành thừa). `.btn` vốn đã tự `display:inline-flex;
  // align-items:center` qua class nên hai dòng đó chưa từng cần — bỏ hẳn,
  // để đúng CSS lớp `.mobile-only` quyết định hiện/ẩn theo bề ngang màn hình.
  var ASK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">' +
    '<path d="M12 3.5c-4.7 0-8.5 3-8.5 6.8 0 2.1 1.15 4 3 5.3-.15 1-.65 2.1-1.5 3 1.4-.05 2.7-.55 3.7-1.35A11 11 0 0 0 12 17.1c4.7 0 8.5-3 8.5-6.8S16.7 3.5 12 3.5Z"/></svg>';
  var _railOpened = false, _orbOn = false;
  function ensureOrbJs(cb) {
    if (window.AiLoadingSteps && window.AiLoadingSteps.orbHtml) { cb(); return; }
    var id = 'tvmb-orb-js';
    var s = document.getElementById(id);
    if (!s) {
      s = document.createElement('script');
      s.id = id; s.src = '/tools-shared/ai-loading-steps.js?v=11'; s.async = true;
      (document.head || document.documentElement).appendChild(s);
    }
    s.addEventListener('load', function () {
      if (window.AiLoadingSteps && window.AiLoadingSteps.orbHtml) cb();
    });
  }
  // Nút "✦ Hỏi" mobile-only nằm cứng trong HTML của 51 trang, trong
  // `.ws-actions`. Nay `moveAskToFab()` (gọi lúc boot) DI CHUYỂN đúng node đó
  // (không nhân bản) sang cụm sticky — nên phải tìm ở CẢ hai chỗ: trước khi
  // dời (còn trong `.ws-actions`) và sau khi dời (đã trong `.ws-fab`).
  function askBtnEl() {
    var hosts = [document.getElementById('wsFab'), document.querySelector('.ws-actions')];
    for (var h = 0; h < hosts.length; h++) {
      var host = hosts[h]; if (!host) continue;
      var bs = host.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) {
        var oc = bs[i].getAttribute('onclick') || '';
        if (oc.indexOf('openRail') >= 0) return bs[i];
      }
    }
    return null;
  }
  function moveAskToFab() {
    var b = askBtnEl();
    var host = fabHost();
    if (b && b.parentNode !== host) host.appendChild(b);
    if (b) {
      // Icon-only đồng bộ với 3 nút kia — chữ "Hỏi" dồn vào tooltip.
      b.setAttribute('data-tip', T('js.shellui.hoi', 'Hỏi')); b.setAttribute('aria-label', T('js.shellui.hoi', 'Hỏi'));
      if (!_orbOn) b.innerHTML = ASK_ICON_SVG;
    }
  }
  function syncAskOrb() {
    var b = askBtnEl();
    if (!b) return;
    var want = !!ctx && !_railOpened;
    if (want === _orbOn) return;
    if (!want) { // tắt: về icon tĩnh, không để lại dấu vết
      b.innerHTML = ASK_ICON_SVG; _orbOn = false; return;
    }
    ensureOrbJs(function () {
      if (!ctx || _railOpened) return; // trạng thái đã đổi trong lúc chờ nạp
      var el = askBtnEl(); if (!el) return;
      el.innerHTML = window.AiLoadingSteps.orbHtml({ size: 18, variant: 'a' });
      _orbOn = true;
    });
  }

  function renderShareBtn() {
    var host = fabHost();
    var btn = document.getElementById('wsShareBtn');
    if (!currentShare()) { if (btn) btn.remove(); return; }
    loadRefCode(); // lúc boot có thể chưa đăng nhập; thử lại khi sắp có nút Chia sẻ
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn'; btn.id = 'wsShareBtn';
      btn.setAttribute('data-tip', T('js.shellui.chia-se', 'Chia sẻ')); btn.setAttribute('aria-label', T('js.shellui.chia-se', 'Chia sẻ'));
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/></svg>';
      btn.addEventListener('click', shareWorkspace);
      fabAdd(host, btn);
    }
  }
  // ── C3 — BÁO CHO NGƯỜI CHIA SẺ BIẾT, VÀ CHO HỌ ĐƯỜNG ẨN ─────────────────
  //
  // Henry chốt **auto opt-in**: mọi bản chia sẻ mặc định có mặt trong Thư viện
  // chung `/thu-vien`. Auto opt-in mà KHÔNG NÓI mới là phần không đỡ được —
  // nên dòng này BẮT BUỘC hiện mỗi lần tạo link.
  //
  // ⚠️ Đặt ở đây chứ KHÔNG đặt trong modal chia sẻ: trên máy cảm ứng
  // `shareLink` đi thẳng `navigator.share` và **modal không bao giờ mở**, tức
  // nút ẩn đặt trong đó là không với tới phần lớn người dùng.
  //
  // Chỉ dựng khi ĐÃ ĐĂNG NHẬP: endpoint PATCH đối chiếu `owner_user_id`, link
  // tạo lúc ẩn danh không ai sửa được nên hứa một nút bấm không ăn là hứa hụt.
  //
  // `optedOut` — server tự đặt `gallery_opt_out=true` lúc tạo (không phải cờ
  // client gửi) cho vài tool chia sẻ TOÀN VĂN nội dung đã trả tiền (xem
  // `GALLERY_OPT_OUT_TOOLS` ở `app/api/share-result/route.ts`) — bản đó KHÔNG
  // lên `/thu-vien`, nên báo "cũng hiện trong Thư viện chung" ở đây là NÓI SAI.
  function galleryNotice(shareId, optedOut) {
    try {
      if (optedOut) return;
      var host = document.querySelector('.ws-actions');
      if (!host || !getToken() || !shareId) return;
      var old = document.getElementById('shGalNote'); if (old) old.remove();
      var box = document.createElement('div');
      box.id = 'shGalNote';
      box.className = 'sh-gal-note';
      box.innerHTML = T('js.shellui.da-tao-link-ban-nay-cung', '<span>Đã tạo link · bản này cũng hiện trong ') +
        ('<a href="/thu-vien" target="_blank" rel="noopener">' + T('js.shellui.thu-vien-chung', 'Thư viện chung') + '</a></span>') +
        ('<button type="button">' + T('js.shellui.an-di', 'Ẩn đi') + '</button>');
      host.parentNode.insertBefore(box, host.nextSibling);
      var btn = box.querySelector('button');
      btn.addEventListener('click', function () {
        btn.disabled = true; btn.textContent = T('js.shellui.dang-an', 'Đang ẩn…');
        fetch('/api/share-result', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getToken() },
          body: JSON.stringify({ id: shareId, galleryOptOut: true }),
        })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (j && j.gallery_opt_out) {
              box.innerHTML = T('js.shellui.da-an-khoi-thu-vien-chung', '<span>✓ Đã ẩn khỏi Thư viện chung. Link vẫn dùng được như thường.</span>');
            } else { btn.disabled = false; btn.textContent = T('js.shellui.thu-lai', 'Thử lại'); }
          })
          .catch(function () { btn.disabled = false; btn.textContent = T('js.shellui.thu-lai', 'Thử lại'); });
      });
      // 🪤 KHÔNG tự dọn theo hẹn giờ. Bản đầu xoá sau 30 giây, nhưng trên
      // desktop `openShareModal` phủ kín trang NGAY SAU đó — ai ngồi trong modal
      // quá 30 giây thì dòng báo đã biến mất trước khi họ nhìn thấy nó, tức
      // auto opt-in lại thành im lặng. Để nó ở lại tới khi người dùng tự xử lý
      // hoặc tạo link mới (lượt sau `old.remove()` ở trên dọn giúp).
    } catch (e) { /* lời báo hỏng KHÔNG được chặn lượt chia sẻ */ }
  }

  // Dựng link chia sẻ cho lượt kết quả HIỆN TẠI — dùng CHUNG cho nút Chia sẻ
  // và nút Đăng Facebook, cả hai đều cần đúng một bước này trước khi mở kênh
  // phát tán. Viết hai lần thì hai bản `fetch` sớm muộn trôi khỏi nhau.
  function fetchShareUrl(btnEl, cb) {
    if (!currentShare()) return;
    if (btnEl) btnEl.disabled = true;
    var s = currentShare();
    var reEnable = function () { if (btnEl) btnEl.disabled = false; };
    // Gửi kèm token: server ghi shared_results.owner_user_id → panel Vòng Lặp
    // Viral đếm được SỐ NGƯỜI chia sẻ (mẫu số của K-factor), không chỉ số link.
    var headers = { 'Content-Type': 'application/json' };
    var tk0 = getToken(); if (tk0) headers['Authorization'] = 'Bearer ' + tk0;
    fetch('/api/share-result', {
      method: 'POST', headers: headers,
      body: JSON.stringify({ toolId: s.toolId, kind: s.kind, title: s.title, imageUrl: s.imageUrl, text: s.text, blocks: s.blocks }),
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        reEnable();
        if (!j || !j.url) { alert(T('js.shellui.khong-tao-duoc-link-chia-se', 'Không tạo được link chia sẻ, thử lại sau.')); return; }
        cb(withViralParams(location.origin + j.url, s.toolId), s, j.id, !!j.galleryOptOut);
      })
      .catch(function () { reEnable(); alert(T('js.shellui.loi-mang-khi-tao-link-chia', 'Lỗi mạng khi tạo link chia sẻ.')); });
  }
  function shareWorkspace() {
    var btn = document.getElementById('wsShareBtn');
    fetchShareUrl(btn, function (url, s, shareId, galleryOptOut) {
      var onMedium = function (m) { track('share', { tool_id: s.toolId, meta: { medium: m, kind: 'workspace', with_ref: !!_refCode } }); };
      var shareTxt = T('js.shellui.xem-ket-qua-nay-tren-tu', 'Xem kết quả này trên Tử Vi Minh Bảo:');
      var modalOpts = { title: T('js.shellui.chia-se-w5yz', 'Chia sẻ ') + s.title, desc: T('js.shellui.ai-co-link-deu-xem-duoc-ybjz', 'Ai có link đều xem được kết quả này.'), shareText: shareTxt + ' ' };
      // LUÔN share dạng LINK (giống hệt shareSession ở rail) — KHÔNG share
      // file ảnh thô qua Web Share API level 2: nhiều app nhận file (Messenger,
      // Zalo…) BỎ LUÔN url đi kèm, người nhận chỉ thấy ảnh, không bấm vào đâu
      // được. Ảnh vẫn hiện đẹp nhờ OG:image khi link được unfurl.
      shareLink(url, { title: s.title + T('js.shellui.tu-vi-minh-bao', ' — Tử Vi Minh Bảo'), text: shareTxt, url: url }, modalOpts, onMedium);
      galleryNotice(shareId, galleryOptOut);
    });
  }

  // ── ĐĂNG FACEBOOK — đi thẳng vào hộp thoại chia sẻ của Facebook ─────
  // Trước đây Facebook chỉ là MỘT trong 4 lựa chọn nằm trong modal "Chia sẻ"
  // (openShareModal). Henry muốn một nút riêng, luôn thấy, để bấm PHÁT là
  // ra ngay hộp thoại đăng — bớt một lượt bấm cho đúng kênh nhiều người dùng
  // nhất. Cùng link, cùng cơ chế `sharer.php` đã dùng trong modal, chỉ khác
  // là bỏ qua bước chọn kênh.
  function renderFbBtn() {
    var host = fabHost();
    var btn = document.getElementById('wsFbBtn');
    if (!currentShare()) { if (btn) btn.remove(); return; }
    if (btn) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn fbtn-fb'; btn.id = 'wsFbBtn';
    btn.setAttribute('data-tip', T('js.shellui.dang-facebook', 'Đăng Facebook')); btn.setAttribute('aria-label', T('js.shellui.dang-facebook', 'Đăng Facebook'));
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22 12.06C22 6.53 17.52 2.04 12 2.04S2 6.53 2 12.06c0 5 3.66 9.13 8.44 9.88v-6.99H7.9v-2.89h2.54V9.85c0-2.5 1.49-3.9 3.77-3.9 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.89h-2.33v6.99c4.78-.75 8.44-4.88 8.44-9.88z"/></svg>';
    btn.addEventListener('click', postFacebook);
    fabAdd(host, btn);
  }
  function postFacebook() {
    var btn = document.getElementById('wsFbBtn');
    fetchShareUrl(btn, function (url, s) {
      track('share', { tool_id: s.toolId, meta: { medium: 'facebook', kind: 'workspace', with_ref: !!_refCode } });
      window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url), '_blank', 'noopener');
    });
  }

  // ── Đến từ link chia sẻ (?fromshare=<id>) ──
  // Người nhận đọc /luan-duong/<id> (CHỈ XEM) rồi bấm "Hỏi Thầy" → về
  // /app/<tool>?fromshare=<id>. Henry 2026-09-28: TRƯỚC ĐÂY ta nạp lại lá số +
  // hỏi đáp của NGƯỜI CHIA SẺ (và ghi đè cả `app_birth` của người nhận) ⇒ người
  // nhận hỏi tiếp trên lá số của người khác, thầy luận "không đúng gì cả". Nay:
  // chỉ giữ đúng thầy + cờ đo phễu, mở PHIÊN MỚI; boot báo rõ lá số vừa xem là
  // của người chia sẻ và xin ngày giờ sinh của chính người nhận (notifyFromShare).
  // Trả true nếu đã tiếp quản (boot dừng, trang sắp reload).
  var _fromshareId = null, _convFired = false;
  function consumeFromShare() {
    var m = (location.search.match(/[?&]fromshare=([A-Za-z0-9]{6,16})\b/) || [])[1];
    if (!m) return false;
    var toClean = function (thayId) {
      var s = location.search.replace(/([?&])fromshare=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\?&/, '?').replace(/&&/g, '&');
      // Màn chat trang chủ (/app): `?thay=` là luồng có sẵn của app-chat.html —
      // thầy vào thẳng, tự giới thiệu rồi XIN NGÀY SINH (Shell.meetThay).
      if (CHAT_HOME && thayId && !/[?&]thay=/.test(s)) s += (s.indexOf('?') >= 0 ? '&' : '?') + 'thay=' + encodeURIComponent(thayId);
      location.replace(location.pathname + s);
    };
    fetch('/api/share-session?id=' + encodeURIComponent(m))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.id) { toClean(); return; } // hỏng/gỡ → bỏ param, boot thường
        var thayId = (j.thay && j.thay.id) || '';
        try {
          if (thayId) localStorage.setItem('tvc_author_v1', thayId); // tiếp nối đúng thầy
          sessionStorage.setItem('app_fromshare_id', m);
          // Lá số đang nhớ TRÙNG lá số người chia sẻ = vết của luồng cũ (từng ghi
          // đè `app_birth` người nhận) → gỡ, để người nhận nhập ngày giờ sinh của mình.
          if (sameBirth(birthSnapshot(), normBirth(j.restore && j.restore.birth))) localStorage.removeItem('app_birth');
        } catch (e) { /* ignore */ }
        toClean(thayId);
      })
      .catch(function () { toClean(); });
    return true;
  }
  function sameBirth(a, b) {
    if (!a || !b || !a.ngay || !b.ngay) return false;
    return ['ngay', 'thang', 'nam', 'gioitinh', 'gioHour', 'gioIdx'].every(function (k) { return a[k] == null || b[k] == null || String(a[k]) === String(b[k]); }) &&
      a.thang === b.thang && a.nam === b.nam && a.gioitinh === b.gioitinh;
  }
  // Câu báo đầu rail cho người đến từ link chia sẻ — đứng TRƯỚC các câu hỏi
  // ngày giờ sinh mà trang tự vẽ vào #chat ngay sau boot.
  // Màn chat trang chủ (CHAT_HOME) không dùng hàm này: câu báo đi kèm lời chào
  // trong introThay() (joinThay dọn #chat trước khi thầy chào).
  var FROMSHARE_NOTE = T('js.shellui.la-so-con-vua-xem-la', '<b>Lá số con vừa xem là của người đã chia sẻ link, không phải của con.</b>');
  function notifyFromShare() {
    var chat = document.getElementById('chat');
    if (!chat) return;
    var el = document.createElement('div');
    el.className = 'msg a';
    el.innerHTML = '<img class="msg-ava" src="' + authorAva() + '" alt="">' +
      '<div class="msg-body"><p>' + FROMSHARE_NOTE + '<br>' +
      T('js.shellui.muon-thay-luan-cho-chinh-con', 'Muốn thầy luận cho chính con thì cho thầy xin ngày giờ sinh của con — thầy mở một phiên mới riêng cho con.</p></div>');
    chat.appendChild(el);
  }
  // Beacon đo phễu: người nhận nối phiên và hỏi thật lần đầu → +1 signup_count.
  function trackConvert(id) {
    try {
      var body = JSON.stringify({ id: id, kind: 'signup' });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/share-session/track', new Blob([body], { type: 'application/json' }));
      else fetch('/api/share-session/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
    } catch (e) { /* ignore */ }
  }

  // ══════════════════════════════════════════════════════════════
  // CONVERT TRONG RAIL — đếm bằng CÂU, mời bằng LÁ SỐ
  // ══════════════════════════════════════════════════════════════
  //
  // Bối cảnh (đo prod 2026-07-30): người dùng an sao xong (miễn phí) là qua rail
  // hỏi ngay — đó là khoảnh khắc quan tâm cao nhất trong cả phễu. Trước đây rail
  // KHÔNG nói gì về số lượt còn lại, rồi đến lúc cạn thì bật một modal đòi tiền.
  // Tức là bán đúng vào lúc người ta vừa mới bắt đầu tin.
  //
  // Bốn thay đổi, không cái nào cần thêm lượt LLM:
  //   1. Đồng hồ tính bằng CÂU, không bằng Lượng ("còn 12 câu hỏi").
  //   2. (Đã gỡ 2026-09-28) Thẻ mời báo cáo sau câu thứ 3 — thay bằng mời thầy
  //      đúng chuyên môn vào chat (`pickGuests`, hàng "Nghe thêm môn khác").
  //   3. Tường hết-lượt liệt kê CỤ THỂ mục chưa đọc trong 24 mục.
  //   4. Câu chữ nói bằng lá số, không bằng tiền.

  // 13 mục của Luận Giải Tử Vi (tổng quan + 12 cung) — KHỚP `TONG_PHAN`/`QUERIES`
  // trong app-luan-giai.html. Dùng để nói CỤ THỂ người ta đang bỏ lỡ cái gì;
  // "nạp Lượng để xem thêm" thì không ai biết thêm là thêm gì.
  // 🔴 Trước đây mảng này có 24 mục (gồm cả "Tổng quan đại vận" + Đại Vận 1-9 +
  // "Tiểu Vận năm nay") vì Luận Giải khi đó luận trọn 24 phần. Từ lúc tách tool
  // "Chu Trình Cuộc Đời" (đại vận + tiểu vận, xem app-chu-trinh-cuoc-doi.html),
  // Luận Giải chỉ còn 13 mục — mảng KHÔNG được liệt thêm 11 mục đã dời đi, nếu
  // không CTA ở đây ("Xem trọn N mục") sẽ hứa nội dung mà /app/luan-giai không
  // còn có.
  var LG_PHAN = [
    'Tổng Quan Lá Số',
    'Cung Mệnh', 'Cung Phụ Mẫu', 'Cung Phúc Đức', 'Cung Điền Trạch',
    'Cung Quan Lộc', 'Cung Nô Bộc', 'Cung Thiên Di', 'Cung Tật Ách',
    'Cung Tài Bạch', 'Cung Tử Tức', 'Cung Phu Thê', 'Cung Huynh Đệ',
  ];

  // Chủ đề câu hỏi → cung. Tra bằng TỪ KHOÁ, deterministic, 0 đồng — cố ý không
  // nhờ LLM phân loại: thêm một lượt model cho mỗi câu hỏi là chi phí thật, mà
  // thứ cần chỉ là gọi đúng tên một cung.
  var TOPIC_CUNG = [
    { cung: 'Cung Tài Bạch', kw: ['tiền', 'tài chính', 'giàu', 'lương', 'thu nhập', 'đầu tư', 'nợ', 'lỗ', 'lãi', 'buôn', 'kinh doanh'] },
    { cung: 'Cung Quan Lộc', kw: ['công việc', 'sự nghiệp', 'nghề', 'thăng tiến', 'chức', 'công danh', 'thi', 'việc làm', 'sếp', 'nghỉ việc'] },
    { cung: 'Cung Phu Thê', kw: ['vợ', 'chồng', 'hôn nhân', 'kết hôn', 'cưới', 'yêu', 'người ấy', 'tình duyên', 'ly hôn', 'bạn gái', 'bạn trai'] },
    { cung: 'Cung Tử Tức', kw: ['con', 'con cái', 'sinh con', 'thai', 'hiếm muộn'] },
    { cung: 'Cung Tật Ách', kw: ['bệnh', 'sức khỏe', 'tai nạn', 'mổ', 'ốm', 'thương tích'] },
    { cung: 'Cung Phụ Mẫu', kw: ['cha', 'mẹ', 'bố', 'ba mẹ', 'phụ mẫu', 'song thân'] },
    { cung: 'Cung Điền Trạch', kw: ['nhà', 'đất', 'bất động sản', 'mua nhà', 'xây nhà', 'chung cư'] },
    { cung: 'Cung Thiên Di', kw: ['nước ngoài', 'xuất ngoại', 'đi xa', 'di cư', 'chuyển chỗ', 'du học', 'định cư'] },
    { cung: 'Cung Nô Bộc', kw: ['bạn bè', 'đồng nghiệp', 'cấp dưới', 'nhân viên', 'đối tác'] },
    { cung: 'Cung Huynh Đệ', kw: ['anh', 'chị', 'em ruột', 'huynh đệ', 'anh em'] },
    { cung: 'Cung Phúc Đức', kw: ['phúc', 'tâm linh', 'bình an', 'tổ tiên', 'nghiệp'] },
    { cung: 'Cung Mệnh', kw: ['tính cách', 'bản thân', 'con người tôi', 'mệnh của tôi', 'tôi là người'] },
  ];
  function detectCung(txt) {
    var s = String(txt || '').toLowerCase();
    for (var i = 0; i < TOPIC_CUNG.length; i++) {
      var e = TOPIC_CUNG[i];
      for (var j = 0; j < e.kw.length; j++) if (s.indexOf(e.kw[j]) >= 0) return e.cung;
    }
    return null;
  }

  // Trạng thái ví cho rail. `price` để null nghĩa là CHƯA BIẾT giá → đồng hồ im
  // lặng thay vì đoán. Đoán giá rồi hiện sai số câu là nói sai với người dùng
  // ngay trên thứ họ dùng để quyết định.
  var _rc = { balance: null, price: null, freeTurns: 0, lasoPrice: null, usdPerCredit: null, loaded: false,
              anon: false, anonLeft: null, anonCap: 0 };

  // anon_id do track.js sinh (localStorage 'tvmb_anon'). Chỉ để đếm lượt DÙNG
  // THỬ cho khách chưa đăng nhập — KHÔNG phải danh tính, xoá localStorage là có
  // mã mới. Chống lạm dụng thật nằm ở trần theo IP/ngày + trần toàn hệ thống
  // phía server.
  function anonId() {
    try { return localStorage.getItem('tvmb_anon') || ''; } catch (e) { return ''; }
  }

  function railTurnsLeft() {
    // Khách chưa đăng nhập: đếm lượt DÙNG THỬ, không liên quan tới ví.
    if (_rc.anon) return _rc.anonLeft;
    if (_rc.price == null || _rc.balance == null) return null;
    if (_rc.price <= 0) return Infinity;
    return _rc.freeTurns + Math.floor(_rc.balance / _rc.price);
  }

  async function loadRailStatus() {
    // Token phải còn HẠN, không chỉ tồn tại: gửi token hết hạn thì server đọc
    // thành khách vô danh và đồng hồ hiện "Đã hết câu dùng thử · Đăng ký nhận
    // thêm" cho đúng một người đang đăng nhập — cùng lớp lỗi với rail đòi đăng
    // nhập, chỉ khác bề mặt.
    var token = await freshToken();
    // Chưa có token NHƯNG Auth đang khôi phục phiên ⇒ CHƯA BIẾT người này là ai.
    // Hỏi ví lúc này là nhận về trạng thái khách vô danh. Thà im lặng vài giây —
    // vòng theo dõi phiên ở cuối file sẽ gọi lại ngay khi biết chắc.
    if (!token && window.Auth && Auth.isRestoring && Auth.isRestoring()) return;
    // `anon` gửi CẢ khi có token: phiên ẩn danh (guest checkout) ví rỗng vẫn
    // đếm câu dùng thử theo anon_id — xem handleRailStatus.
    var url = '/api/payment?action=rail-status&anon=' + encodeURIComponent(anonId());
    var opts = token ? { headers: { Authorization: 'Bearer ' + token } } : {};
    fetch(url, opts)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        if (d.anon) {
          _rc.anon = true;
          _rc.anonLeft = typeof d.anonTrialLeft === 'number' ? d.anonTrialLeft : null;
          _rc.anonCap = d.anonTrialCap || 0;
          _rc.lasoPrice = typeof d.lasoPrice === 'number' ? d.lasoPrice : null;
          _rc.usdPerCredit = typeof d.usdPerCredit === 'number' && d.usdPerCredit > 0 ? d.usdPerCredit : null;
          _rc.loaded = true;
          renderRailMeter();
          return;
        }
        _rc.anon = false;
        _rc.balance = typeof d.balance === 'number' ? d.balance : null;
        _rc.price = typeof d.railPrice === 'number' ? d.railPrice : null;
        _rc.lasoPrice = typeof d.lasoPrice === 'number' ? d.lasoPrice : null;
        _rc.freeTurns = d.freeTurns || 0;
        _rc.usdPerCredit = typeof d.usdPerCredit === 'number' && d.usdPerCredit > 0 ? d.usdPerCredit : null;
        _rc.loaded = true;
        renderRailMeter();
        paintSidebarBalance();
      })
      .catch(function () { /* đồng hồ chỉ là trợ giúp — hỏng thì im lặng, không chặn hỏi */ });
  }

  // Đồng hồ đếm CÂU. "Còn 24 Lượng" là con số trừu tượng — không ai biết nhiều
  // hay ít. "Còn 12 câu hỏi" thì biết ngay.
  function renderRailMeter() {
    var el = document.getElementById('railMeter');
    if (!el) return;
    var n = railTurnsLeft();
    if (!ctx || n === null || n === Infinity) { el.style.display = 'none'; el.innerHTML = ''; return; }
    el.style.display = '';
    var cls = n === 0 ? ' out' : (n <= 3 ? ' low' : '');
    var txt, act = '';
    if (_rc.anon) {
      // Khách chưa đăng nhập: nói rõ đây là lượt DÙNG THỬ, và lối đi tiếp là
      // ĐĂNG KÝ (kèm con số cụ thể) chứ không phải nạp tiền — người chưa từng
      // dùng thì mời nạp tiền là mời quá sớm.
      txt = n === 0 ? T('js.shellui.can-dang-nhap-de-hoi-thay', 'Cần đăng nhập để hỏi Thầy') : T('js.shellui.dung-thu-con', 'Dùng thử: còn <b>') + n + T('js.shellui.cau', '</b> câu');
      act = ('<a class="rm-a" href="#" data-act="anon-signup">' + T('js.shellui.dang-nhap-de-hoi', 'Đăng nhập để hỏi') + '</a>');
    } else if (n === 0) {
      txt = T('js.shellui.da-dung-het-luot-hoi', 'Đã dùng hết lượt hỏi');
      act = ('<a class="rm-a" href="/topup.html">' + T('js.shellui.nap-them', 'Nạp thêm') + '</a>');
    } else if (_rc.freeTurns > 0) {
      txt = T('js.shellui.con', 'Còn <b>') + n + (T('js.shellui.cau-hoi-48ar', '</b> câu hỏi') + ' <span class="rm-sub">(') + _rc.freeTurns + T('js.shellui.luot-tang', ' lượt tặng)</span>');
      if (n <= 3) act = ('<a class="rm-a" href="/topup.html">' + T('js.shellui.nap-them', 'Nạp thêm') + '</a>');
    } else {
      txt = T('js.shellui.con', 'Còn <b>') + n + T('js.shellui.cau-hoi-48ar', '</b> câu hỏi');
      if (n <= 3) act = ('<a class="rm-a" href="/topup.html">' + T('js.shellui.nap-them', 'Nạp thêm') + '</a>');
    }
    el.className = 'rail-meter' + cls;
    el.innerHTML = '<span class="rm-t">' + txt + '</span>' + act;
    var su = el.querySelector('[data-act="anon-signup"]');
    if (su) su.addEventListener('click', function (ev) { ev.preventDefault(); openAnonSignupModal(); });
    paintReportBar();
  }

  // ── THANH TRẠNG THÁI BÁO CÁO (phễu chuyển đổi bước 3, 2026-09-27) ──
  // Dính đầu khung chat, cho người ta luôn biết "mình đang có gì, còn gì chưa
  // mở" mà không cần popup. Ba trạng thái:
  //  · locked   — có lá số, chưa ở trang báo cáo: "Luận Giải N mục" + giá,
  //               bấm sang /app/luan-giai. Chưa biết giá thì ẨN (không hứa).
  //  · building — trang báo cáo đang viết: "Đang viết k/N phần…".
  //  · ready    — viết xong: "Báo cáo đã sẵn sàng", bấm mở khung kết quả.
  // building/ready đến từ sự kiện `tvmb:report` do tools-shared/report-delivery.js
  // phát (MỘT nguồn trạng thái với thẻ "Báo cáo đã sẵn sàng" trong trang).
  // Không có API nào cho chat biết khách đã mua Luận Giải của lá số này hay
  // chưa (quyền nằm ở portrait_cache theo lá số) — nên ngoài trang báo cáo
  // chỉ có trạng thái locked; đừng đoán "đã mua".
  var _rep = null; // { state: 'building'|'ready', done, total }
  window.addEventListener('tvmb:report', function (e) {
    var d = e && e.detail; if (!d || !d.state) return;
    _rep = { state: d.state, done: d.done || 0, total: d.total || 0 };
    paintReportBar();
  });
  function paintReportBar() {
    var el = document.getElementById('railReport');
    if (!el) return;
    var html = '', go = null;
    if (_rep && _rep.state === 'building') {
      html = ('<span class="rr-ic rr-spin"></span><span class="rr-t">' + T('js.shellui.dang-viet-bao-cao', '<b>Đang viết báo cáo…</b>') + '<span>') +
        _rep.done + ' / ' + _rep.total + T('js.shellui.phan-da-xong', ' phần đã xong</span></span>');
      go = openArtPanel;
    } else if (_rep && _rep.state === 'ready') {
      html = '<span class="rr-ic rr-ok">' + svg('check') + ('</span><span class="rr-t">' + T('js.shellui.bao-cao-da-san-sang', '<b>Báo cáo đã sẵn sàng</b>') + '<span>') +
        esc(wsTitleText()) + ' · ' + _rep.total + (' ' + T('js.shellui.phan', 'phần') + '</span></span><span class="rr-go">' + T('js.shellui.xem', 'Xem →') + '</span>');
      go = openArtPanel;
    } else if (ctx && ctx.birth && !REPORT_PAGES[ACTIVE] && _rc.lasoPrice != null) {
      html = '<span class="rr-ic">' + svg('lock') + ('</span><span class="rr-t">' + T('js.shellui.luan-giai', '<b>Luận Giải') + ' ') + LG_PHAN.length +
        T('js.shellui.muc-cho-la-so-nay', ' mục cho lá số này</b><span>') + creditUsd(_rc.lasoPrice) + ' (' + _rc.lasoPrice + T('js.shellui.luong', ' Lượng)') + T('js.shellui.chua-mo', ' · chưa mở</span></span>') +
        '<span class="rr-go">Xem →</span>';
      go = function () {
        try { track('cta_click', { tool_id: 'luan-giai-tuvi', meta: { from: 'rail_report_bar' } }); } catch (e) { /* ignore */ }
        location.href = luanGiaiHref();
      };
    }
    if (!html) { el.style.display = 'none'; el.innerHTML = ''; el.onclick = null; return; }
    el.innerHTML = html;
    el.className = 'rail-report' + (_rep ? ' rr-' + _rep.state : ' rr-locked');
    el.style.display = '';
    el.onclick = go;
  }
  // Link sang Luận Giải MANG THEO lá số đang xem + ?auto=1 ⇒ trang báo cáo tự
  // chạy tới phần xem trước, không bắt khách nhập lại (Henry 2026-09-27: bấm
  // thanh báo cáo trên iPhone ra form TRỐNG). Dùng đúng đường `_birthFromQuery`
  // của trang SEO (URL ĐÈ lá số đã nhớ ⇒ đúng lá số đang xem, kể cả vừa "Đổi").
  // `gio` là giờ DƯƠNG 0–23: địa chi i ↔ giờ 2i (ngược của birthToApi).
  // Lá số âm lịch (không đi qua đây nhưng vẫn chặn) ⇒ không truyền ngày, để
  // trang tự dùng lá số đã nhớ thay vì lập nhầm theo ngày dương.
  function luanGiaiHref() {
    var b = ctx && ctx.birth;
    if (!b || b.isLunar || !b.day || !b.month || !b.year) return H('/app/luan-giai-tuvi');
    var q = ['ngay=' + b.day, 'thang=' + b.month, 'nam=' + b.year, 'gioitinh=' + (b.gender === 'nu' ? 'nu' : 'nam')];
    if (b.hourBranch != null && b.hourBranch >= 0) q.push('gio=' + (b.hourBranch * 2));
    if (b.name) q.push('ten=' + encodeURIComponent(b.name));
    q.push('auto=1');
    return H('/app/luan-giai-tuvi') + '?' + q.join('&');
  }
  // Trang TỰ viết báo cáo (có ReportDelivery) — thanh "chưa mở" không mời
  // sang chính nó; trạng thái ở đó lấy từ sự kiện `tvmb:report`.
  var REPORT_PAGES = { 'luan-giai': 1, 'luan-giai-tuvi': 1, 'chu-trinh-cuoc-doi': 1, 'van-han-nam': 1 };

  // Đọc lại ví từ event `done` của server — nguồn chính xác nhất, và không tốn
  // thêm một lượt mạng nào.
  // ── Tường ĐĂNG KÝ cho khách dùng thử ──
  // Khác hẳn tường hết-Lượng: người này CHƯA có tài khoản, nên lối đi tiếp là
  // đăng ký (miễn phí) chứ không phải nạp tiền. Con số quà đăng ký lấy từ
  // SERVER — hứa "25 Lượng" mà DB đổi thành số khác là hứa hụt ngay lần đầu,
  // đúng lỗi đã gặp ở topup.html.
  var _anonBonus = null; // {bonus, freeTurns} quà đăng ký, đọc 1 lần
  function openAnonSignupModal(pendingQ) {
    if (document.querySelector('.sh-topup-modal')) return;
    var thay = authorLabel();
    var price = _rc.price;
    // Thầy ĐÃ trả lời câu nào trong phiên này chưa — chưa thì không được viết
    // "còn nhiều điều muốn nói" (QC 16/12: khách chưa nhận chữ nào đã đọc câu đó).
    var daNoi = messages.some(function (m) { return m && m.role === 'assistant' && m.content; });
    function build(g) {
      // Tổng câu hỏi được thêm = câu TẶNG (`rail.signup_free_turns`, cấp ở
      // /api/signup-signal) + số câu mà Lượng quà đủ trả. Đếm bằng CÂU vì
      // "50 Lượng" là con số trừu tượng, "15 câu" thì ai cũng hiểu.
      var bonus = g && g.bonus, free = (g && g.freeTurns) || 0;
      var câu = free + ((bonus && price) ? Math.floor(bonus / price) : 0);
      var li = function (t) { return '<li><span class="stm-ck">✓</span><span>' + t + '</span></li>'; };
      var wrap = document.createElement('div');
      wrap.className = 'sh-topup-modal';
      wrap.innerHTML =
        '<div class="stm-card">' +
          ('<button class="stm-x" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
          '<img class="stm-ava" src="' + authorAva() + '" alt="">' +
          ('<div class="stm-t">' + T('js.shellui.dang-ky-de-hoi-tiep', 'Đăng ký để hỏi tiếp') + '</div>') +
          '<div class="stm-d">' + esc(thay) + (daNoi
            ? T('js.shellui.con-nhieu-dieu-muon-noi-ve-tai-khoan', ' còn nhiều điều muốn nói về lá số này. Đăng ký tài khoản để:')
            : T('js.shellui.se-tra-loi-khi-co-tai-khoan', ' sẽ trả lời bạn khi bạn có tài khoản. Đăng ký để:')) +
            '<ul class="stm-ul">' +
              li(câu ? T('js.shellui.hoi-thay-them', 'Hỏi Thầy thêm <b>') + câu + T('js.shellui.cau-bang-luong-tang', ' câu</b> bằng Lượng tặng kèm') + (pendingQ ? T('js.shellui.cau-vua-roi-duoc-tra-loi', ' — câu vừa rồi được trả lời ngay') : '')
                     : T('js.shellui.dung-luong-de-hoi-thay', 'Dùng Lượng để hỏi Thầy bất cứ lúc nào')) +
              li(T('js.shellui.luu-la-so-va-cuoc-tro', 'Lưu lá số và cuộc trò chuyện — đổi máy vẫn còn')) +
              li(T('js.shellui.moi-sang-nhan-van-ngay-rieng', 'Mỗi sáng nhận vận ngày riêng cho lá số của bạn')) +
            '</ul></div>' +
          ('<button class="stm-btn" type="button" data-act="do-signup">' + T('js.shellui.dang-ky-mui-ten', 'Đăng ký →') + '</button>') +
          ('<button class="stm-later" type="button">' + T('js.shellui.de-sau', 'Để sau') + '</button>') +
        '</div>';
      document.body.appendChild(wrap);
      var close = _escCloses(function () { wrap.remove(); });
      wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
      // Khách từ chối đăng ký ⇒ bỏ luôn câu dở, không để nó chờ gửi lại ở lần mở sau.
      var _dropPending = function () { try { sessionStorage.removeItem('app_pending_ask'); } catch (e) { /* ignore */ } close(); };
      wrap.querySelector('.stm-x').addEventListener('click', _dropPending);
      wrap.querySelector('.stm-later').addEventListener('click', _dropPending);
      wrap.querySelector('[data-act="do-signup"]').addEventListener('click', function () {
        close();
        try { track('cta_click', { tool_id: ACTIVE, meta: { from: 'anon_trial_wall' } }); } catch (e) { /* ignore */ }
        // 'signup' — nút này LÀ lời mời đăng ký, không phải đăng nhập; khách
        // bấm vào đây chưa từng có tài khoản (đã cắn: modal từng mở mặc định
        // tab Đăng nhập, người mới không biết phải tự bấm qua tab bên cạnh).
        if (window.Auth && Auth.require) Auth.require(function () {
          loadRailStatus(); refreshHistoryUI && refreshHistoryUI();
          // Đăng ký tại chỗ (email, không tải lại trang) → hỏi lại ngay câu dở.
          // Đường OAuth tải lại trang thì setContext đọc `app_pending_ask`.
          if (pendingQ) {
            try { sessionStorage.removeItem('app_pending_ask'); localStorage.removeItem('auth_return_to'); } catch (e) { /* ignore */ }
            pushLocalToServer();
            ask(pendingQ);
          }
        }, 'signup');
      });
    }
    if (_anonBonus != null) { build(_anonBonus); return; }
    // Quà đăng ký nằm trong app_config (`credits.signup_bonus_variants` lấy mức
    // THẤP NHẤT + `rail.signup_free_turns`) — đọc từ server, không chép số.
    fetch('/api/payment?action=signup-bonus')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { _anonBonus = d ? { bonus: d.bonus || null, freeTurns: Number(d.freeTurns) || 0 } : null; build(_anonBonus); })
      .catch(function () { build(null); });
  }

  function applyPaywallInfo(pw) {
    if (!pw) return;
    if (typeof pw.anonTrialLeft === 'number') { _rc.anon = true; _rc.anonLeft = pw.anonTrialLeft; }
    if (typeof pw.balance === 'number') _rc.balance = pw.balance;
    if (typeof pw.price === 'number') _rc.price = pw.price;
    if (typeof pw.freeTurns === 'number') _rc.freeTurns = pw.freeTurns;
    if (_rc.price != null && _rc.balance != null) _rc.loaded = true;
    renderRailMeter();
    paintSidebarBalance();
  }

  // Giá nói với khách là USD (W5). Làm tròn LÊN cent, cùng cách `usdLabel` ở lib/billing/packages.ts.
  // Chưa có tỉ giá (API chưa trả) ⇒ '…' (luật giá: đọc hụt thì không hiện số, KHÔNG lùi về VNĐ).
  function creditUsd(c) {
    var r = _rc.usdPerCredit;
    if (!r || !isFinite(c) || c <= 0) return '…';
    return '~$' + (Math.ceil(c * r * 100 - 1e-9) / 100).toFixed(2);
  }

  // ── Modal HẾT LƯỢNG (giọng thầy) — bật khi rail nhận 402 ──
  function _viewerName() {
    try { var r = (curMeta && curMeta.restore) || {}; if (r.birth && r.birth.name) return String(r.birth.name).trim(); } catch (e) { /* ignore */ }
    return '';
  }
  // Tường hết-lượt. CỐ Ý nói bằng LÁ SỐ chứ không bằng tiền: dẫn bằng thứ người
  // ta nhận được (trọn 24 mục của CHÍNH lá số này, kể tên vài mục cụ thể), rồi
  // mới tới giá. Bản cũ chỉ nói "phần Lượng trong ví đã cạn — nạp thêm", tức là
  // đòi tiền mà không cho biết đang mua cái gì.
  function openTopupModal() {
    if (document.querySelector('.sh-topup-modal')) return;
    var nm = _viewerName(), thay = authorLabel();
    var hasLaso = !!(ctx && ctx.birth) && ACTIVE !== 'luan-giai' && ACTIVE !== 'luan-giai-tuvi' && _rc.lasoPrice != null;
    var preview = LG_PHAN.slice(1, 6).join(' · ');
    var wrap = document.createElement('div');
    wrap.className = 'sh-topup-modal';
    wrap.innerHTML =
      '<div class="stm-card">' +
        ('<button class="stm-x" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
        '<img class="stm-ava" src="' + authorAva() + '" alt="">' +
        ('<div class="stm-t">' + T('js.shellui.que-con-do-xin-phep-dung', 'Quẻ còn dở, xin phép dừng ở đây…') + '</div>') +
        (hasLaso
          ? '<div class="stm-d">' + esc(thay) + T('js.shellui.con-nhieu-dieu-muon-to-tuong', ' còn nhiều điều muốn tỏ tường') + (nm ? T('js.shellui.cho-ten', ' cho {name}', { name: esc(nm) }) : '') +
              T('js.shellui.ban-luan-giai-soi-tron', '. Bản <b>Luận Giải</b> soi trọn <b>') + LG_PHAN.length + T('js.shellui.muc-cua-chinh-la-so-nay', ' mục</b> của chính lá số này — ') +
              esc(preview) + T('js.shellui.thay-vi-hoi-le-tung-cau', '… — thay vì hỏi lẻ từng câu.</div>') +
            '<a class="stm-btn" href="' + esc(luanGiaiHref()) + ('">' + T('js.shellui.xem-tron', 'Xem trọn') + ' ') + LG_PHAN.length + T('js.shellui.muc', ' mục — ') + _rc.lasoPrice + T('js.shellui.luong-n119', ' Lượng (') + creditUsd(_rc.lasoPrice) + ')</a>' +
            ('<a class="stm-alt" href="/topup.html">' + T('js.shellui.hoac-nap-luong-de-hoi-tiep', 'Hoặc nạp Lượng để hỏi tiếp từng câu →') + '</a>')
          : '<div class="stm-d">' + esc(thay) + T('js.shellui.con-nhieu-dieu-muon-to-tuong', ' còn nhiều điều muốn tỏ tường') + (nm ? T('js.shellui.cho-ten', ' cho {name}', { name: esc(nm) }) : '') +
              T('js.shellui.nhung-phan-luong-trong-vi-da', ', nhưng phần Lượng trong ví đã cạn. Nạp thêm để thầy luận tiếp mạch còn dang dở nhé.</div>') +
            ('<a class="stm-btn" href="/topup.html">' + T('js.shellui.nap-luong-de-hoi-tiep', 'Nạp Lượng để hỏi tiếp →') + '</a>')) +
        ('<button class="stm-later" type="button">' + T('js.shellui.de-sau', 'Để sau') + '</button>') +
      '</div>';
    document.body.appendChild(wrap);
    try { track('cta_click', { tool_id: ACTIVE, meta: { from: hasLaso ? 'rail_wall_laso' : 'rail_wall_topup' } }); } catch (e) { /* ignore */ }
    var close = _escCloses(function () { wrap.remove(); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.querySelector('.stm-x').addEventListener('click', close);
    wrap.querySelector('.stm-later').addEventListener('click', close);
  }

  function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 96) + 'px'; }
  // Render Markdown nhẹ cho rail: **đậm** + đoạn văn + BẢNG GFM (| ô | với hàng
  // phân cách ---) + list "- "/"* ". Trả về HTML KHỐI (tự bọc <p>/<table>/<ul>)
  // → nơi gọi KHÔNG bọc thêm <p>. Bảng/list chỉ hiện khi model xuất; mặc định
  // vẫn là văn xuôi nên hội thoại thường không đổi.
  function mdInline(t) { return esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }
  function mdRow(r) { return r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); }); }
  function mdLite(s) {
    var lines = String(s == null ? '' : s).split('\n');
    var out = [], para = [], i = 0;
    function flush() { if (para.length) { out.push('<p>' + para.map(mdInline).join('<br>') + '</p>'); para = []; } }
    while (i < lines.length) {
      var ln = lines[i];
      if (ln.trim() === '') { flush(); i++; continue; }
      // Bảng: dòng có '|' và dòng KẾ là hàng phân cách (chỉ - : | và khoảng trắng, có ≥1 '-').
      if (ln.indexOf('|') >= 0 && i + 1 < lines.length && /-/.test(lines[i + 1]) && /^[\s|:-]+$/.test(lines[i + 1])) {
        flush();
        var head = mdRow(ln); i += 2; var rows = [];
        while (i < lines.length && lines[i].indexOf('|') >= 0 && lines[i].trim() !== '') { rows.push(mdRow(lines[i])); i++; }
        out.push('<div class="md-tblwrap"><table class="md-tbl"><thead><tr>' +
          head.map(function (c) { return '<th>' + mdInline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + mdInline(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div>');
        continue;
      }
      // List "- " / "* ".
      if (/^\s*[-*]\s+/.test(ln)) {
        flush(); var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push('<li>' + mdInline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>'); i++; }
        out.push('<ul class="md-ul">' + items.join('') + '</ul>');
        continue;
      }
      para.push(ln); i++;
    }
    flush();
    return out.join('');
  }
  function getToken() { try { var s = window.Auth && Auth.getSession && Auth.getSession(); return s ? s.access_token : null; } catch (e) { return null; } }
  // Token cho lượt gọi API: kiểm hạn + tự xoay TRƯỚC khi gửi. `getToken()` là ảnh
  // chụp, nó trả cả token đã hết hạn → server 401 → rail đòi đăng nhập với đúng
  // người đang đăng nhập. Bản cũ của auth.js chưa có `getFreshToken` (còn trong
  // cache trình duyệt) thì rơi về ảnh chụp như trước, không vỡ.
  async function freshToken() {
    try {
      if (window.Auth && Auth.getFreshToken) return await Auth.getFreshToken();
    } catch (e) { /* ignore */ }
    return getToken();
  }
  function setSend(on) { var s = document.getElementById('railSend'), i = document.getElementById('railInput'), a = document.getElementById('railAttach'); if (s) s.disabled = !on; if (a) { a.disabled = !on; a.setAttribute('data-tip', on ? T('js.shellui.gui-anh', 'Gửi ảnh') : T('js.shellui.lap-la-so-truoc-da', 'Lập lá số trước đã')); } if (i) { i.disabled = !on; if (on) i.focus(); } }

  function parseSSE(block) {
    var name = null, data = null;
    block.split('\n').forEach(function (line) {
      if (line.indexOf('event:') === 0) name = line.slice(6).trim();
      else if (line.indexOf('data:') === 0) { try { data = JSON.parse(line.slice(5).trim()); } catch (e) { /* ignore */ } }
    });
    return name && data != null ? { name: name, data: data } : null;
  }

  // ── CHUYỂN TOOL NGAY TRONG RAIL (không điều hướng trang) ──────────────
  // Henry 2026-09-23: bấm một gợi ý (chip Lớp 1 hoặc thẻ goi_y_cong_cu/
  // goi_y_san_pham) trước đây `location.href` sang trang tool đó — đứt mạch
  // hội thoại, phải nhập lại từ đầu trên một trang khác. Với TOOL đã kiểm
  // chứng luồng birth/scenario KHÔNG cần DOM riêng của trang gốc (renderChat()
  // tự dựng bong bóng hỏi ngày sinh, setData() không tìm thấy field thật thì
  // lặng lẽ bỏ qua — không đòi hỏi trang phải có sẵn form ẩn), thì dựng lại
  // ĐÚNG luồng nhập liệu của trang đó NGAY trong #chat rồi gọi Shell.setContext
  // hệt như trang gốc từng làm — không có "trang gốc" nào bị mất, không tính
  // lại công thức: `cong-so` vẫn gọi `/api/cong-so`, `xem-tuoi`/`tuong-hop`/
  // `xem-lam-an` vẫn để SERVER tự lập lại 2 lá số từ birthA/birthB (xem
  // `lib/agent/run.ts`), `laso`/`chu-trinh-cuoc-doi` chỉ cần birth.
  //
  // 🔴 CHỈ áp dụng cho tool trong bảng này — tool khác vẫn điều hướng như cũ.
  // Mỗi tool ở đây đã đọc ĐÚNG luồng nhập của trang thật (app-<tool>.html) để
  // chép lại, không đoán. Muốn thêm tool mới: đọc trang đó trước, đừng suy từ
  // tool na ná.
  // 🪤 `cong-so`: trang thật CÒN hỏi thêm "Tình trạng nghề nghiệp" (`tt` —
  // nhân viên/quản lý/chủ/tự do/đang tìm, đổi GIỌNG cả bản đọc — xem
  // `resolveTrangThai` trong lib/engine/cong-so.ts). Luồng inline này KHÔNG
  // hỏi thêm câu đó — CỐ Ý đơn giản hoá, rơi về mặc định `'nhan-vien'` của
  // chính hàm đó (không phải bịa số 0). Người dùng có thể tự nói trạng thái
  // thật trong chat, model vẫn hiểu được dù không có field cấu trúc.
  //
  // Bước 17 (Henry 2026-09-23, "sao ko áp dụng cho toàn bộ các tool?") — mở
  // rộng sang 2 nhóm tool KHÔNG cần ngày sinh: `kind:'fields'` (nhập tay vài
  // trường rồi tính client-side/API riêng của tool, vd năm sinh/dãy số/sự
  // kiện) và `kind:'draw'` (rút quẻ/gieo quẻ — không nhập hoặc chỉ 1-2 field).
  // Cả hai đọc ĐÚNG hàm tính + đúng chuỗi setContext() của trang thật (xem
  // các hàm run* bên dưới), KHÔNG suy diễn công thức.
  //
  // 🪤 Các engine tools-shared/*.js CHỈ được nạp trên CHÍNH trang của tool đó
  // (vd KimLauTool chỉ có mặt trên app-kim-lau.html) — rail chat có thể mở từ
  // BẤT KỲ trang nào (`/app#chat`, một trang tool khác…), nên gọi thẳng
  // `KimLauTool.compute` ở đây SẼ ReferenceError trên mọi trang khác. Mọi
  // hàm run* PHẢI qua `ensureScripts()` để tự nạp lười (lazy-load) engine cần
  // thiết trước khi tính — xem hàm đó ngay dưới đây.
  //
  // Cố ý CHƯA đưa vào đây (không phải quên, xem docs/nhat-ky bước 17):
  //  1) trả phí nhiều bước (preview→đăng nhập→thanh toán→sinh ảnh/truyện,
  //     dùng `wrap:` thay vì `scenario:`): chan-dung-tien-kiep, day-con,
  //     duyen-no-tien-kiep, huong-nghiep-tre, nguoi-khac — cần thiết kế UI
  //     thanh toán/hiện ảnh kết quả NGAY TRONG rail hẹp, chưa có, không bịa.
  //  2) cần webcam/canvas/mic, không phải bong bóng chữ: but-tuong (vẽ chữ
  //     ký), thanh-tuong/thanh-tuong-pro (ghi âm giọng nói), và 11 tool tướng
  //     thuật cần ẢNH THẬT (dien-tuong, khi-sac, nhan-tuong, thu-tuong,
  //     personal-color, trang-diem, da-lieu-ai, kieu-toc-phan-tich,
  //     ban-lam-viec, cua-hang-phong-thuy, phong-thuy) — nút đính kèm ảnh rail
  //     (#railAttach) đã có nhưng đi vào chat hội thoại chung, KHÔNG gọi đúng
  //     API trả phí riêng từng tool (vd cần tính `guaNumber`/`faceMeasurements`
  //     trước) — cần quyết định sản phẩm trước, không tự bịa luồng thanh toán.
  //  3) tương tác không phải field cố định: gio-sinh (khảo sát nhiều vòng để
  //     đoán giờ sinh), nhan-mach (chọn từ sổ liên hệ đã lưu, cần đăng nhập +
  //     có sẵn lá số), ngu-hanh-ten (phải sửa tay ngũ hành từng âm tiết trước
  //     khi tính), ban-do-sao (cần chọn toạ độ/múi giờ nơi sinh, không chỉ
  //     ngày giờ).
  var INLINE_TOOLS = {
    'laso': { kind: 'birth' },
    'chu-trinh-cuoc-doi': { kind: 'birth' },
    'cong-so': { kind: 'birth', api: '/api/cong-so' },
    'van-han-nam': { kind: 'birth' },
    'bat-tu': {
      kind: 'birth', scenarioType: 'tu-binh', scenarioData: {},
      // Chips CỐ ĐỊNH thay cho `buildBatTuChips(bt)` của trang thật — hàm đó
      // cần `bt` (kết quả `window.tinhBatTu`, engine lớn chỉ nạp trên chính
      // trang Bát Tự) để cá nhân hoá câu hỏi theo cách cục thật. Đơn giản hoá
      // CỐ Ý: rail vẫn đúng bộ não (`scenario.type:'tu-binh'`), chỉ gợi ý
      // chung chung thay vì theo đúng lá số — model vẫn tự tính đúng khi hỏi.
      greeting: function (b) { return T('js.shellui.tu-tru-cua', 'Tứ trụ của **') + esc(b.name || T('js.shellui.banx', 'bạn')) + T('js.shellui.da-san-sang-hoi-toi-ve', '** đã sẵn sàng. Hỏi tôi về nhật can, dụng thần, cách cục hay đại vận nhé.'); },
      chips: [T('js.shellui.nhat-can-cua-toi-manh-hay', 'Nhật can của tôi mạnh hay yếu?'), T('js.shellui.dung-than-la-gi-hanh-nao', 'Dụng thần là gì, hành nào?'), T('js.shellui.cach-cuc-bat-tu-cua-toi', 'Cách cục Bát Tự của tôi là gì?'), T('js.shellui.dai-van-hien-tai-the-nao', 'Đại vận hiện tại thế nào?')],
    },
    'xem-tuoi': { kind: 'birth2' },
    'xem-lam-an': { kind: 'birth2' },
    'tuong-hop': { kind: 'birth2' },
    'kim-lau': { kind: 'fields', run: function (chat, toolId) { return runKimLau(chat, toolId); } },
    'nap-am': { kind: 'fields', run: function (chat, toolId) { return runNapAm(chat, toolId); } },
    'bat-trach': { kind: 'fields', run: function (chat, toolId) { return runBatTrach(chat, toolId); } },
    'so-dep': { kind: 'fields', run: function (chat, toolId) { return runSoDep(chat, toolId); } },
    'sinh-con': { kind: 'fields', run: function (chat, toolId) { return runSinhCon(chat, toolId); } },
    'hoang-dao': { kind: 'fields', run: function (chat, toolId) { return runHoangDao(chat, toolId); } },
    'ngay-tot': { kind: 'fields', run: function (chat, toolId) { return runNgayTot(chat, toolId); } },
    'dat-ten': { kind: 'fields', run: function (chat, toolId) { return runDatTen(chat, toolId); } },
    'dat-ten-dn': { kind: 'fields', run: function (chat, toolId) { return runDatTenDn(chat, toolId); } },
    'chon-ngay': { kind: 'fields', run: function (chat, toolId) { return runChonNgay(chat, toolId); } },
    'tarot': { kind: 'draw', run: function (chat, toolId) { return runTarot(chat, toolId); } },
    'oracle': { kind: 'draw', run: function (chat, toolId) { return runOracle(chat, toolId); } },
    'boi-bai-tay': { kind: 'draw', run: function (chat, toolId) { return runBoiBaiTay(chat, toolId); } },
    'kinh-dich': { kind: 'draw', run: function (chat, toolId) { return runKinhDich(chat, toolId); } },
    'mai-hoa': { kind: 'draw', run: function (chat, toolId) { return runMaiHoa(chat, toolId); } },
    'ky-mon': { kind: 'draw', run: function (chat, toolId) { return runKyMon(chat, toolId); } },
    'luc-nham': { kind: 'draw', run: function (chat, toolId) { return runLucNham(chat, toolId); } },

    // ── Bước 18: nhóm ẢNH/TƯỚNG THUẬT TRẢ PHÍ — Henry "làm luôn nhóm
    // webcam/mic (tướng thuật) đi". Khác bước 17 (toàn bộ MIỄN PHÍ): các tool
    // dưới đây qua `TuviPaywall.requireCredits()` — đã đọc kỹ hàm đó trong
    // `tuvi-paywall.js`, xác nhận nó là overlay TOÀN CỤC (modal đăng nhập/giá/
    // thiếu Lượng tự vẽ, không phụ thuộc DOM trang), an toàn gọi từ rail dù
    // đang mở ở trang nào. `paidToolInit()`/`restorePaywallCfg()` xử lý một
    // bẫy tiền thật — xem chú thích ngay tại đó, đừng bỏ qua khi sửa.
    // 🪤 "Webcam" ở đây = `<input type=file accept=image/*>` (mobile tự mở
    // Camera/Thư viện), KHÔNG dựng khung xem trước `<video>` sống — cả 11
    // trang tướng thuật ĐỀU có sẵn đường tải-ảnh này song song với
    // `getUserMedia`, không phải suy diễn/rút gọn trái phép.
    // Cố ý CHƯA làm: `thanh-tuong`/`thanh-tuong-pro` (ghi âm 14-37s, cần
    // UI ghi âm/đếm ngược mà một bong bóng chat hẹp chưa đủ chỗ — xem nhật
    // ký bước 18). Các field phụ suy từ ảnh bằng MediaPipe (`geoNote`/
    // `irisNote`/`faceMeasurements`) CỐ Ý bỏ qua (gửi `null`) — cả 6 trang
    // dùng chúng đều coi là tuỳ chọn/best-effort, request vẫn chạy đúng khi
    // thiếu, xác nhận bằng đọc code chứ không đoán.
    'dien-tuong': { kind: 'draw', run: function (chat, toolId, label) { return runDienTuong(chat, toolId, label); } },
    'khi-sac': { kind: 'draw', run: function (chat, toolId, label) { return runKhiSac(chat, toolId, label); } },
    'nhan-tuong': { kind: 'draw', run: function (chat, toolId, label) { return runNhanTuong(chat, toolId, label); } },
    'thu-tuong': { kind: 'draw', run: function (chat, toolId, label) { return runThuTuong(chat, toolId, label); } },
    'personal-color': { kind: 'draw', run: function (chat, toolId, label) { return runPersonalColor(chat, toolId, label); } },
    'da-lieu-ai': { kind: 'draw', run: function (chat, toolId, label) { return runDaLieuAi(chat, toolId, label); } },
    'trang-diem-phan-tich': { kind: 'draw', run: function (chat, toolId, label) { return runTrangDiem(chat, toolId, label); } },
    'kieu-toc-phan-tich': { kind: 'draw', run: function (chat, toolId, label) { return runKieuToc(chat, toolId, label); } },
    'ban-lam-viec': { kind: 'draw', run: function (chat, toolId, label) { return runBanLamViec(chat, toolId, label); } },
    'cua-hang-phong-thuy': { kind: 'draw', run: function (chat, toolId, label) { return runCuaHangPhongThuy(chat, toolId, label); } },
    'phong-thuy': { kind: 'draw', run: function (chat, toolId, label) { return runPhongThuy(chat, toolId, label); } },
    'but-tuong': { kind: 'draw', run: function (chat, toolId, label) { return runButTuong(chat, toolId, label); } },
    'mau-sac-hop-menh': { kind: 'draw', run: function (chat, toolId, label) { return runMauSacHopMenh(chat, toolId, label); } },
    'trang-phuc-theo-ngay': { kind: 'draw', run: function (chat, toolId, label) { return runTrangPhucTheoNgay(chat, toolId, label); } },
  };
  // 🪤 `goi_y_cong_cu`/`goi_y_san_pham` gửi tool_id THẬT theo `tool_pricing`
  // (vd 'dat-ten-con', 'chon-ngay-tot') — có thể KHÁC `window.SHELL_ACTIVE`
  // trang tự khai (vd 'dat-ten', 'chon-ngay'), lệch y hệt danh sách
  // `TOOL_AVATAR_ALIAS` (lib/media/tool-avatar-prompt.ts). Chip Lớp 1 (viết
  // tay trong từng app-*.html) lại dùng kiểu SHELL_ACTIVE. INLINE_TOOLS ở
  // trên khai theo kiểu SHELL_ACTIVE (khớp Lớp 1) — bảng dưới đây quy đổi
  // NGƯỢC (tool_id thật → khoá SHELL_ACTIVE) để `goi_y_cong_cu` cũng tra
  // trúng, không rơi về điều hướng oan.
  var INLINE_TOOL_ALIAS = {
    'tu-binh': 'bat-tu',
    'chon-ngay-tot': 'chon-ngay',
    'dat-ten-con': 'dat-ten',
    'laso': 'laso',
    'xem-tuoi-sinh-con': 'sinh-con',
  };
  function setHeaderTitle(title) {
    var el = document.getElementById('railHTitle');
    if (el) el.textContent = title || T('js.shellui.hoi-thay', 'Hỏi Thầy');
  }
  function inlineBirth(d) {
    var gioIdx = window.VnTimezone ? window.VnTimezone.hourMinToGioIdx(d.gioHour, d.gioPhut) : 0;
    var b = { day: d.ngay, month: d.thang, year: d.nam, hourBranch: gioIdx, gender: d.gioitinh, name: d.hoten || undefined };
    // Lịch âm theo nơi sinh (W3, BirthParams.lich/noiSinh) — additive: thiếu ⇒ engine đi lịch VN như cũ.
    if (d.lich) b.lich = d.lich;
    if (d.noiSinh) b.noiSinh = d.noiSinh;
    return b;
  }
  function inlineErrorBubble(chat, msg, fallbackPath) {
    var el = document.createElement('div');
    el.className = 'msg a';
    el.innerHTML = '<img class="msg-ava" src="' + authorAva() + ('" alt=""><div class="msg-body"><p>' + T('js.shellui.xin-loi-edlu', 'Xin lỗi,') + ' ') + esc(msg) + '</p>' +
      (fallbackPath ? '<p><a href="' + esc(fallbackPath) + ('">' + T('js.shellui.mo-trang-cong-cu', 'Mở trang công cụ →') + '</a></p>') : '') + '</div>';
    chat.appendChild(el);
    chat.scrollTop = chat.scrollHeight;
  }
  // toolId/label/path: path là đích ĐIỀU HƯỚNG DỰ PHÒNG (tool không có trong
  // INLINE_TOOLS, hoặc gọi API giữa chừng hỏng) — trả về false thì người gọi
  // tự location.href = path như hành vi cũ.
  function startInlineTool(toolId, label, path) {
    var spec = INLINE_TOOLS[toolId] || INLINE_TOOLS[INLINE_TOOL_ALIAS[toolId]];
    if (!spec || typeof TuviForm === 'undefined') return false;
    var chat = document.getElementById('chat');
    if (!chat) return false;
    streaming = false;
    chat.innerHTML = '';
    var ta = document.getElementById('railInput'), send = document.getElementById('railSend');
    if (ta) { ta.disabled = true; ta.placeholder = T('js.shellui.tra-loi-cau-hoi-o-tren', 'Trả lời câu hỏi ở trên…'); }
    if (send) send.disabled = true;
    var sugg = document.getElementById('railSugg'); if (sugg) { sugg.innerHTML = ''; sugg.style.display = 'none'; }
    var rc = document.getElementById('railCtx'); if (rc) rc.style.display = 'none'; // ẩn banner "Đang gắn:" cũ trong lúc nhập — setContext() cuối luồng tự hiện lại đúng label mới
    setHeaderTitle(label);
    if (spec.kind === 'fields' || spec.kind === 'draw') {
      spec.run(chat, toolId, label, path);
      return true;
    }
    if (spec.kind === 'birth2') {
      // prefix 'inla'/'inlb' — KHÔNG dùng bare 'a'/'b': trang gốc (nơi thẻ
      // gợi ý vừa hiện) có thể có SẴN field thật cùng tên (vd chính app-
      // xem-tuoi.html dùng đúng prefix 'a'/'b') — renderChat() luôn setData()
      // vào field thật khớp prefix nếu có, ghi đè âm thầm. Namespace riêng thì
      // setData() không tìm thấy gì mà ghi, đúng đường an toàn đã thiết kế.
      TuviForm.renderChat({
        prefix: 'inla', gioitinh: 'nam',
        q1: T('js.shellui.cho-thay-xin-thong-tin-nguoi', 'Cho thầy xin thông tin người thứ nhất nhé.'),
        onDone: function (a) {
          TuviForm.renderChat({
            prefix: 'inlb', gioitinh: 'nu',
            q1: T('js.shellui.gio-den-nguoi-thu-hai', 'Giờ đến người thứ hai.'),
            onDone: function (b) {
              var birthA = inlineBirth(a), birthB = inlineBirth(b);
              birthA.name = birthA.name || 'Người A'; birthB.name = birthB.name || 'Người B'; // vào scenario gửi /api/v1/chat — chữ gốc
              Shell.setContext({
                toolId: toolId,
                scenario: { type: toolId, data: { birthA: birthA, birthB: birthB, nameA: birthA.name, nameB: birthB.name } },
                label: label,
                greeting: T('js.shellui.da-co-du-thong-tin', 'Đã có đủ thông tin **') + esc(birthA.name) + T('js.shellui.va', '** và **') + esc(birthB.name) + T('js.shellui.hoi-toi-de-luan-nhe', '**. Hỏi tôi để luận nhé.'),
              });
            },
          });
        },
      });
      return true;
    }
    // kind === 'birth' — cùng lý do trên: prefix riêng, không phải ''
    // (trang gốc có thể có sẵn field thật #hoten/#ngay/… không prefix, vd
    // chính app-home.html tự gọi TuviForm.render('tmeFields',{...}) cho khối
    // "Vận riêng của bạn" — setData(d,'') sẽ ghi đè im lặng vào đúng đó).
    TuviForm.renderChat({
      prefix: 'inl',
      onDone: function (d) {
        var birth = inlineBirth(d);
        if (!spec.api) {
          var ctx0 = {
            toolId: toolId, birth: birth, label: label,
            greeting: spec.greeting ? spec.greeting(birth) : T('js.shellui.la-so', 'Lá số **') + esc(birth.name || T('js.shellui.banx', 'bạn')) + T('js.shellui.da-san-sang-hoi-toi-bat', '** đã sẵn sàng. Hỏi tôi bất cứ điều gì.'),
          };
          if (spec.scenarioType) ctx0.scenario = { type: spec.scenarioType, data: spec.scenarioData || {} };
          if (spec.chips) ctx0.chips = spec.chips;
          Shell.setContext(ctx0);
          return;
        }
        var qs = 'd=' + birth.day + '&m=' + birth.month + '&y=' + birth.year + '&gio=' + birth.hourBranch + '&gt=' + birth.gender;
        fetch(spec.api + '?' + qs, { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (!j || !j.ok) throw new Error(j && j.error || T('js.shellui.khong-dung-duoc-ho-so', 'không dựng được hồ sơ.'));
            Shell.setContext({
              toolId: toolId, birth: birth, scenario: { type: toolId, data: j.rail }, label: label,
              greeting: T('js.shellui.ho-so', 'Hồ sơ **') + esc(birth.name || T('js.shellui.banx', 'bạn')) + T('js.shellui.da-san-sang-hoi-toi-bat', '** đã sẵn sàng. Hỏi tôi bất cứ điều gì.'),
            });
          })
          .catch(function (e) { inlineErrorBubble(chat, e.message + T('js.shellui.thu-lai-giup-con-nhe', ' Thử lại giúp con nhé.'), path); });
      },
    });
    return true;
  }

  // ── Bước 17: hạ tầng dùng chung cho kind:'fields'/'draw' ──────────────
  // Nạp lười (lazy-load) một engine tools-shared/*.js CHƯA có trên trang hiện
  // tại — bắt buộc vì các trang chỉ tự nạp engine của CHÍNH nó (xem chú thích
  // ở INLINE_TOOLS). `cb(err)` — err có giá trị nếu MỘT script bất kỳ lỗi.
  function ensureScripts(srcs, cb) {
    var need = srcs.filter(function (s) { return !document.querySelector('script[src="' + s + '"]'); });
    if (!need.length) { cb(); return; }
    var left = need.length, failed = null;
    need.forEach(function (s) {
      var el = document.createElement('script');
      el.src = s;
      el.onload = function () { if (--left <= 0) cb(failed); };
      el.onerror = function () { failed = failed || new Error(T('js.shellui.khong-nap-duoc', 'Không nạp được ') + s); if (--left <= 0) cb(failed); };
      document.head.appendChild(el);
    });
  }
  function inlBubble(chat, id, html) {
    var el = document.createElement('div');
    el.className = 'msg a'; el.id = id;
    el.innerHTML = '<img class="msg-ava" src="' + authorAva() + '" alt="">' + '<div class="msg-body">' + html + '</div>';
    chat.appendChild(el); chat.scrollTop = chat.scrollHeight;
    return el;
  }
  function inlCollapse(el, html) {
    el.innerHTML = '<img class="msg-ava" src="' + authorAva() + '" alt="">' + '<div class="msg-body">' + html + '</div>';
  }
  var _inlSeq = 0;
  // Một bong bóng hỏi-đáp CHUNG cho mọi tool 'fields'/'draw': `fieldsHtml` là
  // markup field do từng hàm run* tự viết (không có bộ dựng field chung —
  // mỗi tool một hình dạng field thật khác nhau, ép chung khuôn dễ sai hơn
  // là viết tay từng tool, đúng nếp `renderChat()` của tuvi-form.js).
  function inlStep(chat, fieldsHtml, btnLabel, onGo) {
    var id = 'inlF' + (++_inlSeq);
    var el = inlBubble(chat, id, fieldsHtml +
      '<button class="btn-go" type="button" id="' + id + '-go" style="width:auto;padding:9px 16px;font-size:13px;margin-top:6px">' + esc(btnLabel) + '</button>' +
      '<p id="' + id + '-err" style="display:none;color:#c0392b;font-size:12px;margin-top:6px"></p>');
    var busy = false;
    document.getElementById(id + '-go').addEventListener('click', function () {
      if (busy) return; busy = true;
      var showErr = function (msg) {
        busy = false;
        var e = document.getElementById(id + '-err');
        if (e) { e.textContent = msg || T('js.shellui.co-loi-thu-lai-giup-con', 'Có lỗi, thử lại giúp con nhé.'); e.style.display = 'block'; }
      };
      try { onGo(el, showErr); } catch (e) { showErr(e && e.message); }
    });
    return el;
  }

  // ── kind:'fields' — nhập tay vài trường rồi tính, KHÔNG cần ngày sinh ──
  function runKimLau(chat, toolId) {
    ensureScripts(['/tools-shared/kim-lau.js?v=3'], function (err) {
      if (err || typeof KimLauTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-kim', 'không nạp được công cụ Kim Lâu.')); return; }
      inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-duong', '<p>Cho thầy xin năm sinh dương lịch của con nhé.</p>') +
        ('<div class="frow"><div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlKlYear" min="1900" max="2010" placeholder="1998"></div></div>'),
        T('js.shellui.xem-kim-lau', 'Xem Kim Lâu →'), function (el, showErr) {
          var y = parseInt(document.getElementById('inlKlYear').value);
          var r = KimLauTool.compute(y);
          if (!r.ok) { showErr(r.error); return; }
          inlCollapse(el, T('js.shellui.nam-sinh-8ql1', '<p>Năm sinh: <b>') + y + '</b> ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'kim-lau', data: r.data },
            label: T('js.shellui.kim-lau-tuoi', 'Kim Lâu · tuổi ') + G('canchi', r.data.canChi),
            greeting: T('js.shellui.da-tra-kim-lau-tam-tai', 'Đã tra Kim Lâu · Tam Tai · Hoang Ốc cho tuổi **') + esc(r.data.canChi) + T('js.shellui.20-nam-toi-ban-muon-hoi', '** (20 năm tới). Bạn muốn hỏi gì?'),
            chips: [T('js.shellui.nam-nao-dep-nhat-de-lam', 'Năm nào đẹp nhất để làm nhà?'), T('js.shellui.nam-nao-cuoi-hoi-duoc', 'Năm nào cưới hỏi được?'), T('js.shellui.pham-kim-lau-thi-hoa-giai', 'Phạm Kim Lâu thì hóa giải sao?'), T('js.shellui.tam-tai-kieng-nhung-gi', 'Tam Tai kiêng những gì?')],
          });
        });
    });
  }
  function runNapAm(chat, toolId) {
    ensureScripts(['/tools-shared/nap-am.js?v=4'], function (err) {
      if (err || typeof NapAmTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-nap', 'không nạp được công cụ Nạp Âm.')); return; }
      inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-duong', '<p>Cho thầy xin năm sinh dương lịch của con nhé.</p>') +
        ('<div class="frow"><div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlNaYear" min="1900" max="2100" placeholder="1998"></div></div>'),
        T('js.shellui.xem-nap-am', 'Xem Nạp Âm →'), function (el, showErr) {
          var y = parseInt(document.getElementById('inlNaYear').value);
          var r = NapAmTool.compute(y);
          if (!r.ok) { showErr(r.error); return; }
          inlCollapse(el, T('js.shellui.nam-sinh-8ql1', '<p>Năm sinh: <b>') + y + '</b> ✓</p>');
          // Rail nhận tầng ứng dụng phẳng, giống trang thật (`_ctx` gộp
          // r.data + NapAmTool.ungDung(hanh)) — `extractGenericContext` bỏ
          // im lặng mọi giá trị object nên KHÔNG lồng `ungDung` làm khoá con.
          var u = NapAmTool.ungDung(r.data.hanh) || {};
          var ctx = {}; for (var k in r.data) ctx[k] = r.data[k];
          ctx.mauHop = u.mauHop; ctx.mauKy = u.mauKy; ctx.phuongVi = u.phuongVi;
          ctx.tuoiHop = u.hanhHop; ctx.tuoiKy = u.hanhKy; ctx.soHop = u.so; ctx.chatLieu = u.chatLieu;
          Shell.setContext({
            toolId: toolId, scenario: { type: 'nap-am', data: ctx },
            label: T('js.shellui.nap-am', 'Nạp âm ') + G('canchi', r.data.canChi) + ' · ' + r.data.napAm,
            greeting: T('js.shellui.nam-1mfe', 'Năm **') + r.data.nam + T('js.shellui.ban-menh', '** — bản mệnh **') + esc(G('napam', r.data.napAm)) + T('js.shellui.hanh-3if6', '** (hành ') + esc(G('hanh', r.data.hanh)) + (')' + T('js.shellui.ban-muon-toi-luan-dieu-gi-8en2', '. Bạn muốn tôi luận điều gì?')),
            chips: [T('js.shellui.hop-mau-gi-ky-mau-gi', 'Hợp màu gì, kỵ màu gì?'), T('js.shellui.huong-nha-ban-lam-viec-nao', 'Hướng nhà/bàn làm việc nào hợp?'), T('js.shellui.tuoi-nao-hop-tuoi-nao-khac', 'Tuổi nào hợp, tuổi nào khắc?'), T('js.shellui.vat-pham-phong-thuy-nao-nen', 'Vật phẩm phong thủy nào nên đeo?')],
          });
        });
    });
  }
  function runBatTrach(chat, toolId) {
    ensureScripts(['/tools-shared/bat-trach.js?v=3'], function (err) {
      if (err || typeof BatTrachTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-bat', 'không nạp được công cụ Bát Trạch.')); return; }
      inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-va', '<p>Cho thầy xin năm sinh và giới tính của con nhé.</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlBtYear" min="1900" max="2100" placeholder="1990"></div>') +
          ('<div class="fg" style="width:100px"><label>' + T('js.shellui.gioi-tinh', 'Giới tính') + '</label><select id="inlBtGender"><option value="nam">' + T('js.shellui.nam', 'Nam') + '</option><option value="nu">' + T('js.shellui.nu', 'Nữ') + '</option></select></div>') +
        '</div>',
        T('js.shellui.xem-bat-trach', 'Xem Bát Trạch →'), function (el, showErr) {
          var y = parseInt(document.getElementById('inlBtYear').value);
          var g = document.getElementById('inlBtGender').value;
          var r = BatTrachTool.compute(y, g);
          if (!r.ok) { showErr(r.error); return; }
          inlCollapse(el, T('js.shellui.nam-sinh-8ql1', '<p>Năm sinh: <b>') + y + '</b> · ' + (g === 'nam' ? T('js.shellui.nam', 'Nam') : T('js.shellui.nu', 'Nữ')) + ' ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'bat-trach', data: r.data },
            label: T('js.shellui.bat-trach', 'Bát Trạch · ') + r.data.menhQuai + ' · ' + r.data.nhom,
            greeting: T('js.shellui.cung-menh-cua-ban-la', 'Cung mệnh của bạn là **') + esc(r.data.menhQuai) + '** (' + esc(r.data.nhom) + (')' + T('js.shellui.ban-muon-hoi-huong-cho-viec', '. Bạn muốn hỏi hướng cho việc gì?')),
            chips: [T('js.shellui.huong-nha-nao-hop-nhat', 'Hướng nhà nào hợp nhất?'), T('js.shellui.bep-nen-dat-huong-nao', 'Bếp nên đặt hướng nào?'), T('js.shellui.giuong-ngu-quay-huong-nao', 'Giường ngủ quay hướng nào?'), T('js.shellui.buoc-o-huong-xau-thi-hoa', 'Buộc ở hướng xấu thì hóa giải sao?')],
          });
        });
    });
  }
  function runSoDep(chat, toolId) {
    ensureScripts(['/tools-shared/bat-trach.js?v=3', '/tools-shared/mai-hoa.js?v=6', '/tools-shared/kinh-dich.js?v=8', '/tools-shared/kinh-dich-hao.js?v=2', '/tools-shared/kinh-dich-doc.js?v=2', '/tools-shared/nap-am.js?v=4', '/tools-shared/so-dep.js?v=3'], function (err) {
      if (err || typeof SoDepTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-so', 'không nạp được công cụ Số Đẹp.')); return; }
      inlStep(chat,
        T('js.shellui.cho-thay-day-so-con-muon', '<p>Cho thầy dãy số con muốn chấm điểm nhé (số điện thoại, biển số…).</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="flex:1;min-width:140px"><label>' + T('js.shellui.day-so', 'Dãy số') + '</label><input type="text" id="inlSdSo" placeholder="' + T('js.shellui.09xxxxxxxx', '09xxxxxxxx') + '" inputmode="numeric"></div>') +
          ('<div class="fg" style="width:100px"><label>' + T('js.shellui.nam-sinh-tuy-chon', 'Năm sinh (tuỳ chọn)') + '</label><input type="number" id="inlSdNam" min="1900" max="2100"></div>') +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.gioi-tinh', 'Giới tính') + '</label><select id="inlSdGt"><option value="nam">' + T('js.shellui.nam', 'Nam') + '</option><option value="nu">' + T('js.shellui.nu', 'Nữ') + '</option></select></div>') +
        '</div>',
        T('js.shellui.cham-diem', 'Chấm điểm →'), function (el, showErr) {
          var so = document.getElementById('inlSdSo').value;
          var namSinh = parseInt(document.getElementById('inlSdNam').value) || undefined;
          var gioiTinh = document.getElementById('inlSdGt').value;
          var r = SoDepTool.danhGia(so, { namSinh: namSinh, gioiTinh: gioiTinh });
          if (!r.ok) { showErr(r.error); return; }
          inlCollapse(el, T('js.shellui.day-so-dzep', '<p>Dãy số: <b>') + esc(so) + '</b> ✓</p>');
          var d = r.data, dt = d.dongThuan;
          var ctx = {
            soSach: d.soSach, doDai: d.doDai,
            dongThuanTot: dt.tot, dongThuanXau: dt.xau, dongThuanTong: dt.tongPhieu,
            t1Diem: d.t1.diem100, t1NoiBat: (d.t1.noiBat || []).join(', '),
            t2Que: d.t2.ok ? d.t2.que.ten : null,
            t3HanhThieu: (d.t3.hanhThieu || []).join(', '),
            t5SoChuDao: d.t5.soChuDao,
          };
          Shell.setContext({
            toolId: toolId, scenario: { type: 'so-dep', data: ctx },
            label: T('js.shellui.so-dep', 'Số đẹp ') + d.soSach,
            greeting: T('js.shellui.day-so-xgu3', 'Dãy số **') + d.soSach + '** — ' + (dt.tongPhieu ? dt.tot + '/' + dt.tongPhieu + T('js.shellui.truong-phai-noi-tot', ' trường phái nói tốt') : T('js.shellui.qua-ngan-de-tinh-dong-thuan', 'quá ngắn để tính đồng thuận')) + T('js.shellui.ban-muon-toi-luan-dieu-gi-8en2', '. Bạn muốn tôi luận điều gì?'),
            chips: [T('js.shellui.day-so-nay-co-nen-dung', 'Dãy số này có nên dùng không?'), T('js.shellui.sao-bat-tinh-noi-bat-nghia', 'Sao Bát Tinh nổi bật nghĩa là gì?'), T('js.shellui.que-dich-lap-duoc-noi-len', 'Quẻ Dịch lập được nói lên điều gì?'), T('js.shellui.nen-doi-so-nao-de-tot', 'Nên đổi số nào để tốt hơn?')],
          });
        });
    });
  }
  function runSinhCon(chat, toolId) {
    ensureScripts(['/tools-shared/xem-tuoi-sinh-con.js?v=2'], function (err) {
      if (err || typeof XemTuoiSinhConTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-xem', 'không nạp được công cụ Xem Tuổi Sinh Con.')); return; }
      inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-duong-453j', '<p>Cho thầy xin năm sinh dương lịch của bố và mẹ nhé.</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-bo', 'Năm sinh bố') + '</label><input type="number" id="inlScBo" min="1900" max="2100" placeholder="1990"></div>') +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-me', 'Năm sinh mẹ') + '</label><input type="number" id="inlScMe" min="1900" max="2100" placeholder="1992"></div>') +
        '</div>',
        T('js.shellui.xem-nam-sinh-con', 'Xem năm sinh con →'), function (el, showErr) {
          var namBo = parseInt(document.getElementById('inlScBo').value);
          var namMe = parseInt(document.getElementById('inlScMe').value);
          if (!namBo || !namMe) { showErr(T('js.shellui.vui-long-nhap-du-nam-sinh', 'Vui lòng nhập đủ năm sinh của bố và mẹ.')); return; }
          var r = XemTuoiSinhConTool.compute(namBo, namMe);
          if (!r.ok) { showErr(r.error); return; }
          var iBo = r.previewBo, iMe = r.previewMe;
          inlCollapse(el, T('js.shellui.bo-ceul', '<p>Bố <b>') + namBo + T('js.shellui.me-ifej', '</b> · Mẹ <b>') + namMe + '</b> ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'xem-tuoi-sinh-con', data: { namBo: namBo, namMe: namMe } },
            label: T('js.shellui.sinh-con-bo', 'Sinh con · bố ') + G('canchi', iBo.canChi) + T('js.shellui.me-kv0j', ' × mẹ ') + G('canchi', iMe.canChi),
            greeting: T('js.shellui.da-cham-hop-xung-dia-chi', 'Đã chấm hợp/xung địa chi 15 năm tới (bố **') + esc(iBo.canChi) + T('js.shellui.me-uug4', '** · mẹ **') + esc(iMe.canChi) + T('js.shellui.nam-thuan-nhat', '**). Năm thuận nhất: **') + esc(r.data.namTot) + T('js.shellui.ban-muon-toi-tu-van-gi', '**. Bạn muốn tôi tư vấn gì trước?'),
            chips: [T('js.shellui.nam-nao-tot-nhat-de-sinh', 'Năm nào tốt nhất để sinh con?'), T('js.shellui.vi-sao-nam-do-hop-ca', 'Vì sao năm đó hợp cả bố lẫn mẹ?'), T('js.shellui.nam-nao-nen-tranh-sinh-con', 'Năm nào nên tránh sinh con?'), T('js.shellui.con-tuoi-gi-hop-voi-bo', 'Con tuổi gì hợp với bố mẹ nhất?')],
          });
        });
    });
  }
  function runHoangDao(chat, toolId) {
    ensureScripts(['/tools-shared/hoang-dao.js?v=4', '/tools-shared/hoang-lich.js?v=2'], function (err) {
      if (err || typeof HoangDaoTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-gio', 'không nạp được công cụ Giờ Hoàng Đạo.')); return; }
      var t = new Date();
      inlStep(chat,
        T('js.shellui.con-muon-xem-gio-hoang-dao', '<p>Con muốn xem giờ Hoàng Đạo ngày nào?</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:74px"><label>' + T('js.shellui.ngay-5amy', 'Ngày') + '</label><input type="number" id="inlHdD" min="1" max="31" value="') + t.getDate() + '"></div>' +
          ('<div class="fg" style="width:82px"><label>' + T('js.shellui.thang-4nh6', 'Tháng') + '</label><input type="number" id="inlHdM" min="1" max="12" value="') + (t.getMonth() + 1) + '"></div>' +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.nam-690x', 'Năm') + '</label><input type="number" id="inlHdY" min="1900" max="2100" value="') + t.getFullYear() + '"></div>' +
        '</div>',
        T('js.shellui.xem-gio-hoang-dao', 'Xem giờ Hoàng Đạo →'), function (el, showErr) {
          var d = document.getElementById('inlHdD').value, m = document.getElementById('inlHdM').value, y = document.getElementById('inlHdY').value;
          var r = HoangDaoTool.compute(d, m, y);
          if (!r.ok) { showErr(r.error); return; }
          inlCollapse(el, T('js.shellui.ngay', '<p>Ngày <b>') + d + '/' + m + '/' + y + '</b> ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'hoang-dao', data: r.data },
            label: T('js.shellui.gio-hoang-dao', 'Giờ Hoàng Đạo · ') + r.data.ngayDL,
            greeting: T('js.shellui.ngay-lqyo', 'Ngày **') + r.data.ngayDL + '** (' + G('canchi', r.data.canChiNgay) + (')' + T('js.shellui.da-tra-gio-hoang-dao-hac', '. Đã tra giờ Hoàng Đạo / Hắc Đạo. Bạn định làm việc gì, để tôi chọn giờ đẹp?')),
            chips: [T('js.shellui.gio-nao-tot-de-khai-truong', 'Giờ nào tốt để khai trương?'), T('js.shellui.xuat-hanh-nen-di-gio-nao', 'Xuất hành nên đi giờ nào?'), T('js.shellui.ky-hop-dong-gio-nao-hop', 'Ký hợp đồng giờ nào hợp?'), T('js.shellui.gio-nao-can-tranh-tuyet-doi', 'Giờ nào cần tránh tuyệt đối?')],
          });
          // Nâng cấp không đồng bộ giống trang thật (`HoangLich.gan`) — cố ý
          // KHÔNG chặn context đầu (rail phải dùng được ngay cả khi chậm/chết).
          if (typeof HoangLich !== 'undefined' && HoangLich.gan) {
            HoangLich.gan(document.createElement('div'), +d, +m, +y).then(function (hl) {
              var extra = HoangLich.railData(hl); if (!extra) return;
              Shell.setContext({
                toolId: toolId, scenario: { type: 'hoang-dao', data: Object.assign({}, r.data, extra) },
                label: T('js.shellui.gio-hoang-dao', 'Giờ Hoàng Đạo · ') + r.data.ngayDL,
                greeting: T('js.shellui.ngay-lqyo', 'Ngày **') + r.data.ngayDL + '** (' + G('canchi', r.data.canChiNgay) + (') ' + T('js.shellui.truc', '— trực **')) + HLN('truc', extra.truc) + T('js.shellui.sao-dam', '**, sao **') + HLN('tu', extra.nhiThapBatTu) + T('js.shellui.da-co-du-gio-hoang-dao', '**. Đã có đủ giờ hoàng đạo, việc nên/kiêng và thần sát. Bạn định làm việc gì?'),
                chips: [T('js.shellui.gio-nao-tot-de-khai-truong', 'Giờ nào tốt để khai trương?'), T('js.shellui.hom-nay-nen-lam-gi-kieng', 'Hôm nay nên làm gì, kiêng gì?'), T('js.shellui.ky-hop-dong-gio-nao-hop', 'Ký hợp đồng giờ nào hợp?'), T('js.shellui.tuoi-toi-co-bi-xung-ngay', 'Tuổi tôi có bị xung ngày này không?')],
              });
            });
          }
        });
    });
  }
  function runNgayTot(chat, toolId) {
    ensureScripts(['/tools-shared/ngay-tot.js?v=4'], function (err) {
      if (err || typeof NgayTotTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-ngay', 'không nạp được công cụ Ngày Tốt.')); return; }
      var t = new Date();
      inlStep(chat,
        T('js.shellui.con-muon-xem-lich-ngay-tot', '<p>Con muốn xem lịch ngày tốt tháng nào?</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:82px"><label>' + T('js.shellui.thang-4nh6', 'Tháng') + '</label><input type="number" id="inlNtM" min="1" max="12" value="') + (t.getMonth() + 1) + '"></div>' +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.nam-690x', 'Năm') + '</label><input type="number" id="inlNtY" min="2020" max="2030" value="') + t.getFullYear() + '"></div>' +
        '</div>',
        T('js.shellui.xem-ngay-tot', 'Xem ngày tốt →'), function (el, showErr) {
          var m = document.getElementById('inlNtM').value, y = document.getElementById('inlNtY').value;
          var r = NgayTotTool.compute(m, y);
          if (!r.ok) { showErr(r.error); return; }
          inlCollapse(el, T('js.shellui.thang', '<p>Tháng <b>') + m + '/' + y + '</b> ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'ngay-tot', data: r.data },
            label: T('js.shellui.ngay-tot-thang', 'Ngày tốt · tháng ') + r.data.thang + '/' + r.data.nam,
            greeting: T('js.shellui.da-xem-lich-thang', 'Đã xem lịch **tháng ') + r.data.thang + '/' + r.data.nam + T('js.shellui.ban-dinh-lam-viec-gi-de', '**. Bạn định làm việc gì để tôi chọn ngày đẹp nhất?'),
            chips: [T('js.shellui.ngay-nao-dep-de-cuoi-hoi', 'Ngày nào đẹp để cưới hỏi?'), T('js.shellui.ngay-nao-tot-de-khoi-cong', 'Ngày nào tốt để khởi công/nhập trạch?'), T('js.shellui.vi-sao-tranh-ngay-ki', 'Vì sao tránh ngày kị?'), T('js.shellui.khai-truong-nen-chon-ngay-nao', 'Khai trương nên chọn ngày nào?')],
          });
        });
    });
  }
  // Nhãn HIỂN THỊ cho giá trị chọn sẵn mà GIÁ TRỊ gửi server/prompt giữ chữ Việt gốc (SERVER_BOUND):
  // option value, scenario và câu gửi đi dùng `v`; chỉ chỗ vẽ gọi optLabel(v). Lạ (vd faceShapeVN do
  // model trả ngoài 5 dạng) thì trả nguyên.
  function optLabel(v) {
    var m = {
      'Thương mại / bán lẻ': T('js.shellui.nganh-thuong-mai-ban-le', 'Thương mại / bán lẻ'),
      'Ăn uống / F&B / nhà hàng': T('js.shellui.nganh-an-uong-fnb-nha-hang', 'Ăn uống / F&B / nhà hàng'),
      'Bất động sản / xây dựng': T('js.shellui.nganh-bat-dong-san-xay-dung', 'Bất động sản / xây dựng'),
      'Công nghệ / phần mềm': T('js.shellui.nganh-cong-nghe-phan-mem', 'Công nghệ / phần mềm'),
      'Thời trang / làm đẹp': T('js.shellui.nganh-thoi-trang-lam-dep', 'Thời trang / làm đẹp'),
      'Giáo dục / đào tạo': T('js.shellui.nganh-giao-duc-dao-tao', 'Giáo dục / đào tạo'),
      'Y tế / sức khỏe': T('js.shellui.nganh-y-te-suc-khoe', 'Y tế / sức khỏe'),
      'Tài chính / dịch vụ': T('js.shellui.nganh-tai-chinh-dich-vu', 'Tài chính / dịch vụ'),
      'Sản xuất / công nghiệp': T('js.shellui.nganh-san-xuat-cong-nghiep', 'Sản xuất / công nghiệp'),
      'Du lịch / khách sạn': T('js.shellui.nganh-du-lich-khach-san', 'Du lịch / khách sạn'),
      'Khác': T('js.shellui.khac', 'Khác'),
      'Công ty': T('js.shellui.loai-cong-ty', 'Công ty'),
      'Thương hiệu / shop': T('js.shellui.loai-thuong-hieu-shop', 'Thương hiệu / shop'),
      'Cửa hàng': T('js.shellui.loai-cua-hang', 'Cửa hàng'),
      'Hộ kinh doanh': T('js.shellui.loai-ho-kinh-doanh', 'Hộ kinh doanh'),
      'Cưới hỏi': T('js.shellui.sk-cuoi-hoi', 'Cưới hỏi'),
      'Ăn hỏi / dạm ngõ': T('js.shellui.sk-an-hoi-dam-ngo', 'Ăn hỏi / dạm ngõ'),
      'Khai trương': T('js.shellui.sk-khai-truong', 'Khai trương'),
      'Nhập trạch (về nhà mới)': T('js.shellui.sk-nhap-trach', 'Nhập trạch (về nhà mới)'),
      'Động thổ / khởi công': T('js.shellui.sk-dong-tho-khoi-cong', 'Động thổ / khởi công'),
      'Ký kết hợp đồng': T('js.shellui.sk-ky-ket-hop-dong', 'Ký kết hợp đồng'),
      'Xuất hành': T('js.shellui.sk-xuat-hanh', 'Xuất hành'),
      'Mua xe': T('js.shellui.sk-mua-xe', 'Mua xe'),
      'Bầu dục': T('js.shellui.mat-bau-duc', 'Bầu dục'),
      'Tròn': T('js.shellui.mat-tron', 'Tròn'),
      'Vuông': T('js.shellui.mat-vuong', 'Vuông'),
      'Trái tim': T('js.shellui.mat-trai-tim', 'Trái tim'),
      'Dài': T('js.shellui.mat-dai', 'Dài'),
    };
    return Object.prototype.hasOwnProperty.call(m, v) ? m[v] : v;
  }
  var DAT_TEN_DN_NGANH = ['Thương mại / bán lẻ', 'Ăn uống / F&B / nhà hàng', 'Bất động sản / xây dựng', 'Công nghệ / phần mềm', 'Thời trang / làm đẹp', 'Giáo dục / đào tạo', 'Y tế / sức khỏe', 'Tài chính / dịch vụ', 'Sản xuất / công nghiệp', 'Du lịch / khách sạn', 'Khác'];
  var DAT_TEN_DN_LOAI = ['', 'Công ty', 'Thương hiệu / shop', 'Cửa hàng', 'Hộ kinh doanh'];
  var CHON_NGAY_SU_KIEN = ['Cưới hỏi', 'Ăn hỏi / dạm ngõ', 'Khai trương', 'Nhập trạch (về nhà mới)', 'Động thổ / khởi công', 'Ký kết hợp đồng', 'Xuất hành', 'Mua xe'];
  function runDatTen(chat, toolId) {
    ensureScripts(['/can-chi.js?v=1'], function (err) {
      if (err || typeof CanChi === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-dat', 'không nạp được công cụ Đặt Tên.')); return; }
      inlStep(chat,
        T('js.shellui.cho-thay-xin-ho-cua-be', '<p>Cho thầy xin họ của bé và năm sinh của bé, bố, mẹ nhé.</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="flex:1;min-width:100px"><label>' + T('js.shellui.ho', 'Họ') + '</label><input type="text" id="inlDtHo" placeholder="' + T('js.shellui.nguyen', 'Nguyễn') + '"></div>') +
          ('<div class="fg" style="width:100px"><label>' + T('js.shellui.gioi-tinh-con', 'Giới tính con') + '</label><select id="inlDtGt"><option value="nam">' + T('js.shellui.be-trai', 'Bé trai') + '</option><option value="nu">' + T('js.shellui.be-gai', 'Bé gái') + '</option></select></div>') +
        '</div>' +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-con', 'Năm sinh con') + '</label><input type="number" id="inlDtNamCon" min="1900" max="2100" value="') + new Date().getFullYear() + '"></div>' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-bo', 'Năm sinh bố') + '</label><input type="number" id="inlDtNamBo" min="1900" max="2100"></div>') +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-me', 'Năm sinh mẹ') + '</label><input type="number" id="inlDtNamMe" min="1900" max="2100"></div>') +
        '</div>',
        T('js.shellui.xem-nen-menh', 'Xem nền mệnh →'), function (el, showErr) {
          var ho = document.getElementById('inlDtHo').value.trim();
          var gt = document.getElementById('inlDtGt').value;
          var namCon = parseInt(document.getElementById('inlDtNamCon').value);
          var namBo = parseInt(document.getElementById('inlDtNamBo').value);
          var namMe = parseInt(document.getElementById('inlDtNamMe').value);
          if (!ho || !namCon || !namBo || !namMe) { showErr(T('js.shellui.vui-long-nhap-du-ho-va', 'Vui lòng nhập đủ họ và năm sinh của con, bố, mẹ.')); return; }
          var iCon = CanChi.ccInfo(namCon);
          var gtLabel = gt === 'nu' ? T('js.shellui.be-gai', 'Bé gái') : T('js.shellui.be-trai', 'Bé trai');
          inlCollapse(el, '<p>' + esc(ho) + ' · ' + gtLabel + T('js.shellui.con-lcm6', ' · con ') + namCon + T('js.shellui.bo-lcm6', ' · bố ') + namBo + T('js.shellui.me-lcly', ' · mẹ ') + namMe + ' ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'dat-ten-con', data: { ho: ho, gioiTinh: gt, namCon: namCon, namBo: namBo, namMe: namMe } },
            label: T('js.shellui.dat-ten', 'Đặt tên ') + gtLabel + T('js.shellui.ho-4mdh', ' họ ') + ho + ' · ' + iCon.canChi,
            greeting: T('js.shellui.nen-menh-cua-be-da-san', 'Nền mệnh của bé đã sẵn sàng (con **') + esc(iCon.canChi) + '** · ' + esc(iCon.hanh) + (')' + T('js.shellui.ban-muon-toi-goi-y-ten', '. Bạn muốn tôi gợi ý tên theo hướng nào?')),
            chips: [T('js.shellui.goi-y-12-ten-hop-menh', 'Gợi ý 12 tên hợp mệnh kèm ý nghĩa'), T('js.shellui.ten-dem-nao-hop-cho-be', 'Tên đệm nào hợp cho bé?'), T('js.shellui.con-can-bo-ngu-hanh-gi', 'Con cần bổ ngũ hành gì?'), T('js.shellui.ten-hop-ca-tuoi-bo-va', 'Tên hợp cả tuổi bố và mẹ?')],
          });
        });
    });
  }
  function runDatTenDn(chat, toolId) {
    ensureScripts(['/can-chi.js?v=1'], function (err) {
      if (err || typeof CanChi === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-dat-o35j', 'không nạp được công cụ Đặt Tên Doanh Nghiệp.')); return; }
      var nganhOpts = DAT_TEN_DN_NGANH.map(function (n) { return '<option value="' + esc(n) + '">' + esc(optLabel(n)) + '</option>'; }).join('');
      var loaiOpts = DAT_TEN_DN_LOAI.map(function (n) { return '<option value="' + esc(n) + '">' + (n ? esc(optLabel(n)) : T('js.shellui.khong-chon', '— Không chọn —')) + '</option>'; }).join('');
      inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-chu', '<p>Cho thầy xin năm sinh chủ và ngành nghề của doanh nghiệp nhé.</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-chu', 'Năm sinh chủ') + '</label><input type="number" id="inlDdNam" min="1900" max="2100"></div>') +
          ('<div class="fg" style="flex:1;min-width:160px"><label>' + T('js.shellui.nganh-nghe', 'Ngành nghề') + '</label><select id="inlDdNganh">') + nganhOpts + '</select></div>' +
        '</div>' +
        '<div class="frow">' +
          ('<div class="fg" style="flex:1;min-width:120px"><label>' + T('js.shellui.ten-nguoi-chu-tuy-chon', 'Tên người chủ (tuỳ chọn)') + '</label><input type="text" id="inlDdTenChu"></div>') +
          ('<div class="fg" style="width:150px"><label>' + T('js.shellui.loai-hinh-tuy-chon', 'Loại hình (tuỳ chọn)') + '</label><select id="inlDdLoai">') + loaiOpts + '</select></div>' +
        '</div>' +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:140px"><label>' + T('js.shellui.ten-dang-can-nhac-tuy-chon', 'Tên đang cân nhắc (tuỳ chọn)') + '</label><input type="text" id="inlDdTenGoiY"></div></div>'),
        T('js.shellui.xem-nen-menh-chu', 'Xem nền mệnh chủ →'), function (el, showErr) {
          var tenChu = document.getElementById('inlDdTenChu').value.trim();
          var namChu = parseInt(document.getElementById('inlDdNam').value);
          var nganh = document.getElementById('inlDdNganh').value;
          var loaiHinh = document.getElementById('inlDdLoai').value;
          var tenGoiY = document.getElementById('inlDdTenGoiY').value.trim();
          if (!namChu || !nganh) { showErr(T('js.shellui.vui-long-nhap-nam-sinh-nguoi', 'Vui lòng nhập năm sinh người chủ và chọn ngành nghề.')); return; }
          var iChu = CanChi.ccInfo(namChu);
          inlCollapse(el, '<p>' + esc(optLabel(nganh)) + T('js.shellui.chu', ' · chủ ') + namChu + ' ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'dat-ten-dn', data: { tenChu: tenChu, namChu: namChu, nganh: nganh, loaiHinh: loaiHinh, tenGoiY: tenGoiY } },
            label: T('js.shellui.dat-ten-dn', 'Đặt tên DN · ') + optLabel(nganh) + T('js.shellui.chu', ' · chủ ') + G('canchi', iChu.canChi),
            greeting: T('js.shellui.nen-menh-chu-da-san-sang', 'Nền mệnh chủ đã sẵn sàng (chủ **') + esc(iChu.canChi) + '** · ' + esc(iChu.hanh) + T('js.shellui.nganh', ', ngành ') + esc(optLabel(nganh).toLowerCase()) + T('js.shellui.p-dong-ngoac-cham', '). ') + (tenGoiY ? T('js.shellui.ban-muon-toi-cham-ten', 'Bạn muốn tôi chấm tên **') + esc(tenGoiY) + T('js.shellui.hay-goi-y-ten-moi', '** hay gợi ý tên mới?') : T('js.shellui.ban-muon-toi-goi-y-ten-l4lz', 'Bạn muốn tôi gợi ý tên theo hướng nào?')),
            chips: tenGoiY
              ? [T('js.shellui.cham-ten-hop-menh-chu-va-nganh', 'Chấm tên "{ten}" hợp mệnh chủ và ngành không?', { ten: tenGoiY }), T('js.shellui.goi-y-5-ten-khac-hop-hon', 'Gợi ý 5 tên khác hợp hơn'), T('js.shellui.ten-nen-bo-ngu-hanh-gi', 'Tên nên bổ ngũ hành gì?'), T('js.shellui.slogan-nao-hop-voi-ten-nay', 'Slogan nào hợp với tên này?')]
              : [T('js.shellui.goi-y-5-ten-hop-menh-kem-y-nghia', 'Gợi ý 5 tên hợp mệnh kèm ý nghĩa'), T('js.shellui.ten-nen-bo-ngu-hanh-gi-cho-chu', 'Tên nên bổ ngũ hành gì cho chủ?'), T('js.shellui.ten-nao-hop-khi-chat-nganh-nay', 'Tên nào hợp khí chất ngành này?'), T('js.shellui.tranh-chu-am-nao-khi-dat-ten', 'Tránh chữ/âm nào khi đặt tên?')],
          });
        });
    });
  }
  function runChonNgay(chat, toolId) {
    ensureScripts(['/can-chi.js?v=1'], function (err) {
      if (err || typeof CanChi === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-chon', 'không nạp được công cụ Chọn Ngày Tốt.')); return; }
      var t = new Date();
      var suKienOpts = CHON_NGAY_SU_KIEN.map(function (s) { return '<option value="' + esc(s) + '">' + esc(optLabel(s)) + '</option>'; }).join('');
      var thangOpts = ''; for (var i = 1; i <= 12; i++) thangOpts += '<option value="' + i + '"' + (i === t.getMonth() + 1 ? ' selected' : '') + ('>' + T('js.shellui.thang-4nh6', 'Tháng') + ' ') + i + '</option>';
      inlStep(chat,
        T('js.shellui.con-dinh-lam-viec-gi-cho', '<p>Con định làm việc gì, cho ai, và tháng nào nhé.</p>') +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:150px"><label>' + T('js.shellui.viec-can-chon-ngay', 'Việc cần chọn ngày') + '</label><select id="inlCnSk">') + suKienOpts + '</select></div></div>' +
        '<div class="frow">' +
          ('<div class="fg" style="flex:1;min-width:120px"><label>' + T('js.shellui.ho-ten-chu-su', 'Họ tên chủ sự') + '</label><input type="text" id="inlCnHt"></div>') +
          ('<div class="fg" style="width:100px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlCnNs" min="1900" max="2100"></div>') +
        '</div>' +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.thang-du-dinh', 'Tháng dự định') + '</label><select id="inlCnThang">') + thangOpts + '</select></div>' +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.nam-690x', 'Năm') + '</label><input type="number" id="inlCnNam" min="1900" max="2100" value="') + t.getFullYear() + '"></div>' +
        '</div>',
        T('js.shellui.xem-nen-can-chi', 'Xem nền can chi →'), function (el, showErr) {
          var suKien = document.getElementById('inlCnSk').value;
          var hoTen = document.getElementById('inlCnHt').value.trim();
          var namSinh = parseInt(document.getElementById('inlCnNs').value);
          var thangNum = parseInt(document.getElementById('inlCnThang').value);
          var namNum = parseInt(document.getElementById('inlCnNam').value);
          if (!hoTen || !namSinh || !thangNum || !namNum) { showErr(T('js.shellui.vui-long-nhap-ho-ten-nam', 'Vui lòng nhập họ tên, năm sinh, tháng và năm dự định.')); return; }
          var info = CanChi.ccInfo(namSinh);
          inlCollapse(el, '<p>' + esc(optLabel(suKien)) + ' · ' + esc(hoTen) + ' · T' + thangNum + '/' + namNum + ' ✓</p>');
          Shell.setContext({
            toolId: toolId, scenario: { type: 'chon-ngay-tot', data: { suKien: suKien, hoTen: hoTen, namSinh: namSinh, thangNum: thangNum, namNum: namNum } },
            label: T('js.shellui.chon-ngay', 'Chọn ngày ') + optLabel(suKien) + ' · ' + hoTen + ' · T' + thangNum + '/' + namNum,
            greeting: T('js.shellui.da-lap-nen-cho-viec', 'Đã lập nền cho việc **') + esc(optLabel(suKien)) + T('js.shellui.chu-su-tuoi', '** (chủ sự tuổi **') + esc(info.canChi) + T('js.shellui.ban-muon-toi-tu-van-gi-p0lg', '**). Bạn muốn tôi tư vấn gì trước?'),
            chips: [T('js.shellui.ngay-nao-dep-nhat-trong-thang', 'Ngày nào đẹp nhất trong tháng này?'), T('js.shellui.gio-hoang-dao-cho-viec-nay', 'Giờ hoàng đạo cho việc này?'), T('js.shellui.ngay-nao-can-tuyet-doi-tranh', 'Ngày nào cần tuyệt đối tránh?'), T('js.shellui.huong-xuat-hanh-tot-trong-ngay', 'Hướng xuất hành tốt trong ngày đó?')],
          });
        });
    });
  }

  // ── kind:'draw' — rút quẻ/gieo quẻ, không cần ngày sinh ────────────────
  function runTarot(chat, toolId) {
    Shell.setContext({
      toolId: toolId, label: T('js.shellui.tarot-78-la', 'Tarot 78 Lá'), placeholder: T('js.shellui.hoi-thay-ve-la-bai-vua', 'Hỏi thầy về lá bài vừa rút…'),
      greeting: T('js.shellui.chao-ban-hoi-toi-ve-mot', 'Chào bạn. Hỏi tôi về một câu hỏi hay tình huống bạn đang gặp, tôi sẽ rút bài và luận giúp bạn — hoặc mở trang Tarot nếu muốn tự tay rút.'),
      chips: [T('js.shellui.major-arcana-khac-minor-arcana-the', 'Major Arcana khác Minor Arcana thế nào?'), T('js.shellui.la-bai-nguoc-nghia-la-gi', 'Lá bài ngược nghĩa là gì?'), T('js.shellui.nen-hoi-tarot-cau-hoi-kieu', 'Nên hỏi Tarot câu hỏi kiểu gì?')],
    });
  }
  function runOracle(chat, toolId) {
    Shell.setContext({
      toolId: toolId, label: T('js.shellui.oracle-phuong-dong', 'Oracle Phương Đông'), placeholder: T('js.shellui.hoi-thay-ve-the-vua-rut', 'Hỏi thầy về thẻ vừa rút…'),
      greeting: T('js.shellui.chao-ban-dinh-tam-roi-hoi', 'Chào bạn. Định tâm rồi hỏi tôi điều bạn đang trăn trở, tôi sẽ rút thẻ Oracle và luận giúp bạn — hoặc mở trang Oracle nếu muốn tự tay rút.'),
      chips: [T('js.shellui.oracle-khac-tarot-o-diem-nao', 'Oracle khác Tarot ở điểm nào?'), T('js.shellui.nen-hoi-oracle-cau-hoi-kieu', 'Nên hỏi Oracle câu hỏi kiểu gì?'), T('js.shellui.ngu-hanh-trong-oracle-nghia-la', 'Ngũ Hành trong Oracle nghĩa là gì?')],
    });
  }
  function runBoiBaiTay(chat, toolId) {
    Shell.setContext({
      toolId: toolId, label: T('js.shellui.boi-bai-tay', 'Bói Bài Tây'), placeholder: T('js.shellui.hoi-thay-ve-la-bai-vua', 'Hỏi thầy về lá bài vừa rút…'),
      greeting: T('js.shellui.chao-ban-hoi-toi-ve-mot-rpj1', 'Chào bạn. Hỏi tôi về một câu hỏi hay tình huống bạn đang gặp, tôi sẽ rút bài Tây và luận giúp bạn — hoặc mở trang Bói Bài Tây nếu muốn tự tay rút.'),
      chips: [T('js.shellui.4-chat-bai-nghia-la-gi', '4 chất bài nghĩa là gì?'), T('js.shellui.boi-bai-tay-khac-tarot-ra', 'Bói bài Tây khác Tarot ra sao?'), T('js.shellui.nen-hoi-cau-hoi-kieu-gi', 'Nên hỏi câu hỏi kiểu gì khi rút bài?')],
    });
  }
  function runKinhDich(chat, toolId) {
    ensureScripts(['/tools-shared/kinh-dich.js?v=8', '/tools-shared/kinh-dich-hao.js?v=2', '/tools-shared/kinh-dich-doc.js?v=2'], function (err) {
      if (err || typeof KinhDichTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-kinh', 'không nạp được công cụ Kinh Dịch.')); return; }
      inlStep(chat,
        T('js.shellui.con-muon-hoi-viec-gi-tuy', '<p>Con muốn hỏi việc gì (tuỳ chọn), rồi thầy gieo quẻ cho con — 6 hào một lượt.</p>') +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:160px"><label>' + T('js.shellui.cau-hoi-tuy-chon', 'Câu hỏi (tuỳ chọn)') + '</label><input type="text" id="inlKdCauHoi" maxlength="100" placeholder="' + T('js.shellui.vd-viec-nay-nen-tien-hay', 'VD: Việc này nên tiến hay lui?') + '"></div></div>'),
        T('js.shellui.gieo-que-6-hao', 'Gieo quẻ (6 hào) →'), function (el, showErr) {
          var cHoi = document.getElementById('inlKdCauHoi').value.trim();
          // Cùng công thức gieo 3 đồng xu/hào của toss() trang thật (app-kinh-
          // dich.html) — chỉ bỏ hoạt cảnh lật xu từng hào, gieo đủ 6 hào một
          // lượt cho hợp bong bóng chat.
          var lines = [];
          for (var i = 0; i < 6; i++) {
            var val = [0, 1, 2].map(function () { return Math.random() < 0.5 ? 3 : 2; }).reduce(function (a, b) { return a + b; }, 0);
            lines.push({ val: val, yang: val === 7 || val === 9, changing: val === 6 || val === 9 });
          }
          var r = KinhDichTool.resolve(lines);
          inlCollapse(el, T('js.shellui.da-gieo-du-6-hao', '<p>Đã gieo đủ 6 hào ✓</p>'));
          var d = KinhDichTool.railData(r, cHoi, lines);
          Shell.setContext({
            toolId: toolId, scenario: { type: 'kinh-dich', data: d },
            label: T('js.shellui.gieo-que', 'Gieo quẻ · ') + G('que', r.que.n) + (r.cQue ? ' → ' + G('que', r.cQue.n) : ''),
            greeting: T('js.shellui.que-da-lap-que-chinh', 'Quẻ đã lập — quẻ chính **') + G('que', r.que.n) + '** (' + r.que.zh + ')' + (r.cQue ? T('js.shellui.que-bien', ', quẻ biến **') + G('que', r.cQue.n) + '**' : T('js.shellui.khong-hao-dong', ' (không hào động)')) + T('js.shellui.toi-se-luan-theo-cau-hoi', '. Tôi sẽ luận theo câu hỏi của bạn.'),
            chips: [T('js.shellui.luan-que-nay-cho-cau-hoi', 'Luận quẻ này cho câu hỏi của tôi'), T('js.shellui.hao-dong-noi-len-dieu-gi', 'Hào động nói lên điều gì?'), T('js.shellui.que-bien-cho-thay-xu-huong', 'Quẻ biến cho thấy xu hướng nào?'), T('js.shellui.nen-hanh-dong-the-nao-luc', 'Nên hành động thế nào lúc này?')],
          });
        });
    });
  }
  function runMaiHoa(chat, toolId) {
    ensureScripts(['/tools-shared/mai-hoa.js?v=6', '/tools-shared/kinh-dich.js?v=8', '/tools-shared/kinh-dich-hao.js?v=2'], function (err) {
      if (err || typeof MaiHoaTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-mai', 'không nạp được công cụ Mai Hoa.')); return; }
      inlStep(chat,
        T('js.shellui.thay-lap-que-theo-gio-hien', '<p>Thầy lập quẻ theo giờ hiện tại, hoặc con nghĩ một con số bất kỳ cho thầy gieo theo số đó — con muốn cách nào?</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:160px"><label>' + T('js.shellui.cach-gieo', 'Cách gieo') + '</label><select id="inlMhMode"><option value="gio">' + T('js.shellui.theo-gio-hien-tai', 'Theo giờ hiện tại') + '</option><option value="so">' + T('js.shellui.theo-mot-con-so', 'Theo một con số') + '</option></select></div>') +
          ('<div class="fg" style="width:120px"><label>' + T('js.shellui.con-so', 'Con số') + '</label><input type="number" id="inlMhSo" min="1" step="1" placeholder="' + T('js.shellui.vd-27', 'VD: 27') + '" disabled></div>') +
        '</div>' +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:160px"><label>' + T('js.shellui.cau-hoi-tuy-chon', 'Câu hỏi (tuỳ chọn)') + '</label><input type="text" id="inlMhCauHoi" maxlength="100"></div></div>'),
        T('js.shellui.lap-que', 'Lập quẻ →'), function (el, showErr) {
          var mode = document.getElementById('inlMhMode').value;
          var cHoi = document.getElementById('inlMhCauHoi').value.trim();
          var g = mode === 'so' ? MaiHoaTool.gieoTheoSo(document.getElementById('inlMhSo').value) : MaiHoaTool.gieoTheoGio();
          if (!g.ok) { showErr(g.error); return; }
          var r = MaiHoaTool.resolve(g);
          if (!r.ok) { showErr(r.error || T('js.shellui.khong-lap-duoc-que', 'Không lập được quẻ.')); return; }
          inlCollapse(el, T('js.shellui.da-lap-que', '<p>Đã lập quẻ ✓</p>'));
          var d = MaiHoaTool.railData(r, cHoi);
          var tenChinh = r.chinh.que ? G('que', r.chinh.que.q.n) : '';
          Shell.setContext({
            toolId: toolId, scenario: { type: 'mai-hoa', data: d },
            label: 'Mai Hoa · ' + tenChinh + ' — ' + G('maihoa', r.ketLuan.ten),
            greeting: T('js.shellui.que-da-lap-the', 'Quẻ đã lập — Thể **') + G('quai', r.the.n) + '** (' + G('hanh', r.the.hanh) + (')' + T('js.shellui.dung', ', Dụng **')) + G('quai', r.dung.n) + '** (' + G('hanh', r.dung.hanh) + (')' + T('js.shellui.tuc', ', tức **')) + G('maihoa', r.ketLuan.ten) + T('js.shellui.toi-se-luan-theo-cau-hoi-n3t1', '**. Tôi sẽ luận theo câu hỏi của bạn.'),
            chips: [T('js.shellui.luan-que-nay-cho-cau-hoi', 'Luận quẻ này cho câu hỏi của tôi'), T('js.shellui.the-bi-dung-khac-thi-nen', 'Thể bị Dụng khắc thì nên làm gì?'), T('js.shellui.ho-quai-cho-thay-khuc-giua', 'Hỗ quái cho thấy khúc giữa ra sao?'), T('js.shellui.bien-quai-noi-ket-cuc-the', 'Biến quái nói kết cục thế nào?')],
          });
        });
      var modeSel = document.getElementById('inlMhMode');
      if (modeSel) modeSel.addEventListener('change', function () {
        var so = document.getElementById('inlMhSo');
        if (so) { so.disabled = modeSel.value !== 'so'; if (!so.disabled) so.focus(); }
      });
    });
  }
  function runKyMon(chat, toolId) {
    ensureScripts(['/tools-shared/ky-mon.js?v=6'], function (err) {
      if (err || typeof KyMonTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-ky', 'không nạp được công cụ Kỳ Môn.')); return; }
      inlStep(chat,
        T('js.shellui.de-trong-la-thay-lap-ban', '<p>Để trống là thầy lập bàn theo giờ hiện tại — hoặc con chọn giờ khác và câu hỏi (tuỳ chọn).</p>') +
        ('<div class="frow"><div class="fg" style="width:190px"><label>' + T('js.shellui.thoi-diem-tuy-chon', 'Thời điểm (tuỳ chọn)') + '</label><input type="datetime-local" id="inlKmT"></div></div>') +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:160px"><label>' + T('js.shellui.cau-hoi-tuy-chon', 'Câu hỏi (tuỳ chọn)') + '</label><input type="text" id="inlKmCauHoi" maxlength="100"></div></div>'),
        T('js.shellui.lap-ban-ky-mon', 'Lập bàn Kỳ Môn →'), function (el, showErr) {
          var raw = document.getElementById('inlKmT').value;
          var cHoi = document.getElementById('inlKmCauHoi').value.trim();
          var q = raw ? '?t=' + encodeURIComponent(new Date(raw).toISOString()) : '';
          fetch('/api/qimen' + q, { headers: { accept: 'application/json' } })
            .then(function (r) { return r.json(); })
            .then(function (b) {
              if (!b || !b.ok) throw new Error((b && b.error) || T('js.shellui.khong-dung-duoc-ban', 'Không dựng được bàn.'));
              inlCollapse(el, T('js.shellui.da-lap-ban', '<p>Đã lập bàn ✓</p>'));
              var d = Object.assign({}, b.rail, { cauHoi: cHoi });
              var doNhat = b.cungs.filter(function (c) { return c.hang === 1; })[0];
              Shell.setContext({
                toolId: toolId, scenario: { type: 'ky-mon', data: d },
                label: T('js.shellui.ky-mon', 'Kỳ Môn · ') + KMC(b.cuc) + T('js.shellui.giox', ' · giờ ') + G('canchi', b.canChi.gio),
                greeting: T('js.shellui.ban-da-lap', 'Bàn đã lập — **') + KMC(b.cuc) + T('js.shellui.tiet', '**, tiết ') + G('lich', b.tietKhi) + ' ' + G('kymon', b.nguyen) + T('js.shellui.truc-phu', ', trực phù **') + G('kymon', b.trucPhu) + T('js.shellui.truc-su', '**, trực sử **') + G('kymon', b.trucSu) + T('js.shellui.p-cham-dam', '**.') + (doNhat ? T('js.shellui.huong-xep-hang-cao-nhat-la', ' Hướng xếp hạng cao nhất là **') + G('huong', doNhat.huong) + T('js.shellui.p-cham-dam', '**.') : '') + T('js.shellui.toi-se-luan-theo-viec-ban', ' Tôi sẽ luận theo việc bạn hỏi.'),
                chips: [T('js.shellui.viec-cua-toi-nen-di-huong', 'Việc của tôi nên đi hướng nào?'), T('js.shellui.gio-nay-hop-lam-viec-gi', 'Giờ này hợp làm việc gì nhất?'), T('js.shellui.huong-nao-phai-tranh-va-vi', 'Hướng nào phải tránh và vì sao?'), T('js.shellui.truc-phu-truc-su-noi-len', 'Trực phù trực sử nói lên điều gì?')],
              });
            })
            .catch(function (e) { showErr(e.message || T('js.shellui.khong-dung-duoc-ban-ky-mon', 'Không dựng được bàn Kỳ Môn.')); });
        });
    });
  }
  function runLucNham(chat, toolId) {
    ensureScripts(['/tools-shared/luc-nham.js?v=5', '/tools-shared/dai-luc-nham.js?v=3'], function (err) {
      if (err || typeof LucNhamTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-cu-luc', 'không nạp được công cụ Lục Nhâm.')); return; }
      var t = new Date();
      var curGio = Math.floor(((t.getHours() * 60 + 60) % (24 * 60)) / 120) % 12;
      var gioOpts = SHARE_CHI.map(function (n, i) { return '<option value="' + i + '"' + (i === curGio ? ' selected' : '') + ('>' + T('js.shellui.gio', 'Giờ') + ' ') + G('chi', n) + ' (' + SHARE_GIO[i] + ')</option>'; }).join('');
      inlStep(chat,
        T('js.shellui.con-muon-lap-khoa-luc-nham', '<p>Con muốn lập khóa Lục Nhâm cho ngày giờ nào?</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:74px"><label>' + T('js.shellui.ngay-5amy', 'Ngày') + '</label><input type="number" id="inlLnD" min="1" max="31" value="') + t.getDate() + '"></div>' +
          ('<div class="fg" style="width:82px"><label>' + T('js.shellui.thang-4nh6', 'Tháng') + '</label><input type="number" id="inlLnM" min="1" max="12" value="') + (t.getMonth() + 1) + '"></div>' +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.nam-690x', 'Năm') + '</label><input type="number" id="inlLnY" min="1900" max="2100" value="') + t.getFullYear() + '"></div>' +
        '</div>' +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:170px"><label>' + T('js.shellui.gio-can-xem', 'Giờ cần xem') + '</label><select id="inlLnGio">') + gioOpts + '</select></div></div>',
        T('js.shellui.lap-khoa-luc-nham', 'Lập khóa Lục Nhâm →'), function (el, showErr) {
          var _d = document.getElementById('inlLnD').value, _m = document.getElementById('inlLnM').value, _y = document.getElementById('inlLnY').value;
          var _g = +document.getElementById('inlLnGio').value || 0;
          var r = LucNhamTool.compute(_d, _m, _y, _g);
          if (!r.ok) { showErr(r.error); return; }
          if (typeof DaiLucNham === 'undefined' || !DaiLucNham.ve) { showErr(T('js.shellui.khong-dung-duoc-khoa-luc-nham', 'Không dựng được khóa Lục Nhâm.')); return; }
          inlCollapse(el, T('js.shellui.dang-lap-khoa', '<p>Đang lập khóa…</p>'));
          var hh = (_g * 2) % 24;
          var khiTu = new Date(Date.UTC(+_y, +_m - 1, +_d, hh - 7, 0, 0));
          DaiLucNham.ve(document.createElement('div'), khiTu).then(function (j) {
            if (!j) { showErr(T('js.shellui.khong-dung-duoc-khoa-luc-nham-ddel', 'Không dựng được khóa Lục Nhâm — số liệu chưa verify được lúc này.')); return; }
            var k = j.khoa, so = k.tamTruyen[0];
            // Tên/cụm của khóa theo ngôn ngữ (W30e): module v3 có `DaiLucNham.tr`; thiếu ⇒ chữ Việt của engine.
            var LNT = DaiLucNham.tr || null;
            inlCollapse(el, T('js.shellui.ngay', '<p>Ngày <b>') + _d + '/' + _m + '/' + _y + T('js.shellui.gio-r1j8', '</b> · giờ <b>') + G('canchi', k.canChi.gio) + '</b> ✓</p>');
            Shell.setContext({
              toolId: toolId, scenario: { type: 'luc-nham', data: Object.assign({ ngayDL: r.data.ngayDL, gio: r.data.gio }, j.rail) },
              label: T('js.shellui.luc-nham', 'Lục Nhâm · ') + G('canchi', k.canChi.ngay) + T('js.shellui.gio-3uxy', ' giờ ') + G('canchi', k.canChi.gio),
              greeting: T('js.shellui.da-lap-khoa-dai-luc-nham', 'Đã lập khóa **Đại Lục Nhâm** — ngày ') + G('canchi', k.canChi.ngay) + T('js.shellui.gio-hxu5', ', giờ ') + G('canchi', k.canChi.gio) + T('js.shellui.p-phay', ', ') + (LNT ? LNT.truDem(k) : k.truDem) + T('js.shellui.thu-truyen-theo-phep', '. Thủ truyền theo phép **') + (LNT ? LNT.phap(k.phap).ten : k.phap.ten) + T('js.shellui.so-truyen', '**, sơ truyền **') + G('chi', so.chi) + ' · ' + (LNT ? LNT.tuong(so.ma, so.tuong) : so.tuong) + T('js.shellui.ban-muon-hoi-viec-gi', '**. Bạn muốn hỏi việc gì?'),
              chips: [T('js.shellui.viec-nay-thanh-hay-bai', 'Việc này thành hay bại?'), T('js.shellui.bao-gio-co-ket-qua', 'Bao giờ có kết quả?'), T('js.shellui.nen-tien-hay-nen-lui', 'Nên tiến hay nên lui?'), T('js.shellui.tam-truyen-noi-gi-ve-dien', 'Tam truyền nói gì về diễn tiến?')],
            });
          }).catch(function () { showErr(T('js.shellui.khong-dung-duoc-khoa-luc-nham-s764', 'Không dựng được khóa Lục Nhâm. Thử lại giúp con nhé.')); });
        });
    });
  }

  // ── Bước 18: hạ tầng dùng chung cho nhóm ảnh/tướng thuật TRẢ PHÍ ───────
  // `PAID_PRODUCT_BY_TOOL`: toolId (khoá SHELL_ACTIVE, cũng là khoá
  // INLINE_TOOLS) → đúng chuỗi `product` mà `TuviPaywall.init()`/
  // `generateToolSlug()` của TRANG THẬT dùng — đọc từng trang, không suy.
  var PAID_PRODUCT_BY_TOOL = {
    'dien-tuong': 'dien-tuong',
    'khi-sac': 'khi-sac',
    'nhan-tuong': 'nhan-tuong',
    'thu-tuong': 'thu-tuong',
    'personal-color': 'personal-color',
    'da-lieu-ai': 'da-lieu-ai',
    'trang-diem-phan-tich': 'trang-diem-phan-tich',
    'kieu-toc-phan-tich': 'kieu-toc-phan-tich',
    'ban-lam-viec': 'ban-lam-viec',
    'cua-hang-phong-thuy': 'cua-hang-phong-thuy',
    'phong-thuy': 'phong-thuy',
    'but-tuong': 'but-tuong',
    'mau-sac-hop-menh': 'mau-sac-hop-menh',
    'trang-phuc-theo-ngay': 'trang-phuc-theo-ngay',
  };
  // 🪤 Bẫy tiền thật: `TuviPaywall.init({product})` ghi vào biến MODULE-LEVEL
  // `_cfg` bên trong tuvi-paywall.js — không có getter, không có ngăn xếp.
  // `_price()`/lượt trừ Lượng bên trong `requireCredits()` đọc `_cfg.product`
  // tại THỜI ĐIỂM GỌI. Trang GỐC (nơi rail đang mở) có thể đã tự
  // `TuviPaywall.init({product:'X'})` một lần lúc tải trang (36/53 trang
  // dùng tuvi-paywall.js) — gọi `.init({product:'Y'})` cho tool vừa chuyển
  // inline sẽ ĐÈ mất `_cfg` của trang gốc. Nút "Phân tích" GỐC của trang đó
  // KHÔNG tự gọi lại `.init()` mỗi lần bấm (chỉ 1 lần lúc tải trang) — bấm
  // nó SAU khi rail đã đổi `_cfg` sẽ tính/trừ theo GIÁ CỦA TOOL KHÁC. Vá:
  // gọi lại `.init()` với đúng sản phẩm của TRANG GỐC (`ACTIVE`) ngay khi
  // luồng trả phí inline kết thúc — thành công lẫn lỗi đều phải gọi.
  function paidToolInit(toolId) {
    if (typeof TuviPaywall === 'undefined') return;
    TuviPaywall.init({ product: PAID_PRODUCT_BY_TOOL[toolId] || toolId });
  }
  function restorePaywallCfg() {
    var p = PAID_PRODUCT_BY_TOOL[ACTIVE];
    if (p && typeof TuviPaywall !== 'undefined' && TuviPaywall.init) TuviPaywall.init({ product: p });
  }
  // Đọc luồng SSE `data: {t:...}` / `[DONE]` / `{err}` — Y HỆT vòng lặp lặp
  // lại nguyên văn ở cả 5 trang ảnh/tướng thuật dùng SSE (dien-tuong/khi-sac/
  // nhan-tuong/thu-tuong/but-tuong), gộp một chỗ thay vì chép 5 lần.
  // Lỗi HTTP không-200 từ /api/tuong-mat·/api/but-tuong: trang thật đọc
  // `d.error` trong body JSON trước khi rơi về mã trạng thái — SSE chỉ mở
  // sau khi qua được cửa này.
  function resErrMsg(res) {
    return res.json().catch(function () { return {}; }).then(function (d) { return d.error || T('js.shellui.loi', 'Lỗi ') + res.status; });
  }
  function sseStream(res, onToken) {
    var reader = res.body.getReader(), dec = new TextDecoder();
    var full = '', buf = '';
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) return full;
        buf += dec.decode(r.value, { stream: true });
        var lines = buf.split('\n'); buf = lines.pop() || '';
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i];
          if (line.indexOf('data: ') !== 0) continue;
          var raw = line.slice(6).trim();
          if (raw === '[DONE]') break;
          try {
            var j = JSON.parse(raw);
            if (j.err) throw new Error(j.err);
            if (j.t) { full += j.t; if (onToken) onToken(full); }
          } catch (e) { if (e.message && e.message.indexOf('JSON') === -1) throw e; }
        }
        return pump();
      });
    }
    return pump();
  }
  // Bong bóng "đang phân tích…" tự cập nhật khi SSE đổ chữ về — dùng `mdLite`
  // (cùng bộ dựng markdown rail chat đang dùng cho lời chào), KHÔNG phải
  // `renderMarkdown()` riêng của từng trang (khối `[TỐT|CẢNH BÁO]` → thẻ
  // `.fb-card` — dựng lại đúng thẻ đó trong 1 bong bóng chat hẹp là việc
  // khác, cố ý đơn giản hoá về văn bản thuần).
  function inlStreamBubble(chat) {
    var id = 'inlS' + (++_inlSeq);
    var el = inlBubble(chat, id, T('js.shellui.dang-phan-tich', '<p><i>Đang phân tích…</i></p>'));
    return {
      update: function (text) { inlCollapse(el, mdLite(text)); chat.scrollTop = chat.scrollHeight; },
      el: el,
    };
  }
  // Bong bóng chọn ẢNH — `<input type=file accept=image/*>` (mobile tự mở
  // Camera/Thư viện, KHÔNG dựng `<video>` xem trước sống). `extraHtml` là
  // field phụ tuỳ tool (năm sinh, giới tính…), ghép vào CÙNG bong bóng.
  function inlPhotoBubble(chat, introHtml, extraHtml, btnLabel, onSubmit) {
    var id = 'inlP' + (++_inlSeq);
    var el = inlBubble(chat, id, introHtml +
      '<div class="frow" style="margin-top:6px"><input type="file" accept="image/*" id="' + id + '-file"></div>' +
      '<div id="' + id + '-prev"></div>' +
      extraHtml +
      '<button class="btn-go" type="button" id="' + id + '-go" style="width:auto;padding:9px 16px;font-size:13px;margin-top:6px" disabled>' + esc(btnLabel) + '</button>' +
      '<p id="' + id + '-err" style="display:none;color:#c0392b;font-size:12px;margin-top:6px"></p>');
    var photo = null;
    var fileEl = document.getElementById(id + '-file');
    var goEl = document.getElementById(id + '-go');
    fileEl.addEventListener('change', function () {
      var f = fileEl.files && fileEl.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var dataUrl = String(rd.result);
        photo = { base64: dataUrl.split(',')[1], mediaType: f.type || 'image/jpeg', dataUrl: dataUrl };
        var prev = document.getElementById(id + '-prev');
        if (prev) prev.innerHTML = '<img src="' + dataUrl + '" style="max-width:140px;max-height:140px;border-radius:8px;display:block;margin-top:6px">';
        if (goEl) goEl.disabled = false;
      };
      rd.readAsDataURL(f);
    });
    var busy = false;
    goEl.addEventListener('click', function () {
      if (busy || !photo) return;
      busy = true; goEl.disabled = true;
      var showErr = function (msg) {
        busy = false; if (goEl) goEl.disabled = false;
        var e = document.getElementById(id + '-err');
        if (e) { e.textContent = msg || T('js.shellui.co-loi-thu-lai-giup-con', 'Có lỗi, thử lại giúp con nhé.'); e.style.display = 'block'; }
      };
      try { onSubmit(photo, el, showErr); } catch (e) { showErr(e && e.message); }
    });
    return el;
  }
  // Điền giá THẬT (Lượng + VNĐ) vào nút bấm SAU khi bong bóng đã hiện — luật
  // "VNĐ là giá CHÍNH ở mọi câu nói giá cho khách" (CLAUDE.md). `requireCredits`
  // KHÔNG hỏi xác nhận trước khi trừ khi đủ số dư — giá trên nút là lần DUY
  // NHẤT khách thấy số trước khi bị trừ, không phải chi tiết trang trí.
  function paidBtnPrice(product, bubbleEl, baseLabel) {
    ensureScripts(['/tool-prices.js?v=13'], function () {
      if (typeof window.ToolPrices === 'undefined' || !window.ToolPrices.load) return;
      window.ToolPrices.load().then(function () {
        var cost = window.ToolPrices.get(product);
        if (cost == null) return;
        var btn = bubbleEl.querySelector('.btn-go');
        if (!btn) return;
        var vnd = window.ToolPrices.vndLabel(cost);
        btn.textContent = baseLabel + ' — ' + cost + T('js.shellui.luong-mo12', ' Lượng') + (vnd ? ' (' + vnd + ')' : '');
      }, function () {});
    });
  }

  // ── SSE (dien-tuong/khi-sac/nhan-tuong/thu-tuong) — ảnh → /api/tuong-mat,
  // đọc luồng chữ đổ thẳng vào MỘT bong bóng chat. Rail context CHỈ đặt 1 lần
  // lúc mở (y hệt cả 4 trang thật — không trang nào gọi lại setContext() sau
  // khi có kết quả), streamed text ở lại trong lịch sử chat làm "kết quả".
  function runTuongMatSSE(chat, toolId, opts) {
    ensureScripts(['/auth.js?v=15', '/tuvi-paywall.js?v=54'], function (err) {
      if (err || typeof TuviPaywall === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-thanh-toan', 'không nạp được cổng thanh toán.')); return; }
      Shell.setContext({ toolId: toolId, label: opts.label, placeholder: opts.placeholder, greeting: opts.greeting, chips: opts.chips });
      var bubble = inlPhotoBubble(chat, '<p>' + esc(opts.uploadHint) + '</p>', '', T('js.shellui.phan-tich', 'Phân tích →'), function (photo, bubbleEl, showErr) {
        inlCollapse(bubbleEl, T('js.shellui.anh-da-gui', '<p>Ảnh đã gửi ✓</p>'));
        paidToolInit(toolId);
        var slug = TuviPaywall.generateToolSlug(opts.product);
        TuviPaywall.requireCredits(slug, function () {
          var stream = inlStreamBubble(chat);
          var body = { image: photo.base64, mediaType: photo.mediaType, action: opts.action };
          for (var k in opts.bodyExtra) body[k] = opts.bodyExtra[k];
          return fetch('/api/tuong-mat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            .then(function (res) {
              if (!res.ok) return resErrMsg(res).then(function (m) { throw new Error(m); });
              return sseStream(res, function (partial) { stream.update(partial); });
            })
            .then(function (full) {
              if (!full) throw new Error(T('js.shellui.khong-co-ket-qua', 'Không có kết quả.'));
              stream.update(full);
              if (window.Shell && Shell.setShareable) Shell.setShareable({ kind: 'text', toolId: toolId, title: opts.shareTitle, text: full });
            })
            .catch(function (e) { stream.update(T('js.shellui.xin-loi', 'Xin lỗi, ') + esc((e && e.message) || T('js.shellui.khong-phan-tich-duoc-thu-lai', 'không phân tích được, thử lại giúp con nhé.'))); })
            .then(function () { restorePaywallCfg(); });
        });
      });
      paidBtnPrice(opts.product, bubble, T('js.shellui.phan-tich-ogw9', 'Phân tích'));
    });
  }
  function runDienTuong(chat, toolId) {
    runTuongMatSSE(chat, toolId, {
      product: 'dien-tuong', action: 'dien-tuong', bodyExtra: { irisNote: null, geoNote: null },
      label: T('js.paywall.dien-tuong', 'Diện Tướng'), placeholder: T('js.shellui.hoi-thay-ve-tuong-mat', 'Hỏi thầy về tướng mặt…'),
      greeting: T('js.shellui.chao-ban-gui-anh-khuon-mat', 'Chào bạn. Gửi ảnh khuôn mặt ngay trong chat, tôi sẽ phân tích theo nhân tướng học cổ pháp. Sau khi có kết quả, cứ hỏi tôi thêm bất cứ điều gì.'),
      chips: [T('js.shellui.tam-dinh-la-gi', 'Tam Đình là gì?'), T('js.shellui.ngu-quan-gom-nhung-gi', 'Ngũ Quan gồm những gì?'), T('js.shellui.tuong-mat-co-thay-doi-duoc', 'Tướng mặt có thay đổi được không?')],
      uploadHint: T('js.shellui.gui-anh-khuon-mat-cua-con', 'Gửi ảnh khuôn mặt của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      shareTitle: T('js.shellui.dien-tuong-cua-toi', 'Diện Tướng của tôi'),
    });
  }
  function runKhiSac(chat, toolId) {
    runTuongMatSSE(chat, toolId, {
      product: 'khi-sac', action: 'khi-sac', bodyExtra: {},
      label: T('js.shellui.khi-sac', 'Khí Sắc'), placeholder: T('js.shellui.hoi-thay-ve-khi-sac', 'Hỏi thầy về khí sắc…'),
      greeting: T('js.shellui.chao-ban-gui-anh-khuon-mat-4w3x', 'Chào bạn. Gửi ảnh khuôn mặt ngay trong chat, tôi sẽ luận khí sắc theo Ma Y Thần Tướng. Sau khi có kết quả, cứ hỏi tôi thêm bất cứ điều gì.'),
      chips: [T('js.shellui.an-duong-la-gi', 'Ấn Đường là gì?'), T('js.shellui.5-sac-ngu-hanh-nghia-la', '5 sắc Ngũ Hành nghĩa là gì?'), T('js.shellui.khi-sac-khac-dien-tuong-the', 'Khí sắc khác Diện Tướng thế nào?')],
      uploadHint: T('js.shellui.gui-anh-khuon-mat-gan-day', 'Gửi ảnh khuôn mặt gần đây (không trang điểm đậm) của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      shareTitle: T('js.shellui.khi-sac-cua-toi', 'Khí Sắc của tôi'),
    });
  }
  function runNhanTuong(chat, toolId) {
    runTuongMatSSE(chat, toolId, {
      product: 'nhan-tuong', action: 'nhan-tuong', bodyExtra: { irisNote: null },
      label: T('js.paywall.nhan-tuong', 'Nhãn Tướng'), placeholder: T('js.shellui.hoi-thay-ve-nhan-tuong', 'Hỏi thầy về nhãn tướng…'),
      greeting: T('js.shellui.chao-ban-gui-anh-khuon-mat-ixs1', 'Chào bạn. Gửi ảnh khuôn mặt ngay trong chat, tôi sẽ zoom vào đôi mắt và phân tích theo Nhãn Pháp cổ truyền. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.phuong-nhan-la-gi', 'Phượng nhãn là gì?'), T('js.shellui.tam-bach-nhan-co-y-nghia', 'Tam Bạch Nhãn có ý nghĩa gì?'), T('js.shellui.anh-mat-noi-len-dieu-gi', 'Ánh mắt nói lên điều gì?')],
      uploadHint: T('js.shellui.gui-anh-can-vung-mat-nhin', 'Gửi ảnh cận vùng mắt (nhìn thẳng, đủ sáng) của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      shareTitle: T('js.shellui.nhan-tuong-cua-toi', 'Nhãn Tướng của tôi'),
    });
  }
  function runThuTuong(chat, toolId) {
    runTuongMatSSE(chat, toolId, {
      product: 'thu-tuong', action: 'thu-tuong', bodyExtra: { geoNote: null },
      label: T('js.paywall.thu-tuong', 'Thủ Tướng'), placeholder: T('js.shellui.hoi-thay-ve-thu-tuong', 'Hỏi thầy về thủ tướng…'),
      greeting: T('js.shellui.chao-ban-gui-anh-long-ban', 'Chào bạn. Gửi ảnh lòng bàn tay ngay trong chat (xòe phẳng, hướng lên), tôi sẽ phân tích theo thủ tướng học cổ pháp. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.tam-dai-chi-la-gi', 'Tam Đại Chỉ là gì?'), T('js.shellui.duong-van-menh-noi-len-dieu', 'Đường vận mệnh nói lên điều gì?'), T('js.shellui.tay-thuan-va-tay-khong-thuan', 'Tay thuận và tay không thuận khác nhau thế nào?')],
      uploadHint: T('js.shellui.gui-anh-long-ban-tay-xoe', 'Gửi ảnh lòng bàn tay (xòe phẳng, hướng lên) của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      shareTitle: T('js.shellui.thu-tuong-cua-toi', 'Thủ Tướng của tôi'),
    });
  }

  // ── JSON một lần (personal-color/da-lieu-ai/trang-diem/kieu-toc) — ảnh →
  // /api/tuong-mat, kết quả JSON. Trang thật gọi LẠI Shell.setContext() sau
  // khi có kết quả (label/greeting/chips theo đúng response) — replay y hệt.
  function runTuongMatJSON(chat, toolId, opts) {
    ensureScripts(['/auth.js?v=15', '/tuvi-paywall.js?v=54'], function (err) {
      if (err || typeof TuviPaywall === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-thanh-toan', 'không nạp được cổng thanh toán.')); return; }
      Shell.setContext({ toolId: toolId, label: opts.label, placeholder: opts.placeholder, greeting: opts.greeting, chips: opts.chips });
      var bubble = inlPhotoBubble(chat, '<p>' + esc(opts.uploadHint) + '</p>', opts.extraFieldsHtml || '', T('js.shellui.phan-tich', 'Phân tích →'), function (photo, bubbleEl, showErr) {
        var fields = opts.readExtra ? opts.readExtra() : {};
        if (opts.validate && !opts.validate(fields)) { showErr(opts.validateMsg); return; }
        inlCollapse(bubbleEl, T('js.shellui.anh-da-gui', '<p>Ảnh đã gửi ✓</p>'));
        paidToolInit(toolId);
        var slug = TuviPaywall.generateToolSlug(opts.product);
        TuviPaywall.requireCredits(slug, function () {
          var pending = inlBubble(chat, 'inlJ' + (++_inlSeq), T('js.shellui.dang-phan-tich', '<p><i>Đang phân tích…</i></p>'));
          var body = { action: opts.action, image: photo.base64, mediaType: photo.mediaType };
          var extra = opts.bodyExtra ? opts.bodyExtra(fields) : {};
          for (var k in extra) body[k] = extra[k];
          var headers = { 'Content-Type': 'application/json' };
          if (opts.auth) { var tok = getToken(); if (tok) headers['Authorization'] = 'Bearer ' + tok; }
          return fetch('/api/tuong-mat', { method: 'POST', headers: headers, body: JSON.stringify(body) })
            .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
            .then(function (r) {
              if (!r.ok || r.data.error) throw new Error(r.data.error || T('js.shellui.loi-phan-tich', 'Lỗi phân tích.'));
              var ctx = opts.buildContext(r.data);
              Shell.setContext({ toolId: toolId, label: ctx.label, greeting: ctx.greeting, chips: ctx.chips });
            })
            .catch(function (e) { inlCollapse(pending, T('js.shellui.xin-loi-fxsy', '<p>Xin lỗi, ') + esc((e && e.message) || T('js.shellui.khong-phan-tich-duoc-thu-lai', 'không phân tích được, thử lại giúp con nhé.')) + '</p>'); })
            .then(function () { restorePaywallCfg(); });
        });
      });
      paidBtnPrice(opts.product, bubble, T('js.shellui.phan-tich-ogw9', 'Phân tích'));
    });
  }
  function runPersonalColor(chat, toolId) {
    runTuongMatJSON(chat, toolId, {
      product: 'personal-color', action: 'personal-color',
      label: 'Personal Color', placeholder: T('js.shellui.hoi-thay-ve-tong-mau-ca', 'Hỏi thầy về tông màu cá nhân…'),
      greeting: T('js.shellui.chao-ban-gui-anh-khuon-mat-25m4', 'Chào bạn. Gửi ảnh khuôn mặt ngay trong chat, tôi sẽ phân tích undertone và season màu phù hợp. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.toi-thuoc-season-nao', 'Tôi thuộc season nào?'), T('js.shellui.vi-sao-nen-tranh-mau-nay', 'Vì sao nên tránh màu này?'), T('js.shellui.nen-phoi-do-the-nao-theo', 'Nên phối đồ thế nào theo season?')],
      uploadHint: T('js.shellui.gui-anh-khuon-mat-cua-con-x2xw', 'Gửi ảnh khuôn mặt của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng). Năm sinh không bắt buộc.'),
      extraFieldsHtml: ('<div class="frow"><div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-tuy-chon', 'Năm sinh (tuỳ chọn)') + '</label><input type="number" id="inlPcYear" min="1920" max="2010"></div></div>'),
      readExtra: function () { return { namSinh: parseInt(document.getElementById('inlPcYear').value) || null }; },
      auth: true,
      bodyExtra: function (f) { return { namSinh: f.namSinh }; },
      buildContext: function (d) {
        var season = d.season_vn || d.season || '';
        return {
          label: 'Personal Color — ' + season,
          greeting: T('js.shellui.ban-thuoc-season', 'Bạn thuộc season **') + season + '**, undertone ' + (d.undertone || '') + T('js.shellui.ban-muon-hoi-them-ve-mau', '. Bạn muốn hỏi thêm về màu sắc hay outfit?'),
          chips: [T('js.shellui.vi-sao-toi-thuoc-season-nay', 'Vì sao tôi thuộc season này?'), T('js.shellui.nen-tranh-mau-nao', 'Nên tránh màu nào?'), T('js.shellui.nen-phoi-do-the-nao-theo', 'Nên phối đồ thế nào theo season?')],
        };
      },
    });
  }
  function runDaLieuAi(chat, toolId) {
    runTuongMatJSON(chat, toolId, {
      product: 'da-lieu-ai', action: 'da-lieu-ai',
      label: T('js.paywall.da-lieu-toan-dien', 'Da Liệu Toàn Diện'), placeholder: T('js.shellui.hoi-thay-ve-da-lieu', 'Hỏi thầy về da liễu…'),
      greeting: T('js.shellui.chao-ban-gui-anh-da-mat', 'Chào bạn. Gửi ảnh da mặt ngay trong chat, tôi sẽ phân tích kết hợp Đông Tây y và bản mệnh ngũ hành. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.da-toi-hop-menh-gi', 'Da tôi hợp mệnh gì?'), T('js.shellui.thanh-phan-my-pham-nen-tranh', 'Thành phần mỹ phẩm nên tránh?'), T('js.shellui.cach-cham-da-theo-dong-y', 'Cách chăm da theo Đông y?')],
      uploadHint: T('js.shellui.gui-anh-da-mat-cua-con', 'Gửi ảnh da mặt của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng). Năm sinh không bắt buộc.'),
      extraFieldsHtml: ('<div class="frow"><div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-tuy-chon', 'Năm sinh (tuỳ chọn)') + '</label><input type="number" id="inlDlYear" min="1920" max="2010"></div></div>'),
      readExtra: function () { return { namSinh: parseInt(document.getElementById('inlDlYear').value) || null }; },
      auth: true,
      bodyExtra: function (f) { return { namSinh: f.namSinh }; },
      buildContext: function (d) {
        var pd = d.phan_tich_da || {};
        var loaiDa = pd.loai_da || T('js.shellui.da-thuong', 'da thường');
        return {
          label: T('js.shellui.da-lieu', 'Da Liệu — ') + loaiDa,
          greeting: T('js.shellui.ket-qua-phan-tich-da', 'Kết quả phân tích da: **') + loaiDa + '**' + (pd.muc_do ? ' — ' + pd.muc_do : '') + T('js.shellui.ban-muon-hoi-them-ve-dong', '. Bạn muốn hỏi thêm về Đông y, ăn uống hay mỹ phẩm?'),
          chips: [T('js.shellui.vi-sao-da-toi-thuoc-loai', 'Vì sao da tôi thuộc loại này?'), T('js.shellui.nen-dung-san-pham-nao-truoc', 'Nên dùng sản phẩm nào trước?'), T('js.shellui.cach-cai-thien-theo-dong-y', 'Cách cải thiện theo Đông y?')],
        };
      },
    });
  }
  function runTrangDiem(chat, toolId) {
    runTuongMatJSON(chat, toolId, {
      product: 'trang-diem-phan-tich', action: 'trang-diem-phan-tich',
      label: T('js.shellui.trang-diem', 'Trang Điểm'), placeholder: T('js.shellui.hoi-thay-ve-trang-diem-hop', 'Hỏi thầy về trang điểm hợp tướng…'),
      greeting: T('js.shellui.chao-ban-gui-anh-khuon-mat-z4ez', 'Chào bạn. Gửi ảnh khuôn mặt ngay trong chat, tôi sẽ gợi ý phong cách makeup hợp tướng và bản mệnh. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.vi-sao-phong-cach-nay-hop', 'Vì sao phong cách này hợp tôi?'), T('js.shellui.mau-son-nao-hop-tong-da', 'Màu son nào hợp tông da tôi?'), T('js.shellui.trang-diem-anh-huong-van-khi', 'Trang điểm ảnh hưởng vận khí thế nào?')],
      uploadHint: T('js.shellui.gui-anh-khuon-mat-cua-con-x2xw', 'Gửi ảnh khuôn mặt của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng). Năm sinh không bắt buộc.'),
      extraFieldsHtml: ('<div class="frow"><div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh-tuy-chon', 'Năm sinh (tuỳ chọn)') + '</label><input type="number" id="inlTdYear" min="1920" max="2010"></div></div>'),
      readExtra: function () { return { namSinh: parseInt(document.getElementById('inlTdYear').value) || null }; },
      auth: true,
      // `faceMeasurements` (MediaPipe FaceMesh) CỐ Ý null — xem chú thích đầu
      // nhóm bước 18, tuỳ chọn/best-effort trên chính trang thật.
      bodyExtra: function (f) { return { namSinh: f.namSinh, faceMeasurements: null }; },
      buildContext: function (d) {
        return {
          label: T('js.shellui.trang-diem-yk4l', 'Trang Điểm — ') + optLabel(d.faceShapeVN || ''),
          greeting: T('js.shellui.khuon-mat-cua-ban', 'Khuôn mặt của bạn: **') + optLabel(d.faceShapeVN || '') + '**' + (d.napAmHanh ? T('js.shellui.menh', ', mệnh ') + G('hanh', d.napAmHanh) : '') + T('js.shellui.ban-muon-hoi-them-ve-phong', '. Bạn muốn hỏi thêm về phong cách trang điểm nào?'),
          chips: [T('js.shellui.vi-sao-phong-cach-nay-hop', 'Vì sao phong cách này hợp tôi?'), T('js.shellui.mau-son-nao-hop-tong-da', 'Màu son nào hợp tông da tôi?'), T('js.shellui.trang-diem-anh-huong-van-khi', 'Trang điểm ảnh hưởng vận khí thế nào?')],
        };
      },
    });
  }
  function runKieuToc(chat, toolId) {
    runTuongMatJSON(chat, toolId, {
      product: 'kieu-toc-phan-tich', action: 'kieu-toc-phan-tich',
      label: T('js.shellui.kieu-toc-kinh-mat-hop-tuong', 'Kiểu Tóc & Kính Mắt Hợp Tướng Mặt'), placeholder: T('js.shellui.hoi-thay-ve-kieu-toc-hop', 'Hỏi thầy về kiểu tóc hợp tướng…'),
      greeting: T('js.shellui.chao-ban-gui-anh-khuon-mat-jcki', 'Chào bạn. Gửi ảnh khuôn mặt ngay trong chat, tôi sẽ gợi ý kiểu tóc và kính mắt hợp tướng. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.mat-toi-hop-kieu-toc-nao', 'Mặt tôi hợp kiểu tóc nào?'), T('js.shellui.vi-sao-nen-tranh-kieu-nay', 'Vì sao nên tránh kiểu này?'), T('js.shellui.kinh-mat-nao-hop-tuong-mat', 'Kính mắt nào hợp tướng mặt tôi?')],
      uploadHint: T('js.shellui.gui-anh-khuon-mat-cua-con', 'Gửi ảnh khuôn mặt của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      extraFieldsHtml: ('<div class="frow"><div class="fg" style="width:100px"><label>' + T('js.shellui.gioi-tinh', 'Giới tính') + '</label><select id="inlKtGt"><option value="nam">' + T('js.shellui.nam', 'Nam') + '</option><option value="nu">' + T('js.shellui.nu', 'Nữ') + '</option></select></div></div>'),
      readExtra: function () { return { gender: document.getElementById('inlKtGt').value }; },
      auth: false, // trang thật KHÔNG gửi Authorization cho tool này — đọc code, không đoán.
      bodyExtra: function (f) { return { gender: f.gender, faceMeasurements: null }; },
      buildContext: function (d) {
        return {
          label: T('js.shellui.kieu-toc', 'Kiểu Tóc — ') + optLabel(d.faceShapeVN || ''),
          greeting: T('js.shellui.khuon-mat-cua-ban-thuoc-dang', 'Khuôn mặt của bạn thuộc dạng **') + optLabel(d.faceShapeVN || '') + T('js.shellui.ban-muon-hoi-them-ve-kieu', '**. Bạn muốn hỏi thêm về kiểu tóc hay kính mắt hợp tướng?'),
          chips: [T('js.shellui.vi-sao-kieu-nay-hop-mat', 'Vì sao kiểu này hợp mặt tôi?'), T('js.shellui.nen-tranh-kieu-toc-nao', 'Nên tránh kiểu tóc nào?'), T('js.shellui.kinh-mat-nao-hop-tuong-mat', 'Kính mắt nào hợp tướng mặt tôi?')],
        };
      },
    });
  }

  // ── Phong thủy có ẢNH + guaNumber (ban-lam-viec/cua-hang-phong-thuy/
  // phong-thuy) — dùng LẠI BatTrachTool.getCungMenh() đã nạp cho tool
  // 'bat-trach' (bước 17), không chép công thức lần hai.
  var DOOR_DIR_OPTS = [['S', T('js.shellui.huong-nam', 'Nam')], ['N', T('js.shellui.huong-bac', 'Bắc')], ['E', T('js.shellui.huong-dong', 'Đông')], ['W', T('js.shellui.huong-tay', 'Tây')], ['SE', T('js.shellui.huong-dong-nam', 'Đông Nam')], ['SW', T('js.shellui.huong-tay-nam', 'Tây Nam')], ['NE', T('js.shellui.huong-dong-bac', 'Đông Bắc')], ['NW', T('js.shellui.huong-tay-bac', 'Tây Bắc')]];
  function runPhongThuyPhoto(chat, toolId, opts) {
    ensureScripts(['/auth.js?v=15', '/tuvi-paywall.js?v=54', '/tools-shared/bat-trach.js?v=3'], function (err) {
      if (err || typeof TuviPaywall === 'undefined' || typeof BatTrachTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-thanh-toan', 'không nạp được cổng thanh toán.')); return; }
      Shell.setContext({ toolId: toolId, label: opts.label, placeholder: opts.placeholder, greeting: opts.greeting, chips: opts.chips });
      var extraOpts = opts.extraOptions.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
      var doorOpts = DOOR_DIR_OPTS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('');
      var fieldsHtml =
        '<div class="frow" style="margin-top:6px">' +
          ('<div class="fg" style="width:100px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlPtYear" min="1900" max="2100"></div>') +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.gioi-tinh', 'Giới tính') + '</label><select id="inlPtGt"><option value="nam">' + T('js.shellui.nam', 'Nam') + '</option><option value="nu">' + T('js.shellui.nu', 'Nữ') + '</option></select></div>') +
        '</div>' +
        '<div class="frow">' +
          '<div class="fg" style="flex:1;min-width:140px"><label>' + esc(opts.extraFieldLabel) + '</label><select id="inlPtExtra">' + extraOpts + '</select></div>' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.huong-cua', 'Hướng cửa') + '</label><select id="inlPtDoor">') + doorOpts + '</select></div>' +
        '</div>';
      var bubble = inlPhotoBubble(chat, '<p>' + esc(opts.uploadHint) + '</p>', fieldsHtml, T('js.shellui.phan-tich', 'Phân tích →'), function (photo, bubbleEl, showErr) {
        var y = parseInt(document.getElementById('inlPtYear').value);
        var g = document.getElementById('inlPtGt').value;
        var extraV = document.getElementById('inlPtExtra').value;
        var door = document.getElementById('inlPtDoor').value;
        if (!y) { showErr(T('js.shellui.vui-long-nhap-nam-sinh', 'Vui lòng nhập năm sinh.')); return; }
        var gua = BatTrachTool.getCungMenh(y, g);
        inlCollapse(bubbleEl, T('js.shellui.anh-da-gui', '<p>Ảnh đã gửi ✓</p>'));
        paidToolInit(toolId);
        var slug = TuviPaywall.generateToolSlug(opts.product);
        TuviPaywall.requireCredits(slug, function () {
          var pending = inlBubble(chat, 'inlPt' + (++_inlSeq), T('js.shellui.dang-cham-diem-phong-thuy', '<p><i>Đang chấm điểm phong thủy…</i></p>'));
          var body = { imageBase64: photo.base64, imageType: photo.mediaType, doorDir: door, guaNumber: gua, namSinh: y, gioiTinh: g };
          body[opts.bodyExtraKey] = extraV;
          var tok = getToken();
          var headers = { 'Content-Type': 'application/json' };
          if (tok) headers['Authorization'] = 'Bearer ' + tok;
          return fetch('/api/phong-thuy?action=' + opts.apiAction, { method: 'POST', headers: headers, body: JSON.stringify(body) })
            .then(function (res) { return res.json(); })
            .then(function (data) {
              if (!data.success) throw new Error(data.error || T('js.shellui.phan-tich-that-bai', 'Phân tích thất bại.'));
              var before = (data.analysis && data.analysis.beforeScore) || 0;
              var after = (data.analysis && data.analysis.afterScore) || 0;
              var ctx = opts.buildContext(before, after);
              Shell.setContext({ toolId: toolId, label: ctx.label, greeting: ctx.greeting, chips: ctx.chips });
            })
            .catch(function (e) { inlCollapse(pending, T('js.shellui.xin-loi-fxsy', '<p>Xin lỗi, ') + esc((e && e.message) || T('js.shellui.khong-cham-diem-duoc-thu-lai', 'không chấm điểm được, thử lại giúp con nhé.')) + '</p>'); })
            .then(function () { restorePaywallCfg(); });
        });
      });
      paidBtnPrice(opts.product, bubble, T('js.shellui.phan-tich-ogw9', 'Phân tích'));
    });
  }
  function runBanLamViec(chat, toolId) {
    runPhongThuyPhoto(chat, toolId, {
      product: 'ban-lam-viec', apiAction: 'ban-lam-viec',
      label: T('js.paywall.phong-thuy-ban-lam-viec', 'Phong Thủy Bàn Làm Việc'), placeholder: T('js.shellui.hoi-thay-ve-phong-thuy-ban', 'Hỏi thầy về phong thủy bàn làm việc…'),
      greeting: T('js.shellui.chao-ban-dien-nam-sinh-va', 'Chào bạn. Điền năm sinh và gửi ảnh góc làm việc ngay trong chat, tôi sẽ chấm điểm phong thủy theo Bát Trạch. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.huong-ngoi-sinh-khi-la-gi', 'Hướng ngồi Sinh Khí là gì?'), T('js.shellui.cach-tang-van-tri-tue', 'Cách tăng vận trí tuệ?'), T('js.shellui.khong-nen-dat-gi-tren-ban', 'Không nên đặt gì trên bàn?')],
      uploadHint: T('js.shellui.gui-anh-goc-lam-viec-cua', 'Gửi ảnh góc làm việc của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      extraFieldLabel: T('js.shellui.cong-viec-chinh', 'Công việc chính'),
      extraOptions: [['office', T('js.shellui.pt-lam-viec-van-phong', 'Làm việc văn phòng')], ['study', T('js.shellui.pt-hoc-tap-on-thi', 'Học tập / Ôn thi')], ['creative', T('js.shellui.pt-sang-tao-thiet-ke', 'Sáng tạo / Thiết kế')]],
      bodyExtraKey: 'workType',
      buildContext: function (before, after) {
        return {
          label: T('js.shellui.ban-lam-viec-diem', 'Bàn Làm Việc — điểm ') + before + '→' + after,
          greeting: T('js.shellui.diem-phong-thuy-ban-lam-viec', 'Điểm phong thủy bàn làm việc hiện tại: **') + before + T('js.shellui.100-sau-dieu-chinh-co-the', '/100**, sau điều chỉnh có thể lên **') + after + T('js.shellui.100-ban-muon-hoi-them-ve', '/100**. Bạn muốn hỏi thêm về đề xuất nào?'),
          chips: [T('js.shellui.vi-sao-diem-hien-tai-thap', 'Vì sao điểm hiện tại thấp?'), T('js.shellui.uu-tien-lam-gi-truoc', 'Ưu tiên làm gì trước?'), T('js.shellui.vat-pham-nao-nen-mua-truoc', 'Vật phẩm nào nên mua trước?')],
        };
      },
    });
  }
  function runCuaHangPhongThuy(chat, toolId) {
    runPhongThuyPhoto(chat, toolId, {
      product: 'cua-hang-phong-thuy', apiAction: 'cua-hang',
      label: T('js.shellui.phong-thuy-cua-hang-van-phong', 'Phong Thủy Cửa Hàng & Văn Phòng'), placeholder: T('js.shellui.hoi-thay-ve-phong-thuy-cua', 'Hỏi thầy về phong thủy cửa hàng…'),
      greeting: T('js.shellui.chao-ban-dien-nam-sinh-va-3mcz', 'Chào bạn. Điền năm sinh và gửi ảnh cửa hàng/văn phòng ngay trong chat, tôi sẽ chấm điểm bố trí thu ngân, cửa chính theo Bát Trạch. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.vi-tri-thu-ngan-nen-dat', 'Vị trí thu ngân nên đặt đâu?'), T('js.shellui.cach-kich-hoat-tai-vi', 'Cách kích hoạt tài vị?'), T('js.shellui.ket-sat-nen-quay-huong-nao', 'Két sắt nên quay hướng nào?')],
      uploadHint: T('js.shellui.gui-anh-cua-hang-van-phong', 'Gửi ảnh cửa hàng/văn phòng của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      extraFieldLabel: T('js.shellui.loai-khong-gian', 'Loại không gian'),
      extraOptions: [['store', T('js.shellui.pt-cua-hang-kinh-doanh', 'Cửa hàng kinh doanh')], ['office', T('js.shellui.pt-van-phong-cong-ty', 'Văn phòng công ty')], ['restaurant', T('js.shellui.pt-nha-hang-quan-an', 'Nhà hàng / Quán ăn')]],
      bodyExtraKey: 'spaceType',
      buildContext: function (before, after) {
        return {
          label: T('js.shellui.cua-hang-van-phong-diem', 'Cửa Hàng & Văn Phòng — điểm ') + before + '→' + after,
          greeting: T('js.shellui.diem-phong-thuy-cua-hang-van', 'Điểm phong thủy cửa hàng/văn phòng hiện tại: **') + before + T('js.shellui.100-sau-dieu-chinh-co-the', '/100**, sau điều chỉnh có thể lên **') + after + T('js.shellui.100-ban-muon-hoi-them-ve', '/100**. Bạn muốn hỏi thêm về đề xuất nào?'),
          chips: [T('js.shellui.vi-sao-diem-hien-tai-thap', 'Vì sao điểm hiện tại thấp?'), T('js.shellui.uu-tien-lam-gi-truoc', 'Ưu tiên làm gì trước?'), T('js.shellui.vat-pham-nao-nen-mua-truoc', 'Vật phẩm nào nên mua trước?')],
        };
      },
    });
  }
  function runPhongThuy(chat, toolId) {
    runPhongThuyPhoto(chat, toolId, {
      product: 'phong-thuy', apiAction: 'analyze',
      label: T('js.paywall.phong-thuy-noi-that', 'Phong Thủy Nội Thất'), placeholder: T('js.shellui.hoi-thay-ve-phong-thuy', 'Hỏi thầy về phong thủy…'),
      greeting: T('js.shellui.chao-ban-dien-nam-sinh-va-anel', 'Chào bạn. Điền năm sinh và gửi ảnh phòng ngay trong chat, tôi sẽ chấm điểm phong thủy theo Bát Trạch. Sau khi có kết quả, cứ hỏi tôi thêm.'),
      chips: [T('js.shellui.bat-trach-minh-canh-la-gi', 'Bát Trạch Minh Cảnh là gì?'), T('js.shellui.cach-hoa-giai-huong-xau', 'Cách hóa giải hướng xấu?'), T('js.shellui.phong-ngu-nen-tranh-gi', 'Phòng ngủ nên tránh gì?')],
      uploadHint: T('js.shellui.gui-anh-can-phong-cua-con', 'Gửi ảnh căn phòng của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).'),
      extraFieldLabel: T('js.shellui.loai-phong', 'Loại phòng'),
      extraOptions: [['bedroom', T('js.shellui.pt-phong-ngu', 'Phòng ngủ')], ['living', T('js.shellui.pt-phong-khach', 'Phòng khách')], ['workspace', T('js.shellui.pt-phong-lam-viec', 'Phòng làm việc')]],
      bodyExtraKey: 'roomType',
      buildContext: function (before, after) {
        return {
          label: T('js.shellui.phong-thuy-diem', 'Phong Thủy — điểm ') + before + '→' + after,
          greeting: T('js.shellui.diem-phong-thuy-hien-tai', 'Điểm phong thủy hiện tại: **') + before + T('js.shellui.100-sau-dieu-chinh-co-the', '/100**, sau điều chỉnh có thể lên **') + after + T('js.shellui.100-ban-muon-hoi-them-ve', '/100**. Bạn muốn hỏi thêm về đề xuất nào?'),
          chips: [T('js.shellui.vi-sao-diem-hien-tai-thap', 'Vì sao điểm hiện tại thấp?'), T('js.shellui.uu-tien-lam-gi-truoc', 'Ưu tiên làm gì trước?'), T('js.shellui.vat-pham-nao-nen-mua-truoc', 'Vật phẩm nào nên mua trước?')],
        };
      },
    });
  }

  // ── Bút Tướng — chữ ký. Canvas vẽ SỐNG cần một khung tương tác lớn hơn một
  // bong bóng chat hẹp — dùng ĐÚNG lối dự phòng trang thật đã có sẵn (tab
  // "Ảnh Chữ Ký": tải ảnh rồi đo qua `BuTuongTool.analyzeImageData()`, đo
  // được 3/6 trục Cốt/Nhục/Thế — không phải suy diễn, chính trang thật cũng
  // chỉ đo được ngần đó khi người dùng chọn nhánh ảnh thay vì ký sống).
  function runButTuong(chat, toolId) {
    ensureScripts(['/auth.js?v=15', '/tuvi-paywall.js?v=54', '/tools-shared/but-tuong.js'], function (err) {
      if (err || typeof TuviPaywall === 'undefined' || typeof BuTuongTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-thanh-toan', 'không nạp được cổng thanh toán.')); return; }
      Shell.setContext({
        toolId: toolId, label: T('js.shellui.but-tuong', 'Bút Tướng'), placeholder: T('js.shellui.hoi-thay-ve-but-tuong', 'Hỏi thầy về bút tướng…'),
        greeting: T('js.shellui.chao-ban-gui-anh-chu-ky', 'Chào bạn. Gửi ảnh chữ ký ngay trong chat (chụp/scan rõ nét trên nền sáng), tôi sẽ đo các trục cổ pháp và luận giúp bạn. Sau khi có kết quả, cứ hỏi tôi thêm.'),
        chips: [T('js.shellui.truc-than-la-gi', 'Trục Thần là gì?'), T('js.shellui.cot-va-nhuc-khac-nhau-the', 'Cốt và Nhục khác nhau thế nào?'), T('js.shellui.ngu-hanh-net-lien-quan-gi', 'Ngũ hành nét liên quan gì tới dụng thần?')],
      });
      var bubble = inlPhotoBubble(chat,
        ('<p>' + T('js.shellui.gui-anh-chu-ky-cua-con', 'Gửi ảnh chữ ký của con vào đây nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng). Đo được 3/6 trục từ ảnh tĩnh (Cốt/Nhục/Thế) — muốn đo đủ 6 trục thì ký trực tiếp trên trang') + ' <a href="/app/but-tuong" target="_blank">' + T('js.shellui.but-tuong', 'Bút Tướng') + '</a>.</p>'),
        '', T('js.shellui.phan-tich', 'Phân tích →'), function (photo, bubbleEl, showErr) {
          var img = new Image();
          img.onload = function () {
            var MAX = 500, w = img.naturalWidth, h = img.naturalHeight;
            if (w > MAX || h > MAX) { if (w > h) { h = Math.round((h * MAX) / w); w = MAX; } else { w = Math.round((w * MAX) / h); h = MAX; } }
            var cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            cv.getContext('2d').drawImage(img, 0, 0, w, h);
            var imageData = cv.getContext('2d').getImageData(0, 0, w, h);
            var metrics = BuTuongTool.analyzeImageData(imageData);
            if (!metrics) { showErr(T('js.shellui.khong-doc-duoc-net-muc-tu', 'Không đọc được nét mực từ ảnh này.')); return; }
            inlCollapse(bubbleEl, T('js.shellui.anh-da-gui', '<p>Ảnh đã gửi ✓</p>'));
            paidToolInit(toolId);
            var slug = TuviPaywall.generateToolSlug('but-tuong');
            TuviPaywall.requireCredits(slug, function () {
              var stream = inlStreamBubble(chat);
              return fetch('/api/but-tuong', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ metrics: metrics, birth: null, signedWord: null }) })
                .then(function (res) {
                  if (!res.ok) return resErrMsg(res).then(function (m) { throw new Error(m); });
                  return sseStream(res, function (partial) { stream.update(partial); });
                })
                .then(function (full) {
                  if (!full) throw new Error(T('js.shellui.khong-co-ket-qua', 'Không có kết quả.'));
                  stream.update(full);
                  if (window.Shell && Shell.setShareable) Shell.setShareable({ kind: 'text', toolId: toolId, title: T('js.shellui.but-tuong-cua-toi', 'Bút Tướng của tôi'), text: full });
                })
                .catch(function (e) { stream.update(T('js.shellui.xin-loi', 'Xin lỗi, ') + esc((e && e.message) || T('js.shellui.khong-phan-tich-duoc-thu-lai', 'không phân tích được, thử lại giúp con nhé.'))); })
                .then(function () { restorePaywallCfg(); });
            });
          };
          img.onerror = function () { showErr(T('js.shellui.khong-doc-duoc-anh-nay', 'Không đọc được ảnh này.')); };
          img.src = photo.dataUrl;
        });
      paidBtnPrice('but-tuong', bubble, T('js.shellui.phan-tich-ogw9', 'Phân tích'));
    });
  }

  // ── Trả phí KHÔNG cần ảnh (mau-sac-hop-menh/trang-phuc-theo-ngay) — vẫn
  // qua requireCredits(), chỉ khác chỗ input là field chứ không phải ảnh.
  function runMauSacHopMenh(chat, toolId) {
    ensureScripts(['/auth.js?v=15', '/tuvi-paywall.js?v=54', '/tools-shared/bat-trach.js?v=3'], function (err) {
      if (err || typeof TuviPaywall === 'undefined' || typeof BatTrachTool === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-thanh-toan', 'không nạp được cổng thanh toán.')); return; }
      Shell.setContext({
        toolId: toolId, label: T('js.paywall.mau-sac-hop-menh', 'Màu Sắc Hợp Mệnh'), placeholder: T('js.shellui.hoi-thay-ve-mau-sac-hop', 'Hỏi thầy về màu sắc hợp mệnh…'),
        greeting: T('js.shellui.chao-ban-cho-thay-xin-nam', 'Chào bạn. Cho thầy xin năm sinh và giới tính ngay trong chat, tôi sẽ tư vấn màu sắc trang phục theo Ngũ Hành Nạp Âm. Sau khi có kết quả, cứ hỏi tôi thêm.'),
        chips: [T('js.shellui.vi-sao-menh-toi-hop-mau', 'Vì sao mệnh tôi hợp màu này?'), T('js.shellui.mau-nao-nen-tranh-khi-phong', 'Màu nào nên tránh khi phỏng vấn?'), T('js.shellui.cach-phoi-do-theo-mau-menh', 'Cách phối đồ theo màu mệnh?')],
      });
      var bubble = inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-va-sz0q', '<p>Cho thầy xin năm sinh và giới tính của con nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlMsYear" min="1900" max="2025"></div>') +
          ('<div class="fg" style="width:100px"><label>' + T('js.shellui.gioi-tinh', 'Giới tính') + '</label><select id="inlMsGt"><option value="male">' + T('js.shellui.nam', 'Nam') + '</option><option value="female">' + T('js.shellui.nu', 'Nữ') + '</option></select></div>') +
        '</div>',
        T('js.shellui.xem-mau-hop-menh', 'Xem màu hợp mệnh →'), function (el, showErr) {
          var y = parseInt(document.getElementById('inlMsYear').value);
          var g = document.getElementById('inlMsGt').value;
          if (!y) { showErr(T('js.shellui.vui-long-nhap-nam-sinh', 'Vui lòng nhập năm sinh.')); return; }
          var gua = BatTrachTool.getCungMenh(y, g === 'male' ? 'nam' : 'nu');
          inlCollapse(el, T('js.shellui.nam-sinh-wcj0', '<p>Năm sinh <b>') + y + '</b> · ' + (g === 'male' ? T('js.shellui.nam', 'Nam') : T('js.shellui.nu', 'Nữ')) + ' ✓</p>');
          paidToolInit(toolId);
          var slug = TuviPaywall.generateToolSlug('mau-sac-hop-menh');
          TuviPaywall.requireCredits(slug, function () {
            var pending = inlBubble(chat, 'inlMs' + (++_inlSeq), T('js.shellui.dang-tra-mau-hop-menh', '<p><i>Đang tra màu hợp mệnh…</i></p>'));
            var tok = getToken();
            var headers = { 'Content-Type': 'application/json' };
            if (tok) headers['Authorization'] = 'Bearer ' + tok;
            return fetch('/api/phong-thuy?action=mau-sac', { method: 'POST', headers: headers, body: JSON.stringify({ namSinh: y, gioiTinh: g, guaNumber: gua }) })
              .then(function (res) { return res.json(); })
              .then(function (data) {
                if (data.error) throw new Error(data.error);
                var napAmHanh = data.napAmHanh || '';
                var primary = (data.colorData && data.colorData.primary) || [];
                Shell.setContext({
                  toolId: toolId, label: T('js.shellui.mau-sac-hop-menh-menh', 'Màu Sắc Hợp Mệnh — Mệnh ') + G('hanh', napAmHanh),
                  greeting: T('js.shellui.ban-thuoc-menh', 'Bạn thuộc **mệnh ') + G('hanh', napAmHanh) + T('js.shellui.mau-chu-dao', '**. Màu chủ đạo: ') + primary.slice(0, 3).join(', ') + T('js.shellui.ban-muon-hoi-them-ve-mau-lphd', '. Bạn muốn hỏi thêm về màu sắc hay phối đồ?'),
                  chips: [T('js.shellui.vi-sao-menh-toi-hop-mau', 'Vì sao mệnh tôi hợp màu này?'), T('js.shellui.mau-nao-nen-tranh-khi-phong', 'Màu nào nên tránh khi phỏng vấn?'), T('js.shellui.cach-phoi-do-theo-mau-menh', 'Cách phối đồ theo màu mệnh?')],
                });
              })
              .catch(function (e) { inlCollapse(pending, T('js.shellui.xin-loi-fxsy', '<p>Xin lỗi, ') + esc((e && e.message) || T('js.shellui.khong-tra-duoc-thu-lai-giup', 'không tra được, thử lại giúp con nhé.')) + '</p>'); })
              .then(function () { restorePaywallCfg(); });
          });
        });
      paidBtnPrice('mau-sac-hop-menh', bubble, T('js.shellui.xem-mau-hop-menh-gw03', 'Xem màu hợp mệnh'));
    });
  }
  var TRANG_PHUC_MUC_DICH = [
    ['ra ngoài thông thường', T('js.shellui.md-thuong-ngay', 'Thường ngày')],
    ['phỏng vấn xin việc, cần tạo ấn tượng chuyên nghiệp', T('js.shellui.md-phong-van', 'Phỏng vấn')],
    ['hẹn hò, gặp người yêu, cần thu hút và lãng mạn', T('js.shellui.md-hen-ho', 'Hẹn hò')],
    ['gặp đối tác kinh doanh, ký kết hợp đồng', T('js.shellui.md-kinh-doanh', 'Kinh doanh')],
    ['sự kiện quan trọng, tiệc tùng, cần nổi bật', T('js.shellui.md-su-kien', 'Sự kiện')],
    ['đi du lịch, thư giãn, cần thoải mái', T('js.shellui.md-du-lich', 'Du lịch')],
  ];
  // Tương sinh/tương khắc Ngũ Hành — chép nguyên `_SINH`/`_KHAC` +
  // `getRelation()` của app-trang-phuc-theo-ngay.html (không tự suy công
  // thức cổ pháp, dù là bảng ai cũng biết).
  var TP_SINH = { Kim: 'Thủy', Thủy: 'Mộc', Mộc: 'Hỏa', Hỏa: 'Thổ', Thổ: 'Kim' };
  var TP_KHAC = { Kim: 'Mộc', Mộc: 'Thổ', Thổ: 'Thủy', Thủy: 'Hỏa', Hỏa: 'Kim' };
  function tpGetRelation(menh, ngay) {
    if (menh === ngay) return { text: T('js.shellui.ngay-dong-hanh-binh-on-thuan', 'Ngày đồng hành — bình ổn, thuận lợi') };
    if (TP_SINH[ngay] === menh) return { text: T('js.shellui.ngay-sinh-menh-cuc-ky-thuan', 'Ngày sinh Mệnh ✦ Cực kỳ thuận lợi') };
    if (TP_SINH[menh] === ngay) return { text: T('js.shellui.menh-sinh-ngay-hao-ton-chut', 'Mệnh sinh Ngày — hao tổn chút ít, vẫn tốt') };
    if (TP_KHAC[ngay] === menh) return { text: T('js.shellui.ngay-khac-menh-can-hoa-giai', 'Ngày khắc Mệnh ✦ Cần hóa giải bằng màu') };
    return { text: T('js.shellui.menh-khac-ngay-ngay-trung-binh', 'Mệnh khắc Ngày — ngày trung bình, cẩn thận') };
  }
  function runTrangPhucTheoNgay(chat, toolId) {
    ensureScripts(['/auth.js?v=15', '/tuvi-paywall.js?v=54'], function (err) {
      if (err || typeof TuviPaywall === 'undefined') { inlineErrorBubble(chat, T('js.shellui.khong-nap-duoc-cong-thanh-toan', 'không nạp được cổng thanh toán.')); return; }
      Shell.setContext({
        toolId: toolId, label: T('js.paywall.trang-phuc-theo-ngay', 'Trang Phục Theo Ngày'), placeholder: T('js.shellui.hoi-thay-ve-trang-phuc-theo', 'Hỏi thầy về trang phục theo ngày…'),
        greeting: T('js.shellui.chao-ban-dien-nam-sinh-ngay', 'Chào bạn. Điền năm sinh, ngày đi và mục đích ngay trong chat, tôi sẽ tư vấn màu và phong cách hợp ngày. Sau khi có kết quả, cứ hỏi tôi thêm.'),
        chips: [T('js.shellui.vi-sao-ngay-nay-khac-menh', 'Vì sao ngày này khắc mệnh tôi?'), T('js.shellui.nen-hoa-giai-the-nao', 'Nên hóa giải thế nào?'), T('js.shellui.mau-diem-nhan-nao-tot-nhat', 'Màu điểm nhấn nào tốt nhất?')],
      });
      var t = new Date();
      var todayStr = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      var mucDichOpts = TRANG_PHUC_MUC_DICH.map(function (m) { return '<option value="' + esc(m[0]) + '">' + esc(m[1]) + '</option>'; }).join('');
      var bubble = inlStep(chat,
        T('js.shellui.cho-thay-xin-nam-sinh-gioi', '<p>Cho thầy xin năm sinh, giới tính, ngày định đi và mục đích nhé (tool trả phí, giá hiện trên nút trước khi trừ Lượng).</p>') +
        '<div class="frow">' +
          ('<div class="fg" style="width:110px"><label>' + T('js.shellui.nam-sinh', 'Năm sinh') + '</label><input type="number" id="inlTpYear" min="1920" max="2010"></div>') +
          ('<div class="fg" style="width:90px"><label>' + T('js.shellui.gioi-tinh', 'Giới tính') + '</label><select id="inlTpGt"><option value="nam">' + T('js.shellui.nam', 'Nam') + '</option><option value="nu">' + T('js.shellui.nu', 'Nữ') + '</option></select></div>') +
          ('<div class="fg" style="width:150px"><label>' + T('js.shellui.ngay-di', 'Ngày đi') + '</label><input type="date" id="inlTpNgay" value="') + todayStr + '"></div>' +
        '</div>' +
        ('<div class="frow"><div class="fg" style="flex:1;min-width:150px"><label>' + T('js.shellui.muc-dich', 'Mục đích') + '</label><select id="inlTpMd">') + mucDichOpts + '</select></div></div>',
        T('js.shellui.xem-trang-phuc', 'Xem trang phục →'), function (el, showErr) {
          var y = parseInt(document.getElementById('inlTpYear').value);
          var g = document.getElementById('inlTpGt').value;
          var ngayDi = document.getElementById('inlTpNgay').value;
          var mucDich = document.getElementById('inlTpMd').value;
          if (!y || !ngayDi) { showErr(T('js.shellui.vui-long-nhap-nam-sinh-va', 'Vui lòng nhập năm sinh và ngày định đi.')); return; }
          var parts = ngayDi.split('-');
          var dd = +parts[2], mm = +parts[1], yy = +parts[0];
          inlCollapse(el, T('js.shellui.nam-sinh-wcj0', '<p>Năm sinh <b>') + y + '</b> · ' + ngayDi + ' ✓</p>');
          paidToolInit(toolId);
          var slug = TuviPaywall.generateToolSlug('trang-phuc-theo-ngay');
          TuviPaywall.requireCredits(slug, function () {
            var pending = inlBubble(chat, 'inlTp' + (++_inlSeq), T('js.shellui.dang-xem-trang-phuc-hop-ngay', '<p><i>Đang xem trang phục hợp ngày…</i></p>'));
            var tok = getToken();
            var headers = { 'Content-Type': 'application/json' };
            if (tok) headers['Authorization'] = 'Bearer ' + tok;
            return fetch('/api/phong-thuy?action=trang-phuc-theo-ngay', {
              method: 'POST', headers: headers,
              body: JSON.stringify({ namSinh: y, gioiTinh: g, ngay: dd, thang: mm, nam: yy, mucDich: mucDich }),
            })
              .then(function (res) { return res.json(); })
              .then(function (data) {
                if (data.error) throw new Error(data.error);
                var menhHanh = data.menhHanh || T('js.shellui.tho', 'Thổ');
                var ngayHanh = data.ngayHanh || T('js.shellui.tho', 'Thổ');
                var rel = tpGetRelation(menhHanh, ngayHanh);
                Shell.setContext({
                  toolId: toolId, label: T('js.shellui.trang-phuc-theo-ngay', 'Trang Phục Theo Ngày — ') + rel.text,
                  greeting: T('js.shellui.menh-kz9z', 'Mệnh **') + menhHanh + T('js.shellui.ngay-ot9a', '**, ngày **') + ngayHanh + '** — ' + rel.text + T('js.shellui.ban-muon-hoi-them-ve-mau-7ruw', '. Bạn muốn hỏi thêm về màu sắc hay phong cách?'),
                  chips: [T('js.shellui.vi-sao-ngay-nay-khac-menh', 'Vì sao ngày này khắc mệnh tôi?'), T('js.shellui.nen-hoa-giai-the-nao', 'Nên hóa giải thế nào?'), T('js.shellui.mau-diem-nhan-nao-tot-nhat', 'Màu điểm nhấn nào tốt nhất?')],
                });
              })
              .catch(function (e) { inlCollapse(pending, T('js.shellui.xin-loi-fxsy', '<p>Xin lỗi, ') + esc((e && e.message) || T('js.shellui.khong-tra-duoc-thu-lai-giup', 'không tra được, thử lại giúp con nhé.')) + '</p>'); })
              .then(function () { restorePaywallCfg(); });
          });
        });
      paidBtnPrice('trang-phuc-theo-ngay', bubble, T('js.shellui.xem-trang-phuc-t5sj', 'Xem trang phục'));
    });
  }

  function greet(o) {
    var chat = document.getElementById('chat');
    // Màn chat trang chủ: chưa ai nói gì thì KHÔNG có bong bóng chào của thầy
    // — chỉ ấn Minh Bảo + một câu hỏi, ô nhập nằm giữa màn (kiểu ChatGPT).
    if (CHAT_HOME && o.hero) {
      chat.innerHTML = '<div class="home-hero"><img src="/seal-128.webp" alt="" width="64" height="64"><h1>' + esc(o.hero) + '</h1>' +
        (o.heroSub ? '<p>' + esc(o.heroSub) + '</p>' : '') +
        // Chưa có lá số: mời lập ngay tại đây (thầy xin ngày sinh trong chat).
        (!(ctx && ctx.birth) ? ('<button type="button" class="home-birth">' + T('js.shellui.lap-la-so-cua-ban-de', 'Lập lá số của bạn để thầy xem sát hơn →') + '</button>') : '') +
        ('<p class="home-pulse"><span class="sbp-dot"></span><b id="hpOnline">' + T('js.shellui.nguoi-dang-xem', '…</b> người đang xem') + '<span aria-hidden="true">·</span><b id="hpPrompts">' + T('js.shellui.luot-hoi-hom-nay', '…</b> lượt hỏi hôm nay') + '</p></div>');
      var hb = chat.querySelector('.home-birth');
      if (hb) hb.addEventListener('click', function () { askBirthHome(null); });
      startPulse();
      document.body.classList.add('chat-empty');
      if (o.chips !== undefined) { ctxChipsOrig = (o.chips || []).slice(); ctxChips = ctxChipsOrig.slice(); ctxChipsSrc = 'static'; }
      renderSuggs();
      return;
    }
    var html = '<div class="msg a"><img class="msg-ava" src="' + authorAva() + '" alt=""><div class="msg-body">' + mdLite(o.greeting || T('js.shellui.la-so-da-san-sang-ban', 'Lá số đã sẵn sàng. Bạn muốn tôi soi điều gì trước?')) + '</div></div>';
    // Henry 2026-09-23: luồng nhập liệu NGAY TRONG #chat (TuviForm.renderChat
    // prefix 'inl*'/'c*', hoặc inlStep/inlPhotoBubble/inlStreamBubble bước
    // 17/18 — id luôn bắt đầu 'chatStep-'/'inl') vừa dựng xong các bong bóng
    // tóm tắt (tên · giới tính ✓ / ngày sinh ✓ / giờ sinh ✓) NGAY TRƯỚC lượt
    // gọi này — đó chính là phần "highlight" cho user đọc lại trước khi hỏi.
    // Ghi đè innerHTML xoá sạch chúng, chỉ còn lại câu chào trơ trọi. Các bong
    // bóng này CHẮC CHẮN thuộc phiên hiện tại (startInlineTool() luôn
    // `chat.innerHTML=''` trước khi bắt đầu một luồng mới — xem ở trên), nên
    // cứ thấy là giữ, không cần cờ riêng.
    var keepTrail = chat.querySelector('[id^="chatStep-"],[id^="inl"]');
    if (keepTrail) {
      chat.insertAdjacentHTML('beforeend', html);
      chat.scrollTop = chat.scrollHeight;
    } else {
      chat.innerHTML = html;
    }
    // Gợi ý câu hỏi: hàng chip CỐ ĐỊNH trên ô nhập, còn suốt hội thoại (bấm
    // thì bớt dần), thay vì chỉ hiện 1 lần ở lời chào.
    if (o.chips !== undefined) { ctxChipsOrig = (o.chips || []).slice(); ctxChips = ctxChipsOrig.slice(); ctxChipsSrc = 'static'; }
    renderSuggs();
  }

  // Hàng gợi ý trên ô nhập: ẩn khi đang trả lời / hết gợi ý / chưa có ngữ cảnh.
  // Chip có 2 dạng: chuỗi (mặc định xưa nay — bấm = gửi CÂU HỎI qua `ask()`)
  // hoặc {label,href,toolId?} (Lớp 1 concierge, giai đoạn 2 bước 15 —
  // bấm = ĐIỀU HƯỚNG THẲNG sang tool, không qua model, không tốn Lượng/lượt
  // dùng thử). Chuỗi vẫn là dạng CHÍNH — 53 trang đang gọi `chips:['...']`
  // không đổi gì; `href` là NGOẠI LỆ chỉ trang tự khai mới có.
  function renderSuggs() {
    var host = document.getElementById('railSugg');
    if (!host) return;
    if (!ctx || streaming || !ctxChips.length) { host.innerHTML = ''; host.style.display = 'none'; return; }
    host.style.display = '';
    host.innerHTML = '<div class="sugg-row">' +
      ctxChips.map(function (c, i) { return '<button class="chip" type="button" data-i="' + i + '">' + esc(typeof c === 'string' ? c : c.label) + '</button>'; }).join('') +
      '</div>';
    host.querySelectorAll('[data-i]').forEach(function (el) {
      el.addEventListener('click', function () {
        var i = +el.getAttribute('data-i'); var c = ctxChips[i];
        if (c == null) return;
        ctxChips.splice(i, 1); renderSuggs();
        if (typeof c === 'string') {
          // Chip hỏi là đòn bẩy chính giữ người ở lại chat — trước đây bấm không để lại dấu gì.
          try { track('cta_click', { slug: 'rail_chip_ask', meta: { src: ctxChipsSrc, idx: i } }); } catch (e) { /* ignore */ }
          ask(c); return;
        }
        // Chốt lại ở client, cùng luật với `showToolSuggest()`: chỉ điều
        // hướng NỘI BỘ site, không nhận javascript:/link ngoài.
        if (!c.href || c.href.charAt(0) !== '/' || c.href.indexOf('//') === 0) return;
        try { track('cta_click', { tool_id: c.toolId || null, slug: 'concierge_chip_nav' }); } catch (e) { /* ignore */ }
        // Chuyển NGAY TRONG rail nếu tool đã kiểm luồng (startInlineTool) —
        // chỉ điều hướng khi tool chưa được đưa vào INLINE_TOOLS.
        if (c.toolId && startInlineTool(c.toolId, c.label, c.href)) return;
        location.href = c.href;
      });
    });
  }

  // ── PUBLIC API cho trang tool ──
  var Shell = {
    /* Bản đồ tool đã dùng trên MÁY này: {tool_id: timestamp}. Dùng cho gợi ý
       ở Tổng Quan; xem chú thích `markToolUsed`. */
    usedTools: usedTools,
    markToolUsed: markToolUsed,
    // Gắn ngữ cảnh (lá số / kịch bản) để bật rail chat.
    setContext: function (o) {
      // birth và scenario có thể đi CÙNG nhau: birth để engine server lập lá
      // số/bát tự, scenario.type để chọn ĐÚNG bộ não (vd 'tu-binh'). Trang Lá
      // số chỉ truyền birth; trang Bát Tự truyền cả hai.
      // wrap: vỏ bọc kể chuyện cho luồng lá số (hiện chỉ 'past-life' — rail
      // tool Chân Dung Tiền Kiếp trả lời qua nhân vật thay vì luận thẳng).
      // Chỉ là CỜ, nội dung nhân vật do server tự tính lại từ birth.
      // wrapBirthB: lá số NGƯỜI THỨ HAI, chỉ dùng cho wrap 'past-life-bond'
      // (tool Duyên Nợ Tiền Kiếp). Mối duyên và nền văn minh chung suy từ QUAN
      // HỆ giữa hai lá số — thiếu vế này thì rail kể một thế giới khác hẳn thế
      // giới đang hiện trên màn hình.
      if (CHAT_HOME) { _ctxOpts = o; _navDone = false; }
      ctx = (o.birth || o.scenario) ? { birth: o.birth || null, scenario: o.scenario || null, wrap: o.wrap || null, wrapBirthB: o.wrapBirthB || null } : null;
      // `o.toolId` (Henry 2026-09-23, startInlineTool): chuyển tool NGAY TRONG
      // rail của MỘT trang khác (vd bấm gợi ý ở /app#chat, KHÔNG điều hướng)
      // thì `ACTIVE` vẫn là trang GỐC ('home'), không phải tool thật đang dùng
      // — dùng thẳng ACTIVE cho track/lịch sử/markToolUsed là gán NHẦM tool.
      // `ACT` là tool_id THẬT của lượt này; mọi nơi dưới đây thay ACTIVE→ACT.
      // 53 lượt gọi cũ không truyền toolId → ACT === ACTIVE, hệt hành vi cũ.
      var ACT = o.toolId || ACTIVE;
      // Reload TRONG CÙNG TAB, cùng ngữ cảnh → tự nối lại — dựng SẴN cờ
      // `app_restore`/`app_restore_data` mà khối "KHÔI PHỤC phiên đã lưu" bên
      // dưới vốn chỉ đọc khi người dùng BẤM 1 mục lịch sử; ở đây kích hoạt tự
      // động bằng con trỏ `sessLiveKey` (sessionStorage, sống trong tab).
      // `!sessionStorage.getItem('app_restore')`: yêu cầu khôi phục TƯỜNG MINH
      // (vừa bấm 1 mục lịch sử khác) luôn thắng, không bị auto-resume đè.
      if (HIST_ON && ctx && !sessionStorage.getItem('app_restore')) {
        try {
          var _ptr = JSON.parse(sessionStorage.getItem(sessLiveKey(ACT)) || 'null');
          if (_ptr && _ptr.id && _ptr.fp === sessFp(ctx)) {
            var _rec = null;
            histLocal(ACT).forEach(function (s) { if (s.id === _ptr.id) _rec = s; });
            if (_rec && _rec.messages && _rec.messages.length) {
              sessionStorage.setItem('app_restore', JSON.stringify({ id: _rec.id, toolId: ACT }));
              sessionStorage.setItem('app_restore_data', JSON.stringify(_rec));
            }
          }
        } catch (e) { /* ignore — không khớp/hỏng thì rơi về khởi tạo phiên mới như cũ */ }
      }
      ctxCalls++;
      // Funnel: tool đã tính ra kết quả + gắn ngữ cảnh = "đã dùng tool" (activation).
      // `o.passive` — trang tự mồi rail lúc BOOT (chưa ai bấm gì, vd Tổng Quan
      // mồi câu chào bằng vận ngày hôm nay) KHÔNG được tính là activation. Thiếu
      // cờ này thì MỌI lượt vào /app đều tự ghi tool_run='home' — đã đo được
      // đúng 1-1 với số khách, thổi phồng toàn bộ phễu tool_run trên site.
      if (!o.passive) {
        try { track('tool_run', { tool_id: ACT, slug: (o.scenario && o.scenario.type) || null }); } catch (e) { /* ignore */ }
      }
      markToolUsed(ACT);
      messages = [];
      sessionId = newId();
      // Meta cho thread mới: restore payload đủ để dựng lại center (mặc định =
      // snapshot birth đã nhớ + scenario), title lấy từ label.
      // birth của phiên lấy từ lá số TOOL VỪA DÙNG trước, chỉ rơi về app_birth
      // khi tool không đưa (tool ảnh). Đọc thẳng app_birth là tool xem lá số
      // NGƯỜI KHÁC (day-con · nguoi-khac · nhan-mach) dán nhãn phiên bằng lá số
      // của chính người dùng — nhãn nói SAI người mà không có gì báo.
      curMeta = { restore: Object.assign({ birth: normBirth(o.birth) || birthSnapshot(), selfBirth: birthOwned, scenario: o.scenario || null, form: snapshotForm() }, o.restore || {}), title: o.title || o.label || T('js.shellui.phien', 'Phiên'), createdAt: Date.now() };
      var c = document.getElementById('railCtx'), t = document.getElementById('railCtxTxt');
      // Lưới an toàn soft-nav (cùng họ lỗi `initProfile()`/`authLoading` đã vá
      // ở Hồ Sơ, xem shell-soft-nav.js): `#shell-rail` (chứa `railCtx`/`chat`/
      // `railInput`…) dựng ĐÚNG MỘT LẦN ở boot() và không bao giờ dựng lại —
      // trong cửa sổ cực hẹp khi một cú bấm khác vừa rớt về full reload thật
      // (`location.href=`), tài liệu hiện tại có thể đã bị trình duyệt tháo
      // dỡ dở trước khi JS đang chạy kịp dừng. Lúc đó toàn bộ `#shell-rail`
      // biến mất — không riêng `railCtx` — nên vẽ tiếp là vô nghĩa (trang sắp
      // bị thay hẳn); bỏ qua CẢ setContext, đừng ném lỗi giữa chừng.
      if (!c || !t) return;
      if (o.label) { c.style.display = ''; t.innerHTML = T('js.shellui.dang-gan', 'Đang gắn: <b>') + esc(o.label) + '</b>'; }
      if (CHAT_HOME) paintHomeCtx(); // màn chat trang chủ: nhãn là LÁ SỐ đang hỏi, không phải tên kênh
      var ta = document.getElementById('railInput');
      ta.disabled = false; ta.placeholder = o.placeholder || T('js.shellui.hoi-bat-cu-dieu-gi-ve', 'Hỏi bất cứ điều gì về lá số này…');
      document.getElementById('railSend').disabled = false;
      var att = document.getElementById('railAttach'); if (att) { att.disabled = false; att.setAttribute('data-tip', T('js.shellui.gui-anh', 'Gửi ảnh')); }
      greet(o);
      // Henry 2026-09-23: vừa có kết quả MỚI (lá số/kịch bản) mà user có thể
      // đang ở khung chat, chưa biết `.ws` đã có gì để xem — chấm đỏ trên nút
      // "Kết quả", tắt khi bấm (renderRail() [data-act="artifact"]).
      var _abNew = document.querySelector('.rh-art'); if (_abNew) _abNew.classList.add('has-new');
      // Ngữ cảnh mới = phiên hỏi mới: đếm lại từ đầu và cho thẻ mời hiện lại.
      _suggestShown = false; pendingSuggest = null;
      // Vừa có thứ để hỏi → mời bằng orb trên nút Hỏi (mobile). Ngữ cảnh MỚI
      // là một lượt mời mới, nên mở lại cả cờ "đã mở rail".
      _railOpened = false; syncAskOrb();
      // Nạp ví để đồng hồ hiện "còn N câu" NGAY khi mở rail, chưa cần hỏi câu nào.
      loadRailStatus();
      // Sổ tiên tri: màn chat chính, có lá số, đã đăng nhập → thầy hỏi lại lời
      // phán đã đến hạn (nếu có). Chờ một nhịp để không chen vào lời chào.
      if (CHAT_HOME && o.birth) setTimeout(askTienTri, 1200);
      // Chat-first: ĐÂY là khoảnh khắc lật. Trước lời gọi này trang đang ở
      // trạng thái FORM (`.ws` là mặt chính, đúng như hôm nay); sau nó thì dữ
      // liệu deterministic đã có ⇒ chat thành mặt chính, `.ws` lùi thành
      // artifact. Đặt TRƯỚC nhánh khôi phục phía dưới vì nhánh đó `return`
      // sớm — để sau thì phiên khôi phục không bao giờ được lật.
      if (CHATFIRST) {
        document.body.classList.add('chat-first-live');
        document.body.classList.remove('art-closed');
        mountArtControls();
        appendArtCard();
        Shell.openRail(); // desktop: rail vốn luôn hiện, `.open` là no-op
      }
      // KHÔI PHỤC phiên đã lưu (đi qua sessionStorage khi bấm 1 mục lịch sử):
      // thay transcript + sessionId, replay — KHÔNG gọi API, KHÔNG trừ Lượng.
      if (HIST_ON) try {
        var rsMeta = JSON.parse(sessionStorage.getItem('app_restore') || 'null');
        var rs = JSON.parse(sessionStorage.getItem('app_restore_data') || 'null');
        if (rsMeta && rs && rsMeta.toolId === ACT && rs.id) {
          sessionStorage.removeItem('app_restore'); sessionStorage.removeItem('app_restore_data');
          sessionId = rs.id;
          messages = (rs.messages || []).map(function (m) { return { role: m.role, content: m.content }; });
          curMeta = { restore: rs.restore || curMeta.restore, title: rs.title || curMeta.title, createdAt: rs.createdAt || Date.now() };
          replay(messages);
          Shell.openRail();
          return;
        }
      } catch (e) { /* ignore */ }
      // Pending-ask: câu hỏi mang từ trang chủ (hero "một cửa") vào — rail tự hỏi
      // ngay khi đã có ngữ cảnh. Chỉ dùng 1 lần, bỏ qua nếu quá cũ (>10 phút).
      // CHỈ đúng trang đã lưu nó (`pa.p`): OAuth đưa khách về chính trang đó
      // (`auth_return_to`); sang trang khác thì đây là câu hỏi CŨ của lượt
      // trước — gửi lại là app tự hỏi thay khách (QC 16/12).
      try {
        var pa = JSON.parse(sessionStorage.getItem('app_pending_ask') || 'null');
        if (pa) sessionStorage.removeItem('app_pending_ask');
        if (pa && pa.q && pa.p === location.pathname && (Date.now() - (pa.t || 0) < 600000)) ask(pa.q);
      } catch (e) { /* ignore */ }
    },
    ask: function (t) { ask(t); },
    // Màn chat trang chủ mồi rail NGAY bằng kịch bản tạm rồi mới có số liệu
    // ngày (fetch /api/van-ngay) — thay DỮ LIỆU của kịch bản đang gắn mà không
    // dựng lại hội thoại (setContext lượt hai sẽ xoá câu người ta vừa gõ).
    updateScenarioData: function (d) { if (ctx && ctx.scenario) ctx.scenario.data = d; },
    // Trang chủ nhận `?q=&thay=` (đã chọn thầy ở trang chủ tĩnh `/`): vào
    // thẳng thầy đó, bỏ bước dẫn đường.
    joinThay: function (id, q, needBirth) {
      if (q) {
        var chat = document.getElementById('chat');
        var hero = chat && chat.querySelector('.home-hero'); if (hero) hero.remove();
        document.body.classList.remove('chat-empty');
        if (chat) { var u = document.createElement('div'); u.className = 'msg u'; u.textContent = q; chat.appendChild(u); }
      }
      _navQ = q || ''; _navNeedBirth = !!needBirth; joinThay(id);
    },
    meetThay: function (id) { if (!authorById(id) || _navDone) return; _navQ = ''; joinThay(id); introThay(id); },
    // Lịch riêng — trang Cả nhà mình gọi chung (một nguồn với lời mời trong chat).
    moLichRieng: function (kind) { return moLichRieng(kind); },
    openCmd: openCmd,
    toggleTheme: toggleTheme,
    // Mở rail = lời mời đã được nhận → tắt orb. Nếu không tắt thì nó nhấp nháy
    // suốt cả lượt hỏi đáp, tức nài người ta làm đúng cái họ vừa làm.
    openRail: function () {
      var r = document.getElementById('shell-rail'); if (r) { r.classList.add('open'); syncBackdrop(); armRailHistory(); }
      _railOpened = true; syncAskOrb();
    },
    // ── SOFT-NAV: đồng bộ lại cờ per-trang ──
    // ACTIVE/CHATFIRST/CHAT_INTAKE/HIST_ON chỉ đọc window.SHELL_* MỘT LẦN lúc
    // file này parse (dòng khai ở trên) — đúng với NẠP TRANG THẬT (script cờ
    // của trang chạy TRƯỚC shell.js), sai với soft-nav (`shell-soft-nav.js`
    // không tải lại `shell.js`, biến ở đây "đóng băng" mãi ở giá trị của trang
    // ĐẦU TIÊN mở trong tab). Không đồng bộ lại thì `.ws`/`.rail` giữ nguyên
    // vai của trang cũ — khách bấm 1 tool chat-first vẫn thấy `.ws` làm mặt
    // chính, phải F5 mới đúng bố cục (Henry báo 2026-09-26).
    // Gọi bởi `shell-soft-nav.js` NGAY SAU khi chạy script cờ của trang đích,
    // TRƯỚC khi script nội dung (renderChat/startIntake) ghi vào `#chat` —
    // thứ tự này bắt buộc: renderRail() dọn `#chat` về rỗng, gọi SAU sẽ xoá
    // mất nội dung trang đích vừa ghi.
    _resyncTool: function () {
      _authorChosen = false; // thầy chọn theo câu hỏi chỉ thắng trong lượt trang đó
      ACTIVE = window.SHELL_ACTIVE || '';
      CHATFIRST = !!window.SHELL_CHATFIRST;
      CHAT_INTAKE = !!window.SHELL_CHAT_INTAKE;
      CHAT_HOME = !!window.SHELL_CHAT_HOME; _navDone = false; _ctxOpts = null;
      document.body.classList.toggle('chat-home', CHAT_HOME);
      if (!CHAT_HOME) document.body.classList.remove('chat-empty');
      HIST_ON = !!window.SHELL_HISTORY;
      // Phiên chat/lá số là CỦA TRANG CŨ — tool mới chưa gọi setContext() nên
      // "trang chưa dựng được gì" (đúng giá trị khởi tạo ban đầu của các biến
      // này, xem khai báo `var ctx/messages/sessionId/curMeta/ctxCalls/birthOwned`).
      ctx = null; messages = []; sessionId = newId(); curMeta = null; ctxCalls = 0; birthOwned = false;
      document.body.classList.remove('chat-first-live', 'art-wide', 'art-closed');
      renderRail();
      if (CHAT_INTAKE) { document.body.classList.add('chat-first-live'); Shell.openRail(); }
    },
    // Đợt 1 (2026-09-24): sheet dùng chung — trượt lên (mobile)/vào từ phải
    // (desktop) nội dung chi tiết mở từ một thẻ trong chat. `html` là nội
    // dung sẽ đổ vào `.tv-sheet-body` (chuỗi HTML, KHÔNG phải node); gọi tay
    // `window.mountIcons` sau nếu nội dung dựng thêm icon SAU khi sheet đã mở
    // (openSheet tự mount icon một lượt lúc mở, không theo dõi thay đổi sau đó).
    openSheet: function (html, opts) { openSheetUI(html, opts); },
    closeSheet: function () { closeSheetByUser(); },
    // Empty-state "Phiên gần đây": tool đặt <div id="shellRecent"></div> ở khối
    // nhập rồi gọi Shell.renderRecent() (hoặc shell tự gọi lúc boot). No-op nếu
    // tool chưa bật window.SHELL_HISTORY.
    renderRecent: function () { renderRecentAll(); },
    // Trả restore payload đang chờ cho tool hiện tại (peek, KHÔNG xoá — setContext
    // sẽ xoá khi replay). Tool có form riêng gọi ở boot: nếu có → fillForm + chạy
    // lại hàm compute của tool (deterministic, FREE) → setContext tự replay rail.
    pendingRestore: function () {
      if (!HIST_ON) return null;
      try {
        var m = JSON.parse(sessionStorage.getItem('app_restore') || 'null');
        var d = JSON.parse(sessionStorage.getItem('app_restore_data') || 'null');
        if (m && d && m.toolId === ACTIVE && d.id) return d.restore || {};
      } catch (e) { /* ignore */ }
      return null;
    },
    // Điền lại form theo map {id:value} (dùng với pendingRestore().form).
    fillForm: function (map) {
      if (!map) return;
      Object.keys(map).forEach(function (id) { var el = document.getElementById(id); if (el && map[id] != null) el.value = map[id]; });
    },
    // Nhớ thông tin sinh để chuyển tay giữa các tool trong shell (Lá số ↔ Luận giải ↔
    // Bát Tự) — fd = TuviForm.getData() (hoten/ngay/thang/nam/gioHour/gioPhut/gioitinh)
    // + namxem riêng của trang (năm luận, ngoài field TuviForm). localStorage, không server.
    // localStorage GIỮ NGUYÊN là đường ghi chính và ĐỒNG BỘ — mọi tool đọc lại
    // ngay ở lượt sau bằng getRememberedBirth(). Phần ghi lên sổ tài khoản là
    // BẮN-VÀ-QUÊN nằm sau: không await, không chặn, hỏng thì thôi. Đảo thứ tự
    // hai việc này là biến một hàm đồng bộ thành phụ thuộc mạng.
    rememberBirth: function (fd) {
      birthOwned = true;
      try { localStorage.setItem('app_birth', JSON.stringify(fd)); } catch (e) { /* ignore */ }
      try { if (window.UserCharts) window.UserCharts.save(fd, ''); } catch (e) { /* ignore */ }
    },
    getRememberedBirth: function () { return birthSnapshot(); },
    // Lần GẦN NHẤT người này trò chuyện với thầy (mọi tool), tính bằng mili-giây
    // — 0 nếu chưa lần nào. Để trang dựng câu chào hỏi thăm ("mấy hôm nay con
    // thế nào") mà không phải gọi mạng lượt nào.
    // ⚠️ Đọc localStorage nên chỉ đúng TRÊN MÁY NÀY: đổi máy hoặc xoá cache thì
    // về 0 và câu chào rơi về bản "lần đầu". Chấp nhận được — nó chỉ chọn CÂU
    // CHỮ, còn hồ sơ thật thì nằm ở server (tầng 2). Cố ý không hỏi server:
    // một lượt mạng nữa lúc mở trang chỉ để chọn lời chào là không đáng.
    // Khoá `app_hist_v1_*` là của CHÍNH shell.js — trang tự đọc là dựng bản
    // kiến thức thứ hai rồi trôi lệch lúc nào không biết.
    lastChatAt: function () {
      var newest = 0;
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (!k || k.indexOf('app_hist_v1_') !== 0) continue;
          var arr = JSON.parse(localStorage.getItem(k) || '[]') || [];
          for (var j = 0; j < arr.length; j++) {
            var t = Number(arr[j] && arr[j].createdAt) || 0;
            if (t > newest) newest = t;
          }
        }
      } catch (e) { /* quota / JSON hỏng → coi như chưa từng trò chuyện */ }
      return newest;
    },
    // Gắn UTM + mã giới thiệu vào một URL bất kỳ (dùng cho mã QR in trong ảnh
    // tải về — ảnh không mang link bấm được nên QR là đường đo duy nhất).
    viralUrl: function (url, toolId, opts) { return withViralParams(url, toolId, opts); },
    // Đổi birth (shape bất kỳ) sang shape contract để gửi Shell.setContext({birth}).
    birthToApi: function (b) { return birthToApi(b); },
    // Ngày sinh truyền THẲNG qua URL (?ngay=&thang=&nam=&gio=&gioitinh=&namxem=),
    // `gio` là giờ DƯƠNG 0–23 (không phải chỉ số địa chi) — khớp field gioHour của
    // TuviForm.setData, tránh nhánh gioIdx của nó.
    //
    // Dùng cho link từ các trang SEO tĩnh (/la-so/*): slug ĐÃ chứa đủ ngày/giờ/giới
    // nhưng trước đây CTA trỏ trơ tới /luan-giai.html, nên người đọc bị trả về một
    // form TRỐNG và phải gõ lại đúng cái ngày sinh vừa xem — đo 7 ngày (28/07):
    // 35 khách đọc trang SEO, đúng 1 người đi tiếp sang tool.
    _birthFromQuery: function () {
      var p, ngay, thang, nam, gio, nx, b;
      try { p = new URLSearchParams(window.location.search); } catch (e) { return null; }
      ngay = parseInt(p.get('ngay'), 10); thang = parseInt(p.get('thang'), 10); nam = parseInt(p.get('nam'), 10);
      // parseInt(null) = NaN → mọi so sánh false → thiếu tham số là tự loại.
      if (!(ngay >= 1 && ngay <= 31) || !(thang >= 1 && thang <= 12) || !(nam >= 1900 && nam <= 2100)) return null;
      b = { ngay: ngay, thang: thang, nam: nam, gioitinh: p.get('gioitinh') === 'nu' ? 'nu' : 'nam' };
      if (p.get('ten')) b.hoten = String(p.get('ten')).slice(0, 60);
      gio = parseInt(p.get('gio'), 10);
      if (gio >= 0 && gio <= 23) { b.gioHour = gio; b.gioPhut = 0; }
      nx = parseInt(p.get('namxem'), 10);
      if (nx >= 2000 && nx <= 2100) b.namxem = nx;
      return b;
    },
    // Điền sẵn form (3 trang la-so/luan-giai/bat-tu dùng chung TuviForm mode:'compact'
    // + input #inpNamxem riêng cho năm luận).
    // URL ĐÈ localStorage: người bấm một link lá số cụ thể muốn xem lá số TRONG link
    // đó, không phải lá số họ tra lần trước.
    prefillForm: function () {
      var b = this._birthFromQuery() || this.getRememberedBirth(); if (!b) return false;
      if (typeof TuviForm !== 'undefined') TuviForm.setData(b);
      var namxemEl = document.getElementById('inpNamxem');
      if (namxemEl && b.namxem != null && b.namxem !== '') namxemEl.value = b.namxem;
      return true;
    },
    // true nếu URL có ?auto=1 (đến từ nút chuyển tay giữa tool) → trang tự chạy.
    autoRun: function () { return /[?&]auto=1\b/.test(window.location.search); },
    // ── Empty-state intro (hướng B): giới thiệu CỐ ĐỊNH cho tool — không còn
    // ẩn-vĩnh-viễn-sau-lần-đầu (từng qua localStorage) hay nút ✕ tự đóng: box
    // này là danh thiếp của tool, không phải tip dùng một lần, nên luôn hiện
    // lại mỗi lần mở trang. Gọi ở init: introOnce('bat-tu', {title, desc}).
    // Cần 1 phần tử #introHost trên trang (đặt trên form). `dismissIntro` vẫn
    // ẩn box khi trang ĐÃ có kết quả trong lượt xem hiện tại (đỡ chiếm chỗ
    // phía trên kết quả) — chỉ ẩn cho lượt xem này, mở lại trang thì box về.
    // Lệch tên giữa SHELL_INTRO.key và tool_id thật (nguồn chính là
    // `TOOL_AVATAR_ALIAS` trong lib/media/tool-avatar-prompt.ts — chép tay
    // sang đây vì shell.js là script thường, không import được TS).
    _AVATAR_ALIAS: {
      'bat-tu': 'tu-binh', 'chon-ngay': 'chon-ngay-tot', 'dat-ten': 'dat-ten-con',
      'luan-giai': 'laso', 'luan-giai-tuvi': 'luan-giai-tuvi', 'sinh-con': 'xem-tuoi-sinh-con', 'thanh-tuong-pro': 'thanh-tuong',
    },
    avatarUrl: function (key) { return '/tool-avatars/' + (this._AVATAR_ALIAS[key] || key) + '.webp'; },
    introOnce: function (key, opts) {
      var host = document.getElementById('introHost');
      if (!host) return;
      // Trang có thể dựng SẴN box này bằng HTML tĩnh (xem app-luan-giai.html):
      // chèn bằng JS thì box ra đời SAU lần vẽ đầu, đẩy cả `.ws-body` xuống
      // (đo trên prod: CLS 0,198 và Render Delay 5,3 giây của LCP — chính
      // `.intro-d` là phần tử LCP). Thấy box đã có thì KHÔNG dựng lại: dựng lại
      // là thay phần tử đang hiện bằng phần tử mới y hệt, mất trắng cái lợi.
      // Trang tĩnh khai `SHELL_INTRO={key:'…'}` (không title/desc) — chữ nằm
      // trong HTML, MỘT bản duy nhất, không có bản chép để trôi.
      if (!host.querySelector('.intro-card')) {
        host.innerHTML = '<div class="intro-card">' +
          '<div class="intro-body">' +
          '<img class="intro-avatar" src="' + this.avatarUrl(key) + '" alt="" loading="lazy" onerror="this.remove()">' +
          '<div class="intro-text">' +
          '<div class="intro-t">' + esc(opts.title || '') + '</div>' +
          '<div class="intro-d">' + (opts.desc || '') + '</div>' +
          '<div id="introSrc"></div>' +
          '</div></div></div>';
      }
      // `#introSrc` nay chở dòng "Thầy X đứng tên" (`fillIntroMaster`, điền
      // khi catalog về). Dòng nguồn/cổ pháp đầy đủ vẫn ở CUỐI kết quả qua
      // `maybeAppendSrcNote()`.
    },
    // Gọi khi trang đã chạy (có kết quả): ẩn intro cho LƯỢT XEM này (không
    // nhớ qua localStorage) — box quay lại mỗi khi mở trang mới.
    dismissIntro: function () { var h = document.getElementById('introHost'); if (h) h.innerHTML = ''; },
    // Chia sẻ kết quả khung giữa (workspace).
    //
    // ⚠️ KHÔNG BẮT BUỘC nữa. Shell tự bật nút Chia sẻ cho mọi tool có khai
    // vùng kết quả (`data-ws-result`, hoặc id đã thành lệ `#resPanel` /
    // `#resultCard`) và tự gỡ khi vùng đó biến mất. Hàm này là chỗ LÀM GIÀU:
    // gọi khi muốn bản chia sẻ đẹp hơn bản shell tự suy từ DOM —
    // {kind:'image'|'text', title, imageUrl?, text?, blocks?}. `blocks` (tùy
    // chọn) = mảng {header?,image?,text?} để trang /ket-qua render lại y hệt
    // layout card (.res-block) của workspace thay vì ảnh+text phẳng (vd Cung
    // Phu Thê / Chân Dung / Luận Giải).
    //
    // `setShareable(null)` nay là một CÂU KHẲNG ĐỊNH — "lượt này KHÔNG có gì
    // đáng chia sẻ" (fetch hỏng, khung đang hiện câu báo lỗi) — nên nó tắt cả
    // lưới đỡ tự suy tới lượt chạy sau. Chỉ để dọn nút khi quay về form thì
    // KHÔNG cần gọi: shell thấy vùng kết quả ẩn đi là tự gỡ.
    /** Một dòng tóm tắt lá số — trang tự render để hiện trên màn hình, dùng
     *  CHUNG chuỗi với bản chèn vào link chia sẻ (không lệch nhau). */
    birthSummary: function (b) { return birthSummaryLine(b); },
    setShareable: function (o) {
      // Chốt trạng thái hiện/ẩn TRƯỚC rồi mới tắt tiếng: gọi ngược lại thì cạnh
      // lên "lượt chạy mới" của chính lượt này gỡ luôn cờ vừa đặt (tool báo lỗi
      // khi khung kết quả đang hiện → shell vẫn tự đỡ đè lên lời khai của tool).
      if (!o) { shareable = null; refreshWsShare(); _shareMuted = true; autoShare = null; renderShareBtn(); renderFbBtn(); return; }
      shareable = normalizeShare(o); _shareMuted = false;
      renderShareBtn();
      renderFbBtn();
      scheduleReportSnapshot();
    },
    // Kích hoạt CHÍNH luồng "Chia sẻ" của toolbar (native share sheet trên di
    // động, modal Facebook/Zalo/WhatsApp trên desktop) từ một nút do TRANG tự
    // vẽ — dùng cho CTA "Rủ [tên] so lá số" đặt ngay dưới kết quả tương hợp,
    // đúng khoảnh khắc tò mò cao nhất thay vì chờ tới thanh công cụ chung.
    // No-op nếu chưa có `currentShare()` (shareWorkspace tự kiểm).
    shareNow: function () { shareWorkspace(); },
    // Kích hoạt CHÍNH luồng "Lưu PDF" (bìa sách + mục lục + ảnh minh hoạ nếu
    // có, xem printWorkspace/ensurePrintBook) từ một nút do TRANG tự vẽ —
    // dùng cho thẻ "Báo cáo đã sẵn sàng" (tools-shared/report-delivery.js).
    // CÙNG một đường với FAB `wsPdfBtn` — không dựng đường in thứ hai.
    printNow: function () { printWorkspace(); },
    // Bản PDF dựng ở SERVER cho trình duyệt nhúng trong app (xem inAppPdf) —
    // report-delivery.js khai khi trang biết slug bản đã mua; null để gỡ.
    setServerPdf: function (o) { serverPdf = o || null; },
    // Nguồn PDF từ bản chụp báo cáo của trang hiện tại (null khi chưa đăng nhập)
    // — report-delivery.js dùng cho nút "Gửi PDF vào Zalo" của tool không có slug.
    reportPdf: function () { return snapshotPdfSource(); },
    /**
     * Khung giữa ĐANG có một kết quả thật hay chưa — CÙNG ngưỡng mà nút Chia
     * sẻ / Lưu PDF / dòng ghi nguồn đã dùng (`currentShare()`).
     *
     * Có để `feedback.js` khỏi tự chế phép đo thứ hai. Bản đầu nó đếm
     * `innerText` TRẦN của vùng kết quả và vượt ngưỡng ở 18/36 trang NGAY KHI
     * TẢI — vì `innerText` đếm cả nút, ô nhập, thẻ giới thiệu và tường trả
     * phí. Hậu quả: mời người ta chấm điểm một bản luận giải chưa hề tồn tại.
     * `domShareText()` bỏ đúng những thứ đó (SHARE_SKIP_SEL) nên nó mới là
     * phép đo đúng — và đã được nút Chia sẻ dùng thật từ trước.
     */
    hasResult: function () { return !!currentShare(); },
    // Nguồn 15 thầy (id/name/style) cho trang `/app/thay` (Các Thầy) — CÙNG
    // mảng AUTHOR_ROSTER dùng cho modal "Chọn thầy luận giải" của rail, không
    // chép tay lần hai. `chooseAuthor(id)` ghim thầy đó cho phiên hiện tại
    // (localStorage `tvc_author_v1`) rồi tự sơn lại rail nếu rail đang mở.
    authorRoster: AUTHOR_ROSTER,
    chooseAuthor: function (id) { _authorChosen = true; setAuthor(id); },
  };
  window.Shell = Shell;

  function ask(text) {
    if (streaming || !ctx) return;
    var ta = document.getElementById('railInput');
    ta.value = text; sendMsg();
    Shell.openRail();
  }

  function newChat() {
    messages = [];
    sessionId = newId();
    // Xoá con trỏ phiên sống trong tab — không thì reload NGAY SAU "hội thoại
    // mới" (chưa kịp gửi câu nào) sẽ nối nhầm lại đúng cái vừa bị đóng.
    try { sessionStorage.removeItem(sessLiveKey(ACTIVE)); } catch (e) { /* ignore */ }
    if (ctx) {
      // Thread mới cùng ngữ cảnh: giữ restore/title, đổi id để không đè phiên cũ.
      curMeta = { restore: (curMeta && curMeta.restore) || { birth: birthSnapshot(), scenario: ctx.scenario || null }, title: (curMeta && curMeta.title) || T('js.shellui.phien', 'Phiên'), createdAt: Date.now() };
      ctxChips = ctxChipsOrig.slice(); ctxChipsSrc = 'static';
      if (CHAT_HOME && _ctxOpts) { _navDone = false; paintHomeHeader(); greet(_ctxOpts); }
      else greet({ greeting: T('js.shellui.bat-dau-hoi-thoai-moi-ban', 'Bắt đầu hội thoại mới. Bạn muốn hỏi gì về lá số này?') });
      // Hội thoại mới → đếm lại câu, và cho thẻ mời có cơ hội hiện lại (một lần
      // mỗi hội thoại, không phải một lần mỗi phiên trình duyệt).
      _suggestShown = false; pendingSuggest = null;
      renderRailMeter();
    }
  }


  // ── MINH BẢO DẪN ĐƯỜNG (màn chat trang chủ, 2026-09-26) ──
  // Câu đầu tiên KHÔNG đi thẳng vào model: hỏi `/api/thay-hoi` (đọc chủ đề,
  // không gọi model, không tốn Lượng) xem thầy nào phụ trách, rồi mời thầy đó
  // vào. Người dùng bấm "Mời thầy vào" thì mới gửi câu hỏi — bằng giọng của
  // đúng thầy vừa vào (`setAuthor` → `authorId` gửi kèm lượt chat).
  function paintHomeHeader() {
    var host = document.getElementById('shell-rail'); if (!host) return;
    var ava = host.querySelector('.rail-ava'); if (ava) ava.src = _navDone ? authorAva() : '/seal-128.webp';
    var t = document.getElementById('railHTitle'); if (t) t.textContent = _navDone ? authorLabel() : T('js.shell.minh-bao', 'Minh Bảo');
    var sp = host.querySelector('.rail-h span'); if (sp) sp.textContent = _navDone ? T('js.shellui.dang-tiep-chuyen', 'Đang tiếp chuyện') : T('js.shellui.nguoi-dan-duong', 'Người dẫn đường');
  }
  function navBubble(html) {
    var chat = document.getElementById('chat');
    var row = document.createElement('div'); row.className = 'msg a nav';
    row.innerHTML = ('<img class="msg-ava" src="/seal-128.webp" alt=""><div class="msg-body"><div class="nav-nm">' + T('js.shellui.minh-bao-nguoi-dan-duong', 'Minh Bảo · người dẫn đường') + '</div>') + html + '</div>';
    chat.appendChild(row); chat.scrollTop = chat.scrollHeight;
    return row;
  }
  function authorById(id) { return AUTHOR_ROSTER.filter(function (a) { return a.id === id; })[0] || null; }

  // ── Bộ đếm "đang xem / lượt hỏi hôm nay" dưới lời chào màn chat trang chủ ──
  // ⚠️ SỐ MÔ PHỎNG THEO YÊU CẦU HENRY (chốt 2026-08-26, nới biên 2026-09-20:
  // "cho số nó to lên, chục trăm ngàn"; gắn lại 2026-09-27 sau khi gỡ khỏi
  // sidebar). Số THẬT vẫn ở `/api/pulse` + RPC `pulse_stats()` — khi traffic
  // thật đủ lớn, thay `simulatePulse()` bằng một lượt fetch `/api/pulse`.
  // Chỉ chạy khi lời chào còn trên màn (tick tự dừng khi `#hpOnline` biến
  // mất) và bỏ qua lúc tab bị ẩn — không còn timer chạy nền trên mọi trang.
  var _pulseData = null, _pulseDayKey = null, _pulseTimer = null;
  var PULSE_HOUR_CURVE = [
    0.22, 0.18, 0.15, 0.14, 0.16, 0.22, 0.35, 0.5, 0.62, 0.7, 0.75, 0.72,
    0.68, 0.72, 0.8, 0.88, 0.9, 0.86, 0.92, 0.88, 0.8, 0.65, 0.5, 0.34,
  ];
  // `online` nhảy cả hai chiều quanh đường cong giờ VN; `promptsToday` CHỈ
  // cộng dồn và tự về đầu khi qua ngày mới giờ VN.
  function simulatePulse() {
    var d = new Date(); var now = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
    var dayKey = now.getFullYear() + '-' + now.getMonth() + '-' + now.getDate();
    var factor = PULSE_HOUR_CURVE[now.getHours()];
    if (!_pulseData || _pulseDayKey !== dayKey) {
      _pulseDayKey = dayKey;
      _pulseData = {
        online: Math.round(5000 + factor * 25000 + Math.random() * 1500),
        promptsToday: Math.round(40000 + factor * 130000 + Math.random() * 2000),
      };
    } else {
      var target = Math.round(5000 + factor * 25000);
      _pulseData.online = Math.max(3000, Math.min(35000, Math.round(_pulseData.online * 0.9 + target * 0.1 + (Math.random() - 0.42) * 400)));
      if (Math.random() < 0.55) _pulseData.promptsToday += Math.round(Math.random() * 150) + (Math.random() < 0.12 ? 400 : 0);
    }
    return _pulseData;
  }
  function paintPulse() {
    var o = document.getElementById('hpOnline'), p = document.getElementById('hpPrompts');
    if (!o || !p) return false;
    var d = simulatePulse();
    o.textContent = d.online.toLocaleString('vi-VN');
    p.textContent = d.promptsToday.toLocaleString('vi-VN');
    return true;
  }
  function startPulse() {
    if (_pulseTimer) clearTimeout(_pulseTimer);
    if (!paintPulse()) return;
    (function tick() {
      _pulseTimer = setTimeout(function () {
        if (document.hidden) { tick(); return; }
        if (paintPulse()) tick(); else _pulseTimer = null;
      }, 5000 + Math.random() * 5000); // 5-10s, nhịp ngẫu nhiên cho tự nhiên
    })();
  }

  // ── Xin ngày sinh NGAY TRONG màn chat trang chủ ──
  // Hai cửa: nút "Lập lá số" dưới lời chào, và khi câu hỏi đầu thuộc một chủ
  // đề cung (`/api/thay-hoi` trả `chuDe`) mà chưa có lá số — thầy vừa vào sẽ
  // xin ngày sinh trước rồi mới luận. Form là `TuviForm.renderChat` (một
  // nguồn với mọi tool chat-first), nạp lười: `tuvi-form.js` ném lỗi nếu
  // `vn-timezone.js` chưa có, nên nạp TUẦN TỰ. Có lá số thì rail gửi `birth`,
  // server tự lập lá số — y như lúc trang mở với lá số đã nhớ.
  function askBirthHome(cb, q1) {
    var chat = document.getElementById('chat');
    if (!chat || !ctx) return;
    var hero = chat.querySelector('.home-hero'); if (hero) hero.remove();
    document.body.classList.remove('chat-empty');
    var input = document.getElementById('railInput');
    var ph = input ? input.placeholder : '';
    if (input) { input.disabled = true; input.placeholder = T('js.shellui.tra-loi-cau-hoi-o-tren', 'Trả lời câu hỏi ở trên…'); }
    setSend(false); streaming = true; renderSuggs();
    var release = function () {
      streaming = false;
      if (input) { input.disabled = false; input.placeholder = ph; }
      setSend(true); renderSuggs();
    };
    ensureScripts(['/tools-shared/vn-timezone.js?v=1', '/tools-shared/noi-sinh.js?v=3'], function (e1) {
      ensureScripts(['/tuvi-form.js?v=16'], function (e2) {
        if (e1 || e2 || typeof TuviForm === 'undefined') {
          release();
          inlineErrorBubble(chat, T('js.shellui.chua-mo-duoc-form-ngay-sinh', 'chưa mở được form ngày sinh.'), '/app/la-so');
          return;
        }
        TuviForm.renderChat({
          prefix: 'home',
          q1: q1 || (cb ? T('js.shellui.chuyen-nay-thay-phai-xem-la', 'Chuyện này thầy phải xem lá số của con mới nói cho sát. Cho thầy xin họ tên và giới tính nhé.')
                 : T('js.shellui.cho-minh-xin-ho-ten-va', 'Cho mình xin họ tên và giới tính của bạn nhé.')),
          onDone: function (d) {
            try { Shell.rememberBirth(d); } catch (e) { /* ignore */ }
            var b = inlineBirth(d);
            ctx.birth = b; ctx.scenario = null;
            if (_ctxOpts) { _ctxOpts.birth = b; delete _ctxOpts.scenario; }
            release();
            try { track('nav_birth', { tool_id: ACTIVE || 'home', meta: { from: cb ? 'join' : 'hero' } }); } catch (e) { /* ignore */ }
            paintHomeCtx();
            if (cb) { cb(); return; }
            if (_navDone) thayBubble(T('js.shellui.thay-da-lap-la-so-cua', '<p>Thầy đã lập lá số của <b>') + esc(b.name || 'con') + T('js.shellui.con-hoi-tiep-di', '</b>. Con hỏi tiếp đi.</p>'));
            else navBubble(T('js.shellui.da-co-la-so-cua', '<p>Đã có lá số của <b>') + esc(b.name || T('js.shellui.banx', 'bạn')) + T('js.shellui.gio-ke-chuyen-cua-ban-di', '</b>. Giờ kể chuyện của bạn đi, mình mời đúng thầy vào xem.</p>'));
            if (input) input.focus();
          },
        });
      });
    });
  }
  // Thanh "Đang xem lá số: <tên · ngày sinh> [Đổi]" đầu khung chat trang chủ —
  // Henry 2026-09-27: khách phải biết cuộc chat này đang hỏi cho LÁ SỐ nào.
  // Chưa có lá số thì ẩn (lời chào đã có nút "Lập lá số").
  function paintHomeCtx() {
    var c = document.getElementById('railCtx'), t = document.getElementById('railCtxTxt');
    if (!c || !t) return;
    var b = ctx && ctx.birth;
    if (!b || !b.day || !b.month || !b.year) { c.style.display = 'none'; return; }
    c.style.display = '';
    t.innerHTML = T('js.shellui.dang-xem-la-so', 'Đang xem lá số: <b>') + esc((b.name ? b.name + ' · ' : '') + b.day + '/' + b.month + '/' + b.year) + '</b>' +
      ('<button type="button" class="ctx-chg">' + T('js.shellui.doi', 'Đổi') + '</button>');
    t.querySelector('.ctx-chg').addEventListener('click', function () {
      askBirthHome(null, _navDone ? T('js.shellui.con-muon-thay-xem-la-so', 'Con muốn thầy xem lá số của ai? Cho thầy xin họ tên và giới tính nhé.') : null);
    });
  }
  var _navNeedBirth = false;
  var _navQ = '';
  function navigate(text) {
    var input = document.getElementById('railInput');
    input.value = ''; autoGrow(input);
    document.body.classList.remove('chat-empty');
    var chat = document.getElementById('chat');
    var hero = chat.querySelector('.home-hero'); if (hero) hero.remove();
    var u = document.createElement('div'); u.className = 'msg u'; u.textContent = text; chat.appendChild(u);
    _navQ = text;
    var wait = navBubble('<span class="typing"><i></i><i></i><i></i></span>');
    setSend(false); streaming = true; renderSuggs();
    try { track('nav_route', { tool_id: ACTIVE || 'home' }); } catch (e) { /* ignore */ }
    var done = false;
    var finish = function (r) {
      if (done) return; done = true;
      streaming = false; setSend(true); renderSuggs();
      wait.remove();
      var a = authorById(r && r.thay) || authorById('thai-hu') || AUTHOR_ROSTER[0];
      var nghia = r && r.nghia;
      var mon = r && r.mon;
      _navNeedBirth = !!(r && r.chuDe); // chủ đề cung (tình duyên, công việc…) cần lá số
      // `nghia` là tên chủ đề tiếng Việt do server trả (luan-chu-de) ⇒ ngoài vi dùng câu không nêu chủ đề.
      var viTrang = !window.I18n || !window.I18n.locale || window.I18n.locale === 'vi';
      navBubble((nghia && viTrang
        ? T('js.shellui.chuyen-x-nguoi-xem-ky-nhat', '<p>Chuyện {nghia} thì người xem kỹ nhất là <b>Thầy {ten}</b>. Mình mời thầy vào ngay.</p>', { nghia: esc(nghia), ten: esc(mn(a)) })
        : T('js.shellui.cau-nay-nguoi-xem-ky-nhat', '<p>Câu này thì người xem kỹ nhất là <b>Thầy {ten}</b>. Mình mời thầy vào ngay.</p>', { ten: esc(mn(a)) })) +
        '<div class="nav-card"><img src="/authors/' + a.id + '.jpg" alt="" width="48" height="48" loading="lazy"><div>' + T('js.shellui.b-thay-ten', '<b>Thầy {ten}</b>', { ten: esc(mn(a)) }) + (mon ? '<span>' + esc(DB('js.thay.disc-' + a.id, mon)) + '</span>' : '') + '</div></div>');
      // Henry 2026-09-27: mời thầy vào LUÔN, không bắt khách bấm "Mời thầy vào"
      // — chờ một nhịp ngắn cho kịp đọc thẻ thầy rồi mới vào.
      setTimeout(function () { joinThay(a.id); }, 700);
    };
    // Mạng chậm/lỗi thì vẫn phải mời được ai đó — rơi về thầy tiếp khách.
    setTimeout(function () { finish(null); }, 4000);
    fetch('/api/thay-hoi?q=' + encodeURIComponent(text.slice(0, 500)), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(finish)
      .catch(function () { finish(null); });
  }
  function joinThay(id) {
    if (!authorById(id)) return;
    _authorChosen = true;
    setAuthor(id);
    if (_navDone) { paintHomeHeader(); return; } // đổi thầy giữa chừng: chỉ đổi người nói
    _navDone = true;
    paintHomeHeader();
    var a = authorById(id), chat = document.getElementById('chat');
    var hero = chat.querySelector('.home-hero'); if (hero) hero.remove();
    document.body.classList.remove('chat-empty');
    var sys = document.createElement('div'); sys.className = 'nav-sys';
    sys.innerHTML = '<img src="/authors/' + a.id + '.jpg" alt="" width="18" height="18">' + T('js.shellui.thay-ten-da-vao', 'Thầy {ten} đã vào tiếp chuyện', { ten: esc(mn(a)) });
    chat.appendChild(sys);
    try { track('nav_join', { tool_id: ACTIVE || 'home', meta: { thay: id } }); } catch (e) { /* ignore */ }
    if (!_navQ || !ctx) return;
    var send = function () {
      var input = document.getElementById('railInput');
      input.value = _navQ; _navQ = '';
      _skipEcho = true;
      sendMsg();
    };
    if (_navNeedBirth && !ctx.birth) { _navNeedBirth = false; askBirthHome(send); return; }
    send();
  }

  // Bấm vào một thầy ở trang chủ `/` (`/app?thay=<id>`, không kèm câu hỏi):
  // thầy vào thẳng, tự giới thiệu mình xem gì (câu chào + môn đọc từ
  // `master_profiles` qua ToolPrices — nguồn duy nhất, không chép chữ), rồi
  // xin ngày sinh nếu chưa có lá số. Bắc Minh (xem tướng qua ảnh) và Linh Cơ
  // (gieo quẻ) không cần lá số nên không xin.
  var NO_BIRTH_THAY = { 'bac-minh': 1, 'linh-co': 1 };
  function thayBubble(html) {
    var chat = document.getElementById('chat');
    var row = document.createElement('div'); row.className = 'msg a';
    row.innerHTML = '<img class="msg-ava" src="' + authorAva() + '" alt=""><div class="msg-body">' + html + '</div>';
    chat.appendChild(row); chat.scrollTop = chat.scrollHeight;
  }
  function introThay(id) {
    var a = authorById(id); if (!a) return;
    var done = false;
    var say = function (m) {
      if (done) return; done = true;
      var input = document.getElementById('railInput');
      thayBubble('<p>' + ((m && m.greeting) ? esc(DB('js.thay.greet-' + id, m.greeting)) : T('js.shellui.thay-ten-day', 'Thầy {ten} đây.', { ten: esc(mn(a)) })) + '</p>' +
        (m && m.discipline ? T('js.shellui.thay-chuyen-xem-mon', '<p>Thầy chuyên xem <b>{mon}</b>.</p>', { mon: esc(DB('js.thay.disc-' + id, m.discipline)) }) : '') +
        // Đến từ link chia sẻ: joinThay() đã dọn #chat nên câu báo phải đi cùng lời chào.
        (_fromshareId ? '<p>' + FROMSHARE_NOTE + (ctx && ctx.birth ? T('js.shellui.thay-xem-cho-con-tren-la', ' Thầy xem cho con trên lá số của chính con.') : '') + '</p>' : ''));
      if (NO_BIRTH_THAY[id] || !ctx || ctx.birth) { if (input) input.focus(); return; }
      askBirthHome(function () {
        thayBubble(T('js.shellui.thay-da-lap-la-so-cua', '<p>Thầy đã lập lá số của <b>') + esc((ctx.birth && ctx.birth.name) || 'con') + T('js.shellui.con-muon-thay-xem-chuyen-gi', '</b>. Con muốn thầy xem chuyện gì trước?</p>'));
        if (input) input.focus();
      }, T('js.shellui.de-thay-xem-cho-sat-cho', 'Để thầy xem cho sát, cho thầy xin họ tên và giới tính của con trước nhé.'));
    };
    setTimeout(function () { say(null); }, 3000); // mạng chậm thì vẫn chào
    ensureToolPrices().then(function () {
      if (!window.ToolPrices) return say(null);
      window.ToolPrices.load().then(function (d) {
        say(window.ToolPrices.masters(d).filter(function (m) { return m.id === id; })[0] || null);
      }, function () { say(null); });
    });
  }

  async function sendMsg() {
    if (streaming || !ctx) return;
    var input = document.getElementById('railInput');
    var text = input.value.trim();
    var imgs = pendingImages.slice();
    if (!text && !imgs.length) return;
    // Câu ĐẦU TIÊN ở màn chat trang chủ: Minh Bảo mời đúng thầy trước đã.
    if (CHAT_HOME && !_navDone && !imgs.length) { navigate(text); return; }
    try { track('chat_msg', { tool_id: ACTIVE, slug: (ctx && ctx.scenario && ctx.scenario.type) || null, meta: { has_img: imgs.length > 0 } }); } catch (e) { /* ignore */ }
    // Bước 2 của "Khởi Hành" (public/app-home.html) cho KHÁCH VÔ DANH: server
    // không có user_id để tra `events.chat_msg`, nên bậc 0 tự đếm ở máy. Cờ này
    // là NGUỒN DUY NHẤT cho bậc 0 — sau khi đăng ký, bằng chứng thật lấy từ
    // chính dòng `events` mà `track('chat_msg', …)` ở trên vừa ghi (user_id gắn
    // được ngay nếu đã đăng nhập lúc bấm gửi), không cần đồng bộ cờ này lên server.
    try { localStorage.setItem('tvp_kh_hoi', '1'); } catch (e) { /* ignore */ }
    // Câu GỐC cho hàng "Nghe thêm môn khác" — lượt mời mang câu gốc theo, để
    // lần bấm tiếp không lồng "@Tên, @Tên, …" vào nhau.
    var _soQ = _soPendingQ || text; _soPendingQ = null;
    var _hc = _hcNext; _hcNext = false;
    input.value = ''; autoGrow(input);
    var chat = document.getElementById('chat');
    var empty = document.getElementById('railEmpty'); if (empty) empty.remove();
    document.body.classList.remove('chat-empty');
    var u = document.createElement('div'); u.className = 'msg u';
    if (_skipEcho) { _skipEcho = false; u = null; }
    else if (imgs.length) {
      u.innerHTML = '<div class="msg-imgs">' + imgs.map(function (im) { return '<img src="' + im.url + '" alt="">'; }).join('') + '</div>' + (text ? '<div>' + esc(text) + '</div>' : '');
    } else { u.textContent = text; }
    if (u) chat.appendChild(u);
    var um = { role: 'user', content: text };
    if (imgs.length) um.images = imgs.map(function (im) { return { data: im.data, mediaType: im.mediaType }; });
    messages.push(um);
    pendingImages = []; renderThumbs();
    var row = document.createElement('div'); row.className = 'msg a';
    var av = document.createElement('img'); av.className = 'msg-ava'; av.src = authorAva(); av.alt = '';
    var typing = document.createElement('div'); typing.className = 'msg-body';
    row.appendChild(av); row.appendChild(typing);
    typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>'; chat.appendChild(row);
    chat.scrollTop = chat.scrollHeight;
    // Tường ĐĂNG KÝ cho khách đã hết lượt dùng thử. GIỮ câu đang hỏi dở: đăng ký
    // xong (nhất là OAuth, tải lại trang) người ta khỏi gõ lại — 45% người đăng
    // ký từng không hỏi thêm câu nào khi câu này bị bỏ.
    function trialWall() {
      _rc.anon = true; _rc.anonLeft = 0; renderRailMeter();
      var _tq = text;
      try {
        sessionStorage.setItem('app_pending_ask', JSON.stringify({ q: _tq, t: Date.now(), p: location.pathname }));
        var _ts = location.search;
        localStorage.setItem('auth_return_to', location.pathname + (/[?&]auto=1\b/.test(_ts) ? _ts : (_ts ? _ts + '&auto=1' : '?auto=1')));
      } catch (e) { /* ignore */ }
      typing.innerHTML = ('<p>' + T('js.shellui.hoi-thay-can-tai-khoan', 'Hỏi Thầy cần có tài khoản.') + ' <a href="#" id="railSignupLink" style="color:var(--blue);font-weight:600">' + T('js.shellui.dang-ky-link', 'Đăng ký') + '</a> ' + T('js.shellui.de-hoi-tiep-cau-vua-roi', 'để hỏi tiếp — câu vừa rồi sẽ được trả lời ngay sau khi đăng ký.') + '</p>');
      var _sl = document.getElementById('railSignupLink');
      if (_sl) _sl.addEventListener('click', function (ev) { ev.preventDefault(); openAnonSignupModal(_tq); });
      openAnonSignupModal(_tq);
      streaming = false; setSend(true); messages.pop();
    }
    // Đã BIẾT là hết lượt (rail-status báo `anonTrialLeft: 0`, ví dụ khi
    // `anon.rail_trial_turns=0`) ⇒ chặn NGAY, không hiện "đang gõ" rồi mới từ
    // chối sau một vòng mạng (QC 16/12: trông như Thầy sắp trả lời rồi đòi đăng
    // ký). Đã đăng nhập ở tab khác mà `_rc` còn cũ ⇒ để server quyết.
    if (_rc.anon && _rc.anonLeft === 0 && !imgs.length && !(window.Auth && Auth.isLoggedIn && Auth.isLoggedIn())) { trialWall(); return; }
    streaming = true; setSend(false); renderSuggs();

    var acc = '';
    // Đo trải nghiệm chat THẬT thay vì đoán: ttft_ms (chữ đầu xuất hiện sau bao
    // lâu — cái người dùng CẢM NHẬN là "nhanh/chậm") và total_ms (trọn câu trả
    // lời). chat_msg (ở trên) chỉ đếm CÓ hỏi, không nói được có mượt hay không.
    var _t0 = Date.now(), _ttft = null;
    try {
      var headers = { 'Content-Type': 'application/json' };
      var token = await freshToken(); if (token) headers['Authorization'] = 'Bearer ' + token;
      // anon_id đi kèm để server đếm lượt DÙNG THỬ khi chưa đăng nhập. Người đã
      // đăng nhập vẫn gửi (vô hại — server bỏ qua vì có token).
      // historyMode:'delta' (bước 2 hướng tới session thật): chỉ gửi tin MỚI
      // (um) — server tự ghép lịch sử từ chat_sessions (khớp cùng sessionId,
      // đã ghi từ lượt trước). Đỡ gửi lại nguyên cục 12 tin (kèm ảnh) mỗi lượt.
      // `client.page` (giai đoạn 3 chat-first) = ACTIVE trang đang gửi — chỉ để
      // server chặn tự-gợi-ý chính tool đang mở khi gợi ý sản phẩm, xem chú
      // thích `page` trong lib/contract/v1.ts. Không dùng cho quyền hạn/tính phí.
      var body = { session_id: sessionId, stream: true, historyMode: 'delta', messages: [um], client: { platform: 'web', version: '1.0.0', anon_id: anonId(), page: ACTIVE } };
      if (ctx.birth) body.birth = ctx.birth;
      if (ctx.scenario) body.scenario = ctx.scenario;
      // "@mention" (P3 "mời thầy khác") — chỉ có tác dụng ở luồng LÁ SỐ (không
      // có ctx.scenario); trong một kịch bản khác (vd đang chat Bát Tự) thì @
      // một thầy khác không có ý nghĩa gì để server xử lý.
      if (!ctx.scenario) {
        var addressed = detectAddressMaster(text);
        // "@" đúng thầy ĐANG tiếp chuyện (vd vào từ trang "Các Thầy" chọn Tâm
        // Kính) thì không có ai để "mời vào" — gửi addressMaster là ép thầy tự
        // mời chính mình.
        if (addressed && _author && addressed === _author.id) addressed = null;
        if (addressed) body.addressMaster = addressed;
        var member = detectAddressMember(text);
        if (member) body.addressMember = member;
        if (_hc) body.hoiChan = true;
      }
      if (ctx.wrap) body.wrap = ctx.wrap;
      if (ctx.wrapBirthB) body.wrapBirthB = ctx.wrapBirthB;
      // Văn phong thầy: gửi top-level (luồng lá số) + trong scenario (luồng kịch bản).
      // `authorId` (hellobot-ui-redesign Đợt 4) là khoá THẬT đổi giọng — server
      // tra vào lib/agent/personas.ts, không tin authorName/authorStyle (giữ lại
      // CHỈ để hiển thị, cùng lý do đã ghi ở lib/contract/v1.ts).
      if (_author) {
        body.authorName = _author.name; body.authorStyle = _author.style; body.authorId = _author.id;
        if (body.scenario) { body.scenario = Object.assign({}, body.scenario, { authorName: _author.name, authorStyle: _author.style, authorId: _author.id }); }
      }
      var res = await fetch('/api/v1/chat', { method: 'POST', headers: headers, body: JSON.stringify(body) });
      // ── 401 dù VỪA gửi token → ép xoay MỘT lần rồi thử lại ─────────────
      // Còn đúng một khe hở sau khi đã kiểm hạn ở trên: đồng hồ máy lệch, hoặc
      // phiên bị thu hồi phía server. Thử lại một lượt rẻ hơn nhiều so với việc
      // quẳng tường đăng nhập vào mặt người đang đăng nhập. CHỈ thử khi lượt
      // đầu CÓ token — không có token thì đây là khách thật, 401 là đúng.
      if (res.status === 401 && token && window.Auth && Auth.refresh) {
        var token2 = null;
        try { token2 = await Auth.refresh(); } catch (e) { /* ignore */ }
        if (token2 && token2 !== token) {
          headers['Authorization'] = 'Bearer ' + token2;
          res = await fetch('/api/v1/chat', { method: 'POST', headers: headers, body: JSON.stringify(body) });
        }
      }
      if (res.status === 401) {
        // Hết phần DÙNG THỬ (khách vô danh đã hỏi hết số câu được cấp) → tường
        // ĐĂNG KÝ, không phải hộp đăng nhập trơ. Người này chưa có tài khoản nên
        // phải cho họ thấy đăng ký đổi được gì.
        var _isTrial = false;
        try { var _ed = await res.clone().json(); _isTrial = _ed && _ed.code === 'anon_trial_exhausted'; } catch (e) { /* ignore */ }
        if (_isTrial) { trialWall(); return; }
        // Chưa đăng nhập → LƯU câu hỏi + đường quay lại (kèm ?auto=1 để tự lập
        // lại lá số) rồi mở đăng nhập. Email: đăng nhập tại chỗ → hỏi tiếp ngay.
        // OAuth: auth-callback đưa về đúng trang này, autoRun lập lại lá số,
        // setContext đọc app_pending_ask → tự hỏi tiếp. Không mất thông tin đã nhập.
        var _q = text;
        try {
          sessionStorage.setItem('app_pending_ask', JSON.stringify({ q: _q, t: Date.now(), p: location.pathname }));
          var _s = location.search;
          var _back = location.pathname + (/[?&]auto=1\b/.test(_s) ? _s : (_s ? _s + '&auto=1' : '?auto=1'));
          localStorage.setItem('auth_return_to', _back);
        } catch (e) { /* ignore */ }
        typing.innerHTML = ('<p>' + T('js.shellui.can', 'Cần') + ' <a href="#" id="railLoginLink" style="color:var(--blue);font-weight:600">' + T('js.shellui.dang-nhap', 'đăng nhập') + '</a> ' + T('js.shellui.de-hoi-thay-xong-se-tu-quay-lai', 'để hỏi Thầy — xong sẽ tự quay lại luận tiếp.') + '</p>');
        var _openLogin = function () {
          if (window.Auth && Auth.require) {
            Auth.require(function () {
              // Đăng nhập bằng email (tại chỗ, không tải lại trang) → dọn cờ, hỏi lại ngay.
              try { sessionStorage.removeItem('app_pending_ask'); localStorage.removeItem('auth_return_to'); } catch (e) { /* ignore */ }
              pushLocalToServer(); refreshHistoryUI(); // đăng nhập xong → giữ + nạp lại lịch sử
              ask(_q);
            });
          }
        };
        var _ll = document.getElementById('railLoginLink');
        if (_ll) _ll.addEventListener('click', function (ev) { ev.preventDefault(); _openLogin(); });
        _openLogin();
        streaming = false; setSend(true); messages.pop(); return;
      }
      if (res.status === 402) {
        // Đồng bộ ví từ chính lỗi 402 (server trả balance + price) → đồng hồ về 0
        // đúng lúc, không đợi lần tải sau.
        try {
          var _pd = await res.clone().json();
          if (_pd) applyPaywallInfo({ balance: _pd.balance, price: _pd.price });
        } catch (e) { /* ignore */ }
        typing.innerHTML = ('<p>' + T('js.shellui.da-het-luot-hoi-ban-co-the-xem', 'Đã hết lượt hỏi — bạn có thể xem') + ' <a href="') + esc(luanGiaiHref()) + ('" style="color:var(--blue);font-weight:600">' + T('js.shellui.ban-luan-giai-tron', 'bản Luận Giải trọn') + ' ') + LG_PHAN.length + (' ' + T('js.shellui.muc-byzo', 'mục') + '</a> ' + T('js.auth.hoac', 'hoặc') + ' <a href="/topup.html" style="color:var(--blue);font-weight:600">' + T('js.shellui.nap-them-lsj6', 'nạp thêm') + '</a> ' + T('js.shellui.de-hoi-tiep', 'để hỏi tiếp.') + '</p>');
        openTopupModal();
        streaming = false; setSend(true); messages.pop(); return;
      }
      if (res.status === 422) {
        // Bậc 0 (server: app/api/v1/chat/route.ts) — đã hỏi quá vài câu mà vẫn
        // chưa có lá số/kịch bản. KHÔNG mở modal (không phải paywall, không phải
        // đăng nhập) — chỉ trỏ về form ngay trên trang, đã luôn sẵn đó.
        var _hostForm = document.getElementById('tuviFormHost');
        typing.innerHTML = T('js.shellui.nhap-ngay-sinh', '<p>Nhập ngày sinh ') + (_hostForm ? T('js.shellui.o-form-phia-tren', 'ở form phía trên') : T('js.shellui.de-bat-dau', 'để bắt đầu')) + T('js.shellui.de-thay-luan-dung-tren-la', ' để thầy luận đúng trên lá số của bạn nhé — hỏi chung chung hoài thì không khác gì hỏi một chatbot thường.</p>');
        if (_hostForm) { try { _hostForm.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* ignore */ } }
        streaming = false; setSend(true); messages.pop(); return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
      while (true) {
        var r = await reader.read(); if (r.done) break;
        buf += dec.decode(r.value, { stream: true });
        var parts = buf.split('\n\n'); buf = parts.pop();
        for (var i = 0; i < parts.length; i++) {
          var ev = parseSSE(parts[i]); if (!ev) continue;
          if (ev.name === 'text' && ev.data.delta) { if (_ttft === null) _ttft = Date.now() - _t0; acc += ev.data.delta; typing.innerHTML = mdLite(acc); chat.scrollTop = chat.scrollHeight; }
          else if (ev.name === 'status' && !acc) { typing.innerHTML = '<span class="typing" style="gap:6px">' + esc(ev.data.text || T('js.shellui.dang-xem', 'Đang xem…')) + ' <i></i><i></i><i></i></span>'; }
          else if (ev.name === 'tool_call' && ev.data && MOI_THAY_TOOLS[ev.data.name]) {
            // Đo "mời thầy khác" (P4 2026-09-26) — bắn NGAY khi tool chạy, không
            // đợi câu trả lời xong (đo đúng lúc thầy khác THẬT SỰ được gọi, không
            // phải lúc người dùng đọc xong). `via` phân biệt tự gợi ý (model tự
            // quyết) hay do khách @ đích danh (addressMaster đã gửi lượt này).
            var _inv = MOI_THAY_TOOLS[ev.data.name];
            // Khách đã thấy thầy khác lên tiếng ⇒ đủ điều kiện thấy nút hội chẩn.
            try { localStorage.setItem(HC_READY, '1'); } catch (e) { /* ignore */ }
            try {
              track('master_invite', {
                tool_id: ACTIVE, slug: (ctx && ctx.scenario && ctx.scenario.type) || null,
                meta: { master: _inv.master || (typeof addressed !== 'undefined' && addressed) || null, discipline: _inv.discipline, via: body.hoiChan ? 'hoi_chan' : (typeof addressed !== 'undefined' && addressed) ? 'mention' : 'auto' },
              });
            } catch (e) { /* ignore */ }
          }
          else if (ev.name === 'error') {
            acc = acc || (T('js.shellui.xin-loi-gap-truc-trac', 'Xin lỗi, gặp trục trặc: ') + esc(ev.data.message || ''));
            try { track('chat_error', { tool_id: ACTIVE, slug: (ctx && ctx.scenario && ctx.scenario.type) || null, meta: { kind: 'stream', message: String(ev.data.message || '').slice(0, 200) } }); } catch (e) { /* ignore */ }
          }
          else if (ev.name === 'done' && ev.data) {
            // W4 item 3 (docs/UX-AUDIT-PLAN.md): tối đa 3 chip — CHAT_SUGGEST_RULES
            // (lib/agent/run.ts) đã dặn model đúng 3, đây là lưới an toàn phía client.
            if (ev.data.suggestions && ev.data.suggestions.length) { ctxChips = ev.data.suggestions.slice(0, 3); ctxChipsSrc = 'suggest'; }
            applyPaywallInfo(ev.data.paywall);
            if (ev.data.toolSuggest) pendingSuggest = ev.data.toolSuggest;
            if (ev.data.familyInvite) pendingFamily = ev.data.familyInvite;
            if (ev.data.tienTri) pendingTienTri = ev.data.tienTri;
          }
        }
      }
      if (!acc) acc = T('js.shellui.khong-co-noi-dung', '(không có nội dung)');
      // Một thầy khác vừa được mời vào (P3 "mời thầy khác") → tách thành
      // NHIỀU bong bóng, mỗi thầy avatar/tên riêng, thay vì một bong bóng
      // chung của thầy chính. Không đổi `acc`/lịch sử — chỉ đổi RENDER.
      var _speakerSegs = splitBySpeaker(acc);
      if (_speakerSegs.length > 1) {
        // Thầy chính không nói gì trước (khách @ thẳng thầy khách, model vào
        // luôn "**Tên:**") ⇒ bỏ hẳn bong bóng thầy chính, đừng để khung trống.
        if (_speakerSegs[0].text.trim()) typing.innerHTML = mdLite(_speakerSegs[0].text);
        else row.remove();
        for (var _si = 1; _si < _speakerSegs.length; _si++) {
          var _seg = _speakerSegs[_si];
          if (!_seg.text.trim()) continue;
          var _grow = document.createElement('div'); _grow.className = 'msg a msg-guest';
          var _gav = document.createElement('img'); _gav.className = 'msg-ava'; _gav.src = _seg.host ? authorAva() : avaForSpeaker(_seg.name); _gav.alt = '';
          var _gbody = document.createElement('div'); _gbody.className = 'msg-body';
          var _gname = _seg.host ? (_author ? mn(_author) : '') : (function () { var _f = AUTHOR_ROSTER.filter(function (r) { return r.name === _seg.name; })[0]; return _f ? mn(_f) : _seg.name; })();
          _gbody.innerHTML = (_gname ? '<div class="msg-speaker">' + esc(_gname) + '</div>' : '') + mdLite(_seg.text);
          _grow.appendChild(_gav); _grow.appendChild(_gbody);
          chat.appendChild(_grow);
        }
        chat.scrollTop = chat.scrollHeight;
      } else {
        typing.innerHTML = mdLite(acc);
      }
      try { track('chat_reply', { tool_id: ACTIVE, slug: (ctx && ctx.scenario && ctx.scenario.type) || null, meta: { ttft_ms: _ttft, total_ms: Date.now() - _t0, chars: acc.length } }); } catch (e) { /* ignore */ }
      messages.push({ role: 'assistant', content: acc });
      saveCurrent();
      sessStash();
      appendSecondOpinion(_soQ, _speakerSegs.map(function (x) { return x.name; }));
      // Mỗi lượt tối đa MỘT thẻ (docs/DAC-TRUNG-PLAN.md luật 3): mời thêm người
      // nhà thắng thẻ gợi ý công cụ — nó mới là cái khách đang cần ngay lúc này.
      if (pendingTienTri) { noteTienTri(pendingTienTri); pendingTienTri = null; }
      if (pendingFamily && showFamilyInvite(pendingFamily, _soQ)) pendingSuggest = null;
      pendingFamily = null;
      if (pendingSuggest) { showToolSuggest(pendingSuggest); pendingSuggest = null; }
      paintFamilyStrip();
      // Đến từ link chia sẻ + đã hỏi thật lần đầu → ghi nhận 1 lượt chuyển đổi.
      if (_fromshareId && !_convFired) { _convFired = true; trackConvert(_fromshareId); }
    } catch (e) {
      typing.innerHTML = T('js.shellui.xin-loi-ket-noi-truc-trac', '<p>Xin lỗi, kết nối trục trặc. Thử lại giúp tôi nhé.</p>');
      messages.pop();
      try { track('chat_error', { tool_id: ACTIVE, slug: (ctx && ctx.scenario && ctx.scenario.type) || null, meta: { kind: 'network', message: String((e && e.message) || e || '').slice(0, 200), after_ms: Date.now() - _t0 } }); } catch (e2) { /* ignore */ }
      if (window.console) console.error('[shell.rail]', e);
    } finally {
      streaming = false; setSend(true); renderSuggs(); chat.scrollTop = chat.scrollHeight;
    }
  }

  // ── NGHE THÊM MÔN KHÁC (phễu chuyển đổi bước 2, 2026-09-27) ──
  // 2nd opinion ĐA MÔN là khác biệt với ChatGPT/Gemini: thầy môn KHÁC (Bát Tự,
  // Lục Nhâm, Kỳ Môn) cùng xem MỘT chuyện. Cơ chế đã có sẵn — tool
  // `moi_thay_*` + `addressMaster` (lib/tools/registry.ts, lib/agent/run.ts);
  // trước đây chỉ gọi được bằng gõ "@Tên", khách không tự biết. Hàng này đặt
  // nút ngay dưới câu trả lời MỚI NHẤT (luồng lá số — `addressMaster` chỉ có
  // nghĩa ở đó): bấm = gửi lại CÂU GỐC kèm "@Tên" ⇒ server nhắc model gọi
  // NGAY tool của thầy đó. Thầy đã lên tiếng trong câu này thì không mời lại.
  // Từ 2026-09-28 (Henry): KHÔNG cố định Tâm Kính + Linh Cơ cả phiên — mỗi câu
  // chọn 2 thầy KHỚP NGỮ CẢNH (hỏi tiền bạc → Diệu Không; hỏi "tháng nào" →
  // Nhật Nguyên…), thiếu thì lùi về hai thầy mặc định (`macDinh`). `kw` là CỤM
  // ĐỦ NGHĨA (luật tiếng Việt CLAUDE.md — "tiền" trần sẽ khớp "tiền kiếp");
  // `cung` là cung `detectCung` suy ra. `can` = thầy đó cần dữ kiện gì mới xem
  // được (server `THAY_KHACH[id].duLieu` trả null khi thiếu).
  var GUEST_MASTERS = [
    { id: 'dieu-khong', mon: T('js.shellui.su-nghiep-tien-bac', 'Sự nghiệp, tiền bạc'), cung: ['Cung Tài Bạch', 'Cung Quan Lộc'],
      kw: ['tiền bạc', 'kiếm tiền', 'dòng tiền', 'ra tiền', 'tiền vào', 'giữ tiền', 'tiền nong', 'tài chính', 'làm ăn', 'kinh doanh', 'buôn bán', 'đầu tư', 'tiền lương', 'tăng lương', 'thu nhập', 'công việc', 'sự nghiệp', 'thăng tiến', 'nghỉ việc', 'chuyển việc', 'đổi việc', 'khoản nợ', 'vay tiền', 'chi tiêu', 'thu hồi'] },
    { id: 'nhat-nguyen', mon: T('js.shellui.van-thang-chon-ngay', 'Vận tháng, chọn ngày'),
      kw: ['tháng nào', 'tháng này', 'tháng sau', 'tháng tới', 'khi nào', 'lúc nào', 'bao giờ', 'thời điểm', 'chọn ngày', 'ngày nào', 'cuối năm', 'đầu năm', 'tuần này', 'tuần sau', 'sắp tới', 'âm lịch'] },
    { id: 'huyen-khong', mon: T('js.shellui.phong-thuy-huong-nha', 'Phong thủy, hướng nhà'), cung: ['Cung Điền Trạch'],
      kw: ['phong thủy', 'hướng nhà', 'hướng cửa', 'hướng bếp', 'hướng giường', 'bàn làm việc', 'phòng ngủ', 'chuyển nhà', 'mua nhà', 'xây nhà', 'sửa nhà', 'mua đất', 'hướng nào'],
      can: function () { return ctx.birth.gender === 'nam' || ctx.birth.gender === 'nu'; } },
    { id: 'thanh-hu', mon: T('js.shellui.than-so-hoc', 'Thần số học'),
      kw: ['con số', 'số điện thoại', 'biển số', 'số nhà', 'số may mắn', 'thần số', 'năm cá nhân', 'số đẹp'],
      can: function () { return !!String(ctx.birth.name || '').trim() && !ctx.birth.isLunar; } },
    { id: 'tam-kinh', mon: T('js.shellui.bat-tu-ky-mon', 'Bát Tự, Kỳ Môn'), macDinh: true,
      kw: ['năm nay', 'năm sau', 'năm tới', 'vận năm', 'xuất hành', 'giờ nào', 'bát tự', 'tứ trụ'] },
    { id: 'linh-co', mon: T('js.shellui.luc-nham-9v1c', 'Lục Nhâm'), macDinh: true,
      kw: ['có nên', 'có thành', 'được không', 'thành không', 'hay không', 'nên hay', 'gieo quẻ'] },
  ];
  function guestDu(g) {
    if (!ctx || !ctx.birth || !authorById(g.id)) return false;
    try { return !g.can || g.can(); } catch (e) { return false; }
  }
  // Tối đa `n` thầy cho câu `q`: điểm = số cụm khớp ×2 + 1 nếu đúng cung; thầy
  // đang tiếp chuyện / vừa lên tiếng trong câu này thì loại. Thiếu thì bù bằng
  // thầy mặc định. Hoà điểm giữ thứ tự khai báo.
  function pickGuests(q, spoke, n) {
    var t = String(q || '').toLocaleLowerCase('vi-VN');
    var cung = detectCung(q);
    var ok = GUEST_MASTERS.filter(function (g) {
      var a = authorById(g.id);
      return guestDu(g) && (!_author || g.id !== _author.id) && (!spoke || spoke.indexOf(a.name) < 0);
    });
    var scored = ok.map(function (g, i) {
      var sc = 0;
      g.kw.forEach(function (k) { if (t.indexOf(k) >= 0) sc += 2; });
      if (cung && g.cung && g.cung.indexOf(cung) >= 0) sc += 1;
      return { g: g, sc: sc, i: i };
    });
    var hit = scored.filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc || a.i - b.i; }).map(function (x) { return x.g; });
    var out = hit.slice(0, n);
    ok.forEach(function (g) { if (out.length < n && g.macDinh && out.indexOf(g) < 0) out.push(g); });
    return out;
  }
  var _soPendingQ = null; // câu GỐC khi lượt đang gửi là một lượt "môn khác"
  // ── HỘI CHẨN (docs/DAC-TRUNG-PLAN.md) ──
  // Nút "Mời nhóm hội chẩn" nằm CHUNG hàng "Nghe thêm môn khác", chỉ hiện khi:
  // câu hỏi là một QUYẾT ĐỊNH LỚN · khách đã từng thấy thầy khác lên tiếng
  // (HC_READY, đặt khi có `master_invite`) · thầy chính không phải Tâm Kính/
  // Linh Cơ (tool `hoi_chan` luôn mời đúng hai thầy đó). Hiện rồi mà không bấm
  // ⇒ im 14 ngày (luật 4); bấm ⇒ lượt sau gửi `hoiChan:true`.
  var HC_READY = 'tvmb_hc_ready', HC_QUIET = 'tvmb_hc_quiet';
  var _hcNext = false;
  var QUYET_DINH_RE = /(có nên|nên hay không|hay là thôi|quyết định|ký hợp đồng|mua nhà|mua đất|xây nhà|cưới|kết hôn|ly hôn|đầu tư|nghỉ việc|chuyển việc|đổi việc|nhảy việc|khởi nghiệp|mở công ty|mở quán|mở cửa hàng|kinh doanh riêng|ra riêng|vay ngân hàng|du học|định cư)/;
  function hoiChanDu(q) {
    if (!QUYET_DINH_RE.test(String(q || '').toLocaleLowerCase('vi-VN'))) return false;
    if (_author && (_author.id === 'tam-kinh' || _author.id === 'linh-co')) return false;
    try {
      if (!localStorage.getItem(HC_READY)) return false;
      if (Date.now() < Number(localStorage.getItem(HC_QUIET) || 0)) return false;
    } catch (e) { return false; }
    return !!(authorById('tam-kinh') && authorById('linh-co'));
  }
  function appendSecondOpinion(q, spoke) {
    var chat = document.getElementById('chat');
    if (!chat) return;
    var olds = chat.querySelectorAll('.msg-2nd');
    for (var i = 0; i < olds.length; i++) olds[i].remove();
    if (!q || !ctx || !ctx.birth || ctx.scenario) return;
    var picks = pickGuests(q, spoke, 2).map(function (g) { return { a: authorById(g.id), mon: g.mon }; });
    // Hội chẩn luôn mời Tâm Kính + Linh Cơ (tool `hoi_chan`) — một trong hai đã
    // nói trong câu này (vừa hội chẩn / vừa mời) thì không mời nhóm lại.
    var hc = !(spoke && (spoke.indexOf('Tâm Kính') >= 0 || spoke.indexOf('Linh Cơ') >= 0)) && hoiChanDu(q);
    if (!picks.length) return;
    var bar = document.createElement('div');
    bar.className = 'msg-2nd';
    bar.innerHTML = '<span class="m2-l">' + svg('users') + T('js.shellui.nghe-them-mon-khac', 'Nghe thêm môn khác</span>') + picks.map(function (x) {
      return '<button type="button" class="m2-a" data-id="' + x.a.id + '" aria-label="' + T('js.shellui.moi-thay-ten-xem-bang', 'Mời Thầy {ten} xem bằng {mon}', { ten: esc(mn(x.a)), mon: esc(x.mon) }) + '">' +
        '<img src="/authors/' + x.a.id + '.jpg" alt=""><span>' + esc(mn(x.a)) + ' <em>· ' + esc(x.mon) + '</em></span></button>';
    }).join('') + (hc
      ? ('<button type="button" class="m2-a m2-hc" aria-label="' + T('js.shellui.moi-nhom-hoi-chan-3-thay', 'Mời nhóm hội chẩn, 3 thầy cùng xem') + '">') +
        '<span class="m2-stack"><img src="' + authorAva() + '" alt=""><img src="/authors/tam-kinh.jpg" alt=""><img src="/authors/linh-co.jpg" alt=""></span>' +
        T('js.shellui.moi-nhom-hoi-chan-3-thay-8dti', '<span>Mời nhóm hội chẩn <em>· 3 thầy</em></span></button>')
      : '');
    chat.appendChild(bar);
    chat.scrollTop = chat.scrollHeight;
    if (hc) {
      // Hiện một lần = đã "gặp"; không bấm thì lần sau im 14 ngày.
      try { localStorage.setItem(HC_QUIET, String(Date.now() + 14 * 864e5)); } catch (e) { /* ignore */ }
      try { track('invite_shown', { tool_id: ACTIVE, meta: { from: 'hoi_chan' } }); } catch (e) { /* ignore */ }
    }
    bar.addEventListener('click', function (e) {
      var h = e.target.closest('.m2-hc');
      if (h && !streaming) {
        try { localStorage.removeItem(HC_QUIET); } catch (e2) { /* ignore */ }
        try { track('cta_click', { tool_id: ACTIVE, meta: { from: 'hoi_chan' } }); } catch (e2) { /* ignore */ }
        _hcNext = true;
        _soPendingQ = q;
        ask(q);
        return;
      }
      var b = e.target.closest('.m2-a'); if (!b || streaming) return;
      var a = authorById(b.getAttribute('data-id'));
      if (!a) return;
      try { track('cta_click', { tool_id: ACTIVE, meta: { from: 'second_opinion', master: a.id } }); } catch (e2) { /* ignore */ }
      _soPendingQ = q;
      // "@Tên" ở ĐẦU câu là đúng mẫu `detectAddressMaster` bắt.
      ask('@' + a.name + ', ' + q);
    });
  }

  // ── THẺ GỢI Ý CÔNG CỤ (bước 4) ──
  // Server chỉ ĐỀ NGHỊ; chỗ giữ luật "tối đa MỘT lần mỗi cuộc trò chuyện" nằm
  // ở đây, vì client mới là bên có trạng thái phiên. Model được dặn tự kiềm chế
  // trong mô tả tool, nhưng dặn không phải là chặn — nó quên là mỗi lượt một
  // thẻ, và một khung chat đầy thẻ mời thì đọc thành quảng cáo.
  var pendingSuggest = null;   // thẻ của lượt này, dựng sau khi chữ hiện xong
  var pendingFamily = null;    // "Cả nhà mình" GĐ2 — thẻ mời thêm lá số người nhà
  var pendingTienTri = null;   // Sổ tiên tri — lượt này thầy vừa ghi một lời phán
  var _suggestShown = false;   // đã hiện thẻ trong cuộc trò chuyện này chưa

  function showToolSuggest(s) {
    if (_suggestShown || !s || !s.path || !s.label) return;
    // Chốt lại ở client: không bao giờ dẫn ra ngoài site, không nhận
    // javascript:. `path` do DANH MỤC cấp chứ không do model, nhưng đây là thứ
    // đi thẳng vào href nên vẫn kiểm.
    if (String(s.path).charAt(0) !== '/' || String(s.path).indexOf('//') === 0) return;
    _suggestShown = true;
    var chat = document.getElementById('chat');
    if (!chat) return;
    var kem = s.kem && s.kem.label && String(s.kem.path || '').charAt(0) === '/' && String(s.kem.path).indexOf('//') !== 0 ? s.kem : null;
    var d = document.createElement('div');
    d.className = 'tool-suggest';
    // ⛔ KHÔNG hiện giá — xem lib/tools/suggest-tool.ts. Thẻ chỉ nói CÔNG CỤ
    // NÀO và GIÚP ĐƯỢC GÌ; người chat thường xuyên vốn đã có Lượng, dán giá
    // vào đúng lúc họ đang cần giúp là biến chỉ đường thành chào hàng.
    // `<button>` chứ không `<a href>` (bản cũ) — chuyển NGAY TRONG rail nếu
    // tool đã kiểm luồng (startInlineTool), chỉ điều hướng khi chưa kiểm.
    d.innerHTML =
      '<div class="ts-b"><div class="ts-t">' + esc(s.label) + '</div>' +
      '<div class="ts-d">' + esc(s.lyDo || '') + '</div>' +
      // Công cụ đi KÈM (lib/tools/suggest-tool.ts `KEM`) — nút phụ trên cùng
      // thẻ, không phải thẻ thứ hai (luật một thẻ mỗi cuộc trò chuyện giữ nguyên).
      (kem ? ('<button class="ts-kem" type="button">' + T('js.shellui.xem-kem', 'Xem kèm:') + ' ') + esc(kem.label) + ' →</button>' : '') +
      '</div>' +
      ('<button class="ts-go" type="button">' + T('js.shellui.mo-d4p', 'Mở') + '</button>');
    chat.appendChild(d);
    chat.scrollTop = chat.scrollHeight;
    try { track('cta_click', { tool_id: s.toolId, slug: 'rail_suggest_shown', meta: { kind: s.kind || 'tool' } }); } catch (e) { /* ignore */ }
    var go = d.querySelector('.ts-go');
    if (go) go.addEventListener('click', function () {
      try { track('cta_click', { tool_id: s.toolId, slug: 'rail_suggest_open', meta: { kind: s.kind || 'tool' } }); } catch (e) { /* ignore */ }
      if (startInlineTool(s.toolId, s.label, s.path)) return;
      location.href = s.path;
    });
    var kemBtn = kem && d.querySelector('.ts-kem');
    if (kemBtn) kemBtn.addEventListener('click', function () {
      try { track('cta_click', { tool_id: kem.toolId, slug: 'rail_suggest_open', meta: { kind: 'kem', from: s.toolId } }); } catch (e) { /* ignore */ }
      if (startInlineTool(kem.toolId, kem.label, kem.path)) return;
      location.href = kem.path;
    });
  }

  // ── COMMAND PALETTE ──
  // Dựng LẠI được: danh mục công cụ nay đến từ mạng, nên bảng lệnh phải theo
  // kịp — nếu không thì Ctrl+K vẫn chỉ có hai nhóm cố định suốt cả phiên.
  var CMDS = [];
  function buildCmds() {
    CMDS.length = 0;
    TOOLS.forEach(function (g) { g.items.forEach(function (it) { if (it.balance || it.id === 'ho-so') return; CMDS.push({ g: T('js.shell.cong-cu', 'Công cụ'), i: it.icon || 'grid', t: it.label, href: it.href, s: '' }); }); });
    CMDS.push({ g: T('js.shellui.hanh-dong', 'Hành động'), i: 'bolt', t: T('js.shellui.doi-nen-sang-toi', 'Đổi nền sáng / tối'), act: 'theme' });
    // Dodo BẬT (window.__SF.dodo, public/storefront.js): không còn nạp Lượng ⇒ lệnh này thành "Mua bản luận giải".
    if (window.__SF && window.__SF.dodo) CMDS.push({ g: T('js.shellui.hanh-dong', 'Hành động'), i: 'bolt', t: window.__SF.t('Mua bản luận giải', 'Buy a reading', { ja: '鑑定書を購入', ko: '풀이서 구매', 'zh-tw': '購買解讀', 'zh-cn': '购买解读' }), href: '/app/luan-giai-tuvi' });
    else CMDS.push({ g: T('js.shellui.hanh-dong', 'Hành động'), i: 'bolt', t: T('js.shell.nap-luong', 'Nạp Lượng'), href: '/topup' });
    cShown = CMDS;
  }
  var cSel = 0, cShown = CMDS;
  buildCmds();
  function cmdIcon(n) { return '<svg class="ri" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' + iconInner(n, ICONS.grid) + '</svg>'; }
  function cRender() {
    var el = document.getElementById('cmdkList'); if (!el) return;
    if (!cShown.length) { el.innerHTML = ('<div class="cmdk-empty">' + T('js.shellui.khong-tim-thay', 'Không tìm thấy.') + '</div>'); return; }
    var h = '', lastG = '';
    cShown.forEach(function (c, idx) {
      if (c.g !== lastG) { h += '<div class="cmdk-grp">' + c.g + '</div>'; lastG = c.g; }
      var right = c.s ? '<span class="rsub">' + c.s + '</span>' : '';
      h += '<div class="row' + (idx === cSel ? ' sel' : '') + '" data-idx="' + idx + '">' + cmdIcon(c.i) + esc(c.t) + right + '</div>';
    });
    el.innerHTML = h;
    el.querySelectorAll('.row').forEach(function (row) {
      row.addEventListener('mousemove', function () { cSel = +row.getAttribute('data-idx'); paintSel(); });
      row.addEventListener('click', function () { cRun(+row.getAttribute('data-idx')); });
    });
  }
  function paintSel() { document.querySelectorAll('#cmdkList .row').forEach(function (r, i) { r.classList.toggle('sel', i === cSel); }); }
  function cRun(idx) { var c = cShown[idx]; if (!c) { closeCmd(); return; } closeCmd(); if (c.act === 'theme') toggleTheme(); else if (c.href) window.location.href = H(c.href); }
  function filterCmd(q) { q = q.trim().toLowerCase(); cShown = q ? CMDS.filter(function (c) { return c.t.toLowerCase().indexOf(q) >= 0; }) : CMDS; cSel = 0; cRender(); }
  function cmdKeys(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); cSel = Math.min(cSel + 1, cShown.length - 1); paintSel(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); cSel = Math.max(cSel - 1, 0); paintSel(); }
    else if (e.key === 'Enter') { e.preventDefault(); cRun(cSel); }
    else if (e.key === 'Escape') { closeCmd(); }
  }
  function ensureCmdk() {
    if (document.getElementById('cmdk')) return;
    var d = document.createElement('div');
    d.className = 'cmdk-wrap'; d.id = 'cmdk';
    d.innerHTML = '<div class="cmdk"><div class="cmdk-in">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4-4"/></svg>' +
      ('<input id="cmdkInput" placeholder="' + T('js.shellui.tim-cong-cu-lenh', 'Tìm công cụ, lệnh…') + '"><span class="esc">' + T('js.shellui.esc', 'Esc') + '</span></div>') +
      '<div class="cmdk-list" id="cmdkList"></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) closeCmd(); });
    var inp = document.getElementById('cmdkInput');
    inp.addEventListener('input', function () { filterCmd(inp.value); });
    inp.addEventListener('keydown', cmdKeys);
  }
  function openCmd() { ensureCmdk(); document.getElementById('cmdk').classList.add('open'); var i = document.getElementById('cmdkInput'); i.value = ''; cShown = CMDS; cSel = 0; cRender(); setTimeout(function () { i.focus(); }, 30); }
  function closeCmd() { var c = document.getElementById('cmdk'); if (c) c.classList.remove('open'); }

  // ── THEME + MOBILE + AUTH ──
  function toggleTheme() { var r = document.documentElement; r.dataset.theme = r.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('app_theme', r.dataset.theme); } catch (e) { /* ignore */ } }
  (function () { try { var t = localStorage.getItem('app_theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) { /* ignore */ } })();
  function syncBackdrop() {
    var b = document.getElementById('shell-backdrop'); if (!b) return;
    var open = (document.getElementById('shell-sidebar') && document.getElementById('shell-sidebar').classList.contains('open')) ||
      (!CHAT_HOME && document.getElementById('shell-rail') && document.getElementById('shell-rail').classList.contains('open'));
    b.classList.toggle('on', open);
    // Ngăn kéo sidebar có thể mở CHỒNG lên khung chat toàn màn (☰ trong rail):
    // lúc đó lớp nền mờ phải nổi lên trên rail để chạm ra ngoài là đóng.
    document.body.classList.toggle('sb-drawer', !!(document.getElementById('shell-sidebar') && document.getElementById('shell-sidebar').classList.contains('open')));
    // Ẩn bottom tab khi drawer (sidebar/rail) đang mở để không đè input rail toàn màn.
    document.body.classList.toggle('drawer-open', open);
  }
  // Đợt 0 (2026-09-24): nút back VẬT LÝ của điện thoại/trình duyệt phải đóng
  // được lớp chat (rail) trên mobile — trước đây back thoát thẳng khỏi trang,
  // không có đường lui nào cho lớp phủ.
  // Đợt 1 (2026-09-24): thêm SHEET (Shell.openSheet, xem bên dưới) — có thể
  // mở CHỒNG LÊN rail đang mở (rail hiện chat, sheet hiện chi tiết report),
  // nên một cờ `_railHistPushed` boolean của Đợt 0 không tả được trạng thái
  // CHỒNG LỚP này (đóng sheet xong back thêm lần nữa lẽ ra phải đóng rail,
  // không phải thoát trang). Thay bằng NGĂN XẾP tên lớp — mỗi lớp mở PUSH
  // một mốc lịch sử, back "bóc" đúng lớp TRÊN CÙNG, y hệt ngăn xếp modal
  // chuẩn. `armRailHistory`/`closeRailUI` giữ nguyên TÊN + CHỮ KÝ (3 chỗ gọi
  // ở trên không đổi) — chỉ đổi ruột sang gọi `pushUiLayer`/`popUiLayerByUI`.
  var _uiLayerStack = []; // ['rail'|'sheet', ...] — phần tử cuối là lớp TRÊN CÙNG
  function pushUiLayer(kind) {
    if (!window.matchMedia('(max-width:900px)').matches) return; // desktop: không dùng lớp phủ toàn màn
    _uiLayerStack.push(kind);
    try { history.pushState({ tvmbUiLayer: kind }, ''); } catch (e) { /* ignore */ }
  }
  // Đóng bằng TAY (✕/backdrop/vuốt) — nếu lớp này ĐANG là đỉnh ngăn xếp, tiêu
  // thụ mốc lịch sử của nó (`history.back()`) để không để lại một bước lùi
  // "chết" (bấm back xong không thấy gì đổi). Không phải đỉnh (sheet đang mở
  // TRÊN rail mà có gì đó đóng rail trước) thì chỉ gỡ khỏi ngăn xếp, không
  // đụng lịch sử — mốc của nó vẫn còn đó, đợi đúng lượt back sau mới tiêu.
  // 🪤 `history.back()` gọi TAY ở đây CŨNG tự nổ `popstate`, y hệt back VẬT
  // LÝ của khách — thiếu cờ chặn thì đóng sheet bằng ✕ sẽ bắn thêm một
  // popstate "ké", bị handler bên dưới hiểu nhầm thành back thật và đóng LÂY
  // cả rail bên dưới nó (bắt bằng Playwright: X sheet xong rail cũng mất
  // theo, dù không hề đụng tới rail). `_suppressNextPopstate` chỉ nuốt ĐÚNG
  // MỘT popstate — của chính lượt `history.back()` này — không nuốt lượt sau.
  var _suppressNextPopstate = false;
  function popUiLayerByUI(kind) {
    var i = _uiLayerStack.lastIndexOf(kind);
    if (i === -1) return;
    var wasTop = i === _uiLayerStack.length - 1;
    _uiLayerStack.splice(i, 1);
    if (wasTop) {
      _suppressNextPopstate = true;
      try { history.back(); } catch (e) { _suppressNextPopstate = false; }
    }
  }
  window.addEventListener('popstate', function () {
    if (_suppressNextPopstate) { _suppressNextPopstate = false; return; } // popstate "ké" từ history.back() tự gọi ở trên — đã xử lý xong ở popUiLayerByUI rồi
    var top = _uiLayerStack.pop();
    if (!top) return; // không phải mốc của rail/sheet — để trình duyệt tự xử lý
    if (top === 'rail') {
      var r = document.getElementById('shell-rail');
      if (r && r.classList.contains('open')) { r.classList.remove('open'); syncBackdrop(); }
    } else if (top === 'sheet') {
      closeSheetVisual();
    }
  });
  function armRailHistory() { if (!CHAT_HOME) pushUiLayer('rail'); }
  function closeRailUI() {
    var r = document.getElementById('shell-rail');
    if (r) r.classList.remove('open');
    syncBackdrop();
    popUiLayerByUI('rail');
  }

  // ── SHEET (Shell.openSheet/closeSheet) — Đợt 1 (2026-09-24) ────────────────
  // Nguồn DUY NHẤT cho "trượt lên xem chi tiết" gọi được từ MỌI trang: một
  // thẻ trong chat (highlight/report) bấm vào thì trượt lên nội dung đầy đủ,
  // có ✕ + vuốt xuống (mobile) + nút back vật lý đều đóng được — không cần
  // trang tự dựng overlay riêng. Độc lập hoàn toàn với lưới 3 cột
  // `.shell`/`art-wide` đã có (không đụng CSS đó), nên dùng an toàn ở BẤT KỲ
  // trang nào, kể cả trang chưa bật `SHELL_CHATFIRST`.
  function ensureSheetEl() {
    var d = document.getElementById('tvSheet');
    if (d) return d;
    d = document.createElement('div');
    d.className = 'tv-sheet'; d.id = 'tvSheet'; d.hidden = true;
    d.innerHTML =
      '<div class="tv-sheet-backdrop"></div>' +
      '<div class="tv-sheet-panel" role="dialog" aria-modal="true">' +
        '<div class="tv-sheet-grab"></div>' +
        '<div class="tv-sheet-head"><b class="tv-sheet-title"></b>' +
          ('<button class="tv-sheet-close" type="button" aria-label="' + T('js.shellui.dong', 'Đóng') + '" data-tip="' + T('js.shellui.dong', 'Đóng') + '">✕</button></div>') +
        '<div class="tv-sheet-body"></div>' +
      '</div>';
    document.body.appendChild(d);
    d.querySelector('.tv-sheet-backdrop').addEventListener('click', closeSheetByUser);
    d.querySelector('.tv-sheet-close').addEventListener('click', closeSheetByUser);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !d.hidden) closeSheetByUser(); });
    wireSheetDrag(d.querySelector('.tv-sheet-panel'), d.querySelector('.tv-sheet-grab'));
    return d;
  }
  // Vuốt xuống để đóng — chỉ neo vào tay cầm (`.tv-sheet-grab`), không phải
  // toàn bộ panel: nội dung report có thể tự cuộn dọc, chiếm luôn cử chỉ đó
  // thì cuộn đọc và vuốt-đóng giẫm chân nhau (đã thấy kiểu bug này ở overlay
  // khác trong repo — xem luật "mọi overlay chặn đường phải có đường thoát
  // KHÔNG PHỤ THUỘC vị trí" trong CLAUDE.md, Esc + tap-ngoài là hai đường độc
  // lập với vuốt, nên vuốt hỏng vẫn còn đường thoát khác).
  function wireSheetDrag(panel, grab) {
    if (!grab) return;
    var startY = null, dy = 0, dragging = false;
    function isMobile() { return window.matchMedia('(max-width:900px)').matches; }
    function onMove(e) {
      if (!dragging) return;
      var y = (e.touches ? e.touches[0].clientY : e.clientY);
      dy = Math.max(0, y - startY);
      panel.style.transition = 'none';
      panel.style.transform = 'translateY(' + dy + 'px)';
    }
    function onUp() {
      if (!dragging) return;
      dragging = false;
      panel.style.transition = '';
      panel.style.transform = '';
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      if (dy > 110) closeSheetByUser(); // kéo đủ xa (>110px) mới tính là đóng, nhích tay không tính
      dy = 0;
    }
    grab.addEventListener('pointerdown', function (e) {
      if (!isMobile()) return;
      dragging = true; startY = e.clientY;
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  }
  // Đóng phần NHÌN THẤY được (ẩn panel sau khi transition trượt xuống xong) —
  // dùng cho CẢ đường UI (✕/backdrop/vuốt, qua closeSheetByUser) LẪN đường
  // back vật lý (popstate ở trên, gọi thẳng hàm này — không qua
  // popUiLayerByUI vì mốc lịch sử lúc đó ĐÃ bị tiêu bởi chính popstate rồi).
  function closeSheetVisual() {
    var d = document.getElementById('tvSheet');
    if (!d || d.hidden) return;
    d.classList.remove('open');
    document.body.classList.remove('sheet-open');
    setTimeout(function () { if (d && !d.classList.contains('open')) d.hidden = true; }, 260);
  }
  function closeSheetByUser() { closeSheetVisual(); popUiLayerByUI('sheet'); }
  function openSheetUI(html, opts) {
    opts = opts || {};
    var d = ensureSheetEl();
    d.querySelector('.tv-sheet-title').textContent = opts.title || '';
    d.querySelector('.tv-sheet-body').innerHTML = html || '';
    if (window.mountIcons) window.mountIcons(d.querySelector('.tv-sheet-body'));
    d.hidden = false;
    void d.offsetWidth; // ép reflow — không thì thêm .open ngay sau khi bỏ [hidden] không kích hoạt transition
    d.classList.add('open');
    document.body.classList.add('sheet-open');
    pushUiLayer('sheet');
  }
  window.shellSyncBackdrop = syncBackdrop;
  // Số dư Lượng ngay dưới tên trong sidebar — trước đây chỗ đó chỉ có "Xem hồ
  // sơ →" tĩnh, người dùng không biết còn bao nhiêu Lượng tới khi bí giữa
  // chừng một tool. Đọc thẳng `_rc.balance` — cái rail ĐÃ tự nạp cho đồng hồ
  // "Còn N câu hỏi" (loadRailStatus) — nên KHÔNG thêm lượt mạng riêng.
  // Tự bảo vệ (không cần người gọi kiểm trước): khách vô danh hoặc chưa biết
  // số dư thì giữ nguyên chữ cũ, không bịa số.
  function paintSidebarBalance() {
    try {
      var s = window.Auth && Auth.getSession && Auth.getSession();
      if (!(s && s.user)) return; // khách vô danh — giữ "Đăng nhập →"
      var known = _rc.balance != null && !_rc.anon;
      var txt = known ? _rc.balance.toLocaleString('vi-VN') : null;
      var sub = document.getElementById('sbSub');
      if (sub) sub.innerHTML = txt != null ? ('<b>' + txt + T('js.shellui.luong-piya', '</b> Lượng')) : T('js.shellui.tai-khoan', 'Tài khoản');
      var pill = document.getElementById('sbBalance');
      if (pill) pill.textContent = txt != null ? txt + T('js.shellui.luong-mo12', ' Lượng') : '';
    } catch (e) { /* ignore */ }
  }

  function paintAuth() {
    try {
      var s = window.Auth && Auth.getSession && Auth.getSession();
      if (s && s.user) {
        var nm = (s.user.email || T('js.shellui.ban', 'Bạn')).split('@')[0];
        var e1 = document.getElementById('sbName'); if (e1) e1.textContent = nm;
        var e3 = document.getElementById('sbAva'); if (e3) e3.textContent = (nm[0] || '?').toUpperCase();
        var e4 = document.getElementById('sbMail'); if (e4) e4.textContent = s.user.email || '';
      }
      // Đợt 0 (2026-09-24): "Đăng xuất" chỉ hiện khi CÓ session thật — mặc
      // định ẩn ở markup (renderSidebar), tự hiện/ẩn lại mỗi lượt paintAuth()
      // chạy (login xong, hoặc session đổi qua interval ở boot()).
      // Khách ẩn danh: KHÔNG có "Đăng xuất" (không có tài khoản để thoát) mà có
      // "Đăng nhập" cho người đã có tài khoản.
      var anon = !!(s && s.user && s.user.is_anonymous);
      var so = document.getElementById('sbSignout');
      if (so) so.style.display = (s && s.user && !anon) ? '' : 'none';
      var li = document.getElementById('sbLogin');
      if (li) li.style.display = anon ? '' : 'none';
      paintSidebarBalance();
    } catch (e) { /* ignore */ }
  }

  // ── CHIỀU CAO THANH TIÊU ĐỀ → biến CSS --ws-top-h ──
  // .ws-top dính đỉnh khung workspace, nhưng CAO BAO NHIÊU thì tuỳ trang (số
  // nút hành động) và tuỳ bề ngang (điện thoại cho cụm nút xuống hàng thứ 2).
  // Trang nào có thanh phụ dính riêng — .jump (mục lục) của Luận Giải / Bát Tự
  // / Xem Tuổi — phải neo theo con số THẬT; trước đây chép cứng 51px nên thanh
  // mục lục nằm KHUẤT hẳn sau header ở MỌI bề ngang. Đo lại mỗi khi header đổi
  // kích thước (nút "Chia sẻ" chèn thêm sau khi có kết quả, xoay ngang máy…).
  function trackWsTopHeight() {
    var top = document.querySelector('.ws-top');
    if (!top) return;
    var apply = function () {
      var h = Math.round(top.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty('--ws-top-h', h + 'px');
    };
    apply();
    if (window.ResizeObserver) {
      try { new ResizeObserver(apply).observe(top); return; } catch (e) { /* ignore */ }
    }
    window.addEventListener('resize', apply);
  }

  // ── APP NATIVE (Capacitor): đăng ký PUSH ──
  // TRƠ ở trình duyệt thường (window.Capacitor undefined → return ngay). Trong
  // app native: xin quyền → lấy device token (FCM/APNs) → POST /api/push/register
  // để server lưu, phục vụ push "Vận hôm nay" mỗi sáng. Không đụng web thường.
  function registerNativePush() {
    var Cap = window.Capacitor;
    if (!Cap || !Cap.Plugins || !Cap.Plugins.PushNotifications) return;
    var PN = Cap.Plugins.PushNotifications;
    var platform = 'android';
    try { if (Cap.getPlatform) platform = Cap.getPlatform(); } catch (e) { /* ignore */ }
    var sendToken = function (token) {
      if (!token) return;
      var headers = { 'Content-Type': 'application/json' };
      var tk = getToken(); if (tk) headers['Authorization'] = 'Bearer ' + tk;
      var birth = null; try { birth = JSON.parse(localStorage.getItem('app_birth') || 'null'); } catch (e) { /* ignore */ }
      try {
        fetch('/api/push/register', { method: 'POST', headers: headers, keepalive: true,
          body: JSON.stringify({ token: token, platform: platform, birth: birth }) }).catch(function () {});
      } catch (e) { /* ignore */ }
    };
    try {
      PN.addListener('registration', function (t) { sendToken(t && t.value); });
      PN.addListener('registrationError', function (e) { if (window.console) console.error('[native-push]', e); });
      Promise.resolve(PN.checkPermissions()).then(function (p) {
        if (p && p.receive === 'granted') return PN.register();
        return Promise.resolve(PN.requestPermissions()).then(function (r) { if (r && r.receive === 'granted') return PN.register(); });
      }).catch(function () { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  // `window.refreshNavCredits` là tín hiệu "số dư vừa đổi" dùng chung cả site
  // (auth.js gọi sau đăng nhập, tuvi-paywall.js gọi sau khi trừ Lượng). Nối
  // vào bằng ACCESSOR, không gán đè — thứ tự nạp script giữa auth.js/
  // tuvi-paywall.js/shell.js không cố định theo từng trang, gán đè thì bên
  // nạp trước mất hẳn hook mà không có gì báo (đúng mẹo `_hookBalanceRefresh`
  // của tuvi-paywall.js, viết lại ở đây để không phụ thuộc file đó có mặt).
  (function hookBalanceRefresh() {
    var inner = window.refreshNavCredits;
    try {
      Object.defineProperty(window, 'refreshNavCredits', {
        configurable: true,
        get: function () {
          return function () {
            try { if (typeof inner === 'function') inner.apply(this, arguments); } catch (e) { /* ignore */ }
            loadRailStatus(); // đọc lại ví thật, tự vẽ lại sidebar bên trong
          };
        },
        set: function (fn) { inner = fn; },
      });
    } catch (e) { /* trình duyệt chặn defineProperty → sidebar vẫn tự đúng ở lượt tải trang sau */ }
  })();

  // ── TOOLTIP DÙNG CHUNG (`data-tip` + `aria-label`, thay hẳn `title=`) ──
  // MỘT node `.tip` duy nhất gắn ở <body>, định vị bằng `getBoundingClientRect`
  // của phần tử đang hover/focus — không tạo/xoá DOM mỗi lần hiện. Lý do KHÔNG
  // dùng CSS `::after` như FAB bản cũ: `.rh-btn` (rail header) nằm trong
  // `.rail{overflow:hidden}`, `::after` bị mẹ xén mất; node ở body thì thoát
  // sạch overflow của mọi tổ tiên. `title=` native đã bỏ hẳn: delay không sửa
  // được, không theo theme, và im lặng trên chạm (không có "hover" để kích).
  //
  // Chuột dùng mouseover/mouseout (delegation), có bù bong bóng bằng
  // `relatedTarget` — mouseout nổ MỖI LẦN chuột đổi phần tử con bên trong
  // host (vd. svg bên trong nút), soát `host.contains(relatedTarget)` để khỏi
  // ẩn tooltip khi vẫn còn trong host. Bàn phím dùng focus/blur (bắt buộc
  // `capture:true` — hai sự kiện này KHÔNG nổi bọt). Chạm màn hình: bỏ hẳn
  // nhánh chuột (kích bằng touch rồi hiện ngay dưới ngón tay, không ai đọc
  // kịp) nhưng GIỮ nhánh focus — người dùng bàn phím/switch control trên máy
  // hybrid vẫn cần tooltip, đó là lý do tách riêng thay vì tắt hẳn qua CSS
  // `hover:none` như bản `::after` cũ.
  var tipEl = null, tipShowT = null, tipHideT = null, tipTarget = null;
  function tipNode() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); }
    return tipEl;
  }
  function tipPlace(host, el) {
    var r = host.getBoundingClientRect();
    var w = el.offsetWidth, h = el.offsetHeight;
    var top = r.top - h - 8, left = r.left + r.width / 2 - w / 2;
    if (top < 4) top = r.bottom + 8; // hết chỗ phía trên → tự lật xuống dưới
    if (left < 4) left = 4;
    if (left + w > window.innerWidth - 4) left = window.innerWidth - 4 - w;
    el.style.top = Math.max(4, Math.min(top, window.innerHeight - h - 4)) + 'px';
    el.style.left = left + 'px';
  }
  function tipShow(host) {
    var txt = host.getAttribute('data-tip');
    if (!txt) return;
    // Mục sidebar đang hiện chữ thì tooltip chỉ nhắc lại đúng chữ đó — chỉ cần
    // khi sidebar thu gọn thành dải icon (`html.sb-mini`, nhãn bị ẩn).
    var lb = host.querySelector && host.querySelector('.sbn-tx');
    if (lb && lb.offsetParent) return;
    clearTimeout(tipHideT);
    tipTarget = host;
    tipShowT = setTimeout(function () {
      if (tipTarget !== host || !document.contains(host)) return;
      var el = tipNode();
      el.textContent = txt;
      tipPlace(host, el);
      el.classList.add('show');
    }, 350);
  }
  function tipHide() {
    clearTimeout(tipShowT);
    tipTarget = null;
    tipHideT = setTimeout(function () { if (tipEl) tipEl.classList.remove('show'); }, 80);
  }
  document.addEventListener('focus', function (e) {
    var h = e.target.closest && e.target.closest('[data-tip]');
    if (h) tipShow(h);
  }, true);
  document.addEventListener('blur', function (e) {
    var h = e.target.closest && e.target.closest('[data-tip]');
    if (h) tipHide();
  }, true);
  if (!window.matchMedia || !window.matchMedia('(hover:none)').matches) {
    document.addEventListener('mouseover', function (e) {
      var h = e.target.closest && e.target.closest('[data-tip]');
      if (h && h !== tipTarget) tipShow(h);
    });
    document.addEventListener('mouseout', function (e) {
      var h = e.target.closest && e.target.closest('[data-tip]');
      if (h && !h.contains(e.relatedTarget)) tipHide();
    });
  }
  // Cuộn/resize làm tooltip trôi lệch khỏi nút → ẩn thẳng thay vì đuổi theo.
  document.addEventListener('scroll', function () { if (tipEl) tipEl.classList.remove('show'); }, true);
  window.addEventListener('resize', function () { if (tipEl) tipEl.classList.remove('show'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && tipEl) tipEl.classList.remove('show'); });

  // ── BOOT ──
  function boot() {
    // Marketing: nạp track.js (page_view tự bắn) + đánh dấu mở tool trong shell.
    ensureTrackJs();
    // Viral: bắt ?ref= (người tới từ link chia sẻ) + nạp sẵn mã của chính mình.
    ensureReferralJs();
    loadRefCode();
    // Ghi nguồn/cổ pháp: prefetch sớm, chưa cần dùng ngay (fire-and-forget).
    ensureToolSourcesJs(function () { /* sẵn sàng cho lượt noteHtml() sau khi tool tính xong */ });
    // Sổ lá số — đặt SAU prefillForm của trang (trang gọi ở init của chính nó,
    // đồng bộ) nên không có lượt nào đá nhau: sổ chỉ điền khi form còn trống.
    ensureUserChartsJs();
    // Nút 👍/👎 dưới bản luận giải (tự ẩn tới khi có kết quả thật).
    ensureFeedbackJs();
    try { track('tool_open', { tool_id: ACTIVE || 'app' }); } catch (e) { /* ignore */ }
    // Nối phiên từ link chia sẻ: tải snapshot rồi reload ?auto=1 (boot dừng ở đây).
    if (consumeFromShare()) return;
    // Sau reload: nhận cờ fromshare để bắn beacon chuyển đổi sau câu hỏi đầu tiên.
    try { _fromshareId = sessionStorage.getItem('app_fromshare_id') || null; if (_fromshareId) sessionStorage.removeItem('app_fromshare_id'); } catch (e) { /* ignore */ }
    pickAuthor();
    renderSidebar();
    loadCatalog();
    if (CHAT_HOME) document.body.classList.add('chat-home');
    renderRail();
    if (_fromshareId && !CHAT_HOME) notifyFromShare();
    // Bước 5: rail lật vai NGAY khi boot (không đợi setContext) — trang tự vẽ
    // câu hỏi hội thoại vào #chat ngay sau đây trong script của chính nó.
    if (CHAT_INTAKE) { document.body.classList.add('chat-first-live'); Shell.openRail(); }
    trackWsTopHeight();
    registerNativePush();
    ensureCmdk();
    if (!document.getElementById('shell-backdrop')) {
      var b = document.createElement('div'); b.className = 'backdrop'; b.id = 'shell-backdrop';
      b.addEventListener('click', function () {
        var sb = document.getElementById('shell-sidebar');
        // Chạm nền mờ chỉ đóng LỚP TRÊN CÙNG: ngăn kéo sidebar mở chồng lên
        // khung chat (☰ trong rail) thì đóng ngăn kéo là trả người ta về đúng
        // cuộc chat đang dở — đóng luôn rail là đá họ ra trang kết quả.
        if (sb && sb.classList.contains('open')) { sb.classList.remove('open'); syncBackdrop(); return; }
        closeRailUI(); // tự gọi syncBackdrop() + tiêu thụ mốc lịch sử nếu rail đang mở
      });
      document.body.appendChild(b);
    }
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); var o = document.getElementById('cmdk'); (o && o.classList.contains('open')) ? closeCmd() : openCmd(); }
      // Ngăn kéo sidebar/rail di động — cùng thứ tự ưu tiên với chạm nền mờ
      // (`#shell-backdrop` phía trên): sidebar trước, rồi rail. Esc là đường
      // thoát KHÔNG PHỤ THUỘC vị trí, độc lập với chạm-ra-ngoài đã có.
      else if (e.key === 'Escape') {
        var sb2 = document.getElementById('shell-sidebar');
        if (sb2 && sb2.classList.contains('open')) { sb2.classList.remove('open'); syncBackdrop(); return; }
        var rl2 = document.getElementById('shell-rail');
        if (rl2 && rl2.classList.contains('open')) closeRailUI();
      }
    });
    // Theo dõi phiên đăng nhập tới khi SẴN SÀNG (Auth có thể refresh token async
    // qua cookie): cập nhật avatar/tên + nạp lại lịch sử NGAY khi token xuất hiện.
    var tries = 0, hadTok = !!getToken(), wasRestoring = false;
    // Đã đăng nhập SẴN lúc boot (không phải vừa mới xuất hiện) ⇒ nhánh
    // `tok && !hadTok` bên dưới sẽ KHÔNG BAO GIỜ đúng cho người này — nó chỉ
    // bắt lúc token VỪA XUẤT HIỆN. Không gọi riêng ở đây thì số dư sidebar chỉ
    // có sau khi họ mở một tool (chỗ DUY NHẤT khác gọi `loadRailStatus` là
    // trong `setContext`), tức mở app lên vẫn thấy "Xem hồ sơ →" trống trơn.
    if (hadTok) loadRailStatus();
    var t = setInterval(function () {
      paintAuth();
      var tok = !!getToken();
      // Khôi phục xong mà VẪN không có token ⇒ đúng là khách vãng lai. Giờ mới
      // hỏi ví được (lượt trong `setContext` đã cố ý bỏ qua lúc còn chưa biết).
      var restoring = !!(window.Auth && Auth.isRestoring && Auth.isRestoring());
      if (wasRestoring && !restoring && !tok) loadRailStatus();
      wasRestoring = restoring;
      // 🐞 `loadRailStatus()` ở đây là BẮT BUỘC, không phải cho đẹp. Nó chỉ chạy
      // một lần trong `setContext`, mà lúc đó token thường CHƯA có (access token
      // ~1h nên mở lại tab là hết hạn, Auth phải refresh qua cookie BẤT ĐỒNG BỘ).
      // Không có token ⇒ hỏi `rail-status` theo đường KHÁCH VÔ DANH ⇒ đồng hồ
      // chốt `_rc.anon=true`, và với máy đã tiêu hết 3 câu dùng thử thì nó hiện
      // "Đã hết câu dùng thử · Đăng ký nhận thêm" cho ĐÚNG một người đang đăng
      // nhập. Lịch sử đã có đường tự lành ở ngay dòng này từ trước; ví thì chưa.
      if (tok && !hadTok) { hadTok = true; pushLocalToServer(); refreshHistoryUI(); loadRailStatus(); renderSidebarRecent(); } // đăng nhập vừa sẵn sàng → đẩy local + kéo lịch sử + nạp lại ví + sổ lá số
      // Dừng NGAY khi đã bắt được token; còn không thì kiên nhẫn tới ~18 giây.
      // Mốc cũ 9 giây là quá ngắn cho lượt refresh phải đi qua cookie server —
      // quá hạn thì đồng hồ ví kẹt vĩnh viễn ở trạng thái khách vô danh.
      if (tok || ++tries > 60) clearInterval(t);
    }, 300);
    // Empty-state intro (hướng B): trang khai window.SHELL_INTRO={key,title,desc}
    // + có #introHost → shell tự hiện box giới thiệu CỐ ĐỊNH (không tự ẩn).
    if (window.SHELL_INTRO && window.SHELL_INTRO.key) {
      Shell.introOnce(window.SHELL_INTRO.key, window.SHELL_INTRO);
    }
    // Cụm nút sticky góc phải dưới: dời nút "✦ Hỏi" (mobile-only, hardcode
    // trong HTML từng trang) vào đó TRƯỚC — để nó đứng trên cùng trong cụm.
    // Chia sẻ/PDF/Facebook tự nối vào bên dưới khi có kết quả (xem dưới).
    moveAskToFab();
    renderZaloBtn(); // đáy cụm, dưới nút Hỏi — xem khối ZALO OA
    // Nút Chia sẻ của khung giữa: shell tự theo dõi vùng kết quả, tool không
    // phải khai báo gì. Xem khối "CHIA SẺ WORKSPACE" ở trên.
    watchWsResult();
    renderRecentAll();
    // Deep-link khôi phục từ hub Tài khoản: /app/<tool>?restore=<id> → khôi phục
    // đúng phiên (reload về ?auto=1 sạch trong restoreSession).
    if (HIST_ON) {
      var _rid = (location.search.match(/[?&]restore=([^&]+)/) || [])[1];
      if (_rid) { restoreSession(decodeURIComponent(_rid)); return; }
      // Chốt sau cùng cho lượt khôi phục: đợi tool tự dựng lại (đa số chạy đồng
      // bộ ngay trong DOMContentLoaded, vài tool phải fetch trước) rồi mới đỡ.
      setTimeout(restorePendingFallback, 2500);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
