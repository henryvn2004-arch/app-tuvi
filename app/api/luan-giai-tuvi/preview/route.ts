// app/api/luan-giai-tuvi/preview/route.ts
// Bản XEM TRƯỚC của trang Luận Giải Tử Vi: đủ 23 chương THẬT cho người CHƯA mua, trang tự làm mờ chương 2-23 bằng CSS
// (Henry chốt 2026-12-23, giống hororacle: không dùng chữ giả dưới lớp mờ). Hệ quả đã biết: chữ trả phí đọc được qua F12/API.
// KHÔNG đụng tiền: không kiểm quyền, không trừ, không hoàn. Rate-limit theo IP để script một máy không cào hàng loạt.
export const maxDuration = 30;

import { NextRequest } from 'next/server';
import { options } from '@/lib/cors';
import { checkRouteRate, rateLimitedResponse, requestIp } from '@/lib/ops/rate-limit';
import { handleLuanGiaiTuviPreview } from '@/lib/composer/luan-giai-tuvi-handler';

export async function OPTIONS() {
  return options();
}

export async function POST(request: NextRequest) {
  if (!checkRouteRate('luan-giai-tuvi-preview', requestIp(request), 20).allowed) return rateLimitedResponse();
  return handleLuanGiaiTuviPreview(request);
}
