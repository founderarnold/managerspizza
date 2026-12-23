-- Undo 20261225000000_team_inbox.sql. Roll the app back first (revert the pull request).
-- Chats and messages are kept. Greeting and away messages already sent stay in the chats as ordinary messages.
-- Before anything is removed, the team data is copied into the schema backup_team_inbox_undo, so nothing is lost:
-- who handled each chat, labels, follow-ups, staff notes and history, quick replies, settings, and staff first names
-- on messages.
begin;
create schema if not exists backup_team_inbox_undo;
revoke all on schema backup_team_inbox_undo from public, anon, authenticated;
do $$ begin
  if to_regclass('public.chat_team_state') is not null then
    execute 'create table if not exists backup_team_inbox_undo.chat_team_state as table public.chat_team_state';
    execute 'create table if not exists backup_team_inbox_undo.chat_notes as table public.chat_notes';
    execute 'create table if not exists backup_team_inbox_undo.chat_quick_replies as table public.chat_quick_replies';
    execute 'create table if not exists backup_team_inbox_undo.chat_settings as table public.chat_settings';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'messages' and column_name = 'staff_name') then
    execute 'create table if not exists backup_team_inbox_undo.message_team_columns as
             select id, staff_name, auto_kind from public.messages where staff_name is not null or auto_kind is not null';
  end if;
end $$;

drop trigger if exists messages_team_before on public.messages;
drop trigger if exists messages_team_after on public.messages;
drop function if exists public.messages_team_before();
drop function if exists public.messages_team_after();
drop function if exists public.team_take_chat(uuid);
drop function if exists public.team_hand_over(uuid, uuid);
drop function if exists public.team_set_label(uuid, text);
drop function if exists public.team_set_follow_up(uuid, timestamptz, text);
drop function if exists public.team_move_branch(uuid, text);
drop function if exists public.team_members(text);
drop function if exists public.team_handler_names(uuid[]);
drop function if exists public.team_is_open(jsonb, timestamptz);

drop table if exists public.chat_team_state;
drop table if exists public.chat_notes;
drop table if exists public.chat_quick_replies;
drop table if exists public.chat_settings;

drop function if exists public.team_can_manage(text);
drop function if exists public.team_is_staff();
drop function if exists public.team_level(text);
drop function if exists public.team_level_of(uuid, text);
drop function if exists public.team_first_name(uuid);

drop index if exists public.messages_auto;
alter table public.messages drop constraint if exists messages_auto_kind_ok;
alter table public.messages drop column if exists staff_name, drop column if exists auto_kind;
commit;

-- Checks after undo:
--   select count(*) from pg_tables where schemaname = 'public' and tablename like 'chat\_%';   -- 0
--   select count(*) from public.messages;                                                     -- same as before
--   select count(*) from backup_team_inbox_undo.chat_notes;                                    -- the notes that were there
