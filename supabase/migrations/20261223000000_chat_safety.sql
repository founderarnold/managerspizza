-- FLAME PH Chat, Phase 1 (owner said yes 23 Dec 2026): safer branch chat.
--
-- Before this, only customers had database rules for chat ("own conversations", "own messages"); branch staff read
-- chats through the server's master key, so the only thing keeping one branch out of another branch's customer chats
-- was the website code. This adds the same rule in the database, so the website can read chats as the signed-in
-- person and the database itself refuses anything outside their branch.
--
--   1. chat_staff_can(branch): founder, super admin and admin: every branch. Branch OIC, branch staff and finance:
--      only their own branches (staff_roles.branch_slug). Everyone else: no.
--   2. Read rules for staff on conversations and messages, using chat_staff_can. Customers' rules are unchanged.
--   3. A send speed limit in the database: customers 30 messages per 10 minutes and 300 a day; staff 120 per
--      10 minutes (busy branches answer many customers).
--   4. messages.client_id: a random id the phone makes for each message; the same id twice is refused, so a retry
--      or double tap never makes a second message.
-- Additive only. Undo: supabase/rollback/20261223000000_chat_safety.down.sql.

create or replace function public.chat_staff_can(p_branch text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.staff_roles r
     where r.user_id = auth.uid()
       and (r.role in ('founder', 'super_admin', 'admin')
            or (p_branch is not null and r.branch_slug = p_branch and r.role in ('branch_oic', 'staff', 'finance'))));
$$;
revoke all on function public.chat_staff_can(text) from public, anon;
grant execute on function public.chat_staff_can(text) to authenticated;

drop policy if exists "staff branch conversations" on public.conversations;
create policy "staff branch conversations" on public.conversations for select to authenticated using (public.chat_staff_can(branch_slug));
drop policy if exists "staff branch messages" on public.messages;
create policy "staff branch messages" on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id and public.chat_staff_can(c.branch_slug)));

create or replace function public.messages_speed_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare n10 int; nday int;
begin
  if new.sender_id is null then return new; end if;
  select count(*) filter (where created_at > now() - interval '10 minutes'), count(*) filter (where created_at > now() - interval '1 day')
    into n10, nday from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 day';
  if new.from_staff then
    if n10 >= 120 then raise exception 'message_rate_limit' using errcode = 'P0001'; end if;
  elsif n10 >= 30 or nday >= 300 then
    raise exception 'message_rate_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists messages_speed_limit on public.messages;
create trigger messages_speed_limit before insert on public.messages for each row execute function public.messages_speed_limit();
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);

alter table public.messages add column if not exists client_id uuid;
create unique index if not exists messages_client on public.messages (sender_id, client_id) where client_id is not null;
