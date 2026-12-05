#!/bin/bash
# tsc, vitest, build and (when the database changed) the permission test, one site at a time.
# usage: check.sh [site ...]   (default: all three). Ends with CHECKDONE; any line starting FAIL means stop.
. "$(dirname "$0")/sites.sh"
for r in "${SITES[@]}"; do
  d=$ROOT/$r; [ -d "$d/web" ] || { echo "FAIL $r: $d/web not found (clone it first)"; continue; }
  cd "$d/web"
  [ -d node_modules ] || npm ci --silent >/dev/null 2>&1
  echo "=== $r tsc";   out=$(npx tsc -b --noEmit 2>&1); [ -z "$out" ] && echo ok || { echo "FAIL $r tsc"; echo "$out" | head -15; }
  echo "=== $r vitest"
  # few workers and a roomy timeout: a loaded machine times tests out, which is not a product bug
  out=$(npx vitest run --maxWorkers=2 --testTimeout=60000 --hookTimeout=60000 2>&1)
  echo "$out" | grep -E "Test Files|Tests " | tail -2
  echo "$out" | grep -qE "Test Files .*failed|Tests .*failed" && { echo "FAIL $r vitest"; echo "$out" | grep -E "×|FAIL" | head -20; }
  echo "=== $r build"
  out=$(env -u VITE_SUPABASE_URL -u VITE_SUPABASE_ANON_KEY SKIP_ARCHIVE=1 npm run build 2>&1) && echo ok || { echo "FAIL $r build"; echo "$out" | tail -15; }
  cd "$d"
  git fetch -q origin main 2>/dev/null
  base=$(git merge-base HEAD origin/main 2>/dev/null || echo HEAD~1)
  if git diff --name-only "$base" -- supabase | grep -q . || git status --porcelain supabase | grep -q .; then
    echo "=== $r database permission test"
    pg_isready -q 2>/dev/null || { sudo service postgresql start >/dev/null 2>&1; sleep 3; }
    out=$(DB=perm_$r PSQL="sudo -u postgres psql" supabase/tests/run.sh 2>&1) && echo ok || { echo "FAIL $r permissions"; echo "$out" | tail -15; }
  fi
done
echo CHECKDONE
