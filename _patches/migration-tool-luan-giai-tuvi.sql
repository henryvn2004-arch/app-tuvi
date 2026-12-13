-- ============================================================
-- Tool MỚI: "Luận Giải Tử Vi" (tool_id = luan-giai-tuvi) — trang /app/luan-giai-tuvi
--
-- 23 chương luận giải do bộ ghép rule-based (lib/composer, nguồn hororacle) dựng, 0 token model. Sẽ đứng vào vị
-- trí nổi bật của `/app/luan-giai`; công cụ `laso` cũ GIỮ NGUYÊN (không đụng dòng `laso`).
--
-- Giá khởi đầu = giá tool `laso` (190 Lượng theo chỉ huy). ⚠️ Không đọc được DB prod từ phiên viết migration —
-- trước khi chạy hãy đối chiếu: select credits from tool_pricing where tool_id = 'laso';  rồi sửa số dưới nếu khác.
--
-- 🔴 enabled = FALSE LÀ CỐ Ý (luật thứ tự deploy: dữ liệu đi SAU giao diện). `tool-prices.js` / `cong-cu` lọc
-- `enabled=eq.true`: bật TRƯỚC khi prod phục vụ được `/app/luan-giai-tuvi` là hiện tool trên trang Công Cụ trong khi
-- route còn 404 với người thật; và khi chưa bật, ô giá đọc hụt ⇒ trang hiện «…» và paywall TỪ CHỐI chạy (đúng ý).
-- Sau khi prod phục vụ được route (kiểm bằng curl -I https://tuviminhbao.com/app/luan-giai-tuvi → 200), BẬT bằng:
--   update tool_pricing set enabled = true, updated_at = now() where tool_id = 'luan-giai-tuvi';
-- ============================================================

insert into public.tool_pricing
  (tool_id, label, credits, is_free, enabled, category, app_path, page_path,
   icon, need_tags, sort_order, description, question)
values
  ('luan-giai-tuvi', 'Luận Giải Tử Vi', 190, false, false, 'Luận Giải',
   '/app/luan-giai-tuvi', null,
   -- Tên icon trong bộ dùng chung (nav.js), KHÔNG phải emoji.
   'star',
   'ban-than',
   1,
   'Lập lá số rồi đọc trọn 23 chương luận giải: tổng quan, 12 cung, chín đại vận và vận hạn đang đi — viết thành văn theo cổ pháp.',
   'Lá số Tử Vi của tôi nói gì về cả cuộc đời?')
on conflict (tool_id) do update set
  label       = excluded.label,
  credits     = excluded.credits,
  is_free     = excluded.is_free,
  category    = excluded.category,
  app_path    = excluded.app_path,
  page_path   = excluded.page_path,
  icon        = excluded.icon,
  need_tags   = excluded.need_tags,
  sort_order  = excluded.sort_order,
  description = excluded.description,
  question    = excluded.question,
  updated_at  = now();
-- CỐ Ý không đụng cột `enabled` ở nhánh update: chạy lại migration không được lật tool đang bật thành tắt (hay ngược lại).
