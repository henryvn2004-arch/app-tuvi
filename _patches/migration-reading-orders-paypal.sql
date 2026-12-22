-- _patches/migration-reading-orders-paypal.sql
-- ============================================================
-- Mua THẲNG từng bản luận giải bằng PayPal (Henry chốt 22/12). Khách không thấy Lượng; sổ Lượng chỉ là sổ ngầm:
-- hai dòng +N / −N trong MỘT giao dịch ⇒ số dư KHÔNG đổi, dòng âm có slug là thứ `hasSlugAccess` đọc để mở khoá.
--
-- ĐÃ ÁP lên prod (project Tử Vi Minh Bảo) 22/12 theo lời Henry. Đừng chạy lại trừ khi sửa file. Phần đầu chỉ THÊM bảng + hàm mới; KHỐI CUỐI thì SỬA 7 hàm báo cáo/gác ĐANG CHẠY (để đếm
-- type 'reading_sale'). Không đụng bảng cũ, trigger hay hàm chốt nạp. Áp được trước hay sau deploy.
-- Phải áp TRƯỚC khi bật `billing.reading_checkout_enabled`.
--
-- Dòng +N dùng type RIÊNG 'reading_sale' (gateway='paypal', amount_vnd): trigger thưởng giới thiệu chỉ bắt 'topup' nên
-- KHÔNG phát Lượng ẩn. Khối cuối file sửa các hàm BÁO CÁO để đếm cả 'reading_sale'.
-- ============================================================

create table if not exists public.reading_orders (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null,
  tool_id            text not null,
  tool_type          text not null,
  slug               text not null,
  usd_cents          integer not null check (usd_cents > 0),
  credits            integer not null check (credits > 0),
  status             text not null default 'pending'
                     check (status in ('pending','paid','paid_duplicate','refunded')),
  paypal_order_id    text,
  paypal_capture_id  text,
  buyer_email        text,
  input              jsonb,                        -- đầu vào dựng lại bản luận (link email)
  created_at         timestamptz not null default now(),
  paid_at            timestamptz,
  refunded_at        timestamptz
);

create unique index if not exists reading_orders_pp_order_uidx
  on public.reading_orders (paypal_order_id) where paypal_order_id is not null;
create unique index if not exists reading_orders_pp_capture_uidx
  on public.reading_orders (paypal_capture_id) where paypal_capture_id is not null;
create index if not exists reading_orders_user_slug_idx on public.reading_orders (user_id, slug);
create index if not exists reading_orders_email_idx on public.reading_orders (buyer_email) where status = 'paid';

alter table public.reading_orders enable row level security;
revoke all on public.reading_orders from public, anon, authenticated;

create or replace function public.reading_settle(
  p_order_id   uuid,
  p_capture_id text,
  p_paid_cents integer,
  p_currency   text,
  p_email      text,
  p_amount_vnd integer
)
returns table (settled boolean, reason text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  o reading_orders%rowtype;
begin
  select * into o from reading_orders where reading_orders.id = p_order_id for update;
  if not found then
    return query select false, 'no_order'::text; return;
  end if;
  if o.status in ('paid', 'paid_duplicate') then
    if o.paypal_capture_id is not distinct from p_capture_id then
      return query select false, 'already_settled'::text; return;
    end if;
    return query select false, 'order_paid_other_capture'::text; return;
  end if;
  if o.status <> 'pending' then
    return query select false, 'bad_status'::text; return;
  end if;
  if upper(coalesce(p_currency, '')) <> 'USD' then
    return query select false, 'currency'::text; return;
  end if;
  if coalesce(p_paid_cents, 0) <> o.usd_cents then
    return query select false, 'amount_mismatch'::text; return;
  end if;

  begin
    update reading_orders
       set paypal_capture_id = p_capture_id, buyer_email = p_email
     where reading_orders.id = o.id;
  exception when unique_violation then
    return query select false, 'capture_reused'::text; return;
  end;

  -- Khoá dòng đơn ở trên KHÔNG đủ: hai đơn khác nhau cùng (user, slug) chốt đồng thời sẽ cùng thấy "chưa mở" ⇒ thu hai
  -- lần mà không ai biết (credit_transactions không có UNIQUE theo user+slug). Khoá theo (user, slug) tới hết giao dịch;
  -- giao dịch sau chờ, rồi thấy dòng âm của giao dịch trước ⇒ 'paid_duplicate' + log.
  perform pg_advisory_xact_lock(hashtextextended(o.user_id::text || '|' || o.slug, 0));

  if exists (
    select 1 from credit_transactions ct
     where ct.user_id = o.user_id and ct.slug = o.slug and ct.amount < 0
  ) then
    update reading_orders set status = 'paid_duplicate', paid_at = now() where reading_orders.id = o.id;
    return query select false, 'duplicate_paid'::text; return;
  end if;

  insert into credit_transactions (user_id, amount, type, description, paypal_order_id, amount_vnd, gateway, created_at)
  values (o.user_id, o.credits, 'reading_sale', 'PayPal: thanh toán bản luận ' || o.tool_id, o.paypal_order_id, p_amount_vnd, 'paypal', now());
  insert into credit_transactions (user_id, amount, type, description, slug, gateway, created_at)
  values (o.user_id, -o.credits, o.tool_type, 'PayPal: mở bản luận ' || o.tool_id, o.slug, 'paypal', now());

  update reading_orders set status = 'paid', paid_at = now() where reading_orders.id = o.id;
  return query select true, 'ok'::text;
end;
$$;

revoke all on function public.reading_settle(uuid, text, integer, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.reading_settle(uuid, text, integer, text, text, integer) to service_role;

-- ── Báo cáo doanh thu đếm cả bản luận bán thẳng ────────────────
-- Sửa TỪ định nghĩa đang chạy (không chép bản cũ trong repo, dễ lùi phiên bản): thay `type = 'topup'` bằng
-- `type in ('topup','reading_sale')` trong đúng 7 hàm báo cáo/gác. CỐ Ý không đụng trigger thưởng giới thiệu và các hàm
-- chốt nạp. Chạy lại được (lần sau không còn mẫu để thay). CREATE OR REPLACE giữ nguyên quyền của hàm.
do $do$
declare r record; d text; n int := 0;
begin
  for r in
    select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname in ('marketing_revenue','marketing_funnel','marketing_sources',
       'marketing_campaigns','dashboard_content_revenue','campaign_funnel_daily','viral_free_gen_gate')
  loop
    d := pg_get_functiondef(r.oid);
    if d ~ 'type\s*=\s*''topup''' then
      execute regexp_replace(d, 'type\s*=\s*''topup''', 'type in (''topup'',''reading_sale'')', 'g');
      n := n + 1;
    end if;
  end loop;
  raise notice 'reading_sale: đã sửa % hàm báo cáo', n;
end $do$;
