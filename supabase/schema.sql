-- BAFIN Stats — Supabase schema
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query → paste → Run).
-- Tables mirror the workbook logs one-to-one; every statistic is computed by the website.
-- Access model: anyone (even without login) can READ; only signed-in users listed in `editors` can WRITE.

create table if not exists players (
  name          text primary key,
  number        text,
  primary_pos   text,
  secondary_pos text,
  bats          text,
  throws        text,
  status        text,
  note          text,
  updated_at    timestamptz not null default now()
);

create table if not exists games (
  id              text primary key,
  date            date not null,
  time            text,           -- 開賽時間 'HH:MM'
  end_time        text,           -- 結束時間 'HH:MM'（比賽時間＝兩者相減，不另外存）
  tournament      text not null default '未分類',
  opponent        text not null default '未知',
  home_away       text not null default '主',
  venue           text,
  weather         text,
  recorder        text,
  innings         int,
  winning_pitcher text,
  losing_pitcher  text,
  save_pitcher    text,
  holds           text[],
  note            text,
  updated_by      text,
  updated_at      timestamptz not null default now()
);

create table if not exists batting_pa (
  game_id       text not null references games(id) on delete cascade,
  seq           int  not null,
  inning        int  not null,
  outs_before   int,
  bases_before  text,
  batting_order int,
  pos           text,
  batter        text not null,
  runner        text,           -- 代跑: who ran for the batter (gets run / sb / cs)
  pitches       text[] not null default '{}',
  result        text not null default '',
  loc           int,
  traj          text,
  quality       text,
  sb            int not null default 0,
  cs            int not null default 0,
  adv_on_error  int not null default 0,
  out_on_base   int not null default 0,
  baserunning_outs smallint not null default 0,  -- 壘死：自己跑壘失誤出局（out_on_base 的一部分）
  run           int not null default 0,
  rbi           int not null default 0,
  code          text,
  note          text,
  events        jsonb,          -- 逐球跑壘: [{at, kind, from, to}] runner plays between pitches of this PA
  opp_pitcher   text,           -- 對方投手（姓名，選填）
  opp_hand      text,           -- 對方投手 L 左投 / R 右投
  errors        text[],         -- 對方失誤：對方守備員的守位（每次失誤一個，'?' 不知道是誰）；打擊結果「失誤」那次不在這裡
  primary key (game_id, seq)
);

create table if not exists pitching_pa (
  game_id      text not null references games(id) on delete cascade,
  seq          int  not null,
  inning       int  not null,
  outs_before  int,
  bases_before text,
  opp_order    int,
  pitcher      text not null,
  opp_batter   text,
  pitches      text[] not null default '{}',
  result       text not null default '',
  loc          int,
  traj         text,
  quality      text,
  sba          int not null default 0,
  cs           int not null default 0,
  wp           int not null default 0,
  pb           int not null default 0,
  pk           int not null default 0,
  errors       text[],        -- 守備失誤: positions of our fielders who erred during this plate appearance
  code         text,
  note         text,
  events       jsonb,         -- 逐球跑壘: [{at, kind, from, to}] runner plays between pitches of this PA
  runner       text,          -- 對方代跑（姓名或背號，選填）：記在那位跑者上壘的那一列
  rbi          smallint not null default 0,  -- 對方打者的打點
  opp_bats     text,          -- 對方打者這個打席站 L 左打 / R 右打（不知道就是 NULL）
  prior_pitchers jsonb,       -- 換投時這個打席已投的球算給誰：[{name, pitches}]，照順序（沒換投就是 NULL）
  primary key (game_id, seq)
);

create table if not exists fielding_lines (
  game_id text not null references games(id) on delete cascade,
  seq     int  not null,
  player  text not null,
  pos     text not null,
  innings numeric,
  po      int not null default 0,
  a       int not null default 0,
  e       int not null default 0,
  dp      int not null default 0,
  pb      int not null default 0,
  sb      int not null default 0,
  cs      int not null default 0,
  note    text,
  primary key (game_id, seq)
);

create index if not exists batting_pa_batter_idx  on batting_pa (batter);
create index if not exists pitching_pa_pitcher_idx on pitching_pa (pitcher);
create index if not exists games_date_idx on games (date);

-- ---------------------------------------------------------------- Row Level Security
-- In-progress live-scoring sessions (紀錄比賽): continue from another device; the public 即時比分 page reads them.
create table if not exists record_drafts (
  game_id    text primary key,
  state      jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table record_drafts enable row level security;  -- policies: see the loop below

alter table players        enable row level security;
alter table games          enable row level security;
alter table batting_pa     enable row level security;
alter table pitching_pa    enable row level security;
alter table fielding_lines enable row level security;

-- Editors allowlist: only these emails may write. Manage rows from the dashboard (Table Editor → editors).
create table if not exists editors (
  email      text primary key,
  note       text,
  created_at timestamptz not null default now()
);
insert into editors (email, note) values ('baseball.ntuba@gmail.com', '管理員') on conflict (email) do nothing;
alter table editors enable row level security;
drop policy if exists "self read" on editors;
create policy "self read" on editors for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));
create or replace function is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from editors where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

do $$
declare t text;
begin
  foreach t in array array['players','games','batting_pa','pitching_pa','fielding_lines','record_drafts'] loop
    execute format('drop policy if exists "public read" on %I', t);
    execute format('create policy "public read" on %I for select using (true)', t);
    execute format('drop policy if exists "authenticated write" on %I', t);
    execute format('drop policy if exists "editors write" on %I', t);
    execute format('create policy "editors write" on %I for all to authenticated using (is_editor()) with check (is_editor())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Album links and schedule

-- 1) schedule: a game row can exist before it is played
alter table games add column if not exists status text;   -- null = played, 'scheduled', 'cancelled'
alter table games add column if not exists day_roster jsonb;   -- 當日登錄名單: starters, bench, substitutions, re-entry rule

-- 2) album links: one row per link, optionally tied to a game
create table if not exists albums (
  id           uuid primary key default gen_random_uuid(),
  game_id      text references games(id) on delete set null,
  title        text,                       -- for albums that are not a game (春訓、迎新賽)
  date         date,
  url          text not null,
  photographer text,
  note         text,
  created_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists albums_game_idx on albums (game_id);
alter table albums enable row level security;
drop policy if exists "public read" on albums;
create policy "public read" on albums for select using (true);
drop policy if exists "editors write" on albums;
-- (2026-12-05: the write policy is "album editors write", below the 身分分層, so 管理者 can let a player edit albums too)

-- ---------------------------------------------------------------- Tournament registration lists (報名名單)
-- one row per year + tournament (e.g. 2026 大專盃); a game finds its list by year(date) + tournament
create table if not exists registrations (
  season     int  not null,
  tournament text not null,
  players    text[] not null default '{}',
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (season, tournament)
);
alter table registrations enable row level security;
drop policy if exists "public read" on registrations;
create policy "public read" on registrations for select using (true);
drop policy if exists "editors write" on registrations;
create policy "editors write" on registrations for all to authenticated using (is_editor()) with check (is_editor());

-- ---------------------------------------------------------------- Realtime (live refresh on every device)
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
do $$
declare t text;
begin
  foreach t in array array['games', 'batting_pa', 'pitching_pa', 'fielding_lines', 'players', 'registrations'] loop
    -- already published (re-running this file): skip
    begin execute format('alter publication supabase_realtime add table %I', t); exception when duplicate_object then null; end;
  end loop;
end $$;

-- ================================================================ 資料安全（與 migrations/2026-10-08_security.sql 相同）
--
-- 1) 紀錄員綁定帳號: write access belongs to one login account, not to whoever can sign up with the email.
--    A recorder's account is bound on first use by an email code (proves they own the inbox) or by the one-time
--    邀請碼 an existing recorder (or the admin, from here) hands them.
-- 2) 不公開紀錄員 email: updated_by / created_by on public tables hold a name, never an email.
-- 3) 操作紀錄 (audit_log): every change to games, players, registrations, albums and editors, readable by recorders only.
-- 4) 資料上限: album links must be http(s); notes and in-progress data have size caps (new writes only).
-- 5) 匿名角色不能寫入 (on top of row level security).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- 1) editors bound to an account
alter table editors add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table editors add column if not exists bound_at timestamptz;
alter table editors add column if not exists bound_via text;          -- 'email' | 'code' | 'existing'
alter table editors add column if not exists invite_hash text;        -- sha256 of the 邀請碼 (the code itself is never stored)
alter table editors add column if not exists invite_expires timestamptz;
alter table editors add column if not exists invite_attempts int not null default 0;
create unique index if not exists editors_user_idx on editors (user_id) where user_id is not null;

-- (2026-10-13: this file no longer binds existing accounts by email on its own — with sign-ups open, whoever registered
--  a listed email first would have become a recorder. Accounts are bound by an email code, the 邀請碼 or admin_bind_editor.)

-- write access: the signed-in account itself must be the bound one
create or replace function is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from editors where user_id = auth.uid())
$$;

-- recorders see the list (and their own row) without the code hashes
revoke select on editors from anon, authenticated;
grant select (email, note, created_at, user_id, bound_at, bound_via, invite_expires) on editors to authenticated;
drop policy if exists "self read" on editors;
create policy "self read" on editors for select to authenticated using (user_id = auth.uid() or lower(email) = lower(auth.jwt() ->> 'email'));
drop policy if exists "editors read" on editors;
create policy "editors read" on editors for select to authenticated using (is_editor());
-- adding goes through add_editor() (it makes the 邀請碼); removing stays a plain delete (never yourself)
drop policy if exists "editors add" on editors;
revoke insert, update on editors from anon, authenticated;
drop policy if exists "editors remove" on editors;
create policy "editors remove" on editors for delete to authenticated using (is_editor() and user_id is distinct from auth.uid() and lower(email) <> lower(auth.jwt() ->> 'email'));

-- a 10-character code without look-alike letters (no 0/O, 1/I/L)
create or replace function _new_invite_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(10); code text := ''; i int;
begin
  for i in 0..9 loop code := code || substr(alphabet, (get_byte(b, i) % 31) + 1, 1); end loop;
  return code;
end $$;

-- new code for a listed email: unbinds it (the next account to use the code takes it over), valid 7 days
create or replace function _set_invite(p_email text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare code text := _new_invite_code();
begin
  update editors set invite_hash = encode(digest(code, 'sha256'), 'hex'), invite_expires = now() + interval '7 days',
         invite_attempts = 0, user_id = null, bound_at = null, bound_via = null
   where lower(email) = lower(trim(p_email));
  if not found then raise exception '這個 email 不在紀錄員名單' using errcode = 'P0002'; end if;
  return code;
end $$;

-- 新增紀錄員 (a recorder adds someone): returns the 邀請碼 to hand over
create or replace function add_editor(p_email text, p_note text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_editor() then raise exception '只有紀錄員可以新增紀錄員' using errcode = '42501'; end if;
  if p_email is null or lower(trim(p_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'email 格式不對' using errcode = '22023'; end if;
  insert into editors (email, note) values (lower(trim(p_email)), nullif(left(trim(coalesce(p_note, '')), 60), ''));
  return _set_invite(p_email);
end $$;

-- 重發邀請碼 (forgot password, new phone…): the old account loses access until the code is used
create or replace function reset_editor(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_editor() then raise exception '只有紀錄員可以重發邀請碼' using errcode = '42501'; end if;
  if lower(trim(p_email)) = lower(auth.jwt() ->> 'email') then raise exception '不能重設自己' using errcode = '42501'; end if;
  return _set_invite(p_email);
end $$;

-- for the admin in this SQL Editor only: select admin_issue_editor_code('someone@gmail.com');
create or replace function admin_issue_editor_code(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  insert into editors (email) values (lower(trim(p_email))) on conflict (email) do nothing;
  return _set_invite(p_email);
end $$;

-- 啟用紀錄員權限 for the signed-in account: 'ok' | 'need_code' | 'bad_code' | 'expired' | 'locked' | 'not_listed' | 'taken' | 'not_signed_in'
create or replace function claim_editor(code text default null) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  mail text := lower(auth.jwt() ->> 'email');
  r editors%rowtype;
  emailed boolean;
  has_password boolean;
begin
  if me is null or mail is null then return 'not_signed_in'; end if;
  select * into r from editors where lower(email) = mail;
  if not found then return 'not_listed'; end if;
  if r.user_id = me then return 'ok'; end if;
  if r.user_id is not null then return 'taken'; end if;
  -- signed in with a code sent to this email, on an account nobody set a password on beforehand
  emailed := exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
                     where a ->> 'method' in ('otp', 'magiclink', 'email/signup', 'recovery', 'invite', 'email_change'));
  select coalesce(encrypted_password, '') <> '' into has_password from auth.users where id = me;
  if emailed and not coalesce(has_password, false) then
    update editors set user_id = me, bound_at = now(), bound_via = 'email', invite_hash = null, invite_expires = null, invite_attempts = 0 where email = r.email;
    return 'ok';
  end if;
  if code is null or trim(code) = '' then return 'need_code'; end if;
  if r.invite_hash is null then return 'need_code'; end if;
  if r.invite_attempts >= 10 then return 'locked'; end if;
  if r.invite_expires < now() then return 'expired'; end if;
  if r.invite_hash <> encode(digest(upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex') then
    update editors set invite_attempts = invite_attempts + 1 where email = r.email;
    return 'bad_code';
  end if;
  update editors set user_id = me, bound_at = now(), bound_via = 'code', invite_hash = null, invite_expires = null, invite_attempts = 0 where email = r.email;
  return 'ok';
end $$;

revoke all on function _new_invite_code() from public, anon, authenticated;
revoke all on function _set_invite(text) from public, anon, authenticated;
revoke all on function admin_issue_editor_code(text) from public, anon, authenticated;
revoke all on function add_editor(text, text) from public, anon;
revoke all on function reset_editor(text) from public, anon;
revoke all on function claim_editor(text) from public, anon;
grant execute on function add_editor(text, text) to authenticated;
grant execute on function reset_editor(text) to authenticated;
grant execute on function claim_editor(text) to authenticated;

-- ---------------------------------------------------------------- 2) names, not emails, on public rows
create or replace function editor_label() returns text
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null
              else coalesce((select nullif(trim(note), '') from editors where user_id = auth.uid() limit 1), '紀錄員') end
$$;
revoke all on function editor_label() from public, anon;

create or replace function stamp_editor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;   -- the dashboard / SQL Editor writes as is
  if TG_TABLE_NAME = 'albums' then new.created_by := editor_label(); else new.updated_by := editor_label(); end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['games', 'registrations', 'record_drafts', 'albums'] loop
    if to_regclass(t) is not null then
      execute format('drop trigger if exists stamp_editor on %I', t);
      execute format('create trigger stamp_editor before insert or update on %I for each row execute function stamp_editor()', t);
    end if;
  end loop;
end $$;

-- emails already written: replaced by the recorder's note, or 紀錄員
update games set updated_by = coalesce((select nullif(trim(note), '') from editors e where lower(e.email) = lower(games.updated_by)), '紀錄員') where updated_by like '%@%';
update registrations set updated_by = coalesce((select nullif(trim(note), '') from editors e where lower(e.email) = lower(registrations.updated_by)), '紀錄員') where updated_by like '%@%';
update record_drafts set updated_by = coalesce((select nullif(trim(note), '') from editors e where lower(e.email) = lower(record_drafts.updated_by)), '紀錄員') where updated_by like '%@%';
update albums set created_by = coalesce((select nullif(trim(note), '') from editors e where lower(e.email) = lower(albums.created_by)), '紀錄員') where created_by like '%@%';

-- ---------------------------------------------------------------- 3) audit log (recorders read, nobody writes but the trigger)
create table if not exists audit_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_email text,
  tbl         text not null,
  op          text not null,
  row_key     text,
  old_row     jsonb
);
create index if not exists audit_log_at_idx on audit_log (at desc);
alter table audit_log enable row level security;
revoke all on audit_log from anon;
revoke insert, update, delete, truncate on audit_log from authenticated;
drop policy if exists "editors read" on audit_log;
create policy "editors read" on audit_log for select to authenticated using (is_editor());

create or replace function audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit_log (actor, actor_email, tbl, op, row_key, old_row)
  values (auth.uid(), auth.jwt() ->> 'email', TG_TABLE_NAME, TG_OP, rec ->> TG_ARGV[0],
          case when TG_OP = 'DELETE' then to_jsonb(old) - 'invite_hash' else null end);
  -- keep a year of history
  if random() < 0.01 then delete from audit_log where at < now() - interval '365 days'; end if;
  return coalesce(new, old);
end $$;

do $$
declare spec text[];
begin
  foreach spec slice 1 in array array[['games', 'id'], ['players', 'name'], ['registrations', 'tournament'], ['albums', 'id'], ['editors', 'email']] loop
    if to_regclass(spec[1]) is not null then
      execute format('drop trigger if exists audit_row on %I', spec[1]);
      execute format('create trigger audit_row after insert or update or delete on %I for each row execute function audit_row(%L)', spec[1], spec[2]);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- 4) limits on what can be written (checked on new writes)
do $$
begin
  begin alter table albums add constraint albums_url_http check (url ~* '^https?://') not valid; exception when duplicate_object then null; end;
  begin alter table record_drafts add constraint record_drafts_size check (pg_column_size(state) < 2000000) not valid; exception when duplicate_object then null; end;
  begin alter table games add constraint games_sizes check (pg_column_size(day_roster) < 200000 and char_length(coalesce(note, '')) <= 2000) not valid; exception when duplicate_object then null; end;
  begin alter table batting_pa add constraint batting_pa_sizes check (char_length(coalesce(note, '')) <= 1000 and coalesce(array_length(pitches, 1), 0) <= 40 and pg_column_size(events) < 20000) not valid; exception when duplicate_object then null; end;
  begin alter table pitching_pa add constraint pitching_pa_sizes check (char_length(coalesce(note, '')) <= 1000 and coalesce(array_length(pitches, 1), 0) <= 40 and pg_column_size(events) < 20000) not valid; exception when duplicate_object then null; end;
  begin alter table players add constraint players_sizes check (char_length(name) <= 40 and char_length(coalesce(note, '')) <= 1000) not valid; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------- 5) the public (anon) role only reads
revoke insert, update, delete, truncate on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;

notify pgrst, 'reload schema';

-- for the admin in this SQL Editor only, after creating the account under Authentication → Users → Add user:
--   select admin_bind_editor('someone@gmail.com', '大一紀錄員');
-- lists the email (if needed) and binds it to that account right away (you created it, so no 邀請碼 is needed)
create or replace function admin_bind_editor(p_email text, p_note text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception '找不到這個 email 的帳號：先到 Authentication → Users → Add user 建立' using errcode = 'P0002'; end if;
  insert into editors (email, note) values (lower(trim(p_email)), nullif(trim(coalesce(p_note, '')), ''))
    on conflict (email) do update set note = coalesce(excluded.note, editors.note);
  update editors set user_id = uid, bound_at = now(), bound_via = 'admin', invite_hash = null, invite_expires = null, invite_attempts = 0
   where lower(email) = lower(trim(p_email));
  return '已綁定 ' || lower(trim(p_email));
end $$;
revoke all on function admin_bind_editor(text, text) from public, anon, authenticated;

-- 2026-10-09 壘死（舊資料庫補欄位；新建的已在上面）
alter table batting_pa add column if not exists baserunning_outs smallint not null default 0;

-- ---------------------------------------------------------------- 2026-10-10 快速登入
-- 一組共用的快速登入密碼：網站先匿名登入，再用 quick_login(密碼) 變成紀錄員（有效天數到期或改密碼就失效）。
-- 也要在 Authentication → Sign In / Providers 打開 Allow anonymous sign-ins。說明見 migrations/2026-10-10_quick_login.sql。
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- the password (one row) and the quick sessions
create table if not exists quick_login (
  id           int primary key default 1 check (id = 1),
  code_hash    text,                                        -- bcrypt; null = quick login off
  days         int not null default 30 check (days = 0 or days between 1 and 365),   -- 0 = 永久 (never expires)
  failures     int not null default 0,
  window_start timestamptz,
  locked_until timestamptz,
  updated_at   timestamptz,
  updated_by   text
);
alter table quick_login enable row level security;     -- no policies: only the functions below touch it
-- (2026-10-11: 0 = 永久; a table made before then gets the wider check here too)
alter table quick_login drop constraint if exists quick_login_days_check;
alter table quick_login add constraint quick_login_days_check check (days = 0 or days between 1 and 365);
revoke all on quick_login from anon, authenticated;

create table if not exists quick_sessions (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table quick_sessions enable row level security;
revoke all on quick_sessions from anon, authenticated;

-- ---------------------------------------------------------------- who may do what
-- a recorder signed in with their own account, bound to a listed email
create or replace function is_bound_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from editors where user_id = auth.uid())
$$;
-- an anonymous account that entered the 快速登入密碼 and has not expired
create or replace function is_quick_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from quick_sessions where user_id = auth.uid() and expires_at > now())
$$;
-- write access (every "editors write" policy): either of them
create or replace function is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select is_bound_editor() or is_quick_editor()
$$;

-- the 紀錄員名單 and the 操作紀錄 (they hold emails): own-account recorders only
drop policy if exists "editors read" on editors;
create policy "editors read" on editors for select to authenticated using (is_bound_editor());
drop policy if exists "editors remove" on editors;
create policy "editors remove" on editors for delete to authenticated using (is_bound_editor() and user_id is distinct from auth.uid() and lower(email) <> lower(auth.jwt() ->> 'email'));
do $$
begin
  if to_regclass('audit_log') is not null then
    execute 'drop policy if exists "editors read" on audit_log';
    execute 'create policy "editors read" on audit_log for select to authenticated using (is_bound_editor())';
  end if;
end $$;

create or replace function add_editor(p_email text, p_note text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_bound_editor() then raise exception '只有用自己帳號登入的紀錄員可以新增紀錄員' using errcode = '42501'; end if;
  if p_email is null or lower(trim(p_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'email 格式不對' using errcode = '22023'; end if;
  insert into editors (email, note) values (lower(trim(p_email)), nullif(left(trim(coalesce(p_note, '')), 60), ''));
  return _set_invite(p_email);
end $$;

create or replace function reset_editor(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_bound_editor() then raise exception '只有用自己帳號登入的紀錄員可以重發邀請碼' using errcode = '42501'; end if;
  if lower(trim(p_email)) = lower(auth.jwt() ->> 'email') then raise exception '不能重設自己' using errcode = '42501'; end if;
  return _set_invite(p_email);
end $$;

-- 啟用紀錄員權限: as in 2026-10-08_security.sql, and 'ok' for a live quick session
create or replace function claim_editor(code text default null) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  mail text := lower(auth.jwt() ->> 'email');
  r editors%rowtype;
  emailed boolean;
  has_password boolean;
begin
  if me is not null and is_quick_editor() then return 'ok'; end if;
  if me is null or mail is null then return 'not_signed_in'; end if;
  select * into r from editors where lower(email) = mail;
  if not found then return 'not_listed'; end if;
  if r.user_id = me then return 'ok'; end if;
  if r.user_id is not null then return 'taken'; end if;
  -- signed in with a code sent to this email, on an account nobody set a password on beforehand
  emailed := exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
                     where a ->> 'method' in ('otp', 'magiclink', 'email/signup', 'recovery', 'invite', 'email_change'));
  select coalesce(encrypted_password, '') <> '' into has_password from auth.users where id = me;
  if emailed and not coalesce(has_password, false) then
    update editors set user_id = me, bound_at = now(), bound_via = 'email', invite_hash = null, invite_expires = null, invite_attempts = 0 where email = r.email;
    return 'ok';
  end if;
  if code is null or trim(code) = '' then return 'need_code'; end if;
  if r.invite_hash is null then return 'need_code'; end if;
  if r.invite_attempts >= 10 then return 'locked'; end if;
  if r.invite_expires < now() then return 'expired'; end if;
  if r.invite_hash <> encode(digest(upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex') then
    update editors set invite_attempts = invite_attempts + 1 where email = r.email;
    return 'bad_code';
  end if;
  update editors set user_id = me, bound_at = now(), bound_via = 'code', invite_hash = null, invite_expires = null, invite_attempts = 0 where email = r.email;
  return 'ok';
end $$;

-- the name stamped on rows a quick session writes (updated_by / created_by)
create or replace function editor_label() returns text
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null
              when not is_bound_editor() and is_quick_editor() then '快速登入'
              else coalesce((select nullif(trim(note), '') from editors where user_id = auth.uid() limit 1), '紀錄員') end
$$;

-- ---------------------------------------------------------------- 快速登入
-- 'ok' | 'bad' | 'locked' | 'off' | 'not_signed_in' | 'not_anonymous'
create or replace function quick_login(p_code text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  q quick_login%rowtype;
  n int;
begin
  if me is null then return 'not_signed_in'; end if;
  -- only for the throwaway anonymous account the site signs in with (a real account signs in with its own password)
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then return 'not_anonymous'; end if;
  select * into q from quick_login where id = 1 for update;
  if not found or q.code_hash is null then return 'off'; end if;
  if q.locked_until is not null and q.locked_until > now() then return 'locked'; end if;
  if p_code is null or crypt(trim(p_code), q.code_hash) <> q.code_hash then
    n := case when q.window_start is null or q.window_start < now() - interval '1 hour' then 1 else q.failures + 1 end;
    update quick_login set failures = n,
           window_start = case when n = 1 then now() else window_start end,
           locked_until = case when n >= 10 then now() + interval '1 hour' else null end
     where id = 1;
    return case when n >= 10 then 'locked' else 'bad' end;
  end if;
  update quick_login set failures = 0, window_start = null, locked_until = null where id = 1;
  -- 永久 (days 0): until the password is changed or quick login is turned off
  insert into quick_sessions (user_id, expires_at) values (me, case when q.days = 0 then 'infinity'::timestamptz else now() + make_interval(days => q.days) end)
    on conflict (user_id) do update set expires_at = excluded.expires_at;
  -- tidy up: expired quick sessions, and throwaway accounts older than a day that are not a live quick session
  delete from quick_sessions where expires_at < now();
  begin
    delete from auth.users u where u.is_anonymous and u.created_at < now() - interval '1 day'
       and not exists (select 1 from quick_sessions s where s.user_id = u.id);
  exception when others then null;   -- never let the tidy-up stand in the way of signing in
  end;
  return 'ok';
end $$;

-- signing out of a quick session ends it
create or replace function quick_logout() returns void
language sql volatile security definer set search_path = public as $$
  delete from quick_sessions where user_id = auth.uid()
$$;

-- set (or, with null / '', turn off) the 快速登入密碼: own-account recorders on the site, or the admin here;
-- p_days = how long a quick sign-in lasts, 0 = 永久
create or replace function set_quick_login(p_code text, p_days int default 30) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare clean text := trim(coalesce(p_code, ''));
begin
  if auth.uid() is not null and not is_bound_editor() then raise exception '只有用自己帳號登入的紀錄員可以設定快速登入' using errcode = '42501'; end if;
  if p_days is null or p_days < 0 or p_days > 365 then raise exception '有效天數要在 1 到 365 天之間（0 = 永久）' using errcode = '22023'; end if;
  if clean <> '' and char_length(clean) < 6 then raise exception '快速登入密碼至少要 6 個字' using errcode = '22023'; end if;
  insert into quick_login (id) values (1) on conflict (id) do nothing;
  update quick_login set code_hash = case when clean = '' then null else crypt(clean, gen_salt('bf', 10)) end,
         days = p_days, failures = 0, window_start = null, locked_until = null,
         updated_at = now(), updated_by = coalesce(editor_label(), '管理員')
   where id = 1;
  -- everyone who signed in with the old password signs in again (Supabase refuses a DELETE without WHERE)
  delete from quick_sessions where user_id is not null;
  return case when clean = '' then 'off' else 'on' end;
end $$;

-- for the recorders' settings card
create or replace function quick_login_status() returns json
language plpgsql stable security definer set search_path = public as $$
declare q quick_login%rowtype;
begin
  if not is_bound_editor() then raise exception '只有用自己帳號登入的紀錄員可以看快速登入設定' using errcode = '42501'; end if;
  select * into q from quick_login where id = 1;
  return json_build_object(
    'enabled', coalesce(q.code_hash is not null, false),
    'days', coalesce(q.days, 30),
    'active', (select count(*) from quick_sessions where expires_at > now()),
    'locked_until', case when q.locked_until > now() then q.locked_until end,
    'updated_at', q.updated_at,
    'updated_by', q.updated_by);
end $$;

revoke all on function quick_login(text) from public, anon;
revoke all on function quick_logout() from public, anon;
revoke all on function set_quick_login(text, int) from public, anon;
revoke all on function quick_login_status() from public, anon;
grant execute on function quick_login(text) to authenticated;
grant execute on function quick_logout() to authenticated;
grant execute on function set_quick_login(text, int) to authenticated;
grant execute on function quick_login_status() to authenticated;

-- ---------------------------------------------------------------- 2026-10-14 比賽時間、對方投手（舊資料庫補欄位）
-- 新建的已在上面。說明見 migrations/2026-10-14_record_fields.sql。限制放在這裡（不在上面的 4) limits），因為舊資料庫
-- 跑到那裡時這些欄位還不存在。
alter table games add column if not exists end_time text;
alter table batting_pa add column if not exists opp_pitcher text;
alter table batting_pa add column if not exists opp_hand text;
do $$
begin
  begin alter table batting_pa add constraint batting_pa_opp_hand check (opp_hand in ('L', 'R')) not valid; exception when duplicate_object then null; end;
  begin alter table batting_pa add constraint batting_pa_opp_pitcher_size check (char_length(coalesce(opp_pitcher, '')) <= 40) not valid; exception when duplicate_object then null; end;
  begin alter table games add constraint games_end_time_size check (char_length(coalesce(end_time, '')) <= 8) not valid; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------- 2026-10-15 對方代跑、對方失誤、對方打點（舊資料庫補欄位）
-- 新建的已在上面。說明見 migrations/2026-10-15_opp_runner.sql。
alter table pitching_pa add column if not exists runner text;
alter table batting_pa add column if not exists errors text[];
alter table pitching_pa add column if not exists rbi smallint not null default 0;
do $$
begin
  begin alter table pitching_pa add constraint pitching_pa_runner_size check (char_length(coalesce(runner, '')) <= 40) not valid; exception when duplicate_object then null; end;
  begin alter table batting_pa add constraint batting_pa_errors_shape check (cardinality(coalesce(errors, '{}')) <= 20 and coalesce(array_to_string(errors, ','), '') ~ '^((P|C|1B|2B|3B|SS|LF|CF|RF|[?])(,(P|C|1B|2B|3B|SS|LF|CF|RF|[?]))*)?$') not valid; exception when duplicate_object then null; end;
  begin alter table pitching_pa add constraint pitching_pa_rbi_range check (rbi between 0 and 4) not valid; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------- 2026-10-16 對方打者左打／右打（舊資料庫補欄位）
-- 新建的已在上面。說明見 migrations/2026-10-16_opp_bats.sql。
alter table pitching_pa add column if not exists opp_bats text;
do $$
begin
  begin alter table pitching_pa add constraint pitching_pa_opp_bats check (opp_bats in ('L', 'R')) not valid; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------- 2026-10-18 換投時這個打席已投的球算給誰（舊資料庫補欄位）
-- 新建的已在上面。說明見 migrations/2026-10-18_prior_pitchers.sql。
alter table pitching_pa add column if not exists prior_pitchers jsonb;
do $$
begin
  begin alter table pitching_pa add constraint pitching_pa_prior_pitchers check (prior_pitchers is null or (jsonb_typeof(prior_pitchers) = 'array' and pg_column_size(prior_pitchers) < 2000)) not valid; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------- 2026-10-13 存檔保護
-- 一場比賽（比賽資料＋打擊／投球／守備紀錄）由 save_games() 一次存完：中途失敗就整筆不算，舊紀錄不會不見。
-- 也在這裡：快速登入「解除暫停」（unlock_quick_login）。說明見 migrations/2026-10-13_save_games.sql。
-- a JSON object without its null fields (so the column defaults apply)
create or replace function _no_nulls(j jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select j - coalesce((select array_agg(key) from jsonb_each(j) where jsonb_typeof(value) = 'null'), '{}'::text[])
$$;

-- Save games and replace their records, all or nothing. Rows are the site's (snake_case, like the tables).
-- p_only_new: 合併匯入 — games already in the cloud are left untouched. Returns how many games were written.
-- Runs with the caller's rights: the row level security policies (紀錄員 only) apply to every write.
create or replace function save_games(p_games jsonb, p_batting jsonb default '[]', p_pitching jsonb default '[]',
                                      p_fielding jsonb default '[]', p_only_new boolean default false) returns int
language plpgsql volatile security invoker set search_path = public as $$
declare ids text[];
begin
  if not is_editor() then raise exception '你的帳號不在紀錄員名單，無法寫入' using errcode = '42501'; end if;
  if jsonb_typeof(p_games) is distinct from 'array' then raise exception 'save_games: p_games 要是陣列' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct g ->> 'id'), '{}') into ids from jsonb_array_elements(p_games) g where coalesce(g ->> 'id', '') <> '';
  if p_only_new then
    select coalesce(array_agg(i), '{}') into ids from unnest(ids) i where not exists (select 1 from games where id = i);
  end if;
  if cardinality(ids) = 0 then return 0; end if;

  insert into games as t (id, date, time, end_time, tournament, opponent, home_away, venue, weather, recorder, innings,
                          winning_pitcher, losing_pitcher, save_pitcher, holds, note, status, day_roster)
  select r.id, r.date, r.time, r.end_time, coalesce(r.tournament, '未分類'), coalesce(r.opponent, '未知'), coalesce(r.home_away, '主'),
         r.venue, r.weather, r.recorder, r.innings, r.winning_pitcher, r.losing_pitcher, r.save_pitcher, r.holds, r.note,
         r.status, r.day_roster
    from jsonb_populate_recordset(null::games, p_games) r
   where r.id = any(ids)
  on conflict (id) do update set
    date = excluded.date, time = excluded.time, end_time = excluded.end_time, tournament = excluded.tournament, opponent = excluded.opponent,
    home_away = excluded.home_away, venue = excluded.venue, weather = excluded.weather, recorder = excluded.recorder,
    innings = excluded.innings, winning_pitcher = excluded.winning_pitcher, losing_pitcher = excluded.losing_pitcher,
    save_pitcher = excluded.save_pitcher, holds = excluded.holds, note = excluded.note, status = excluded.status,
    day_roster = coalesce(excluded.day_roster, t.day_roster),   -- saved without a 當日登錄名單: keep the one it has
    updated_at = now();

  delete from batting_pa where game_id = any(ids);
  delete from pitching_pa where game_id = any(ids);
  delete from fielding_lines where game_id = any(ids);
  insert into batting_pa
  select r.* from jsonb_array_elements(coalesce(p_batting, '[]')) j,
         jsonb_populate_record(null::batting_pa, '{"pitches": [], "result": "", "sb": 0, "cs": 0, "adv_on_error": 0, "out_on_base": 0, "baserunning_outs": 0, "run": 0, "rbi": 0}'::jsonb || _no_nulls(j)) r
   where j ->> 'game_id' = any(ids);
  insert into pitching_pa
  select r.* from jsonb_array_elements(coalesce(p_pitching, '[]')) j,
         jsonb_populate_record(null::pitching_pa, '{"pitches": [], "result": "", "sba": 0, "cs": 0, "wp": 0, "pb": 0, "pk": 0, "rbi": 0}'::jsonb || _no_nulls(j)) r
   where j ->> 'game_id' = any(ids);
  insert into fielding_lines
  select r.* from jsonb_array_elements(coalesce(p_fielding, '[]')) j,
         jsonb_populate_record(null::fielding_lines, '{"po": 0, "a": 0, "e": 0, "dp": 0, "pb": 0, "sb": 0, "cs": 0}'::jsonb || _no_nulls(j)) r
   where j ->> 'game_id' = any(ids);
  return cardinality(ids);
end $$;

-- 解除快速登入的暫停 (10 wrong passwords within an hour), keeping the password
create or replace function unlock_quick_login() returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_bound_editor() then raise exception '只有用自己帳號登入的紀錄員可以解除暫停' using errcode = '42501'; end if;
  update quick_login set failures = 0, window_start = null, locked_until = null where id = 1;
end $$;

revoke all on function _no_nulls(jsonb) from public, anon;
revoke all on function save_games(jsonb, jsonb, jsonb, jsonb, boolean) from public, anon;
revoke all on function unlock_quick_login() from public, anon;
grant execute on function _no_nulls(jsonb) to authenticated;
grant execute on function save_games(jsonb, jsonb, jsonb, jsonb, boolean) to authenticated;
grant execute on function unlock_quick_login() to authenticated;

-- ================================================================ 身分分層（與 migrations/2026-11-05_roles.sql 相同）
-- 球員（只能看）、紀錄員（紀錄、修改）、管理者（帳號管理）；第一位管理者是備註「管理員」的那一列。
alter table editors add column if not exists role text not null default 'recorder';
do $$ begin
  -- (2026-11-12: 教練 'coach' reads like a player)
  alter table editors drop constraint if exists editors_role_check;
  alter table editors add constraint editors_role_check check (role in ('player', 'coach', 'recorder', 'admin'));
end $$;
grant select (role) on editors to authenticated;

-- the first admin (only while there is none)
do $$ begin
  if not exists (select 1 from editors where role = 'admin') then
    update editors set role = 'admin' where note = '管理員';
    if not exists (select 1 from editors where role = 'admin') then
      update editors set role = 'admin'
       where email = (select email from editors where user_id is not null order by bound_at nulls last, created_at limit 1);
    end if;
  end if;
end $$;

-- 紀錄員 = an account bound to the list as recorder or admin (players are listed and bound, but only read)
create or replace function is_bound_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from editors where user_id = auth.uid() and role in ('recorder', 'admin'))
$$;
-- 管理者: the account list, new accounts, 邀請碼, roles
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from editors where user_id = auth.uid() and role = 'admin')
$$;
-- 球員以上: any account bound to the list (for data only the team may read)
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from editors where user_id = auth.uid())
$$;
-- what the signed-in account is: 'admin' | 'recorder' | 'player', 'recorder' for a live 快速登入, null otherwise
create or replace function my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from editors where user_id = auth.uid()), case when is_quick_editor() then 'recorder' end)
$$;
revoke all on function is_admin() from public, anon;
revoke all on function is_member() from public, anon;
revoke all on function my_role() from public, anon;
grant execute on function is_admin() to authenticated;
grant execute on function is_member() to authenticated;
grant execute on function my_role() to authenticated;

-- the account list: admins see and remove (never themselves); everyone still sees their own row ("self read")
drop policy if exists "editors read" on editors;
create policy "editors read" on editors for select to authenticated using (is_admin());
drop policy if exists "editors remove" on editors;
create policy "editors remove" on editors for delete to authenticated using (is_admin() and user_id is distinct from auth.uid() and lower(email) <> lower(auth.jwt() ->> 'email'));

-- 新增帳號 with a role; returns the one-time 邀請碼
create or replace function add_member(p_email text, p_role text, p_note text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '只有管理者可以新增帳號' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('player', 'coach', 'recorder', 'admin') then raise exception '身分只能是球員、教練、紀錄員或管理者' using errcode = '22023'; end if;
  if p_email is null or lower(trim(p_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'email 格式不對' using errcode = '22023'; end if;
  insert into editors (email, note, role) values (lower(trim(p_email)), nullif(left(trim(coalesce(p_note, '')), 60), ''), p_role);
  return _set_invite(p_email);
end $$;
-- 改身分 (never your own: an admin cannot lock the list out by demoting themselves)
create or replace function set_member_role(p_email text, p_role text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '只有管理者可以改身分' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('player', 'coach', 'recorder', 'admin') then raise exception '身分只能是球員、教練、紀錄員或管理者' using errcode = '22023'; end if;
  if lower(trim(p_email)) = lower(auth.jwt() ->> 'email') then raise exception '不能改自己的身分' using errcode = '42501'; end if;
  update editors set role = p_role where lower(email) = lower(trim(p_email));
  if not found then raise exception '名單上沒有這個 email' using errcode = 'P0002'; end if;
  return p_role;
end $$;
-- the older ones: a recorder, added by an admin; 重發邀請碼 by an admin
create or replace function add_editor(p_email text, p_note text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  return add_member(p_email, 'recorder', p_note);
end $$;
create or replace function reset_editor(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '只有管理者可以重發邀請碼' using errcode = '42501'; end if;
  if lower(trim(p_email)) = lower(auth.jwt() ->> 'email') then raise exception '不能重設自己' using errcode = '42501'; end if;
  return _set_invite(p_email);
end $$;
revoke all on function add_member(text, text, text) from public, anon;
revoke all on function set_member_role(text, text) from public, anon;
grant execute on function add_member(text, text, text) to authenticated;
grant execute on function set_member_role(text, text) to authenticated;


-- 2026-11-23 球速 (supabase/migrations/2026-11-23_pitch_speeds.sql)
alter table batting_pa add column if not exists pitch_speeds integer[];
alter table pitching_pa add column if not exists pitch_speeds integer[];

-- as long as the pitches at most, each one a believable speed
do $$
begin
  begin alter table batting_pa add constraint batting_pa_pitch_speeds check (pitch_speeds is null or (coalesce(array_length(pitch_speeds, 1), 0) <= 40 and 0 < all (array_replace(pitch_speeds, null, 100)) and 250 > all (array_replace(pitch_speeds, null, 100)))) not valid; exception when duplicate_object then null; end;
  begin alter table pitching_pa add constraint pitching_pa_pitch_speeds check (pitch_speeds is null or (coalesce(array_length(pitch_speeds, 1), 0) <= 40 and 0 < all (array_replace(pitch_speeds, null, 100)) and 250 > all (array_replace(pitch_speeds, null, 100)))) not valid; exception when duplicate_object then null; end;
end $$;

-- 2026-12-05 誰可以編輯相簿 (supabase/migrations/2026-12-05_album_editors.sql): recorders and admins, plus the accounts
-- an admin ticks 「可編輯相簿」 in 帳號管理 (editors.albums)
alter table editors add column if not exists albums boolean not null default false;
create or replace function can_edit_albums() returns boolean
language sql stable security definer set search_path = public as $$
  select is_editor() or exists (select 1 from editors where user_id = auth.uid() and albums)
$$;
create or replace function set_member_albums(p_email text, p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '只有管理者可以設定誰能編輯相簿' using errcode = '42501'; end if;
  update editors set albums = coalesce(p_on, false) where lower(email) = lower(trim(p_email));
  if not found then raise exception '名單上沒有這個 email' using errcode = 'P0002'; end if;
  return coalesce(p_on, false);
end $$;
revoke all on function can_edit_albums() from public, anon;
revoke all on function set_member_albums(text, boolean) from public, anon;
grant execute on function can_edit_albums() to authenticated;
grant execute on function set_member_albums(text, boolean) to authenticated;
grant select (albums) on editors to authenticated;
drop policy if exists "album editors write" on albums;
create policy "album editors write" on albums for all to authenticated using (can_edit_albums()) with check (can_edit_albums());

-- 2026-12-05 球員卡照片 (supabase/migrations/2026-12-05_player_photos.sql): anyone looks, only 管理者 add or change
create table if not exists player_photos (
  player      text primary key,           -- the name as on the roster (players.name)
  bg          text,                        -- path in the player-photos bucket: the background photo
  fg          text,                        -- path in the player-photos bucket: the cut-out (transparent PNG / WebP)
  look        jsonb not null default '{}', -- where each sits: {"bg":{"x":50,"y":40,"zoom":1,"dim":0.35},"fg":{"x":72,"size":1}}
  updated_at  timestamptz not null default now()
);
do $$
begin
  begin alter table player_photos add constraint player_photos_paths check ((bg is null or (length(bg) < 200 and bg !~ '\.\.')) and (fg is null or (length(fg) < 200 and fg !~ '\.\.'))) not valid; exception when duplicate_object then null; end;
end $$;
alter table player_photos enable row level security;
drop policy if exists "public read" on player_photos;
create policy "public read" on player_photos for select using (true);
drop policy if exists "admins write" on player_photos;
create policy "admins write" on player_photos for all to authenticated using (is_admin()) with check (is_admin());
grant select on player_photos to anon, authenticated;
grant insert, update, delete on player_photos to authenticated;

-- the files: Supabase Storage (skipped where there is no storage schema, as in the permission test's plain Postgres)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('player-photos', 'player-photos', true, 6291456, array['image/webp', 'image/png', 'image/jpeg'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    execute 'drop policy if exists "player photos admin read" on storage.objects';
    execute 'create policy "player photos admin read" on storage.objects for select to authenticated using (bucket_id = ''player-photos'' and public.is_admin())';
    execute 'drop policy if exists "player photos admin add" on storage.objects';
    execute 'create policy "player photos admin add" on storage.objects for insert to authenticated with check (bucket_id = ''player-photos'' and public.is_admin())';
    execute 'drop policy if exists "player photos admin change" on storage.objects';
    execute 'create policy "player photos admin change" on storage.objects for update to authenticated using (bucket_id = ''player-photos'' and public.is_admin())';
    execute 'drop policy if exists "player photos admin remove" on storage.objects';
    execute 'create policy "player photos admin remove" on storage.objects for delete to authenticated using (bucket_id = ''player-photos'' and public.is_admin())';
  end if;
end $$;

-- 2026-12-11 比賽推播通知 (supabase/migrations/2026-12-11_push.sql): any device turns its own notifications on or off;
-- nobody reads the list directly, only recorders ask for it (push_targets) through the send-push function
create table if not exists push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  topics text[] not null default array['start', 'score', 'end'],
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon, authenticated;

create table if not exists push_log (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table push_log enable row level security;
revoke all on push_log from anon, authenticated;

-- a device turns notifications on (or changes which ones): only the push services browsers really use
create or replace function push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_topics text[]) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_endpoint is null or length(p_endpoint) > 1000
     or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/' then
    raise exception '不是瀏覽器的推播地址' using errcode = '22023';
  end if;
  if p_p256dh !~ '^[A-Za-z0-9_-]{86,88}$' or p_auth !~ '^[A-Za-z0-9_-]{21,24}$' then
    raise exception '推播金鑰的格式不對' using errcode = '22023';
  end if;
  if p_topics is null or cardinality(p_topics) = 0 or not (p_topics <@ array['start', 'score', 'end']) then
    raise exception '至少要選一種通知' using errcode = '22023';
  end if;
  if not exists (select 1 from push_subscriptions where endpoint = p_endpoint)
     and (select count(*) from push_subscriptions) >= 20000 then
    raise exception '通知名單已滿' using errcode = '53400';
  end if;
  insert into push_subscriptions (endpoint, p256dh, auth, topics) values (p_endpoint, p_p256dh, p_auth, p_topics)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, topics = excluded.topics, seen_at = now();
end $$;

create or replace function push_unsubscribe(p_endpoint text) returns void
language sql volatile security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint
$$;

-- the devices that want this kind of notification: recorders and admins only (send-push calls it as the recorder)
create or replace function push_targets(p_topic text) returns table (endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_editor() then raise exception '只有紀錄員可以送通知' using errcode = '42501'; end if;
  return query select s.endpoint, s.p256dh, s.auth from push_subscriptions s where p_topic = any (s.topics);
end $$;

-- one notification once: true the first time a key is claimed (a game's start, a score, its end)
create or replace function push_claim(p_key text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not is_editor() then raise exception '只有紀錄員可以送通知' using errcode = '42501'; end if;
  if p_key is null or length(p_key) > 200 then raise exception '通知的代號不對' using errcode = '22023'; end if;
  delete from push_log where sent_at < now() - interval '60 days';
  insert into push_log (key) values (p_key) on conflict do nothing;
  return found;
end $$;

-- devices the push service says are gone (the app removed, notifications turned off in the phone's settings)
create or replace function push_drop(p_endpoints text[]) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  if not is_editor() then raise exception '只有紀錄員可以送通知' using errcode = '42501'; end if;
  delete from push_subscriptions where endpoint = any (coalesce(p_endpoints, array[]::text[]));
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function push_subscribe(text, text, text, text[]) from public;
revoke all on function push_unsubscribe(text) from public;
revoke all on function push_targets(text) from public, anon;
revoke all on function push_claim(text) from public, anon;
revoke all on function push_drop(text[]) from public, anon;
grant execute on function push_subscribe(text, text, text, text[]) to anon, authenticated;
grant execute on function push_unsubscribe(text) to anon, authenticated;
grant execute on function push_targets(text) to authenticated;
grant execute on function push_claim(text) to authenticated;
grant execute on function push_drop(text[]) to authenticated;

-- 2026-12-11 總控台的健康回報 (supabase/migrations/2026-12-11_site_health.sql): the maintainer's private control console
-- asks each site's database once an hour which migrations it has run and how much the site is used (counts and dates only)
-- which migrations this database has run: every migration from this one on writes its own name here, and
-- schema.sql writes them all (a database made from schema.sql has everything)
create table if not exists schema_migrations (
  id text primary key,
  applied_at timestamptz not null default now()
);
alter table schema_migrations enable row level security;
revoke all on schema_migrations from anon, authenticated;

-- the console's key to site_health(): only its SHA-256 is kept, and nobody reads the table
create table if not exists hub_tokens (
  token_hash text primary key,
  created_at timestamptz not null default now()
);
alter table hub_tokens enable row level security;
revoke all on hub_tokens from anon, authenticated;

-- set (or replace) the key: from the SQL Editor only, never through the site's API
create or replace function hub_set_token(p_token text) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if p_token is null or length(p_token) < 32 then
    raise exception '權杖至少要 32 個字' using errcode = '22023';
  end if;
  delete from hub_tokens where true;
  insert into hub_tokens (token_hash) values (encode(sha256(convert_to(p_token, 'UTF8')), 'hex'));
end $$;
revoke execute on function hub_set_token(text) from public, anon, authenticated;

-- what the console shows about this site: which migrations ran, what tables / columns / functions exist (so a
-- migration from before the list is recognised by what it made), sizes, and how much the site is used.
-- No names, no emails, no rows: counts and dates only. A wrong key is refused.
create or replace function site_health(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  out jsonb;
  part jsonb;
begin
  if p_token is null or not exists (
    select 1 from hub_tokens where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  ) then
    raise exception '權杖不對' using errcode = '42501';
  end if;
  out := jsonb_build_object(
    'v', 1,
    'at', now(),
    'migrations', (select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from schema_migrations),
    'tables', (select coalesce(jsonb_agg(tablename order by tablename), '[]'::jsonb) from pg_tables where schemaname = 'public'),
    'columns', (select coalesce(jsonb_agg(table_name || '.' || column_name order by table_name, column_name), '[]'::jsonb)
                from information_schema.columns where table_schema = 'public'),
    'functions', (select coalesce(jsonb_agg(distinct p.proname), '[]'::jsonb)
                  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
    'db_bytes', pg_database_size(current_database())
  );
  -- each part on its own: a database that has not run a migration yet still answers with the rest
  begin
    execute $q$select jsonb_build_object(
      'total', count(*),
      'played', count(*) filter (where status is null),
      'last_date', max(date) filter (where status is null and date <= current_date),
      'last_30d', count(*) filter (where status is null and date > current_date - 30 and date <= current_date),
      'next_date', min(date) filter (where status = 'scheduled' and date >= current_date),
      'last_write', max(updated_at)) from games$q$ into part;
    out := out || jsonb_build_object('games', part);
  exception when others then null;
  end;
  begin
    execute 'select to_jsonb(count(*)) from players' into part;
    out := out || jsonb_build_object('players', part);
  exception when others then null;
  end;
  begin
    execute $q$select jsonb_build_object(
      'total', count(*),
      'bound', count(*) filter (where user_id is not null),
      'admins', count(*) filter (where role = 'admin'),
      'recorders', count(*) filter (where role = 'recorder'),
      'coaches', count(*) filter (where role = 'coach'),
      'players', count(*) filter (where role = 'player')) from editors$q$ into part;
    out := out || jsonb_build_object('accounts', part);
  exception when others then null;
  end;
  begin
    execute 'select to_jsonb(count(*)) from albums' into part;
    out := out || jsonb_build_object('albums', part);
  exception when others then null;
  end;
  begin
    execute 'select to_jsonb(count(*)) from push_subscriptions' into part;
    out := out || jsonb_build_object('push_devices', part);
  exception when others then null;
  end;
  begin
    if to_regclass('storage.objects') is not null then
      execute $q$select jsonb_build_object('files', count(*), 'bytes', coalesce(sum((metadata ->> 'size')::bigint), 0)) from storage.objects$q$ into part;
      out := out || jsonb_build_object('storage', part);
    end if;
  exception when others then null;
  end;
  return out;
end $$;
revoke execute on function site_health(text) from public;
grant execute on function site_health(text) to anon, authenticated;

-- 2026-12-12 每一頁的瀏覽次數 (supabase/migrations/2026-12-12_page_views.sql; the maintainer's ask: 「細到每一頁，走各站自己記」, read by the private console)
-- What is kept: for each day (Taipei) and each page of the site (its address pattern, such as /games/:id), how many
-- times it was opened. Never who opened it: no account, no address, no device, no IP.

create table if not exists page_views (
  day date not null,
  path text not null,
  views integer not null default 0,
  primary key (day, path)
);
alter table page_views enable row level security;
-- nobody reads or writes the table through the API: the site adds through track_view(), the console reads site_views()
revoke all on page_views from anon, authenticated;

-- one more view of a page today. Anyone may call it (the readers are not signed in); it only ever adds one to a
-- well-formed page name, keeps at most 200 pages a day and drops days older than 400.
create or replace function track_view(p_path text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Taipei')::date;
begin
  if p_path is null or p_path !~ '^/[a-z0-9/:_-]{0,48}$' then
    return;
  end if;
  if not exists (select 1 from page_views where day = d and path = p_path)
     and (select count(*) from page_views where day = d) >= 200 then
    return;
  end if;
  insert into page_views (day, path, views) values (d, p_path, 1)
  on conflict (day, path) do update set views = page_views.views + 1 where page_views.views < 2000000000;
  delete from page_views where day < d - 400;
end $$;
revoke execute on function track_view(text) from public;
grant execute on function track_view(text) to anon, authenticated;

-- what the console shows: the last 30 days' totals and each page's views over 7 and 30 days. Counts only.
-- The same key as site_health() (hub_tokens); a wrong key is refused.
create or replace function site_views(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  d date := (now() at time zone 'Asia/Taipei')::date;
begin
  if p_token is null or not exists (
    select 1 from hub_tokens where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  ) then
    raise exception '權杖不對' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'v', 1,
    'today', d,
    'days', (select coalesce(jsonb_agg(jsonb_build_array(day, total) order by day), '[]'::jsonb) from (
      select day, sum(views)::bigint as total from page_views where day > d - 30 group by day) t),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'd7', d7, 'd30', d30) order by d30 desc, path), '[]'::jsonb) from (
      select path,
             sum(views) filter (where day > d - 7)::bigint as d7,
             sum(views)::bigint as d30
      from page_views where day > d - 30 group by path) t)
  );
end $$;
revoke execute on function site_views(text) from public;
grant execute on function site_views(text) to anon, authenticated;

-- 2026-12-12 維護與數據 (supabase/migrations/2026-12-12_insights.sql; the maintainer's ask 「先做系統維護者跟數據分析師」, read by the private console)
-- What it adds, all counts, never who:
--   view_hours   — the page views of each day by hour (Taipei), for the console's day-of-week × hour chart
--   site_errors  — the site's own program errors: the day, the page, the kind and a trimmed message, how many times
--   site_views() — also gives those, the days with a game, and how complete the records are

create table if not exists view_hours (
  day date not null,
  hour smallint not null check (hour between 0 and 23),
  views integer not null default 0,
  primary key (day, hour)
);
alter table view_hours enable row level security;
revoke all on view_hours from anon, authenticated;

create table if not exists site_errors (
  day date not null,
  path text not null,
  kind text not null,
  message text not null,
  n integer not null default 0,
  primary key (day, path, kind, message)
);
alter table site_errors enable row level security;
revoke all on site_errors from anon, authenticated;

-- one more view of a page now: the day's page count (as before) and the hour's count
create or replace function track_view(p_path text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  t timestamp := now() at time zone 'Asia/Taipei';
  d date := t::date;
begin
  if p_path is null or p_path !~ '^/[a-z0-9/:_-]{0,48}$' then
    return;
  end if;
  if not exists (select 1 from page_views where day = d and path = p_path)
     and (select count(*) from page_views where day = d) >= 200 then
    return;
  end if;
  insert into page_views (day, path, views) values (d, p_path, 1)
  on conflict (day, path) do update set views = page_views.views + 1 where page_views.views < 2000000000;
  insert into view_hours (day, hour, views) values (d, extract(hour from t)::smallint, 1)
  on conflict (day, hour) do update set views = view_hours.views + 1 where view_hours.views < 2000000000;
  delete from page_views where day < d - 400;
  delete from view_hours where day < d - 400;
end $$;
revoke execute on function track_view(text) from public;
grant execute on function track_view(text) to anon, authenticated;

-- one program error on a page. Anyone may call it; the message is cut to 160 characters, at most 100 different errors a
-- day are kept and each counts to 100000, days older than 400 are dropped.
create or replace function track_error(p_path text, p_kind text, p_message text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Taipei')::date;
  m text := left(regexp_replace(coalesce(p_message, ''), '[[:cntrl:]]+', ' ', 'g'), 160);
begin
  if p_path is null or p_path !~ '^/[a-z0-9/:_-]{0,48}$' or p_kind is null or p_kind !~ '^[a-z]{1,16}$' or m = '' then
    return;
  end if;
  if not exists (select 1 from site_errors where day = d and path = p_path and kind = p_kind and message = m)
     and (select count(*) from site_errors where day = d) >= 100 then
    return;
  end if;
  insert into site_errors (day, path, kind, message, n) values (d, p_path, p_kind, m, 1)
  on conflict (day, path, kind, message) do update set n = site_errors.n + 1 where site_errors.n < 100000;
  delete from site_errors where day < d - 400;
end $$;
revoke execute on function track_error(text, text, text) from public;
grant execute on function track_error(text, text, text) to anon, authenticated;

-- what the console shows (v 2 adds hours, errors, game_days and quality to the views of 2026-12-12_page_views).
-- Counts and dates only; the same key as site_health(); a wrong key is refused.
create or replace function site_views(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  d date := (now() at time zone 'Asia/Taipei')::date;
  out jsonb;
  part jsonb;
begin
  if p_token is null or not exists (
    select 1 from hub_tokens where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  ) then
    raise exception '權杖不對' using errcode = '42501';
  end if;
  out := jsonb_build_object(
    'v', 2,
    'today', d,
    'days', (select coalesce(jsonb_agg(jsonb_build_array(day, total) order by day), '[]'::jsonb) from (
      select day, sum(views)::bigint as total from page_views where day > d - 30 group by day) t),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'd7', d7, 'd30', d30) order by d30 desc, path), '[]'::jsonb) from (
      select path,
             sum(views) filter (where day > d - 7)::bigint as d7,
             sum(views)::bigint as d30
      from page_views where day > d - 30 group by path) t),
    -- [day of week 0 = Sunday, hour, views] over the last 28 days (four of each weekday)
    'hours', (select coalesce(jsonb_agg(jsonb_build_array(dow, hour, total) order by dow, hour), '[]'::jsonb) from (
      select extract(dow from day)::int as dow, hour, sum(views)::bigint as total
      from view_hours where day > d - 28 group by 1, 2) t),
    'error_days', (select coalesce(jsonb_agg(jsonb_build_array(day, total) order by day), '[]'::jsonb) from (
      select day, sum(n)::bigint as total from site_errors where day > d - 30 group by day) t),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'kind', kind, 'message', message, 'n', total, 'last', last) order by total desc, last desc), '[]'::jsonb) from (
      select path, kind, message, sum(n)::bigint as total, max(day) as last
      from site_errors where day > d - 30 group by path, kind, message order by total desc limit 20) t)
  );
  -- each part on its own: an older database still answers with the rest
  begin
    execute $q$select coalesce(jsonb_agg(distinct date order by date), '[]'::jsonb) from games
      where status is null and id not like 'PRACTICE-%' and date > $1 - 30 and date <= $1$q$ into part using d;
    out := out || jsonb_build_object('game_days', part);
  exception when others then null;
  end;
  begin
    -- how complete the records of the last 90 days' games are (practice left out)
    execute $q$
      with g as (select id, winning_pitcher, losing_pitcher from games
                 where status is null and id not like 'PRACTICE-%' and date > $1 - 90 and date <= $1),
      pa as (
        select result, loc, traj, quality, pitches, pitch_speeds from batting_pa where game_id in (select id from g)
        union all
        select result, loc, traj, quality, pitches, pitch_speeds from pitching_pa where game_id in (select id from g)
      ),
      bip as (select * from pa where coalesce(result, '') <> '' and result not in
              ('三振', '保送', '故四', '觸身', '妨礙', '其他出局', '突破僵局', '未面對打者', '未完成打席'))
      select jsonb_build_object(
        'games', (select count(*) from g),
        'decided', (select count(*) from g where coalesce(winning_pitcher, '') <> '' or coalesce(losing_pitcher, '') <> ''),
        'bip', (select count(*) from bip),
        'bip_ball', (select count(*) from bip where loc is not null and traj in ('G', 'F', 'L', 'P', 'B')),
        'bip_quality', (select count(*) from bip where coalesce(quality, '') <> ''),
        'pitches', (select coalesce(sum(cardinality(pitches)), 0) from pa),
        'speeds', (select coalesce(sum((select count(*) from unnest(pitch_speeds) s where s is not null)), 0) from pa))$q$
      into part using d;
    out := out || jsonb_build_object('quality', part);
  exception when others then null;
  end;
  return out;
end $$;
revoke execute on function site_views(text) from public;
grant execute on function site_views(text) to anon, authenticated;

-- every migration this file already holds: a database made (or brought up to date) by running schema.sql has them all.
-- A new migration adds its own line here and writes its name itself (src/test/schemaManifest.test.ts checks both).
insert into schema_migrations (id) values
  ('2026-09-10_record_drafts'),
  ('2026-09-11_editors'),
  ('2026-09-12_albums_schedule'),
  ('2026-09-26_rosters'),
  ('2026-10-07_play_events'),
  ('2026-10-08_security'),
  ('2026-10-09_baserunning_outs'),
  ('2026-10-10_quick_login'),
  ('2026-10-11_quick_login_forever'),
  ('2026-10-12_quick_login_fix'),
  ('2026-10-13_save_games'),
  ('2026-10-14_record_fields'),
  ('2026-10-15_opp_runner'),
  ('2026-10-16_opp_bats'),
  ('2026-10-18_prior_pitchers'),
  ('2026-11-05_roles'),
  ('2026-11-12_coach_role'),
  ('2026-11-23_pitch_speeds'),
  ('2026-12-05_album_editors'),
  ('2026-12-05_player_photos'),
  ('2026-12-11_push'),
  ('2026-12-11_site_health'),
  ('2026-12-12_page_views'),
  ('2026-12-12_insights')
on conflict (id) do nothing;

notify pgrst, 'reload schema';
