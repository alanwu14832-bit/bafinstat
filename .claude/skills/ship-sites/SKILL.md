---
name: ship-sites
description: Ship a finished change to the team stats sites (系隊 bafinstat, 校隊 NTUBAstat, 霸龍 aloongstat) — check each site carries the port, run tests/build/permission test, update the notes, push each claude/ branch, watch the auto-deploys, check the live sites, and hand the maintainer a checklist of what only they can do (Supabase migrations, pages behind a login). Use when the user says /ship-sites, 上線, 推上去, 三站上線, or a change is done and ready to go out.
---

# /ship-sites — 三站上線流程

The change is already written (in one site or all). This takes it out the door the same way every time.
Talk to the user in Traditional Chinese, plainly; they are not a developer. Arguments, if any, name the
sites (`系隊`, `校隊`, `霸龍`, or the folder names) or say `先給我看` (stop after step 5 and wait).

Helpers beside this file (run from anywhere; `SHIP_ROOT` defaults to `/home/user`):
- `check.sh [site…]` — tsc, vitest, build, and the database permission test when `supabase/` changed. Ends `CHECKDONE`; any `FAIL` line means stop. Takes 10–20 min for three sites: run it in the background.
- `watch.sh [site…]` — after the push: waits for each site's 「測試通過就自動上線」 run on the pushed commit, checks `main` holds it, the host's own check (Vercel / Cloudflare Workers Builds) and that the live address answers. Ends `WATCHDONE`.

| folder | repo | site | live |
|---|---|---|---|
| bafinstat | alanwu14832-bit/bafinstat | 系隊 | https://bafinstat.vercel.app |
| ntubastat | alanwu14832-bit/NTUBAstat | 校隊 | https://ntubtstat.mbaw.workers.dev |
| aloongstat | alanwu14832-bit/aloongstat | 霸龍 | https://aloongstat.mbaw.workers.dev |

## 1. Which sites

Default: all three. Fewer only when the user said so, or the feature is one the notes keep to some sites:
POTG 海報模板 and 先發陣容 IG 貼文 are 系隊 only; 帳號對應球員 is 校隊＋霸龍 only. Check each repo's CLAUDE.md
for any newer rule of that kind. Say the list in one line before going on.

## 2. Every site is in the session and on its branch

For a site missing under `/home/user`: `add_repo` (access `push`), clone into `/home/user/<folder>`,
`register_repo_root`, `npm ci` in `web/`. Each repo works on the `claude/…` branch the session instructions
name for it (create it if needed; never `main`). `git fetch origin` and merge its branch / `main` if behind.

## 3. The port is complete

The shared code is `web/src`; team-specific parts are `web/src/config/teamDefaults.ts`, docs, hosting and workflows.
For each file changed in the first site (`git diff --name-only origin/main`), compare it with the same file in
the others (`diff`). Differences that are only the team's own (colours, name, innings, 對應球員 code, 霸龍's
IdleBoard, the 系隊-only templates) are fine; anything else is a missed port — port it now.
A new database change needs, in **each** site: `supabase/migrations/<date>_<what>.sql` (idempotent, ends with
`notify pgrst, 'reload schema';`), the same in `schema.sql`, the file in `supabase/tests/run.sh`, checks in
`supabase/tests/permissions.sql`, and a column grant for any new `editors` column. The site must keep working
before the migration is run.

## 4. Tests

Run `check.sh <sites>` in the background and wait for `CHECKDONE`. On `FAIL`: fix, run that site again. A test
that times out once under load and passes alone is load, not a bug — rerun it alone to be sure. Never skip,
delete or loosen a test to get green.
In bafinstat, when the change touches recording, stats, /live, the game editor, import/export or
`tools/build_workbook.py`, also run the matching `tools/gamesim/` scripts (README there; local build +
`vite preview`), and `record/sim.test.ts` must stay green.
Changed the look? Screenshot the changed page at 1280 and 390 px (light and dark) and look at it before pushing.

## 5. Notes and the summary

Each site's CLAUDE.md gets its note (what, the date, the user's words where they decided it, the files), and
`docs/` where users or the maintainer need it (系隊: MAINTENANCE / USER_GUIDE; others: USER_GUIDE / HANDOVER).
Then tell the user, short: what ships, to which sites, test results per site, any database step.
If they said `先給我看`, stop here and wait.

## 6. Push

Commit in each repo (message in English or Chinese, what and why; end with the attribution lines the session
reminder gives; no model name anywhere). `git push -u origin <branch>`, retrying network errors up to 4 times.
Rejected because the remote has commits you lack: `git fetch origin <branch> && git merge --no-edit FETCH_HEAD`,
push again, and say so. Never force-push, never merge a PR into `main` by hand (that skips the tests and the
網站版本 archive) — the workflow merges.

## 7. Watch the deploys

Run `watch.sh <sites>` in the background, wait for `WATCHDONE`. A failed run: read its log
(`gh api repos/<repo>/actions/runs/<id>/jobs`), fix, push again. Then open the changed public pages on the
live sites (Playwright, 390 and 1280 px) to see the change is really there.

## 8. Report — and what only the user can do

One short message in Traditional Chinese:
- a line per site: 已上線 / 失敗（原因）, with the commit;
- **資料庫**: if a migration shipped, the exact steps, once per site that has it: 打開該站的 Supabase 專案 → 左邊 SQL Editor → New query → 貼上 `supabase/migrations/<file>`（給檔名與它在 GitHub 的連結）→ Run，三站各一次; until then the site works and warns;
- **要你登入看的頁面**: you cannot sign in to the live sites, so for each changed page that needs an account
  (球員 level and up, 紀錄比賽, 修改資料, 帳號管理, 資料匯入, 網站版本 …) list the address, the role to sign in
  as, and the exact thing to look for (「勾選『可編輯相簿』後下方出現綠色提示」) — never claim those were checked;
- anything left undone and why.
Then remind them a long conversation is best continued in a new one, with a 前情摘要 they can paste.
