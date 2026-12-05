// ĐÃ DỪNG (Henry chốt 2026-12-04): thôi sinh hồ sơ bằng LLM qua cron, chuyển sang engine composer
// (bóc tiểu sử một lần, chấm và luận giải bằng engine, 0 token). Route giữ lại để link cũ/gọi tay không 404;
// KHÔNG còn nằm trong vercel.json hay sổ lib/ops/jobs.ts. Vòng chạy cũ: lib/nghiem-chung/sinh/chay.ts.
import { options, ok } from '@/lib/cors';

export async function OPTIONS() {
  return options();
}
export async function GET() {
  return ok({ message: 'Đã dừng — chuyển sang engine composer, không gọi LLM.' });
}
export const POST = GET;
