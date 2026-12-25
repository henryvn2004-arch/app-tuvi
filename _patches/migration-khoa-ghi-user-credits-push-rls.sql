-- ============================================================
-- Khoá ghi `user_credits` từ client + bịt đọc/xoá `push_subscriptions` (2026-12-25)
-- ============================================================
-- VÌ SAO
--   • `user_credits`: policy `own_credits` là FOR ALL và anon/authenticated giữ
--     INSERT/UPDATE/DELETE mức bảng ⇒ user đăng nhập tự sửa được `balance` qua
--     PostgREST. Client chỉ cần ĐỌC dòng của mình (public/auth.js). Mọi đường ghi
--     đi qua service key hoặc RPC SECURITY DEFINER.
--   • `push_subscriptions`: nhánh `user_id IS NULL` cho BẤT KỲ AI đọc (endpoint +
--     khoá p256dh/auth) và xoá đăng ký của khách vô danh. INSERT mở (`true`) không
--     ai dùng: đăng ký đi qua /api/push-subscribe bằng service key.
--
-- Chạy lại được nhiều lần. service_role (BYPASSRLS) không đổi.
--
-- ROLLBACK (mở lại đúng trạng thái cũ, kể cả hai lỗ trên):
--   begin;
--   grant insert, update, delete, truncate on public.user_credits to anon, authenticated;
--   drop policy if exists own_credits on public.user_credits;
--   create policy own_credits on public.user_credits for all using (auth.uid() = user_id);
--   drop policy if exists push_select_own on public.push_subscriptions;
--   create policy push_select_own on public.push_subscriptions for select
--     using ((auth.uid() = user_id) or (user_id is null));
--   drop policy if exists push_delete_own on public.push_subscriptions;
--   create policy push_delete_own on public.push_subscriptions for delete
--     using ((auth.uid() = user_id) or (user_id is null));
--   drop policy if exists push_insert_anon on public.push_subscriptions;
--   create policy push_insert_anon on public.push_subscriptions for insert with check (true);
--   commit;
-- ============================================================

begin;

-- ── user_credits ─────────────────────────────────────────────
revoke insert, update, delete, truncate on public.user_credits from public, anon, authenticated;

drop policy if exists own_credits on public.user_credits;
create policy own_credits on public.user_credits
  for select using (auth.uid() = user_id);

-- ── push_subscriptions ───────────────────────────────────────
drop policy if exists push_select_own on public.push_subscriptions;
create policy push_select_own on public.push_subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists push_delete_own on public.push_subscriptions;
create policy push_delete_own on public.push_subscriptions
  for delete using (auth.uid() = user_id);

drop policy if exists push_insert_anon on public.push_subscriptions;

commit;
