// Engine loader + computeChart, plain ESM so that BOTH the Next.js app (lib/engine.ts)
// and scripts/golden.mjs run the very same code. `dir` is any directory holding the six
// engine files by basename: vendor/engine/ in the app, a `git show` extract of app-tuvi
// in the golden test.
//
// Pattern copied from app-tuvi lib/engine/laso.ts: pchip + engine + format are concatenated
// into ONE new Function so that formatLaSoV2 resolves STAR_DATA (a top-level const of the
// engine) as a free variable. A private fake `window` keeps globalThis clean.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const GIO_HOURS = [23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21];
export const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

export class ChartError extends Error {
  /** @param {'INVALID_INPUT'|'OUT_OF_RANGE'|'ENGINE'} code */
  constructor(code, message) {
    super(message);
    this.name = 'ChartError';
    this.code = code;
  }
}

/** Current "year being viewed" in VN time, same formula as app-tuvi lib/engine/namxem.ts. */
export function currentNamXem() {
  return Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date()),
  );
}

function loadCjs(code, deps) {
  const mod = { exports: {} };
  new Function('module', 'require', code)(mod, (id) => {
    const k = id.replace(/^\.\//, '');
    if (!deps || !deps[k]) throw new Error('engine-core: unexpected require ' + id);
    return deps[k];
  });
  return mod.exports;
}

/**
 * @param {string | Record<string, string>} src  a directory holding the six files by basename, or a table
 *   {basename -> path} when the files live in different folders (app-tuvi: public/ and public/tools-shared/).
 */
export function createEngine(src) {
  const rd = (f) => {
    const path = typeof src === 'string' ? join(src, f) : src[f];
    if (!path) throw new Error('engine-core: no path for ' + f);
    return readFileSync(path, 'utf8');
  };
  const win = {
    location: {
      protocol: 'https:',
      hostname: 'hororacle.com',
      host: 'hororacle.com',
      port: '',
      href: 'https://hororacle.com/',
      pathname: '/',
      search: '',
      hash: '',
    },
  };
  // `Pchip` is shadowed as undefined: tuvi-laso-format.js reads it as a free variable (pchip.js only sets
  // window.Pchip on the private fake window), so without this the text would depend on whatever the process put
  // on the real globalThis. Undefined = the output Hororacle has always had (the optional Pchip lines are skipped).
  const E = new Function(
    'window',
    'globalThis',
    'Pchip',
    rd('pchip.js') +
      '\n' +
      rd('tuvi-ansao-engine.js') +
      '\n' +
      rd('tuvi-laso-format.js') +
      '\nreturn{convertDuongToAm,anSaoLaSo,formatLaSoV2:window.formatLaSoV2,danhGiaSaoLuu,matchVanHanData,STAR_DATA};',
  )(win, win, undefined);
  const VnTimezone = loadCjs(rd('vn-timezone.js'));
  const NoiSinh = loadCjs(rd('noi-sinh.js'), { 'vn-timezone.js': VnTimezone });
  const AmDuong = loadCjs(rd('am-duong.js'));

  function validate(inp) {
    const { y, m, d, hour, minute, gender } = inp;
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (
      !int(y, 1, 9999) ||
      !int(m, 1, 12) ||
      !int(d, 1, 31) ||
      !int(hour, 0, 23) ||
      !int(minute ?? 0, 0, 59)
    ) {
      throw new ChartError('INVALID_INPUT', 'Invalid birth date or time.');
    }
    if (gender !== 'nam' && gender !== 'nu')
      throw new ChartError('INVALID_INPUT', 'gender must be "nam" or "nu".');
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const maxDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    if (d > maxDay) throw new ChartError('INVALID_INPUT', 'Day does not exist in that month.');
    if (y < MIN_YEAR || y > MAX_YEAR)
      throw new ChartError('OUT_OF_RANGE', `Birth year must be within ${MIN_YEAR}-${MAX_YEAR}.`);
  }

  /**
   * @param {{y:number,m:number,d:number,hour:number,minute?:number,gender:'nam'|'nu',country?:string,tz?:string,namXem?:number}} inp
   * Born in Vietnam (country 'VN' or empty): the app-tuvi path, only the hour is shifted
   * to the historical VN zone, the date stays. Elsewhere: NoiSinh.quyDoi gives (date, hour, calendar).
   */
  function computeChart(inp) {
    validate(inp);
    const minute = inp.minute ?? 0;
    const country = inp.country || 'VN';
    let y = inp.y,
      m = inp.m,
      d = inp.d,
      h,
      mi,
      lich;
    if (inp.asRecorded) {
      // Library profiles: the clock hour is read as recorded (no time-zone conversion), the
      // convention their commentary was verified against. Always the Vietnamese lunar calendar.
      h = inp.hour;
      mi = minute;
      lich = 'vn';
    } else if (country === 'VN') {
      const vn = VnTimezone.toVnHour(inp.hour, minute, 420, d, m, y);
      h = vn.h;
      mi = vn.m;
      lich = 'vn';
    } else {
      if (!NoiSinh.NUOC.some((n) => n[0] === country))
        throw new ChartError('INVALID_INPUT', 'Unknown country ' + country);
      let q;
      try {
        q = NoiSinh.quyDoi(
          { ngay: d, thang: m, nam: y, gio: inp.hour, phut: minute },
          country,
          inp.tz || undefined,
        );
      } catch (e) {
        throw new ChartError(
          'INVALID_INPUT',
          e instanceof Error ? e.message : 'Cannot convert birthplace time.',
        );
      }
      y = q.nam;
      m = q.thang;
      d = q.ngay;
      h = q.gio;
      mi = q.phut;
      lich = q.lich;
      if (y < MIN_YEAR || y > MAX_YEAR)
        throw new ChartError('OUT_OF_RANGE', `Birth year must be within ${MIN_YEAR}-${MAX_YEAR}.`);
    }
    const gioIdx = VnTimezone.hourMinToGioIdx(h, mi);
    const conv = E.convertDuongToAm(d, m, y, GIO_HOURS[gioIdx], lich);
    if (!conv || !conv.amLich)
      throw new ChartError('OUT_OF_RANGE', 'Date is outside the lunar table (1900-2100).');
    const al = conv.amLich;
    let ls;
    try {
      ls = E.anSaoLaSo({
        ngayAL: al.day,
        thangAL: al.month,
        namAL: al.year,
        canNam: conv.canNam,
        chiNam: conv.chiNam,
        gioIdx,
        gioitinh: inp.gender,
        namXem: inp.namXem ?? currentNamXem(),
      });
    } catch (e) {
      throw new ChartError('ENGINE', e instanceof Error ? e.message : 'Engine error');
    }
    if (!ls) throw new ChartError('ENGINE', 'Engine returned no chart.');
    if (!ls.chiNam) ls.chiNam = conv.chiNam; // same patch as app-tuvi laso.ts
    const key = `${al.year}-${al.month}-${al.day}-${gioIdx}-${inp.gender}-${lich}`;
    return {
      ls,
      key,
      birth: {
        day: inp.d,
        month: inp.m,
        year: inp.y,
        hour: inp.hour,
        minute,
        gender: inp.gender,
        country,
        tz: inp.tz || null,
      },
      lich,
      gioIdx,
      gioChi: CHI[gioIdx],
      amLich: al,
      canChi: conv.canChi,
      amDuongNam: conv.amDuongNam,
      text: () => E.formatLaSoV2(ls),
    };
  }

  return {
    computeChart,
    /** Raw engine functions, for composer/ (it reads the chart through them). */
    E,
    VnTimezone,
    NoiSinh,
    starNames: Object.keys(E.STAR_DATA),
    noiSinh: NoiSinh,
    vnTimezone: VnTimezone,
    amDuong: AmDuong,
    formatLaSoV2: E.formatLaSoV2,
  };
}
