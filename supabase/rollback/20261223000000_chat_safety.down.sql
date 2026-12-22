-- Undo 20261223000000_chat_safety.sql. Every message is kept. After this, deploy the previous website version too:
-- the new one reads branch chats as the signed-in staff member and needs the staff read rules.
begin;
drop policy if exists "staff branch conversations" on public.conversations;
drop policy if exists "staff branch messages" on public.messages;
drop trigger if exists messages_speed_limit on public.messages;
drop function if exists public.messages_speed_limit();
drop index if exists public.messages_sender_idx;
drop index if exists public.messages_client;
alter table public.messages drop column if exists client_id;
drop function if exists public.chat_staff_can(text);
commit;
