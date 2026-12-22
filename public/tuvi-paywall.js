/**
 * tuvi-paywall.js — Tử Vi Minh Bảo
 * Uses window.Auth (from auth.js) for session management.
 * Must be loaded AFTER auth.js.
 */
const TuviPaywall = (() => {
  // i18n (docs/i18n/QUY-UOC.md): window.I18n (tools-shared/i18n.js) là nguồn DUY NHẤT. Trang
  // /<locale>/ được server nhúng từ điển vào <head>; trang vi ⇒ chữ Việt mặc định. Giá (USD/Lượng)
  // KHÔNG đi qua đây — chỉ chữ quanh nó.
  const T = (k, d, v) => {
    const I = window.I18n;
    if (I && I.tv) return I.tv(k, d, v);
    return v ? String(d).replace(/\{(\w+)\}/g, (x, n) => (v[n] !== undefined ? v[n] : x)) : d;
  };
  const H = (p) => (window.I18n && window.I18n.href ? window.I18n.href(p) : p);
  // NHÃN hiển thị của từng công cụ. CỐ Ý KHÔNG có giá ở đây.
  //
  // Giá đọc từ `tool_pricing` qua ToolPrices (public/tool-prices.js) — nguồn
  // DUY NHẤT, admin sửa không cần deploy. Map này từng mang thêm `cost` làm
  // "bản dự phòng", và chính nó trôi khỏi DB rồi báo sai giá cho người dùng.
  // Không đọc được giá thì HỎI LẠI, đừng đoán — xem _price().
  // `title` = tên tiếng Việt GỐC (ghi vào sổ credit_transactions.description — sổ chỉ một
  // ngôn ngữ); `k` = khoá dịch để HIỂN THỊ (_ptitle). Đừng gửi bản dịch vào /api/payment.
  const PRODUCTS = {
    'tuvi-chat':           { title: 'Tử Vi Chat', k: 'js.paywall.tu-vi-chat' },
    'laso':                { title: 'Luận Giải Lá Số', k: 'js.paywall.luan-giai-la-so' },
    'tu-binh':             { title: 'Tử Bình Bát Tự', k: 'js.paywall.tu-binh-bat-tu' },
    'xem-tuoi':            { title: 'Xem Tuổi Vợ Chồng', k: 'js.paywall.xem-tuoi-vo-chong' },
    'xem-lam-an':          { title: 'Xem Tuổi Làm Ăn', k: 'js.paywall.xem-tuoi-lam-an' },
    'dien-tuong':          { title: 'Diện Tướng', k: 'js.paywall.dien-tuong' },
    'nhan-tuong':          { title: 'Nhãn Tướng', k: 'js.paywall.nhan-tuong' },
    'thu-tuong':           { title: 'Thủ Tướng', k: 'js.paywall.thu-tuong' },
    'thanh-tuong':         { title: 'Thanh Tướng', k: 'js.paywall.thanh-tuong' },
    'thanh-tuong-pro':     { title: 'Thanh Tướng Pro', k: 'js.paywall.thanh-tuong-pro' },
    'khi-sac':             { title: 'Khí Sắc — Vận Khí', k: 'js.paywall.khi-sac-van-khi' },
    'phong-thuy':          { title: 'Phong Thủy Nội Thất', k: 'js.paywall.phong-thuy-noi-that' },
    'ban-lam-viec':        { title: 'Phong Thủy Bàn Làm Việc', k: 'js.paywall.phong-thuy-ban-lam-viec' },
    'cua-hang-phong-thuy': { title: 'Phong Thủy Cửa Hàng & VP', k: 'js.paywall.phong-thuy-cua-hang-vp' },
    'mau-sac-hop-menh':    { title: 'Màu Sắc Hợp Mệnh', k: 'js.paywall.mau-sac-hop-menh' },
    'kieu-toc-phan-tich':  { title: 'Phân Tích Kiểu Tóc', k: 'js.paywall.phan-tich-kieu-toc' },
    'kieu-toc-tryon':      { title: 'Thử Kiểu Tóc', k: 'js.paywall.thu-kieu-toc' },
    'trang-phuc-tryon':    { title: 'Thử Trang Phục', k: 'js.paywall.thu-trang-phuc' },
    'phong-thuy-render':   { title: 'Render Phòng Phong Thủy', k: 'js.paywall.render-phong-phong-thuy' },
    'trang-diem-phan-tich':{ title: 'Phân Tích Trang Điểm', k: 'js.paywall.phan-tich-trang-diem' },
    'trang-diem-tryon':    { title: 'Thử Trang Điểm', k: 'js.paywall.thu-trang-diem' },
    'trang-phuc-theo-ngay':{ title: 'Trang Phục Theo Ngày', k: 'js.paywall.trang-phuc-theo-ngay' },
    'da-lieu-ai':          { title: 'Da Liệu Toàn Diện', k: 'js.paywall.da-lieu-toan-dien' },
    'personal-color':      { title: 'Personal Color' },
    'personal-color-tryon':{ title: 'Personal Color Try-on' },
    'dat-ten-con':         { title: 'Đặt Tên Con', k: 'js.paywall.dat-ten-con' },
    'dat-ten-dn':          { title: 'Đặt Tên Doanh Nghiệp', k: 'js.paywall.dat-ten-doanh-nghiep' },
    'chon-ngay-tot':       { title: 'Chọn Ngày Tốt', k: 'js.paywall.chon-ngay-tot' },
    'chan-dung-vo-chong':  { title: 'Chân Dung Vợ Chồng', k: 'js.paywall.chan-dung-vo-chong' },
    'chan-dung-tien-kiep': { title: 'Chân Dung Tiền Kiếp', k: 'js.paywall.chan-dung-tien-kiep' },
    'duyen-no-tien-kiep': { title: 'Duyên Nợ Tiền Kiếp', k: 'js.paywall.duyen-no-tien-kiep' },
    'nguoi-khac': { title: 'Lá Số Người Khác', k: 'js.paywall.la-so-nguoi-khac' },
    'day-con': { title: 'Dạy Con Theo Lá Số', k: 'js.paywall.day-con-theo-la-so' },
    'huong-nghiep-tre': { title: 'Hướng Nghiệp Sớm Cho Con', k: 'js.paywall.huong-nghiep-som-cho-con' },
    'gio-sinh': { title: 'Xác Định Giờ Sinh', k: 'js.nav.xac-dinh-gio-sinh' },
    'nhan-mach': { title: 'Sổ Nhân Mạch', k: 'js.paywall.so-nhan-mach' },
    'van-han-nam': { title: 'Vận Hạn 12 Tháng Tới', k: 'js.paywall.van-han-12-thang-toi' },
    'chu-trinh-cuoc-doi': { title: 'Chu Trình Cuộc Đời', k: 'js.paywall.chu-trinh-cuoc-doi' },
  };

  const TOOL_TYPE = {
    'tuvi-chat': 'use_tuvi_chat',
    'laso': 'use_laso', 'tu-binh': 'use_tubinh',
    'xem-tuoi': 'use_xem_tuoi', 'xem-lam-an': 'use_xem_lam_an',
    'dien-tuong': 'use_dien_tuong', 'nhan-tuong': 'use_nhan_tuong',
    'thu-tuong': 'use_thu_tuong', 'thanh-tuong': 'use_thanh_tuong',
    'thanh-tuong-pro': 'use_thanh_tuong_pro', 'khi-sac': 'use_khi_sac',
    'phong-thuy': 'use_phong_thuy', 'ban-lam-viec': 'use_ban_lam_viec',
    'cua-hang-phong-thuy': 'use_cua_hang_phong_thuy', 'mau-sac-hop-menh': 'use_mau_sac',
    'kieu-toc-phan-tich': 'use_kieu_toc_phan_tich', 'kieu-toc-tryon': 'use_kieu_toc_tryon',
    'trang-phuc-tryon': 'use_trang_phuc_tryon',
    'phong-thuy-render': 'use_phong_thuy_render',
    'trang-diem-phan-tich': 'use_trang_diem_phan_tich',
    'trang-diem-tryon': 'use_trang_diem_tryon',
    'trang-phuc-theo-ngay': 'use_trang_phuc_theo_ngay',
    'da-lieu-ai': 'use_da_lieu_ai',
    'personal-color': 'use_personal_color',
    'personal-color-tryon': 'use_personal_color_tryon',
    'dat-ten-con': 'use_dat_ten_con', 'dat-ten-dn': 'use_dat_ten_dn',
    'chon-ngay-tot': 'use_chon_ngay_tot',
    'chan-dung-vo-chong': 'use_chan_dung_vo_chong',
    'chan-dung-tien-kiep': 'use_chan_dung_tien_kiep',
    'duyen-no-tien-kiep': 'use_duyen_no_tien_kiep',
    'nguoi-khac': 'use_nguoi_khac',
    'day-con': 'use_day_con',
    'huong-nghiep-tre': 'use_huong_nghiep_tre',
    'gio-sinh': 'use_gio_sinh',
    'nhan-mach': 'use_nhan_mach',
    'van-han-nam': 'use_van_han_nam',
    'chu-trinh-cuoc-doi': 'use_chu_trinh_cuoc_doi',
  };

  let _cfg        = null;
  let _priceCache = null;
  // Cache theo path cho `loadSampleJson` — nhiều phần khoá trên CÙNG một trang
  // (13 phan của laso chẳng hạn) đọc chung MỘT file *-dummy.json, chỉ fetch 1 lần.
  const _sampleCache = {};
  // Văn mẫu THEO NƯỚC (W32A-3, Henry chốt 2026-11-13): mỗi ngôn ngữ một nhân vật HƯ CẤU riêng ở `/samples/<locale>/<file>`
  // (không dịch bản Việt). Chỉ file có trong danh sách này mới có bộ riêng — file khác (hoặc locale vi) đọc bản gốc;
  // bộ riêng hỏng/thiếu thì rơi về bản gốc. Thêm lô mới ⇒ thêm tên file vào đây + bump `tuvi-paywall.js?v=`.
  const SAMPLE_THEO_NUOC = [
    'laso-dummy.json',
    'chu-trinh-cuoc-doi-dummy.json',
    'van-han-nam-dummy.json',
    'chan-dung-tien-kiep-dummy.json',
    'chan-dung-vo-chong-dummy.json',
    'duyen-no-tien-kiep-dummy.json',
    'day-con-dummy.json',
    'huong-nghiep-tre-dummy.json',
    'nguoi-khac-dummy.json',
    'chon-ngay-tot-sample.json',
    'dat-ten-dn-sample.json',
    'dat-ten-con-sample.json',
  ];
  const SAMPLE_LOCALES = ['en', 'ja', 'ko', 'zh-tw', 'zh-cn'];

  // ── Ý định mở khoá TRƯỚC khi rời trang đi nạp Lượng ─────────────
  // Đo trên Chu Trình Cuộc Đời (2026-08-30): 12 lượt bấm mở khoá → 1 signup →
  // 0 thanh toán. Đường cũ tới `/topup.html` không mang theo BIẾT đang mua gì
  // (khách tự đoán gói) và không có đường VỀ (trả tiền xong phải tự nhớ quay
  // lại trang cũ rồi bấm mở khoá LẦN NỮA). `sessionStorage` sống qua được cả
  // lượt điều hướng sang PayPal/PayOS và quay về (cùng tab, cùng gốc site) nên
  // dùng nó làm cầu nối thay vì cố nhét vào querystring qua domain thứ ba.
  const PENDING_KEY = 'tpw_pending_unlock';
  const PENDING_TTL_MS = 30 * 60 * 1000;

  // Dọn ý định đang treo (nếu có) khi một lượt mở khoá đã XONG THẬT — cả
  // đường "bấm bình thường, không hề rời trang" lẫn đường resume đều phải gọi
  // qua đây. Thiếu bước này thì đường vui (QR trả tại chỗ, không rời trang,
  // không đi qua `resumeIfPending` để tự dọn) để sót `PENDING_KEY` cũ trong
  // sessionStorage — lượt ghé lại CÙNG sản phẩm trong 30 phút sau tự nhận
  // nhầm là "đang chờ resume" và tự bấm mở khoá lần nữa, không ai yêu cầu.
  function _clearPending() {
    try { sessionStorage.removeItem(PENDING_KEY); } catch (e) { /* ignore */ }
  }

  /**
   * Gọi ở trang TOOL sau khi đã dựng lại nút/tường mở khoá — nếu vừa quay về
   * từ một lượt nạp Lượng THÀNH CÔNG cho ĐÚNG sản phẩm này, tự gọi lại
   * `requireCredits` thay vì bắt bấm nút lần nữa. An toàn kể cả đoán sai:
   * `requireCredits` tự kiểm đăng nhập/giá/số dư lại từ đầu, đoán hụt thì chỉ
   * hiện lại đúng tường cũ, không có gì để mất.
   *
   * Hai đường quay về, MỘT điều kiện đủ (ý định còn khớp + còn hạn):
   * (a) `?tpwResume=1` — quay lại từ `/topup.html` (điều hướng thật, còn URL).
   * (b) QR tại chỗ (`_openBankQr`) KHÔNG điều hướng, nên không có cờ này — di
   *     động rất hay giải phóng tab nền khi khách sang app ngân hàng rồi quay
   *     lại, tab tải lại TRẮNG trên NGUYÊN url cũ. Trước đây hàm này đòi CẢ
   *     `resume` LẪN `pending` nên ca (b) không bao giờ tự nối lại được — nạp
   *     Lượng xong, JS/form mất sạch, "chạy ra blank". Nay CHỈ cần `pending`
   *     còn khớp sản phẩm + còn hạn là đủ, cờ URL chỉ là một đường TỚI thêm.
   */
  function resumeIfPending(slug, callback) {
    let url;
    try { url = new URL(location.href); } catch (e) { url = null; }
    const resume = !!(url && url.searchParams.get('tpwResume') === '1');
    const dodoReturn = !!(url && url.searchParams.get('dodo') === 'return');
    if (dodoReturn && url) {
      url.searchParams.delete('dodo'); url.searchParams.delete('payment_id'); url.searchParams.delete('status');
      try { history.replaceState({}, '', url.pathname + url.search + url.hash); } catch (e) { /* ignore */ }
    }
    let pending = null;
    try { pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null'); } catch (e) { /* ignore */ }
    // Dọn NGAY — ý định chỉ dùng được một lần, kể cả khi hoá ra không khớp,
    // để lỡ tải lại trang không tự bấm lại vô hạn.
    _clearPending();
    if (resume && url) {
      url.searchParams.delete('tpwResume');
      try { history.replaceState({}, '', url.pathname + url.search + url.hash); } catch (e) { /* ignore */ }
    }
    if (!pending) return false;
    const product = (_cfg && _cfg.product) || '';
    if (pending.product !== product) return false;
    if (Date.now() - (Number(pending.ts) || 0) > PENDING_TTL_MS) return false;
    if (dodoReturn) { _dodoWait(slug).then(() => requireCredits(slug, callback)); return true; }
    requireCredits(slug, callback);
    return true;
  }

  // ── Mua thẳng bản luận bằng PayPal (công tắc billing.reading_checkout_enabled) ─────────
  // Giá do SERVER báo (`/api/reading-pay`), client không chép số. Bật ⇒ thiếu quyền thì hiện MỘT nút trả đúng giá bản
  // luận, không ví, không nạp, không chữ Lượng. Tắt / đọc hụt ⇒ trả false, đi đường cũ.
  async function _readingCheckout(slug, callback) {
    if (!_sfReading() || !slug || !_cfg?.product || _cfg?.cost) return false;
    let q;
    try {
      const r = await fetch('/api/reading-pay?product=' + encodeURIComponent(_cfg.product), { cache: 'no-store' });
      q = await r.json();
    } catch (e) { return false; }
    if (!q || !q.enabled || !q.label) return false;
    _busy(false);
    _open(
      '<div class="tpw-hd"><div class="tpw-hd-t">' + _sfT('Thanh toán để mở bản luận giải', 'Pay to unlock your reading') + '</div><div class="tpw-hd-s"><b>' + _esc(q.label) + '</b></div></div>' +
      '<div class="tpw-center"><div class="tpw-msg">' + _sfT('Thanh toán một lần qua PayPal (tài khoản PayPal hoặc thẻ), bản luận giải mở ra ngay và tải được PDF.', 'One-time payment through PayPal (PayPal account or card). Your reading opens right away and you can download the PDF.') + '</div>' +
      '<div class="tpw-msg">' + _sfT('Chúng tôi gửi link mở lại vào email PayPal của bạn.', 'We email a link to reopen it to your PayPal email.') + '</div>' +
      '<button class="tpw-btn topup" type="button" id="tpw-read-pay">' + _sfT('Trả ', 'Pay ') + _esc(q.label) + '</button>' +
      '<div class="tpw-msg">' + _sfT('Bản luận giải mang tính tham khảo, chiêm nghiệm và giải trí.', 'For reference, reflection and entertainment only.') + '</div></div>' +
      '<div class="tpw-ft"><button class="tpw-btn cancel" onclick="TuviPaywall._close()">' + _sfT('Đóng', 'Close') + '</button></div>'
    );
    const b = document.getElementById('tpw-read-pay');
    if (b) b.addEventListener('click', () => _readingPay(b, slug, callback));
    return true;
  }

  async function _readingPay(btn, slug, callback) {
    _setBtnLoading(btn, true);
    const fail = (m) => {
      _setBtnLoading(btn, false);
      alert(m || _sfT('Chưa mở được trang thanh toán. Bạn thử lại sau giây lát nhé.', 'We could not open the payment page. Please try again in a moment.'));
    };
    try {
      const res = await fetch('/api/reading-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (await _freshToken()) },
        body: JSON.stringify({ product: _cfg?.product || '', slug: slug || '', returnPath: location.pathname + location.search, input: _cfg?.orderInput ? _cfg.orderInput() : null }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409) { _close(); requireCredits(slug, callback); return; }
      if (j.approvalUrl) { location.href = j.approvalUrl; return; }
      fail(j.error && res.status !== 404 ? j.error : '');
    } catch (e) { fail(_sfT('Lỗi kết nối. Bạn thử lại sau giây lát nhé.', 'Connection error. Please try again in a moment.')); }
  }

  // Quay về từ PayPal (`?read=return&token=<order id>`): chốt đơn NGAY khi file này nạp, ở mọi trang tool.
  // `readingReturn` = Promise<boolean đã chốt> hoặc null nếu không phải lượt quay về; trang tự chạy lại lá số sau đó.
  const readingReturn = (function () {
    let url;
    try { url = new URL(location.href); } catch (e) { return null; }
    const mode = url.searchParams.get('read');
    if (mode !== 'return' && mode !== 'cancel') return null;
    const orderId = url.searchParams.get('token') || '';
    ['read', 'token', 'PayerID'].forEach((k) => url.searchParams.delete(k));
    try { history.replaceState({}, '', url.pathname + url.search + url.hash); } catch (e) { /* ignore */ }
    if (mode !== 'return' || !orderId) return null;
    return (async function () {
      try {
        const res = await fetch('/api/reading-pay', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'capture', orderId }),
        });
        const j = await res.json().catch(() => ({}));
        if (j.settled) return true;
      } catch (e) { /* webhook chốt sau — báo khách bên dưới */ }
      alert((window.__SF ? window.__SF.t : (vi) => vi)(
        'Chưa xác nhận được thanh toán. Nếu PayPal đã trừ tiền, bản luận sẽ mở sau ít phút — bạn tải lại trang rồi mở lại đúng lá số, hoặc liên hệ chúng tôi.',
        'We could not confirm the payment yet. If PayPal charged you, your reading will open in a few minutes — reload and open the same chart, or contact us.'));
      return false;
    })();
  })();

  // ── Dodo Payments (chế độ bán bản luận giải) ─────────────────────────────
  // Khách trả ĐÚNG MỘT bản luận bằng USD qua Dodo (bên thu tiền, lo thuế). Nút do SERVER báo giá (`/api/dodo`), client
  // không chép số. Việc mở khoá do WEBHOOK ghi sổ; trình duyệt quay về (`?dodo=return`) chỉ CHỜ tới khi sổ có slug.
  // Cờ `billing.dodo_enabled` tắt (hoặc thiếu khoá) ⇒ `/api/dodo` trả enabled:false ⇒ không có gì đổi.
  async function _dodoWait(slug) {
    _busy(true);
    try {
      const uid = window.Auth?.getUser()?.id || '';
      for (let i = 0; i < 20; i++) {
        try {
          const r = await fetch('/api/payment?action=check&slug=' + encodeURIComponent(slug) + '&userId=' + encodeURIComponent(uid), { cache: 'no-store' });
          if ((await r.json()).hasAccess) return;
        } catch (e) { /* thử lại */ }
        await new Promise((res) => setTimeout(res, 2000));
      }
    } finally { _busy(false); }
  }

  async function _dodoPay(btn, slug, callback) {
    _setBtnLoading(btn, true);
    try {
      const res = await fetch('/api/dodo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (await _freshToken()) },
        body: JSON.stringify({ product: _cfg?.product || '', slug: slug || '', returnPath: location.pathname + location.search }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409) { _close(); _closeLock(); requireCredits(slug, callback); return; }
      if (j.checkoutUrl) { location.href = j.checkoutUrl; return; }
      _setBtnLoading(btn, false);
      alert(j.error && res.status !== 404 ? j.error : _sfT('Chưa mở được trang thanh toán. Bạn thử lại sau giây lát nhé.', 'We could not open the payment page. Please try again in a moment.'));
    } catch (e) {
      _setBtnLoading(btn, false);
      alert(_sfT('Lỗi kết nối. Bạn thử lại sau giây lát nhé.', 'Connection error. Please try again in a moment.'));
    }
  }

  // Modal `_open` dựng đồng bộ ngay sau lệnh gọi — hẹn một nhịp để nút đã có trong DOM.
  function _dodoOfferSoon(slug, callback) { setTimeout(() => _dodoOffer(slug, callback), 0); }

  async function _dodoOffer(slug, callback) {
    if (!_sfReading() || !slug || !_cfg?.product || _cfg?.cost) return;
    try {
      const r = await fetch('/api/dodo?product=' + encodeURIComponent(_cfg.product), { cache: 'no-store' });
      const j = await r.json();
      if (!j.enabled || !j.label) return;
      const root = document.querySelector('.tpw-lock') || document.querySelector('.tpw-box');
      const a = root && root.querySelector('a.tpw-btn.topup');
      if (!a) return;
      const b = document.createElement('button');
      b.className = 'tpw-btn topup';
      b.textContent = _sfT('Thanh toán bản luận giải này – ', 'Pay for this reading – ') + j.label;
      b.addEventListener('click', () => _dodoPay(b, slug, callback));
      a.replaceWith(b);
      const note = document.createElement('div');
      note.className = 'tpw-hint';
      note.textContent = _sfT('Bản luận giải mang tính tham khảo, chiêm nghiệm và giải trí. Thanh toán một lần qua Dodo Payments.', 'For reference, reflection and entertainment only. One-time payment via Dodo Payments.');
      b.insertAdjacentElement('afterend', note);
    } catch (e) { /* giữ nút thanh toán cũ */ }
  }

  // ── CSS injection ─────────────────────────────────────────────
  function _css() {
    if (document.getElementById('tpw-css')) return;
    const s = document.createElement('style');
    s.id = 'tpw-css';
    s.textContent = `
.tpw-overlay{position:fixed;inset:0;background:rgba(6,26,46,.72);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px;animation:tpw-fade .2s ease}
@keyframes tpw-fade{from{opacity:0}to{opacity:1}}
@keyframes tpw-up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
.tpw-box{background:#fff;border-radius:14px;width:100%;max-width:400px;box-shadow:0 24px 60px rgba(6,26,46,.3);animation:tpw-up .22s ease;overflow:hidden}
.tpw-hd{background:#061A2E;padding:18px 22px}
.tpw-hd-t{font-family:'Noto Serif',Georgia,serif;font-size:15px;color:#fff;font-weight:700;margin-bottom:3px}
.tpw-hd-s{font-size:11.5px;color:rgba(255,255,255,.5)}
.tpw-bd{padding:18px 22px}
.tpw-r{display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid #f5f5f5;font-size:13px}
.tpw-r:last-of-type{border-bottom:none}
.tpw-rl{color:#666}
.tpw-rv{font-family:'Noto Serif',Georgia,serif;font-weight:700;font-size:14px}
.tpw-rv.r{color:#C0392B}
.tpw-rv.g{color:#1E6B3C}
.tpw-rv.o{color:#9A7B3A}
hr.tpw-div{border:none;border-top:1.5px solid #f0f0f0;margin:3px 0}
.tpw-ft{display:flex;gap:10px;padding:14px 22px;border-top:1px solid #f0f0f0}
.tpw-btn{flex:1;padding:10px;border-radius:7px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;transition:all .15s}
.tpw-btn.cancel{background:#fff;border:1.5px solid #ddd;color:#666}
.tpw-btn.cancel:hover{background:#f5f5f5}
.tpw-btn.ok{flex:2;background:#061A2E;border:none;color:#c9a84c}
.tpw-btn.ok:hover{background:#0D3B5E}
.tpw-btn.ok:disabled{opacity:.5;cursor:not-allowed}
.tpw-btn.topup{background:#9A7B3A;border:none;color:#fff;display:inline-block;text-decoration:none;padding:10px 28px;border-radius:7px;font-size:13px;font-weight:700;font-family:inherit;cursor:pointer}
.tpw-btn.topup:hover{background:#7d6230}
.tpw-msg{font-size:13px;color:#444;line-height:1.65;margin-bottom:14px}
.tpw-sub{font-weight:400;font-size:.92em;color:#8a8a8a}
.tpw-center{padding:18px 22px;text-align:center}
.tpw-banner{position:fixed;top:72px;left:50%;transform:translateX(-50%);background:#1E6B3C;color:#fff;padding:9px 22px;border-radius:8px;font-size:13px;font-weight:600;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,.18);white-space:nowrap;pointer-events:none;animation:tpw-fade .25s ease}
@keyframes tpw-spin{to{transform:rotate(360deg)}}
.tpw-spin{display:inline-block;width:13px;height:13px;flex:none;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;vertical-align:-2px;animation:tpw-spin .7s linear infinite}
.tpw-btn.loading{cursor:wait;opacity:.85}
.tpw-btn.loading .tpw-spin{margin-right:7px}
/* Toast "đang xử lý" TOÀN CỤC khi requireCredits() đang chạy — bấm nút nào
   trong ~58 trang tool gọi hàm này cũng thấy phản hồi ngay, không cần từng
   trang tự lo spinner riêng cho nút của nó. */
.tpw-busy{position:fixed;top:72px;left:50%;transform:translateX(-50%);background:#061A2E;color:#fff;padding:9px 20px;border-radius:8px;font-size:13px;font-weight:600;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,.18);white-space:nowrap;pointer-events:none;display:flex;align-items:center;gap:8px;animation:tpw-fade .2s ease}
.tpw-hint{margin-top:7px;font-size:12.5px;line-height:1.55;color:#6b6b6b;font-family:inherit}
.tpw-hint b{color:#061A2E;font-weight:700}
.tpw-hint.low{color:#8a3a2c}
.tpw-hint.low b{color:#C0392B}
.tpw-hint a{color:#9A7B3A;font-weight:700;text-decoration:none;border-bottom:1px solid rgba(154,123,58,.45);cursor:pointer}
.tpw-hint a:hover{border-bottom-color:#9A7B3A}
/* 🔑 TẤM KHOÁ TỰ CAO THEO NỘI DUNG — đọc trước khi sửa lại bố cục này.
   Bản đầu để .tpw-lock-veil ở position:absolute + inset:0, tức TOÀN BỘ chữ
   thật (tiêu đề · danh sách khối khoá · số dư · NÚT) nằm NGOÀI luồng, và chiều
   cao khung do mấy vạch mờ TRANG TRÍ quyết định. Danh sách dài hơn mấy vạch đó
   là tràn ra, overflow:hidden cắt mất đúng cái NÚT, mà absolute thì cũng
   không cuộn được — người dùng nhìn thấy một tấm khoá không có đường mở.
   Đã vá một lần bằng cách nới padding vạch mờ; thêm một dòng item là vỡ lại.
   Nay ngược lại: vạch mờ là dải trang trí có chiều cao RIÊNG, lớp chữ nằm
   TRONG luồng và là thứ quyết định chiều cao. Không ca nội dung nào cắt được nữa. */
.tpw-lock{position:relative;margin-top:14px;border:1px solid #e7e0d0;border-radius:12px;overflow:hidden;background:#fff;animation:tpw-up .25s ease}
.tpw-lock-blur{height:106px;box-sizing:border-box;padding:18px 20px 0;overflow:hidden;user-select:none;pointer-events:none;filter:blur(4px);opacity:.5}
.tpw-lock-blur i{display:block;height:11px;border-radius:6px;background:linear-gradient(90deg,#cfc7b4,#ece6da);margin-bottom:10px}
/* Chồng lên ĐUÔI dải mờ để vẫn ra cảm giác "có chữ bị che", nhưng phần chồng
   chỉ là lớp phủ trắng dần — chữ thật bắt đầu ở chỗ nền ĐÃ đặc, nên tiêu đề và
   danh sách không bao giờ nằm trên vạch mờ. */
.tpw-lock-veil{position:relative;margin-top:-52px;display:flex;flex-direction:column;align-items:center;text-align:center;padding:52px 18px 20px;background:linear-gradient(180deg,rgba(255,255,255,.25) 0,#fff 46px)}
.tpw-lock-t{font-family:'Noto Serif',Georgia,serif;font-size:15px;font-weight:700;color:#061A2E;margin-bottom:4px}
.tpw-lock-s{font-size:12.5px;color:#666;margin-bottom:13px;line-height:1.55}
.tpw-lock .tpw-btn{max-width:100%}
.tpw-lock-x{background:none;border:none;color:#999;font-size:12px;font-family:inherit;cursor:pointer;margin-top:9px;text-decoration:underline}
.tpw-lock-x:hover{color:#666}
/* W1 — tường "đã tính thử": liệt kê ĐÚNG tên khối đang khoá, nên nó cao hơn
   tường từ chối và chính nó là ca làm vỡ bố cục cũ. */
.tpw-prev .tpw-lock-veil{padding-top:56px}
.tpw-prev .tpw-lock-t{font-size:16px;margin-bottom:9px}
.tpw-prev-list{list-style:none;margin:0 auto 14px;padding:11px 16px;font-size:12.5px;line-height:1.9;color:#4a4234;text-align:left;max-width:400px;background:#FBF8F1;border:1px solid #EFE7D6;border-radius:9px}
.tpw-prev-list li{position:relative;padding-left:17px}
.tpw-prev-list li::before{content:'⊙';position:absolute;left:0;color:#C9A84C;font-size:11px}
.tpw-prev .tpw-btn{min-width:240px;padding-left:26px;padding-right:26px}
@media(max-width:520px){.tpw-prev .tpw-btn{min-width:0;width:100%}}
/* B1 — đường mời bạn, chèn NGAY DƯỚI nút mở. Nằm TRONG luồng như lớp chữ (xem
   chú thích bố cục ở trên), nên nó chỉ làm khung cao thêm chứ không đè lên nút. */
.tpw-inv{margin:14px auto 0;padding-top:13px;border-top:1px dashed #E0DBCC;max-width:420px;width:100%}
.tpw-inv-d{font-size:12.5px;color:#4a4a4a;line-height:1.6;margin-bottom:9px}
.tpw-inv-d b{color:#8a6d2f}
.tpw-inv-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;justify-content:center}
.tpw-inv-in{flex:1;min-width:150px;font-size:11.5px;padding:7px 9px;border:1px solid #E6E3DC;border-radius:7px;background:#fff;color:#1a1a1a;font-family:ui-monospace,Menlo,monospace}
.tpw-inv-b{border:1.5px solid #061A2E;background:#fff;color:#061A2E;cursor:pointer;font-weight:700;font-size:12.5px;padding:7px 14px;border-radius:7px;font-family:inherit}
.tpw-inv-b:hover{background:#F9F4EB}
@media(max-width:520px){.tpw-inv-in{min-width:0;flex-basis:100%}.tpw-inv-b{flex:1}}
/* ── Khoá NỘI DUNG THẬT đã dựng (khác .tpw-lock-blur — cái đó là vạch giả
   trang trí bên trong tấm khoá quảng cáo). Dùng khi trang đã tính xong phần
   deterministic cho khách chưa đăng ký, muốn cho THẤY CÓ CẤU TRÚC (tiêu đề,
   hình dạng nội dung) nhưng làm mờ chữ thật — không được phép hiện ra chữ
   đọc được. KHÔNG dùng .tpw-real-lock cho phần chưa có gì để làm mờ (ảnh/
   truyện AI chưa sinh) — lúc đó dùng lockPreview() như cũ. */
.tpw-real-lock{filter:blur(5px);opacity:.65;user-select:none;pointer-events:none}
/* ── Ô GIỮ CHỖ cho phần đang khoá — DÙNG CHUNG (hard paywall 2026-09-06) ──────
   Khác hẳn .tpw-real-lock ngay trên: cái đó làm MỜ nội dung THẬT vẫn nằm trong
   DOM, tức view-source hoặc tắt CSS là đọc hết. Cái này không có nội dung nào
   để lộ — chỉ hình dạng của thứ sẽ tới.
   Henry chốt: "che hết luôn, đừng vừa hiện vừa che sẽ confuse user."
   ⚠️ Đừng cao hơn nội dung thật quá nhiều: lúc mở khoá, node này bị thay bằng
   bản thật, chênh lệch càng lớn thì cú nhảy layout càng nặng. */
.tpw-ph{position:relative;padding:2px 0;user-select:none;pointer-events:none}
.tpw-ph i{display:block;height:11px;border-radius:6px;background:linear-gradient(90deg,#e4ddcd,#f2ede2);margin-bottom:11px}
.tpw-ph i:last-of-type{margin-bottom:0}
.tpw-ph-chart{height:74px;border-radius:9px;margin-top:14px;background:
  linear-gradient(90deg,#ece6da 0 22%,transparent 22%) 0 100%/100% 34% no-repeat,
  linear-gradient(90deg,transparent 26%,#e4ddcd 26% 46%,transparent 46%) 0 100%/100% 62% no-repeat,
  linear-gradient(90deg,transparent 50%,#ece6da 50% 70%,transparent 70%) 0 100%/100% 45% no-repeat,
  linear-gradient(90deg,transparent 74%,#e4ddcd 74%) 0 100%/100% 78% no-repeat,
  #faf7f0}
@media(prefers-reduced-motion:no-preference){
  .tpw-ph i,.tpw-ph-chart{animation:tpw-ph-pulse 2.4s ease-in-out infinite}
}
@keyframes tpw-ph-pulse{0%,100%{opacity:1}50%{opacity:.62}}
.tpw-lock-badge{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;color:#9A7B3A;border:1px solid #9A7B3A;border-radius:20px;padding:2px 9px}
.tpw-lock-badge .ic-inline{width:.9em;height:.9em}
/* ── Khoá NHỎ trong TỪNG PHẦN (tool nhiều mục: luận giải/bát tự/xem tuổi) ──
   Khác lockPreview (một bức tường đứng MỘT chỗ, dễ bị cuộn qua khỏi màn
   hình) — đây là một dòng gọn, lặp lại ở MỖI phần đang khoá, đứng cạnh đúng
   khối chữ AI còn trống. Cùng ngôn ngữ "xác nhận" navy+vàng với .tpw-btn.ok,
   cố ý KHÁC màu với .ask (viền vàng đứt, nền nhạt) của nút "Hỏi trợ lý" cạnh
   nó — hai nút đứng sát nhau mà cùng màu thì không ai phân biệt được đâu là
   miễn phí, đâu là trả tiền. */
.tpw-seclock{display:none;align-items:center;gap:9px;margin-top:11px;padding:9px 13px;border-radius:8px;background:#061A2E;color:#F3E7C6;cursor:pointer;font-size:12.5px;line-height:1.4;transition:background .15s}
.tpw-seclock:hover{background:#0D3B5E}
.tpw-seclock-i{flex:0 0 auto;color:#C9A84C;font-size:13px}
.tpw-seclock-t{flex:1;min-width:0}
.tpw-seclock-p{flex:0 0 auto;font-weight:700;color:#C9A84C;white-space:nowrap}
@media(max-width:480px){.tpw-seclock{flex-wrap:wrap}.tpw-seclock-p{width:100%;text-align:right}}
/* ── QR chuyển khoản TẠI CHỖ (2026-09-07, mở cho cả khách đã đăng nhập
   2026-10-01) — thay vì điều hướng sang /topup.html, bấm "Mở khoá" khi hết
   Lượng hiện thẳng modal QR ngay trên trang tool; quét xong tự chạy tiếp,
   không rời trang. Cùng bố cục
   với modal chuyển khoản của topup.html (bankModal/.bm-*) — đổi tên lớp để
   không đụng CSS cục bộ của trang đó khi cả hai cùng nạp (không xảy ra trong
   thực tế, nhưng rẻ để tránh trùng tên). */
.tpw-qr-backdrop{display:none;position:fixed;inset:0;background:rgba(6,26,46,.62);z-index:9997;align-items:center;justify-content:center;padding:1rem}
.tpw-qr-backdrop.show{display:flex}
.tpw-qr-modal{background:#fff;border-radius:14px;padding:1.9rem 1.75rem;max-width:400px;width:100%;text-align:center;position:relative;box-shadow:0 8px 40px rgba(0,0,0,.25);max-height:92vh;overflow-y:auto;font-family:inherit}
.tpw-qr-close{position:absolute;top:10px;right:12px;background:none;border:none;cursor:pointer;color:#999;padding:6px;border-radius:6px;font-size:16px;line-height:1}
.tpw-qr-close:hover{background:#f5f5f5;color:#333}
.tpw-qr-title{font-family:'Noto Serif',Georgia,serif;font-size:1.05rem;font-weight:700;color:#061A2E;margin-bottom:4px}
.tpw-qr-credits{font-size:.85rem;color:#666;margin-bottom:12px}
.tpw-qr-amount{font-family:'Noto Serif',Georgia,serif;font-size:1.5rem;font-weight:700;color:#9A7B3A;margin-bottom:14px}
.tpw-qr-box{margin:0 auto 14px;width:190px;height:190px;background:#f5f5f5;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#999;font-size:.8rem}
.tpw-qr-box img{width:190px;height:190px;object-fit:contain}
.tpw-qr-info{background:#f5f5f5;border-radius:8px;padding:10px 14px;font-size:.82rem;text-align:left;margin-bottom:10px;line-height:1.8;color:#333}
.tpw-qr-copyrow{display:flex;gap:8px;margin-bottom:10px}
.tpw-qr-copybtn{flex:1;background:#f5f5f5;border:1px solid #e2ddd3;border-radius:6px;padding:.5rem .4rem;font-size:.76rem;font-family:inherit;color:#333;cursor:pointer}
.tpw-qr-copybtn:hover{background:#ececec}
.tpw-qr-hint{font-size:.75rem;color:#666;margin-bottom:12px;line-height:1.7}
.tpw-qr-warn{color:#C0392B;font-weight:600}
.tpw-qr-countdown{font-size:.76rem;color:#999;margin-bottom:8px}
.tpw-qr-countdown b{color:#C0392B}
.tpw-qr-status{font-size:.88rem;color:#444;margin-bottom:12px;display:flex;align-items:center;justify-content:center;gap:.4rem;min-height:1.3rem}
.tpw-qr-btn{background:#061A2E;color:#C9A84C;border:none;padding:.6rem 1.4rem;border-radius:6px;cursor:pointer;font-size:.88rem;font-family:inherit;font-weight:600}
.tpw-qr-btn:hover{background:#0D3B5E}
/* Nút MoMo — chỉ hiện khi server xác nhận CÓ cấu hình (hỏi qua momo-status),
   đứng TRÊN cả khối deep link ngân hàng: khi khách có app MoMo, đây là đường
   1-click THẬT SỰ tự điền sẵn số tiền (khác deep link ngân hàng vẫn phải dán
   tay số TK) — xem docs/nhat-ky/2026-09.md. Màu hồng thương hiệu MoMo để
   khách nhận ra ngay, không lẫn với nút navy/vàng của site. */
.tpw-momo-btn{display:block;width:100%;margin-bottom:6px;padding:11px 12px;border:0;border-radius:10px;background:#A50064;color:#fff;font-size:.88rem;font-weight:600;cursor:pointer;font-family:inherit}
.tpw-momo-btn:hover{background:#8a0054}
.tpw-momo-btn[disabled]{opacity:.6;cursor:default}
.tpw-momo-hint{font-size:.72rem;color:#555;line-height:1.4;margin-bottom:12px;text-align:left}`;
    document.head.appendChild(s);
  }

  // ── Pricing ───────────────────────────────────────────────────
  // Trả { cost, title }. `cost = null` nghĩa là CHƯA BIẾT GIÁ (đọc hụt) — nơi
  // gọi phải dừng lại và nói thật, tuyệt đối không thay bằng số phỏng đoán.
  // Bản cũ rơi về `PRODUCTS['dien-tuong']` khi product lạ, nên một id gõ sai là
  // âm thầm tính tiền theo giá tool khác.
  const _ptitle = (p) => (PRODUCTS[p] ? T(PRODUCTS[p].k, PRODUCTS[p].title) : null);
  async function _price() {
    const p = _cfg?.product;
    const title = _cfg?.title || _ptitle(p) || p || T('js.paywall.cong-cu', 'Công cụ');
    // Bản tiếng Việt cho sổ giao dịch (như trước W13) — không đi qua từ điển.
    const titleVi = _cfg?.title || PRODUCTS[p]?.title || p || 'Công cụ';
    if (_cfg?.cost) return { cost: _cfg.cost, title, titleVi };
    await _ensurePrices();
    if (window.ToolPrices) await window.ToolPrices.load();
    const cost = window.ToolPrices ? window.ToolPrices.get(p) : null;
    return { cost, title, titleVi };
  }

  // Điền giá vào [data-tvp-price] — uỷ quyền cho ToolPrices (nguồn duy nhất).
  // Giữ hàm này vì nhiều trang đã gọi TuviPaywall.fillPriceSlots().
  async function fillPriceSlots(root) {
    await _ensurePrices();
    if (window.ToolPrices) await window.ToolPrices.fillSlots(root);
  }

  // Tự nạp tool-prices.js nếu trang chưa có. CỐ Ý làm ở đây thay vì đi thêm
  // thẻ <script> vào 40+ trang: thêm tay thì sẽ sót, mà sót ở trang nào là
  // trang đó mất giá.
  function _ensurePrices() {
    if (window.ToolPrices) return Promise.resolve();
    return new Promise((resolve) => {
      let el = document.getElementById('_tvmb_prices_js');
      if (!el) {
        el = document.createElement('script');
        el.id = '_tvmb_prices_js';
        el.src = '/tool-prices.js?v=13';
        document.head.appendChild(el);
      }
      el.addEventListener('load', () => resolve());
      el.addEventListener('error', () => resolve()); // nạp hỏng → coi như chưa biết giá
    });
  }

  /** Giá của một product bất kỳ (không phụ thuộc _cfg). null = chưa biết. */
  async function _priceOf(product) {
    await _ensurePrices();
    if (window.ToolPrices) await window.ToolPrices.load();
    return window.ToolPrices ? window.ToolPrices.get(product) : null;
  }

  // Chưa đọc được bảng giá. CỐ Ý không chạy tiếp bằng một con số phỏng đoán:
  // thà bảo người ta thử lại còn hơn trừ Lượng ở mức họ chưa từng thấy.
  function _priceUnknown() {
    _open(
      ('<div class="tpw-hd"><div class="tpw-hd-t">' + T('js.paywall.chua-doc-duoc-bang-gia', '⊙ Chưa đọc được bảng giá') + '</div><div class="tpw-hd-s">' + T('js.paywall.chua-tru-luong-nao-cua-ban-ls92', 'Chưa trừ Lượng nào của bạn') + '</div></div>') +
      ('<div class="tpw-center"><div class="tpw-msg">' + T('js.paywall.ket-noi-toi-may-chu-gia', 'Kết nối tới máy chủ giá đang trục trặc. Bạn thử lại sau giây lát nhé — chúng tôi không chạy công cụ khi chưa hiện được giá chính xác.') + '</div></div>') +
      ('<div class="tpw-ft"><button class="tpw-btn cancel" onclick="TuviPaywall._close()">' + T('js.shellui.dong', 'Đóng') + '</button></div>')
    );
  }

  // Hết trần đời XEM TRƯỚC (`preview.free_runs`, lib/billing/anon-preview.ts).
  // CHỈ giải thích + dẫn thẳng vào mở khoá trả phí — TUYỆT ĐỐI không hứa thêm
  // lượt free nào từ việc đăng nhập/đăng ký: trần này khoá theo CHUNG một
  // `pKey` (anon_id hoặc user_id), đăng nhập không tự sinh thêm suất nào ở
  // policy hiện tại. Nơi gọi PHẢI tự lọc: chỉ gọi khi `reason` từ response
  // API là key_cap/ip_cap/global_cap (chắc chắn hết quota) — lỗi hệ thống
  // thật (disabled/error) phải im lặng, giữ đúng ô giữ chỗ cũ (xem luật
  // "Hỏng thì IM" ở `_runFreePreview`, app-luan-giai.html).
  function _previewCapCta(scrollTo) {
    _close();
    const el = scrollTo && document.getElementById(scrollTo);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function previewCapReached(opts) {
    opts = opts || {};
    const scrollTo = opts.scrollTo || 'lgUnlock';
    _open(
      ('<div class="tpw-hd"><div class="tpw-hd-t">' + T('js.paywall.da-dung-het-luot-xem-truoc', '⊙ Đã dùng hết lượt xem trước miễn phí') + '</div></div>') +
      ('<div class="tpw-center"><div class="tpw-msg">' + T('js.paywall.ban-da-dung-het-so-luot', 'Bạn đã dùng hết số lượt xem trước miễn phí cho lá số này. Mở bản luận đầy đủ để đọc trọn, không giới hạn số lần xem lại.') + '</div></div>') +
      ('<div class="tpw-ft"><button class="tpw-btn cancel" onclick="TuviPaywall._close()">' + T('js.shellui.de-sau', 'Để sau') + '</button>') +
      '<button class="tpw-btn ok" onclick="TuviPaywall._previewCapCta(\'' + scrollTo + ('\')">' + T('js.paywall.xem-cach-mo-khoa', 'Xem cách mở khoá →') + '</button></div>')
    );
  }

  // ── Overlay helper ────────────────────────────────────────────
  let _ov = null;
  // Esc đóng — độc lập với click-ra-ngoài đã có, cùng luật CLAUDE.md "mọi
  // overlay chặn đường phải có đường thoát KHÔNG PHỤ THUỘC vị trí". Mọi
  // hộp dựng qua `_open()` đều là lời TỪ CHỐI có nút Đóng/Để sau riêng — Esc
  // chỉ thêm một đường thoát nữa, không đường nào trong số đó là bắt buộc
  // hoàn tất (không có giao dịch đang treo giữa chừng).
  function _ovEsc(e) { if (e.key === 'Escape') _close(); }
  function _open(inner) {
    _close();
    _closeLock();  // không bày hai kiểu "chưa mở được" cùng lúc
    _css();
    _ov = document.createElement('div');
    _ov.className = 'tpw-overlay';
    _ov.innerHTML = '<div class="tpw-box">' + inner + '</div>';
    _ov.addEventListener('click', e => { if (e.target === _ov) _close(); });
    document.body.appendChild(_ov);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', _ovEsc);
  }
  function _close() {
    if (_ov) { _ov.remove(); _ov = null; }
    document.body.style.overflow = '';
    document.removeEventListener('keydown', _ovEsc);
  }

  // ── W3: dòng "còn bao nhiêu · tốn bao nhiêu" ngay dưới nút ────────────
  //
  // Bám vào các ô giá `[data-tvp-price]` VỐN ĐÃ nằm trong nút chạy tool, nên
  // không phải rải markup vào 42 trang, và chỗ gắn đúng ngay nơi mắt người
  // dùng đang nhìn ở giây trước khi bấm.
  //
  // CHỈ bám vào <button>. Ô giá nằm trong LINK CHÉO ("Xem Tuổi Vợ Chồng (15
  // lượng) →" trỏ sang trang khác) mà cũng treo số dư thì vừa nhiễu vừa nói về
  // một hành động không sắp xảy ra.
  const _hintAnchors = {};   // product → nút chạy tool đó trên trang này

  function mountCostHints(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-tvp-price]').forEach((slot) => {
      const product = slot.getAttribute('data-tvp-price');
      if (!product) return;
      const btn = slot.closest('button');
      if (!btn || btn.hasAttribute('data-tvp-nohint') || !btn.parentNode) return;
      _hintAnchors[product] = btn;
      if (!btn._tpwHint || !btn._tpwHint.isConnected) {
        const el = document.createElement('div');
        el.className = 'tpw-hint';
        el.style.display = 'none';
        btn._tpwHint = el;
        btn.insertAdjacentElement('afterend', el);
      }
    });
    return refreshCostHints();
  }

  /** Vẽ lại mọi dòng gợi ý theo số dư hiện tại. Gọi được bất cứ lúc nào. */
  async function refreshCostHints() {
    const products = Object.keys(_hintAnchors);
    if (!products.length) return;
    let balance = null;
    try { balance = await getBalance(); } catch (e) { balance = null; }
    for (const p of products) {
      const btn  = _hintAnchors[p];
      const hint = btn && btn._tpwHint;
      if (!hint || !hint.isConnected) continue;
      let cost = null;
      try { cost = await _priceOf(p); } catch (e) { cost = null; }
      // Đọc hụt giá → KHÔNG hiện gì. Cùng luật fail-closed với _priceUnknown:
      // một ô trống thì người ta chờ, một con số đoán thì người ta tin.
      if (cost == null) { hint.style.display = 'none'; hint.innerHTML = ''; continue; }
      hint.style.display = '';
      if (balance == null) {
        hint.className = 'tpw-hint';
        // Tiền là giá CHÍNH với khách (Henry 2026-09-20; USD từ W5) — cùng `_vndFirst` của lockPreview.
        hint.innerHTML = T('js.paywall.thao-tac-nay-ton', 'Thao tác này tốn ') + _vndFirst(cost, _money(cost)) + ' · ' +
          ('<a onclick="TuviPaywall._login()">' + T('js.paywall.dang-nhap', 'đăng nhập') + '</a> ' + T('js.paywall.de-xem-so-du', 'để xem số dư'));
      } else if (balance < cost) {
        hint.className = 'tpw-hint low';
        hint.innerHTML = T('js.paywall.ban-con', 'Bạn còn <b>') + balance + T('js.paywall.luong-thao-tac-nay-ton', ' Lượng</b> · thao tác này tốn <b>') + cost +
          T('js.paywall.thieu', '</b> — thiếu ') + (cost - balance) + ', ' +
          '<a href="' + H('/topup.html') + '" onclick="' + _topupClick('hint', cost - balance) + ('">' + T('js.paywall.nap-them', 'nạp thêm →') + '</a>');
      } else {
        hint.className = 'tpw-hint';
        hint.innerHTML = T('js.paywall.ban-con', 'Bạn còn <b>') + balance + T('js.paywall.luong-thao-tac-nay-ton', ' Lượng</b> · thao tác này tốn <b>') + cost + '</b>';
      }
    }
  }

  function _login() {
    if (window.showAuthModal) window.showAuthModal(() => refreshCostHints());
    else if (window.Auth?.require) window.Auth.require(() => refreshCostHints());
  }

  // `window.refreshNavCredits` là tín hiệu "số dư vừa đổi" dùng chung cả site
  // (auth.js gọi sau khi đăng nhập, paywall gọi sau khi trừ). Nối vào đó là có
  // MỘT điểm duy nhất, khỏi rải lời gọi refresh khắp nơi rồi sót chỗ.
  //
  // Dùng accessor chứ không gán đè: thứ tự nạp script giữa các trang KHÔNG
  // giống nhau (có trang auth.js đứng sau paywall) — gán đè thì trang đó mất
  // hook mà không có gì báo.
  let _hooked = false;
  function _hookBalanceRefresh() {
    if (_hooked) return;
    _hooked = true;
    let inner = window.refreshNavCredits;
    try {
      Object.defineProperty(window, 'refreshNavCredits', {
        configurable: true,
        get() {
          return function () {
            try { if (typeof inner === 'function') inner.apply(this, arguments); } catch (e) {}
            refreshCostHints().catch(() => {});
          };
        },
        set(fn) { inner = fn; },
      });
    } catch (e) { /* trình duyệt chặn → vẫn còn lượt refresh theo mốc thời gian */ }
  }

  // ── W2: khoá MỀM tại chỗ, thay hộp thoại chặn màn hình ────────────────
  //
  // Cùng một sự từ chối, hai cảm giác khác hẳn: modal phủ kín màn hình là
  // "cửa đóng"; mấy dòng chữ mờ ngay chỗ kết quả sắp hiện là "sắp lấy được rồi".
  //
  // ⚠️ KHÔNG phát không gì cả — mấy thanh mờ là CHỮ GIẢ, tool vẫn chưa chạy.
  // "Tính thử miễn phí" thật là việc khác (W1 trong backlog), tốn công gấp mấy
  // lần và phải đụng từng tool một.
  //
  // Không tìm được chỗ neo → trả false, nơi gọi rơi về modal như cũ. Đây là
  // lý do không trang nào trong 42 trang gãy vì thay đổi này.
  let _lockEl = null;
  function _closeLock() { if (_lockEl) { _lockEl.remove(); _lockEl = null; } }

  // `offsetParent === null` là cách rẻ nhất để biết một phần tử ĐANG bị một tổ
  // tiên nào đó giấu (`display:none`) — khác "cuộn khỏi màn hình", trường hợp
  // đó vẫn có offsetParent nên không bị loại oan (đã có `scrollIntoView` lo).
  // Cần kiểm vì nhiều tool (chan-dung-vo-chong, chan-dung-tien-kiep,
  // duyen-no-tien-kiep, nguoi-khac, day-con…) chỉ khai `data-tvp-price` trên
  // NÚT trong `#birthPanel` — panel đó bị ẩn ngay khi có kết quả xem trước, nên
  // neo cũ (`_hintAnchors`) trỏ vào một nút đã giấu. Không kiểm là tấm khoá mềm
  // dựng ĐÚNG DOM nhưng KHÔNG AI THẤY — bấm "Mở khoá" xong tường biến mất mà
  // không có gì thay thế, y hệt như nút không phản hồi.
  function _visible(el) { return !!(el && el.offsetParent !== null); }

  function _softLock(inner) {
    const declaredEl = document.querySelector('[data-tvp-lock]');
    const declared = declaredEl && _visible(declaredEl) ? declaredEl : null;
    const btn = _hintAnchors[(_cfg && _cfg.product) || ''] || null;
    const afterEl = btn && (btn._tpwHint && btn._tpwHint.isConnected ? btn._tpwHint : btn);
    const after = afterEl && afterEl.parentNode && _visible(afterEl) ? afterEl : null;
    if (!declared && !after) return false;
    _css();
    _closeLock();
    _lockEl = document.createElement('div');
    _lockEl.className = 'tpw-lock';
    _lockEl.innerHTML =
      '<div class="tpw-lock-blur" aria-hidden="true">' +
        '<i style="width:96%"></i><i style="width:88%"></i><i style="width:93%"></i>' +
        '<i style="width:70%"></i><i style="width:91%"></i><i style="width:58%"></i>' +
      '</div>' +
      '<div class="tpw-lock-veil">' + inner + '</div>';
    if (declared) declared.appendChild(_lockEl);
    else after.insertAdjacentElement('afterend', _lockEl);
    try { _lockEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    return true;
  }

  // ── W1: tường "ĐÃ tính thử" ──────────────────────────────────────────
  //
  // Khác `_softLock` ở đúng một điểm, và điểm đó là cả W1: `_softLock` là lời
  // TỪ CHỐI (thiếu Lượng / chạm trần) nên mấy thanh mờ sau nó chỉ là chữ giả
  // cho có. Ở đây người dùng CHƯA bị từ chối gì — tool đã chạy thật, phần cấu
  // trúc đã bày ra trên màn hình, và tấm khoá này chỉ đứng trên phần CHỮ.
  //
  // Vì thế nó liệt kê ĐÚNG TÊN những khối đang khoá (`items`) thay vì mấy vạch
  // mờ vô nghĩa: người ta thấy chính xác cái gì còn ở sau tường.
  //
  // Fail-closed y như mọi đường khác: đọc hụt bảng giá → KHÔNG dựng tường, báo
  // "chưa đọc được giá". Dựng một cái tường ghi giá đoán còn tệ hơn không dựng.
  /**
   * B1 — ĐƯỜNG MỜI ngay trên tấm tường, chèn SAU khi tường đã dựng.
   *
   * 🔑 VÌ SAO ĐẶT Ở ĐÂY chứ không ở cuối trang: đây là khoảnh khắc DUY NHẤT
   * người ta đang nhìn thẳng vào danh sách những thứ mình chưa được đọc, nêu
   * đích danh. Vòng tò mò đang mở to nhất thì lời mời mới có sức.
   *
   * 🔑 VÌ SAO KHÔNG DỰNG CƠ CHẾ THƯỞNG MỚI: đo trên prod, thưởng mời (15 Lượng)
   * ĐÃ BẰNG ĐÚNG giá tool này (15) ⇒ **mời 1 người = đúng 1 lượt**. Phần thưởng
   * vốn đã đủ; cái thiếu là không ai biết, và nó chưa bao giờ xuất hiện đúng
   * lúc người ta thèm. Thêm một loại voucher nữa chỉ là dựng lại thứ đã có.
   *
   * ⚠️ CÂU CHỮ PHẢI ĐÚNG SỰ THẬT: thưởng chỉ về khi người được mời **ĐĂNG KÝ**,
   * không phải khi bấm gửi link. CẤM viết "mời 1 người → mở NGAY" — đó là hứa
   * hụt, và hứa hụt ở đúng bậc cuối phễu là chỗ đắt nhất để mất niềm tin.
   *
   * KHÔNG hiện gì khi: chưa đăng nhập (không có mã) · thưởng = 0 · đã chạm trần
   * mời trong 30 ngày · **hoặc số dư đã đủ trả** (còn tiền thì để người ta mua,
   * chen lời mời vào đó chỉ làm chậm một lượt đã bán được).
   */
  // `from`: 'lock' = tường tính thử (`lockPreview`) · 'thieu' = tường TỪ CHỐI
  // ("Còn thiếu N Lượng"). Tách nguồn vì hai chỗ hỏng theo hai kiểu khác nhau —
  // gộp lại thì lúc `invite_shown` ra số cũng không biết tường nào đang chạy.
  async function _inviteRow(veil, product, cost, balance, from) {
    try {
      if (!veil || !document.body.contains(veil)) return;
      if (balance == null || (cost > 0 && balance >= cost)) return;

      const s = window.Auth && window.Auth.getSession && window.Auth.getSession();
      const tk = (s && s.access_token) || null;
      if (!tk) return;

      const r = await fetch('/api/payment?action=my-referral&tool=' + encodeURIComponent(product), {
        headers: { Authorization: 'Bearer ' + tk },
      });
      const d = await r.json();
      if (!d || !d.code) return;
      // Tường có thể đã bị gỡ trong lúc chờ mạng (người dùng bấm mở, hoặc quay
      // về form) — chèn vào một node mồ côi là hiện một thẻ trôi nổi.
      if (!document.body.contains(veil)) return;

      const reward = Number(d.rewardPerInvite) || 0;
      const capLeft = Math.max(0, (Number(d.cap) || 0) - (Number(d.rewardedRecent) || 0));
      if (reward <= 0 || capLeft <= 0) return;

      const need = Math.max(0, cost - balance);
      const invites = Math.ceil(need / reward);
      // Cần nhiều lượt hơn trần còn lại thì KHÔNG hứa — nói con số không với tới
      // được cũng là một kiểu hứa hụt.
      if (invites > capLeft) return;

      const url = window.location.origin + H('/app/' + product) +
        '?ref=' + encodeURIComponent(d.code) +
        '&utm_source=invite&utm_medium=referral&utm_campaign=' + encodeURIComponent(product);

      const box = document.createElement('div');
      box.className = 'tpw-inv';
      box.innerHTML =
        ('<div class="tpw-inv-d">' + T('js.paywall.chua-muon-nap-moi', 'Chưa muốn nạp? <b>Mời') + ' ') + invites + T('js.paywall.nguoi', ' người</b> — ') +
          T('js.paywall.ban-ay-dang-ky-la-ban', 'bạn ấy <b>đăng ký</b> là bạn được <b>+') + invites * reward + T('js.paywall.luong', ' Lượng</b>, ') +
          T('js.paywall.vua-du-mo-dung-ban-nay', 'vừa đủ mở đúng bản này.</div>') +
        '<div class="tpw-inv-row">' +
          '<input class="tpw-inv-in" readonly value="' + _esc(url) + '">' +
          ('<button class="tpw-inv-b" type="button">' + T('js.paywall.chep-link-moi-555v', 'Chép link mời') + '</button>') +
        '</div>';
      veil.appendChild(box);

      try {
        if (window.Track) window.Track.event('invite_shown', { tool_id: product, meta: { from: from || 'lock', invites: invites } });
      } catch (e) { /* đo hỏng không được chặn gì */ }

      const inp = box.querySelector('.tpw-inv-in');
      box.querySelector('.tpw-inv-b').addEventListener('click', function (e) {
        const b = e.currentTarget;
        const done = function () {
          b.textContent = T('js.shellui.da-chep', 'Đã chép ✓');
          setTimeout(function () { b.textContent = T('js.paywall.chep-link-moi-555v', 'Chép link mời'); }, 1600);
        };
        try { inp.select(); } catch (e2) { /* ignore */ }
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(done, function () {
            try { document.execCommand('copy'); done(); } catch (e3) { /* ignore */ }
          });
        } else {
          try { document.execCommand('copy'); done(); } catch (e3) { /* ignore */ }
        }
        try {
          if (window.Track) window.Track.event('cta_click', { tool_id: product, meta: { from: 'lock_invite' } });
        } catch (e4) { /* ignore */ }
      });
    } catch (e) {
      // Lời mời hỏng KHÔNG được kéo theo tấm tường — tường là đường bán hàng.
    }
  }

  async function lockPreview(o) {
    const host = o && o.host;
    if (!host) return false;
    _css();
    _closeLock();

    const product = (_cfg && _cfg.product) || '';
    let cost = null;
    try { cost = await _priceOf(product); } catch (e) { cost = null; }
    if (cost == null) { _priceUnknown(); return false; }
    let balance = null;
    try { balance = await getBalance(); } catch (e) { balance = null; }
    // VNĐ lên làm giá CHÍNH (Henry, 2026-09-20), Lượng lùi thành chú thích
    // phụ trong ngoặc — xem `_vndFirst`. `vndLabel` tự trả '' khi chưa đọc
    // được `credit_packages` — khi đó rơi về "N Lượng" một mình, không bịa số.
    const vndLbl = _money(cost);

    let money;
    if (balance == null) {
      // Khách CHƯA đăng nhập: bấm nút là trả tiền và đọc luôn (guest checkout,
      // xem `requireCredits` — tự mở một phiên ẩn danh, KHÔNG đăng ký, KHÔNG
      // quà chào mừng vì chưa phải tài khoản thật). Đường lùi "Đăng nhập" dành
      // riêng cho ai ĐÃ có tài khoản/số dư từ trước — thiếu link này thì họ bị
      // đẩy vào một phiên ẩn danh MỚI (0 Lượng) thay vì số dư thật đang có.
      // 🔴 PHẢI NÓI GIÁ ở đây (hard paywall 2026-09-06). Bản cũ chỉ viết "bấm
      // mở là trả tiền và đọc ngay" — với khách đã đăng nhập thì nhánh dưới có
      // con số, còn khách VÔ DANH (đúng nhóm đến từ quảng cáo, và nay là nhóm
      // gặp tường ĐÔNG NHẤT vì hard paywall chặn mọi người) thì bị mời "trả
      // tiền" mà không biết bao nhiêu. Giá đọc từ `tool_pricing` như mọi chỗ
      // khác; đọc hụt thì hàm này đã dừng từ trên (`_priceUnknown`), nên tới
      // được đây là chắc chắn có số thật, không phải số đoán.
      // Khách vô danh trả bằng QR nạp lẻ (`_qrAmountFor`, đơn giá bậc vào cửa)
      // chứ không theo đơn giá gói của `vndLabel` — nói ĐÚNG số tiền sẽ chuyển,
      // nếu không trang hứa ~95.000đ rồi QR đòi 109.000đ. Chưa quy đổi được thì
      // rơi về câu cũ, không bịa số.
      const qrVnd = _qrAmountFor(cost);
      // Giữ "N Lượng" (giá THẬT của lượt này) làm số chính — số tiền QR đứng
      // TIẾP THEO, không thay thế nó, vì QR quy đổi theo bậc nạp lẻ nên luôn
      // ≥ giá gói và không phải con số khách cần nhớ khi so giá.
      money = T('js.paywall.mo-day-du-ton', 'Mở đầy đủ tốn ') + _vndFirst(cost, vndLbl) +
        (qrVnd != null
          ? (' <span class="tpw-sub">' + T('js.paywall.chuyen-khoan', '(chuyển khoản') + ' ') + qrVnd.toLocaleString('vi-VN') + T('js.paywall.d', 'đ)</span>')
          : '') + T('js.paywall.bam-mo-la-tra-tien-va', ' · bấm mở là trả tiền và đọc ngay, ') +
        (T('js.paywall.khong-can-dang-ky-truoc', 'không cần đăng ký trước.') + ' <a onclick="TuviPaywall._login()">' + T('js.paywall.da-co-tai-khoan-dang-nhap', 'Đã có tài khoản? Đăng nhập') + '</a>');
    } else if (balance < cost) {
      // Bấm mở khoá giờ hiện QR tại chỗ cho phần THIẾU (`_insufficient`) —
      // nói đúng số tiền QR sẽ đòi, cùng lý do nhánh vô danh ở trên.
      const thieuQr = _qrAmountFor(cost - balance);
      money = T('js.paywall.ban-con', 'Bạn còn <b>') + balance + T('js.paywall.can', '</b> · cần ') + _vndFirst(cost, vndLbl) + T('js.paywall.thieu-8362', ' — thiếu ') + (cost - balance) +
        (thieuQr != null
          ? (' <span class="tpw-sub">' + T('js.paywall.chuyen-khoan', '(chuyển khoản') + ' ') + thieuQr.toLocaleString('vi-VN') + T('js.paywall.d-bam-mo-la-hien-ma', 'đ, bấm mở là hiện mã QR)</span>')
          : '') +
        ', <a href="' + H('/topup.html') + '" onclick="' + _topupClick('preview', cost - balance) + ('">' + T('js.paywall.hoac-mua-goi', 'hoặc mua gói →') + '</a>');
    } else {
      money = T('js.paywall.ban-con', 'Bạn còn <b>') + balance + T('js.paywall.luong-mo-day-du-ton', ' Lượng</b> · mở đầy đủ tốn ') + _vndFirst(cost, vndLbl);
    }

    // Chế độ bán bản luận giải: một câu giá duy nhất, không số dư/Lượng/QR.
    if (_sfReading() && vndLbl) {
      money = _sfT('Mở bản đầy đủ: ', 'Full reading: ') + '<b>' + vndLbl + '</b>' +
        _sfT(' · thanh toán một lần, đọc ngay và tải PDF.', ' · one-time payment, read it right away and download the PDF.');
    }

    const items = (o.items || []).map((t) => '<li>' + _esc(t) + '</li>').join('');

    _lockEl = document.createElement('div');
    _lockEl.className = 'tpw-lock tpw-prev';
    _lockEl.innerHTML =
      '<div class="tpw-lock-blur" aria-hidden="true">' +
        '<i style="width:96%"></i><i style="width:88%"></i><i style="width:93%"></i>' +
        '<i style="width:70%"></i><i style="width:91%"></i><i style="width:58%"></i>' +
      '</div>' +
      '<div class="tpw-lock-veil">' +
        '<div class="tpw-lock-t">' + _esc(o.title || T('js.paywall.ban-luan-day-du', 'Bản luận đầy đủ')) + '</div>' +
        (items ? '<ul class="tpw-prev-list">' + items + '</ul>' : '') +
        '<div class="tpw-lock-s">' + money + '</div>' +
        '<button class="tpw-btn topup" type="button">' + _esc(o.cta || T('js.paywall.mo-ban-day-du', 'Mở bản đầy đủ')) + '</button>' +
      '</div>';
    host.appendChild(_lockEl);

    // Đo lượt tường HIỆN — bậc trước cả "bấm mở" của phễu. Thiếu dòng này thì
    // không tính được tỉ lệ tường-hiện → bấm-mở (0 chỗ nào bắn preview_shown
    // trước khi có dòng này, dù type đã nằm sẵn trong allowlist api/track).
    try { if (window.Track) window.Track.event('preview_shown', { tool_id: product, meta: { from: 'wall' } }); } catch (e) { /* đo hỏng không được chặn hiện tường */ }

    // Nút dùng listener chứ không phải chuỗi onclick: nó phải giữ được closure
    // `onUnlock` của trang. Đường trả tiền vẫn là `requireCredits` như cũ —
    // W1 KHÔNG mở thêm đường nào để lấy phần chữ.
    const slug = typeof o.slug === 'function' ? o.slug() : o.slug || '';
    const runUnlock = function () { return o.onUnlock(); };
    const btn = _lockEl.querySelector('button.tpw-btn');
    if (btn) {
      btn.addEventListener('click', function () {
        // D1 — bậc "bấm mở" của phễu theo tool. Đặt Ở ĐÂY chứ không ở từng
        // trang: mọi tool dựng tường qua hàm này là tự có bậc đó, không phải
        // nhớ rải thêm một lời gọi mỗi lần thêm tool.
        try {
          if (window.Track) window.Track.event('unlock_click', { tool_id: product, meta: { cost: cost } });
        } catch (e) { /* đo hỏng không được chặn lượt mua */ }
        _setBtnLoading(btn, true);
        requireCredits(slug, runUnlock).finally(function () { _setBtnLoading(btn, false); });
      });
    }

    // Vừa quay về từ một lượt nạp Lượng THÀNH CÔNG cho đúng sản phẩm này (xem
    // `resumeIfPending`) → tự chạy tiếp, khách không phải bấm "Mở bản đầy đủ"
    // lần thứ hai. Đặt SAU khi đã wire nút — nếu resume thất bại (đoán hụt,
    // hết hạn) thì tường vẫn đứng nguyên, bấm tay vẫn hoạt động bình thường.
    resumeIfPending(slug, runUnlock);

    // B1 — chèn SAU khi tường đã dựng và KHÔNG `await`: lời mời phải là phần
    // cộng thêm, không được đứng chắn giữa người dùng và tấm tường. Mạng chậm
    // hay `my-referral` hỏng thì tường vẫn hiện đủ và đúng như cũ.
    void _inviteRow(_lockEl.querySelector('.tpw-lock-veil'), product, cost, balance, 'lock');
    return true;
  }

  // ── Khoá theo TỪNG PHẦN — dùng cho tool nhiều mục (luận giải/bát tự/xem
  // tuổi): mỗi phần free đã tính sẵn thường CÒN kèm một đoạn luận riêng do AI
  // viết, nhưng đoạn đó nằm ẩn sau ĐÚNG MỘT banner mở khoá ở đầu trang. Cuộn
  // qua khỏi banner là quên mất có phần trả tiền — người dùng chỉ còn thấy nút
  // "Hỏi trợ lý" (rail, miễn phí) cạnh đó nên bấm nhầm sang đó.
  //
  // `sectionLockHtml` trả một khối NHỎ (một dòng, cỡ ngang nút `.ask` cạnh nó)
  // để nhét vào MỖI phần đang khoá — không phải một bức tường như `lockPreview`.
  // Mặc định `display:none`: trang tự biết lúc nào phần đó ĐÃ khoá (sau khi
  // gọi API kiểm tra quyền truy cập) rồi mới bật hiện, tránh loé chữ "chưa mở"
  // rồi biến mất ngay nếu hoá ra đã có cache.
  // `o.part` (số) → khoá-mini này mở ĐÚNG MỘT phần, không phải cả tool. Giá
  // hiện ra đọc `credits_per_part` (qua `data-tvp-price-part`) thay vì
  // `credits` (`data-tvp-price`) — hai thuộc tính khác nhau, ToolPrices.fillSlots
  // tự phân biệt. `wireSectionLocks` đọc lại `data-tpw-part` để biết gọi
  // `onUnlock` cho phần nào; KHÔNG có `o.part` thì hành vi y hệt trước đây
  // (mở cả tool), mọi tool đơn-phần đang dùng chung không đổi gì.
  function sectionLockHtml(o) {
    o = o || {};
    const id = o.id ? ' id="' + _esc(o.id) + '"' : '';
    const part = o.part != null ? ' data-tpw-part="' + Number(o.part) + '"' : '';
    const label = o.label || T('js.paywall.luan-sau-phan-nay', 'Luận sâu phần này');
    const cta = o.cta || T('js.paywall.mo-ban-day-du', 'Mở bản đầy đủ');
    const product = _esc(o.product || (_cfg && _cfg.product) || '');
    const priceAttr = o.part != null ? 'data-tvp-price-part' : 'data-tvp-price';
    return '<div class="tpw-seclock"' + id + part + ' data-tpw-seclock role="button" tabindex="0">' +
      '<span class="tpw-seclock-i" aria-hidden="true">✦</span>' +
      '<span class="tpw-seclock-t">' + _esc(label) + '</span>' +
      '<span class="tpw-seclock-p">' + _esc(cta) +
        (product ? ' · <span ' + priceAttr + '="' + product + ('">…</span> ' + T('js.paywall.luong-4tai', 'Lượng')) : '') + ' →</span>' +
    '</div>';
  }

  // Đo lượt khoá-mini THỰC SỰ HIỆN RA cho người dùng — khác `unlock_click`
  // (bấm). CSS mặc định `.tpw-seclock{display:none}`, trang tự bật bằng
  // `el.style.display='flex'` khi biết chắc phần đó chưa mở (`_paintSecLocks`
  // ở luan-giai, tương tự ở các trang khác) — nên "đã dựng trong DOM" KHÔNG
  // chứng minh "đã hiện"; phải đọc computed style. `MutationObserver` bắt cả
  // lượt bật SAU (đổi ngày sinh → renderLuan tính lại, `innerHTML` thay mới)
  // mà không cần trang nào gọi tay. Đếm 1 lần/phần tử qua `seen` — sửa ngày
  // sinh dựng lại DOM thì các phần tử CŨ (đã tính) tự rụng khỏi WeakSet, phần
  // tử MỚI được quét lại từ đầu, đúng ý "hiện lại thì tính lại lượt hiện".
  //
  // ⚠️ `_paintSecLocks(true)` (tool nhiều phần, vd Chu Trình Cuộc Đời) bật
  // display CẢ 11 phần trong MỘT vòng lặp đồng bộ — không debounce thì mỗi
  // phần tử bắn RIÊNG một preview_shown, biến MỘT lượt tường-hiện thành 11
  // (đo được: 764 event / 47 người ở 48h đầu chạy ads). Gộp mọi phần tử mới
  // lộ ra trong CÙNG một tick thành đúng MỘT event, giữ số lượng thật ở
  // `meta.count` để không mất thông tin.
  function _watchSecShown(root) {
    const seen = new WeakSet();
    let pending = 0, flushTimer = null;
    const flush = () => {
      flushTimer = null;
      if (pending <= 0) return;
      const n = pending; pending = 0;
      try {
        if (window.Track) window.Track.event('preview_shown', { tool_id: (_cfg && _cfg.product) || '', meta: { from: 'section', count: n } });
      } catch (e) { /* đo hỏng không được chặn hiện tường */ }
    };
    const scan = () => {
      root.querySelectorAll('[data-tpw-seclock]').forEach((el) => {
        if (seen.has(el) || getComputedStyle(el).display === 'none') return;
        seen.add(el);
        pending++;
      });
      if (pending > 0 && !flushTimer) flushTimer = setTimeout(flush, 0);
    };
    scan();
    new MutationObserver(scan).observe(root, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
  }

  // Gắn ĐÚNG MỘT listener uỷ quyền cho mọi `[data-tpw-seclock]` trong `root`,
  // kể cả phần chèn thêm SAU (ví dụ lúc mở khoá và render nốt các phần còn
  // lại) — không phải tìm-và-gắn-tay từng khối mỗi lần `innerHTML` đổi.
  // Gọi lại nhiều lần an toàn (trang có thể tính lại toàn bộ kết quả khi sửa
  // ngày sinh) nhờ cờ `_tpwSecWired` neo vào chính `root`.
  // `onUnlock(part)` — `part` là số của khối vừa bấm nếu nó khai `o.part` lúc
  // dựng (`sectionLockHtml`), hoặc `undefined` (mở cả tool, hành vi CŨ giữ
  // nguyên) nếu không. Callback cũ khai `function(){...}` (0 tham số) không
  // bị ảnh hưởng — JS bỏ qua tham số thừa.
  function wireSectionLocks(root, onUnlock) {
    if (!root || root._tpwSecWired) return;
    root._tpwSecWired = true;
    _watchSecShown(root);
    const trigger = (e) => {
      const box = e.target.closest('[data-tpw-seclock]');
      if (!box || !root.contains(box)) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.type === 'keydown') e.preventDefault();
      const partAttr = box.getAttribute('data-tpw-part');
      const part = partAttr != null ? Number(partAttr) : undefined;
      // Cùng bậc "bấm mở" của phễu theo tool như `lockPreview` — chỉ khác
      // nguồn (`from:'section'`) để tách đếm được xem người ta bấm mở từ
      // banner đầu trang hay từ chính trong lòng một phần.
      try {
        if (window.Track) window.Track.event('unlock_click', { tool_id: (_cfg && _cfg.product) || '', meta: { from: 'section', part: part } });
      } catch (err) { /* đo hỏng không được chặn lượt mua */ }
      onUnlock(part);
    };
    root.addEventListener('click', trigger);
    root.addEventListener('keydown', trigger);
  }

  // Chuỗi onclick dùng chung cho mọi nút nạp — trước đây chép tay ở 2 chỗ và
  // đã lệch nhau (chỗ đóng modal, chỗ không).
  function _topupClick(from, need) {
    return "try{window.Track&&window.Track.event&&window.Track.event('topup_start'," +
      "{meta:{from:'" + from + "'" + (need != null ? ',need:' + need : '') + "}})}catch(e){};" +
      'TuviPaywall._close();TuviPaywall._closeLock()';
  }

  // ── QR chuyển khoản TẠI CHỖ cho khách vô danh ────────────────────
  // Henry (2026-09-07): "user anonymous thì click unlock pop-up thanh toán
  // hiện lên luôn ... quét xong unlock chạy luôn, ko dẫn đi đâu nữa. User
  // signin thì trừ lượng rồi chạy (như hiện tại)". Cùng payOS/VietQR đã dùng
  // ở topup.html (`action=create-bank`/`check-bank`), chỉ khác chỗ hiện: một
  // modal dựng bằng JS ngay trên trang tool thay vì điều hướng sang trang
  // riêng. Sau khi `check-bank` báo `paid`, gọi lại CHÍNH `requireCredits`
  // (đệ quy) — số dư lúc đó đã đủ nên nó tự trừ + chạy `callback`, không cần
  // chép lại logic trừ tiền ở đây.
  function _isAnonymous() {
    return !!(window.Auth && window.Auth.isAnonymous && window.Auth.isAnonymous());
  }

  // Quà đăng ký — nguồn thật là `app_config['credits.signup_bonus_variants']`
  // qua `/api/payment?action=signup-bonus` (cùng nguồn trang /topup.html), KHÔNG
  // chép số. Chỉ nói với khách CHƯA có tài khoản thật (`is_anonymous`); đọc hụt
  // thì im lặng, không hứa con số có thể sai.
  let _signupBonus = null, _signupBonusAsked = false;
  function _askSignupBonus() {
    if (_signupBonusAsked) return;
    _signupBonusAsked = true;
    fetch('/api/payment?action=signup-bonus', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (d && Number(d.bonus) > 0) _signupBonus = Number(d.bonus); })
      .catch((e) => { console.error('[paywall] signup-bonus', e); });
  }
  function _signupLine() {
    if (!_isAnonymous()) return '';
    _askSignupBonus();
    if (!(_signupBonus > 0)) return '';
    return '<div class="tpw-signup" style="font-size:12px;color:#7C6942;margin-top:8px">' +
      T('js.paywall.dang-ky-tang', 'Đăng ký tài khoản được tặng ') + _signupBonus + T('js.paywall.dang-ky-tang-luong', ' Lượng.') + '</div>';
  }
  if (typeof window !== 'undefined') setTimeout(function () { if (_isAnonymous()) _askSignupBonus(); }, 1500);

  let _qrTimer = null, _qrOrderCode = null, _qrLastFocus = null;

  function _qrEl() {
    let el = document.getElementById('tpw-qr-backdrop');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'tpw-qr-backdrop';
    el.className = 'tpw-qr-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    // Pha 1b (vá phễu 2026-09) — `#tpw-qr-apps` (deep link mở app ngân hàng)
    // đứng TRƯỚC `#tpw-qr-box` (ảnh QR): khách mobile rời trang trung vị 48
    // giây sau khi thấy QR — trên CHÍNH điện thoại đang xem thì không tự quét
    // được mã của mình, phải bấm deep link hoặc chép tay. Đặt thao tác làm
    // được lên đầu, QR (chỉ hữu ích cho ai xem trên máy khác) xuống dưới.
    // Trên desktop vô hại: `BankDeepLink.render` tự ẩn `#tpw-qr-apps`
    // (`isLikelyPhone()`=false) nên thứ tự DOM không đổi gì hiển thị.
    el.innerHTML =
      '<div class="tpw-qr-modal">' +
        ('<button class="tpw-qr-close" type="button" aria-label="' + T('js.shellui.dong', 'Đóng') + '">✕</button>') +
        ('<div class="tpw-qr-title">' + T('js.paywall.chuyen-khoan-ngan-hang', 'Chuyển Khoản Ngân Hàng') + '</div>') +
        '<div class="tpw-qr-credits" id="tpw-qr-credits"></div>' +
        '<div class="tpw-qr-amount" id="tpw-qr-amount"></div>' +
        '<div id="tpw-momo" hidden></div>' +
        '<div id="tpw-qr-apps" hidden></div>' +
        '<div class="tpw-qr-box" id="tpw-qr-box"></div>' +
        '<div class="tpw-qr-info" id="tpw-qr-info"></div>' +
        '<div class="tpw-qr-copyrow" id="tpw-qr-copyrow"></div>' +
        ('<div class="tpw-qr-hint">' + T('js.paywall.mo-app-ngan-hang-quet-qr', 'Mở app ngân hàng → Quét QR hoặc chuyển khoản thủ công<br>')) +
          ('<span class="tpw-qr-warn">' + T('js.paywall.chuyen-dung-so-tien-o-tren', '⚠ Chuyển ĐÚNG số tiền ở trên (không hơn, không kém) vào đúng số TK — nội dung CK ghi gì cũng được, hệ thống tự nhận theo số TK') + '</span><br>') +
          T('js.paywall.chuyen-xong-quay-lai-tab-nay', 'Chuyển xong, quay lại tab này — hệ thống tự nhận diện và chạy tiếp trong vài giây, không cần bấm gì thêm.</div>') +
        '<div class="tpw-qr-countdown" id="tpw-qr-countdown"></div>' +
        '<div class="tpw-qr-status" id="tpw-qr-status"></div>' +
        ('<button class="tpw-qr-btn" type="button" id="tpw-qr-manual">' + T('js.paywall.toi-da-chuyen-khoan-3482', 'Tôi đã chuyển khoản') + '</button>') +
      '</div>';
    document.body.appendChild(el);
    el.querySelector('.tpw-qr-close').addEventListener('click', _closeQr);
    // Nút dưới cùng đổi Ý NGHĨA khi hết giờ (`_qrExpired`, đặt bởi vòng đếm
    // ngược trong `_openBankQr`) — cùng MỘT nút, tránh nhét thêm một nút thứ
    // hai luôn hiện mà 99% thời gian không làm gì.
    el.querySelector('#tpw-qr-manual').addEventListener('click', () => {
      if (_qrExpired) { _reopenExpiredQr(); return; }
      _qrPoll(true);
    });
    el.addEventListener('click', (e) => { if (e.target === el) _closeQr(); });
    return el;
  }

  function _qrStatus(text, spin) {
    const el = document.getElementById('tpw-qr-status');
    if (el) el.innerHTML = (spin ? '<span class="tpw-spin" aria-hidden="true"></span>' : '') + '<span>' + _esc(text) + '</span>';
  }

  function _qrEscHandler(e) { if (e.key === 'Escape') _closeQr(); }
  function _qrVisHandler() { if (document.visibilityState === 'visible' && _qrOrderCode) _qrPoll(false); }

  // Chỉ bắn `qr_close` khi ĐANG còn `_qrOrderCode` (đơn còn treo, chưa ai xác
  // nhận `paid`) — nhánh thành công trong `_qrPoll` đã tự xoá `_qrOrderCode`
  // (= null) TRƯỚC khi gọi `_closeQr()` nên tự loại trừ, không cần tham số
  // riêng phân biệt. Gộp cả lượt MUA THÀNH CÔNG vào `qr_close` thì bậc này
  // đọc thành "bỏ dở" oan — đúng cái D1 cần tránh.
  function _closeQr() {
    clearInterval(_qrTimer); _qrTimer = null;
    if (_qrOrderCode) {
      try { if (window.Track) window.Track.event('qr_close', { tool_id: (_cfg && _cfg.product) || '' }); } catch (e) { /* đo hỏng không được chặn đóng modal */ }
    }
    _qrOrderCode = null;
    const el = document.getElementById('tpw-qr-backdrop');
    if (el) el.classList.remove('show');
    document.removeEventListener('keydown', _qrEscHandler);
    document.removeEventListener('visibilitychange', _qrVisHandler);
    if (_qrLastFocus && _qrLastFocus.focus) _qrLastFocus.focus();
  }

  // ── Lưới an toàn soft-nav ──────────────────────────────────────────
  // `shell-soft-nav.js` bắn `document.dispatchEvent(new CustomEvent('tvmb:
  // softnav', …))` sau MỖI lượt chuyển trang KHÔNG reload (xem
  // docs/luat/spa-nav.md) — trang không nạp `shell-soft-nav.js` (topup.html,
  // mọi trang ngoài `/app/*`) không bao giờ bắn sự kiện này, nên listener
  // này chỉ là lưới an toàn THÊM VÀO, không đổi hành vi ở những trang đó.
  //
  // Vì sao cần: `_qrTimer`/`_qrPoll` là interval CHỜ THANH TOÁN — không có
  // gì tự huỷ nó khi người dùng rời trang bằng soft-nav (DOM/JS context
  // KHÔNG bị destroy như reload thật, khác giả định "trang chỉ rời đi bằng
  // reload" mà toàn bộ file này được viết theo). Interval sống sót gọi tiếp
  // `_qrPoll` trên trang MỚI; nếu server báo `paid` đúng lúc đó, nó chạy
  // `requireCredits(slug, callback)` với `slug`/`callback` CỦA TRANG CŨ —
  // đúng họ rủi ro đã loại trừ toàn bộ nhóm dùng `tuvi-paywall.js` khỏi
  // `SOFT_PAGES` (`docs/luat/spa-nav.md`). Dừng poll NGAY khi rời trang,
  // TÁI DÙNG đúng `_closeQr()` (đường huỷ khi khách tự bấm đóng/Esc) — không
  // viết đường huỷ thứ hai lệch nhau.
  document.addEventListener('tvmb:softnav', function () {
    if (_qrOrderCode) _closeQr();
  });

  let _qrResumeSlug = null, _qrResumeCallback = null, _qrResumeAmount = null, _qrExpired = false;
  // Số Lượng lượt này THẬT SỰ cần — để modal nói rõ vì sao số tiền QR (đơn giá
  // nạp lẻ) cao hơn giá tool (đơn giá gói). `null` khi mở QR từ đường khác.
  let _qrNeed = null;

  /** Ghi "13:45" (mm:ss) vào #tpw-qr-countdown, hoặc chuỗi hết hạn khi hết giờ. */
  function _paintQrCountdown(secLeft) {
    const el = document.getElementById('tpw-qr-countdown');
    if (!el) return;
    if (secLeft <= 0) { el.innerHTML = T('js.paywall.ma-da-het-han-bam-nut', '<b>Mã đã hết hạn</b> — bấm nút bên dưới để tạo mã mới.'); return; }
    const m = Math.floor(secLeft / 60), s = secLeft % 60;
    el.textContent = T('js.paywall.ma-het-han-sau', 'Mã hết hạn sau ') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  /** Hết giờ chờ (15 phút): khoá lượt hỏi cũ, đổi nút thành lối tạo mã MỚI —
   *  không tự ý tạo lại (mỗi lần tạo là một lượt gọi payOS thật). */
  function _qrExpire() {
    _qrExpired = true;
    _paintQrCountdown(0);
    _qrStatus('', false);
    const btn = document.getElementById('tpw-qr-manual');
    if (btn) btn.textContent = T('js.paywall.tao-ma-moi', 'Tạo mã mới →');
  }

  function _reopenExpiredQr() {
    if (_qrResumeAmount == null) return;
    _openBankQr(_qrResumeAmount, _qrResumeSlug, _qrResumeCallback);
  }

  /** Hai nút chép nhanh (số TK / số tiền) — KHÔNG thay cho deep link (đã tự
   *  copy số TK trước khi mở app, `bank-deeplink.js`): đây là lối cho khách
   *  xem trên máy khác/không cài app ngân hàng nào trong danh sách. */
  function _wireQrCopyButtons(accountNumber, amountVND) {
    const host = document.getElementById('tpw-qr-copyrow');
    if (!host) return;
    host.innerHTML =
      '<button class="tpw-qr-copybtn" type="button" data-copy="' + _esc(accountNumber) + ('" data-label="' + T('js.paywall.chep-so-tk', 'Chép số TK') + '" data-field="account">' + T('js.paywall.chep-so-tk', 'Chép số TK') + '</button>') +
      '<button class="tpw-qr-copybtn" type="button" data-copy="' + _esc(String(amountVND)) + ('" data-label="' + T('js.paywall.chep-so-tien', 'Chép số tiền') + '" data-field="amount">' + T('js.paywall.chep-so-tien', 'Chép số tiền') + '</button>');
    host.querySelectorAll('.tpw-qr-copybtn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-copy'), label = btn.getAttribute('data-label'), field = btn.getAttribute('data-field');
        const done = () => {
          btn.textContent = T('js.shellui.da-chep', 'Đã chép ✓');
          setTimeout(() => { btn.textContent = label; }, 1400);
        };
        const fallback = () => { try { document.execCommand('copy'); } catch (e) { /* ignore */ } done(); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fallback);
        } else fallback();
        try { if (window.Track) window.Track.event('qr_copy', { tool_id: (_cfg && _cfg.product) || '', meta: { field: field } }); } catch (e) { /* đo hỏng không được chặn chép */ }
      });
    });
  }

  async function _qrPoll(manual) {
    if (!_qrOrderCode) return;
    try {
      const r = await fetch('/api/payment?action=check-bank&orderCode=' + _qrOrderCode);
      const d = await r.json();
      if (d.paid) {
        // Khoá NGAY, trước bất kỳ `await` nào khác — `_qrPoll` có thể bị gọi
        // TRÙNG từ hai nguồn độc lập (setInterval 3s + visibilitychange khi
        // quay lại tab) trong đúng khoảng chờ 1200ms bên dưới, lúc `_qrOrderCode`
        // vẫn còn giá trị cũ (chỉ bị `_closeQr()` xoá SAU khi hết chờ). Không
        // khoá thì CẢ HAI lượt gọi đều thấy `paid:true` và cùng gọi
        // `requireCredits(slug, callback)` — lượt đầu trừ Lượng chạy tool
        // xong, lượt SAU đọc lại số dư qua một request riêng (không cùng
        // transaction với lượt trừ) nên đọc hụt, kết luận "thiếu Lượng" và tự
        // mở MỘT QR MỚI không ai yêu cầu. Bắt được trên prod: đơn 87 Lượng/
        // 50.000đ nổi lên 1,4 giây sau khi đơn 100 Lượng vừa trừ thành công
        // cho `day-con` (Henry báo 2026-09-08). Dòng dưới cho lượt gọi trùng
        // thấy `_qrOrderCode` đã rỗng và tự thoát ở `if (!_qrOrderCode) return`
        // đầu hàm.
        if (!_qrOrderCode) return;
        _qrOrderCode = null;
        clearInterval(_qrTimer); _qrTimer = null;
        // Xoá dòng đếm ngược — thành công thì không còn "hết hạn sau…" nào cả.
        const cdEl = document.getElementById('tpw-qr-countdown');
        if (cdEl) cdEl.textContent = '';
        _qrStatus(T('js.paywall.thanh-toan-thanh-cong-dang-tiep', 'Thanh toán thành công! Đang tiếp tục…'), false);
        const slug = _qrResumeSlug, callback = _qrResumeCallback;
        setTimeout(() => {
          _closeQr();
          window.refreshNavCredits && window.refreshNavCredits();
          _banner(_sfReading() ? _sfT('✓ Đã thanh toán', '✓ Payment received') : (T('js.paywall.nap-thanh-cong', '✓ Nạp thành công ') + d.credits + T('js.shellui.luong-mo12', ' Lượng')));
          requireCredits(slug, callback);
          // Khách vô danh vừa trả tiền thật — đúng lúc động lực giữ Lượng cao
          // nhất, và cũng là lúc hoá đơn (lib/email/invoice.ts) ÂM THẦM không
          // gửi được vì auth.users.email rỗng. Mời lưu tài khoản NGAY, không
          // đợi khách tự mở menu nav mới thấy dòng nhắc nhỏ.
          if (_isAnonymous() && window.showClaimModal) {
            setTimeout(() => window.showClaimModal(), 1800);
          }
        }, 1200);
      } else if (manual) {
        _qrStatus(T('js.paywall.chua-ghi-nhan-cho-them-vai', 'Chưa ghi nhận. Chờ thêm vài giây…'), false);
      }
    } catch (e) { if (manual) _qrStatus(T('js.paywall.loi-kiem-tra-thu-lai', 'Lỗi kiểm tra. Thử lại.'), false); }
  }

  /**
   * Quy đổi số Lượng còn thiếu → VNĐ cần nạp qua QR, ĐỒNG BỘ (không chờ
   * mạng) để `_insufficient` quyết được ngay có mở modal QR hay rơi về tường
   * `/topup.html` cũ. `null` khi chưa đọc được `credit_packages` hoặc không
   * có số tiền nào trong tầm nạp tuỳ chọn của `create-bank`
   * (50.000đ–5.000.000đ) đủ trả — cả hai đều KHÔNG được đoán bừa, cùng luật
   * CLAUDE.md.
   *
   * 🔑 Dò NHỊ PHÂN số tiền nhỏ nhất mà `ToolPrices.quoteCustomVnd()` — CÙNG
   * công thức `quoteCustomVnd()` server dùng thật ở `create-bank` — trả về
   * đủ `needCredits`. KHÔNG suy ngược từ `vndPerCredit()` (đơn giá HIỂN THỊ,
   * bậc gói thứ hai): đơn giá đó rẻ hơn bậc "vào cửa" mà server áp cho các
   * khoản nạp lẻ dưới giá gói nhỏ nhất — trả đúng số tiền suy ngược kiểu đó
   * vẫn cấp THIẾU Lượng, hiện ra thành QR nổ lần hai ngay sau khi "thanh
   * toán thành công" (2026-09-08, Henry báo trên Chu Trình Cuộc Đời).
   * `quoteCustomVnd(k)` không giảm khi `k` tăng nên dò nhị phân an toàn.
   */
  function _qrAmountFor(needCredits) {
    // W5: QR chuyển khoản là rail VNĐ — chỉ dùng khi server xác nhận cờ
    // `billing.vnd_rails_enabled` đang BẬT (`_vndRails === true`). Chưa biết /
    // tắt ⇒ `null` ⇒ mọi đường rơi về tường `/topup.html` (PayPal USD). Đây là
    // hướng an toàn: ẩn nhầm vẫn còn PayPal, hiện nhầm là đòi khách ngoại VNĐ.
    if (_vndRails !== true) return null;
    if (!window.ToolPrices || !window.ToolPrices.quoteCustomVnd) return null;
    const creditsAt = (thousandVnd) => window.ToolPrices.quoteCustomVnd(thousandVnd * 1000);
    let loK = 50, hiK = 5000; // đơn vị nghìn đồng — khớp trần create-bank
    const hi = creditsAt(hiK);
    if (hi == null) return null;     // chưa đọc được credit_packages
    if (hi < needCredits) return null; // ngay cả trần 5tr cũng không đủ
    if (creditsAt(loK) >= needCredits) return loK * 1000;
    // `floor` — KHÔNG đổi sang `ceil`: khi `hiK - loK === 1` thì
    // `ceil((loK+hiK)/2) === hiK`, nhánh true gán `hiK = hiK` (đứng yên) và
    // vòng lặp KHÔNG BAO GIỜ thoát (đã tự vấp lúc viết hàm này, xem thân
    // hàm test trước khi commit). `floor` luôn cho `midK < hiK` nên mỗi
    // vòng chắc chắn thu hẹp `[loK,hiK]`.
    while (loK < hiK) {
      const midK = Math.floor((loK + hiK) / 2);
      if (creditsAt(midK) >= needCredits) hiK = midK; else loK = midK + 1;
    }
    return hiK * 1000;
  }

  /**
   * Số USD ô "nạp số tiền tự chọn" của /topup.html sẽ điền sẵn cho `needCredits`
   * — CÙNG thuật toán `prefillCustomFor` (nhánh USD) bên đó: đơn giá bậc vào
   * cửa, làm tròn LÊN cent, dò lên tới khi `quoteCustomUsd` đủ, kẹp [2, 200].
   * 🔑 VÌ SAO: `_money()` quy theo đơn giá gói bậc hai (giá NIÊM YẾT, luật W5)
   * nên rẻ hơn số khách thật sự trả khi nạp lẻ — tường ghi "còn thiếu ~$9.27"
   * rồi trang nạp điền $10.32 (QC 16/12/2026). `null` = chưa đọc được gói /
   * ngoài khoảng ô nhận ⇒ nơi gọi giữ nhãn cũ, không bịa số.
   */
  function _usdTopupFor(needCredits) {
    const TP = window.ToolPrices;
    if (!TP || !TP.quoteCustomUsd || !(needCredits > 0)) return null;
    const MIN = 2, MAX = 200;
    const q = TP.quoteCustomUsd(MIN);
    if (!q || !q.usdPerCredit) return null;
    let amount = Math.ceil(needCredits * q.usdPerCredit * 100) / 100;
    for (let i = 0; i < 100 && TP.quoteCustomUsd(amount).credits < needCredits; i++) amount = Math.round(amount * 100 + 1) / 100;
    if (amount < MIN) amount = MIN;
    if (amount > MAX) return null;
    return amount;
  }

  // `/tools-shared/bank-deeplink.js` dùng CHUNG với topup.html (một nguồn cho
  // khối "mở app ngân hàng") nhưng trang tool không tự có sẵn thẻ <script> đó
  // như topup.html — tự nạp lười ở đây, chỉ 1 lần dù gọi `_openBankQr` nhiều lần.
  let _bdlLoading = null;
  function _loadBankDeepLink() {
    if (window.BankDeepLink) return Promise.resolve();
    if (_bdlLoading) return _bdlLoading;
    _bdlLoading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '/tools-shared/bank-deeplink.js?v=4';
      s.onload = () => resolve();
      // Fail-open: tải lỗi thì đơn giản không hiện khối deep link, QR vẫn dùng được.
      s.onerror = () => resolve();
      document.head.appendChild(s);
    });
    return _bdlLoading;
  }

  // ── MoMo — rail thanh toán THỨ HAI, độc lập với QR chuyển khoản ────────
  // `_momoAvailable`: null = chưa hỏi, true/false = đã biết trong PHIÊN này
  // (Henry bật MOMO_* env giữa chừng thì khách đang mở trang phải tải lại
  // mới thấy nút — chấp nhận được, MoMo chưa phải rail duy nhất).
  let _momoAvailable = null;
  // Cờ rail VNĐ (QR + MoMo) — hỏi `pay-methods` MỘT lần lúc nạp file, đọc đồng
  // bộ trong `_qrAmountFor`. Hỏi hụt ⇒ giữ `null` ⇒ coi như TẮT.
  let _vndRails = null;
  // Dòng "Chuyển khoản (qua QR ngân hàng)" chép TĨNH trong ô chi phí của ~23
  // trang tool (`.cb-pay`) — rail đang tắt mà vẫn hiện là hứa thứ không có
  // (QC 16/12/2026). Ẩn mặc định, chỉ hiện khi server xác nhận cờ BẬT — cùng
  // hướng an toàn với `_qrAmountFor`: ẩn nhầm còn PayPal, hiện nhầm là nói sai.
  try {
    const st = document.createElement('style');
    st.textContent = 'html:not(.tvpw-vnd-on) .cb-pay>span:has(>[data-icon="qr-code"]){display:none}';
    document.head.appendChild(st);
  } catch (e) { /* không có DOM */ }
  try {
    fetch('/api/payment?action=pay-methods', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        _vndRails = !!(d && d.bank);
        if (_vndRails) document.documentElement.classList.add('tvpw-vnd-on');
      })
      .catch(() => {});
  } catch (e) { /* không có fetch — để null (tắt) */ }
  function _checkMomoAvailable() {
    if (_momoAvailable !== null) return Promise.resolve(_momoAvailable);
    return fetch('/api/payment?action=momo-status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { _momoAvailable = !!d.available; return _momoAvailable; })
      .catch(() => false); // đọc hụt → coi như CHƯA có, không cache (thử lại lượt sau)
  }

  /** Tạo đơn MoMo cho đúng `amountVnd` rồi điều hướng sang trang MoMo dựng —
   *  cùng ý định `PENDING_KEY` đã ghi TRƯỚC khi modal QR mở (xem
   *  `requireCredits`) lo phần quay lại: `resumeIfPending` không phân biệt
   *  khách rời trang qua đường nào, chỉ cần ý định còn khớp + còn hạn. */
  async function _payWithMomo(amountVnd) {
    const btn = document.getElementById('tpw-momo-btn');
    const userId = window.Auth?.getUser()?.id || '';
    if (!userId) return;
    if (btn) { btn.disabled = true; btn.textContent = T('js.paywall.dang-mo-momo', 'Đang mở MoMo…'); }
    try {
      const r = await fetch('/api/payment?action=create-momo', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await _freshToken()) },
        body: JSON.stringify({ packageId: 'custom', userId, customAmountVnd: amountVnd }),
      });
      const d = await r.json();
      if (!r.ok || !d.payUrl) throw new Error(d.error || T('js.paywall.khong-tao-duoc-don-momo', 'Không tạo được đơn MoMo'));
      try { if (window.Track) window.Track.event('qr_deeplink_click', { tool_id: (_cfg && _cfg.product) || '', meta: { bank: 'momo' } }); } catch (e) { /* đo hỏng không được chặn thanh toán */ }
      location.href = d.payUrl;
    } catch (e) {
      console.error('[tuvi-paywall] create-momo', e);
      if (btn) { btn.disabled = false; btn.textContent = T('js.paywall.thanh-toan-nhanh-qua-momo', 'Thanh toán nhanh qua MoMo →'); }
      _qrStatus(T('js.paywall.khong-mo-duoc-momo-thu-lai', 'Không mở được MoMo — thử lại hoặc dùng cách bên dưới.'), false);
    }
  }

  /** Mở modal QR cho đúng `amountVnd` (đã quy đổi bởi `_qrAmountFor`), gắn với
   *  lượt mở khoá đang chờ (`slug`/`callback`). */
  async function _openBankQr(amountVnd, slug, callback) {
    const userId = window.Auth?.getUser()?.id || '';
    if (!userId) return;

    _qrResumeSlug = slug; _qrResumeCallback = callback; _qrResumeAmount = amountVnd;
    const el = _qrEl();
    document.getElementById('tpw-qr-box').textContent = T('js.paywall.dang-tai-qr', 'Đang tải QR…');
    document.getElementById('tpw-qr-apps').hidden = true;
    document.getElementById('tpw-qr-info').innerHTML = '';
    document.getElementById('tpw-qr-copyrow').innerHTML = '';
    document.getElementById('tpw-qr-amount').textContent = '';
    document.getElementById('tpw-qr-credits').textContent = '';
    document.getElementById('tpw-qr-countdown').textContent = '';
    document.getElementById('tpw-qr-manual').textContent = T('js.paywall.toi-da-chuyen-khoan-3482', 'Tôi đã chuyển khoản');
    _qrExpired = false;
    _qrStatus(T('js.paywall.dang-tao-ma-qr', 'Đang tạo mã QR…'), true);
    _qrOrderCode = null;
    _qrLastFocus = document.activeElement;
    el.classList.add('show');
    document.addEventListener('keydown', _qrEscHandler);
    document.addEventListener('visibilitychange', _qrVisHandler);

    try {
      const r = await fetch('/api/payment?action=create-bank', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await _freshToken()) },
        // `notifyChat`: server gửi kèm QR này vào Messenger/Zalo nếu tài khoản
        // gắn kênh chat (khách đến từ chat đọc trang trong trình duyệt của app
        // chat — lỡ đóng trang vẫn còn QR trong cuộc trò chuyện).
        body: JSON.stringify({ packageId: 'custom', userId, customAmountVnd: amountVnd, notifyChat: true }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || T('js.paywall.loi-tao-don', 'Lỗi tạo đơn'));
      _qrOrderCode = d.orderCode;

      // Khách thấy giá tool theo đơn giá GÓI (~500đ/Lượng) nhưng QR nạp lẻ theo
      // đơn giá bậc vào cửa (cao hơn) — nói thẳng ra thay vì để 95k thành 109k
      // không một lời giải thích (đóng vai khách bắt được 2026-09-25).
      const creditsEl = document.getElementById('tpw-qr-credits');
      if (_qrNeed != null && d.credits >= _qrNeed) {
        const du = d.credits - _qrNeed;
        creditsEl.innerHTML = d.credits + T('js.paywall.luong-luot-nay-dung', ' Lượng · lượt này dùng ') + _qrNeed + (du > 0 ? T('js.paywall.du', ', dư ') + du + T('js.paywall.giu-trong-vi', ' giữ trong ví') : '') +
          (T('js.paywall.nap-le-tinh-theo-don-gia', '<br><small>Nạp lẻ tính theo đơn giá lẻ —') + ' <a href="/topup.html">' + T('js.paywall.mua-goi', 'mua gói') + '</a> ' + T('js.paywall.thi-moi-luong-re-hon', 'thì mỗi Lượng rẻ hơn.</small>'));
      } else {
        creditsEl.textContent = d.credits + T('js.shellui.luong-mo12', ' Lượng');
      }
      document.getElementById('tpw-qr-amount').textContent =
        new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(d.amountVND);
      // Pha 0 — modal đã hiện số tiền THẬT, tách khỏi `unlock_click` (bấm nút
      // mở khoá) vì giữa hai bậc đó còn phụ thuộc `_qrAmountFor` đọc giá quy
      // đổi thành công; thiếu bậc này thì không phân biệt được "bấm mở nhưng
      // rơi về tường /topup.html cũ" khỏi "thấy QR rồi mới bỏ".
      try { if (window.Track) window.Track.event('qr_shown', { tool_id: (_cfg && _cfg.product) || '', meta: { amount_vnd: d.amountVND, credits: d.credits } }); } catch (e) { /* đo hỏng không được chặn hiện QR */ }

      // MoMo — chỉ hiện khi server xác nhận CÓ cấu hình (`_checkMomoAvailable`,
      // hỏi 1 lần/phiên). Đứng riêng khỏi lượt tạo đơn payOS ở trên: tạo đơn
      // MoMo chỉ khi khách THẬT SỰ bấm nút, tránh sinh dòng `momo_orders` bỏ
      // không mỗi lần mở modal.
      _checkMomoAvailable().then((avail) => {
        const momoEl = document.getElementById('tpw-momo');
        if (!momoEl) return;
        if (!avail) { momoEl.hidden = true; momoEl.innerHTML = ''; return; }
        momoEl.hidden = false;
        momoEl.innerHTML =
          ('<button type="button" class="tpw-momo-btn" id="tpw-momo-btn">' + T('js.paywall.thanh-toan-nhanh-qua-momo', 'Thanh toán nhanh qua MoMo →') + '</button>') +
          ('<div class="tpw-momo-hint">' + T('js.paywall.co-app-momo-hoac-the-da', 'Có app MoMo hoặc thẻ đã liên kết: mở app tự điền sẵn số tiền, chỉ cần xác nhận.') + '</div>');
        document.getElementById('tpw-momo-btn').addEventListener('click', () => _payWithMomo(amountVnd));
      });

      // Nội dung CK đến TỪ SERVER — cùng luật đã vá ở topup.html (một chuỗi
      // cho cả hai phía, không tự dựng lại ở client).
      const memo = d.description || ('TVMB' + _qrOrderCode);
      const qrUrl = 'https://api.vietqr.io/image/' + d.bin + '-' + d.accountNumber + '-compact2.jpg?amount=' + d.amountVND
        + '&addInfo=' + encodeURIComponent(memo) + '&accountName=' + encodeURIComponent(d.accountName || '');
      const qrBox = document.getElementById('tpw-qr-box');
      qrBox.textContent = '';
      const img = new Image();
      img.alt = T('js.paywall.ma-qr-chuyen-khoan', 'Mã QR chuyển khoản');
      img.onerror = () => {
        qrBox.innerHTML = '<a href="' + _esc(d.checkoutUrl || '#') + ('" target="_blank" rel="noopener" style="font-size:.8rem;color:#1455A4">' + T('js.paywall.mo-trang-thanh-toan', 'Mở trang thanh toán →') + '</a>');
      };
      img.src = qrUrl;
      qrBox.appendChild(img);
      _loadBankDeepLink().then(() => {
        const appsEl = document.getElementById('tpw-qr-apps');
        if (window.BankDeepLink) window.BankDeepLink.render(appsEl, d, memo);
        // `bdl:click` = module dùng chung (`bank-deeplink.js`) tự bắn khi
        // khách bấm mở app ngân hàng (đã copy sẵn số TK trước khi điều
        // hướng) — nghe ở ĐÂY vì chỉ trang tool mới có `_cfg.product` để gắn
        // vào event, module kia không biết tool nào đang gọi nó.
        // 🪤 `#tpw-qr-apps` là node TĨNH (`_qrEl()` cache lại, không dựng
        // mới mỗi lần mở QR) — thiếu cờ `bdlBound` thì mở QR lần hai trong
        // CÙNG phiên (ví dụ vừa đóng vừa mở lại để thử số tiền khác) gắn
        // thêm một listener chồng lên, bắn `qr_deeplink_click` HAI LẦN cho
        // một cú bấm.
        if (appsEl && !appsEl.dataset.bdlBound) {
          appsEl.dataset.bdlBound = '1';
          appsEl.addEventListener('bdl:click', (e) => {
            try { if (window.Track) window.Track.event('qr_deeplink_click', { tool_id: (_cfg && _cfg.product) || '', meta: { bank: (e.detail && e.detail.bank) || '' } }); } catch (e) { /* đo hỏng không được chặn mở app */ }
          });
        }
      });

      document.getElementById('tpw-qr-info').innerHTML =
        T('js.paywall.ngan-hang', '<b>Ngân hàng:</b> ') + _esc(d.bankName || (d.bin ? 'BIN ' + d.bin : '—')) + '<br>' +
        T('js.paywall.so-tk', '<b>Số TK:</b> ') + _esc(d.accountNumber || '—') + '<br>' +
        T('js.paywall.chu-tk', '<b>Chủ TK:</b> ') + _esc(d.accountName || '—') + '<br>' +
        (T('js.paywall.noi-dung-ck', '<b>Nội dung CK:</b>') + ' <span style="font-weight:700;color:#061A2E">') + _esc(memo) + '</span>';
      _wireQrCopyButtons(d.accountNumber || '', d.amountVND);

      _qrStatus(T('js.paywall.dang-cho-thanh-toan', 'Đang chờ thanh toán…'), false);
      // Pha 1b — đếm ngược THẬT (không phải urgency bịa): cùng đúng 15 phút
      // (300 lượt × 3s) mà lượt chờ `_qrPoll` vốn đã tự dừng, chỉ thêm phần
      // NGƯỜI DÙNG NHÌN THẤY được — trước đây hết giờ chỉ lặng lẽ đổi dòng
      // trạng thái, không ai biết mình còn bao lâu để chuyển khoản.
      const TOTAL_TICKS = 300;
      _paintQrCountdown(TOTAL_TICKS * 3);
      let cnt = 0;
      clearInterval(_qrTimer);
      _qrTimer = setInterval(() => {
        cnt++;
        _paintQrCountdown((TOTAL_TICKS - cnt) * 3);
        if (cnt > TOTAL_TICKS) { clearInterval(_qrTimer); _qrTimer = null; _qrExpire(); return; }
        _qrPoll(false);
      }, 3000);
    } catch (e) {
      _qrStatus(e.message || T('js.paywall.loi-tao-don', 'Lỗi tạo đơn'), false);
    }
  }

  // ── Insufficient ──────────────────────────────────────────────
  function _insufficient(cost, balance, slug, callback) {
    const need = cost - balance;
    // Ghi Ý ĐỊNH trước khi khách RỜI KHỎI luồng hiện tại — xem `resumeIfPending`.
    // TRƯỚC ĐÂY chỉ ghi ở nhánh tường `/topup.html` bên dưới, nhánh QR tại chỗ
    // (ngay dưới đây) return SỚM nên bỏ sót — khách vô danh bấm mở khoá, đi
    // sang app ngân hàng bằng deep link rồi quay lại: di động RẤT hay giải
    // phóng tab nền khi app kia (ngân hàng) ăn nhiều bộ nhớ, tab tải lại TRẮNG,
    // JS (form, `_qrOrderCode`, closure `callback`) mất sạch mà KHÔNG có gì để
    // tự nối lại — nạp Lượng xong "chạy ra blank". Ghi Ở ĐÂY, trước khi rẽ
    // nhánh, để `resumeIfPending` (không còn bắt buộc `?tpwResume=1`, xem nơi
    // định nghĩa) tự nối lại được dù rời trang qua ngả nào.
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({
        product: (_cfg && _cfg.product) || '',
        slug: slug || '',
        need, cost,
        returnUrl: location.href,
        ts: Date.now(),
      }));
    } catch (e) { /* sessionStorage đầy/bị chặn — vẫn hiện tường như cũ, chỉ mất phần tự-quay-lại */ }
    // Có `callback` (`requireCredits` là nơi DUY NHẤT gọi hàm này kèm
    // callback) → QR tại chỗ thay hẳn tường cũ, không rời trang. Trước
    // 2026-10-01 chỉ khách vô danh; khách đã đăng nhập (gồm mọi khách đến từ
    // Messenger/Zalo qua link handoff — tài khoản thật) bị đẩy sang
    // /topup.html, nạp xong mới quay về. `_qrAmountFor` trả `null` khi chưa đọc được giá quy đổi hoặc
    // số tiền ngoài tầm nạp tuỳ chọn (50k–5tr) — ca đó rơi tiếp xuống tường
    // `/topup.html` như cũ, không bịa số.
    if (callback) {
      const amountVnd = _qrAmountFor(need);
      if (amountVnd != null) { _qrNeed = need; _openBankQr(amountVnd, slug, callback); return; }
    }
    // VNĐ lên làm giá CHÍNH (Henry, 2026-09-20) — cùng luật với `lockPreview`,
    // xem `_vndFirst`. `vndLabel` tự trả '' khi chưa đọc được `credit_packages`,
    // khi đó rơi về "N Lượng" một mình, không bịa số.
    // Số tiền CÒN THIẾU là số khách sẽ trả ⇒ lấy đúng số /topup.html điền sẵn
    // (`_usdTopupFor`), không phải giá niêm yết; quy đổi hụt thì về nhãn cũ.
    const needTopup = _usdTopupFor(need);
    const needVndLbl = needTopup != null ? '$' + needTopup.toFixed(2) : _money(need);
    // Số VNĐ của `cost` (tổng giá tool) KHÔNG PHẢI của `need` (phần còn thiếu)
    // — dùng đúng nhãn ứng với số credits đang hiện ra cạnh nó, đừng chép
    // nhầm `needVndLbl` sang chỗ hiện `cost` (hai số khác nhau khi đã có sẵn
    // ít Lượng trong ví).
    const costVndLbl = _money(cost);
    if (_sfReading() && needVndLbl) {
      const payHtml =
        '<div class="tpw-lock-t">' + _sfT('Thanh toán để mở bản luận giải', 'Pay to unlock your reading') + ' · <b>' + needVndLbl + '</b></div>' +
        '<div class="tpw-lock-s">' + _sfT('Thanh toán một lần, bản luận giải mở ra ngay.', 'One-time payment — your reading opens right away.') + '</div>' +
        '<a class="tpw-btn topup" href="' + H('/topup.html') + '" onclick="' + _topupClick('paywall', need) + '">' + _sfT('Thanh toán →', 'Pay now →') + '</a>' +
        '<button class="tpw-lock-x" onclick="TuviPaywall._closeLock()">' + _sfT('Để sau', 'Not now') + '</button>';
      if (_softLock(payHtml)) { _dodoOffer(slug, callback); return; }
      _dodoOfferSoon(slug, callback);
      _open(
        '<div class="tpw-hd"><div class="tpw-hd-t">' + _sfT('Thanh toán để mở bản luận giải', 'Pay to unlock your reading') + '</div><div class="tpw-hd-s"><b>' + needVndLbl + '</b></div></div>' +
        '<div class="tpw-center"><div class="tpw-msg">' + _sfT('Thanh toán một lần, bản luận giải mở ra ngay.', 'One-time payment — your reading opens right away.') + '</div>' +
        '<a class="tpw-btn topup" href="' + H('/topup.html') + '" onclick="' + _topupClick('paywall', need) + '">' + _sfT('Thanh toán →', 'Pay now →') + '</a></div>' +
        '<div class="tpw-ft"><button class="tpw-btn cancel" onclick="TuviPaywall._close()">' + _sfT('Đóng', 'Close') + '</button></div>'
      );
      return;
    }
    const shown =
      _softLock(
        ('<div class="tpw-lock-t">' + T('js.paywall.con-thieu', '⊙ Còn thiếu') + ' ') + _vndFirst(need, needVndLbl) + '</div>' +
        ('<div class="tpw-lock-s">' + T('js.paywall.ban-con', 'Bạn còn <b>')) + balance + T('js.paywall.thao-tac-nay-ton-1zm6', '</b> · thao tác này tốn <b>') + cost + '</b>' +
        T('js.paywall.nap-them-la-mo-ra-ngay', '<br>Nạp thêm là mở ra ngay.</div>') + _signupLine() +
        '<a class="tpw-btn topup" href="' + H('/topup.html') + '" onclick="' + _topupClick('paywall', need) + ('">' + T('js.paywall.nap-luong', 'Nạp Lượng →') + '</a>') +
        ('<button class="tpw-lock-x" onclick="TuviPaywall._closeLock()">' + T('js.shellui.de-sau', 'Để sau') + '</button>')
      );
    if (shown) {
      refreshCostHints().catch(() => {});
      // B1 — lời mời phải có ở CẢ tấm tường TỪ CHỐI này, không riêng
      // `lockPreview`.
      //
      // 🔴 Thiếu chỗ này là vì sao `invite_shown` = 0 suốt từ lúc ship: người
      // hết Lượng gặp HAI tấm tường, mà lời mời chỉ nằm ở một. Đường
      // khoá-theo-phần (`wireSectionLocks` → `onUnlock` → `requireCredits` →
      // đây) KHÔNG bao giờ đi qua `lockPreview` — mà đó đúng là đường của
      // `luan-giai`, tool đắt nhất và cũng là chỗ người ta hay hết Lượng nhất.
      //
      // Ở đây `balance < cost` là ĐỊNH NGHĨA của tấm tường, nên điều kiện im
      // lặng "số dư đã đủ trả" tự thoả — không phải nới luật nào.
      void _inviteRow(
        _lockEl && _lockEl.querySelector('.tpw-lock-veil'),
        (_cfg && _cfg.product) || '',
        cost,
        balance,
        'thieu',
      );
      return;
    }
    _open(
      ('<div class="tpw-hd"><div class="tpw-hd-t">' + T('js.paywall.khong-du-luong', '⊙ Không đủ Lượng') + '</div><div class="tpw-hd-s">' + T('js.paywall.can-them', 'Cần thêm') + ' ') + _vndFirst(need, needVndLbl) + '</div></div>' +
      '<div class="tpw-center">' +
        ('<div class="tpw-msg">' + T('js.paywall.so-du', 'Số dư: <strong>')) + balance + T('js.paywall.luong-can', ' lượng</strong> · Cần: ') + _vndFirst(cost, costVndLbl) + '<br>' +
        ('<span style="font-size:12px;color:#999">' + T('js.paywall.nap-them-luong-de-tiep-tuc', 'Nạp thêm Lượng để tiếp tục.') + '</span></div>') + _signupLine() +
        '<a class="tpw-btn topup" href="' + H('/topup.html') + '" onclick="' + _topupClick('paywall', need) + ('">' + T('js.paywall.nap-luong', 'Nạp Lượng →') + '</a>') +
      '</div>' +
      ('<div class="tpw-ft"><button class="tpw-btn cancel" onclick="TuviPaywall._close()">' + T('js.shellui.dong', 'Đóng') + '</button></div>')
    );
  }

  // ── Banner ────────────────────────────────────────────────────
  // ── Spinner cho ĐÚNG nút vừa bấm (dùng ở lockPreview, nơi đã có sẵn `btn`) ──
  function _setBtnLoading(btn, on) {
    if (!btn) return;
    if (on) {
      if (btn.dataset.tpwLabel == null) btn.dataset.tpwLabel = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = '<span class="tpw-spin" aria-hidden="true"></span>' + btn.dataset.tpwLabel;
    } else {
      btn.classList.remove('loading');
      btn.disabled = false;
      if (btn.dataset.tpwLabel != null) { btn.innerHTML = btn.dataset.tpwLabel; delete btn.dataset.tpwLabel; }
    }
  }

  // ── Toast "đang xử lý" toàn cục cho requireCredits() ──────────────────
  // requireCredits tự ĐỆ QUY (mở phiên ẩn danh xong gọi lại chính nó) nên
  // đếm LƯỢT thay vì bật/tắt thẳng true/false — tắt sớm ở lượt trong sẽ giật
  // mất spinner của lượt ngoài đang còn chờ.
  var _busyEl = null, _busyDepth = 0;
  function _busy(on) {
    _busyDepth += on ? 1 : -1;
    if (_busyDepth < 0) _busyDepth = 0;
    if (_busyDepth > 0) {
      if (_busyEl) return;
      _busyEl = document.createElement('div');
      _busyEl.className = 'tpw-busy';
      _busyEl.innerHTML = ('<span class="tpw-spin" aria-hidden="true"></span><span>' + T('js.paywall.dang-xu-ly', 'Đang xử lý…') + '</span>');
      document.body.appendChild(_busyEl);
    } else if (_busyEl) {
      _busyEl.remove();
      _busyEl = null;
    }
  }

  function _banner(msg) {
    const o = document.getElementById('_tpw_banner');
    if (o) o.remove();
    const el = document.createElement('div');
    el.id = '_tpw_banner'; el.className = 'tpw-banner'; el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; }, 2500);
    setTimeout(() => el.remove(), 3100);
  }

  // ── Popup hoàn Lượng khi tool hỏng SAU khi đã trả tiền ──────────────────
  // Henry 2026-09-09 (khách test thật gặp đúng ca này): trả tiền xong tool
  // hỏng mà không ai báo là đã hoàn hay chưa. `data` là JSON trả về từ MỘT
  // route tool đã đi qua `refundIfSystemFailure` (lib/ops/refund.ts) — hàm
  // đó chỉ gắn `refunded:true` khi ĐÃ hoàn THẬT (không phải shadow/chạm trần
  // ngày), nên chỉ cần soát đúng cờ này, không tự suy diễn thêm ở đây.
  function showRefundNotice(data) {
    if (!data || data.refunded !== true) return;
    const old = document.getElementById('tpw-refund-modal');
    if (old) old.remove();
    const isAnon = !!data.isAnonymous;
    const credits = data.refundedCredits != null ? data.refundedCredits : '';
    const modal = document.createElement('div');
    modal.id = 'tpw-refund-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px';
    modal.innerHTML =
      '<div style="background:#fff;border-radius:14px;padding:28px;width:100%;max-width:380px;position:relative;box-shadow:0 20px 60px rgba(0,0,0,0.3)">' +
        '<button onclick="document.getElementById(\'tpw-refund-modal\').remove()" style="position:absolute;top:14px;right:14px;background:none;border:none;font-size:20px;cursor:pointer;color:#aaa;line-height:1">×</button>' +
        ('<div style="font-family:Georgia,serif;font-size:17px;font-weight:700;color:#061A2E;margin-bottom:8px">' + T('js.paywall.xin-loi-da-co-loi-xay', 'Xin lỗi, đã có lỗi xảy ra') + '</div>') +
        ('<p style="font-size:13px;color:#4a4a4a;line-height:1.6;margin-bottom:14px">' + T('js.paywall.luot-nay-chua-xu-ly-xong', 'Lượt này chưa xử lý xong được. Chúng tôi đã hoàn <b>')) + credits + T('js.paywall.luong-vao-vi-cua-ban', ' Lượng</b> vào ví của bạn') + (isAnon ? T('js.paywall.tam-thoi', ' tạm thời') : '') + T('js.paywall.ban-co-the-thu-lai-sau', ' — bạn có thể thử lại sau.</p>') +
        (isAnon
          ? ('<p style="font-size:12.5px;color:#7a705f;background:#FBF8F1;border:1px solid #EADFC8;border-radius:8px;padding:10px 12px;line-height:1.6;margin-bottom:14px">' + T('js.paywall.vi-hien-tai-la-vi-tam', 'Ví hiện tại là ví TẠM — Lượng vừa hoàn sẽ MẤT nếu bạn xoá trình duyệt hoặc đổi máy. Đăng ký tài khoản để giữ lại an toàn.') + '</p>') +
            ('<button onclick="document.getElementById(\'tpw-refund-modal\').remove();window.showClaimModal&&showClaimModal()" style="width:100%;padding:11px;background:#061A2E;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;margin-bottom:8px">' + T('js.paywall.dang-ky-de-giu-luong', 'Đăng ký để giữ Lượng') + '</button>') +
            ('<button onclick="document.getElementById(\'tpw-refund-modal\').remove()" style="width:100%;padding:10px;background:none;color:#888;border:none;font-size:13px;cursor:pointer;font-family:inherit">' + T('js.shellui.de-sau', 'Để sau') + '</button>')
          : ('<button onclick="document.getElementById(\'tpw-refund-modal\').remove()" style="width:100%;padding:11px;background:#061A2E;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit">' + T('js.paywall.da-hieu', 'Đã hiểu') + '</button>')) +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });
    if (window.refreshNavCredits) window.refreshNavCredits();
  }

  // ── Slug generator ────────────────────────────────────────────
  function generateToolSlug(product) {
    const uid = (window.Auth?.getUser()?.id || 'g').slice(0, 8);
    return product + '-' + uid + '-' + Date.now();
  }

  // ── MAIN: requireCredits ──────────────────────────────────────
  async function requireCredits(slug, callback) {
    _css();
    _closeLock();  // lượt bấm mới → gỡ tấm khoá mềm của lượt trước

    // 1. Login check — use window.Auth from auth.js
    if (!window.Auth?.isLoggedIn()) {
      // Guest checkout: thử mở một phiên ẨN DANH âm thầm trước — khách chỉ
      // muốn trả tiền đọc MỘT lần không nên bị chặn bởi màn hình đăng ký. Chưa
      // bật "Allow anonymous sign-ins" ở Supabase (hoặc lỗi mạng) thì hàm này
      // trả `false`, rơi thẳng về đường cũ bên dưới — không có gì để hỏng.
      const anon = window.Auth?.signInAnonymously ? await window.Auth.signInAnonymously() : false;
      if (anon) { await requireCredits(slug, callback); return; }
      if (window.showAuthModal) {
        window.showAuthModal(async () => { await requireCredits(slug, callback); });
      } else if (window.Auth?.require) {
        window.Auth.require(async () => { await requireCredits(slug, callback); });
      } else {
        alert(T('js.paywall.vui-long-dang-nhap-de-tiep', 'Vui lòng đăng nhập để tiếp tục.'));
      }
      return;
    }

    const userId  = window.Auth.getUser()?.id || '';
    const token   = await _freshToken();

    if (!token) {
      alert(T('js.paywall.phien-dang-nhap-het-han-vui', 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.'));
      window.Auth?.signOut?.();
      return;
    }

    // Toast "Đang xử lý…" TOÀN CỤC từ đây — đúng khoảng lặng im trước đây:
    // 2-4 lượt fetch (giá/kiểm quyền/số dư/trừ) không có gì báo, người dùng
    // tưởng bấm không ăn rồi thoát trang. Tắt lại NGAY TRƯỚC khi gọi callback
    // (không đợi finally) vì callback thường là lượt sinh AI 15-20s, trang đã
    // tự có khung chờ riêng cho đoạn đó — chồng thêm toast này là thừa.
    _busy(true);
    try {
      // 2. Giá — chưa biết thì DỪNG. Bỏ hộp thoại xác nhận rồi nên con số trên
      // nút là thứ cuối cùng người dùng đọc; chạy tiếp bằng một giá đoán là trừ
      // Lượng cho một mức họ chưa từng nhìn thấy.
      const { cost, titleVi } = await _price();
      if (cost == null) { _priceUnknown(); return; }

      // 3. Re-access check (same slug = already paid)
      if (slug) {
        try {
          const r = await fetch('/api/payment?action=check&slug=' + encodeURIComponent(slug) + '&userId=' + encodeURIComponent(userId));
          const d = await r.json();
          if (d.hasAccess) { _clearPending(); _busy(false); await callback(); return; }
        } catch(e) {}
      }

      // 4. Balance check
      let balance = 0;
      try {
        const r = await fetch('/api/payment?action=balance&userId=' + encodeURIComponent(userId),
          { headers: { Authorization: 'Bearer ' + (await _freshToken()) } });
        const d = await r.json();
        balance = d.balance ?? 0;
      } catch(e) {}

      if (balance < cost) { if (await _readingCheckout(slug, callback)) return; _insufficient(cost, balance, slug, callback); return; }

      // 5. Trừ → callback. KHÔNG hỏi xác nhận: giá đã ghi sẵn trên chính nút bấm
      // và trong danh sách công cụ (và cả hai nay đọc từ `tool_pricing`, xem
      // _fillPriceSlots) — hộp thoại chỉ lặp lại con số người dùng vừa đọc.
      // Hộp thoại DUY NHẤT còn giữ là lúc KHÔNG ĐỦ Lượng (_insufficient, ở trên)
      // và lúc chạm trần lượt tặng (_capReached) — hai ca người dùng cần biết vì
      // sao không chạy được và đi đâu để nạp.
      try {
        const res = await fetch('/api/payment?action=deduct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
          body: JSON.stringify({
            amount: cost,
            product: _cfg?.product || '',
            toolType: TOOL_TYPE[_cfg?.product] || ('use_' + (_cfg?.product || 'unknown')),
            slug: slug || '',
            description: titleVi,
          }),
        });
        const data = await res.json();

        if (data.success || data.alreadyPaid) {
          _clearPending();
          window.refreshNavCredits && window.refreshNavCredits();
          _banner(window.__SF && window.__SF.checkout ? _sfT('✓ Đã mở bản luận giải', '✓ Reading unlocked')
            : T('js.paywall.da-tru', '✓ Đã trừ ') + cost + T('js.paywall.luong-con-lai', ' lượng · Còn lại ') + (data.balance ?? (balance - cost)) + T('js.paywall.luong-m6fn', ' lượng'));
          _busy(false);
          await callback();
          return;
        }
        if (data.insufficientBalance) { if (await _readingCheckout(slug, callback)) return; _insufficient(cost, balance, slug, callback); return; }
        // Chạm trần lượt dùng thử miễn phí trong ngày (cầu dao ngân sách ảnh
        // free). KHÔNG phải lỗi và KHÔNG mất Lượng — server chặn trước khi trừ
        // — nên nói tử tế, đừng ném alert 'Lỗi:' làm người ta tưởng hỏng.
        if (data.capReached) { _capReached(data.message); return; }
        alert(T('js.paywall.loi', 'Lỗi: ') + (data.error || T('js.paywall.vui-long-thu-lai', 'Vui lòng thử lại.')));
      } catch(e) {
        alert(T('js.paywall.loi-ket-noi', 'Lỗi kết nối: ') + e.message);
      }
    } finally {
      _busy(false);
    }
  }

  // ── Lượt XEM LẠI miễn phí (2 tool chân dung cache theo lá số) ─────────
  //
  // Hai tool chân dung lưu kết quả theo LÁ SỐ: cùng ngày/tháng/năm + giờ sinh
  // + giới tính thì kết quả y hệt, nên lượt sau chỉ là đọc lại bản đã có,
  // KHÔNG tốn tiền model. Ai đã từng trả cho đúng lá số đó thì xem lại miễn
  // phí — hỏi server trước để khỏi hiện hộp thoại đòi tiền cho một lượt vốn
  // không mất gì.
  //
  // FAIL-CLOSED: mạng lỗi / chưa đăng nhập / server trả lạ → coi như PHẢI trả
  // tiền và đi đường paywall như cũ. Đoán nhầm sang "miễn phí" thì server cũng
  // chặn lại bằng 402, người dùng lãnh một lỗi khó hiểu — thà hỏi tiền rồi
  // server tự bỏ qua còn hơn.
  // Hỏi endpoint xem lượt này có phải XEM LẠI thứ user đã trả tiền không.
  // Tách phần "gửi query" ra khỏi phần "dựng query" vì tool nhận HAI lá số
  // (Duyên Nợ Tiền Kiếp) không mô tả được bằng một object `birth`.
  //
  // ── Token cho mọi lượt gọi có TIỀN ────────────────────────────────────
  // `getSession().access_token` là ẢNH CHỤP: nó trả cả token ĐÃ HẾT HẠN (access
  // token Supabase sống ~1 giờ) nên server 401 với đúng người đang đăng nhập —
  // ở file này 401 nghĩa là trừ tiền hụt, hoặc tệ hơn là tính tiền lần hai.
  // `Auth.getFreshToken()` kiểm hạn và tự xoay trước khi gửi.
  // Rơi về ảnh chụp nếu trình duyệt còn cache bản auth.js cũ (chưa có hàm này).
  async function _freshToken() {
    try {
      if (window.Auth?.getFreshToken) return (await window.Auth.getFreshToken()) || '';
    } catch (e) { /* ignore */ }
    return window.Auth?.getSession()?.access_token || '';
  }

  // FAIL-CLOSED ở mọi nhánh: mạng lỗi / chưa đăng nhập / server trả lạ → coi
  // như PHẢI TRẢ. Đoán nhầm thành "đã trả" là phát không hàng.
  async function _isFreeRerunQ(endpoint, query) {
    try {
      let token = await _freshToken();
      if (!token || !query) return false;
      const url = endpoint + '?action=cache-status&' + query;
      let r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      // 🔴 401 ở ĐÂY là ca đắt nhất của cả file: fail-closed đọc thành "chưa
      // trả" nên người đã mua bị TÍNH TIỀN LẦN HAI cho đúng thứ họ đang xem
      // lại. Token hết hạn không phải câu trả lời "chưa trả" — xoay rồi hỏi lại
      // một lượt trước khi chịu thua.
      if (r.status === 401 && window.Auth?.refresh) {
        const t2 = await window.Auth.refresh().catch(() => null);
        if (t2 && t2 !== token) {
          token = t2;
          r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
        }
      }
      if (!r.ok) return false;
      const d = await r.json();
      return !!(d && d.free);
    } catch (e) { return false; }
  }

  async function _isFreeRerun(endpoint, birth) {
    if (!birth) return false;
    const q =
      'd=' + (birth.day || 0) + '&m=' + (birth.month || 0) + '&y=' + (birth.year || 0) +
      '&h=' + (birth.hourBranch == null ? -1 : birth.hourBranch) +
      '&g=' + (birth.gender === 'nu' ? 'nu' : 'nam') +
      '&lunar=' + (birth.isLunar ? '1' : '0');
    return _isFreeRerunQ(endpoint, q);
  }

  /**
   * Như `requireCredits`, nhưng bỏ qua hộp thoại trừ Lượng khi lượt này là
   * XEM LẠI một lá số người dùng đã trả tiền từ trước.
   * `callback(freeRerun)` — cờ để trang biết mình đang đi đường miễn phí, và
   * quay lại đường trả phí nếu server vẫn đòi (402).
   */
  async function requireCreditsCached(endpoint, birth, slug, callback) {
    return _cachedFlow(_isFreeRerun(endpoint, birth), slug, callback,
      T('js.paywall.ban-da-tao-ket-qua-cho', '✓ Bạn đã tạo kết quả cho lá số này — mở lại, không trừ Lượng'));
  }

  /**
   * "Lượt này có miễn phí không" — dùng cho luồng W1, nơi trang phải BIẾT
   * TRƯỚC để quyết định dựng tường hay mở thẳng. Cùng một `_isFreeRerunQ` với
   * `requireCreditsCachedQuery`; mở ra thay vì để trang tự hỏi `cache-status`
   * là để hai bên không bao giờ trả lời khác nhau cho cùng một lá số.
   */
  async function isFreeRerun(endpoint, query) {
    return _isFreeRerunQ(endpoint, query);
  }

  /** Bản nhận QUERY tự dựng — cho tool có nhiều hơn một lá số. */
  async function requireCreditsCachedQuery(endpoint, query, slug, callback, banner) {
    return _cachedFlow(_isFreeRerunQ(endpoint, query), slug, callback,
      banner || T('js.paywall.ban-da-tao-ket-qua-cho-uv5g', '✓ Bạn đã tạo kết quả cho cặp lá số này — mở lại, không trừ Lượng'));
  }

  async function _cachedFlow(freeP, slug, callback, bannerText) {
    if (await freeP) {
      _css();
      _banner(bannerText);
      await callback(true);
      return;
    }
    return requireCredits(slug, function () { return callback(false); });
  }

  // Dùng lại đúng khung modal của _insufficient (tpw-*) — cùng cảm giác, không
  // đẻ thêm bộ class/CSS riêng cho một thông báo.
  function _capReached(msg) {
    const text = msg || T('js.paywall.hom-nay-so-luot-dung-thu', 'Hôm nay số lượt dùng thử miễn phí đã hết. Bạn quay lại vào ngày mai nhé.');
    const topup = '<a class="tpw-btn topup" href="' + H('/topup.html') + '" onclick="' + _topupClick('free_cap') + ('">' + T('js.paywall.nap-luong', 'Nạp Lượng →') + '</a>');
    if (_softLock(
      ('<div class="tpw-lock-t">' + T('js.paywall.het-luot-tang-hom-nay', '⊙ Hết lượt tặng hôm nay') + '</div>') +
      '<div class="tpw-lock-s">' + _esc(text) + T('js.paywall.chua-tru-luong-nao-cua-ban', '<br>Chưa trừ Lượng nào của bạn.</div>') +
      topup +
      ('<button class="tpw-lock-x" onclick="TuviPaywall._closeLock()">' + T('js.paywall.de-mai', 'Để mai') + '</button>')
    )) return;
    _open(
      ('<div class="tpw-hd"><div class="tpw-hd-t">' + T('js.paywall.het-luot-tang-hom-nay', '⊙ Hết lượt tặng hôm nay') + '</div><div class="tpw-hd-s">' + T('js.paywall.chua-tru-luong-nao-cua-ban-ls92', 'Chưa trừ Lượng nào của bạn') + '</div></div>') +
      '<div class="tpw-center">' +
        '<div class="tpw-msg">' + _esc(text) + '</div>' + topup +
      '</div>' +
      ('<div class="tpw-ft"><button class="tpw-btn cancel" onclick="TuviPaywall._close()">' + T('js.paywall.de-mai', 'Để mai') + '</button></div>')
    );
  }

  function _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Henry (2026-09-20): giá TIỀN lên làm CHÍNH ở mọi câu nói giá trong paywall,
  // Lượng chỉ còn là chú thích phụ trong ngoặc. Từ W5 (2026-11) tiền đó là USD
  // (`_money`) — tên hàm giữ nguyên cho đỡ đụng chỗ gọi. `vndLbl` rỗng (chưa
  // đọc được `credit_packages`) → rơi về "N Lượng" một mình, KHÔNG bịa số.
  function _vndFirst(credits, vndLbl) {
    if (_sfReading() && vndLbl) return '<b>' + vndLbl + '</b>';
    return vndLbl
      ? '<b>' + vndLbl + '</b> <span class="tpw-sub">(' + credits + T('js.paywall.luong-ln0i', ' Lượng)</span>')
      : '<b>' + credits + T('js.paywall.luong-uzlk', ' Lượng</b>');
  }

  // Nhãn tiền nói với khách = USD (`ToolPrices.usdLabel`). Gọi thẳng `usdLabel`
  // chứ không qua tên cũ `vndLabel`: trình duyệt còn giữ `tool-prices.js` bản
  // cũ thì `vndLabel` ra VNĐ — thà không hiện số tiền còn hơn lộ VNĐ.
  function _money(credits) {
    return window.ToolPrices && window.ToolPrices.usdLabel ? window.ToolPrices.usdLabel(credits) : '';
  }
  // Chế độ bán bản luận giải (public/storefront.js, app_config 'storefront.reading_mode'): khách chỉ thấy "trả $X một lần
  // cho bản luận giải này" — KHÔNG số dư, KHÔNG Lượng. Cờ tắt ⇒ mọi nhánh `_sfReading()` bên dưới không chạy, giao diện cũ.
  function _sfReading() { return !!(window.__SF && window.__SF.reading); }
  function _sfT(vi, en) { return window.__SF ? window.__SF.t(vi, en) : vi; }

  // ── Silent flow (cho chat: trừ ngầm, KHÔNG confirm modal) ─────
  async function _balanceFor(userId) {
    try {
      const r = await fetch('/api/payment?action=balance&userId=' + encodeURIComponent(userId),
        { headers: { Authorization: 'Bearer ' + (await _freshToken()) } });
      return (await r.json()).balance ?? 0;
    } catch (e) { return 0; }
  }

  // Lấy số dư hiện tại (null nếu chưa đăng nhập)
  async function getBalance() {
    if (!window.Auth?.isLoggedIn()) return null;
    return await _balanceFor(window.Auth.getUser()?.id || '');
  }

  // Gate trước khi gửi: kiểm tra đăng nhập + đủ Lượng (KHÔNG trừ, KHÔNG confirm).
  // reason: 'login' | 'insufficient'. Khi insufficient sẽ tự mở modal nạp.
  async function ensureCredits(opts) {
    opts = opts || {};
    const product = opts.product;
    const cost = opts.cost != null ? opts.cost : await _priceOf(product);
    if (cost == null) { _css(); _priceUnknown(); return { ok: false, reason: 'price_unknown' }; }
    _css();
    if (!window.Auth?.isLoggedIn()) return { ok: false, reason: 'login' };
    const userId = window.Auth.getUser()?.id || '';
    const token  = await _freshToken();
    if (!token) return { ok: false, reason: 'login' };
    const balance = await _balanceFor(userId);
    if (balance < cost) { _insufficient(cost, balance); return { ok: false, reason: 'insufficient', balance }; }
    return { ok: true, balance };
  }

  // Trừ Lượng ngầm (gọi SAU khi có kết quả). Trả { ok, balance }.
  async function deductSilent(opts) {
    opts = opts || {};
    const product = opts.product;
    const cost = opts.cost != null ? opts.cost : await _priceOf(product);
    if (cost == null) return { ok: false, reason: 'price_unknown' };
    if (!window.Auth?.isLoggedIn()) return { ok: false, reason: 'login' };
    const token = await _freshToken();
    if (!token) return { ok: false, reason: 'login' };
    try {
      const res = await fetch('/api/payment?action=deduct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({
          amount: cost,
          product: product || '',
          toolType: TOOL_TYPE[product] || ('use_' + (product || 'unknown')),
          slug: '',  // rỗng = luôn trừ (mỗi câu một lần)
          description: PRODUCTS[product]?.title || product || 'Tử Vi Chat', // tiếng Việt gốc cho sổ
        }),
      });
      const data = await res.json();
      if (data.success) {
        window.refreshNavCredits && window.refreshNavCredits();
        return { ok: true, balance: data.balance ?? null };
      }
      if (data.insufficientBalance) { _insufficient(cost, data.balance ?? 0); return { ok: false, reason: 'insufficient', balance: data.balance ?? 0 }; }
      return { ok: false, reason: 'error', error: data.error };
    } catch (e) { return { ok: false, reason: 'error', error: e.message }; }
  }

  // ── Init ──────────────────────────────────────────────────────
  function init(config) {
    _cfg = config;
    _css();
    _price().catch(() => {}); // prefetch
    fillPriceSlots().catch(() => {});
    mountCostHints().catch(() => {});
    _hookBalanceRefresh();
    // auth.js khôi phục phiên không đồng bộ với init của trang → lượt vẽ đầu
    // có thể rơi vào nhánh "chưa đăng nhập". Vẽ lại một lượt cho chắc.
    setTimeout(() => { refreshCostHints().catch(() => {}); }, 1500);
  }

  // Badge nhỏ "🔒 Khoá" gắn cạnh tiêu đề một khối đã dựng thật nhưng đang bị
  // làm mờ bằng .tpw-real-lock — dùng chung để nhiều trang không tự vẽ mỗi
  // nơi một kiểu. `mountIcons` (nav.js) phải chạy lại sau khi chèn (span
  // data-icon chỉ tự dựng lúc nạp trang).
  /**
   * Ô GIỮ CHỖ cho một khối đang khoá — KHÔNG nhận dữ liệu, và đó là cả điểm.
   *
   * Chữ ký hàm là chỗ chặn rẻ nhất việc ai đó nhét một con số thật vào cho "đỡ
   * trống": bản trước ở app-luan-giai.html in ra điểm 6 chiều + tên cách cục
   * rồi dán badge Khoá lên cạnh, và người đọc không tách được đâu là phần mình
   * đang có, đâu là phần chưa mua.
   *
   * `seed` chỉ xê dịch SỐ VẠCH để N ô cạnh nhau không xếp thành một khối lặp y
   * hệt — đều tăm tắp thì đọc ra "ảnh nền trang trí", không ra "chữ đang bị che".
   * `chart` bật dải biểu đồ giả cho khối vốn có hình.
   */
  function placeholderHtml(seed, chart) {
    var rows = [[96, 88, 93, 70], [94, 86, 91, 74, 62], [97, 84, 90, 68]][Math.abs(Number(seed) || 0) % 3];
    var bars = rows.map(function (w) { return '<i style="width:' + w + '%"></i>'; }).join('');
    _css();
    return '<div class="tpw-ph" aria-hidden="true">' + bars +
      (chart === false ? '' : '<div class="tpw-ph-chart"></div>') + '</div>';
  }

  /**
   * Nạp một file JSON mẫu (`public/samples/<tool>-dummy.json`, sinh bởi
   * `scripts/gen-tool-sample.mjs` — văn AI THẬT của một lá số MẪU cố định,
   * KHÔNG BAO GIỜ là dữ liệu của khách đang xem) — cache theo `path`, nhiều
   * lời gọi cùng path chỉ fetch một lần. Lỗi mạng/404 → resolve `null`, để nơi
   * gọi tự rơi về `placeholderHtml` (không có sample thì về đúng ô giữ chỗ cũ,
   * không chặn cả trang).
   */
  function _fetchJson(path) {
    return fetch(path)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  // Trang chỉ MỜI xem bản mẫu khi ngôn ngữ đang xem CÓ bản mẫu: vi luôn có; nước khác chỉ khi file nằm trong
  // SAMPLE_THEO_NUOC (bản Việt rơi về không phải bản mẫu của nước đó — trang tự ẩn nút thay vì mời đọc chữ Việt).
  function hasLocaleSample(path) {
    var loc = (window.I18n && window.I18n.locale) || 'vi';
    if (loc === 'vi') return true;
    var m = /^\/samples\/([\w.-]+\.json)$/.exec(path);
    return !!(m && SAMPLE_THEO_NUOC.indexOf(m[1]) !== -1 && SAMPLE_LOCALES.indexOf(loc) !== -1);
  }
  function loadSampleJson(path) {
    if (!_sampleCache[path]) {
      var loc = (window.I18n && window.I18n.locale) || 'vi';
      var m = /^\/samples\/([\w.-]+\.json)$/.exec(path);
      var rieng = loc !== 'vi' && m && SAMPLE_THEO_NUOC.indexOf(m[1]) !== -1 && SAMPLE_LOCALES.indexOf(loc) !== -1;
      _sampleCache[path] = rieng
        ? _fetchJson('/samples/' + loc + '/' + m[1]).then(function (j) { return j || _fetchJson(path); })
        : _fetchJson(path);
    }
    return _sampleCache[path];
  }

  /**
   * Bọc HTML đã render sẵn của văn MẪU (sample, khác `placeholderHtml`) bằng
   * lớp mờ `.tpw-real-lock` — CÙNG class trang này đã dùng để mờ nội dung
   * deterministic thật cho khách chưa đăng nhập, nay dùng lại cho văn AI của
   * lá số MẪU đứng sau phần khoá, để "trông có thật" thay vì vạch xám trống.
   *
   * 🔴 CHỈ nhận HTML đã dựng từ văn bản trong `*-dummy.json` (sample cố định).
   * KHÔNG truyền dữ liệu THẬT của khách đang xem vào đây — đó chính là lỗi
   * `buildTeaserHtml` cũ đã bị cấm (xem app-luan-giai.html
   * `buildLockedPlaceholderHtml`, "che hết luôn, đừng vừa hiện vừa che").
   */
  function sampleBlurHtml(html) {
    if (!html) return '';
    _css();
    return '<div class="tpw-real-lock" aria-hidden="true">' + html + '</div>';
  }

  // ── DANH TÍNH TẠM CỦA KHÁCH CHƯA ĐĂNG NHẬP ────────────────────────────────
  // Khoá đếm suất `preview.free_runs` của cầu dao xem trước
  // (lib/billing/anon-preview.ts). ⚠️ KHÔNG phải danh tính: client tự khai, xoá
  // localStorage là có khoá mới. Vì thế server còn HAI trần nữa (theo IP và
  // toàn cục) đứng sau — trần này chỉ để một người bình thường không vô tình
  // đốt hết suất bằng vài lần F5.
  //
  // 🔴 KHÔNG đọc `window.Track.anonId` — đã thử và hỏng: `track.js` TỰ NO-OP
  // (gán `Track={event(){},anonId:null}`) khi nó nghĩ đang bị máy chạy, và nó
  // cũng chết lặng khi localStorage bị chặn. Lúc đó `anonId` rỗng ⇒ server nhận
  // `p_key` rỗng ⇒ RPC trả `disabled` ⇒ khách MẤT HẲN bản xem trước, tức mất
  // đúng cái móc mà cả lượt thay đổi này sinh ra để có. Một tính năng bán hàng
  // không được phụ thuộc vào một thư viện ĐO có quyền tự tắt.
  //
  // DÙNG CHUNG khoá `tvmb_anon` với track.js (cùng một trình duyệt phải là cùng
  // một danh tính, không đẻ khoá thứ hai). Ai tới trước thì tạo.
  //
  // localStorage bị chặn hẳn → id chỉ sống trong bộ nhớ: mỗi lượt tải trang là
  // một trần ĐỜI mới. Chấp nhận CÓ Ý — hai lớp IP/ngày và toàn-hệ-thống/ngày
  // vẫn giữ nguyên, và thà nới cho một nhóm nhỏ còn hơn chặn oan họ.
  var _anonIdMem = '';
  function previewAnonId() {
    var mk = function () {
      try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
      return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    };
    try {
      var v = localStorage.getItem('tvmb_anon');
      if (!v) { v = mk(); localStorage.setItem('tvmb_anon', v); }
      return v;
    } catch (e) {
      if (!_anonIdMem) _anonIdMem = mk();
      return _anonIdMem;
    }
  }

  function lockBadge(text) {
    _css();
    return '<span class="tpw-lock-badge"><span class="ic-inline" data-icon="lock"></span>' + (text || T('js.paywall.khoa', 'Khoá')) + '</span>';
  }

  // ── Ảnh minh hoạ MỜ cho tool sinh ảnh (2026-09-07, Henry chốt) ─────────
  // "Xem trước" cho ảnh KHÁC bản chữ: không có "phần 1/phần 2" để cắt, và
  // sinh thật (gpt-image-2) tốn ~1.161đ/lượt — không rẻ như 243đ/phần văn bản
  // nên KHÔNG sinh ảnh thật miễn phí. Thay vào đó: một ảnh DUMMY tĩnh, làm mờ
  // bằng .tpw-real-lock, đúng GIỚI TÍNH (nam/nữ) để không lạc quẻ — Henry: "chú
  // ý nam/nữ". Ảnh THẬT của từng người chỉ sinh sau khi trả tiền; đây chỉ tạo
  // cảm giác "có sẵn, đang chờ mở khoá", không phải suy đoán diện mạo thật.
  //
  // 🔴 Cặp ảnh ở `public/img/portrait-preview/dummy-{nam,nu}.webp` vẽ theo
  // phong cách CỔ ĐIỂN (tranh cung đình/đền — đúng nét vẽ của `chan-dung-tien-kiep`
  // và `duyen-no-tien-kiep`, cả hai đều ra ảnh "tiền kiếp"). `chan-dung-vo-chong`
  // sinh ảnh THẬT theo phong cách HOÀN TOÀN khác (ultra-realistic modern editorial
  // photograph — xem `app/api/chan-dung-vo-chong/route.ts`) nên dùng chung cặp ảnh
  // đó là ảnh minh hoạ SAI PHONG CÁCH, gây hụt hẫng đúng thứ một bản xem trước
  // phải tránh (bài học đã ghi ở docs/nhat-ky/2026-09.md "Sửa nguồn ảnh dummy").
  // Chưa có cặp ảnh riêng đúng phong cách cho `chan-dung-vo-chong` (cần sinh
  // qua ĐÚNG pipeline gpt-image-2 của chính tool đó, không làm được trong môi
  // trường không có OPENAI/GEMINI key) — trả `null` cho các tool CHƯA có cặp
  // ảnh khớp phong cách, để nơi gọi tự bỏ qua thay vì hiện ảnh sai.
  var DUMMY_PORTRAIT_TOOLS = { 'chan-dung-tien-kiep': 1, 'duyen-no-tien-kiep': 1 };
  function dummyPortraitUrl(gender, tool) {
    if (tool && !DUMMY_PORTRAIT_TOOLS[tool]) return null;
    return gender === 'nu' ? '/img/portrait-preview/dummy-nu.webp' : '/img/portrait-preview/dummy-nam.webp';
  }

  /** Tool id của trang này (`init({product})`). null = chưa init.
   *  Có để feedback.js gắn lá phiếu 👍/👎 vào ĐÚNG tool mà paywall vừa tính
   *  tiền — một nguồn, nên không thể lệch giữa "trừ Lượng của tool A" và
   *  "chê tool B". */
  function getProduct() { return (_cfg && _cfg.product) || null; }

  return {
    init, getProduct, requireCredits, requireCreditsCached, requireCreditsCachedQuery,
    generateToolSlug, ensureCredits, deductSilent, getBalance, fillPriceSlots,
    mountCostHints, refreshCostHints, lockPreview, isFreeRerun, lockBadge, placeholderHtml,
    loadSampleJson, hasLocaleSample, sampleBlurHtml,
    previewAnonId, dummyPortraitUrl,
    sectionLockHtml, wireSectionLocks, resumeIfPending, readingReturn,
    _banner, _close, _closeLock, _login, showRefundNotice,
    previewCapReached, _previewCapCta,
  };
})();

// Export to global window so cross-script checks (e.g. tu-binh.html line 1537) work
window.TuviPaywall = TuviPaywall;
