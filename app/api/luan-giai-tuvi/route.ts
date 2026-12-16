// app/api/luan-giai-tuvi/route.ts
// "Luận Giải Tử Vi" (tool_id = luan-giai-tuvi): 23 chương do bộ ghép rule-based (lib/composer, 0 token model).
//
// Thứ tự BẮT BUỘC (luật tiền): đăng nhập → kiểm ĐÃ THANH TOÁN đúng slug của lá số này → MỚI ghép.
// Đã thu tiền mà không dựng được bản đầy đủ (lệch lá số · thiếu khối thư viện · lỗi) ⇒ ẨN bài luận, trả 5xx để
// `refundIfSystemFailure` hoàn Lượng qua RPC add_credits. Người đã mua mở lại ⇒ cùng slug ⇒ không trừ lần hai.
//
// `preview:true` = CHƯƠNG 1 MIỄN PHÍ: không cần đăng nhập, không chạm sổ tiền; chương 2–23 chỉ trả mục lục (số + tiêu đề),
// chữ của chương khoá không rời server. Xem `handlePreview` ở lib/composer/luan-giai-tuvi-handler.ts.
export const maxDuration = 30;

import { NextRequest } from 'next/server';
import { options } from '@/lib/cors';
import { withToolOutcome } from '@/lib/ops/tool-outcome';
import { handleLuanGiaiTuvi } from '@/lib/composer/luan-giai-tuvi-handler';
import { LUAN_GIAI_TUVI_TOOL_ID as TOOL_ID } from '@/lib/composer/luan-giai-tuvi-slug';

export async function OPTIONS() {
  return options();
}

export async function POST(request: NextRequest) {
  return withToolOutcome(TOOL_ID, () => handleLuanGiaiTuvi(request));
}
