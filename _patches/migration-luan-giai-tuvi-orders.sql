-- _patches/migration-luan-giai-tuvi-orders.sql
-- ============================================================
-- Đợt 4 (2026-12): mua lẻ "Luận Giải Tử Vi" bằng email + PayPal USD, KHÔNG cần tài khoản.
-- Code: lib/billing/ltv-orders.ts (cửa chốt `settleLtvOrder`) · app/api/luan-giai-tuvi/order* · app/api/paypal-webhook.
--
-- AN TOÀN CHẠY TRƯỚC DEPLOY: chỉ tạo bảng mới (idempotent, `if not exists`), không đụng bảng/hàm cũ. Trang chỉ hiện
-- thanh toán mới khi BẬT công tắc ở khối cuối — câu BẬT chạy SAU khi prod phục vụ được code này (dữ liệu đi sau giao diện).
--
-- KHÔNG có hàm SECURITY DEFINER nào: server đọc/ghi bằng service key qua PostgREST; cửa giành quyền chốt là một
-- UPDATE có điều kiện trên đúng dòng (Postgres khoá dòng ⇒ đúng một lượt thắng), UNIQUE(paypal_capture_id) là sàn.
-- ============================================================

create table if not exists public.ltv_orders (
  id                 uuid primary key default gen_random_uuid(),
  -- Slug thanh toán: BẮT ĐẦU bằng đúng tool_id (luật slug) + 24 hex băm lá số (lib/composer/luan-giai-tuvi-slug.ts).
  slug               text not null check (slug ~ '^luan-giai-tuvi-[0-9a-f]{24}$'),
  -- Lưu chữ thường (lib/billing/ltv-orders.ts normalizeEmail) ⇒ "Gửi lại link" so `eq` chính xác.
  email              text not null check (email = lower(email) and length(email) <= 254),
  amount_usd         numeric(10, 2) not null check (amount_usd > 0),
  currency           text not null default 'USD',
  status             text not null default 'created'
                     check (status in ('created', 'paid', 'denied', 'refunded', 'amount_mismatch')),
  paypal_order_id    text unique,
  -- MUTEX của việc chốt: một capture không bao giờ chốt được hai đơn.
  paypal_capture_id  text unique,
  paid_amount        numeric(10, 2),
  paid_currency      text,
  -- Dữ liệu lá số (laSoText, gioiTinh, namXem, birth, hoTen, ngaySinh, form) — đủ để soạn lại 23 chương + PDF
  -- lúc webhook chốt và để link "mở lại" dựng lại form. Không có dữ liệu thanh toán/thẻ nào ở đây.
  payload            jsonb not null,
  terms_accepted_at  timestamptz not null,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz,
  refunded_at        timestamptz
);

create index if not exists ltv_orders_email_paid_idx on public.ltv_orders (email, paid_at desc) where status = 'paid';
create index if not exists ltv_orders_slug_idx on public.ltv_orders (slug);

-- Trần "Gửi lại link" (3/email/giờ, 10/IP/giờ). Email + IP chỉ lưu dạng HMAC (khoá ORDER_LINK_SECRET).
create table if not exists public.ltv_resend_log (
  id          bigserial primary key,
  email_hash  text not null,
  ip_hash     text not null,
  allowed     boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists ltv_resend_log_email_idx on public.ltv_resend_log (email_hash, created_at desc);
create index if not exists ltv_resend_log_ip_idx on public.ltv_resend_log (ip_hash, created_at desc);

-- RLS BẬT, không policy nào ⇒ anon/authenticated không đọc/ghi được gì; chỉ service key (bỏ qua RLS) chạm tới.
alter table public.ltv_orders enable row level security;
alter table public.ltv_resend_log enable row level security;
revoke all on public.ltv_orders from public, anon, authenticated;
revoke all on public.ltv_resend_log from public, anon, authenticated;
revoke all on sequence public.ltv_resend_log_id_seq from public, anon, authenticated;

-- ── Kiểm sau khi chạy (đọc ngược lại — luật "bản đang chạy phải khớp repo") ──
-- select relname, relrowsecurity from pg_class where relname in ('ltv_orders', 'ltv_resend_log');   -- cả hai: t
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_name in ('ltv_orders', 'ltv_resend_log') and grantee in ('anon', 'authenticated');    -- 0 dòng
-- select conname from pg_constraint where conrelid = 'public.ltv_orders'::regclass;                 -- có *_paypal_capture_id_key

-- ── Giá bán lẻ (Henry chốt 2026-12-16): $9 tròn. Chạy trước deploy được — chỉ có tác dụng khi đã bật guest_checkout.
-- Đổi giá sau này: sửa đúng dòng này (lib/billing/ltv-orders.ts ltvPriceUsd đọc, TTL ngắn, không cần deploy).
insert into public.app_config (key, value) values ('luan_giai_tuvi.price_usd', '9'::jsonb)
  on conflict (key) do update set value = excluded.value;

-- ── BẬT thanh toán mới — CHỈ chạy SAU khi prod đã phục vụ code Đợt 4 ──
-- (kiểm: curl -s https://tuviminhbao.com/api/luan-giai-tuvi/order → {"enabled":false,...} chứ không phải 404),
-- VÀ đã đặt ORDER_LINK_SECRET trên Vercel, VÀ webhook PayPal đã thêm 2 loại sự kiện mới. Thiếu khoá = TẮT.
-- insert into public.app_config (key, value) values ('luan_giai_tuvi.guest_checkout', '"on"'::jsonb)
--   on conflict (key) do update set value = excluded.value;
-- Tắt khẩn: update public.app_config set value = '"off"'::jsonb where key = 'luan_giai_tuvi.guest_checkout';
