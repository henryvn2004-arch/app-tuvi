-- _patches/migration-reading-orders-paypal.sql
-- ============================================================
-- Mua THẲNG từng bản luận giải bằng PayPal (Henry chốt 22/12). Khách không thấy Lượng; sổ Lượng chỉ là sổ ngầm:
-- hai dòng +N / −N trong MỘT giao dịch ⇒ số dư KHÔNG đổi, dòng âm có slug là thứ `hasSlugAccess` đọc để mở khoá.
--
-- CHƯA ÁP vào DB nào. Chỉ thêm bảng + hàm mới, không đụng bảng/hàm đang chạy ⇒ áp được trước hay sau deploy.
-- Phải áp TRƯỚC khi bật `billing.reading_checkout_enabled`.
--
-- Dòng +N dùng type='topup' + gateway='paypal' + amount_vnd để báo cáo doanh thu (đếm type='topup') không mù.
-- Hệ quả: trigger thưởng giới thiệu trên dòng topup vẫn chạy (thưởng Lượng ngầm, khách không thấy).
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
  created_at         timestamptz not null default now(),
  paid_at            timestamptz,
  refunded_at        timestamptz
);

create unique index if not exists reading_orders_pp_order_uidx
  on public.reading_orders (paypal_order_id) where paypal_order_id is not null;
create unique index if not exists reading_orders_pp_capture_uidx
  on public.reading_orders (paypal_capture_id) where paypal_capture_id is not null;
create index if not exists reading_orders_user_slug_idx on public.reading_orders (user_id, slug);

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

  if exists (
    select 1 from credit_transactions ct
     where ct.user_id = o.user_id and ct.slug = o.slug and ct.amount < 0
  ) then
    update reading_orders set status = 'paid_duplicate', paid_at = now() where reading_orders.id = o.id;
    return query select false, 'duplicate_paid'::text; return;
  end if;

  insert into credit_transactions (user_id, amount, type, description, paypal_order_id, amount_vnd, gateway, created_at)
  values (o.user_id, o.credits, 'topup', 'PayPal: thanh toán bản luận ' || o.tool_id, o.paypal_order_id, p_amount_vnd, 'paypal', now());
  insert into credit_transactions (user_id, amount, type, description, slug, gateway, created_at)
  values (o.user_id, -o.credits, o.tool_type, 'PayPal: mở bản luận ' || o.tool_id, o.slug, 'paypal', now());

  update reading_orders set status = 'paid', paid_at = now() where reading_orders.id = o.id;
  return query select true, 'ok'::text;
end;
$$;

revoke all on function public.reading_settle(uuid, text, integer, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.reading_settle(uuid, text, integer, text, text, integer) to service_role;
