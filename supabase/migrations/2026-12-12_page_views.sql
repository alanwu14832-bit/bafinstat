-- 2026-12-12 每一頁的瀏覽次數 (the maintainer's ask: 「細到每一頁，走各站自己記」, read by the private console)
-- Run once in Supabase → SQL Editor. Until it runs the site works as before and simply records nothing.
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

insert into schema_migrations (id) values ('2026-12-12_page_views') on conflict (id) do nothing;

notify pgrst, 'reload schema';
