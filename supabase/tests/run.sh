#!/usr/bin/env bash
# 資料庫權限測試: a fresh database, the Supabase stand-in, schema.sql twice (it must be safe to re-run), the latest
# migrations on top (they are re-run on live projects), then permissions.sql. Needs psql access to a Postgres 15+
# server as a superuser: PSQL="psql -h localhost -U postgres" supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL=${PSQL:-psql}
DB=${DB:-bafin_permissions_test}
$PSQL -q -d postgres -c 'set client_min_messages = warning' -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -q -d "$DB" -v ON_ERROR_STOP=1 -c 'set client_min_messages = error' -f - < "$1" > /dev/null; }
run tests/supabase_stub.sql
run schema.sql
run schema.sql
for f in migrations/2026-10-08_security.sql migrations/2026-10-10_quick_login.sql migrations/2026-10-12_quick_login_fix.sql migrations/2026-10-13_save_games.sql migrations/2026-10-14_record_fields.sql migrations/2026-10-15_opp_runner.sql migrations/2026-10-16_opp_bats.sql migrations/2026-10-18_prior_pitchers.sql migrations/2026-11-05_roles.sql migrations/2026-11-12_coach_role.sql migrations/2026-11-23_pitch_speeds.sql migrations/2026-12-05_player_photos.sql migrations/2026-12-05_album_editors.sql migrations/2026-12-11_push.sql migrations/2026-12-11_site_health.sql migrations/2026-12-12_page_views.sql migrations/2026-12-12_insights.sql; do run "$f"; done
out=$(mktemp)
status=0
$PSQL -q -d "$DB" -v ON_ERROR_STOP=1 -f - < tests/permissions.sql > "$out" 2>&1 || status=$?
grep -E 'ok - |FAILED|ERROR|passed|WARNING' "$out" | sed -E 's/^psql:[^ ]+ (NOTICE|WARNING|ERROR): +/\1 /' || true
# 2026-12-11_push.sql where another program already has a push_subscriptions table (2026-12-23): it stops with a message
# before it changes anything, and works once that table has the other name its message gives
taken() {
  local db="${DB}_taken" said kept
  $PSQL -q -d postgres -c 'set client_min_messages = warning' -c "drop database if exists $db" -c "create database $db"
  $PSQL -q -d "$db" -v ON_ERROR_STOP=1 -c 'set client_min_messages = error' -f - < tests/supabase_stub.sql > /dev/null
  $PSQL -q -d "$db" -v ON_ERROR_STOP=1 -c 'create table push_subscriptions (user_id uuid, endpoint text primary key, subscription jsonb)' \
    -c "insert into push_subscriptions (endpoint) values ('theirs')" -c 'grant select on push_subscriptions to anon'
  if said=$($PSQL -q -d "$db" -v ON_ERROR_STOP=1 -f - < migrations/2026-12-11_push.sql 2>&1); then echo 'FAILED - the push migration ran over another table of the same name'; return 1; fi
  grep -q '不是本站建的' <<< "$said" && grep -q 'rename to push_subscriptions_old' <<< "$said" || { echo "FAILED - the push migration stopped without saying why: $said"; return 1; }
  kept=$($PSQL -At -d "$db" -c "select has_table_privilege('anon', 'push_subscriptions', 'select') and to_regclass('push_log') is null and to_regprocedure('push_unsubscribe(text)') is null")
  [ "$kept" = t ] || { echo 'FAILED - the push migration changed something before it stopped'; return 1; }
  $PSQL -q -d "$db" -v ON_ERROR_STOP=1 -c 'alter table public.push_subscriptions rename to push_subscriptions_old'
  $PSQL -q -d "$db" -v ON_ERROR_STOP=1 -f - < migrations/2026-12-11_push.sql > /dev/null
  $PSQL -q -At -d "$db" -v ON_ERROR_STOP=1 -c 'set role anon' -c "select push_subscribe('https://fcm.googleapis.com/fcm/send/abc', repeat('A', 87), repeat('B', 22), array['score'])" > /dev/null
  kept=$($PSQL -At -d "$db" -c "select (select count(*) from push_subscriptions) || '/' || (select count(*) from push_subscriptions_old where endpoint = 'theirs')")
  [ "$kept" = 1/1 ] || { echo "FAILED - after the rename: $kept"; return 1; }
  $PSQL -q -d postgres -c "drop database $db"
  echo "ok - the push migration stops at another program's table, changes nothing, and runs once it is renamed"
}
taken || status=1
[ "$status" = 0 ] || echo "資料庫權限測試失敗（$out）"
exit "$status"
