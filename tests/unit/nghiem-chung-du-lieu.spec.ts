import { test, expect } from '@playwright/test';
import { duLieuHoSo } from '../../lib/nghiem-chung/du-lieu';

// API /api/v1/nghiem-chung/[slug] (lib/nghiem-chung/du-lieu.ts) phải ra ĐÚNG con số trang /nghiem-chung/a-r-rahman
// đang in — cùng hàm engine, cùng `dem()`. Số kỳ vọng chép từ trang đó (2026-12-03), không tính lại ở đây.
test('a-r-rahman: tỷ lệ, điểm cung, đại vận, lưu niên và câu lá số gốc khớp trang', async () => {
  const d = await duLieuHoSo('a-r-rahman');
  expect(d, 'không dựng được hồ sơ').not.toBeNull();
  if (!d) return;
  expect(d.v).toBe(1);
  expect(d.muc).toBe('nghiem-chung');
  // Bản mệnh 75 → 71%: PR #1320 dời câu "[Thiên Mã] Nay đây mai đó…" về chương Thiên Di (Thiên Mã của ông ở Nô Bộc,
  // không ở Thiên Di) ⇒ engine thôi sinh câu đó, dòng "khớp" dựa trên nó bị bỏ (scripts/nghiem-chung/bo-dong-chet.py).
  expect([d.dem.banMenh.tyLe, d.dem.daiVan.tyLe, d.dem.namMoc.tyLe]).toEqual([71, 80, 75]);
  expect(d.laSo.cuc).toBe('Hỏa Lục Cục');
  expect(d.laSo.menh.diaChi).toBe('Dậu');
  expect(d.laSo.gioChi).toBe('Mão');
  expect(d.laSo.than).toEqual({ cung: 'Thiên Di', diaChi: 'Mão' });
  expect(d.laSo.cung.find((c) => c.ten === 'Mệnh')?.diem).toBe(6.2);
  expect(d.laSo.manh[0]).toMatchObject({ ten: 'Mệnh', diem: 6.2 });
  expect(d.laSo.yeu[0]).toMatchObject({ ten: 'Huynh Đệ', diem: 1.7 });
  // Bảng 2: 26–35 tuổi (1992–2001) Phúc Đức 8,8 Thuận · 36–45 tuổi Điền Trạch 1,4 Kém.
  // DV4 từng là 2,6: PR #1320 xếp bộ chính tinh Nhân Hoà theo cung + 2 tam hợp ⇒ chi_tiet_diem.nhan_hoa 2,15 → 1,15
  // (thiên thời 0 · địa lợi 0,75 không đổi), hạng vẫn xấu.
  const dv = (tu: number) => d.daiVan.find((x) => x.tuoiTu === tu);
  expect(dv(26)).toMatchObject({ cung: 'Phúc Đức', diaChi: 'Hợi', namTu: 1992, namDen: 2001, diem: 8.8, hang: 'tot' });
  expect(dv(36)).toMatchObject({ cung: 'Điền Trạch', diem: 1.4, hang: 'xau' });
  // Lời biên tập trỏ mã {DV4.diem} (lib/nghiem-chung/so-engine.ts) ⇒ ra CÙNG số với bảng, không còn mã thô.
  expect(d.hoSo.daiVan.find((r) => r.thuTu === 4)?.vi).toMatch(/^Điểm 1,4 /);
  expect(JSON.stringify(d.hoSo)).not.toMatch(/\{(?:DV\d|C\.)/);
  // Mỗi dòng đại vận của hồ sơ có số engine để ghép.
  for (const r of d.hoSo.daiVan) expect(d.daiVan.some((x) => x.thuTu === r.thuTu), `DV${r.thuTu}`).toBe(true);
  // Năm bước ngoặt 1992: Nhâm Thân, 27 tuổi mụ, Thái Tuế ở Huynh Đệ, tiểu hạn ở Tử Tức, Hóa Kỵ → Tử Tức.
  const i1992 = d.hoSo.namMoc.findIndex((n) => n.nam === 1992);
  expect(i1992).toBeGreaterThan(-1);
  const n = d.namMoc[i1992];
  expect(n).toMatchObject({ nam: 1992, canChi: 'Nhâm Thân', tuoiMu: 27 });
  expect(n?.luuThaiTue?.cung).toBe('Huynh Đệ');
  expect(n?.tieuHan?.cung).toBe('Tử Tức');
  expect(n?.luuTuHoa.find((t) => t.hoa === 'Kỵ')?.cung).toBe('Tử Tức');
  // Dòng có mã câu engine đã chết bị loại khỏi bảng (không còn ở tỷ lệ lẫn trang); mọi mã CÒN LẠI đều có câu nguyên văn.
  expect(d.hoSo.banMenh.flatMap((r) => r.laSoRef || [])).not.toContain('C.Nô Bộc.y6');
  expect(d.hoSo.banMenh.some((r) => /Thiên Mã tại Nô Bộc/.test(r.laSoNoi))).toBe(false);
  const refs = [...d.hoSo.banMenh, ...d.hoSo.daiVan, ...d.hoSo.namMoc].flatMap((r) => r.laSoRef || []);
  expect(refs.length).toBeGreaterThan(0);
  for (const r of refs) expect(d.laSoGoc[r], r).toBeTruthy();
});

test('slug không có hồ sơ: null', async () => {
  expect(await duLieuHoSo('khong-co-nguoi-nay')).toBeNull();
});
