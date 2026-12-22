-- Local-only checks for 20261224000000_chat_comforts.sql (throwaway copy; rolled back).
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(stmt text) returns boolean language plpgsql as $$
begin execute stmt; return false; exception when others then return true; end $$;
select pg_temp.ok((select not public from storage.buckets where id = 'chat-photos'), 'chat photos bucket is private');
select pg_temp.ok((select count(*) from pg_policies where schemaname = 'storage' and coalesce(qual, '') || coalesce(with_check, '') like '%chat-photos%') = 0, 'phones get no direct access to chat photos');
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000d1', 'd1@x.test');
insert into public.conversations (id, user_id, subject) values ('40000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 'Order question');
insert into public.messages (conversation_id, sender_id, body) values ('40000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 'Hi');
insert into public.messages (conversation_id, sender_id, body, reply_to, photo_path) select '40000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', '📷 Photo', max(id), '40000000-0000-4000-8000-0000000000d1/11111111-1111-4111-8111-111111111111.jpg' from public.messages where conversation_id = '40000000-0000-4000-8000-0000000000d1';
select pg_temp.ok(pg_temp.fails($$insert into public.messages (conversation_id, sender_id, body, photo_path) values ('40000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 'x', '40000000-0000-4000-8000-0000000000d1/11111111-1111-4111-8111-111111111111.jpg')$$), 'one photo, one message');
select pg_temp.ok(pg_temp.fails($$insert into public.messages (conversation_id, sender_id, body, photo_path) values ('40000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 'x', '../../secret.jpg')$$), 'odd photo paths refused');
select 'ALL CHAT COMFORTS CHECKS PASSED' as result;
rollback;
