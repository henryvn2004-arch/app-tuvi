// lib/billing/paypal-base.ts
// Phần lõi PayPal KHÔNG kéo theo alert/email (để test và lib/billing/reading.ts dùng được): chế độ, endpoint, token.
// `lib/billing/paypal.ts` re-export — vẫn là cửa duy nhất, đừng chép lại ở nơi khác.
const CLIENT_ID     = process.env.PAYPAL_CLIENT_ID!;
const CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET!;

// ⚠️ Mặc định là SANDBOX. Chỉ `PAYPAL_MODE=live` mới đập vào tiền thật — và
// nhầm chiều nào cũng hỏng IM LẶNG: quên set thì khoá LIVE bắn vào sandbox
// (401, mọi lượt nạp báo "Lỗi kết nối PayPal"); set nhầm thì khoá sandbox bắn
// vào live. `.trim().toLowerCase()` vì một dấu cách thừa hay chữ `Live` dán từ
// bảng env cũng đủ rơi ngược về sandbox mà không có gì kêu.
export const PAYPAL_MODE = (process.env.PAYPAL_MODE || '').trim().toLowerCase();
export const PAYPAL_BASE = PAYPAL_MODE === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

export const PAYPAL_CURRENCY = 'USD';
/** Tỷ giá quy đổi VND → USD cho PayPal. Dùng CHUNG cho lượt tạo đơn và lượt
 *  chốt đơn — hai nơi lệch nhau là số Lượng cộng không khớp số tiền đã thu.
 *  Từ W5 (bán bằng USD) hằng số này CHỈ còn hai việc: (1) chốt các đơn nạp lẻ
 *  kiểu CŨ `topup-custom-<N>k` còn treo lúc deploy, (2) quy USD đã thu ra VNĐ
 *  cho sổ/báo cáo nội bộ (`amount_vnd`). KHÔNG còn quyết số Lượng của đơn mới. */
export const VND_PER_USD = 25_000;

export async function getPayPalToken(): Promise<string> {
  const res = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Authorization': 'Basic ' + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) throw new Error(`PayPal auth failed: ${res.status}`);
  return (await res.json()).access_token;
}
