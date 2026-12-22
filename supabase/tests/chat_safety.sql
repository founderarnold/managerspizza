\set ON_ERROR_STOP 1
-- Local-only checks for 20261223000000_chat_safety.sql (run on a throwaway copy built from all migrations; rolled back).
begin;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(stmt text) returns boolean language plpgsql as $$
begin execute stmt; return false; exception when others then return true; end $$;
insert into public.branches (slug, name, city, province, region, lat, lng) select 't-north', 'Test North', 'C', 'P', 'R', 0, 0 where not exists (select 1 from public.branches where slug = 't-north');
insert into public.branches (slug, name, city, province, region, lat, lng) select 't-south', 'Test South', 'C', 'P', 'R', 0, 0 where not exists (select 1 from public.branches where slug = 't-south');
insert into auth.users (id, email) values
 ('00000000-0000-4000-8000-0000000000c1', 'cust@x.test'), ('00000000-0000-4000-8000-0000000000a1', 'north@x.test'),
 ('00000000-0000-4000-8000-0000000000a2', 'south@x.test'), ('00000000-0000-4000-8000-0000000000ad', 'admin@x.test');
insert into public.staff_roles (user_id, role, branch_slug) values
 ('00000000-0000-4000-8000-0000000000a1', 'staff', 't-north'), ('00000000-0000-4000-8000-0000000000a2', 'branch_oic', 't-south'),
 ('00000000-0000-4000-8000-0000000000ad', 'founder', null);
insert into public.conversations (id, user_id, branch_slug, subject) values ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 't-north', 'Boxes');
insert into public.messages (conversation_id, sender_id, body) values ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'Price of 12-inch boxes?');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
select pg_temp.ok((select count(*) from public.conversations where branch_slug = 't-north') = 1, 'north staff sees the north chat');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '20000000-0000-4000-8000-000000000001') = 1, 'north staff reads its messages');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a2', true);
select pg_temp.ok((select count(*) from public.conversations where id = '20000000-0000-4000-8000-000000000001') = 0, 'south OIC cannot see a north chat');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '20000000-0000-4000-8000-000000000001') = 0, 'south OIC cannot read north messages');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000ad', true);
select pg_temp.ok((select count(*) from public.conversations where id = '20000000-0000-4000-8000-000000000001') = 1, 'founder sees every branch');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000c1', true);
select pg_temp.ok((select count(*) from public.conversations where id = '20000000-0000-4000-8000-000000000001') = 1, 'customer still sees their own chat');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000ff', true);
select pg_temp.ok((select count(*) from public.conversations) = 0, 'a stranger sees nothing');
reset role;

-- Speed limit and client id (the server writes with the master key, like the website does).
insert into public.messages (conversation_id, sender_id, body, client_id) values ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'Hi', '30000000-0000-4000-8000-000000000001');
select pg_temp.ok(pg_temp.fails($$insert into public.messages (conversation_id, sender_id, body, client_id) values ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'Hi', '30000000-0000-4000-8000-000000000001')$$), 'same client id refused');
insert into public.messages (conversation_id, sender_id, body) select '20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'm' || g from generate_series(1, 28) g;
select pg_temp.ok(pg_temp.fails($$insert into public.messages (conversation_id, sender_id, body) values ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'one too many')$$), 'customer stopped at 30 in 10 minutes');
insert into public.messages (conversation_id, sender_id, from_staff, body) select '20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', true, 's' || g from generate_series(1, 60) g;
select pg_temp.ok(true, 'staff can send 60 in 10 minutes');
rollback;
