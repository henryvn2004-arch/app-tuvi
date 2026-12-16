-- ============================================================================
-- migration-gon-0-token.sql — "Gọn 0 token" (2026-12) — ⛔ CHƯA CHẠY
--
-- Chủ trương: site chạy KHÔNG tốn token model nào lúc phục vụ. Sản phẩm duy nhất còn bán là
-- "Luận Giải Tử Vi" (`luan-giai-tuvi`, bộ ghép rule-based lib/composer). Mọi tool dùng model: TẮT (ẩn, không xoá).
--
-- 🚦 THỨ TỰ DEPLOY (luật "dữ liệu đi SAU giao diện"):
--   1. Deploy code (PR "Gọn 0 token") TRƯỚC. Code đã fail-CLOSED: thiếu khoá `llm.runtime` = TẮT, nên kể cả chưa
--      chạy file này thì model cũng đã ngưng ngay khi deploy.
--   2. Chạy khối (a) bất cứ lúc nào (chỉ là công tắc).
--   3. Khối (b)+(c) đổi danh mục công cụ — chạy SAU khi prod đã phục vụ /app/luan-giai-tuvi (curl -I → 200).
--
-- Định dạng giá trị đã đối chiếu với code đọc chúng:
--   llm.runtime                  lib/llm/runtime.ts      chỉ 'on'/true là BẬT; mọi giá trị khác/thiếu = TẮT
--   preview.enabled              lib/billing/anon-preview.ts  === true mới bật      → false
--   anon.rail_trial_turns        RPC anon_rail_trial_consume (value #>> '{}')::int, 0 = TẮT → 0
--   viral.free_rail_turns        lib/billing/viral-budget.ts  Number(), ≤0 = tắt   → 0
--   rail.signup_free_turns       lib/billing/viral-budget.ts  Number(), ≤0 = tắt   → 0
--   rail.purchase_bonus_turns    lib/billing/viral-budget.ts  Number(), ≤0 = tắt   → 0
--   marketing.autopilot_enabled  lib/marketing/autopilot.ts   === true mới bật      → false
--   social.autopost_enabled      lib/media/publish.ts         !== true là dừng      → false
--   social.build_daily           lib/media/build.ts           limit 0 = không dựng  → 0
--   social.publish_daily         lib/media/publish.ts         limit 0 = không đăng  → 0
-- ============================================================================

begin;

-- ── (0) Chụp trạng thái cũ để ROLLBACK đúng từng dòng (need_tags bị ghi đè ở khối c) ──
create table if not exists public._bk_gon0token_app_config   as select key, value from public.app_config;
create table if not exists public._bk_gon0token_tool_pricing as select tool_id, enabled, need_tags, is_free, credits, credits_per_part, sale_credits from public.tool_pricing;
create table if not exists public._bk_gon0token_tool_groups  as select key, enabled from public.tool_groups;
alter table public._bk_gon0token_app_config   enable row level security;
alter table public._bk_gon0token_tool_pricing enable row level security;
alter table public._bk_gon0token_tool_groups  enable row level security;
revoke all on public._bk_gon0token_app_config, public._bk_gon0token_tool_pricing, public._bk_gon0token_tool_groups
  from public, anon, authenticated;

-- ── (a) Công tắc ────────────────────────────────────────────────────────────
insert into public.app_config (key, value, note) values
  ('llm.runtime',                 to_jsonb('off'::text), 'Cong tac tong goi model luc chay. ''on'' = bat; moi gia tri khac/thieu khoa = TAT (fail-closed). lib/llm/runtime.ts'),
  ('preview.enabled',             to_jsonb(false), 'Xem truoc mien phi (LLM). false = tat.'),
  ('anon.rail_trial_turns',       to_jsonb(0),     'So cau dung thu Hoi Thay cho khach vo danh. 0 = tat.'),
  ('viral.free_rail_turns',       to_jsonb(0),     'Luot rail tang sau moi lan ve. 0 = tat.'),
  ('rail.signup_free_turns',      to_jsonb(0),     'Cau hoi Thay tang khi dang ky. 0 = tat.'),
  ('rail.purchase_bonus_turns',   to_jsonb(0),     'Luot rail tang kem moi luot mua tool. 0 = tat.'),
  ('marketing.autopilot_enabled', to_jsonb(false), 'Autopilot marketing (cron dung LLM). false = tat.'),
  ('social.autopost_enabled',     to_jsonb(false), 'Tu dang bai mang xa hoi. false = tat.'),
  ('social.build_daily',          to_jsonb(0),     'So bai dung moi ngay (LLM). 0 = khong dung.'),
  ('social.publish_daily',        to_jsonb(0),     'So bai dang moi luot. 0 = khong dang.')
on conflict (key) do update set value = excluded.value;   -- CỐ Ý ghi đè: đây là lượt tắt, không phải seed mặc định

-- ── (b) Tắt mọi tool mà route của nó gọi model ──────────────────────────────
-- Danh sách = `LLM_TOOL_IDS` trong lib/llm/runtime.ts (dựng từ bảng trang↔route: product của TuviPaywall.init ↔
-- /api/* trang đó gọi — xem nhật ký 2026-12 "Gọn 0 token"), cộng `laso` + `chu-trinh-cuoc-doi` (đã gộp vào
-- luan-giai-tuvi, trang cũ 308). CỐ Ý KHÔNG đụng `rail-message`: dòng đó là NGUỒN GIÁ rail (getRailPrice), không hiện
-- ở danh mục; Hỏi Thầy đã bị chặn ở code.
-- ⚠️ `enabled=false` KHÔNG chặn được việc trừ Lượng (getToolPrice rơi về giá client khi tool tắt) — chốt tiền thật
--    nằm ở /api/payment deduct (llmToolBlocked). Dòng này chỉ ẨN tool khỏi /cong-cu, sidebar, tool-prices.js.
update public.tool_pricing
   set enabled = false, updated_at = now()
 where tool_id in (
   'laso', 'chu-trinh-cuoc-doi', 'combo-laso-tubinh', 'combo-tron-bo',
   'van-han-nam', 'tu-binh',
   'xem-tuoi', 'xem-lam-an', 'chon-ngay-tot', 'dat-ten-con', 'dat-ten-dn',
   'phong-thuy', 'phong-thuy-render', 'mau-sac-hop-menh', 'trang-phuc-theo-ngay', 'trang-phuc-tryon',
   'ban-lam-viec', 'cua-hang-phong-thuy',
   'chan-dung-tien-kiep', 'chan-dung-vo-chong', 'duyen-no-tien-kiep',
   'day-con', 'huong-nghiep-tre', 'nguoi-khac', 'nhan-mach',
   'dien-tuong', 'nhan-tuong', 'thu-tuong', 'thanh-tuong', 'thanh-tuong-pro', 'khi-sac', 'but-tuong', 'tuong-mat',
   'personal-color', 'personal-color-tryon', 'kieu-toc-phan-tich', 'kieu-toc-tryon',
   'trang-diem-phan-tich', 'trang-diem-tryon', 'da-lieu-ai'
 );

-- Luận Giải Tử Vi phải BẬT (dòng đã có từ migration-tool-luan-giai-tuvi.sql).
update public.tool_pricing set enabled = true, updated_at = now() where tool_id = 'luan-giai-tuvi';

-- ── (c) Nhóm "Công cụ miễn phí" + dồn công cụ tất định còn lại vào đó ──────
-- Cột khớp `_patches/migration-tool-groups.sql` (key, title, subtitle, icon, sort_order, enabled) +
-- `default_categories` (migration-tool-groups-10-nhom.sql). Icon `gift` có trong bộ ICONS của public/nav.js.
insert into public.tool_groups (key, title, subtitle, icon, sort_order, default_categories, enabled) values
  ('mien-phi', 'Công cụ miễn phí', 'Tra cứu theo cổ pháp, tính ngay trên lá số của bạn', 'gift', 20, null, true)
on conflict (key) do update set
  title = excluded.title, subtitle = excluded.subtitle, icon = excluded.icon,
  sort_order = excluded.sort_order, enabled = true, updated_at = now();

-- Mọi tool còn BẬT (sau khối b ⇒ toàn tool tất định) trừ luan-giai-tuvi và dòng giá rail → nhóm mien-phi.
-- Henry chốt 2026-12-16: công cụ tất định MIỄN PHÍ HẾT (không tốn token, tên nhóm nói "miễn phí").
update public.tool_pricing
   set need_tags = 'mien-phi', is_free = true, credits = 0,
       credits_per_part = null, sale_credits = null, updated_at = now()   -- chia phần/khuyến mãi cũng về 0
 where enabled and tool_id not in ('luan-giai-tuvi', 'rail-message');

-- luan-giai-tuvi đứng một mình ở 'ban-than'; các nhóm khác giờ rỗng ⇒ ẩn (không xoá — lùi lại bằng một câu).
update public.tool_groups set enabled = false, updated_at = now() where key not in ('ban-than', 'mien-phi');
update public.tool_groups set enabled = true,  updated_at = now() where key = 'ban-than';

-- ── (d) Chu Trình đã gộp vào Luận Giải: nhãn môn của thầy Tử Nguyên ──
update public.master_profiles set discipline = 'Đại vận & vận hạn' where id = 'tu-nguyen';

commit;

-- ── Verify ──────────────────────────────────────────────────────────────────
-- select key, value from app_config where key in ('llm.runtime','preview.enabled','anon.rail_trial_turns',
--   'viral.free_rail_turns','rail.signup_free_turns','rail.purchase_bonus_turns','marketing.autopilot_enabled',
--   'social.autopost_enabled','social.build_daily','social.publish_daily');
-- select tool_id, credits, is_free, need_tags from tool_pricing where enabled order by need_tags, sort_order;
-- ⚠️ Tool tất định CÒN THU PHÍ nằm trong nhóm "miễn phí" (tên nhóm nói sai giá) — soát và quyết từng dòng:
-- select tool_id, credits from tool_pricing where enabled and need_tags = 'mien-phi' and not coalesce(is_free,false) and credits > 0;
--   Muốn miễn phí thật: update tool_pricing set is_free = true, credits = 0, updated_at = now() where tool_id in (...);

-- ── ROLLBACK (từ bảng chụp ở khối 0) ─────────────────────────────────────────
-- begin;
-- update app_config a set value = b.value from _bk_gon0token_app_config b where a.key = b.key;
-- delete from app_config where key = 'llm.runtime' and key not in (select key from _bk_gon0token_app_config);
--   ⚠️ xoá khoá llm.runtime vẫn = TẮT (fail-closed); muốn bật model phải đặt 'on'.
-- update tool_pricing t set enabled = b.enabled, need_tags = b.need_tags, is_free = b.is_free, credits = b.credits,
--     credits_per_part = b.credits_per_part, sale_credits = b.sale_credits, updated_at = now()
--   from _bk_gon0token_tool_pricing b where t.tool_id = b.tool_id;
-- update tool_groups g set enabled = b.enabled, updated_at = now() from _bk_gon0token_tool_groups b where g.key = b.key;
-- update tool_groups set enabled = false, updated_at = now() where key = 'mien-phi'
--   and key not in (select key from _bk_gon0token_tool_groups);
-- commit;
