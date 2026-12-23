\set ON_ERROR_STOP 1
-- Local-only checks for 20261225000000_team_inbox.sql (run on a throwaway copy built from all migrations; rolled back).
-- The server writes messages with the master key, as the website does; everything a phone could do directly is
-- tried as that signed-in person (role authenticated) or as nobody (role anon).
begin;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(stmt text) returns boolean language plpgsql as $$
begin execute stmt; return false; exception when others then return true; end $$;
create or replace function pg_temp.err(stmt text) returns text language plpgsql as $$
begin execute stmt; return 'no error'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); end $$;

insert into public.branches (slug, name, city, province, region, lat, lng) select 't-north', 'Test North', 'Northtown', 'P', 'R', 0, 0 where not exists (select 1 from public.branches where slug = 't-north');
insert into public.branches (slug, name, city, province, region, lat, lng) select 't-south', 'Test South', 'Southtown', 'P', 'R', 0, 0 where not exists (select 1 from public.branches where slug = 't-south');
insert into auth.users (id, email) values
 ('00000000-0000-4000-8000-0000000000c1', 'cust1@x.test'), ('00000000-0000-4000-8000-0000000000c2', 'cust2@x.test'),
 ('00000000-0000-4000-8000-0000000000a1', 'ana@x.test'), ('00000000-0000-4000-8000-0000000000a3', 'ben@x.test'),
 ('00000000-0000-4000-8000-0000000000b1', 'mila@x.test'), ('00000000-0000-4000-8000-0000000000e1', 'sol@x.test'),
 ('00000000-0000-4000-8000-0000000000d1', 'owner@x.test'), ('00000000-0000-4000-8000-0000000000ff', 'stranger@x.test');
insert into public.profiles (id, email, full_name, mobile) values
 ('00000000-0000-4000-8000-0000000000c1', 'cust1@x.test', 'Carlo Cruz', '09170000001'),
 ('00000000-0000-4000-8000-0000000000c2', 'cust2@x.test', 'Dina Diaz', '09170000002'),
 ('00000000-0000-4000-8000-0000000000a1', 'ana@x.test', 'Ana Reyes', '09170000003'),
 ('00000000-0000-4000-8000-0000000000a3', 'ben@x.test', 'Ben Santos', '09170000004'),
 ('00000000-0000-4000-8000-0000000000b1', 'mila@x.test', 'Mila Lopez', '09170000005'),
 ('00000000-0000-4000-8000-0000000000e1', 'sol@x.test', 'Sol Tan', '09170000006'),
 ('00000000-0000-4000-8000-0000000000d1', 'owner@x.test', 'Oscar Owner', '09170000007');
insert into public.staff_roles (user_id, role, branch_slug) values
 ('00000000-0000-4000-8000-0000000000a1', 'staff', 't-north'), ('00000000-0000-4000-8000-0000000000a3', 'staff', 't-north'),
 ('00000000-0000-4000-8000-0000000000b1', 'branch_oic', 't-north'), ('00000000-0000-4000-8000-0000000000e1', 'staff', 't-south'),
 ('00000000-0000-4000-8000-0000000000d1', 'founder', null);
insert into public.conversations (id, user_id, branch_slug, subject) values
 ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 't-north', 'Order MP-1'),
 ('50000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000c2', 't-south', 'Boxes'),
 ('50000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-0000000000c1', null, 'Head office question');

-- ===== Levels =====
select pg_temp.ok(public.team_level_of('00000000-0000-4000-8000-0000000000d1', 't-north') = 'owner', 'founder is Owner');
select pg_temp.ok(public.team_level_of('00000000-0000-4000-8000-0000000000b1', 't-north') = 'manager', 'branch OIC is Manager of their branch');
select pg_temp.ok(public.team_level_of('00000000-0000-4000-8000-0000000000b1', 't-south') is null, 'a Manager is nobody at another branch');
select pg_temp.ok(public.team_level_of('00000000-0000-4000-8000-0000000000a1', 't-north') = 'agent', 'branch staff is Agent');
select pg_temp.ok(public.team_level_of('00000000-0000-4000-8000-0000000000c1', 't-north') is null, 'a customer has no team level');

-- ===== First reply takes the chat; others are refused =====
insert into public.messages (conversation_id, sender_id, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'Where is my order?');
select pg_temp.ok((select label from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001') = 'new', 'a customer message makes a New chat');
insert into public.messages (conversation_id, sender_id, from_staff, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', true, 'Checking now po');
select pg_temp.ok((select assigned_to from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001') = '00000000-0000-4000-8000-0000000000a1', 'first staff reply takes the chat');
select pg_temp.ok((select staff_name from public.messages where body = 'Checking now po') = 'Ana', 'the staff first name is saved on the message');
select pg_temp.ok((select count(*) from public.chat_notes where conversation_id = '50000000-0000-4000-8000-000000000001' and kind = 'event' and body = 'Ana started handling this chat.') = 1, 'the history says who started');
select pg_temp.ok(pg_temp.err($$insert into public.messages (conversation_id, sender_id, from_staff, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a3', true, 'Me too')$$) like '%chat_handled_by_other%', 'a second agent''s reply is refused while Ana handles it');
select pg_temp.ok(pg_temp.err($$insert into public.messages (conversation_id, sender_id, from_staff, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000b1', true, 'Manager here')$$) like '%chat_handled_by_other%', 'even the manager must take over before replying');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '50000000-0000-4000-8000-000000000001') = 2, 'refused replies were not saved');

-- ===== What a customer can and cannot read =====
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '50000000-0000-4000-8000-000000000001') = 2, 'the customer reads their chat');
select pg_temp.ok((select staff_name from public.messages where body = 'Checking now po') = 'Ana', 'the customer sees the staff first name');
select pg_temp.ok((select count(*) from public.chat_notes) = 0, 'the customer reads 0 staff notes');
select pg_temp.ok((select count(*) from public.chat_team_state) = 0, 'the customer reads 0 team states (no labels, no follow-ups)');
select pg_temp.ok((select count(*) from public.chat_quick_replies) = 0 and (select count(*) from public.chat_settings) = 0, 'the customer reads no quick replies or settings');
select pg_temp.ok((select count(*) from public.team_members('t-north')) = 0, 'the customer gets no staff list');
select pg_temp.ok((select count(*) from public.team_handler_names(array['00000000-0000-4000-8000-0000000000a1'::uuid])) = 0, 'the customer gets no staff names list');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_notes (conversation_id, author_id, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'hi')$$), 'the customer cannot write a staff note');
select pg_temp.ok(pg_temp.fails($$select public.team_take_chat('50000000-0000-4000-8000-000000000001')$$), 'the customer cannot take the chat');
select pg_temp.ok(pg_temp.fails($$select public.team_set_label('50000000-0000-4000-8000-000000000001', 'done')$$), 'the customer cannot change the label');
select pg_temp.ok(pg_temp.fails($$select public.team_set_follow_up('50000000-0000-4000-8000-000000000001', now(), 'x')$$), 'the customer cannot set a follow-up');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_team_state (conversation_id) values ('50000000-0000-4000-8000-000000000003')$$), 'the customer cannot write team state');

-- ===== Agents: their branch only =====
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1'); -- Sol, south agent
select pg_temp.ok((select count(*) from public.chat_notes where conversation_id = '50000000-0000-4000-8000-000000000001') = 0, 'a south agent reads 0 notes of a north chat');
select pg_temp.ok((select count(*) from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001') = 0, 'a south agent reads no state of a north chat');
select pg_temp.ok((select count(*) from public.conversations where id = '50000000-0000-4000-8000-000000000003') = 0, 'an agent cannot see a head-office chat');
select pg_temp.ok(pg_temp.fails($$select public.team_take_chat('50000000-0000-4000-8000-000000000001')$$), 'a south agent cannot take a north chat by its link');
select pg_temp.ok(pg_temp.fails($$select public.team_set_label('50000000-0000-4000-8000-000000000001', 'done')$$), 'a south agent cannot label a north chat');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_notes (conversation_id, author_id, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000e1', 'peek')$$), 'a south agent cannot note a north chat');
select pg_temp.ok(pg_temp.fails($$select public.team_hand_over('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000e1')$$), 'a south agent cannot hand a north chat to themself');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a3'); -- Ben, north agent
select pg_temp.ok((select count(*) from public.chat_notes where conversation_id = '50000000-0000-4000-8000-000000000001') = 1, 'a north agent reads the north chat history');
select pg_temp.ok((select count(*) from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001') = 1, 'a north agent sees who handles it');
select pg_temp.ok((select first_name from public.team_handler_names(array['00000000-0000-4000-8000-0000000000a1'::uuid])) = 'Ana', 'staff see the handler''s first name');
select pg_temp.ok((select count(*) from public.team_members('t-north')) = 4, 'north team list: Ana, Ben, Mila and the owner');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_team_state (conversation_id) values ('50000000-0000-4000-8000-000000000003')$$), 'an agent cannot write team state directly');
select pg_temp.ok(pg_temp.fails($$update public.chat_team_state set assigned_to = auth.uid()$$) or (select assigned_to from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001') = '00000000-0000-4000-8000-0000000000a1', 'an agent cannot grab a chat by changing the row');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_notes (conversation_id, author_id, kind, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a3', 'event', 'Fake history')$$), 'an agent cannot write fake history');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_notes (conversation_id, author_id, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', 'As Ana')$$), 'an agent cannot write a note as someone else');
insert into public.chat_notes (conversation_id, author_id, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a3', 'Customer prefers a call');
select pg_temp.ok(true, 'a north agent adds a staff note');
select pg_temp.ok(pg_temp.err($$select public.team_take_chat('50000000-0000-4000-8000-000000000001')$$) like '%wait_to_take_over%', 'an agent cannot take over within 15 minutes');
select pg_temp.ok(pg_temp.fails($$select public.team_hand_over('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a3')$$), 'an agent cannot hand over a chat that is not theirs');
select pg_temp.ok(pg_temp.fails($$select public.team_move_branch('50000000-0000-4000-8000-000000000001', 't-south')$$), 'an agent cannot send a chat to another branch');
select public.team_set_label('50000000-0000-4000-8000-000000000001', 'quoted');
select public.team_set_follow_up('50000000-0000-4000-8000-000000000001', now() + interval '1 day', 'Call about delivery');
select pg_temp.ok((select label = 'quoted' and follow_up_note = 'Call about delivery' from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001'), 'an agent sets a label and a follow-up');
select pg_temp.ok(pg_temp.fails($$select public.team_set_label('50000000-0000-4000-8000-000000000001', 'vip')$$), 'only the four labels');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_quick_replies (branch_slug, shortcut, body, created_by) values ('t-north', 'price', 'x', auth.uid())$$), 'an agent cannot add quick replies');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_settings (branch_slug, greeting_on, greeting) values ('t-north', true, 'x')$$), 'an agent cannot change the greeting');
reset role;

-- After 15 quiet minutes an agent may take over.
update public.chat_team_state set assigned_at = now() - interval '20 minutes', last_staff_reply_at = now() - interval '20 minutes' where conversation_id = '50000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a3');
select pg_temp.ok(public.team_take_chat('50000000-0000-4000-8000-000000000001') = 'taken', 'after 15 quiet minutes an agent takes over');
select pg_temp.ok((select count(*) from public.chat_notes where body = 'Ben took over from Ana.') = 1, 'the take-over is in the history');
reset role;
insert into public.messages (conversation_id, sender_id, from_staff, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a3', true, 'Ben here, on it');
select pg_temp.ok(pg_temp.fails($$insert into public.messages (conversation_id, sender_id, from_staff, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', true, 'Ana again')$$), 'now Ana is the one refused');

-- ===== Managers =====
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1'); -- Mila, north manager
select pg_temp.ok(public.team_take_chat('50000000-0000-4000-8000-000000000001') = 'taken', 'a manager takes over any time');
select pg_temp.ok(public.team_hand_over('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1') = 'ok', 'a manager hands the chat to Ana');
select pg_temp.ok((select count(*) from public.chat_notes where body = 'Mila handed this chat to Ana.') = 1, 'the handover is in the history');
select pg_temp.ok(pg_temp.err($$select public.team_hand_over('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000e1')$$) like '%not_on_team%', 'cannot hand over to someone outside the branch');
select pg_temp.ok(pg_temp.fails($$select public.team_hand_over('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1')$$), 'cannot hand over to a customer');
insert into public.chat_quick_replies (branch_slug, shortcut, body, created_by) values ('t-north', 'price', 'Hi {name}! Our 12-inch box is ₱18.', auth.uid());
select pg_temp.ok(true, 'a manager adds a quick reply for their branch');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_quick_replies (branch_slug, shortcut, body, created_by) values ('t-south', 'price', 'x', auth.uid())$$), 'a manager cannot add quick replies for another branch');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_quick_replies (branch_slug, shortcut, body, created_by) values (null, 'all', 'x', auth.uid())$$), 'a manager cannot add quick replies for every branch');
insert into public.chat_settings (branch_slug, greeting_on, greeting, away_on, away_message, hours)
  values ('t-north', true, 'Hello! Thanks for messaging Manager''s Pizza Northtown.', true, 'We are closed now. We reply from 8 AM.', '{}'::jsonb);
select pg_temp.ok(true, 'a manager sets greeting, away message and hours for their branch');
select pg_temp.ok(pg_temp.fails($$insert into public.chat_settings (branch_slug, greeting_on, greeting) values ('t-south', true, 'x')$$), 'a manager cannot set another branch''s greeting');
select pg_temp.ok(pg_temp.fails($$select public.team_move_branch('50000000-0000-4000-8000-000000000002', 't-north')$$), 'a manager cannot pull a chat from another branch');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
select pg_temp.ok((select count(*) from public.chat_quick_replies where shortcut = 'price') = 1, 'north agents read the branch quick replies');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.ok((select count(*) from public.chat_quick_replies) = 0 and (select count(*) from public.chat_settings) = 0, 'south agents do not read north quick replies or settings');

-- ===== Owner =====
select pg_temp.as_user('00000000-0000-4000-8000-0000000000d1');
select pg_temp.ok((select count(*) from public.conversations where id in ('50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000003')) = 3, 'the owner sees every chat');
insert into public.chat_quick_replies (branch_slug, shortcut, body, created_by) values (null, 'hours', 'We are open 8 AM to 5 PM.', auth.uid());
select pg_temp.ok(true, 'the owner adds a quick reply for every branch');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.ok((select count(*) from public.chat_quick_replies where shortcut = 'hours') = 1, 'every branch reads an all-branch quick reply');

-- ===== Anonymous and strangers =====
select pg_temp.as_user('00000000-0000-4000-8000-0000000000ff');
select pg_temp.ok((select count(*) from public.chat_team_state) + (select count(*) from public.chat_notes) + (select count(*) from public.chat_quick_replies) + (select count(*) from public.chat_settings) = 0, 'a stranger reads nothing');
select pg_temp.ok(pg_temp.fails($$select public.team_take_chat('50000000-0000-4000-8000-000000000001')$$), 'a stranger cannot take a chat');
reset role;
set local role anon;
select pg_temp.ok(pg_temp.fails('select 1 from public.chat_notes limit 1'), 'anon: no access to notes');
select pg_temp.ok(pg_temp.fails('select 1 from public.chat_team_state limit 1'), 'anon: no access to team state');
select pg_temp.ok(pg_temp.fails($$select public.team_members('t-north')$$), 'anon: cannot list staff');
reset role;
select pg_temp.ok(not has_function_privilege('authenticated', 'public.team_level_of(uuid, text)', 'execute'), 'phones cannot ask about other people''s level');

-- ===== Done goes back to New; greeting once; away once in 12 hours =====
select public.team_set_label('50000000-0000-4000-8000-000000000001', 'done') from (select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b1', true)) x;
insert into public.messages (conversation_id, sender_id, body) values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000c1', 'One more thing');
select pg_temp.ok((select label from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001') = 'new', 'a customer message turns Done back to New');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '50000000-0000-4000-8000-000000000001' and auto_kind = 'greeting') = 0, 'no greeting in a chat that already had customer messages');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '50000000-0000-4000-8000-000000000001' and auto_kind = 'away') = 1, 'away message sent when the branch is closed');
insert into public.conversations (id, user_id, branch_slug, subject) values ('50000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000c2', 't-north', 'New order');
insert into public.messages (conversation_id, sender_id, body) values ('50000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000c2', 'Hello');
insert into public.messages (conversation_id, sender_id, body) values ('50000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000c2', 'Are you there?');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '50000000-0000-4000-8000-000000000004' and auto_kind = 'greeting') = 1, 'greeting sent once, on the first customer message');
select pg_temp.ok((select count(*) from public.messages where conversation_id = '50000000-0000-4000-8000-000000000004' and auto_kind = 'away') = 1, 'away message at most once in 12 hours');
select pg_temp.ok((select assigned_to is null from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000004'), 'automatic messages do not take the chat');
select pg_temp.ok(public.team_is_open('{"mon": {"open": "08:00", "close": "17:00"}}', '2026-12-28 02:00+00'), 'open Monday 10 AM Philippine time');
select pg_temp.ok(not public.team_is_open('{"mon": {"open": "08:00", "close": "17:00"}}', '2026-12-28 10:00+00'), 'closed Monday 6 PM Philippine time');
select pg_temp.ok(not public.team_is_open('{"mon": {"open": "08:00", "close": "17:00"}}', '2026-12-27 02:00+00'), 'closed on a day without hours');
select pg_temp.ok(public.team_is_open(null, now()), 'no hours set: never away');

-- ===== Sending to another branch =====
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
select pg_temp.ok(public.team_move_branch('50000000-0000-4000-8000-000000000001', 't-south') = 'ok', 'the north manager sends the chat to the south branch');
select pg_temp.ok((select count(*) from public.chat_notes where conversation_id = '50000000-0000-4000-8000-000000000001') = 0, 'after the move the north manager no longer reads its notes');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.ok((select assigned_to is null from public.chat_team_state where conversation_id = '50000000-0000-4000-8000-000000000001'), 'the south team gets it unassigned');
select pg_temp.ok((select count(*) from public.chat_notes where body = 'Mila sent this chat to the Southtown branch.') = 1, 'the south team reads its history');
reset role;

-- ===== Removed staff lose access at once =====
delete from public.staff_roles where user_id = '00000000-0000-4000-8000-0000000000a1';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
select pg_temp.ok((select count(*) from public.chat_team_state) + (select count(*) from public.chat_notes) + (select count(*) from public.chat_quick_replies) = 0, 'a removed agent sees nothing');
select pg_temp.ok(pg_temp.fails($$select public.team_take_chat('50000000-0000-4000-8000-000000000004')$$), 'a removed agent cannot take a chat');
reset role;

-- ===== Admins known only from ADMIN_EMAILS (no staff role) can still reply, as before =====
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000e9', 'envadmin@x.test');
insert into public.messages (conversation_id, sender_id, from_staff, body) values ('50000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000e9', true, 'Head office here');
select pg_temp.ok(true, 'an ADMIN_EMAILS admin reply is not blocked (the server checked them)');

select pg_temp.ok((select count(*) from pg_tables where schemaname = 'public' and tablename in ('chat_team_state', 'chat_notes', 'chat_quick_replies', 'chat_settings') and rowsecurity) = 4, 'row level security on for all four new tables');
select 'ALL TEAM INBOX CHECKS PASSED' as result;
rollback;
