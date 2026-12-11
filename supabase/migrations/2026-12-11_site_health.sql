-- 2026-12-11 總控台的健康回報 (the maintainer's private control console reads each site's database every few minutes)
-- Run once in Supabase → SQL Editor. Then, in the same editor, run the one line the console gives you:
--   select hub_set_token('…');
-- Nothing here changes the site's own data or who may read or write it.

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

insert into schema_migrations (id) values ('2026-12-11_site_health') on conflict (id) do nothing;

notify pgrst, 'reload schema';
