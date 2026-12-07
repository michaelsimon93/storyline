-- STO-31: display-name rules, referrals, and the events insert grant. The rules live in the database (the app only mirrors
-- them for quick feedback), so nearly every test is a "can't do it": a distinct error code per failure.
\set QUIET on
\pset tuples_only on
\pset format unaligned
reset role;

insert into auth.users (id) values
  ('a7000000-0000-0000-0000-0000000000a1'), ('a7000000-0000-0000-0000-0000000000a2'), ('a7000000-0000-0000-0000-0000000000a3'),
  ('a7000000-0000-0000-0000-0000000000a4'), ('a7000000-0000-0000-0000-0000000000a5'), ('a7000000-0000-0000-0000-0000000000a6'),
  ('a7000000-0000-0000-0000-0000000000a7'), ('a7000000-0000-0000-0000-0000000000a8');

-- ---------------------------------------------------------------- create_profile: one distinct error per failure
set role authenticated; select as_user('a7000000-0000-0000-0000-0000000000a1');
select t_err('names: 3 characters is too short',  $q$select create_profile('abc')$q$, 'display_name_too_short');
select t_err('names: 21 characters is too long',  $q$select create_profile('abcdefghijklmnopqrstu')$q$, 'display_name_too_long');
select t_err('names: a space is an invalid character', $q$select create_profile('Sam Adams')$q$, 'display_name_invalid_chars');
select t_err('names: a hyphen is an invalid character', $q$select create_profile('Sam-Adams')$q$, 'display_name_invalid_chars');
select t_err('names: non-ASCII letters are invalid', $q$select create_profile('Zoë_Fan')$q$, 'display_name_invalid_chars');
select t_err('names: an emoji is invalid', $q$select create_profile('Hoops🏀Fan')$q$, 'display_name_invalid_chars');

select t_eq('names: 4 characters is allowed', (select display_name from create_profile('Abcd')), 'Abcd');
select as_user('a7000000-0000-0000-0000-0000000000a2');
select t_eq('names: 20 characters is allowed', (select display_name from create_profile('abcdefghijklmnopqrst')), 'abcdefghijklmnopqrst');
select as_user('a7000000-0000-0000-0000-0000000000a3');
select t_eq('names: underscores and digits are allowed', (select display_name from create_profile('  Sam_Adams  ')), 'Sam_Adams');
select as_user('a7000000-0000-0000-0000-0000000000a4');
select t_eq('names: digits inside a name are fine (Tim4Real)', (select display_name from create_profile('Tim4Real')), 'Tim4Real');

-- ---------------------------------------------------------------- taken (ignoring case), and distinct from "already has a profile"
select as_user('a7000000-0000-0000-0000-0000000000a5');
select t_err('names: taken, ignoring case', $q$select create_profile('SAM_ADAMS')$q$, 'display_name_taken');
select create_profile('Fifth_User') \g /dev/null
select t_err('names: a second create_profile for the same user is "profile_exists", not "taken"',
  $q$select create_profile('Another_Name')$q$, 'profile_exists');

-- ---------------------------------------------------------------- reserved names: normalized match
select as_user('a7000000-0000-0000-0000-0000000000a6');
select t_err('reserved: storyline', $q$select create_profile('storyline')$q$, 'display_name_reserved');
select t_err('reserved: Admin (case)', $q$select create_profile('Admin')$q$, 'display_name_reserved');
select t_err('reserved: Adm1n (look-alike digit)', $q$select create_profile('Adm1n')$q$, 'display_name_reserved');
select t_err('reserved: admin_ (underscore stripped)', $q$select create_profile('admin_')$q$, 'display_name_reserved');
select t_err('reserved: S_t_o_r_y_line', $q$select create_profile('S_t_o_r_y_line')$q$, 'display_name_reserved');
select t_err('reserved: 0fficial (0 for o)', $q$select create_profile('0fficial')$q$, 'display_name_reserved');
select t_err('reserved: 0ffic1al (several swaps)', $q$select create_profile('0ffic1al')$q$, 'display_name_reserved');
select t_err('reserved: 5upp0rt', $q$select create_profile('5upp0rt')$q$, 'display_name_reserved');
select t_err('reserved: SIM0', $q$select create_profile('SIM0')$q$, 'display_name_reserved');
select t_err('reserved: s1m0 (1 for i)', $q$select create_profile('s1m0')$q$, 'display_name_reserved');
select t_err('reserved: slmo (l for i)', $q$select create_profile('slmo')$q$, 'display_name_reserved');
select t_err('reserved: a 4-char reserved name is still caught after length passes', $q$select create_profile('s_i_m_o')$q$, 'display_name_reserved');
select t_eq('reserved: innocent look-alikes pass (Samuel)', (select display_name from create_profile('Samuel')), 'Samuel');

-- ---------------------------------------------------------------- renames hit the same rules
select t_err('rename: too short', $q$update profiles set display_name = 'ab' where user_id = auth.uid()$q$, 'display_name_too_short');
select t_err('rename: invalid characters', $q$update profiles set display_name = 'sam!!' where user_id = auth.uid()$q$, 'display_name_invalid_chars');
select t_err('rename: a trailing space is not trimmed into a duplicate', $q$update profiles set display_name = 'Sam_Adams ' where user_id = auth.uid()$q$, 'display_name_invalid_chars');
select t_err('rename: taken, ignoring case', $q$update profiles set display_name = 'tim4real' where user_id = auth.uid()$q$, 'display_name_taken');
select t_err('rename: reserved', $q$update profiles set display_name = 'Adm1n' where user_id = auth.uid()$q$, 'display_name_reserved');
update profiles set display_name = 'Samuel_2' where user_id = auth.uid();
select t_eq('rename: a valid rename works', (select display_name from profiles where user_id = auth.uid()), 'Samuel_2');
update profiles set display_name = 'SAMUEL_2' where user_id = auth.uid();
select t_eq('rename: changing only your own name''s case is allowed', (select display_name from profiles where user_id = auth.uid()), 'SAMUEL_2');

-- ---------------------------------------------------------------- the reserved list is data nobody but the worker can touch
select t_err('reserved list: users can''t read it', $q$select * from reserved_display_names$q$, 'permission denied%');
select t_err('reserved list: users can''t remove a name', $q$delete from reserved_display_names$q$, 'permission denied%');
select t_err('reserved list: users can''t add a name', $q$insert into reserved_display_names (name) values ('zzzz')$q$, 'permission denied%');
reset role;
insert into reserved_display_names (name) values ('Mod_Squad');
set role authenticated; select as_user('a7000000-0000-0000-0000-0000000000a6');
select t_err('reserved list: a name added later is enforced (list is data, not code)', $q$select create_profile('M0dSquad')$q$, 'display_name_reserved');
reset role;
select t_err('reserved list: names must be at least 1 normalized character', $q$insert into reserved_display_names (name) values ('___')$q$, '%check constraint%');
select t_err('reserved list: the same name twice, differently written, is rejected', $q$insert into reserved_display_names (name) values ('Adm1n')$q$, '%duplicate key%');

-- ---------------------------------------------------------------- legacy rows: old names are grandfathered, not rewritten
alter table profiles disable trigger user;
insert into profiles (user_id, display_name) values ('a7000000-0000-0000-0000-0000000000a7', 'Al');
alter table profiles enable trigger user;
select t_eq('legacy: a pre-rule name stays as it is', (select display_name from profiles where user_id = 'a7000000-0000-0000-0000-0000000000a7'), 'Al');
update profiles set referrer_id = null where user_id = 'a7000000-0000-0000-0000-0000000000a7';
select t_eq('legacy: other updates to that row still work', (select display_name from profiles where user_id = 'a7000000-0000-0000-0000-0000000000a7'), 'Al');
set role authenticated; select as_user('a7000000-0000-0000-0000-0000000000a7');
select t_err('legacy: but renaming it must pass the rules', $q$update profiles set display_name = 'Bo' where user_id = auth.uid()$q$, 'display_name_too_short');
reset role;

-- ---------------------------------------------------------------- referrals
set role authenticated; select as_user('a7000000-0000-0000-0000-0000000000a8');
select t_err('referral: can''t refer yourself',
  $q$select create_profile('Self_Refer', 'a7000000-0000-0000-0000-0000000000a8')$q$, '%profiles_not_own_referrer%');
select t_eq('referral: a failed self-referral leaves no profile', (select count(*) from profiles where user_id = auth.uid()), 0::bigint);
select t_eq('referral: referring another user works',
  (select referrer_id from create_profile('Referred_One', 'a7000000-0000-0000-0000-0000000000a1')), 'a7000000-0000-0000-0000-0000000000a1'::uuid);
select t_err('referral: can''t point your own profile at yourself afterwards',
  $q$update profiles set referrer_id = user_id$q$, 'permission denied%');
select t_err('referral: other users can''t read referrer_id', $q$select referrer_id from profiles$q$, 'permission denied%');
select t_err('referral: not even with select *', $q$select * from profiles$q$, 'permission denied%');
select t_eq('referral: display names stay readable by everyone',
  (select count(*) from profiles where display_name = 'Abcd'), 1::bigint);
reset role;
select t_err('referral: the table rejects self-referral even for the admin role',
  $q$update profiles set referrer_id = user_id where user_id = 'a7000000-0000-0000-0000-0000000000a1'$q$, '%profiles_not_own_referrer%');

-- ---------------------------------------------------------------- events: users choose neither the id nor the timestamp
set role authenticated; select as_user('a7000000-0000-0000-0000-0000000000a1');
insert into events (user_id, event, props) values (auth.uid(), 'app_open', '{"k":1}');
select t_err('events: can''t choose the id (so can''t collide with someone else''s)',
  $q$insert into events (id, user_id, event) values (999999, auth.uid(), 'app_open')$q$, 'permission denied%');
select t_err('events: can''t backdate created_at',
  $q$insert into events (user_id, event, created_at) values (auth.uid(), 'app_open', now() - interval '30 days')$q$, 'permission denied%');
select t_err('events: can''t log as someone else',
  $q$insert into events (user_id, event) values ('a7000000-0000-0000-0000-0000000000a2', 'app_open')$q$, '%row-level security%');
select t_err('events: can''t read the table back', $q$select * from events$q$, 'permission denied%');
select t_err('events: can''t rewrite history', $q$update events set event = 'x'$q$, 'permission denied%');
reset role;
select t_eq('events: a normal insert still works, stamped by the server with a sequence id',
  (select (count(*) = 1 and bool_and(created_at > now() - interval '1 minute' and id < 999999))::text from events where user_id = 'a7000000-0000-0000-0000-0000000000a1'), 'true');

-- ---------------------------------------------------------------- QA review cases (STO-31)
reset role;
insert into auth.users (id) values ('a7000000-0000-0000-0000-0000000000a9');
set role authenticated; select as_user('a7000000-0000-0000-0000-0000000000a9');
-- Attacks the 3->e, 4->a and 1-for-l folds, which no case above exercises.
select t_err('reserved: 5t0ry1in3 (3 for e, 1 for l)', $q$select create_profile('5t0ry1in3')$q$, 'display_name_reserved');
select t_err('reserved: 4DM1N (4 for a)', $q$select create_profile('4DM1N')$q$, 'display_name_reserved');
select create_profile('Qa_Renamer') \g /dev/null
-- Attacks the length cap on the rename path (only create_profile was tested for too_long).
select t_err('rename: too long', $q$update profiles set display_name = 'abcdefghijklmnopqrstu' where user_id = auth.uid()$q$, 'display_name_too_long');
-- Attacks the regex anchor: '$' must not accept a name followed by a trailing newline.
select t_err('rename: a trailing newline is an invalid character', $q$update profiles set display_name = E'Qa_Renamer2\n' where user_id = auth.uid()$q$, 'display_name_invalid_chars');
-- Attacks reading referrer_id through UPDATE ... RETURNING instead of SELECT.
select t_err('referral: can''t read referrer_id back through RETURNING', $q$update profiles set display_name = 'Qa_Renamer3' where user_id = auth.uid() returning referrer_id$q$, 'permission denied%');
reset role;
-- Attacks ADR-016: a new function is executable by PUBLIC unless revoked explicitly (schema default privileges can't remove it).
set role anon;
select t_err('names: signed-out visitors can''t call normalize_display_name', $q$select normalize_display_name('x')$q$, 'permission denied%');
reset role;
