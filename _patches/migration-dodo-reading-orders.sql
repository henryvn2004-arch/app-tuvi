-- _patches/migration-dodo-reading-orders.sql
-- ============================================================
-- Dodo Payments (merchant of record) — bán TỪNG bản luận giải, KHÔNG bán gói Lượng.
-- Dodo cấm "stored value" nên khách trả đúng giá USD của MỘT bản luận giải; Lượng chỉ còn là sổ nội bộ.
--
-- ĐÃ ÁP lên prod (project Tử Vi Minh Bảo) 2026-12-18 theo lời Henry, bản có p_tax_cents; đọc ngược lại đúng (RLS bật,
-- anon/authenticated không có quyền, service_role có). Đừng chạy lại bản cũ 5 tham số.
-- An toàn chạy TRƯỚC deploy: chỉ thêm bảng + hàm mới, không đụng bảng/hàm đang chạy.
--
-- Thiết kế (xem PR): dodo_orders.dodo_payment_id UNIQUE = mutex chống trùng; `dodo_settle_reading` chạy trong MỘT
-- giao dịch: khoá dòng đơn → ghi HAI dòng sổ (+N 'dodo_grant', −N 'use_<tool>' kèm slug). Tổng = 0 nên SỐ DƯ
-- KHÔNG ĐỔI (không cộng Lượng, không add_credits); dòng âm có slug là thứ `hasSlugAccess` đọc để mở khoá đúng lá số.
-- ============================================================

create table if not exists public.dodo_orders (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null,
  tool_id          text not null,
  tool_type        text not null,                -- type dòng sổ trừ, vd 'use_laso'
  slug             text not null,                -- slug lượt mua (bắt đầu bằng tool_id), do trang tool dựng
  usd_cents        integer not null check (usd_cents > 0),   -- SERVER tính từ tool_pricing × usdPerCredit
  credits          integer not null check (credits > 0),     -- giá Lượng tương đương, chỉ để ghi sổ
  status           text not null default 'pending'
                   check (status in ('pending','paid','paid_duplicate','failed','refunded')),
  dodo_session_id  text,
  dodo_payment_id  text,
  buyer_email      text,
  created_at       timestamptz not null default now(),
  paid_at          timestamptz,
  refunded_at      timestamptz
);

-- UNIQUE đỡ bên dưới mutex: một payment_id chỉ chốt được MỘT đơn.
create unique index if not exists dodo_orders_payment_uidx
  on public.dodo_orders (dodo_payment_id) where dodo_payment_id is not null;
create index if not exists dodo_orders_user_slug_idx on public.dodo_orders (user_id, slug);

-- Chỉ service key (server) đọc/ghi.
alter table public.dodo_orders enable row level security;
revoke all on public.dodo_orders from public, anon, authenticated;

-- ── Chốt một đơn đã thu tiền ─────────────────────────────────
create or replace function public.dodo_settle_reading(
  p_order_id    uuid,
  p_payment_id  text,
  p_paid_cents  integer,   -- data.total_amount của Dodo: ĐÃ GỒM thuế (Dodo cộng thuế LÊN TRÊN giá niêm yết)
  p_currency    text,
  p_email       text,
  p_tax_cents   integer default 0   -- data.tax của Dodo (thiếu = 0)
)
returns table (settled boolean, reason text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  o dodo_orders%rowtype;
  net integer;
begin
  select * into o from dodo_orders where dodo_orders.id = p_order_id for update;
  if not found then
    return query select false, 'no_order'::text; return;
  end if;
  if o.status in ('paid', 'paid_duplicate') then
    -- Cùng payment_id (Dodo gửi lại webhook) ⇒ bình thường. KHÁC payment_id ⇒ khách bị thu LẦN HAI cho một đơn:
    -- trả lý do riêng để webhook `console.error` (trước đây chìm trong 'already_settled', không ai biết mà hoàn).
    if o.dodo_payment_id is not distinct from p_payment_id then
      return query select false, 'already_settled'::text; return;
    end if;
    return query select false, 'order_paid_other_payment'::text; return;
  end if;
  if o.status <> 'pending' then
    return query select false, 'bad_status'::text; return;
  end if;
  if upper(coalesce(p_currency, '')) <> 'USD' then
    return query select false, 'currency'::text; return;
  end if;
  -- So tiền BÁN (đã trừ thuế) với giá server đã chốt: nếu so cả thuế thì khách trả thấp hơn giá mà thuế bù vào
  -- vẫn lọt (Pay-What-You-Want cho khách đổi số tiền). Trường hợp sản phẩm đặt giá ĐÃ GỒM thuế thì total = giá: cũng nhận.
  net := coalesce(p_paid_cents, 0) - greatest(coalesce(p_tax_cents, 0), 0);
  if net < o.usd_cents and coalesce(p_paid_cents, 0) <> o.usd_cents then
    return query select false, 'underpaid'::text; return;
  end if;

  -- Gắn payment_id TRƯỚC (UNIQUE là mutex): payment đã dùng cho đơn khác thì dừng.
  begin
    update dodo_orders
       set dodo_payment_id = p_payment_id, buyer_email = p_email
     where dodo_orders.id = o.id;
  exception when unique_violation then
    return query select false, 'payment_reused'::text; return;
  end;

  -- Đã sở hữu lá số này rồi (vd hai tab cùng thanh toán): ghi nhận, KHÔNG ghi sổ lần hai — chủ site hoàn tiền tay.
  if exists (
    select 1 from credit_transactions ct
     where ct.user_id = o.user_id and ct.slug = o.slug and ct.amount < 0
  ) then
    update dodo_orders set status = 'paid_duplicate', paid_at = now() where dodo_orders.id = o.id;
    return query select false, 'duplicate_paid'::text; return;
  end if;

  -- Hai dòng sổ, tổng 0: sổ giải thích được "đã thu $X cho bản luận này", số dư không đổi.
  insert into credit_transactions (user_id, amount, type, description, gateway, created_at)
  values (o.user_id, o.credits, 'dodo_grant', 'Dodo: thanh toán ' || o.tool_id, 'dodo', now());
  insert into credit_transactions (user_id, amount, type, description, slug, gateway, created_at)
  values (o.user_id, -o.credits, o.tool_type, 'Dodo: mở bản luận ' || o.tool_id, o.slug, 'dodo', now());

  update dodo_orders set status = 'paid', paid_at = now() where dodo_orders.id = o.id;
  return query select true, 'ok'::text;
end;
$$;

revoke all on function public.dodo_settle_reading(uuid, text, integer, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.dodo_settle_reading(uuid, text, integer, text, text, integer) to service_role;
