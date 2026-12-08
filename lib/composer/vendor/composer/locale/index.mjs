// composer/locale/index.mjs — bảng chữ khung của bộ ghép theo locale. vi = chuẩn; 5 locale kia là khung + bản nháp
// (trangThai 'nhap'). KHÔNG đồng nghĩa với "có thư viện": bán được locale nào do lib/composer-locales.ts quyết.
import vi from './vi.mjs';
import en from './en.mjs';
import zhHant from './zh-hant.mjs';
import ja from './ja.mjs';
import ko from './ko.mjs';
import es from './es.mjs';

export const BANG_LOCALE = Object.freeze({ vi, en, 'zh-hant': zhHant, ja, ko, es });
export const MA_LOCALE = Object.freeze(Object.keys(BANG_LOCALE));

/** Bảng chữ của một locale; mã lạ → lỗi (không lặng lẽ rơi về vi). */
export function layBang(locale = 'vi') {
  const b = BANG_LOCALE[locale];
  if (!b) throw new Error(`composer: không có bảng chữ cho locale "${locale}" (có: ${MA_LOCALE.join(', ')})`);
  return b;
}
