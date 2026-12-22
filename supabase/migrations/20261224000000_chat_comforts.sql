-- FLAME PH Chat, Phase 3 on Manager's Pizza (owner: "ready for next phase?", 22 Dec 2026): send a photo (for example
-- of an order that arrived wrong), reply to one message, edit your message within 15 minutes, and remove it.
-- Same ideas as flameph.org, kept small for an order chat. Writes still go through the server after it checks who you
-- are (conversationRole), as before.
--
-- Additive only:
--   1. chat-photos: a PRIVATE bucket (4 MB, photos only; photos are made smaller on the phone first). No rules for phones at all: only the server uploads, and
--      photos open through signed links that last an hour, made only for people who can read that chat.
--   2. messages: reply_to, edited_at, removed_at, photo_path. Old messages are unchanged.
-- Undo: supabase/rollback/20261224000000_chat_comforts.down.sql.

begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

alter table public.messages add column if not exists reply_to bigint references public.messages (id) on delete set null;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists removed_at timestamptz;
alter table public.messages add column if not exists photo_path text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_photo_path_ok') then
    alter table public.messages add constraint messages_photo_path_ok check (
      photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|heic)$');
  end if;
end $$;
create unique index if not exists messages_photo_once on public.messages (photo_path) where photo_path is not null;
create index if not exists messages_changed on public.messages (conversation_id, greatest(edited_at, removed_at)) where edited_at is not null or removed_at is not null;
commit;

-- Checks after applying:
--   select public from storage.buckets where id = 'chat-photos';                                                -- false
--   select count(*) from information_schema.columns where table_name = 'messages'
--     and column_name in ('reply_to', 'edited_at', 'removed_at', 'photo_path');                                   -- 4
--   select count(*) from pg_policies where schemaname = 'storage' and qual like '%chat-photos%';                 -- 0
