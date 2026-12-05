#!/bin/bash
# after the push: wait for each site's 測試通過就自動上線 run on the pushed commit, then check main holds it
# and the live address answers. usage: watch.sh [site ...]. Ends with WATCHDONE.
. "$(dirname "$0")/sites.sh"
declare -A SHA RESULT
for r in "${SITES[@]}"; do SHA[$r]=$(git -C "$ROOT/$r" rev-parse HEAD); done
for i in $(seq 1 120); do                       # up to an hour
  left=0
  for r in "${SITES[@]}"; do
    [ -n "${RESULT[$r]}" ] && continue
    runs=$(gh api "repos/$(site_repo $r)/actions/runs?head_sha=${SHA[$r]}" \
      --jq '.workflow_runs[] | "\(.name)|\(.status)|\(.conclusion)"' 2>/dev/null)
    if [ -n "$runs" ] && ! echo "$runs" | grep -qE "\|(in_progress|queued|waiting|pending|requested)\|"; then
      RESULT[$r]=$(echo "$runs" | tr '\n' ' ')
    else left=1; fi
  done
  [ $left = 0 ] && break
  sleep 30
done
for r in "${SITES[@]}"; do
  repo=$(site_repo $r); url=$(site_url $r)
  echo "=== $r ($(site_name $r)) ${SHA[$r]:0:7}"
  echo "workflow: ${RESULT[$r]:-still running after an hour}"
  echo "${RESULT[$r]}" | grep -q "|failure\||cancelled" && echo "FAIL $r workflow (open: https://github.com/$repo/actions)"
  st=$(gh api "repos/$repo/compare/main...${SHA[$r]}" --jq .status 2>/dev/null)
  case $st in identical|behind) echo "main: has it";; *) echo "FAIL $r main does not hold ${SHA[$r]:0:7} yet ($st)";; esac
  main=$(gh api "repos/$repo/commits/main" --jq .sha 2>/dev/null)
  gh api "repos/$repo/commits/$main/check-runs" --jq '.check_runs[] | "check: \(.name) \(.status) \(.conclusion)"' 2>/dev/null | head -5
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$url/")
  [ "$code" = 200 ] && echo "live: $url answers 200" || echo "FAIL $r live $url answered $code"
done
echo WATCHDONE
