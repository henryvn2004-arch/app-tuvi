// lib/kho/dai-van-chart.ts — biểu đồ "điểm số chín đại vận trên cả cuộc đời" (chương 14), SVG dựng ở server, không JS trình duyệt.
// Hình học chép từ hororacle `lib/dai-van-chart.ts` + `components/DaiVanChart.tsx` (cùng mô hình với app-tuvi
// `public/tools-shared/daivan-chart.js`): trục x là TUỔI thật (giữa mỗi đại vận), mỗi đại vận một chấm ở đúng điểm engine chấm,
// đường nối là PCHIP đơn điệu — `pchipSeries` của `lib/engine/laso.ts` (CÙNG `Pchip.pchipSeries` của biểu đồ trên web).
// Hai bản (rộng/hẹp) cùng nằm trong HTML; `@container` ở CSS của trang chọn một. Không vẽ gì khi <2 đại vận có điểm.
import { pchipSeries } from '../engine/laso';

export interface DvInput {
  thuTu: number;
  tuoiTu: number;
  tuoiDen: number;
  namTu: number;
  namDen: number;
  diem: number | null;
}
export interface DvPoint {
  thuTu: number;
  tuoiTu: number;
  tuoiDen: number;
  diem: number;
  tuoi: number;
  x: number;
  y: number;
  current: boolean;
}
export interface Layout {
  w: number;
  h: number;
  l: number;
  r: number;
  t: number;
  b: number;
}
export interface ChartGeometry {
  layout: Layout;
  points: DvPoint[];
  line: string;
  area: string;
  yTicks: { v: number; y: number }[];
  xAxisY: number;
}

export const WIDE: Layout = { w: 720, h: 320, l: 44, r: 24, t: 34, b: 58 };
export const NARROW: Layout = { w: 360, h: 280, l: 30, r: 14, t: 30, b: 50 };
const r1 = (n: number) => Math.round(n * 10) / 10;

/** `namNay`: năm dương lịch để đánh dấu đại vận hiện tại (bỏ trống với người đã mất). null khi <2 đại vận có điểm. */
export function chartGeometry(daiVan: DvInput[], layout: Layout, namNay?: number): ChartGeometry | null {
  const dv = daiVan.filter((d) => typeof d.diem === 'number' && Number.isFinite(d.diem)).sort((a, b) => a.tuoiTu - b.tuoiTu);
  if (dv.length < 2) return null;
  const mids = dv.map((d) => (d.tuoiTu + d.tuoiDen) / 2);
  const from = mids[0] - 5;
  const to = mids[mids.length - 1] + 5;
  const X = (age: number) => layout.l + ((age - from) / (to - from)) * (layout.w - layout.l - layout.r);
  const Y = (score: number) => layout.t + (1 - score / 10) * (layout.h - layout.t - layout.b);
  const points: DvPoint[] = dv.map((d, i) => ({
    thuTu: d.thuTu,
    tuoiTu: d.tuoiTu,
    tuoiDen: d.tuoiDen,
    diem: d.diem as number,
    tuoi: mids[i],
    x: r1(X(mids[i])),
    y: r1(Y(d.diem as number)),
    current: namNay != null && namNay >= d.namTu && namNay <= d.namDen,
  }));
  const series = pchipSeries(
    dv.map((d, i) => ({ x: mids[i], y: d.diem as number })),
    1
  );
  const xy = series.map((p) => `${r1(X(p.x))} ${r1(Y(p.y))}`);
  const line = 'M' + xy.join(' L');
  const base = r1(Y(0));
  const area = `${line} L${r1(X(series[series.length - 1].x))} ${base} L${r1(X(series[0].x))} ${base} Z`;
  return { layout, points, line, area, yTicks: [0, 2, 4, 6, 8, 10].map((v) => ({ v, y: r1(Y(v)) })), xAxisY: base };
}

const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const band = (d: number) => (d >= 7 ? 'hi' : d >= 5 ? 'mid' : 'lo');
const diemTxt = (d: number) => d.toFixed(1).replace('.', ',');
const TITLE = 'Điểm số chín đại vận trên cả cuộc đời';
const DESC =
  'Mỗi chấm là điểm (trên 10) hệ thống chấm cho một đại vận mười năm, đặt ở giữa đại vận theo tuổi. Đường nối giữa các chấm là nội suy mượt đơn điệu: không bao giờ vọt cao hơn hay thấp hơn hai điểm mà nó nối.';
const cycle = (p: DvPoint) => `Đại vận ${p.thuTu}, ${p.tuoiTu}–${p.tuoiDen} tuổi: ${diemTxt(p.diem)}/10.`;

function svg(id: string, layout: Layout, daiVan: DvInput[], namNay: number | undefined, narrow: boolean): string {
  const g = chartGeometry(daiVan, layout, namNay);
  if (!g) return '';
  const { l, w, r, h } = layout;
  const cur = g.points.find((p) => p.current);
  const grid = g.yTicks
    .map(
      (t) =>
        `<g><line x1="${l}" x2="${w - r}" y1="${t.y}" y2="${t.y}"${t.v === 0 ? ' class="dvc-axis"' : ''}/><text x="${l - 6}" y="${t.y + 4}" text-anchor="end" class="dvc-tick">${t.v}</text></g>`
    )
    .join('');
  const pts = g.points
    .map(
      (p) =>
        `<g class="${p.current ? 'dvc-pt dvc-cur' : 'dvc-pt'}"><title>${esc(cycle(p))}</title>${
          p.current ? `<circle cx="${p.x}" cy="${p.y}" r="${narrow ? 11 : 13}" class="dvc-ring"/>` : ''
        }<circle cx="${p.x}" cy="${p.y}" r="${narrow ? 6.5 : 8}" class="dvc-dot dvc-${band(p.diem)}"/><text x="${p.x}" y="${
          p.y - (p.current ? (narrow ? 18 : 22) : narrow ? 13 : 16)
        }" text-anchor="middle" class="dvc-score">${diemTxt(p.diem)}</text><text x="${p.x}" y="${g.xAxisY + 16}" text-anchor="middle" class="dvc-range">${p.tuoiTu}–${p.tuoiDen}</text></g>`
    )
    .join('');
  return `<svg class="dvc-svg dvc-${narrow ? 'narrow' : 'wide'}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="${id}-t ${id}-d" focusable="false"><title id="${id}-t">${TITLE}</title><desc id="${id}-d">${esc(DESC)} ${esc(
    g.points.map(cycle).join(' ')
  )}</desc><g class="dvc-grid">${grid}</g><text x="${l}" y="${layout.t - 14}" class="dvc-axis-title">Điểm /10</text><path d="${g.area}" class="dvc-area"/><path d="${g.line}" class="dvc-line"/>${pts}${
    cur ? `<text x="${cur.x}" y="${g.xAxisY + (narrow ? 32 : 34)}" text-anchor="middle" class="dvc-now">▲ Đại vận hiện tại</text>` : ''
  }<text x="${w - r}" y="${h - 6}" text-anchor="end" class="dvc-axis-title">Tuổi</text></svg>`;
}

/** Khối `<figure>` hoàn chỉnh (hoặc '' khi không đủ điểm để vẽ). */
export function bieuDoDaiVanHtml(daiVan: DvInput[], namNay?: number): string {
  if (!chartGeometry(daiVan, WIDE)) return '';
  return `<figure class="dvc" aria-label="${TITLE}"><figcaption class="dvc-cap">${TITLE}</figcaption><div class="dvc-box">${svg('dvc-w', WIDE, daiVan, namNay, false)}${svg('dvc-n', NARROW, daiVan, namNay, true)}</div><p class="dvc-note">${esc(DESC)}</p></figure>`;
}

export const CSS_BIEU_DO = `.dvc{margin:20px 0 8px}.dvc-cap{font-weight:600;margin-bottom:6px;color:var(--navy)}.dvc-box{container-type:inline-size}
.dvc-svg{display:block;width:100%;height:auto;font-family:Arial,sans-serif}.dvc-narrow{display:none}
@container (max-width:560px){.dvc-wide{display:none}.dvc-narrow{display:block}}
.dvc-grid line{stroke:var(--blt);stroke-width:1}.dvc-grid line.dvc-axis{stroke:var(--lt)}
.dvc-tick,.dvc-range,.dvc-axis-title{fill:var(--lt);font-size:11px}.dvc-narrow .dvc-tick,.dvc-narrow .dvc-range,.dvc-narrow .dvc-axis-title{font-size:10px}
.dvc-area{fill:var(--navy);fill-opacity:.06}.dvc-line{fill:none;stroke:var(--mid);stroke-width:2;stroke-linejoin:round}
.dvc-dot{stroke:#fff;stroke-width:2}.dvc-dot.dvc-hi{fill:var(--ok)}.dvc-dot.dvc-mid{fill:var(--navy)}.dvc-dot.dvc-lo{fill:var(--bad)}
.dvc-ring{fill:none;stroke:var(--gold-b);stroke-width:2}.dvc-score{fill:var(--navy);font-size:13px;font-weight:600}.dvc-narrow .dvc-score{font-size:11.5px}
.dvc-cur .dvc-range,.dvc-now{fill:var(--gold);font-weight:600}.dvc-now{font-size:11px}.dvc-note{color:var(--lt);font-size:13px;margin:6px 0 0}`;
