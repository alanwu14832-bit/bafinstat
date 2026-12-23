-- 2026-12-11 比賽推播通知。到 Supabase → SQL Editor 貼上執行一次（重複執行也安全；系隊、校隊、霸龍的 Supabase 專案各執行一次）。
--
-- 球員、家長在「即時比分」按「比賽通知」→ 開啟後，這台手機（或電腦）會收到：比賽開打、每次得分、比賽結束。
-- push_subscriptions 存「哪些裝置要收通知」（瀏覽器給的推播地址和金鑰，不含任何人的名字或 email）；
-- 誰都能替自己的裝置開／關（push_subscribe / push_unsubscribe），但沒有人能直接讀這張表。
-- 只有紀錄員以上（is_editor()）能叫出要寄給誰（push_targets），由 Supabase 的 send-push 函式實際送出；
-- push_log 讓同一則通知（例如兩台裝置都在記同一場）只送一次。
-- 沒執行前網站照常運作：「比賽通知」會說還沒設定好。

-- 資料庫裡如果已經有一張同名、但不是本站建的表（沒有 p256dh 欄位），就停在這裡，什麼都不改：直接往下跑看起來會成功，
-- 但沒有人能開啟通知，還會收掉那張表原本的權限。
do $$
begin
  if to_regclass('public.push_subscriptions') is not null and not exists (
    select 1 from pg_attribute where attrelid = to_regclass('public.push_subscriptions') and attname = 'p256dh' and not attisdropped
  ) then
    raise exception '先停下來，什麼都還沒改：這個資料庫已經有一張 push_subscriptions 表，但不是本站建的。'
      using hint = '沒有別的程式在用它的話，先單獨執行這一行把它改名（資料都留著，之後也能改回來）：alter table public.push_subscriptions rename to push_subscriptions_old; 再重新執行整份檔案。';
  end if;
end $$;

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

notify pgrst, 'reload schema';
