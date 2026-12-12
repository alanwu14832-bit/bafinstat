-- 2026-12-12 維護與數據 (the maintainer's ask 「先做系統維護者跟數據分析師」, read by the private console)
-- Run once in Supabase → SQL Editor, after 2026-12-12_page_views. Until it runs the site works as before.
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

insert into schema_migrations (id) values ('2026-12-12_insights') on conflict (id) do nothing;

notify pgrst, 'reload schema';
