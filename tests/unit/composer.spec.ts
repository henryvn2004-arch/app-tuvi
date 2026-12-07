// Pha B — bộ ghép luận giải rule-based (lib/composer). Thuần Node, KHÔNG cần API key / mạng.
//
// Oracle ĐỘC LẬP: lá số "client đang hiển thị" dựng bằng lib/engine/laso.ts (computeLaso + formatLaSoV2)
// sau khi quy đổi giờ y như TuviForm.getData (VN: toVnHour; nơi khác: NoiSinh.quyDoi). Composer tự dựng lá số
// từ `birth` qua đường KHÁC (vendor/lib/engine-core) — hai đường phải ra CÙNG văn bản thì cổng khớp mới qua.
import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { join } from 'path';
import { composeLuanGiaiPhan, normalizeLaSo, stripBlockquote } from '@/lib/composer';
import { computeLaso, formatLaSoV2 } from '@/lib/engine/laso';
import { buildEngineBase } from '@/lib/composer/engine';

const req = createRequire(join(process.cwd(), 'package.json'));
const VT = req('./public/tools-shared/vn-timezone.js');
const NS = req('./public/tools-shared/noi-sinh.js');

interface Case {
  name: string;
  d: number;
  m: number;
  y: number;
  h: number;
  mi: number;
  g: 'nam' | 'nu';
  country?: string;
  tz?: string;
}
const CASES: Case[] = [
  { name: 'giờ Tý muộn 23:30, nữ', d: 15, m: 3, y: 1990, h: 23, mi: 30, g: 'nu' },
  { name: 'biên dưới 1900-01-01', d: 1, m: 1, y: 1900, h: 0, mi: 10, g: 'nam' },
  { name: 'biên trên 2100-12-31', d: 31, m: 12, y: 2100, h: 12, mi: 0, g: 'nu' },
  { name: 'giờ VN lịch sử 1975 (múi +8→+7)', d: 20, m: 6, y: 1975, h: 5, mi: 15, g: 'nam' },
  { name: 'sát Tết 1984, 00:30', d: 2, m: 2, y: 1984, h: 0, mi: 30, g: 'nam' },
  { name: 'Nhật Bản (lịch jp)', d: 9, m: 9, y: 1988, h: 22, mi: 45, g: 'nam', country: 'JP', tz: 'Asia/Tokyo' },
  { name: 'Hoa Kỳ New York (qua nửa đêm)', d: 5, m: 1, y: 2001, h: 3, mi: 20, g: 'nu', country: 'US', tz: 'America/New_York' },
  { name: 'Trung Quốc (lịch cn)', d: 12, m: 11, y: 1963, h: 9, mi: 5, g: 'nu', country: 'CN', tz: 'Asia/Shanghai' },
  { name: 'Hàn Quốc (lịch kr)', d: 30, m: 4, y: 2015, h: 13, mi: 40, g: 'nam', country: 'KR', tz: 'Asia/Seoul' },
];
const NAM_XEM = 2026;

/** Mô phỏng TuviForm.getData → thứ client dựng lá số VÀ thứ client gửi trong `birth`. */
function clientSide(c: Case) {
  const country = (c.country || 'VN').toUpperCase();
  if (country === 'VN') {
    const vn = VT.toVnHour(c.h, c.mi, 420, c.d, c.m, c.y);
    const birth = { day: c.d, month: c.m, year: c.y, hour: vn.h, minute: vn.m, country: 'VN', tz: null };
    const r = computeLaso({ day: c.d, month: c.m, year: c.y, hourBranch: VT.hourMinToGioIdx(vn.h, vn.m), gender: c.g, lich: 'vn' }, NAM_XEM);
    return { birth, text: formatLaSoV2(r.ls!) };
  }
  const q = NS.quyDoi({ ngay: c.d, thang: c.m, nam: c.y, gio: c.h, phut: c.mi }, country, c.tz);
  const birth = { day: c.d, month: c.m, year: c.y, hour: c.h, minute: c.mi, country, tz: c.tz || null };
  const r = computeLaso({ day: q.ngay, month: q.thang, year: q.nam, hourBranch: VT.hourMinToGioIdx(q.gio, q.phut), gender: c.g, lich: q.lich }, NAM_XEM);
  return { birth, text: formatLaSoV2(r.ls!) };
}

for (const c of CASES) {
  test(`composer · ${c.name}: 23 chương, khớp lá số client`, () => {
    const { birth, text } = clientSide(c);
    expect(text.length, 'oracle phải dựng được lá số').toBeGreaterThan(500);
    const lens: number[] = [];
    for (let phan = 1; phan <= 23; phan++) {
      const out = composeLuanGiaiPhan({ phan, laSoText: text, gioiTinh: c.g, namXem: NAM_XEM, birth });
      expect(out.ok, `phần ${phan}: ${out.ok ? '' : out.reason}`).toBe(true);
      if (out.ok) {
        expect(out.text.length, `phần ${phan} quá ngắn`).toBeGreaterThan(150);
        expect(out.text, `phần ${phan} còn blockquote`).not.toMatch(/^>/m);
        expect(out.text, `phần ${phan} lộ placeholder`).not.toMatch(/\{[a-z_]+\}|undefined|NaN|\[object/);
        lens.push(out.text.length);
      }
    }
    // Hai lần ghép cùng lá số phải ra cùng từng byte (hàm thuần).
    const a = composeLuanGiaiPhan({ phan: 2, laSoText: text, gioiTinh: c.g, namXem: NAM_XEM, birth });
    const b = composeLuanGiaiPhan({ phan: 2, laSoText: text, gioiTinh: c.g, namXem: NAM_XEM, birth });
    expect(a).toEqual(expect.objectContaining({ ok: true }));
    expect(a.ok && b.ok && a.text === b.text).toBe(true);
  });
}

test('composer · cổng khớp: lá số client lệch → từ chối (rơi về LLM)', () => {
  const c = CASES[0];
  const { birth, text } = clientSide(c);
  const base = { phan: 2, gioiTinh: c.g, namXem: NAM_XEM, birth };
  expect(composeLuanGiaiPhan({ ...base, laSoText: text.replace('Cục:', 'Cục (sửa):') })).toEqual({ ok: false, reason: 'lech-la-so' });
  // Giờ khác chi ⇒ lá số khác ⇒ lệch.
  expect(composeLuanGiaiPhan({ ...base, laSoText: text, birth: { ...birth, hour: 12, minute: 0 } })).toEqual({ ok: false, reason: 'lech-la-so' });
  // Giới tính khác ⇒ lá số khác (hoặc chữ khác) ⇒ lệch.
  const nam = composeLuanGiaiPhan({ ...base, laSoText: text, gioiTinh: 'nam' });
  expect(nam.ok).toBe(false);
  // Năm xem khác ⇒ tuổi/sao lưu khác.
  expect(composeLuanGiaiPhan({ ...base, laSoText: text, namXem: 2030 }).ok).toBe(false);
});

test('composer · phạm vi & đầu vào xấu → từ chối, KHÔNG ném', () => {
  const c = CASES[0];
  const { birth, text } = clientSide(c);
  const base = { phan: 2, laSoText: text, gioiTinh: c.g, namXem: NAM_XEM, birth };
  expect(composeLuanGiaiPhan({ ...base, phan: 24 })).toEqual({ ok: false, reason: 'phan-ngoai-pham-vi' });
  expect(composeLuanGiaiPhan({ ...base, phan: 0 })).toEqual({ ok: false, reason: 'phan-ngoai-pham-vi' });
  expect(composeLuanGiaiPhan({ ...base, birth: undefined })).toEqual({ ok: false, reason: 'thieu-birth' });
  expect(composeLuanGiaiPhan({ ...base, birth: { ...birth, year: 1899 } })).toEqual({ ok: false, reason: 'ngoai-bang-am-lich' });
  expect(composeLuanGiaiPhan({ ...base, birth: { ...birth, hour: 'x' } }).ok).toBe(false);
  expect(composeLuanGiaiPhan({ ...base, gioiTinh: 'Nữ' })).toEqual({ ok: false, reason: 'gioi-tinh' });
  expect(composeLuanGiaiPhan({ ...base, birth: { ...birth, country: 'ZZ' } }).ok).toBe(false);
});

test('composer · chuẩn hoá: bỏ dòng Tứ Trụ + xuống dòng; bỏ blockquote', () => {
  const t = 'A\r\n[NGŨ HÀNH TỨ TRỤ · x]  \nB  \n';
  expect(normalizeLaSo(t)).toBe('A\nB');
  expect(stripBlockquote('> dòng một\n\nthường\n> hai')).toBe('dòng một\n\nthường\nhai');
});

test('composer · xác định: engine bộ ghép KHÔNG đọc globalThis.Pchip (lib/engine/laso.ts làm nó rò ra)', () => {
  // Điều kiện đầu: nạp engine kiểu laso.ts để globalThis.Pchip THẬT SỰ tồn tại — nếu không, test xanh oan.
  const o = computeLaso({ day: 15, month: 3, year: 1990, hourBranch: 0, gender: 'nu', lich: 'vn' }, NAM_XEM);
  expect(o.ok).toBe(true);
  expect(typeof (globalThis as { Pchip?: unknown }).Pchip, 'điều kiện đầu: Pchip phải đã rò ra global').toBe('object');
  // Cùng lá số: engine của laso.ts (thấy Pchip) CÓ dòng 3 QUÃNG; engine bộ ghép (che Pchip) thì KHÔNG.
  expect(formatLaSoV2(o.ls!)).toContain('3 QUÃNG TRONG ĐẠI VẬN');
  const { E } = buildEngineBase() as unknown as { E: { convertDuongToAm: Function; anSaoLaSo: Function; formatLaSoV2: Function } };
  const conv = E.convertDuongToAm(15, 3, 1990, 23, 'vn');
  const ls = E.anSaoLaSo({ ngayAL: conv.amLich.day, thangAL: conv.amLich.month, namAL: conv.amLich.year, canNam: conv.canNam, chiNam: conv.chiNam, gioIdx: 0, gioitinh: 'nu', namXem: NAM_XEM });
  expect(String(E.formatLaSoV2(ls))).not.toContain('3 QUÃNG TRONG ĐẠI VẬN');
});
