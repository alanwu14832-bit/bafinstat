-- 2026-12-04 帳號對應球員。到 Supabase → SQL Editor 貼上執行一次（重複執行也安全；系隊、校隊、霸龍的 Supabase 專案各執行一次）。
--
-- 新增 editors.player：這個帳號是哪位球員（名字照球員名單寫）。管理者在「帳號管理」每個帳號的「對應球員」選；
-- 那個人登入後，「球員」頁一打開就是他自己的頁面。set_member_player() 只有管理者能用；my_player() 讓登入的人讀到
-- 自己的對應球員和備註（沒選對應球員時，網站用備註裡的名字或背號去找）。
-- 沒執行前網站照常運作：「對應球員」選單不出現，球員頁改用備註裡的名字或背號找人。

alter table editors add column if not exists player text;

create or replace function set_member_player(p_email text, p_player text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v text := nullif(left(trim(coalesce(p_player, '')), 60), '');
begin
  if not is_admin() then raise exception '只有管理者可以設定對應球員' using errcode = '42501'; end if;
  update editors set player = v where lower(email) = lower(trim(p_email));
  if not found then raise exception '名單上沒有這個 email' using errcode = 'P0002'; end if;
  return v;
end $$;

create or replace function my_player() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('player', player, 'note', note) from editors where user_id = auth.uid()
$$;

revoke all on function set_member_player(text, text) from public, anon;
revoke all on function my_player() from public, anon;
grant execute on function set_member_player(text, text) to authenticated;
grant execute on function my_player() to authenticated;

notify pgrst, 'reload schema';
