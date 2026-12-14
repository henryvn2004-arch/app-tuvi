// lib/pdf/luan-giai.tsx
// ============================================================
// Dựng PDF luận giải để gửi qua email — chạy thuần Node (@react-pdf/renderer,
// KHÔNG cần headless Chrome/Puppeteer), an toàn cho hàm serverless Vercel.
//
// Nội dung PDF là văn bản luận giải ĐÃ SINH RA (client gửi lên nguyên văn) —
// route này KHÔNG gọi lại LLM, KHÔNG tính lại lá số. Engine vẫn là nguồn số
// duy nhất; đây chỉ là một cách trình bày lại thứ đã hiển thị cho người dùng.
//
// 🔴 FONT — ĐỪNG bỏ `Font.register` dưới đây. Không đăng ký font thì
// @react-pdf/renderer rơi về Helvetica (Type1/WinAnsi chuẩn PDF, KHÔNG có
// glyph tiếng Việt) — bản trước lượt này chính xác đã hỏng kiểu đó: mọi PDF
// gửi qua `/api/luan-giai/email-pdf` từ trước tới giờ đọc ra "C ung M?nh"
// thay vì "Cung Mệnh" (đo bằng cách bóc content stream PDF thật — dấu mất
// hoàn toàn, không phải lỗi hiển thị của trình đọc). Route không throw,
// `email_log` vẫn ghi 'sent' — hỏng HOÀN TOÀN IM LẶNG, không ai báo.
// Đọc font trực tiếp từ đĩa (path string) qua fontkit — ĐÃ xác minh cách này
// chạy được (script Node độc lập, không qua Next): FontFile nhúng thật vào
// PDF, không còn `Helvetica` trong resource. Vercel cần
// `outputFileTracingIncludes` cho đúng route này để mang theo 2 file .ttf —
// xem next.config.mjs.
// Pragma: tsc/Next đã mặc định `react`; ghi rõ để trình biến đổi của Playwright (tests/pdf-cjk.spec.ts)
// không đổi JSX sang runtime riêng của nó — đổi là `renderToBuffer` nhận phần tử rỗng.
/** @jsxImportSource react */
import React from 'react';
import { join } from 'path';
import { Document, Page, Text, View, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer';
import type { Locale } from '@/lib/i18n/locales';
import { cjkFamiliesFor, needsCjk } from './cjk-font';
import { FRAME, TOOL_META_I18N, genderLabel, issuedDate, phanTitle } from './i18n';

const FONT_DIR = join(process.cwd(), 'public', 'fonts');
Font.register({
  family: 'BeVN',
  fonts: [
    { src: join(FONT_DIR, 'be-vietnam-pro-400.ttf'), fontWeight: 400 },
    { src: join(FONT_DIR, 'be-vietnam-pro-700.ttf'), fontWeight: 700 },
  ],
});
// @react-pdf/renderer tự động ngắt từ theo khoảng trắng — KHÔNG tự bật
// hyphenation cho tiếng Việt (không cần, từ tiếng Việt đơn âm tiết).
// Chữ Nhật/Trung KHÔNG có khoảng trắng giữa từ: cả đoạn là MỘT "từ" ⇒ không ngắt
// được dòng, tràn lề phải (i18n W18). Cắt "từ" có ký tự CJK thành từng ký tự, xen
// chuỗi RỖNG giữa hai ký tự: textkit coi phần `trim()===''` là KEO (glue) rộng 0 ⇒
// ngắt dòng ở đó KHÔNG chèn dấu '-'. Trả từng ký tự trần thì textkit coi là âm tiết
// và chèn '-' ở mỗi chỗ ngắt (đã thấy trên ảnh render thật). Tiếng Việt/Latin đi nhánh cũ.
Font.registerHyphenationCallback((word) =>
  needsCjk(word) ? Array.from(word).flatMap((c, i) => (i ? ['', c] : [c])) : [word],
);

const styles = StyleSheet.create({
  page: { paddingTop: 44, paddingBottom: 44, paddingHorizontal: 44, fontSize: 11, color: '#232323', lineHeight: 1.55, fontFamily: 'BeVN' },
  // ── Bìa ──
  coverPage: { padding: 56, fontFamily: 'BeVN', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' },
  coverTop: {},
  brandRow: { fontSize: 10, color: '#9A7B3A', letterSpacing: 3, marginBottom: 28, fontWeight: 700 },
  coverTitle: { fontSize: 26, color: '#061A2E', fontWeight: 700, marginBottom: 10, lineHeight: 1.3 },
  coverName: { fontSize: 15, color: '#061A2E', marginBottom: 16 },
  coverMetaRow: { fontSize: 10.5, color: '#6b6252', marginBottom: 3 },
  coverQuoteBlock: { marginTop: 40, paddingLeft: 16, borderLeft: '2pt solid #C9A84C' },
  // Be Vietnam Pro chỉ nhúng 2 file regular/bold (xem Font.register) — KHÔNG
  // có file italic, nên KHÔNG đặt `fontStyle:'italic'` ở đây: react-pdf tìm
  // đúng cặp (weight,style) đã đăng ký, thiếu variant nào là ném lỗi ngay lúc
  // render (đã bắt được lúc kiểm PDF thật). Tách bằng màu/cỡ chữ thay vì nghiêng.
  coverQuoteVi: { fontSize: 12, color: '#061A2E', fontWeight: 700, marginBottom: 6, lineHeight: 1.6 },
  coverQuoteViet: { fontSize: 10, color: '#6b6252', marginBottom: 4, lineHeight: 1.5 },
  coverQuoteSrc: { fontSize: 9, color: '#9A7B3A' },
  coverFoot: { fontSize: 9, color: '#999', textAlign: 'center' },
  // ── Mục lục ──
  tocTitle: { fontSize: 16, color: '#061A2E', fontWeight: 700, marginBottom: 18 },
  tocRow: { flexDirection: 'row', marginBottom: 9, fontSize: 11 },
  tocNum: { width: 24, color: '#9A7B3A', fontWeight: 700 },
  tocLabel: { flex: 1, color: '#232323' },
  // ── Nội dung ──
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, borderBottom: '1pt solid #E6DEC8', paddingBottom: 8 },
  // 🪤 `lineHeight` KHÔNG khai ở đây thì kế thừa `1.55` từ `page` — với box
  // cao CỐ ĐỊNH (22) + paddingTop, dòng chữ bị đẩy tràn khỏi khung và MẤT
  // HẲN (không phải mờ, biến mất — đã bắt bằng cách kiểm ảnh render thật, 3
  // biến thể so sánh). Khai `lineHeight` riêng, nhỏ hơn hẳn văn thường, để số
  // không bị kế thừa giá trị dành cho đoạn văn dài.
  sectionNum: { width: 22, height: 22, borderRadius: 5, backgroundColor: '#061A2E', color: '#C9A84C', fontSize: 10, fontWeight: 700, textAlign: 'center', lineHeight: 1.2, paddingTop: 6, marginRight: 8 },
  sectionTitle: { fontSize: 14, color: '#061A2E', fontWeight: 700 },
  para: { marginBottom: 8, textAlign: 'justify' },
  footer: { position: 'absolute', bottom: 24, left: 44, right: 44, fontSize: 8, color: '#aaa', textAlign: 'center', borderTop: '0.5pt solid #eee', paddingTop: 6 },
});

export interface LuanGiaiPhan {
  title: string;
  text: string;
}

// Chỉ đúng 2 tool nay có nút "Gửi vào email" (xem plan productize, 2026-09):
// Luận Giải Tử Vi (laso, 13 phần) · Chu Trình Cuộc Đời (chu-trinh-cuoc-doi,
// 11 phần). Toolbox nào thêm sau tự vào allowlist ở route trước khi tới đây.
export type LuanGiaiToolId = 'laso' | 'chu-trinh-cuoc-doi';

export interface LuanGiaiPdfInput {
  toolId: LuanGiaiToolId;
  /** Ngôn ngữ KHUNG (bìa/mục lục/nhãn phần). Thiếu ⇒ `vi` (y như trước W18). */
  locale?: Locale;
  hoTen: string;
  ngaySinh: string; // đã format sẵn ở phía gọi, vd "12/03/1995 (Âm lịch: 21/2 Ất Hợi)"
  gioiTinh: string;
  phans: LuanGiaiPhan[];
  /** Ghi đè tên trên bìa (vd trang "Luận Giải Tử Vi" mới dùng bìa `laso` nhưng đúng tên sản phẩm). Thiếu ⇒ tên theo `toolId`. */
  title?: string;
}

// Tiêu đề + danh ngôn theo TỪNG TOOL — SAO CHÉP TỪ `BOOK_QUOTES` trong
// public/shell.js (bìa sách bản in trên trình duyệt), KHÔNG phải một nguồn
// công thức/cổ pháp nên không phạm luật "một nguồn số duy nhất" của
// CLAUDE.md — đây là văn bản trang trí tĩnh, hai nơi render bằng hai bộ máy
// khác hẳn nhau (React-PDF primitives vs HTML/CSS in trình duyệt) nên không
// thể dùng chung một hàm. Đổi quote thì sửa CẢ HAI chỗ.
// Bản theo ngôn ngữ ở `./i18n.ts` (`TOOL_META_I18N`); tên cũ giữ cho nơi gọi đang dùng (paid-reports).
export const TOOL_META = TOOL_META_I18N.vi;

/**
 * Họ font cho cả tài liệu: 'BeVN' (Latin + Việt) rồi các lát Noto CJK cần cho ĐÚNG chữ trong tài liệu
 * (`./cjk-font.ts`). Tài liệu không có chữ CJK ⇒ chuỗi 'BeVN' như cũ (không đổi một byte).
 */
function fontFor(text: string, locale?: Locale): string | string[] {
  const cjk = cjkFamiliesFor(text, locale);
  return cjk.length ? ['BeVN', ...cjk] : 'BeVN';
}

function LuanGiaiDoc({ input }: { input: LuanGiaiPdfInput }) {
  const locale = input.locale || 'vi';
  const f = FRAME[locale];
  const metaL = TOOL_META_I18N[locale];
  const baseMeta = metaL[input.toolId] || metaL.laso;
  const meta = input.title ? { ...baseMeta, title: input.title } : baseMeta;
  const ten = input.hoTen || f.anonymous;
  const phans = input.phans.map((p) => ({ title: phanTitle(locale, p.title), text: p.text }));
  const gioiTinh = genderLabel(locale, input.gioiTinh);
  const published = issuedDate(locale);
  const ff = {
    fontFamily: fontFor(
      [f.brand, meta.title, meta.quoteVi, meta.quoteViet, meta.quoteSrc, ten, input.ngaySinh, gioiTinh, published, f.toc, f.dob, f.gender, f.published]
        .concat(phans.flatMap((p) => [p.title, p.text]))
        .join('\n'),
      locale,
    ),
  };
  return (
    <Document>
      {/* ── Trang bìa ── */}
      <Page size="A4" style={[styles.coverPage, ff]}>
        <View style={styles.coverTop}>
          {/* KHÔNG chèn "紫微明寶" (chữ Hán trang trí web dùng) — Be Vietnam Pro
              không có glyph CJK, và thiếu glyph làm react-pdf/fontkit ÂM THẦM
              đổi CẢ RUN chữ đó sang Helvetica-Bold (đã bắt được lúc kiểm PDF
              thật: /BaseFont Helvetica-Bold xuất hiện đúng ở trang bìa) — mất
              hệt tác dụng của Font.register bên trên cho riêng dòng này. */}
          {/* Bản CJK (W18) có chữ Hán ở đây là CỐ Ý — font CJK đã nối sau 'BeVN' qua `ff`. */}
          <Text style={styles.brandRow}>{f.brand}</Text>
          <Text style={styles.coverTitle}>{meta.title}</Text>
          <Text style={styles.coverName}>{ten}</Text>
          <Text style={styles.coverMetaRow}>{f.dob}: {input.ngaySinh}</Text>
          <Text style={styles.coverMetaRow}>{f.gender}: {gioiTinh}</Text>
          <Text style={styles.coverMetaRow}>{f.published}: {published}</Text>
        </View>
        <View style={styles.coverQuoteBlock}>
          <Text style={styles.coverQuoteVi}>&ldquo;{meta.quoteVi}&rdquo;</Text>
          {meta.quoteViet ? <Text style={styles.coverQuoteViet}>{meta.quoteViet}</Text> : null}
          <Text style={styles.coverQuoteSrc}>— {meta.quoteSrc}</Text>
        </View>
        <Text style={styles.coverFoot}>tuviminhbao.com</Text>
      </Page>

      {/* ── Mục lục ── */}
      <Page size="A4" style={[styles.page, ff]}>
        <Text style={styles.tocTitle}>{f.toc}</Text>
        {phans.map((phan, i) => (
          <View key={i} style={styles.tocRow}>
            <Text style={styles.tocNum}>{i + 1}</Text>
            <Text style={styles.tocLabel}>{phan.title}</Text>
          </View>
        ))}
        {/* 🪤 Footer KHÔNG dùng prop `render` (số trang động "trang X/Y") — đã
            kiểm bằng PDF thật: `render` trên <Text fixed> của bản
            @react-pdf/renderer 4.9.0 hiện cài KHÔNG xuất ra gì (không lỗi,
            không throw — chữ chỉ đơn giản BIẾN MẤT, cùng dạng hỏng-im-lặng
            như lỗi font ở trên). `fixed` với TEXT TĨNH (không `render`)
            render đúng — đổi ngược prop `render` là hồi quy về chữ trống. */}
        <Text style={styles.footer} fixed>tuviminhbao.com</Text>
      </Page>

      {/* ── Nội dung từng phần ── */}
      {phans.map((phan, i) => (
        <Page key={i} size="A4" style={[styles.page, ff]} wrap>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionNum}>{i + 1}</Text>
            <Text style={styles.sectionTitle}>{phan.title}</Text>
          </View>
          {phan.text.split(/\n{2,}/).map((para, j) => (
            <Text key={j} style={styles.para}>{para.trim()}</Text>
          ))}
          <Text style={styles.footer} fixed>tuviminhbao.com</Text>
        </Page>
      ))}
    </Document>
  );
}

export async function renderLuanGiaiPdf(input: LuanGiaiPdfInput): Promise<Buffer> {
  return renderToBuffer(<LuanGiaiDoc input={input} />);
}

// ── BẢN CHỤP BÁO CÁO của MỌI công cụ → PDF (app/api/reports/pdf) ──
// Nguồn là `report_snapshots` (shell.js chụp đúng thứ đang hiện, lib/reports/
// snapshots.ts) — không có bìa danh ngôn theo tool như hai bản luận giải ở trên,
// chỉ bìa tên công cụ + chủ thể, rồi các khối nối tiếp nhau trong MỘT trang
// tự ngắt (công cụ ngắn không đẻ ra chục trang trắng một khối). Ảnh bỏ qua:
// react-pdf không đọc webp, mà ảnh công cụ phần lớn là webp.
export interface ReportPdfInput {
  /** Ngôn ngữ khung (dòng thương hiệu, "Xuất bản"). Thiếu ⇒ `vi`. */
  locale?: Locale;
  title: string;
  subtitle: string;
  sections: { header: string | null; text: string }[];
}

const stripMd = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '');

function ReportDoc({ input }: { input: ReportPdfInput }) {
  const locale = input.locale || 'vi';
  const f = FRAME[locale];
  const published = issuedDate(locale);
  const ff = {
    fontFamily: fontFor(
      [f.brand, f.published, published, input.title, input.subtitle]
        .concat(input.sections.flatMap((s) => [s.header || '', s.text]))
        .join('\n'),
      locale,
    ),
  };
  return (
    <Document>
      <Page size="A4" style={[styles.coverPage, ff]}>
        <View style={styles.coverTop}>
          <Text style={styles.brandRow}>{f.brand}</Text>
          <Text style={styles.coverTitle}>{input.title}</Text>
          {input.subtitle ? <Text style={styles.coverName}>{input.subtitle}</Text> : null}
          <Text style={styles.coverMetaRow}>{f.published}: {published}</Text>
        </View>
        <Text style={styles.coverFoot}>tuviminhbao.com</Text>
      </Page>
      <Page size="A4" style={[styles.page, ff]} wrap>
        {input.sections.map((s, i) => (
          <View key={i} style={{ marginBottom: 10 }}>
            {s.header ? <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>{s.header}</Text> : null}
            {stripMd(s.text).split(/\n{2,}/).map((para, j) => (
              <Text key={j} style={styles.para}>{para.trim()}</Text>
            ))}
          </View>
        ))}
        <Text style={styles.footer} fixed>tuviminhbao.com</Text>
      </Page>
    </Document>
  );
}

export async function renderReportPdf(input: ReportPdfInput): Promise<Buffer> {
  return renderToBuffer(<ReportDoc input={input} />);
}
