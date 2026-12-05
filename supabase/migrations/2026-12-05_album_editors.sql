-- 2026-12-05 誰可以編輯相簿。到 Supabase → SQL Editor 貼上執行一次（重複執行也安全；系隊、校隊、霸龍的 Supabase 專案各執行一次）。
--
-- 新增 editors.albums：管理者在「帳號管理」替球員或教練的帳號打開「可編輯相簿」，那個人登入後就能在「相簿」頁新增、
-- 修改、刪除相簿和影片連結（比賽紀錄還是不能改）。紀錄員和管理者本來就能編輯相簿。
-- can_edit_albums() 決定誰能寫 albums；set_member_albums() 只有管理者能用。
-- 沒執行前網站照常運作：「可編輯相簿」開關不出現，相簿照舊只有紀錄員和管理者能編輯。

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
-- the site reads editors by named columns (column grants since 2026-10-08): add this one, or 帳號管理 cannot see it
grant select (albums) on editors to authenticated;

drop policy if exists "editors write" on albums;
drop policy if exists "album editors write" on albums;
create policy "album editors write" on albums for all to authenticated using (can_edit_albums()) with check (can_edit_albums());

notify pgrst, 'reload schema';
