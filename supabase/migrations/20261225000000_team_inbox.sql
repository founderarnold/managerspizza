-- Team inbox for branch staff (owner said yes 23 Dec 2026, after flameph.org's shared Business inbox, Phase 5).
--
-- Branch staff share one inbox for customer chats, kept as simple as an order chat needs. Manager's Pizza keeps its
-- own records here; nothing is copied to or from another site.
--
-- Roles reuse staff_roles (no new role names):
--   Owner   = founder, super_admin, admin: every branch, every chat, all settings.
--   Manager = branch_oic of a branch: that branch's chats; hands over, moves chats, sets that branch's quick
--             replies, greeting, away message and hours.
--   Agent   = staff (and finance) of a branch: that branch's chats, as today.
--   Admins listed only in the ADMIN_EMAILS setting have no row in staff_roles, so the database does not know them.
--   The Team inbox asks them to add themselves as Owner first.
--
-- Additive only:
--   1. chat_team_state: one row per chat, staff only: who handles it, label (New, Quoted, Paid, Done), follow-up.
--   2. chat_notes: staff-only notes and the handover history. Customers can never read them.
--   3. chat_quick_replies: ready answers with a shortcut (/price). chat_settings: greeting, away message, hours.
--   4. messages.staff_name (the staff member's first name, shown to the customer) and messages.auto_kind
--      (greeting or away message).
--   5. Rules in the database: one person answers a chat at a time. The first staff reply takes the chat; anyone
--      else's reply is refused until they take over. Owners and managers can take over any time; agents after the
--      chat has been quiet on staff's side for 15 minutes. Every take-over and handover is written in the notes.
--   6. A customer message turns Done back to New, and sends the greeting (first message only) or the away message
--      (outside hours, at most once in 12 hours).
-- Row level security stays on for every table. Staff-only tables have no write rights for phones except notes,
-- quick replies and settings, which the rules below limit to the right people. Everything else goes through the
-- team_* functions, which check the caller.
-- Undo: supabase/rollback/20261225000000_team_inbox.down.sql.

begin;

-- 1. Who is this person for a branch? 'owner', 'manager', 'agent' or null.
create or replace function public.team_level_of(p_user uuid, p_branch text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_user is null then null
    when exists (select 1 from public.staff_roles r where r.user_id = p_user and r.role in ('founder', 'super_admin', 'admin')) then 'owner'
    when p_branch is not null and exists (select 1 from public.staff_roles r where r.user_id = p_user and r.branch_slug = p_branch and r.role = 'branch_oic') then 'manager'
    when p_branch is not null and exists (select 1 from public.staff_roles r where r.user_id = p_user and r.branch_slug = p_branch and r.role in ('staff', 'finance')) then 'agent'
  end;
$$;
revoke all on function public.team_level_of(uuid, text) from public, anon, authenticated;

create or replace function public.team_level(p_branch text) returns text
language sql stable security definer set search_path = public as $$ select public.team_level_of(auth.uid(), p_branch); $$;
revoke all on function public.team_level(text) from public, anon;
grant execute on function public.team_level(text) to authenticated;

-- Staff of any branch (for quick replies and settings meant for every branch).
create or replace function public.team_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.staff_roles r where r.user_id = auth.uid()
    and r.role in ('founder', 'super_admin', 'admin', 'branch_oic', 'staff', 'finance'));
$$;
revoke all on function public.team_is_staff() from public, anon;
grant execute on function public.team_is_staff() to authenticated;

-- Owners for every branch (null = settings for all branches); managers for their own branch.
create or replace function public.team_can_manage(p_branch text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.team_level(p_branch) = 'owner' or (p_branch is not null and public.team_level(p_branch) = 'manager'), false);
$$;
revoke all on function public.team_can_manage(text) from public, anon;
grant execute on function public.team_can_manage(text) to authenticated;

create or replace function public.team_first_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(split_part(trim(coalesce(p.full_name, '')), ' ', 1), '') from public.profiles p where p.id = p_user;
$$;
revoke all on function public.team_first_name(uuid) from public, anon, authenticated;

-- 2. Tables.
create table if not exists public.chat_team_state (
  conversation_id uuid primary key references public.conversations (id) on delete cascade,
  assigned_to uuid references auth.users (id) on delete set null,
  assigned_at timestamptz,
  label text not null default 'new' check (label in ('new', 'quoted', 'paid', 'done')),
  follow_up_at timestamptz,
  follow_up_note text check (follow_up_note is null or char_length(follow_up_note) <= 200),
  last_staff_reply_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists chat_team_state_assigned on public.chat_team_state (assigned_to) where assigned_to is not null;
create index if not exists chat_team_state_follow_up on public.chat_team_state (follow_up_at) where follow_up_at is not null;

create table if not exists public.chat_notes (
  id bigserial primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null default auth.uid(),
  kind text not null default 'note' check (kind in ('note', 'event')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists chat_notes_conversation on public.chat_notes (conversation_id, id);

create table if not exists public.chat_quick_replies (
  id bigserial primary key,
  branch_slug text references public.branches (slug) on delete cascade, -- null: every branch
  shortcut text not null check (shortcut ~ '^[a-z0-9-]{1,20}$'),
  body text not null check (char_length(body) between 1 and 1000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique nulls not distinct (branch_slug, shortcut)
);

create table if not exists public.chat_settings (
  id bigserial primary key,
  branch_slug text references public.branches (slug) on delete cascade, -- null: every branch without its own
  greeting_on boolean not null default false,
  greeting text check (greeting is null or char_length(greeting) <= 600),
  away_on boolean not null default false,
  away_message text check (away_message is null or char_length(away_message) <= 600),
  -- Opening hours in Philippine time: {"mon": {"open": "08:00", "close": "17:00"}, ...}. A missing day is closed.
  hours jsonb,
  updated_by uuid references auth.users (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (branch_slug)
);

alter table public.chat_team_state enable row level security;
alter table public.chat_notes enable row level security;
alter table public.chat_quick_replies enable row level security;
alter table public.chat_settings enable row level security;

revoke all on public.chat_team_state, public.chat_notes, public.chat_quick_replies, public.chat_settings from anon, authenticated;
grant select on public.chat_team_state to authenticated;
grant select, insert on public.chat_notes to authenticated;
grant select, insert, update, delete on public.chat_quick_replies, public.chat_settings to authenticated;
revoke all on sequence public.chat_notes_id_seq, public.chat_quick_replies_id_seq, public.chat_settings_id_seq from anon;
grant usage on sequence public.chat_notes_id_seq, public.chat_quick_replies_id_seq, public.chat_settings_id_seq to authenticated;

-- Staff who can see the chat (the same rule as the chat itself, chat_staff_can). Customers: nothing.
drop policy if exists "team state for staff of the chat" on public.chat_team_state;
create policy "team state for staff of the chat" on public.chat_team_state for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id and public.chat_staff_can(c.branch_slug)));
drop policy if exists "notes for staff of the chat" on public.chat_notes;
create policy "notes for staff of the chat" on public.chat_notes for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id and public.chat_staff_can(c.branch_slug)));
drop policy if exists "staff add own notes" on public.chat_notes;
create policy "staff add own notes" on public.chat_notes for insert to authenticated
  with check (kind = 'note' and author_id = auth.uid()
    and exists (select 1 from public.conversations c where c.id = conversation_id and public.chat_staff_can(c.branch_slug)));

drop policy if exists "staff read quick replies" on public.chat_quick_replies;
create policy "staff read quick replies" on public.chat_quick_replies for select to authenticated
  using (case when branch_slug is null then public.team_is_staff() else public.chat_staff_can(branch_slug) end);
drop policy if exists "managers add quick replies" on public.chat_quick_replies;
create policy "managers add quick replies" on public.chat_quick_replies for insert to authenticated
  with check (public.team_can_manage(branch_slug) and created_by = auth.uid());
drop policy if exists "managers change quick replies" on public.chat_quick_replies;
create policy "managers change quick replies" on public.chat_quick_replies for update to authenticated
  using (public.team_can_manage(branch_slug)) with check (public.team_can_manage(branch_slug));
drop policy if exists "managers remove quick replies" on public.chat_quick_replies;
create policy "managers remove quick replies" on public.chat_quick_replies for delete to authenticated
  using (public.team_can_manage(branch_slug));

drop policy if exists "staff read chat settings" on public.chat_settings;
create policy "staff read chat settings" on public.chat_settings for select to authenticated
  using (case when branch_slug is null then public.team_is_staff() else public.chat_staff_can(branch_slug) end);
drop policy if exists "managers add chat settings" on public.chat_settings;
create policy "managers add chat settings" on public.chat_settings for insert to authenticated
  with check (public.team_can_manage(branch_slug));
drop policy if exists "managers change chat settings" on public.chat_settings;
create policy "managers change chat settings" on public.chat_settings for update to authenticated
  using (public.team_can_manage(branch_slug)) with check (public.team_can_manage(branch_slug));
drop policy if exists "managers remove chat settings" on public.chat_settings;
create policy "managers remove chat settings" on public.chat_settings for delete to authenticated
  using (public.team_can_manage(branch_slug));

-- 3. Messages: the staff member's first name and automatic messages.
alter table public.messages add column if not exists staff_name text;
alter table public.messages add column if not exists auto_kind text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_auto_kind_ok') then
    alter table public.messages add constraint messages_auto_kind_ok check (auto_kind is null or auto_kind in ('greeting', 'away'));
  end if;
end $$;
create index if not exists messages_auto on public.messages (conversation_id, created_at desc) where auto_kind is not null;

-- Open now? Hours in Philippine time. No hours set: always open (no away message).
create or replace function public.team_is_open(p_hours jsonb, p_at timestamptz) returns boolean
language plpgsql immutable set search_path = public as $$
declare local timestamp := p_at at time zone 'Asia/Manila'; d jsonb; t time;
begin
  if p_hours is null or jsonb_typeof(p_hours) <> 'object' then return true; end if;
  d := p_hours -> (array['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])[extract(dow from local)::int + 1];
  if d is null or d ->> 'open' is null or d ->> 'close' is null then return false; end if;
  t := local::time;
  return t >= (d ->> 'open')::time and t < (d ->> 'close')::time;
exception when others then return true;
end $$;

-- One person answers at a time. Runs before a staff message is saved.
create or replace function public.messages_team_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare br text; lvl text; s public.chat_team_state;
begin
  if not new.from_staff or new.sender_id is null then return new; end if;
  select branch_slug into br from public.conversations where id = new.conversation_id;
  lvl := public.team_level_of(new.sender_id, br);
  new.staff_name := coalesce(new.staff_name, public.team_first_name(new.sender_id));
  -- Admins known only from the ADMIN_EMAILS setting are not in staff_roles: the server already checked them.
  if lvl is null then return new; end if;
  insert into public.chat_team_state (conversation_id) values (new.conversation_id) on conflict do nothing;
  select * into s from public.chat_team_state where conversation_id = new.conversation_id for update;
  if s.assigned_to is null then
    update public.chat_team_state set assigned_to = new.sender_id, assigned_at = now(), updated_at = now() where conversation_id = new.conversation_id;
    insert into public.chat_notes (conversation_id, author_id, kind, body)
      values (new.conversation_id, new.sender_id, 'event', coalesce(new.staff_name, 'Staff') || ' started handling this chat.');
  elsif s.assigned_to <> new.sender_id then
    raise exception 'chat_handled_by_other' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists messages_team_before on public.messages;
create trigger messages_team_before before insert on public.messages for each row execute function public.messages_team_before();

-- After a message: staff reply time; for a customer message, Done goes back to New, then greeting or away message.
create or replace function public.messages_team_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare br text; cfg public.chat_settings;
begin
  if new.from_staff then
    if new.sender_id is not null then
      update public.chat_team_state set last_staff_reply_at = new.created_at, updated_at = now() where conversation_id = new.conversation_id;
    end if;
    return null;
  end if;
  insert into public.chat_team_state (conversation_id) values (new.conversation_id) on conflict do nothing;
  update public.chat_team_state set label = 'new', updated_at = now() where conversation_id = new.conversation_id and label = 'done';
  select branch_slug into br from public.conversations where id = new.conversation_id;
  select * into cfg from public.chat_settings where branch_slug = br;
  if not found then select * into cfg from public.chat_settings where branch_slug is null; end if;
  if not found then return null; end if;
  if cfg.greeting_on and nullif(trim(cfg.greeting), '') is not null
     and not exists (select 1 from public.messages m where m.conversation_id = new.conversation_id and m.id <> new.id and not m.from_staff)
     and not exists (select 1 from public.messages m where m.conversation_id = new.conversation_id and m.auto_kind = 'greeting') then
    insert into public.messages (conversation_id, sender_id, from_staff, body, auto_kind) values (new.conversation_id, null, true, trim(cfg.greeting), 'greeting');
  end if;
  if cfg.away_on and nullif(trim(cfg.away_message), '') is not null and not public.team_is_open(cfg.hours, now())
     and not exists (select 1 from public.messages m where m.conversation_id = new.conversation_id and m.auto_kind = 'away' and m.created_at > now() - interval '12 hours') then
    insert into public.messages (conversation_id, sender_id, from_staff, body, auto_kind) values (new.conversation_id, null, true, trim(cfg.away_message), 'away');
  end if;
  return null;
end $$;
drop trigger if exists messages_team_after on public.messages;
create trigger messages_team_after after insert on public.messages for each row execute function public.messages_team_after();

revoke all on function public.messages_team_before(), public.messages_team_after() from public, anon, authenticated;

-- 4. Team actions. Each one checks the caller and writes the history.
create or replace function public.team_take_chat(p_conv uuid) returns text
language plpgsql security definer set search_path = public as $$
declare br text; lvl text; s public.chat_team_state; me uuid := auth.uid(); quiet timestamptz;
begin
  select branch_slug into br from public.conversations where id = p_conv;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  lvl := public.team_level(br);
  if lvl is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.chat_team_state (conversation_id) values (p_conv) on conflict do nothing;
  select * into s from public.chat_team_state where conversation_id = p_conv for update;
  if s.assigned_to = me then return 'yours'; end if;
  if s.assigned_to is not null and lvl = 'agent' then
    quiet := greatest(s.assigned_at, s.last_staff_reply_at);
    if quiet > now() - interval '15 minutes' then raise exception 'wait_to_take_over' using errcode = 'P0001'; end if;
  end if;
  update public.chat_team_state set assigned_to = me, assigned_at = now(), updated_at = now() where conversation_id = p_conv;
  insert into public.chat_notes (conversation_id, author_id, kind, body) values (p_conv, me, 'event',
    coalesce(public.team_first_name(me), 'Staff') || case when s.assigned_to is null then ' took this chat.'
      else ' took over from ' || coalesce(public.team_first_name(s.assigned_to), 'a teammate') || '.' end);
  return 'taken';
end $$;

-- Hand over to a teammate who can see the chat, or (p_to null) leave it for anyone. The person handling it,
-- the branch manager or an owner.
create or replace function public.team_hand_over(p_conv uuid, p_to uuid) returns text
language plpgsql security definer set search_path = public as $$
declare br text; lvl text; s public.chat_team_state; me uuid := auth.uid();
begin
  select branch_slug into br from public.conversations where id = p_conv;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  lvl := public.team_level(br);
  if lvl is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.chat_team_state (conversation_id) values (p_conv) on conflict do nothing;
  select * into s from public.chat_team_state where conversation_id = p_conv for update;
  if lvl = 'agent' and s.assigned_to is distinct from me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_to is not null and public.team_level_of(p_to, br) is null then raise exception 'not_on_team' using errcode = 'P0001'; end if;
  update public.chat_team_state set assigned_to = p_to, assigned_at = case when p_to is null then null else now() end, updated_at = now()
   where conversation_id = p_conv;
  insert into public.chat_notes (conversation_id, author_id, kind, body) values (p_conv, me, 'event',
    coalesce(public.team_first_name(me), 'Staff') || case when p_to is null then ' left this chat for the team.'
      else ' handed this chat to ' || coalesce(public.team_first_name(p_to), 'a teammate') || '.' end);
  return 'ok';
end $$;

create or replace function public.team_set_label(p_conv uuid, p_label text) returns text
language plpgsql security definer set search_path = public as $$
declare br text;
begin
  select branch_slug into br from public.conversations where id = p_conv;
  if not found or public.team_level(br) is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_label not in ('new', 'quoted', 'paid', 'done') then raise exception 'bad_label' using errcode = 'P0001'; end if;
  insert into public.chat_team_state (conversation_id, label) values (p_conv, p_label)
  on conflict (conversation_id) do update set label = excluded.label, updated_at = now();
  return 'ok';
end $$;

create or replace function public.team_set_follow_up(p_conv uuid, p_at timestamptz, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare br text;
begin
  select branch_slug into br from public.conversations where id = p_conv;
  if not found or public.team_level(br) is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.chat_team_state (conversation_id, follow_up_at, follow_up_note) values (p_conv, p_at, case when p_at is null then null else left(nullif(trim(p_note), ''), 200) end)
  on conflict (conversation_id) do update set follow_up_at = excluded.follow_up_at, follow_up_note = excluded.follow_up_note, updated_at = now();
  return 'ok';
end $$;

-- Send a chat to another branch: owners, or the manager of the branch it is in now. The new branch's team gets it
-- unassigned.
create or replace function public.team_move_branch(p_conv uuid, p_branch text) returns text
language plpgsql security definer set search_path = public as $$
declare br text; lvl text; me uuid := auth.uid(); city text;
begin
  select branch_slug into br from public.conversations where id = p_conv;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  lvl := public.team_level(br);
  if lvl is null or lvl = 'agent' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select b.city into city from public.branches b where b.slug = p_branch;
  if not found then raise exception 'bad_branch' using errcode = 'P0001'; end if;
  if p_branch is not distinct from br then return 'ok'; end if;
  update public.conversations set branch_slug = p_branch where id = p_conv;
  insert into public.chat_team_state (conversation_id) values (p_conv) on conflict do nothing;
  update public.chat_team_state set assigned_to = null, assigned_at = null, updated_at = now() where conversation_id = p_conv;
  insert into public.chat_notes (conversation_id, author_id, kind, body)
    values (p_conv, me, 'event', coalesce(public.team_first_name(me), 'Staff') || ' sent this chat to the ' || city || ' branch.');
  return 'ok';
end $$;

-- Teammates who can see a branch's chats (for "Hand over to"), with first names only.
create or replace function public.team_members(p_branch text) returns table (user_id uuid, first_name text, level text)
language sql stable security definer set search_path = public as $$
  select u.user_id, coalesce(public.team_first_name(u.user_id), 'Staff'), public.team_level_of(u.user_id, p_branch)
    from (select distinct r.user_id from public.staff_roles r
           where r.role in ('founder', 'super_admin', 'admin') or (p_branch is not null and r.branch_slug = p_branch and r.role in ('branch_oic', 'staff', 'finance'))) u
   where public.team_level(p_branch) is not null
   order by 3, 2;
$$;

-- First names of the people handling chats the caller can see (for the inbox list).
create or replace function public.team_handler_names(p_users uuid[]) returns table (user_id uuid, first_name text)
language sql stable security definer set search_path = public as $$
  select u, coalesce(public.team_first_name(u), 'Staff') from unnest(p_users) u
   where public.team_is_staff() and exists (select 1 from public.staff_roles r where r.user_id = u);
$$;

revoke all on function public.team_take_chat(uuid), public.team_hand_over(uuid, uuid), public.team_set_label(uuid, text),
  public.team_set_follow_up(uuid, timestamptz, text), public.team_move_branch(uuid, text), public.team_members(text),
  public.team_handler_names(uuid[]), public.team_is_open(jsonb, timestamptz) from public, anon;
grant execute on function public.team_take_chat(uuid), public.team_hand_over(uuid, uuid), public.team_set_label(uuid, text),
  public.team_set_follow_up(uuid, timestamptz, text), public.team_move_branch(uuid, text), public.team_members(text),
  public.team_handler_names(uuid[]), public.team_is_open(jsonb, timestamptz) to authenticated;
commit;

-- Checks after applying:
--   select count(*) from pg_tables where schemaname = 'public' and tablename in
--     ('chat_team_state', 'chat_notes', 'chat_quick_replies', 'chat_settings') and rowsecurity;                     -- 4
--   select count(*) from information_schema.columns where table_name = 'messages' and column_name in ('staff_name', 'auto_kind'); -- 2
--   select has_function_privilege('anon', 'public.team_take_chat(uuid)', 'execute');                                    -- false
--   select count(*) from information_schema.role_table_grants where grantee = 'anon'
--     and table_name in ('chat_team_state', 'chat_notes', 'chat_quick_replies', 'chat_settings');                         -- 0
--   select count(*) from public.messages;                                                                              -- same as before
