// Đo ảnh hưởng của cách xếp bộ chính tinh (engine) lên điểm đại vận — CHỈ ĐO.
// Sau sửa 2026-12-03: bộ engine = cột [C] ⇒ phân bố 'hiện tại' phải trùng 'theo đặc tả', [C] = 0% đổi.
// Chạy từ gốc repo: node _thu-nghiem/do-bosao.mjs . 20   (step 20 = mẫu đều 1/20 khoá âm lịch; 1 = vét cạn, ~35 phút)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.argv[2];
const STEP = +(process.argv[3] || 1);
const g = globalThis;
g.window = g;
g.location = {
  protocol: 'https:',
  hostname: 'tuviminhbao.com',
  host: 'tuviminhbao.com',
  port: '',
  href: 'https://tuviminhbao.com/',
  pathname: '/',
  search: '',
  hash: '',
};
const src = [
  'public/tools-shared/pchip.js',
  'public/tuvi-ansao-engine.js',
  'public/tuvi-laso-format.js',
]
  .map((f) => readFileSync(join(ROOT, f), 'utf8'))
  .join('\n');
const E = new Function(
  'window',
  'globalThis',
  src +
    '\nreturn{anSaoLaSo,BO_CHINH_TINH,getBoSao:typeof getBoSao==="function"?getBoSao:null,getBoChinhTinhCung:typeof getBoChinhTinhCung==="function"?getBoChinhTinhCung:null};'
)(g, g);

// Bộ ĐANG chạy của engine: sau sửa 2026-12-03 là getBoChinhTinhCung(cung); trước đó là getBoSao(tuChinhStars)
const boEngine = (p) =>
  E.getBoChinhTinhCung ? E.getBoChinhTinhCung(p) : E.getBoSao(p.tuChinhStars || p.majorStars);

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const SCORE_BO = {
  'TPVT:TPVT': 2,
  'CNDL:CNDL': 2,
  'SPT:SPT': 2,
  'CN:CN': 2,
  'TPVT:SPT': 1.5,
  'SPT:TPVT': 1.5,
  'TPVT:CNDL': 1,
  'CNDL:TPVT': 1.5,
  'TPVT:CN': 0,
  'CN:TPVT': 1,
  'CNDL:SPT': 0.5,
  'SPT:CNDL': 0.5,
  'CNDL:CN': 0.5,
  'CN:CNDL': 1.5,
  'SPT:CN': 0,
  'CN:SPT': 0,
};
const boOf = (name) => {
  for (const [bo, list] of Object.entries(E.BO_CHINH_TINH)) if (list.includes(name)) return bo;
  return null;
};
// Cách B: chính tinh ĐẦU của chính cung (cách engine dùng ở phanTichDaiVanRules); VCD → null
const boB = (p) => boOf((p.majorStars || [])[0]?.ten);
// Cách B': như B, VCD thì mượn chính tinh đầu của cung xung chiếu
const boB2 = (p) => boB(p) ?? boOf((p.xungChieuCung?.majorStars || [])[0]?.ten);
// Cách C (theo đặc tả RAG "SYSTEM INSTRUCTIONS"): Mệnh + tam hợp (KHÔNG xung chiếu), xếp theo nhóm NHIỀU sao nhất; hoà → nhóm của chính tinh đầu tại cung, rồi tới thứ tự khai báo
const boC = (p) => {
  const cnt = {};
  for (const c of [p, ...(p.tamHopCungs || [])])
    for (const s of c.majorStars || []) {
      const b = boOf(s.ten);
      if (b) cnt[b] = (cnt[b] || 0) + 1;
    }
  const max = Math.max(0, ...Object.values(cnt));
  if (!max) return null;
  const top = Object.keys(E.BO_CHINH_TINH).filter((b) => cnt[b] === max);
  if (top.length === 1) return top[0];
  const own = boB(p);
  return top.includes(own) ? own : top[0];
};
const scoreBo = (a, b) => (a && b ? (SCORE_BO[a + ':' + b] ?? 1) : 1);
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const flag = (t) => (t >= 7 ? 'xanh' : t >= 4 ? 'vang' : 'do');
const tongVoi = (sc, sb) => {
  const nh = r2(sb + sc.nhanHoa.scoreSat);
  return r1(nh + (nh / 4) * sc.diaLoi.score + (nh / 4) * sc.thienThoi.score);
};

const S = {
  la: 0,
  dv: 0,
  sanityFail: 0,
  menhKhacB: 0,
  menhKhacB2: 0,
  distA: {},
  distB: {},
  mixedMenh: 0,
};
const V = {
  B: { doi: 0, sumAbs: 0, max: 0, doiMau: 0, laCoDoi: 0 },
  B2: { doi: 0, sumAbs: 0, max: 0, doiMau: 0, laCoDoi: 0 },
  C: { doi: 0, sumAbs: 0, max: 0, doiMau: 0, laCoDoi: 0 },
};
S.distC = {};
S.menhKhacC = 0;
let vidu = null;
let i = 0;
for (let y = 1984; y < 2044; y++) {
  const canNam = CAN[(y - 4) % 10],
    chiNam = CHI[(y - 4) % 12];
  for (let thang = 1; thang <= 12; thang++)
    for (let ngay = 1; ngay <= 30; ngay++)
      for (let gioIdx = 0; gioIdx < 12; gioIdx++)
        for (const gioitinh of ['nam', 'nu']) {
          if (i++ % STEP) continue;
          const ls = E.anSaoLaSo({
            ngayAL: ngay,
            thangAL: thang,
            namAL: y,
            canNam,
            chiNam,
            gioIdx,
            gioitinh,
            namXem: 2026,
          });
          const P = ls.palaces;
          const menh = P.find((p) => p.isMenh);
          const aMenh = boEngine(menh);
          const bMenh = boB(menh),
            b2Menh = boB2(menh);
          S.la++;
          S.distA[aMenh] = (S.distA[aMenh] || 0) + 1;
          S.distB[b2Menh] = (S.distB[b2Menh] || 0) + 1;
          if (aMenh !== bMenh) S.menhKhacB++;
          if (aMenh !== b2Menh) S.menhKhacB2++;
          const cMenh = boC(menh);
          S.distC[cMenh] = (S.distC[cMenh] || 0) + 1;
          if (aMenh !== cMenh) S.menhKhacC++;
          const boSet = new Set((menh.majorStars || []).map((s) => boOf(s.ten)));
          if (boSet.size > 1) S.mixedMenh++;
          const lacoDoi = { B: false, B2: false, C: false };
          for (const dv of (ls.daiVans || []).slice(0, 9)) {
            const sc = dv.scoring;
            if (!sc) continue;
            const pv = P[dv.cungIdx];
            S.dv++;
            // Kiểm chính mình: tính lại bằng bộ HIỆN TẠI phải ra đúng tong engine
            const aVan = boEngine(pv);
            if (tongVoi(sc, scoreBo(aMenh, aVan)) !== sc.tong) S.sanityFail++;
            for (const [k, fm, fv] of [
              ['B', bMenh, boB(pv)],
              ['B2', b2Menh, boB2(pv)],
              ['C', cMenh, boC(pv)],
            ]) {
              const t = tongVoi(sc, scoreBo(fm, fv));
              const d = Math.abs(t - sc.tong);
              if (d > 0.049) {
                V[k].doi++;
                V[k].sumAbs += d;
                lacoDoi[k] = true;
                if (d > V[k].max) V[k].max = d;
                if (flag(t) !== flag(sc.tong)) V[k].doiMau++;
                if (k === 'B2' && !vidu && d >= 2)
                  vidu = {
                    y,
                    thang,
                    ngay,
                    gioIdx,
                    gioitinh,
                    cungDV: pv.cungName,
                    menhSao: (menh.majorStars || []).map((s) => s.ten).join('+') || 'VCD',
                    aMenh,
                    b2Menh,
                    cu: sc.tong,
                    moi: t,
                  };
              }
            }
          }
          for (const k of ['B', 'B2', 'C']) if (lacoDoi[k]) V[k].laCoDoi++;
        }
}
const pct = (a, b) => ((100 * a) / b).toFixed(1) + '%';
console.log(JSON.stringify({ step: STEP, la: S.la, daiVan: S.dv, sanityFail: S.sanityFail }));
console.log('Bộ Mệnh engine đang chạy, phân bố:', S.distA);
console.log('Bộ Mệnh theo chính tinh tại Mệnh (VCD mượn xung chiếu):', S.distB);
console.log('Mệnh có 2 chính tinh khác bộ (vd Tử Phá):', pct(S.mixedMenh, S.la));
console.log(
  'Bộ Mệnh theo đặc tả (Mệnh+tam hợp, đa số):',
  S.distC,
  '· lá khác hiện tại:',
  pct(S.menhKhacC, S.la)
);
console.log(
  'Lá có bộ Mệnh hiện tại ≠ cách B :',
  pct(S.menhKhacB, S.la),
  "· ≠ cách B':",
  pct(S.menhKhacB2, S.la)
);
for (const k of ['B', 'B2', 'C'])
  console.log(
    `[${k}] đại vận đổi điểm: ${pct(V[k].doi, S.dv)} · chênh TB khi đổi: ${(V[k].sumAbs / (V[k].doi || 1)).toFixed(2)} · lớn nhất: ${V[k].max.toFixed(1)} · đổi màu xanh/vàng/đỏ: ${pct(V[k].doiMau, S.dv)} · lá có ≥1 đại vận đổi: ${pct(V[k].laCoDoi, S.la)}`
  );
console.log('Ví dụ chênh ≥2 điểm:', vidu);
