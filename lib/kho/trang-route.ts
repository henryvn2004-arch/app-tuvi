// lib/kho/trang-route.ts — phục vụ /nghiem-chung/<slug> và /xac-dinh-gio-sinh/<slug> từ KHO (docs/luat/thu-vien-nguoi-noi-tieng.md §5).
// Trả `Response` khi kho đảm nhận, `null` khi cờ `kho.trang` TẮT (route chạy đường CŨ nguyên văn — kill-switch, thiếu khoá = TẮT).
//   1. cờ TẮT ⇒ null.   2. locale ≠ vi ⇒ 308 về bản vi (D4: chỉ tiếng Việt).   3. slug lạ ⇒ 404; slug CŨ ⇒ 308 tới slug mới.
//   4. đọc DB (2 GET song song, no-store): lỗi ⇒ 503 KHÔNG cache (không để CDN giữ trang thiếu dữ liệu 7 ngày).
//   5. dựng mô hình + HTML: thiếu giờ an sao / thiếu khối bộ ghép ⇒ 503 không cache (không đoán từ birth_time).
//   6. tên đổi hoặc sai mục (adb ↔ doan) ⇒ 308.   7. 200, CDN 7 ngày.
import { NextResponse } from 'next/server';
import { currentNamXem } from '@/lib/engine/namxem';
import { docNguoi, khoTrangBat, KhoDbLoi } from './doc';
import { buoc1, buoc2 } from './chuyen.mjs';
import { dungMoHinh } from './mo-hinh';
import { trangNguoiHtml } from './trang-nguoi';

export type Muc = 'nghiem-chung' | 'xac-dinh-gio-sinh';

const chuyen = (den: string) =>
  new NextResponse(null, { status: 308, headers: { Location: den, 'Cache-Control': 'public, max-age=300, s-maxage=86400' } });
const khongCo = () =>
  new NextResponse('Không tìm thấy hồ sơ này.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, s-maxage=300', 'X-Robots-Tag': 'noindex' },
  });
const tamHong = () =>
  new NextResponse('Hồ sơ tạm thời chưa dựng được, vui lòng thử lại sau.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60', 'X-Robots-Tag': 'noindex' },
  });

export async function khoPhucVu(slug: string, muc: Muc, locale: string): Promise<Response | null> {
  if (!(await khoTrangBat())) return null;
  if (locale !== 'vi') return chuyen(`/${muc}/${slug}`);
  const b1 = buoc1(slug);
  if (b1.loai === 'chuyen') return chuyen(b1.den);
  if (b1.loai === 'khong') return khongCo();
  try {
    const got = await docNguoi(slug);
    if (!got) return khongCo();
    const m = dungMoHinh(got.hang, got.hoSo, currentNamXem());
    const b2 = buoc2(slug, muc, { qid: got.hang.qid, name: got.hang.name }, m.an);
    if (b2.loai === 'chuyen') return chuyen(b2.den);
    return new NextResponse(trangNguoiHtml(m).html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=604800, stale-while-revalidate=2592000',
      },
    });
  } catch (e) {
    // KhoDbLoi (DB), KhoThieuAnSao (chưa nạp), KhoThieuKhoi (bộ ghép thiếu khối) hay lỗi engine: 503 không cache, log để dò.
    console.error(`[kho] ${slug}: ${e instanceof KhoDbLoi ? 'DB' : (e as Error).name}: ${(e as Error).message}`);
    return tamHong();
  }
}
