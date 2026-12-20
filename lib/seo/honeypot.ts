// Link bẫy (honeypot) cho scraper thô: người thật + screen reader không thấy/không focus, Googlebot
// và bot hợp lệ không theo vì robots.txt có `Disallow: /_t/`. Ai GET `/_t/*` bị rule Firewall Vercel
// `honeypot-trap` (path bắt đầu `/_t/` → deny 1 giờ) chặn tiếp. Phục vụ 404 tối giản ở proxy.ts.
// Chèn TRƯỚC `</body>` trong HTML dựng phía server (không chạy JS cũng thấy). Không vào sitemap.
export const HONEYPOT_PREFIX = '/_t/';
export const HONEYPOT_LINK =
  '<a href="/_t/k7q2x9" rel="nofollow" aria-hidden="true" tabindex="-1" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden"></a>';
