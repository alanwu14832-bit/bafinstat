-- 資料庫權限測試: who can read and write what, after schema.sql and the latest migrations (run.sh runs it).
-- Every check raises an error when it does not hold, so psql stops (ON_ERROR_STOP) and the run fails.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

-- like Supabase: an UPDATE or DELETE without WHERE is refused (when pg-safeupdate is installed)
do $$ begin execute 'load ''safeupdate'''; perform set_config('test.safeupdate', 'on', false);
exception when others then raise warning 'safeupdate not installed: DELETE-without-WHERE is not checked'; end $$;

create function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok - %', what; end $$;
-- run a statement as the current role; it must be refused
create function pg_temp.refused(stmt text, what text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok - % (refused: %)', what, sqlerrm; return; end;
  raise exception 'FAILED: % — it was allowed: %', what, stmt;
end $$;
-- run a query returning one value as the current role
create function pg_temp.val(q text) returns text language plpgsql as $$ declare v text; begin execute q into v; return v; end $$;
-- act as someone: a user id and the JWT claims PostgREST would set (null = the anon role, not signed in)
create function pg_temp.act(uid text, email text default null, anonymous boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  perform set_config('request.jwt.claims', case when uid is null then '' else json_build_object('sub', uid, 'email', email, 'role', 'authenticated', 'is_anonymous', anonymous, 'amr', json_build_array(json_build_object('method', 'password')))::text end, false);
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
do $$ begin if current_setting('test.safeupdate', true) = 'on' then perform pg_temp.refused('delete from quick_sessions', 'safeupdate is on (a DELETE without WHERE is refused, as on Supabase)'); end if; end $$;

-- people: A = admin bound to the account, B = signed up but not listed, C = listed but never activated (no 邀請碼 used),
-- D = recorder who will be reset, R = recorder (not an admin), P = player (reads, never writes),
-- Q = a throwaway anonymous account (快速登入)
insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-0000-0000-00000000000a', 'a@x.com', 'x'), ('00000000-0000-0000-0000-00000000000b', 'b@x.com', 'x'),
  ('00000000-0000-0000-0000-00000000000c', 'c@x.com', 'x'), ('00000000-0000-0000-0000-00000000000d', 'd@x.com', 'x'),
  ('00000000-0000-0000-0000-0000000000e1', 'r@x.com', 'x'), ('00000000-0000-0000-0000-0000000000e2', 'p@x.com', 'x');
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-0000000000a1', true);
select admin_bind_editor('a@x.com', '小明');
select admin_bind_editor('d@x.com', '小華');
insert into editors (email) values ('c@x.com') on conflict do nothing;
select admin_bind_editor('r@x.com', '小強');
select admin_bind_editor('p@x.com', '球員甲');
-- 2026-11-05 身分: A manages the accounts, P is a player (bound accounts start as recorders)
update editors set role = 'admin' where email = 'a@x.com';
update editors set role = 'player' where email = 'p@x.com';
insert into games (id, date, tournament, opponent, home_away) values ('G0', '2026-10-01', '聯賽', '政大', '主');
insert into batting_pa (game_id, seq, inning, batter) values ('G0', 1, 1, '甲');

\echo '--- 沒登入（anon）'
select pg_temp.act(null);
set role anon;
select pg_temp.ok(pg_temp.val('select count(*) from games')::int = 1, 'anon reads games');
select pg_temp.ok(pg_temp.val('select count(*) from batting_pa')::int = 1, 'anon reads batting_pa');
select pg_temp.refused($q$insert into games (id, date) values ('X', '2026-10-01')$q$, 'anon cannot add a game');
select pg_temp.refused($q$delete from batting_pa where game_id = 'G0'$q$, 'anon cannot delete records');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'anon cannot call save_games');
select pg_temp.refused('select count(*) from editors', 'anon cannot read the 紀錄員名單');
select pg_temp.refused('select count(*) from audit_log', 'anon cannot read the 操作紀錄');
select pg_temp.refused('select count(*) from quick_login', 'anon cannot read the 快速登入 row');
select pg_temp.refused($q$select set_quick_login('123456')$q$, 'anon cannot set the 快速登入密碼');
reset role;

\echo '--- 註冊了但不在名單（B）'
select pg_temp.act('00000000-0000-0000-0000-00000000000b', 'b@x.com');
set role authenticated;
select pg_temp.ok(not is_editor(), 'B is not a recorder');
select pg_temp.ok(claim_editor() = 'not_listed', 'B: claim_editor says not_listed');
select pg_temp.ok(my_role() is null and not is_member(), 'B has no role');
select pg_temp.refused($q$insert into games (id, date) values ('X', '2026-10-01')$q$, 'B cannot add a game');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'B cannot save games');
select pg_temp.refused($q$insert into record_drafts (game_id, state) values ('X', '{}')$q$, 'B cannot write progress');
select pg_temp.ok(pg_temp.val('select count(*) from editors')::int = 0, 'B sees no one on the 紀錄員名單');
select pg_temp.refused($q$select add_editor('b@x.com')$q$, 'B cannot add himself');
reset role;

\echo '--- 在名單但還沒用邀請碼（C）'
select pg_temp.act('00000000-0000-0000-0000-00000000000c', 'c@x.com');
set role authenticated;
select pg_temp.ok(not is_editor(), 'C (same email, own password, no 邀請碼) is not a recorder');
select pg_temp.ok(claim_editor() = 'need_code', 'C: claim_editor asks for the 邀請碼');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'C cannot save games');
reset role;

\echo '--- 紀錄員（A）'
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
select pg_temp.ok(is_editor() and is_bound_editor(), 'A is a bound recorder');
select pg_temp.ok(my_role() = 'admin' and is_admin(), 'A is an admin');
select pg_temp.ok(save_games('[{"id":"G1","date":"2026-10-02","opponent":"台大"}]', '[{"game_id":"G1","seq":1,"inning":1,"batter":"甲","pitches":["B","IP"],"result":"一安"}]') = 1, 'A saves a game with save_games');
select pg_temp.ok(pg_temp.val($q$select updated_by from games where id = 'G1'$q$) = '小明', 'the game is stamped with the recorder''s name');
select pg_temp.ok(not exists (select 1 from games where updated_by like '%@%'), 'no email on the public games table');
select pg_temp.refused($q$select save_games('[{"id":"G1","date":"2026-10-02","opponent":"改過"}]', ('[{"game_id":"G1","seq":1,"inning":1,"batter":"甲","note":"' || repeat('x', 1200) || '"}]')::jsonb)$q$, 'a save that breaks a limit is refused');
select pg_temp.ok(pg_temp.val($q$select opponent from games where id = 'G1'$q$) = '台大' and pg_temp.val($q$select count(*) from batting_pa where game_id = 'G1'$q$)::int = 1, 'and leaves the game and its records as they were');
-- 2026-10-14: 結束時間 and 對方投手 (opp_pitcher / opp_hand) go through save_games too
select pg_temp.ok(save_games('[{"id":"G3","date":"2026-10-04","time":"13:07","end_time":"15:22"}]', '[{"game_id":"G3","seq":1,"inning":1,"batter":"甲","pitches":["IP"],"result":"一安","opp_pitcher":"王","opp_hand":"L"}]') = 1, 'A saves a game with an end time and the opponent pitcher');
select pg_temp.ok(pg_temp.val($q$select end_time from games where id = 'G3'$q$) = '15:22', 'end_time reads back');
select pg_temp.ok(pg_temp.val($q$select opp_hand || opp_pitcher from batting_pa where game_id = 'G3'$q$) = 'L王', 'opp_hand and opp_pitcher read back');
select pg_temp.refused($q$select save_games('[{"id":"G3","date":"2026-10-04","time":"13:07","end_time":"16:00"}]', '[{"game_id":"G3","seq":1,"inning":1,"batter":"甲","result":"一安","opp_hand":"左"}]')$q$, 'an opp_hand other than L / R is refused');
select pg_temp.ok(pg_temp.val($q$select end_time from games where id = 'G3'$q$) = '15:22', 'and the game keeps its end time');
-- 2026-10-15: 對方代跑 (pitching_pa.runner) goes through save_games too
select pg_temp.ok(save_games('[{"id":"G4","date":"2026-10-05"}]', '[]', '[{"game_id":"G4","seq":1,"inning":1,"pitcher":"甲","pitches":["IP"],"result":"一安","code":"R","runner":"12號"}]') = 1, 'A saves a pitching row with an opponent pinch runner');
select pg_temp.ok(pg_temp.val($q$select runner from pitching_pa where game_id = 'G4'$q$) = '12號', 'pitching_pa.runner reads back');
select pg_temp.refused($q$select save_games('[{"id":"G4","date":"2026-10-05"}]', '[]', ('[{"game_id":"G4","seq":1,"inning":1,"pitcher":"甲","result":"一安","runner":"' || repeat('x', 41) || '"}]')::jsonb)$q$, 'a 41-character opponent pinch runner is refused');
select pg_temp.ok(pg_temp.val($q$select runner from pitching_pa where game_id = 'G4'$q$) = '12號', 'and the row keeps its runner');
-- 2026-10-15: 對方失誤 (batting_pa.errors) and 對方打點 (pitching_pa.rbi) go through save_games too
select pg_temp.ok(save_games('[{"id":"G4","date":"2026-10-05"}]', '[{"game_id":"G4","seq":1,"inning":1,"batter":"甲","pitches":["F"],"result":"三振","errors":["C","?"]}]', '[{"game_id":"G4","seq":1,"inning":1,"pitcher":"甲","pitches":["IP"],"result":"二安","rbi":2},{"game_id":"G4","seq":2,"inning":1,"pitcher":"甲","pitches":["IP"],"result":"一安"}]') = 1, 'A saves 對方失誤 and 對方打點');
select pg_temp.ok(pg_temp.val($q$select array_to_string(errors, ',') from batting_pa where game_id = 'G4'$q$) = 'C,?', 'batting_pa.errors reads back');
select pg_temp.ok(pg_temp.val($q$select string_agg(rbi::text, ',' order by seq) from pitching_pa where game_id = 'G4'$q$) = '2,0', 'pitching_pa.rbi reads back, 0 when the row has none');
select pg_temp.refused($q$select save_games('[{"id":"G4","date":"2026-10-05"}]', '[{"game_id":"G4","seq":1,"inning":1,"batter":"甲","result":"三振","errors":["DH"]}]')$q$, 'an 對方失誤 that is not a position is refused');
select pg_temp.refused($q$select save_games('[{"id":"G4","date":"2026-10-05"}]', ('[{"game_id":"G4","seq":1,"inning":1,"batter":"甲","result":"三振","errors":' || (select jsonb_agg('C'::text) from generate_series(1, 21))::text || '}]')::jsonb)$q$, '21 對方失誤 on one plate appearance are refused');
select pg_temp.refused($q$select save_games('[{"id":"G4","date":"2026-10-05"}]', '[]', '[{"game_id":"G4","seq":1,"inning":1,"pitcher":"甲","result":"全壘打","rbi":5}]')$q$, 'an 對方打點 of 5 is refused');
select pg_temp.ok(pg_temp.val($q$select array_to_string(errors, ',') from batting_pa where game_id = 'G4'$q$) = 'C,?', 'and the game keeps its rows');
-- 2026-11-23 球速: saved with the row, NULL for a pitch not measured; an unbelievable speed is refused
select pg_temp.ok(save_games('[{"id":"G8","date":"2026-11-23"}]', '[{"game_id":"G8","seq":1,"inning":1,"batter":"乙","pitches":["B","IP"],"result":"一安","pitch_speeds":[121,null]}]', '[{"game_id":"G8","seq":1,"inning":1,"pitcher":"甲","pitches":["S","S","S"],"result":"三振","pitch_speeds":[132,null,135]}]') = 1, 'save_games stores pitch_speeds on both tables');
select pg_temp.ok(pg_temp.val($q$select array_to_string(pitch_speeds, ',', '-') from pitching_pa where game_id = 'G8'$q$) = '132,-,135', 'pitching_pa.pitch_speeds reads back, NULL where not measured');
select pg_temp.ok(pg_temp.val($q$select array_to_string(pitch_speeds, ',', '-') from batting_pa where game_id = 'G8'$q$) = '121,-', 'batting_pa.pitch_speeds reads back');
select pg_temp.refused($q$select save_games('[{"id":"G8","date":"2026-11-23"}]', '[]', '[{"game_id":"G8","seq":1,"inning":1,"pitcher":"甲","pitches":["S"],"result":"三振","pitch_speeds":[999]}]')$q$, 'a pitch speed of 999 is refused');
-- 2026-10-16: 對方打者左右打 (pitching_pa.opp_bats) goes through save_games too; only L / R (or nothing)
select pg_temp.ok(save_games('[{"id":"G5","date":"2026-10-06"}]', '[]', '[{"game_id":"G5","seq":1,"inning":1,"pitcher":"甲","pitches":["IP"],"result":"一安","opp_bats":"L"},{"game_id":"G5","seq":2,"inning":1,"pitcher":"甲","pitches":["S"],"result":"三振","opp_bats":"R"},{"game_id":"G5","seq":3,"inning":1,"pitcher":"甲","pitches":["S"],"result":"三振"}]') = 1, 'A saves 對方打者左右打');
-- 2026-10-18: 換投時這個打席已投的球算給誰 (pitching_pa.prior_pitchers) goes through save_games too; a list of {name, pitches} (or nothing)
select pg_temp.ok(save_games('[{"id":"G6","date":"2026-10-06"}]', '[]', '[{"game_id":"G6","seq":1,"inning":1,"pitcher":"乙","pitches":["B","CS","IP"],"result":"內滾","prior_pitchers":[{"name":"甲","pitches":2}]},{"game_id":"G6","seq":2,"inning":1,"pitcher":"乙","pitches":["IP"],"result":"內滾"}]') = 1, 'A saves 換投前的球數');
select pg_temp.ok((select prior_pitchers->0->>'name' from pitching_pa where game_id = 'G6' and seq = 1) = '甲', '換投前的球數存進去了');
select pg_temp.ok((select prior_pitchers is null from pitching_pa where game_id = 'G6' and seq = 2), '沒換投的打席是空的');
select pg_temp.ok(pg_temp.val($q$select string_agg(coalesce(opp_bats, '-'), ',' order by seq) from pitching_pa where game_id = 'G5'$q$) = 'L,R,-', 'pitching_pa.opp_bats reads back, NULL when not known');
select pg_temp.refused($q$select save_games('[{"id":"G5","date":"2026-10-06"}]', '[]', '[{"game_id":"G5","seq":1,"inning":1,"pitcher":"甲","result":"一安","opp_bats":"X"}]')$q$, 'an opp_bats other than L / R is refused');
select pg_temp.ok(pg_temp.val($q$select string_agg(coalesce(opp_bats, '-'), ',' order by seq) from pitching_pa where game_id = 'G5'$q$) = 'L,R,-', 'and the game keeps its rows');
select pg_temp.ok(pg_temp.val('select count(*) from editors')::int >= 3, 'A sees the 紀錄員名單');
select pg_temp.ok(pg_temp.val('select count(*) from audit_log')::int > 0, 'A sees the 操作紀錄');
select pg_temp.ok(length(add_editor('e@x.com', '新人')) = 10, 'A adds a recorder and gets a 10-character 邀請碼');
select pg_temp.ok(length(reset_editor('d@x.com')) = 10, 'A resets D (new 邀請碼)');
select pg_temp.ok(length(add_member('p2@x.com', 'player', '新球員')) = 10, 'A adds a player and gets a 邀請碼');
select pg_temp.ok(set_member_role('p2@x.com', 'recorder') = 'recorder', 'A changes an account''s role');
select pg_temp.refused($q$select set_member_role('a@x.com', 'player')$q$, 'A cannot change his own role');
select pg_temp.refused($q$select add_member('z@x.com', 'owner')$q$, 'an unknown role is refused');
select pg_temp.ok(length(add_member('k@x.com', 'coach', '教練')) = 10, 'A adds a coach (2026-11-12) and gets a 邀請碼');
select pg_temp.ok(set_quick_login('248163', 30) = 'on', 'A sets the 快速登入密碼 (its DELETE has a WHERE)');
delete from editors where email = 'a@x.com';   -- row level security leaves his own row alone
select pg_temp.ok(pg_temp.val($q$select count(*) from editors where email = 'a@x.com'$q$)::int = 1, 'A cannot remove himself');
reset role;
select pg_temp.ok(not exists (select 1 from audit_log where old_row::text like '%invite_hash%'), 'the 操作紀錄 never keeps a 邀請碼 hash');

\echo '--- 紀錄員，不是管理者（R）'
select pg_temp.act('00000000-0000-0000-0000-0000000000e1', 'r@x.com');
set role authenticated;
select pg_temp.ok(my_role() = 'recorder' and is_editor() and is_bound_editor() and not is_admin(), 'R is a recorder, not an admin');
select pg_temp.ok(save_games('[{"id":"G7","date":"2026-10-07"}]') = 1, 'R saves a game');
select pg_temp.ok(pg_temp.val('select count(*) from editors')::int = 1, 'R sees only his own row of the account list');
select pg_temp.ok(pg_temp.val('select count(*) from audit_log')::int > 0, 'R sees the 操作紀錄');
select pg_temp.refused($q$select add_member('y@x.com', 'player')$q$, 'R cannot add accounts');
select pg_temp.refused($q$select add_editor('y@x.com')$q$, 'R cannot add recorders');
select pg_temp.refused($q$select reset_editor('d@x.com')$q$, 'R cannot re-issue 邀請碼');
select pg_temp.refused($q$select set_member_role('p@x.com', 'recorder')$q$, 'R cannot change roles');
delete from editors where email = 'c@x.com';
reset role;
select pg_temp.ok(exists (select 1 from editors where email = 'c@x.com'), 'C is still on the list after R tried to remove him');

\echo '--- 球員（P）'
select pg_temp.act('00000000-0000-0000-0000-0000000000e2', 'p@x.com');
set role authenticated;
select pg_temp.ok(my_role() = 'player' and is_member(), 'P is a player');
select pg_temp.ok(not is_editor() and not is_bound_editor() and not is_admin(), 'P cannot write');
select pg_temp.ok(claim_editor() = 'ok', 'P: claim_editor says ok (bound), the role says what he may do');
select pg_temp.ok(pg_temp.val('select count(*) from batting_pa')::int > 0, 'P reads the records');
select pg_temp.refused($q$insert into games (id, date) values ('X', '2026-10-01')$q$, 'P cannot add a game');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'P cannot save games');
select pg_temp.refused($q$insert into record_drafts (game_id, state) values ('X', '{}')$q$, 'P cannot write progress');
select pg_temp.ok(pg_temp.val('select count(*) from editors')::int = 1, 'P sees only his own row of the account list');
select pg_temp.ok(pg_temp.val('select count(*) from audit_log')::int = 0, 'P sees no 操作紀錄');
select pg_temp.refused($q$select add_member('x@x.com', 'player')$q$, 'P cannot add accounts');
select pg_temp.refused($q$select set_member_role('p@x.com', 'admin')$q$, 'P cannot make himself an admin');
reset role;

\echo '--- 教練（P 改成教練）：和球員一樣只能讀'
update editors set role = 'coach' where email = 'p@x.com';
set role authenticated;
select pg_temp.ok(my_role() = 'coach' and is_member(), 'P is now a coach');
select pg_temp.ok(not is_editor() and not is_bound_editor() and not is_admin(), 'a coach cannot write');
select pg_temp.ok(pg_temp.val('select count(*) from batting_pa')::int > 0, 'a coach reads the records');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'a coach cannot save games');
select pg_temp.refused($q$select add_member('x@x.com', 'player')$q$, 'a coach cannot add accounts');
reset role;

\echo '--- 被重設的紀錄員（D）'
select pg_temp.act('00000000-0000-0000-0000-00000000000d', 'd@x.com');
set role authenticated;
select pg_temp.ok(not is_editor(), 'D lost write access after the reset');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'D cannot save games');
reset role;

\echo '--- 快速登入（Q）'
select pg_temp.act('00000000-0000-0000-0000-0000000000a1', null, true);
set role authenticated;
select pg_temp.ok(not is_editor(), 'Q before the password is not a recorder');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'Q cannot save before the password');
select pg_temp.ok(quick_login('000000') = 'bad', 'a wrong password is refused');
select pg_temp.ok(quick_login(' 248163 ') = 'ok', 'the right password signs Q in');
select pg_temp.ok(is_editor() and not is_bound_editor(), 'Q can write but is not a bound recorder');
select pg_temp.ok(save_games('[{"id":"G2","date":"2026-10-03"}]') = 1, 'Q saves a game');
select pg_temp.ok(pg_temp.val($q$select updated_by from games where id = 'G2'$q$) = '快速登入', 'stamped 快速登入');
select pg_temp.ok(pg_temp.val('select count(*) from editors')::int = 0, 'Q sees no one on the 紀錄員名單');
select pg_temp.ok(pg_temp.val('select count(*) from audit_log')::int = 0, 'Q sees no 操作紀錄');
select pg_temp.refused($q$select set_quick_login('999999')$q$, 'Q cannot change the 快速登入密碼');
select pg_temp.refused('select quick_login_status()', 'Q cannot read the 快速登入 settings');
select pg_temp.refused('select unlock_quick_login()', 'Q cannot lift a pause');
select pg_temp.refused($q$select add_editor('q@x.com')$q$, 'Q cannot add recorders');
select quick_logout();
select pg_temp.ok(not is_editor(), 'after signing out Q cannot write');
reset role;

\echo '--- 錯 10 次暫停，紀錄員解除'
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-0000000000a2', true);
select pg_temp.act('00000000-0000-0000-0000-0000000000a2', null, true);
set role authenticated;
select quick_login('wrong') from generate_series(1, 10);
select pg_temp.ok(quick_login('248163') = 'locked', 'after 10 wrong passwords even the right one waits');
reset role;
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
select unlock_quick_login();
select pg_temp.ok((quick_login_status() ->> 'locked_until') is null, 'A lifts the pause');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a2', null, true);
set role authenticated;
select pg_temp.ok(quick_login('248163') = 'ok', 'the right password works again, unchanged');
reset role;
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
select pg_temp.ok(set_quick_login(null) = 'off', 'A turns 快速登入 off');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a2', null, true);
set role authenticated;
select pg_temp.ok(not is_editor(), 'turning it off signs every quick session out');
reset role;

\echo '--- 球員卡照片 (2026-12-05)'
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
insert into player_photos (player, bg, fg, look) values ('甲', 'bg/1.webp', 'fg/1.png', '{"fg":{"x":70}}');
select pg_temp.ok(pg_temp.val($q$select fg from player_photos where player = '甲'$q$) = 'fg/1.png', 'A (admin) saves a player''s photos');
update player_photos set bg = 'bg/2.webp' where player = '甲';
select pg_temp.ok(pg_temp.val($q$select bg from player_photos where player = '甲'$q$) = 'bg/2.webp', 'A changes them');
reset role;
select pg_temp.act(null);
set role anon;
select pg_temp.ok(pg_temp.val($q$select bg from player_photos where player = '甲'$q$) = 'bg/2.webp', 'anon sees the photos');
select pg_temp.refused($q$insert into player_photos (player, bg) values ('乙', 'x.webp')$q$, 'anon cannot add photos');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e1', 'r@x.com');
set role authenticated;
select pg_temp.refused($q$insert into player_photos (player, bg) values ('乙', 'x.webp')$q$, 'R (recorder) cannot add photos');
update player_photos set bg = 'r.webp' where player = '甲';
delete from player_photos where player = '甲';
select pg_temp.ok(pg_temp.val($q$select bg from player_photos where player = '甲'$q$) = 'bg/2.webp', 'R cannot change or remove them');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e2', 'p@x.com');
set role authenticated;
select pg_temp.refused($q$insert into player_photos (player, bg) values ('乙', 'x.webp')$q$, 'P (player) cannot add photos');
reset role;
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
delete from player_photos where player = '甲';
select pg_temp.ok(pg_temp.val('select count(*) from player_photos')::int = 0, 'A removes them');
reset role;

\echo '--- 誰可以編輯相簿 (2026-12-05)'
-- P is a coach by now (above); the admin lets him edit albums, the recorder R could already
select pg_temp.act('00000000-0000-0000-0000-0000000000e2', 'p@x.com');
set role authenticated;
select pg_temp.ok(not can_edit_albums(), 'P (coach) cannot edit albums before the admin says so');
select pg_temp.refused($q$insert into albums (url, title) values ('https://x.com/a', '春訓')$q$, 'P cannot add an album yet');
select pg_temp.refused($q$select set_member_albums('p@x.com', true)$q$, 'P cannot let himself edit albums');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e1', 'r@x.com');
set role authenticated;
select pg_temp.ok(can_edit_albums(), 'R (recorder) edits albums');
select pg_temp.refused($q$select set_member_albums('p@x.com', true)$q$, 'R cannot decide who edits albums');
reset role;
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
select pg_temp.ok(set_member_albums('P@x.com ', true), 'A lets P edit albums');
select pg_temp.ok(pg_temp.val($q$select albums from editors where email = 'p@x.com'$q$)::boolean, 'A reads editors.albums');
select pg_temp.refused($q$select set_member_albums('nobody@x.com', true)$q$, 'set_member_albums refuses an email not on the list');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e2', 'p@x.com');
set role authenticated;
select pg_temp.ok(can_edit_albums() and not is_editor(), 'P edits albums and still cannot write games');
insert into albums (url, title) values ('https://x.com/a', '春訓');
select pg_temp.ok(pg_temp.val($q$select created_by from albums where title = '春訓'$q$) = '球員甲', 'P adds an album, stamped with his name');
update albums set note = '改過' where title = '春訓';
select pg_temp.ok(pg_temp.val($q$select note from albums where title = '春訓'$q$) = '改過', 'P changes it');
select pg_temp.refused($q$select save_games('[{"id":"X","date":"2026-10-01"}]')$q$, 'P still cannot save games');
delete from albums where title = '春訓';
select pg_temp.ok(pg_temp.val($q$select count(*) from albums where title = '春訓'$q$)::int = 0, 'P removes it');
reset role;
select pg_temp.act('00000000-0000-0000-0000-00000000000a', 'a@x.com');
set role authenticated;
select pg_temp.ok(not set_member_albums('p@x.com', false), 'A takes it back');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e2', 'p@x.com');
set role authenticated;
select pg_temp.refused($q$insert into albums (url, title) values ('https://x.com/b', '迎新')$q$, 'then P cannot add albums again');
reset role;
select pg_temp.act(null);
set role anon;
select pg_temp.refused($q$insert into albums (url, title) values ('https://x.com/c', '外人')$q$, 'anon cannot add albums');
select pg_temp.refused('select can_edit_albums()', 'anon cannot call can_edit_albums');
reset role;

-- 比賽推播通知: any device switches its own on and off; nobody reads the list; only recorders send
select pg_temp.act(null);
set role anon;
select push_subscribe('https://fcm.googleapis.com/fcm/send/abc', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBBBBBBBB', array['start', 'score']);
select push_subscribe('https://web.push.apple.com/xyz', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBBBBBBBB', array['end']);
select push_subscribe('https://fcm.googleapis.com/fcm/send/abc', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBBBBBBBB', array['score']);
select pg_temp.refused($q$select push_subscribe('https://evil.example.com/x', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBBBBBBBB', array['score'])$q$, 'anon cannot add an address that is not a push service');
select pg_temp.refused($q$select push_subscribe('https://fcm.googleapis.com/fcm/send/d', 'short', 'BBBBBBBBBBBBBBBBBBBBBB', array['score'])$q$, 'anon cannot add a bad key');
select pg_temp.refused($q$select push_subscribe('https://fcm.googleapis.com/fcm/send/e', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBBBBBBBB', array['spam'])$q$, 'anon cannot add an unknown kind of notification');
select pg_temp.refused('select count(*) from push_subscriptions', 'anon cannot read the devices');
select pg_temp.refused($q$select * from push_targets('score')$q$, 'anon cannot ask who to notify');
select pg_temp.refused($q$select push_claim('g1:start')$q$, 'anon cannot claim a notification');
select pg_temp.refused($q$select push_drop(array['https://web.push.apple.com/xyz'])$q$, 'anon cannot drop devices');
reset role;
select pg_temp.ok(pg_temp.val($q$select topics::text from push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/abc'$q$) = '{score}', 'a device changes its own kinds of notification');
select pg_temp.act('00000000-0000-0000-0000-0000000000e2', 'p@x.com');
set role authenticated;
select pg_temp.refused('select count(*) from push_subscriptions', 'P (player) cannot read the devices');
select pg_temp.refused($q$select * from push_targets('score')$q$, 'P (player) cannot ask who to notify');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e1', 'r@x.com');
set role authenticated;
select pg_temp.ok(pg_temp.val($q$select count(*) from push_targets('score')$q$)::int = 1, 'R (recorder) gets the devices that want scores');
select pg_temp.ok(pg_temp.val($q$select count(*) from push_targets('start')$q$)::int = 0, 'and none that turned 開打 off');
select pg_temp.ok(push_claim('g1:start'), 'R claims a notification once');
select pg_temp.ok(not push_claim('g1:start'), 'a second claim of it is refused');
select pg_temp.ok(push_drop(array['https://web.push.apple.com/xyz']) = 1, 'R drops a device the push service says is gone');
reset role;
select pg_temp.act(null);
set role anon;
select push_unsubscribe('https://fcm.googleapis.com/fcm/send/abc');
reset role;
select pg_temp.ok(pg_temp.val('select count(*) from push_subscriptions')::int = 0, 'a device turns its notifications off');

-- 總控台的健康回報 (2026-12-11_site_health.sql): the list of migrations and the console's key are read by nobody,
-- the key is set from the SQL Editor only, and site_health() answers the right key alone
select pg_temp.act(null);
select pg_temp.ok((select count(*) from schema_migrations) = 24, 'schema.sql lists every migration');
select hub_set_token('0123456789abcdef0123456789abcdef-console');
select pg_temp.ok(pg_temp.val('select token_hash from hub_tokens') <> '0123456789abcdef0123456789abcdef-console', 'only the hash of the console key is kept');
set role anon;
select pg_temp.refused('select count(*) from schema_migrations', 'anon cannot read the list of migrations');
select pg_temp.refused('select count(*) from hub_tokens', 'anon cannot read the console key');
select pg_temp.refused($q$select hub_set_token('ffffffffffffffffffffffffffffffff-mine')$q$, 'anon cannot set the console key');
select pg_temp.refused($q$select site_health('wrong-key')$q$, 'site_health refuses a wrong key');
select pg_temp.refused('select site_health(null)', 'site_health refuses no key');
select pg_temp.ok((site_health('0123456789abcdef0123456789abcdef-console') -> 'migrations') ? '2026-12-11_site_health', 'site_health answers the console key with the migrations that ran');
select pg_temp.ok((site_health('0123456789abcdef0123456789abcdef-console') -> 'tables') ? 'push_subscriptions', 'and with the tables it has');
select pg_temp.ok((site_health('0123456789abcdef0123456789abcdef-console') -> 'columns') ? 'batting_pa.pitch_speeds', 'and their columns');
select pg_temp.ok((site_health('0123456789abcdef0123456789abcdef-console') -> 'functions') ? 'save_games', 'and its functions');
select pg_temp.ok((site_health('0123456789abcdef0123456789abcdef-console') #>> '{games,total}') is not null and (site_health('0123456789abcdef0123456789abcdef-console') #>> '{accounts,total}') is not null, 'and how much the site is used, as counts');
select pg_temp.ok(site_health('0123456789abcdef0123456789abcdef-console')::text !~ '@', 'with no email in it');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e1', 'r@x.com');
set role authenticated;
select pg_temp.refused($q$select hub_set_token('ffffffffffffffffffffffffffffffff-mine')$q$, 'R (recorder) cannot set the console key');
select pg_temp.refused('select count(*) from hub_tokens', 'R (recorder) cannot read the console key');
reset role;
select pg_temp.act(null);
select hub_set_token('ffffffffffffffffffffffffffffffff-second');
set role anon;
select pg_temp.refused($q$select site_health('0123456789abcdef0123456789abcdef-console')$q$, 'a replaced console key stops working');
reset role;

-- 每一頁的瀏覽次數 (2026-12-12_page_views.sql): anyone adds a view through track_view() only; nobody reads the table;
-- site_views() answers the console's key alone, with counts
set role anon;
select track_view('/games/:id');
select track_view('/games/:id');
select track_view('/live');
select track_view('<script>');
select track_view(null);
select pg_temp.refused('select count(*) from page_views', 'anon cannot read the page views');
select pg_temp.refused($q$insert into page_views (day, path, views) values (current_date, '/x', 999)$q$, 'anon cannot write the page views directly');
select pg_temp.refused($q$select site_views('wrong-key')$q$, 'site_views refuses a wrong key');
select pg_temp.ok((site_views('ffffffffffffffffffffffffffffffff-second') #>> '{pages,0,path}') = '/games/:id' and (site_views('ffffffffffffffffffffffffffffffff-second') #>> '{pages,0,d30}')::int = 2, 'site_views answers the console key with each page''s views');
select pg_temp.ok(jsonb_array_length(site_views('ffffffffffffffffffffffffffffffff-second') -> 'pages') = 2, 'a malformed page name is not recorded');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000e1', 'r@x.com');
set role authenticated;
select track_view('/batting');
select pg_temp.refused('select count(*) from page_views', 'R (recorder) cannot read the page views');
reset role;
select pg_temp.ok(pg_temp.val('select sum(views) from page_views')::int = 4, 'a signed-in reader is counted too');

-- 維護與數據 (2026-12-12_insights.sql): errors and hours are added through the functions only, read by nobody;
-- site_views() gives them with the game days and how complete the records are
set role anon;
select track_error('/live', 'error', 'TypeError: x is undefined');
select track_error('/live', 'error', 'TypeError: x is undefined');
select track_error('/live', 'BAD KIND', 'x');
select track_error('/live', 'error', '');
select pg_temp.refused('select count(*) from site_errors', 'anon cannot read the site errors');
select pg_temp.refused('select count(*) from view_hours', 'anon cannot read the views by hour');
select pg_temp.refused($q$insert into site_errors (day, path, kind, message, n) values (current_date, '/x', 'error', 'x', 9)$q$, 'anon cannot write the site errors directly');
select pg_temp.ok((site_views('ffffffffffffffffffffffffffffffff-second') #>> '{errors,0,n}')::int = 2 and jsonb_array_length(site_views('ffffffffffffffffffffffffffffffff-second') -> 'errors') = 1, 'site_views gives each error with its count; a malformed one is not kept');
select pg_temp.ok(jsonb_array_length(site_views('ffffffffffffffffffffffffffffffff-second') -> 'hours') >= 1, 'and the views by hour');
select pg_temp.ok((site_views('ffffffffffffffffffffffffffffffff-second') -> 'quality') ? 'bip' and (site_views('ffffffffffffffffffffffffffffffff-second') -> 'game_days') is not null, 'and the game days and how complete the records are');
select pg_temp.ok(site_views('ffffffffffffffffffffffffffffffff-second')::text !~ '@', 'with no email in it');
reset role;

\echo 'all permission checks passed'
