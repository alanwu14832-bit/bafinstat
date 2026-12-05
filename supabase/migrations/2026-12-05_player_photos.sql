-- 2026-12-05 球員卡照片: a background photo and a cut-out front photo per player, shown on the 球員 page's card.
-- Anyone may look at them (the bucket is public, like the site's other pictures); only 管理者 add, change or remove them.
-- Safe to run more than once.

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

notify pgrst, 'reload schema';
