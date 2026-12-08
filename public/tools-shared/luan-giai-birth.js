/* luan-giai-birth.js — giờ/nơi sinh gửi kèm /api/lasotuvi để server GHÉP luận (bộ ghép rule-based, lib/composer).
 * Đầu vào: kết quả TuviForm.getData(). Đầu ra khớp ComposerBirthIn (lib/composer/index.ts):
 *   • sinh ở VN  → ngày + giờ ĐÃ quy đổi múi giờ VN (đúng thứ trang dùng dựng lá số) — server đọc nguyên, không đổi lần hai;
 *   • nơi khác   → giờ GỐC (`goc`) + mã nước + múi IANA — server tự quy đổi bằng cùng noi-sinh.js.
 * Thiếu/lệch thì server tự rơi về đường cũ (kiểm khớp lá số), nên hàm này KHÔNG được ném.
 * Một nguồn cho cả app-luan-giai.html và app-chu-trinh-cuoc-doi.html. */
(function (g) {
  'use strict';
  function n(v) { var x = Number(v); return isFinite(x) ? Math.floor(x) : null; }
  function fromForm(fd) {
    try {
      if (!fd) return null;
      var ns = fd.noiSinh, goc = fd.goc;
      if (ns && ns !== 'VN' && goc) {
        return { day: n(goc.ngay), month: n(goc.thang), year: n(goc.nam), hour: n(goc.gioHour), minute: n(goc.gioPhut) || 0, country: String(ns), tz: fd.noiSinhTz || null };
      }
      return { day: n(fd.ngay), month: n(fd.thang), year: n(fd.nam), hour: n(fd.gioHour), minute: n(fd.gioPhut) || 0, country: 'VN', tz: null };
    } catch (e) { return null; }
  }
  g.LuanGiaiBirth = { fromForm: fromForm };
})(typeof window !== 'undefined' ? window : globalThis);
