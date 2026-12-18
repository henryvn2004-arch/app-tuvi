// lib/mcp/server.ts
// ============================================================
// Bộ dựng handler MCP dùng chung cho HAI cửa:
//   · `/mcp/<key>`  — có key, hạn mức theo gói của key đó
//   · `/mcp`        — CÔNG KHAI, không key, hạn mức gói miễn phí (mục #9/14)
//
// 🔑 Ở LIB chứ không chép sang route thứ hai: danh sách tool, câu INSTRUCTIONS
// và cách bọc kết quả là thứ quyết định AI bên kia luận đúng hay bịa. Hai bản
// chép tay sẽ trôi khỏi nhau, và triệu chứng là "cùng một server mà Claude
// Desktop luận khác Cursor" — gần như không cách nào lần ra.
//
// Khác nhau DUY NHẤT giữa hai cửa là cách lấy `McpKeyInfo`, nên đó là tham số.
// ============================================================

import { z } from 'zod';
import { createMcpHandler } from 'mcp-handler';
import { logUsage } from './usage';
import type { McpKeyInfo } from './auth';
import type { McpTool } from './tools/_shared';
import { anSaoTool } from './tools/an-sao';
import { vanHanTool } from './tools/van-han';
import { giaiThichTool } from './tools/giai-thich';
import { tuongHopTool } from './tools/tuong-hop';
import { luanGiaiTool } from './tools/luan-giai';
import { hoiThayNote, hoiThayUrl } from './hoi-thay';

export const TOOLS: McpTool[] = [anSaoTool, vanHanTool, luanGiaiTool, tuongHopTool, giaiThichTool];

export const INSTRUCTIONS = [
  'Máy chủ Tử Vi Đẩu Số của tuviminhbao.com. CHỈ diễn giải dựa trên dữ liệu và block do tool trả về;',
  'TUYỆT ĐỐI không tự bịa quy tắc an sao, không tự tính lại cung/sao/tứ hóa, không tự suy vị trí sao.',
  'Khi người dùng đưa ngày sinh → gọi an_sao (lập lá số) hoặc luan_giai (phân tích chi tiết/24 mục).',
  'Hỏi một năm/tháng/ngày cụ thể → gọi van_han (thêm tham số thang/ngay cho hạn tháng/ngày). Hỏi hai người có',
  'hợp không → gọi tuong_hop. Hỏi ý nghĩa một sao → gọi giai_thich_sao.',
  'QUY TẮC CỨNG: nếu định nói bất cứ điều gì về lá số/cung/sao/vận hạn mà CHƯA gọi tool cho đúng người/năm đó → DỪNG, gọi tool trước rồi mới luận. Không dựa vào kiến thức tử vi chung của bạn để thay số liệu tool.',
  'Mọi con số (cung, sao, đại vận, tiểu hạn, tứ hóa, điểm) là chính xác tuyệt đối — hãy luận giải, đừng tính lại.',
].join(' ');

export function textResult(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

// Nhét vào ĐẦU mỗi kết quả tool để ép AI của user luận đúng theo số liệu,
// không tự an sao / tự tính lại / bịa số (giảm hallucination).
const AUTHORITY_NOTE =
  '⚠️ SỐ LIỆU DƯỚI ĐÂY DO ENGINE TỬ VI MINH BẢO TÍNH — CHÍNH XÁC TUYỆT ĐỐI. ' +
  'Hãy luận giải DỰA HOÀN TOÀN vào dữ liệu này. TUYỆT ĐỐI KHÔNG tự an sao, KHÔNG tự tính lại cung/sao/tứ hóa/điểm, ' +
  'KHÔNG bịa số liệu theo trí nhớ. Thiếu dữ liệu gì thì GỌI THÊM tool, đừng tự suy.\n\n';

export function jsonResult(data: unknown) {
  return { content: [{ type: 'text' as const, text: AUTHORITY_NOTE + JSON.stringify(data, null, 2) }] };
}

/** Cách một cửa lấy danh tính/hạn mức. Trả `{ error }` là từ chối cả lượt gọi. */
export type InfoResolver = () => Promise<{ info?: McpKeyInfo; error?: string }>;

/**
 * `hoiThay: true` (chỉ cửa công khai `/mcp`) — mỗi kết quả kèm một khối chữ
 * thứ hai mang link Hỏi Thầy (lib/mcp/hoi-thay.ts). Khối JSON đầu giữ NGUYÊN
 * dạng cũ để client đang parse nó không vỡ.
 */
/**
 * Trần cho luồng `subscriptions/listen` — PHẢI dưới `maxDuration` (60s) của route.
 *
 * 🔑 VÌ SAO: client MCP đời 2026-07-28 mở `subscriptions/listen` — một luồng SSE
 * SDK giữ mở VÔ HẠN (chỉ đóng khi `request.signal` abort). Trên Vercel nó không
 * bao giờ tự kết thúc ⇒ hàm bị giết ở 60s ⇒ "Task timed out after 60 seconds"
 * (3.638 lần/83 user tới 16/12/2026 — toàn bộ là luồng này, tool thì
 * deterministic và trả trong vài trăm ms). Abort trước trần thì SDK tự teardown,
 * đóng luồng gọn, client nối lại như mất mạng thường. Danh sách tool tĩnh nên
 * đóng luồng không làm mất thông báo nào.
 */
const LISTEN_STREAM_MS = 50_000;
/**
 * Trần CỨNG cho MỌI request — kể cả khi luồng không phải `subscriptions/listen`
 * hoặc SDK không chịu đóng luồng khi signal abort. Bản vá 16/12 chỉ abort signal
 * của listen; prod 17/12 vẫn 331 lần "timed out after 60 seconds" ⇒ không được
 * trông vào SDK nữa: tự cắt thân phản hồi ở 55s (đóng gọn, client nối lại), và
 * nếu handler chưa trả Response thì trả lỗi JSON-RPC. Log `method` để lần sau
 * biết chính xác loại request nào treo.
 */
const HARD_DEADLINE_MS = 55_000;

function rpcMethod(body: string): string {
  try {
    const msg = JSON.parse(body);
    const one = Array.isArray(msg) ? msg[0] : msg;
    return one && typeof one === 'object' && typeof one.method === 'string' ? one.method : '?';
  } catch {
    return '?';
  }
}

export function buildMcpHandler(resolveInfo: InfoResolver, usageKey: string, opts: { hoiThay?: boolean } = {}) {
  const handler = buildRawHandler(resolveInfo, usageKey, opts);
  return async (req: Request): Promise<Response> => {
    const t0 = Date.now();
    let method = req.method;
    let body: string | undefined;
    if (req.method === 'POST') {
      body = await req.text();
      method = rpcMethod(body);
    }
    const ac = new AbortController();
    const limit = method === 'subscriptions/listen' ? LISTEN_STREAM_MS : HARD_DEADLINE_MS;
    const timer = setTimeout(() => {
      console.warn('[mcp] cắt request ở trần', { method, ms: Date.now() - t0 });
      ac.abort();
    }, limit);
    const signal = AbortSignal.any([req.signal, ac.signal]);
    const inner = new Request(req.url, { method: req.method, headers: req.headers, body, signal });

    const timedOut = new Promise<Response>((resolve) => {
      ac.signal.addEventListener('abort', () =>
        resolve(
          new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Request timed out' } }), {
            status: 504,
            headers: { 'content-type': 'application/json' },
          }),
        ),
      );
    });
    const res = await Promise.race([handler(inner), timedOut]);
    if (!res.body || ac.signal.aborted) {
      clearTimeout(timer);
      return res;
    }

    const reader = res.body.getReader();
    const cut = new ReadableStream<Uint8Array>({
      start(controller) {
        const stop = () => {
          clearTimeout(timer);
          reader.cancel().catch(() => {});
          try {
            controller.close();
          } catch {
            // đã đóng
          }
        };
        ac.signal.addEventListener('abort', stop);
        (async () => {
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              controller.enqueue(value);
            }
            clearTimeout(timer);
            controller.close();
          } catch (e) {
            if (!ac.signal.aborted) {
              clearTimeout(timer);
              console.error('[mcp] luồng phản hồi lỗi', { method, e });
              try {
                controller.error(e);
              } catch {
                // đã đóng
              }
            }
          }
        })();
      },
      cancel() {
        clearTimeout(timer);
        reader.cancel().catch(() => {});
      },
    });
    return new Response(cut, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
}

function buildRawHandler(resolveInfo: InfoResolver, usageKey: string, opts: { hoiThay?: boolean }) {
  return createMcpHandler(
    (server) => {
      for (const t of TOOLS) {
        // ⚠️ v2 đòi `inputSchema` là SCHEMA CHUẨN (Zod object), không phải
        // `ZodRawShape` như `server.tool()` cũ nhận — bọc `z.object()` là đủ,
        // và JSON Schema phát ra ở `tools/list` giữ nguyên (có ca A/B canh).
        server.registerTool(
          t.name,
          { description: t.description, inputSchema: z.object(t.schema) },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          async (args: any) => {
            const v = await resolveInfo();
            if (!v.info) return textResult(v.error || 'Không xác định được hạn mức.');
            if (t.quota) {
              const blocked = await t.quota(args, v.info, usageKey);
              if (blocked) return textResult(blocked);
            }
            await logUsage(usageKey, t.name, args);
            const data = await t.run(args, v.info);
            const out = jsonResult(data);
            const url = opts.hoiThay ? hoiThayUrl(t.name, args) : null;
            if (url) out.content.push({ type: 'text' as const, text: hoiThayNote(url) });
            return out;
          },
        );
      }
    },
    { serverInfo: { name: 'tuviminhbao', version: '1.0.0' }, instructions: INSTRUCTIONS, verboseLogs: false },
  );
}
