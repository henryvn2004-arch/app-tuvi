#!/usr/bin/env node
// ============================================================
// THỬ NGHIỆM luận giải RULE-BASED — script GHÉP.
//
// Nhận ngày sinh → engine an sao (public/tuvi-ansao-engine.js, nạp NGUYÊN như
// lib/engine/laso.ts) → bộ chọn deterministic → ghép khối văn viết sẵn trong
// thu-vien.json → in bản luận Markdown. KHÔNG gọi LLM.
//
// Chạy (từ gốc repo):
//   node _thu-nghiem/rule-based/ghep.mjs                       # lá số test mặc định
//   node _thu-nghiem/rule-based/ghep.mjs 9 5 1984 1 45 nam     # ngày tháng năm giờ phút giới
//   ... --out <file.md>   ghi ra file   · --log  in nhật ký bộ chọn ra stderr
//
// Mọi con số (cung, sao, độ sáng, tứ hoá, Tuần/Triệt, điểm đại vận, sao lưu,
// nhãn "Luận sao") đều ĐỌC từ engine/formatter. Script chỉ: chọn khối, sắp
// thứ tự, điền chỗ trống, bắn luật câu lật/hook.
// ============================================================

import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');

// ── Tham số ──────────────────────────────────────────────────
const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const optVal = (f) => (argv.indexOf(f) >= 0 ? argv[argv.indexOf(f) + 1] : null);
const pos = argv.filter(
  (a, i) => !a.startsWith('--') && !(i > 0 && ['--out', '--log'].includes(argv[i - 1]))
);
const [D, M, Y, H, MI, G] = pos.length >= 6 ? pos : ['9', '5', '1984', '1', '45', 'nam'];
const birth = {
  day: +D,
  month: +M,
  year: +Y,
  hour: +H,
  minute: +MI,
  gender: G === 'nu' ? 'nu' : 'nam',
};
const LOG = [];
const log = (...a) => LOG.push(a.join(' '));

// ── Nạp engine (cùng cách lib/engine/laso.ts::loadEngine) ────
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
    '\nreturn{convertDuongToAm,anSaoLaSo,formatLaSoV2:window.formatLaSoV2,danhGiaSaoLuu,matchVanHanData,STAR_DATA};'
)(g, g);
const tz = { exports: {} };
new Function('module', readFileSync(join(ROOT, 'public/tools-shared/vn-timezone.js'), 'utf8'))(tz);
process.removeAllListeners('warning'); // cảnh báo 'MODULE_TYPELESS' khi nạp .ts
const { currentNamXem } = await import(join(ROOT, 'lib/engine/namxem.ts'));

const NAM_XEM = currentNamXem();
const GIO_HOURS = [23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21];
const gioIdx = tz.exports.hourMinToGioIdx(birth.hour, birth.minute);
const conv = E.convertDuongToAm(birth.day, birth.month, birth.year, GIO_HOURS[gioIdx], 'vn');
const AL = conv.amLich;
const ls = E.anSaoLaSo({
  ngayAL: AL.day,
  thangAL: AL.month,
  namAL: AL.year,
  canNam: conv.canNam,
  chiNam: conv.chiNam,
  gioIdx,
  gioitinh: birth.gender,
  namXem: NAM_XEM,
});
const lasoText = E.formatLaSoV2(ls);
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

// ── Thư viện + dữ liệu cổ thư ────────────────────────────────
const TV = JSON.parse(readFileSync(join(HERE, 'thu-vien.json'), 'utf8'));
const CC_ALL = JSON.parse(readFileSync(join(ROOT, 'public/cach_cuc_all.json'), 'utf8'));
const MISSING = [];
const USED = new Set();
function blk(group, key) {
  const b = TV[group] && TV[group][key];
  if (!b) {
    MISSING.push(`${group} :: ${key}`);
    return null;
  }
  USED.add(`${group}::${key}`);
  return b;
}

// ── Biến điền chỗ trống (KHÔNG phải nội dung luận) ───────────
const VARS =
  birth.gender === 'nam'
    ? { xung: 'anh', Xung: 'Anh', ban_doi: 'vợ', Ban_doi: 'Vợ' }
    : { xung: 'chị', Xung: 'Chị', ban_doi: 'chồng', Ban_doi: 'Chồng' };
function fill(t, extra = {}) {
  if (!t) return '';
  const v = { ...VARS, ...extra };
  return t.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : m));
}

// ── Dữ liệu từng cung, đọc từ engine ─────────────────────────
const LUC_SAT = ['Kình Dương', 'Đà La', 'Hỏa Tinh', 'Linh Tinh', 'Địa Không', 'Địa Kiếp'];
const BAC = { 'Tốt rõ': 5, Khá: 4, 'Trung bình': 3, Yếu: 2, 'Xấu rõ': 1 };
const labelOf = {};
for (const m of lasoText.matchAll(
  /^\[([^\]]+)\] (\S+)[^|]*\| Luận sao: (Tốt rõ|Khá|Trung bình|Yếu|Xấu rõ) \(w:([+-]?[\d.]+)\)/gm
)) {
  labelOf[m[1]] = { bac: m[3], w: parseFloat(m[4]) };
}
const P = {};
for (const p of ls.palaces) {
  const names = p.stars.map((s) => s.ten);
  P[p.cungName] = {
    raw: p,
    ten: p.cungName,
    chi: p.diaChi,
    idx: p.idx,
    chinh: p.majorStars.map((s) => ({ ten: s.ten, sang: s.brightness || '', hoa: s.hoa || null })),
    sao: names,
    sat: p.stars
      .filter((s) => LUC_SAT.includes(s.ten))
      .map((s) => ({ ten: s.ten, sang: s.brightness || '' })),
    tuan: names.includes('Tuần'),
    triet: names.includes('Triệt'),
    hoa: p.stars.filter((s) => s.hoa).map((s) => ({ hoa: s.hoa, sao: s.ten })),
    tamHop: (p.tamHopCungs || []).map((x) => x.cungName),
    xung: p.xungChieuCung ? p.xungChieuCung.cungName : null,
    giap: [ls.palaces[(p.idx + 11) % 12].cungName, ls.palaces[(p.idx + 1) % 12].cungName],
    bac: labelOf[p.cungName]?.bac || 'Trung bình',
    w: labelOf[p.cungName]?.w ?? 0,
    isMenh: p.isMenh,
    isThan: p.isThan,
  };
}
const MENH = Object.values(P).find((x) => x.isMenh);
const THAN = Object.values(P).find((x) => x.isThan);
const scope = (c, pv) => {
  const x = P[c];
  if (pv === 'dong_cung') return [c];
  if (pv === 'xung_chieu') return [c, x.xung];
  if (pv === 'giap_cung') return x.giap;
  return [c, ...x.tamHop, x.xung]; // tam_hop / hoi_hop = tam phương tứ chính
};
const starsIn = (cungs) => cungs.flatMap((c) => P[c].sao);
const brightOf = (cungs, ten) => {
  for (const c of cungs) {
    const s = P[c].raw.stars.find((x) => x.ten === ten);
    if (s) return s.brightness || '';
  }
  return '';
};

// ── Ứng viên cách cục ────────────────────────────────────────
// Hệ số phạm vi theo đề bài.
const PV_HS = { dong_cung: 1.0, xung_chieu: 0.8, tam_hop: 0.6, hoi_hop: 0.6, giap_cung: 0.5 };
// Cách cục do ENGINE đặt tên (ls.cachCuc) KHÔNG có trong cach_cuc_all.json ⇒ không
// có doManh/phamVi. Bảng dưới gán meta cho từng tên (đọc từ mô tả của chính engine).
// doManh suy từ nhóm engine: quy_cuc 5 · phu_cuc 4 · ban_tien/hung 4–5 · than_cu/menh_co_ban 3 · tap 2.
const ENGINE_META = {
  'Tài Ấm Giáp Ấn': {
    doManh: 4,
    pv: 'giap_cung',
    loai: 'tốt',
    sao: ['Thiên Tướng', 'Thiên Lương'],
  },
  'Phủ Tướng Triều Viên': {
    doManh: 5,
    pv: 'hoi_hop',
    loai: 'tốt',
    sao: ['Thiên Phủ', 'Thiên Tướng'],
  },
  'Khoa Quyền Lộc Củng': {
    doManh: 5,
    pv: 'hoi_hop',
    loai: 'tốt',
    sao: ['Hóa Khoa', 'Hóa Quyền', 'Hóa Lộc'],
  },
  'Phúc Tinh Thủ Mệnh': { doManh: 4, pv: 'dong_cung', loai: 'tốt', sao: ['Thiên Tướng'] },
  'Thuận Lý — Dương cư Dương vị / Âm cư Âm vị': {
    doManh: 3,
    pv: 'dong_cung',
    loai: 'tốt',
    sao: [],
  },
  'Vũ Khúc Minh Tài Bạch': { doManh: 4, pv: 'dong_cung', loai: 'tốt', sao: ['Vũ Khúc'] },
  'Hóa Kỵ Tử Tức': { doManh: 4, pv: 'dong_cung', loai: 'xấu', sao: ['Hóa Kỵ'] },
  'Thiên Mã Phu Thê': { doManh: 3, pv: 'dong_cung', loai: 'trung', sao: ['Thiên Mã'] },
  'Thân Cư Phúc Đức — Phúc Thọ': { doManh: 3, pv: 'dong_cung', loai: 'tốt', sao: [] },
  'Nhật Nguyệt Chiếu Bích': {
    doManh: 4,
    pv: 'xung_chieu',
    loai: 'tốt',
    sao: ['Thái Dương', 'Thái Âm'],
  },
  'Triệt Đáo Kim Cung': { doManh: 3, pv: 'dong_cung', loai: 'tốt', sao: ['Triệt'] },
  'Hóa Lộc Tại Quan Lộc': { doManh: 4, pv: 'dong_cung', loai: 'tốt', sao: ['Hóa Lộc'] },
  'Tuần Triệt Nô Bộc': { doManh: 3, pv: 'dong_cung', loai: 'trung', sao: ['Tuần', 'Triệt'] },
  'Đào Hoa Nhập Nô Bộc': { doManh: 3, pv: 'dong_cung', loai: 'xấu', sao: ['Đào Hoa'] },
  'Tuần Triệt Giải Tật Ách': { doManh: 4, pv: 'dong_cung', loai: 'tốt', sao: ['Tuần', 'Triệt'] },
};
const STAR_NAMES = Object.keys(E.STAR_DATA);
// Dòng engine dạng "[Sao A, Sao B] tóm tắt" → tìm ĐÚNG mục cach_cuc_all: cùng tóm tắt VÀ cùng bộ sao
// (nhiều mục trùng tóm tắt, vd "Bị trách oán." của cả "Hạn gặp Phượng Các" lẫn "Liêm Tham Phượng").
function joinCC(line, loc) {
  const m = line.match(/^\[([^\]]*)\]\s*/);
  const pre = m ? m[1].split(',').map((x) => x.trim()) : [];
  const t = line.replace(/^\[[^\]]*\]\s*/, '');
  const same = (e) => (e.sao || []).length === pre.length && pre.every((x) => e.sao.includes(x));
  const c = CC_ALL.filter((e) => e.tomTat === t && loc(e));
  return { t, e: c.find(same) || c[0] || null };
}

// Độ đặc thù: (1) nhiều sao khớp hơn thì cao hơn; (2) sao phụ trợ có mặt thì cao hơn;
// (3) trái ngược độ sáng (tên/tóm tắt nói "sáng sủa" mà sao hãm, hoặc "mờ ám" mà
// sao miếu/vượng/đắc) hay đòi "gặp nhiều sát tinh" mà tam phương < 2 sát ⇒ 0 (loại).
function dacThu(e, cung) {
  const sc = scope(cung, e.pv);
  const chinhSao = e.sao.filter(
    (s) => STAR_NAMES.includes(s) && E.STAR_DATA[s].type === 'chính tinh'
  );
  const txt = `${e.ten} ${e.tomTat || ''} ${e.dieuKien || ''}`;
  const sangs = chinhSao.map((s) => brightOf(sc, s)).filter(Boolean);
  if (/nhiều sao mờ ám/i.test(txt)) {
    // "gặp nhiều sao mờ ám" nói về sao KHÁC ⇒ đếm sao hãm trong tam phương tứ chính
    const nHam = scope(cung, 'tam_hop')
      .flatMap((c) => P[c].raw.stars)
      .filter((s) => s.brightness === 'Hãm').length;
    if (nHam < 3) return { f: 0, ly_do: `đòi nhiều sao mờ ám mà tam phương chỉ ${nHam} sao hãm` };
  } else if (sangs.length) {
    if (/sáng sủa|miếu|vượng/i.test(txt) && !/mờ ám/i.test(txt) && sangs.every((b) => b === 'Hãm'))
      return { f: 0, ly_do: 'đòi sáng mà sao hãm' };
    if (
      /mờ ám|hãm/i.test(txt) &&
      !/sáng sủa/i.test(txt) &&
      sangs.every((b) => ['Miếu', 'Vượng', 'Đắc'].includes(b))
    )
      return { f: 0, ly_do: 'đòi mờ ám mà sao sáng' };
  }
  const tp = starsIn(scope(cung, 'tam_hop'));
  const nSatTp = LUC_SAT.filter((s) => tp.includes(s)).length;
  if (/(nhiều|gặp|hội).{0,12}(sát tinh|Sát tinh)/.test(txt) && nSatTp < 2)
    return { f: 0, ly_do: `đòi sát tinh mà tam phương chỉ ${nSatTp}` };
  let f = 1 + 0.1 * Math.max(0, e.sao.length - 1);
  const pt = (e.saoPhuTro || []).filter((s) => STAR_NAMES.includes(s) || s === 'Sát tinh');
  if (pt.length) {
    const have = pt.filter((s) => (s === 'Sát tinh' ? nSatTp > 0 : starsIn(sc).includes(s))).length;
    f *= 0.6 + 0.4 * (have / pt.length);
  }
  return { f: Math.round(f * 100) / 100, ly_do: '' };
}

function dkVerifiable(e, cung) {
  // Giống chính sách của matcher engine: chỉ nhận điều kiện kiểm được.
  const dk = e.dieuKien || '';
  if (!dk) return true;
  const sc = scope(cung, e.pv);
  if (/sáng sủa/i.test(dk))
    return e.sao.some((s) => ['Miếu', 'Vượng', 'Đắc'].includes(brightOf(sc, s)));
  if (/mờ ám/i.test(dk)) return e.sao.some((s) => brightOf(sc, s) === 'Hãm');
  const chis = dk
    .replace(/cung\s+(Mệnh|Thân)/gi, '')
    .match(/(Tý|Sửu|Dần|Mão|Thìn|Tỵ|Ngọ|Mùi|Thân|Dậu|Tuất|Hợi)/g);
  if (chis) return /tại/.test(dk) && chis.includes(P[cung].chi);
  if (/Tuổi|nữ|nam|Mệnh\s+(Kim|Mộc|Thủy|Hỏa|Thổ)|không gặp/i.test(dk)) return false;
  const mention = STAR_NAMES.filter((s) => dk.includes(s));
  return mention.every((s) => e.sao.includes(s));
}

function ungVien(cung) {
  const out = [];
  // (i) cách cục engine đặt tên
  for (const c of ls.cachCuc || []) {
    if (
      !String(c.cung || '')
        .split('/')
        .includes(cung)
    )
      continue;
    const m = ENGINE_META[c.ten];
    if (!m) {
      log(`[thiếu meta engine] ${c.ten}`);
      continue;
    }
    out.push({ nguon: 'engine', khoa: c.ten, ten: c.ten, tomTat: c.moTa, ...m, saoPhuTro: [] });
  }
  // (ii) mẫu CACH_CUC_DATA engine đã khớp (cachCucTungCung) ⇒ nối sang cach_cuc_all để lấy doManh/phamVi
  for (const line of (ls.cachCucTungCung || {})[cung] || []) {
    const { e } = joinCC(line, (x) =>
      String(x.cung)
        .split(',')
        .map((s) => s.trim())
        .some((k) => k === cung || (k === 'Thân' && P[cung].isThan))
    );
    if (!e) continue;
    out.push({
      nguon: 'engine-mau',
      khoa: `${e.ten}|${e.cung}`,
      ten: e.ten,
      tomTat: e.tomTat,
      doManh: e.doManh,
      pv: e.phamVi,
      loai: e.loai,
      sao: e.sao,
      saoPhuTro: e.saoPhuTro,
      dieuKien: e.dieuKien,
      nguonSach: e.nguon,
    });
  }
  // (iii) phạm vi engine KHÔNG nạp (hoi_hop, giap_cung) — khớp sao trên vị trí engine đã an
  for (const e of CC_ALL) {
    if (!['hoi_hop', 'giap_cung'].includes(e.phamVi)) continue;
    if (
      !String(e.cung)
        .split(',')
        .map((s) => s.trim())
        .includes(cung)
    )
      continue;
    const sao = (e.sao || []).filter((s) => STAR_NAMES.includes(s) || /^Hóa /.test(s));
    if (!sao.length || sao.length !== e.sao.length) continue;
    const sc = scope(cung, e.phamVi);
    const hoaIn = sc.flatMap((c) => P[c].hoa.map((h) => 'Hóa ' + h.hoa));
    if (!sao.every((s) => starsIn(sc).includes(s) || hoaIn.includes(s))) continue;
    if (!dkVerifiable({ ...e, pv: e.phamVi }, cung)) continue;
    out.push({
      nguon: 'cach_cuc_all',
      khoa: `${e.ten}|${e.cung}`,
      ten: e.ten,
      tomTat: e.tomTat,
      doManh: e.doManh,
      pv: e.phamVi,
      loai: e.loai,
      sao: e.sao,
      saoPhuTro: e.saoPhuTro,
      dieuKien: e.dieuKien,
      nguonSach: e.nguon,
    });
  }
  // chấm điểm
  const seen = new Set();
  return out
    .filter((x) => (seen.has(x.khoa) ? false : seen.add(x.khoa)))
    .map((x) => {
      const d = dacThu(x, cung);
      const diem = Math.round(x.doManh * (PV_HS[x.pv] || 0.6) * d.f * 100) / 100;
      return { ...x, dacThu: d.f, loai_bo: d.ly_do, diem };
    })
    .sort((a, b) => b.diem - a.diem);
}

const NGUONG = 2.0; // ngưỡng "vượt" cho cả tốt lẫn xấu (luật câu lật R4)
function chonCach(cung) {
  const all = ungVien(cung);
  const ok = all.filter((x) => x.diem > 0);
  const topTot = ok.find((x) => x.loai === 'tốt');
  const topXau = ok.find((x) => x.loai === 'xấu');
  let than = [],
    lat = null;
  if (topTot && topXau && topTot.diem >= NGUONG && topXau.diem >= NGUONG) {
    const [a, b] = topTot.diem >= topXau.diem ? [topTot, topXau] : [topXau, topTot];
    than = [a];
    lat = b;
  } else if (ok.length) {
    than = [ok[0]];
  }
  if (than.length) {
    const a = than[0];
    // khối thứ hai: cùng chiều, đủ mạnh, KHÔNG trùng ≥2 sao với khối đầu (tránh nói lại một ý);
    // hoặc một cách 'trung' mạnh hơn cả khối đầu (luật R4 đã kéo khối đầu theo chiều tốt/xấu)
    const second =
      ok.find(
        (x) =>
          x !== a &&
          x !== lat &&
          x.loai === a.loai &&
          x.diem >= Math.max(1.2, a.diem * 0.6) &&
          x.sao.filter((s) => a.sao.includes(s)).length < 2
      ) || ok.find((x) => x !== a && x !== lat && x.loai === 'trung' && x.diem > a.diem);
    if (second) than.push(second);
  }
  return { all, than, lat };
}

// ── Câu lật ─────────────────────────────────────────────────
function latRules(cung, sel) {
  const x = P[cung];
  const out = [];
  const tot = sel.than.find((c) => c.loai === 'tốt');
  // R1: cách tốt mạnh + Hóa Kỵ / sát tinh mạnh cùng cung hoặc tam phương
  if (tot && tot.diem >= NGUONG) {
    const ky = x.hoa.find((h) => h.hoa === 'Kỵ');
    const satDong = x.sat;
    const tp = starsIn(scope(cung, 'tam_hop'));
    const satTp = LUC_SAT.filter((s) => tp.includes(s));
    let ly = null;
    if (ky) ly = { loai: 'ky_dong_cung', sao: ky.sao };
    else if (satDong.length)
      ly = { loai: 'sat_dong_cung', sao: satDong.map((s) => s.ten).join(', ') };
    else if (satTp.length >= 3) ly = { loai: 'sat_tam_phuong', sao: satTp.join(', ') };
    if (ly)
      out.push({ luat: 'R1', key: `R1|${ly.loai}`, slots: { cach: tot.ten, sao_xau: ly.sao } });
  }
  // R3: chính tinh miếu/vượng gặp Tuần/Triệt đồng cung
  const mv = x.chinh.filter((s) => ['Miếu', 'Vượng'].includes(s.sang));
  if (mv.length && (x.tuan || x.triet)) {
    out.push({
      luat: 'R3',
      key: `R3|${x.triet ? 'Triệt' : 'Tuần'}`,
      slots: {
        sao: mv.map((s) => s.ten).join(', '),
        do_sang: mv.map((s) => s.sang.toLowerCase()).join('/'),
        tt: x.triet ? 'Triệt' : 'Tuần',
      },
    });
  }
  // R4: top tốt và top xấu cùng vượt ngưỡng
  if (sel.lat)
    out.push({
      luat: 'R4',
      key: `R4|${sel.lat.loai === 'tốt' ? 'tot' : 'xau'}`,
      slots: { cach: sel.lat.ten },
      cach: sel.lat,
    });
  // Tối đa MỘT câu lật mỗi cung — ưu tiên R4 (đối trọng cách cục) > R1 (Kỵ/sát) > R3 (Tuần/Triệt)
  const UT = { R4: 0, R1: 1, R3: 2 };
  return out.sort((a, b) => UT[a.luat] - UT[b.luat]).slice(0, 1);
}

// ── Hook cuối phần ──────────────────────────────────────────
const THU_TU = [
  'Mệnh',
  'Phụ Mẫu',
  'Phúc Đức',
  'Điền Trạch',
  'Quan Lộc',
  'Nô Bộc',
  'Thiên Di',
  'Tật Ách',
  'Tài Bạch',
  'Tử Tức',
  'Phu Thê',
  'Huynh Đệ',
];
const SEL = {};
function hookFor(cung) {
  const x = P[cung];
  const done = THU_TU.slice(0, THU_TU.indexOf(cung) + 1);
  const cands = [...x.tamHop.map((c) => ({ c, qh: 'tam_hop' })), { c: x.xung, qh: 'xung_chieu' }]
    .map((o) => ({
      ...o,
      tin_hieu: Math.abs(P[o.c].w) + 0.5 * (SEL[o.c]?.than[0]?.diem || 0),
      sau: !done.includes(o.c),
    }))
    .sort((a, b) => b.sau - a.sau || b.tin_hieu - a.tin_hieu);
  const t = cands[0];
  return { ...t, key: `${t.qh}|${t.c}|${P[t.c].bac}` };
}

// ── Chọn trước cho cả 12 cung (hook cần điểm cung đích) ──────
for (const c of THU_TU) SEL[c] = chonCach(c);

// ── Dựng bản luận ───────────────────────────────────────────
const out = [];
const wc = (s) =>
  s
    .replace(/[#*_>|`\[\]()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
const parity = (AL.month + AL.day) % 2;
const fired = { lat: [], hook: [] };

const napHanh = ls.napAmHanh;
const cucHanh = (String(ls.cuc).match(/(Kim|Mộc|Thủy|Hỏa|Thổ)/) || [])[1];
const SINH = { Kim: 'Thủy', Thủy: 'Mộc', Mộc: 'Hỏa', Hỏa: 'Thổ', Thổ: 'Kim' };
const KHAC = { Kim: 'Mộc', Mộc: 'Thổ', Thổ: 'Thủy', Thủy: 'Hỏa', Hỏa: 'Kim' };
const menhCuc =
  napHanh === cucHanh
    ? 'dong'
    : SINH[napHanh] === cucHanh
      ? 'menh_sinh_cuc'
      : SINH[cucHanh] === napHanh
        ? 'cuc_sinh_menh'
        : KHAC[napHanh] === cucHanh
          ? 'menh_khac_cuc'
          : 'cuc_khac_menh';
const ttNhom = (re) => {
  const m = lasoText.match(re);
  return m ? m[1] : null;
};
const nhomMenh = ttNhom(/Vòng Thái Tuế tại Mệnh: [^(]+\(Nhóm (\d)/);
const nhomThan = ttNhom(/Vòng Thái Tuế tại Thân[^:]*: [^(]+\(Nhóm (\d)/);
const chinhTxt = (x) =>
  x.chinh.length
    ? x.chinh
        .map(
          (s) =>
            `${s.ten}${s.sang ? ' ' + s.sang.toLowerCase() : ''}${s.hoa ? ' hoá ' + s.hoa : ''}`
        )
        .join(', ')
    : 'vô chính diệu';

out.push(
  `# Luận giải lá số — ${birth.gender === 'nam' ? 'Nam' : 'Nữ'}, ${String(birth.day).padStart(2, '0')}/${String(birth.month).padStart(2, '0')}/${birth.year} dương lịch, giờ ${CHI[gioIdx]}`
);
out.push(
  `> Bản ghép tự động từ thư viện khối văn (thử nghiệm rule-based, không gọi mô hình ngôn ngữ cho riêng lá số này). Âm lịch ${AL.day}/${AL.month} năm ${conv.canNam} ${conv.chiNam} · bản mệnh ${napHanh} · ${ls.cuc} · Mệnh tại ${MENH.chi} (${chinhTxt(MENH)}) · Thân cư ${THAN.ten} tại ${THAN.chi} (${chinhTxt(THAN)}) · năm xem ${NAM_XEM}.`
);

// ── Phần mở: tổng quan Mệnh–Thân ──
out.push(`\n## Tổng quan Mệnh – Thân`);
{
  const nenM = blk('nen', nenKey('Mệnh'));
  const para = [];
  if (nenM) para.push(fill(nenM.mo[parity]));
  const tc = blk('tong_quan', `than_cu|${THAN.ten}`);
  if (tc) para.push(fill(tc.van));
  out.push(para.join(' '));
  const mc = blk('tong_quan', `menh_cuc|${menhCuc}`);
  const tt = nhomMenh ? blk('tong_quan', `thai_tue|Mệnh|nhom${nhomMenh}`) : null;
  out.push(
    [mc && fill(mc.van, { menh: napHanh, cuc: ls.cuc }), tt && fill(tt.van)]
      .filter(Boolean)
      .join(' ')
  );
  // R2: Mệnh – Thân lệch ≥ 2 bậc
  const gap = BAC[MENH.bac] - BAC[THAN.bac];
  if (Math.abs(gap) >= 2) {
    const k = gap > 0 ? 'R2|menh_hon_than' : 'R2|than_hon_menh';
    const b = blk('lat', k);
    if (b) {
      out.push(
        fill(b.van, {
          bac_menh: MENH.bac.toLowerCase(),
          bac_than: THAN.bac.toLowerCase(),
          cung_than: THAN.ten,
        })
      );
      fired.lat.push({ cung: 'Tổng quan', luat: k });
    }
  }
  const tn = nhomThan ? blk('tong_quan', `thai_tue|Thân|nhom${nhomThan}`) : null;
  if (tn) out.push(fill(tn.van));
}

function nenKey(cung) {
  const x = P[cung];
  if (x.chinh.length)
    return `${cung}|${x.chinh
      .map((s) => s.ten)
      .sort()
      .join('+')}|${x.chi}`;
  const xc = P[x.xung];
  return `${cung}|VCD(${xc.chinh
    .map((s) => s.ten)
    .sort()
    .join('+')} @${xc.chi})|${x.chi}`;
}
function bienDieuKeys(cung) {
  const x = P[cung];
  const ks = [];
  for (const h of x.hoa.filter((h) => h.hoa === 'Kỵ')) ks.push(`hoa|Kỵ|${h.sao}|${cung}`);
  for (const s of x.sat) ks.push(`sat|${s.ten}|${cung}`);
  if (x.triet) ks.push(`tt|Triệt|${cung}`);
  if (x.tuan) ks.push(`tt|Tuần|${cung}`);
  for (const h of x.hoa.filter((h) => h.hoa !== 'Kỵ')) ks.push(`hoa|${h.hoa}|${h.sao}|${cung}`);
  return ks;
}
const PV_TXT = {
  dong_cung: 'ngay trong cung',
  xung_chieu: 'từ cung đối diện chiếu sang',
  tam_hop: 'trong thế tam hợp',
  hoi_hop: 'trong thế hội hợp',
  giap_cung: 'ở hai cung kẹp hai bên',
};

// ── 12 cung ──
const CUNG_LOG = {};
const DA_IN = {}; // khoá cách cục → cung đã in toàn văn
for (const cung of THU_TU) {
  const x = P[cung];
  const sel = SEL[cung];
  const nen = blk('nen', nenKey(cung));
  const top = sel.than[0];
  const topB = top ? blk('cach_cuc', top.khoa) : null;
  const pq = blk('phan_quyet', `${cung}|${x.bac}`);
  out.push(
    `\n## Cung ${cung} — ${x.chi}${x.isThan ? ' · Thân cư' : ''}${x.isMenh ? ' · Mệnh' : ''}`
  );
  out.push(`*Chính tinh: ${chinhTxt(x)} · xu hướng: ${x.bac.toLowerCase()}*`);
  const NHAN = {
    'Tốt rõ': 'TỐT',
    Khá: 'TỐT',
    'Trung bình': 'TRUNG TÍNH',
    Yếu: 'CẢNH BÁO',
    'Xấu rõ': 'CẢNH BÁO',
  };
  if (pq)
    out.push(
      `[${NHAN[x.bac]}] **${fill(topB && topB.y_chinh ? pq.co_cach : pq.khong_cach, { y_chinh: topB ? topB.y_chinh : '' })}**`
    );
  if (nen) {
    const qs = TV.cau_hoi[cung];
    nen.o.forEach((p, i) => out.push(`**${qs[i].nhan}.** ${fill(p)}`));
  }
  // cách cục
  for (const c of sel.than) {
    const b = blk('cach_cuc', c.khoa);
    if (!b) continue;
    if (DA_IN[c.khoa]) {
      const n = blk('noi', 'lap_lai_cach');
      if (n) out.push(fill(n.van, { cung_truoc: DA_IN[c.khoa], y_chinh: b.y_chinh, cach: c.ten }));
      continue;
    }
    DA_IN[c.khoa] = cung;
    out.push(fill(b.van, { pham_vi: PV_TXT[c.pv] }) + ` *(${c.ten})*`);
  }
  // biến điệu
  const bd = bienDieuKeys(cung)
    .map((k) =>
      TV.bien_dieu[`${k}|${x.chi}`] ? blk('bien_dieu', `${k}|${x.chi}`) : blk('bien_dieu', k)
    )
    .filter(Boolean)
    .map((b) => fill(b.van));
  if (bd.length) out.push(bd.join(' '));
  // câu lật
  const lats = latRules(cung, sel);
  for (const l of lats) {
    const b = blk('lat', l.key);
    if (!b) continue;
    let t = fill(b.van, l.slots);
    if (l.luat === 'R4') {
      const cb = blk('cach_cuc', l.cach.khoa);
      if (cb) t = fill(b.van, { ...l.slots, lat: fill(cb.lat) });
    }
    out.push(t);
    fired.lat.push({ cung, luat: l.key, slots: l.slots });
  }
  // hook
  const h = hookFor(cung);
  const hb = blk('hook', h.key);
  if (hb) {
    out.push(`→ ${fill(hb.van, { cung_dich: h.c })}`);
    fired.hook.push({ cung, ...h });
  }
  CUNG_LOG[cung] = {
    nen: nenKey(cung),
    bac: x.bac,
    w: x.w,
    ung_vien: sel.all.map(
      (c) =>
        `${c.ten} [${c.loai}·${c.pv}·dm${c.doManh}·đt${c.dacThu}${c.loai_bo ? '·LOẠI:' + c.loai_bo : ''}] = ${c.diem}`
    ),
    chon: sel.than.map((c) => c.ten),
    lat: sel.lat ? sel.lat.ten : null,
    bien_dieu: bienDieuKeys(cung),
    hook: `${h.qh} → ${h.c} (${P[h.c].bac})`,
  };
}

// ── Đại vận ──
out.push(`\n## Các đại vận`);
const DV = (ls.daiVans || []).slice(0, 9);
const DV_LOG = [];
const BO_DA_IN = new Set();
const vhPick = (p) => {
  const lines = E.matchVanHanData(
    p.raw,
    { napAmHanh: ls.napAmHanh, menhPalace: MENH.raw },
    birth.gender
  );
  const cands = [];
  for (const line of lines) {
    const { e } = joinCC(line, (x) => x.cung === 'Vận Hạn');
    if (!e) continue;
    const d = dacThu({ ...e, pv: 'dong_cung' }, p.ten);
    if (d.f === 0) {
      cands.push({ ten: e.ten, loai: e.loai, diem: 0, bo: d.ly_do });
      continue;
    }
    cands.push({ ten: e.ten, loai: e.loai, diem: Math.round(e.doManh * d.f * 100) / 100 });
  }
  return cands;
};
DV.forEach((dv, i) => {
  const p = P[ls.palaces[dv.cungIdx].cungName];
  const sc = dv.scoring;
  const nam0 = AL.year + dv.tuoiStart - 1,
    nam1 = AL.year + dv.tuoiEnd - 1;
  const dangDi = ls.daiVanHienTai && ls.daiVanHienTai.cungIdx === dv.cungIdx;
  const parts = [];
  const bc = blk('dai_van', `cung|${p.ten}`);
  if (bc) parts.push(fill(bc.van));
  const bf = blk('dai_van', `flag|${sc.flag}`);
  if (bf) parts.push(fill(bf.van[i % bf.van.length], { tong: sc.tong }));
  const boK = `bo|${sc.nhanHoa.boMenh}>${sc.nhanHoa.boVan}`;
  if (!BO_DA_IN.has(boK)) {
    const bb = blk('dai_van', boK);
    if (bb) parts.push(fill(bb.van));
    BO_DA_IN.add(boK);
  }
  const topC = SEL[p.ten].than[0];
  const tcb = topC ? blk('cach_cuc', topC.khoa) : null;
  if (tcb && tcb.y_dv) parts.push(fill(tcb.y_dv));
  const vh = vhPick(p).filter((v) => v.diem > 0);
  const tot = vh.filter((v) => v.loai === 'tốt').sort((a, b) => b.diem - a.diem)[0];
  const xau = vh.filter((v) => v.loai !== 'tốt').sort((a, b) => b.diem - a.diem)[0];
  const order = sc.flag === '🔴' ? [xau, tot] : [tot, xau];
  for (const v of order.filter(Boolean)) {
    const b = blk('dai_van', `vh|${v.ten}`);
    if (b) parts.push(fill(b.van));
  }
  out.push(
    `\n**${dv.tuoiStart}–${dv.tuoiEnd} tuổi (${nam0}–${nam1}) · đại vận tại ${p.ten} (${p.chi}) · điểm ${sc.tong}/10${dangDi ? ' · đang đi' : ''}.** ${parts.join(' ')}`
  );
  DV_LOG.push({
    tuoi: `${dv.tuoiStart}-${dv.tuoiEnd}`,
    cung: p.ten,
    tong: sc.tong,
    flag: sc.flag,
    bo: boK,
    vh_ung_vien: vhPick(p),
    vh_chon: order.filter(Boolean).map((v) => v.ten),
  });
});

// ── Năm xem ──
const SL = E.danhGiaSaoLuu(ls.palaces, NAM_XEM);
out.push(`\n## Năm ${NAM_XEM} (${SL.canNamXem} ${SL.chiNamXem}) — ${ls.tuoiXem} tuổi`);
{
  const th = ls.palaces[ls.tieuHanIdx].cungName;
  const dh = ls.palaces[ls.luuNienDaiHanIdx].cungName;
  const parts = [];
  const bt = blk('nam_xem', `tieu_han|${th}`);
  if (bt) parts.push(fill(bt.van, { nam: NAM_XEM, cung_dh: dh }));
  const MUC = { xau_nang: 0, trong_tam: 1, xau: 2, du_kien: 3 };
  const nong = (SL.diemNong || [])
    .slice()
    .sort((a, b) => MUC[a.muc] - MUC[b.muc])
    .slice(0, 3);
  const NX_LOG = [];
  for (const d of nong) {
    const sao =
      (d.text.match(/^(Lưu [^—(]+?)(?:\s+(gặp|đồng cung|—))/) || [])[1] || d.text.split(' — ')[0];
    const gap = (d.text.match(/gặp ([^—]+?) (đồng cung|án ngữ)/) || [])[1];
    const k = `luu|${sao.trim()}${gap ? ' gặp ' + gap.trim() : ''}|${d.muc}`;
    const b = blk('nam_xem', k);
    if (b) parts.push(fill(b.van, { cung: d.cung.replace(/ \(.*/, '') }));
    NX_LOG.push(k);
  }
  // Lưu Hóa Kỵ rơi vào cung có Hóa Lộc gốc ⇒ câu lật
  for (const [i, arr] of Object.entries(SL.theoCung || {})) {
    for (const s of arr) {
      if (s.ten !== 'Lưu Hóa Kỵ') continue;
      const c = ls.palaces[+i].cungName;
      if (P[c].hoa.some((h) => h.hoa === 'Lộc')) {
        // câu lật R5 THAY khối lưu Kỵ thường (cùng một ý, nói một lần)
        const l = blk('lat', 'R5|luu_ky_gap_loc_goc');
        if (l) {
          parts.push(fill(l.van, { cung: c, sao: s.sao }));
          fired.lat.push({ cung: `Năm ${NAM_XEM}`, luat: 'R5|luu_ky_gap_loc_goc' });
        }
      } else {
        const b = blk('nam_xem', `luu_hoa|Kỵ|${c}`);
        if (b) parts.push(fill(b.van, { sao: s.sao }));
      }
    }
  }
  const tq = (ls.cachCuc || []).filter((c) => c.cung === 'Tổng quát');
  for (const c of tq) {
    const b = blk('cach_cuc', c.ten);
    if (b) parts.push(fill(b.van));
  }
  out.push(parts.join(' '));
  LOG.push('NAM_XEM ' + JSON.stringify({ tieu_han: th, dai_han: dh, diem_nong: NX_LOG }));
}

const md = out.join('\n\n') + '\n';
const outFile = optVal('--out');
if (outFile) writeFileSync(outFile, md);
else process.stdout.write(md);

const report = {
  so_chu: wc(md.replace(/^>.*$/m, '')),
  so_khoi_dung: USED.size,
  thieu: MISSING,
  cung: CUNG_LOG,
  dai_van: DV_LOG,
  lat: fired.lat,
  hook: fired.hook.map((h) => `${h.cung} → ${h.qh} ${h.c} [${h.key}]`),
  ghi_chu: LOG,
};
if (optVal('--log')) writeFileSync(optVal('--log'), JSON.stringify(report, null, 1) + '\n');
process.stderr.write(
  `chữ=${report.so_chu} · khối dùng=${report.so_khoi_dung} · thiếu=${MISSING.length}\n`
);
