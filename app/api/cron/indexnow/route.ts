// app/api/cron/indexnow/route.ts — báo Bing + Naver (IndexNow) các URL đã dịch MỚI hoặc ĐÃ ĐỔI (W10).
// Nguồn: trang tĩnh trong i18n/availability.json + hồ sơ Nghiệm Chứng/Xác Định Giờ Sinh có bản dịch
// (nc_ho_so_i18n.updated_at). Idempotent nhờ sổ `indexnow_sent`; trần `maxPerRun` mỗi lượt, phần dư
// để lượt sau. Chạy hằng ngày 03:40 UTC (10:40 VN). Logic: lib/seo/indexnow.ts.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

import { NextRequest, NextResponse } from 'next/server';
import { withCronLog } from '@/lib/cron/log';
import {
  INDEXNOW_ENDPOINTS,
  keyFileOk,
  khoCandidates,
  loadIndexNowConfig,
  loadSent,
  markSent,
  nghiemChungCandidates,
  staticCandidates,
  submit,
  type Candidate,
} from '@/lib/seo/indexnow';

const CRON_SECRET = process.env.CRON_SECRET || '';

export async function GET(request: NextRequest) {
  return withCronLog('indexnow', 'vercel', () => handle(request));
}

/** Gửi một lô tới mọi cổng; CHỈ ghi sổ khi MỌI cổng nhận — một cổng hụt thì lượt sau gửi lại (IndexNow chịu được gửi trùng). */
async function guiLo(batch: Candidate[]): Promise<{ ok: boolean; codes: number[]; error: string }> {
  const urls = batch.map((c) => c.url);
  const codes: number[] = [];
  for (const ep of INDEXNOW_ENDPOINTS) codes.push(await submit(ep, urls));
  const ok = codes.every((c) => c === 200 || c === 202);
  if (ok) await markSent(batch);
  return { ok, codes, error: ok ? '' : `IndexNow từ chối: ${INDEXNOW_ENDPOINTS.map((e, i) => `${new URL(e).host}=${codes[i]}`).join(' ')}` };
}

async function handle(request: NextRequest) {
  const auth = request.headers.get('authorization') || '';
  if (!CRON_SECRET || auth !== 'Bearer ' + CRON_SECRET) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const cfg = await loadIndexNowConfig();
  if (!cfg.enabled) return NextResponse.json({ ok: true, skipped: 'đã tắt qua app_config' });

  try {
    if (!(await keyFileOk())) {
      return NextResponse.json({ ok: false, error: 'file key IndexNow không được phục vụ hoặc lệch hằng INDEXNOW_KEY' });
    }
    // Trang tĩnh trước (ít, quan trọng), rồi hồ sơ mới dịch nhất trước.
    const all: Candidate[] = [...staticCandidates(), ...(await nghiemChungCandidates())];
    const sent = await loadSent(); // lỗi ⇒ ném ⇒ KHÔNG gửi
    const pending = all.filter((c) => sent.get(c.url) !== c.hash);
    const batch = pending.slice(0, cfg.maxPerRun);
    const notes: string[] = [];
    let ok = true;
    let count = 0;
    let error = '';

    if (batch.length) {
      const r = await guiLo(batch);
      ok = r.ok;
      count += batch.length;
      notes.push(`dịch: ${batch.length} gửi / ${pending.length} chờ / ${all.length} theo dõi · ${r.codes.join(',')}`);
      if (!r.ok) error = r.error;
    } else notes.push(`dịch: không có URL mới/đổi (${all.length} theo dõi)`);

    // Kho người nổi tiếng: đợt nhỏ mỗi ngày, công tắc app_config['indexnow.kho'] (mặc định TẮT) + cờ kho.trang. Lỗi đọc sổ kho
    // KHÔNG làm hỏng lượt dịch ở trên (đã gửi xong) — chỉ báo lỗi.
    try {
      const k = await khoCandidates();
      if (k.batch.length) {
        const r = await guiLo(k.batch);
        ok = ok && r.ok;
        count += k.batch.length;
        notes.push(`kho: ${k.batch.length} gửi / ${k.pending} chờ / ${k.total} index được · ${r.codes.join(',')}`);
        if (!r.ok) error = error || r.error;
      } else if (k.total) notes.push(`kho: xong (${k.total} index được, 0 chờ)`);
      else notes.push('kho: tắt');
    } catch (e) {
      console.error('[indexnow] kho', (e as Error).message);
      ok = false;
      error = error || `kho: ${(e as Error).message}`;
    }
    return NextResponse.json({ ok, ...(ok ? {} : { error }), count, note: notes.join(' | ') });
  } catch (e) {
    console.error('[indexnow]', (e as Error).message);
    return NextResponse.json({ ok: false, error: (e as Error).message });
  }
}
