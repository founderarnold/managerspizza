-- Undo 20261224000000_chat_comforts.sql. Messages are kept; replies, edit marks and photos in chat are lost.
-- Roll the app back first. Delete the files in Storage > chat-photos before the bucket can be removed.
begin;
drop index if exists public.messages_changed;
drop index if exists public.messages_photo_once;
alter table public.messages drop constraint if exists messages_photo_path_ok;
alter table public.messages drop column if exists reply_to, drop column if exists edited_at, drop column if exists removed_at, drop column if exists photo_path;
delete from storage.buckets where id = 'chat-photos' and not exists (select 1 from storage.objects where bucket_id = 'chat-photos');
commit;
