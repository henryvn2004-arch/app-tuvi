// lib/kho/indexnow.mjs — danh sách URL của thư viện người nổi tiếng để đẩy IndexNow (thuần, không DB, không mạng).
// Nguồn DUY NHẤT: `data/kho/hub.tsv.gz` (cùng file sitemap/hub đọc) ⇒ URL đẩy đi LUÔN trùng URL trong sitemap.
// Chỉ lấy dòng `index=1` (người noindex / `?q` không bao giờ vào đây). Thứ tự = thứ tự file = nổi tiếng giảm dần
// (người thư viện cũ trước, rồi theo fame_score) ⇒ đợt đầu là những người đáng index nhất.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

export const BASE = 'https://www.tuviminhbao.com';
/** Băm ghi vào sổ `indexnow_sent.content_hash`. Đổi giá trị này = đẩy lại TOÀN BỘ kho (chủ ý), nên hiếm khi đổi. */
export const HASH_KHO = 'k1';
/** Giao thức IndexNow: tối đa 10.000 URL/lệnh. */
export const TRAN_GIAO_THUC = 10000;
export const MAC_DINH_MOI_LUOT = 3000;

/** Đọc mọi URL được index theo thứ tự file. `buf` để test chèn dữ liệu; mặc định đọc file bundle. */
export function khoUrls(buf) {
  const raw = buf ?? readFileSync(join(process.cwd(), 'data', 'kho', 'hub.tsv.gz'));
  const out = [];
  for (const dong of gunzipSync(raw).toString('utf8').split('\n')) {
    if (!dong) continue;
    const f = dong.split('\t');
    if (f[2] !== '1') continue;
    out.push(`${BASE}/${f[1] === 'x' ? 'xac-dinh-gio-sinh' : 'nghiem-chung'}/${f[0]}`);
  }
  return out;
}

/** `{enabled, maxPerRun}` từ `app_config['indexnow.kho']`. Thiếu/sai kiểu ⇒ TẮT (không đẩy). Trần ≤ 10.000. */
export function docCauHinhKho(raw) {
  if (raw === true) return { enabled: true, maxPerRun: MAC_DINH_MOI_LUOT };
  if (!raw || typeof raw !== 'object') return { enabled: false, maxPerRun: MAC_DINH_MOI_LUOT };
  const n = Number(raw.maxPerRun);
  const maxPerRun =
    Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), TRAN_GIAO_THUC) : MAC_DINH_MOI_LUOT;
  return { enabled: raw.enabled === true, maxPerRun };
}

/** Lô kế tiếp: URL chưa có trong sổ (đúng băm), giữ thứ tự ưu tiên, tối đa `max`. */
export function chonLo(urls, daGui, max) {
  const lo = [];
  for (const u of urls) {
    if (lo.length >= max) break;
    if (daGui.has(u)) continue;
    lo.push(u);
  }
  return lo;
}

/**
 * Đường DỊCH (`nghiemChungCandidates`) có được sinh URL `/<locale>/nghiem-chung|xac-dinh-gio-sinh/<slug>` không?
 * Cờ `kho.trang` BẬT ⇒ KHÔNG: các URL ấy 308 về bản vi (kho chỉ có tiếng Việt) — đẩy là phí quota + tín hiệu xấu.
 * Cờ TẮT ⇒ giữ nguyên hành vi cũ.
 */
export const duongDichChoPhep = (khoBat) => !khoBat;
