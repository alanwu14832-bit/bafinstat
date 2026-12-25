# bafinstat — notes for Claude

NTU BaFiN 系隊's stats site (喝FIN就好BA): live pitch-by-pitch recording, live score, game logs, player and team stats.
The maintainer is not a developer: talk in Traditional Chinese, plainly, and say exactly what to click outside the code.

## Two sites, one change (the user's standing rule)
The same code also runs the 校隊 site, `alanwu14832-bit/ntubastat` (NTUBA, Cloudflare Workers, its own Supabase).
**Every feature, fix or layout change goes into both repos unless the user says only one.** Add the other repo to the
session, port the change (`web/src` is shared code; team-specific parts are `web/src/config/teamDefaults.ts`, docs,
hosting and workflows), run `npm test` in each `web/`, push each through its `claude/...` branch, and check both deploys.
A database change needs a migration in both repos, and the user must run it in both Supabase projects — say so.

## This repo
- `web/` — the site (Vite + React 19 + TypeScript + Tailwind 4 + zustand). `npm ci`, `npm test`, `npm run build` there.
- Deploys: pushing any `claude/**` branch runs `.github/workflows/auto-deploy.yml` (tests + build + the database permission
  test, then merge into `main` and save the 網站版本 copy) — push the session's branch and let it merge; do not merge a PR into
  `main` by hand (that skips the tests and the archive: 2026-11-26/27 went out that way, fixed 2026-11-27). Vercel serves
  `main` at bafinstat.vercel.app and builds `main` only (`web/vercel.json` `git.deploymentEnabled`): every deployment carries the saved versions and counts against the 10 GB Deployment Storage.
  That filled up on 2026-12-05 (about 136 MB a deployment, 83 in a month), so: 網站版本 keeps 10 here (`KEEP` in web/scripts/archive-index.mjs; the
  Cloudflare sites keep 30), and a push that does not touch `web/` neither builds on Vercel (`ignoreCommand`: no change since
  `VERCEL_GIT_PREVIOUS_SHA`, else `HEAD^1`) nor saves a version (the 保存這一版 step checks `HEAD^1`).
  A file under /assets/ that is not there is answered by `web/api/gone.js` (2026-12-23: 404, not to be kept): with the year-long rule for
  /assets/ on it, a browser kept the 404 and never asked again once the site went back to that version. The Cloudflare sites' worker does the same.
- `supabase/schema.sql` + `supabase/migrations/` — the database; the site keeps working (and warns) before a migration runs.
  `supabase/tests/run.sh` (also in auto-deploy) loads them into a plain Postgres and runs `permissions.sql`: add a check
  there for every new table, policy or function.
- `tools/build_workbook.py` builds `data/BAFIN_棒球數據總表.xlsx`, the Excel template the site hands out (run it as
  `OPENPYXL_LXML=False python3 tools/build_workbook.py` to keep the committed file's XML layout). Its 總表 formulas must
  give the site's numbers: `tools/gamesim/excel.mjs` checks that.
- 網站版本: `auto-deploy.yml` builds each live version as a read-only copy (VITE_ARCHIVE_ID, base /v/<id>/) into the
  `site-archive` branch (last 10); `web/scripts/archive.mjs` (postbuild) serves them at /v/<id>/; `public/boot.js` hands
  deep links into a copy over to it. Archived copies never sign in (config/archive.ts).
- `record/sim.test.ts` plays 150 random games through the recording model: keep it green when touching recording or the
  runner timeline. `tools/gamesim/` plays two scripted games through the real 紀錄比賽 screen (Playwright, local mode)
  and checks the box score against a hand-scored answer key: rerun it after changes to recording or stats. `edit1.mjs`
  (修改資料) and `excel.mjs` (匯出／匯入 round trips, 單場模板, and the LibreOffice-recalculated 總表 against the site's own
  numbers): rerun them after changes to the game editor, import/export, stats or `tools/build_workbook.py`.
- `web/src/data/broadcast.ts` is the text of /live and the game page's 文字轉播 tab (CPBL-style sentences, runner names from
  `record/timeline.ts`); `tools/gamesim/live.mjs` checks it in the browser (run it next to game1–3 after changes to /live).
- 隊內賽 (`web/src/data/intrasquad.ts`): stored once, from one side (`dayRoster.intra` holds the other side's name, lineup
  and subs; its batters/pitchers are named on the rows). The other side's view is made when the data is read
  (`withMirrors`, id + `~2`) and never saved; `Filters.intra` decides whether stats count them (default: not), and team
  records never do. `tools/gamesim/intra.mjs` records one through the real screen.
- 跑者出局 (2026-11-18): the runner pickers (修改資料 EndPicker, 紀錄比賽 DestRow) have one 壘死 for a runner put out (the batter's
  row: 出局) and a 「自己跑壘失誤」 tick beside it (`baserunningOuts`, shown as 跑壘失誤; the Excel column keeps the name 壘死).
  內滾／犧觸 plus a runner put out on that play becomes 野選 (FC_FROM in GameEditor and Record). Out codes stay on the runner's
  own row (scorebook style); `record/timeline.outsDuring` lets the editor list say which plate appearance he was put out in.
- 紀錄比賽 → 逐打席 → a row opens the full 修改資料 panel (`GameEditor` with `live`: no 插入／移動／刪除, no draft);
  `record/liveEdit.applyLiveEdit` puts the game back on the changed rows (finished halves keep 3 outs, the half being played
  gets its outs and runners again, a third out is refused). 好壞球分佈 is `components/charts/StrikeRatioCard` (share, sortable).
- 球速 (2026-11-23): `speeds` on a plate appearance, one per pitch (null = not measured; `data/speeds.ts`), stored as
  `pitch_speeds` (`2026-11-23_pitch_speeds.sql`). 紀錄比賽 asks with a number pad (`SpeedPad`) when `RecordState.speedOn`
  says so for the pitcher on the mound (us / opp); 修改資料 has a 球速 field; the pitch chips show them. Step 2: `speedSummary`
  (球員 → 投球 `SpeedCard`: 最快, 均速 of every measured pitch — no pitch types —, per inning, per game), the 文字轉播 (each
  pitch's km/h, 「最快」 on the summary line, 上一球 on /live) and Excel (球速 「132,,128」, the last input of 打席紀錄 / 投球紀錄).
- 限時動態 (2026-11-23, step 1 of the IG story cards: no AI yet): `data/storyCard.ts` works out a card (單場打擊／單場投球／本季打擊／
  本季投球; the numbers and the one editable sentence), `lib/storyImage.ts` draws it 1080 × 1920 with Instagram's top 250 / bottom
  340 px kept clear and an optional photo that never leaves the device, `components/ui/StoryDialog.tsx` (the 限動 button on 球員 and
  on a game page) shares or downloads it. A reader below 球員 level gets single games only (no season card or season line).
  Planned: step 2 a server-side Claude call for the sentence (key never in the site), step 3 里程碑 and 全隊賽後總結 cards.
- 限時動態編輯器 (2026-11-26, the user's ask: a small design desk): `StoryStyle` in lib/storyImage.ts — 版型 滿版照片／上照片下數據／純數據,
  a background photo (pan, zoom, 變暗, 模糊) and a front photo (`fg`: moved, sized, 白框, 陰影), the colours (主色／文字色／底色, `palettes()`),
  and each block of text (`LAYERS`: shown, size, colour, 字型, moved). drawStory returns the blocks' boxes (`hitTest`) so the preview
  picks and drags them; `guides` draws the picked frame only while editing (IG's covered bands were taken out at the user's ask:
  the layouts still keep their text inside SAFE_TOP / SAFE_BOTTOM). 圖層 (`style.order`, `moveLayer`): the front photos and the
  blocks are queued and drawn in the reader's order over the background, and `hitTest` picks by it. The look is kept on the device
  (`bafin.story.style.v1`, `readStyle` cleans it), the photos never. 自動去背 on the front photo (step 2, same day): `lib/cutout.ts`
  → module worker `lib/cutout.worker.ts` running IS-Net (MIT int8 build, Hugging Face pinned revision, ~44 MB, kept in Cache Storage
  `bafin-cutout-v1`; `refineAlpha` then drops the haze, scraps not touching the subject and fills small holes, so a bat in his hand
  stays; 手動修邊 `CutoutRefine` paints 擦掉／補回 on the kept mask and `cutWith` cuts again. BiRefNet was tried: its browser build is
  224 MB or WebGPU-only, so not used) on ONNX Runtime Web (`onnxruntime-web`, its WebAssembly from jsDelivr at the package.json version; never put
  the wasm or the model in public/: every Vercel deployment and archived version would carry them). `vite.config` worker format 'es'.
- POTG 海報模板 (2026-11-26, from the team's own PLAYER OF THE GAME posts; **this site only** — the user had them taken back out of the
  校隊's and 霸龍's sites): three more layouts in `StoryStyle` — 斜切海報 (darkened
  photo, a slanted concrete `wall()` on the right, the cut-out across the edge, Knewave title, the name in 王漢宗顏楷體), 直排姓名
  (blurred photo, pale panel, Playfair title, the name down the panel) and 左欄數據 (accent column with the title and `card.stats`
  stacked in Anton italic, the photo framed on the right, a name plate). Their blocks are `potg / pname / stats / logo` (`layersFor`);
  `titleLines` (「/」 breaks a custom title), `card.statLine` (batStats 「2-4 1HR 2B 3RBI」 / pitStats 「3.2 IP  3 K  0 BB  0 R」,
  rewordable), up to three front photos (`fgs`, 連續動作; `defaultFg` per layout keeps the feet above the name). The faces load only
  in the dialog (`lib/storyFonts.ts`). One face per script on a card (the user's rule): every word is set in one stack, `cardFace` —
  the card's Latin face, then its CJK face (`style.fonts`, '' = the layout's pair: 數據卡 Barlow + 黑體, 斜切 Knewave + 顏楷,
  直排 Playfair + Noto Serif TC, 左欄 Anton + 黑體); blocks have no face of their own. Where the brush face lacks a character on
  the card all the card's Chinese is set in Noto Serif TC (`drawsAll` compares drawn pixels). The brush Chinese is 王漢宗顏楷體
  (the face of the team's own posts, the user's pick): GPL v2, 13,970 characters, kept as `fonts/HanWangYanKai.woff2` (outside
  web/, so not in every Vercel deployment and archived version) and read from jsDelivr at one pinned commit (`YANKAI_URL`;
  CSP font-src has cdn.jsdelivr.net for it). A new font file means a new commit in that URL.
- 先發陣容 IG 貼文 (2026-11-26, from the team's own STARTING LINEUP posts; **this site only**, like the POTG templates): the 先發陣容
  page's 「IG 貼文」 opens `components/ui/LineupPostDialog.tsx` — `data/lineupPost.ts` (rows in batting order, P for a pitcher who
  bats, SP at the bottom under a DH; 「SUN, 10/18/2026 | 3:00 PM」 and 「@venue」 from the chosen game) and `lib/lineupImage.ts`
  (1080 × 1350: the concrete `wall`, Knewave title / team / positions / date, the names in 王漢宗顏楷體 — every Chinese word in
  Noto Serif TC when it lacks a character —, the player in the photo in red, their badge or a disc with their name, our mark).
  The photo has 自動去背 and 手動修邊 like the story editor; title, team line and colours are kept on the device (`bafin.lineuppost.v1`).
- 複選篩選 (2026-11-25): `Filters.tournament / position / opponent / result` are lists (none = every game; a game passes holding any of
  the values; different filters still narrow together). `components/ui/MultiSelect.tsx` (desktop: checkbox list in a portal, fixed
  widths so the one-row toolbar keeps fitting; the phone sheet: `MultiChips`); the address repeats the key (`?cup=A&cup=B`, old
  one-value / `all` links still read). 主客 and 隊內賽 stay single.
- 犧飛 (2026-11-25, a recorder's report): sending a runner home on a 外飛／界外飛 with fewer than two out turns the result into 犧飛
  (SF_FROM in Record and GameEditor, like FC_FROM's 野選); `data/audit` flags an old 外飛／界外飛 with an RBI as 待核對.
- 失誤只算一次 (2026-11-27 audit; all three sites): a 失誤 result is one error, its 落點's fielder's. 「這次失誤算給」
  (`components/ui/ErrorFielderPicker`, 紀錄比賽 and 修改資料) moves the 落點 to the fielder who erred instead of typing him as a
  second error (the 系隊's 11/13 game read 10 errors that way). 紀錄比賽 writes the result's own position out next to other errors
  (`withOwnListed`: the same count, read one way only); their 落點 fielder picked again for a 失誤進壘 on the play is that same error;
  `ourDoubledResult` makes an old row (落點 SS + 2B listed) 待核對, `theirDoubledResult` is only noted in 修改資料 (their list
  cannot say "twice on purpose"). A caught fly (外飛／內飛／界外飛) never puts the batter on a base (FLY_CAUGHT in Record, GameEditor).
- 紀錄規則檢查 (2026-12-13, the user's ask; all three sites): `thirdOutRule` blocks a run only when the third out is the batter
  before first base or a forced runner — a caught fly is the play's first out (`caughtFly`: 外飛／內飛／界外飛／犧飛, a 雙殺 on
  L／F／P), so a runner doubled off after it, or the batter who reached and was thrown out going on, is a timing play (warn).
  `resultProblems` (in planProblems): 雙殺 needs two outs on the play, no 犧飛／犧觸 with two out, a 犧飛 needs a run, a 犧觸 must
  move a runner up; 紀錄比賽 greys 雙殺／犧飛／犧觸 out with two out or the bases empty (`NOT_NOW`).
- 先點擊球、網站判斷結果 (2026-12-13, the user's ask: 「按完 IP 之後系統不會強迫我按打席結果，可以先按打者方向」; all three sites):
  after 擊進場內 the result chips are no longer the only way on — `BallFirst` (pages/Record.tsx) shows the `BattedBallPicker`,
  特殊狀況 (失誤上壘／界外接殺／場地規則: what the screen cannot see is the recorder's call, never guessed) and 打者到哪; that
  last tap runs `record/infer.inferResult` (pure: 落點, 軌跡, the batter's and the runners' ends, outs → a result with its
  reason, or `ask`: what is missing, shown in red over the chips). The plan opens with the result's own runners
  (`fromBall`), the header says 「自動判斷：…」 (`auto`), and while it does a runner's move picks the result again (`reInfer`
  in setDests, in place of FC_FROM / SF_FROM: 打者出局＋跑者出局 = 雙殺, 內野滾地＋打者上一壘＋跑者出局 = 野選, 接殺＋跑者得分
  = 犧飛, 觸擊＋推進 = 犧觸); a batter who reached and was then put out keeps his hit. Picking a chip by hand (`choose`) keeps
  the ball already picked and turns `auto` off — the old rules then stand. `src/record/infer.test.ts`,
  `src/test/ballFirst.test.tsx`, `tools/gamesim/ballfirst.mjs` (練習模式, 1280 and 390 px).
  修改資料 too (2026-12-14, the user's ask): a plate appearance whose last pitch is IP and has no result yet (a new or inserted
  one) shows the same `BallFirst` (now in record/widgets.tsx) over the result chips; `timeline.onBall` (GameEditor) runs
  `inferResult` on the outs and runners as the ball was hit and sets the result, the ball and the batter's end in one change;
  `auto` (tab + row + row count) makes a runner's EndPicker work the result out again in place of FC_FROM / SF_FROM, and a
  chip picked by hand ends it. A plate appearance that already has a result is as before. A half with no timeline (runners
  that do not add up, often right after an insert) works the result out from the row's own outs and bases (`onBallPlain`
  in PaEditor) and follows no runners. `src/test/editorBallFirst.test.tsx`.
- 看得清楚、按得到＋紀錄比賽球場好用 (2026-11-27, from an impeccable critique; all three sites): text-only colour tokens
  `--accent-text / --good-text / --warning-text / --critical-text` (styles/tokens.css, Tailwind `text-accent-text`…) for small text,
  the fills keep `--accent` etc.; `--accent-text` is the team's `accentText` (teamDefaults, VITE_TEAM_ACCENT_TEXT, written by
  `accentCss` next to the accent): the 系隊's #9a5f0c (5.2:1 on white), the other sites' own accent (it already passes); the dark
  scoreboard keeps the bright ones. Select/Input show the focus ring, Tabs draw it inside; a
  「跳到主要內容」 link (`.skip-link` → `main#main`); Card titles are h2; on touch Button md / Select / Input are 44 px and `.tap-44`
  (index.css) gives smaller controls a 44 px target. 紀錄比賽: PitchPad tiles are filled like the scoreboard's lights (`pitchTone`:
  壞球 BOARD.ball, the strikes BOARD.strike, 擊進場內 BOARD.bg; unavailable = dashed, unfilled), ResultChips tinted per group
  (`GROUP_HUE`; off = dashed), the batting side asked by a big 左打／右打 card (the small chips come back once picked), 必填 落點／軌跡
  a neutral tag and edge (送出 still waits), 結束半局 next to 結束比賽, the record buttons 44 px on touch.
- 一致與記得 (2026-11-27, package C of the same critique; all three sites): one minimum for every leader — 規定打席 (`qualRule`
  'college', data/qualify: PA ≥ 2.1 × games, IP ≥ 1 × games) on 打擊, 投球 and 總覽's 本季看點 (`qualifiedBatters` /
  `qualifiedPitchers` in data/stories); a rate nobody has reached yet reads 樣本還小 (a `Leader` with no names, not a link) and
  `LeaderStrip rule` says the minimum. 待核對 (game page, 比賽 list) shows for 紀錄員／管理者 only. A `PageHeader` description
  folds behind the ⓘ like a Card's. 球員 opens on the player this device looked at last (`bafin.players.last.v1`; a link wins
  and updates it), on 投球 for a pitcher (`primaryPos === 'P'`), and folds the 百分位 card and the splits under a small
  sample (10 打席 / 10 出局, less when the season is short: `batFloor` / `pitFloor`); a 換球員 chip. The game page's line score
  is compact on phones with the teams' marks. Game cards list the away team first. 總覽's runs-by-inning chart stops at the
  innings really played. `src/test/packageC.test.tsx`.
  This site and the 校隊's: the top bar's theme and 黑／宋 sit behind one 「外觀」 button (`layout/AppearanceMenu.tsx`), and
  即時比分 between games shows 最近一場 and 下一場 (since 2026-11-28 as the FINAL board, next entry).
- 即時比分改版 A＋D (2026-11-28, the user's pick from a canvas of proposals drawn after MLB Gameday, CPBL's and NPB's live
  text; all three sites): the board (A: score, bases, S/B/O, line score, 最新, the half card) no longer holds the matchup —
  it is the 本打席 card under the board (`atBat` in pages/Live.tsx: 打者／投手 with today's lines, every pitch with the count
  after it and its 球速 from `pitchList`, the runner plays between them, 壘上／下一棒), except in 大螢幕, which keeps the
  matchup on the board. Under the card one 文字轉播｜Box Score switch at every width; beside it on a wide screen 得分經過
  (scoring plays, the score after each) and 今日投手 (ours with 局／球數／失分／三振, theirs on the mound). The 文字轉播
  (`components/ui/Broadcast.tsx`, also the game page's tab): half-inning chips that jump to a half (on /live the rest of
  regulation dashed: `innings`), 全部／得分／安打 (`FeedItem.hit`), each plate appearance's pitches as chips with the count
  after each (`code` on the pitch list), 得分 +N / 安打 tags, a finished half's score on its header, and an opened plate
  appearance draws where the ball went (`components/ui/BattedBall.tsx`, from `ball` = 落點／軌跡／強度; no coordinates, no
  exit speed). Phones get B's score bar once the board has scrolled away (fixed under the top bar, an IntersectionObserver
  on the board; a tap goes back to it; the names only from 420 px). `src/test/liveRedesign.test.tsx`.
  Between games the board shows the last game as FINAL with its line score and 看這場的成績, the next game beside it.
  `tools/gamesim/live.mjs` reads the card's rows, opens the Box Score from the switch at 1400 too and checks the pinned bar.
- 計分板 E＋F (2026-11-28, the user's pick from a second canvas of three boards; all three sites): the face-off on top
  (`FaceTeam` in pages/Live.tsx: away | the inning, the bases and S/B/O | home — a column per team, larger from @2xl, and
  from a board 1500 px wide (大螢幕 on a wide screen) a row with the score nearest the middle; the side at bat reads 進攻中
  with a lit bar under its score), the outfield line score under it (`OutfieldLineScore` in components/ui/Scoreboard.tsx:
  a boxed cell per inning, the inning in play lit, R in the team colour, H E; narrow: the innings scroll and the mark and
  R H E stay (sticky); from @4xl the names show and the innings share the width). No LED dot texture (the user's call).
  The board keeps its own fonts (`var(--font-sans)`, figures in Barlow) whatever 宋 says; CountLights `inline` lays S/B/O
  side by side. `BOARD_ACCENT` is the team's `accentDark` 80% toward the board's ink (the light-mode navy read grey on the
  dark board). 大螢幕's 本打席 row shows no 暴／逸 mark (`BALL_PLAYS`, 2026-12-01: the ball is already a square; the
  本打席 card and the 文字轉播 still say who moved up). The FINAL board between games uses the same line score.
- 賽前近況 (2026-12-01, the user's ask for the coaches; laid out again the same day from a canvas of three, the user's pick
  「A＋C」 with our side first; all three sites): /pregame (`pages/Pregame.tsx`, `data/pregame.ts`) for one game, by default
  the next scheduled one. Top: the game, 交手紀錄 and runs by inning over the meetings (`byInning`), then 賽前重點
  (`pregamePoints`: sentences, ours first — 打線 vs the hand of their last starter, 手感, 投手 — then 開局, 守備; a line only
  when the numbers carry it). 我隊: 近況 as an OPS dot-and-line chart (本季 ring, 近 3／5／10 場 dot; 手感熱／冷 at an OPS gap
  of 0.150 with 10+ recent PA) with vs 左投／右投, and 投手可用度 as a 14-day timeline (`pitchTimeline`: pitches each day,
  the rest days pitchRest asks for). 對手: their lineup (last order, line against us, 左・中・右 chips) beside a field
  (`FieldChart`: five outfield slices, four infield, the mound; `FIELD_ZONES`, gaps go to their side) that shows the whole
  lineup or the batter picked in the table, with his every plate appearance; their pitchers (how our PAs ended: 安打／保送／
  三振／其他 bar; 好球率, 首球好球, 每打席球數). Only games played before it count, never 隊內賽; under 5 PA reads 樣本小.
  Who sees it: everyone here (`openPregame` on in teamDefaults); 教練以上 = `canCoach` (hooks/useAccess: coach, recorder, admin), `RequireCoach` in Gate.tsx (the
  site's own GateNotice with its own words), `coach` on the nav item. Like every level, the site's gate only: the rows are
  public. `src/test/pregame.test.tsx`.
- 數據呈現改版 (2026-12-02, the user's pick of 「照你的建議」 from a canvas of 3 × 5 pages; the 系隊 first, then all three sites the same day
  once the user had seen it): every stats page opens with its numbers and charts that each carry a reference line. **The site shows data,
  not prose** (the user, same day: 「網站只要呈現數據，不需要有太多敘述」): the head of each page is `components/ui/FindingTiles` — cards
  with the figure first, a name, a small ruler against the team's own number and one line of facts, written by `data/findings.ts`
  (both gone since 2026-12-24: the pages' openings say it; a card
  only when the sample and the gap carry it) — and a card with `to`
  **Only good news** on those cards and in 總覽's 本季看點 (the user, 2026-12-03: 「重點摘要的部分不要放不好的數據」): the best at
  something, a strength, a lead over the opponents (打擊 火力／選球 fewest K／左右投 the hand they hit better／紀律; 投球 王牌／三振／控球;
  守備 最穩 position／零失誤 fielder／雙殺／阻殺 at 30%+; 球員 a card only where he beats the team) — never the worst at something or a
  weakness; a number that is not good draws no card, and `teamStories` has no 連敗中 and no losing 近 5 場. (賽前近況's
  賽前重點 is a scouting report for the coaches and keeps its 手感冷 and the opponent's lines.)
  jumps to the section that shows it; its ruler is drawn only when it has something to compare with (the team's number as a
  dashed tick, named in the facts line). No sentences under charts either. The cards' text uses
  `.figure-body` (index.css: Barlow for figures, `--font-body` for Chinese, so 宋／黑 holds), never a fixed `--font-sans`.
  `PitchCountCard` picks the pitcher from a dropdown (`Select`), every pitcher who threw.
  Every 落點 chart is one field (the user's ask, same day): `components/charts/FieldSlices` (賽前近況's five outfield slices, four
  infield and 投捕, moved out of pages/Pregame.tsx) draws `SprayChart` too (落點 codes summed by `ZONE_OF` in data/pregame: gaps to
  their side, the catcher with the pitcher), one figure a slice, and a chart given the hits switches 全部／安打／出局 itself.
  The fields (FieldSlices and 守備's PositionFieldCard) are labelled in 英文簡寫 (LF LC CF RC RF 3B SS 2B 1B, P / C; the user's
  pick): `ZONE_AT.code`; the hover titles and the screen-reader labels keep the Chinese names.
  打擊's 圖表 opens with 全隊落點分佈 (`SprayFilterCard` on every batter's plate appearances, with 都看／左投／右投). 總覽: 本季重點, `GameDiffCard` (逐場得失分差, wins up /
  losses down), `VersusCard` (我隊和對手 on one scale), the cumulative diff kept. 打擊: 打線重點, four tiles with the opponents'
  number, `DotRankCard` (每個人的 OPS on one scale, team line dashed, blue under .650) and `RankGrid` (six small rankings). 投球: 投手群重點,
  `WorkloadCard` (誰投了多少, a segment a game), `DumbbellCard` (防禦率和 FIP), `PitchCountCard` (pick a pitcher, one column a game,
  the team's `pitchRest.dailyMax` dashed) and `AvailabilityCard` (誰可以投, from `restBoard`). 守備: 守備重點,
  `PositionFieldCard` (the field coloured by errors or chances, a click lists who played there and the games with an error;
  `data/fieldingView.positionStats`) and `ErrorsByGameCard` (both sides' errors, our unearned runs). 球員: 數據重點,
  `PaGridCard` (each game a column, each plate appearance a square, from `data/playerView`) and `SprayFilterCard` (落點 by 安打／出局
  and 左投／右投). The tables stay where they were (below the new cards) so the `#stats` links and `?sort=` keep working.
  Not drawn from the canvas: 失誤之後丟的分 by position (the data cannot say which error cost which run; the per-game
  unearned runs are shown instead). `src/test/dataViz.test.tsx`.
  Fewer words (2026-12-03, the user: 「減少頁面中 unnecessary wording」; all three sites): no how-to lines a reader can see
  by looking (點一張卡…, 新的在前；點一場看…, the idle /live paragraph); a long legend moves into the card's ⓘ (CountGrid / SplitsCard
  球數 legend, BattedBallTable footnote); empty states are one short line (還沒有記左右投的打席); 本季看點 lines carry the numbers only
  (「黃襄璟 31 打數 11 安」, the card already says what it ranks). New text: a number, a name, or an action — not an explanation.
  iPad check (2026-12-03, all three sites; 744 / 820 / 1024 portrait, 1180 / 1194 landscape): no page scrolls sideways and the
  紀錄比賽 screen fits; a `StatTile` note wraps to two lines (`line-clamp-2`) instead of 「…」, its `toLabel` (全隊排行) shows only
  when the tile is 13rem wide (`@container`), the scrolling charts (PitchCountCard, PaGridCard) use `ScrollX` for the edge fade,
  and 賽前近況's 守備參考 field is capped at 34rem.
  紀錄比賽 on a touch screen (an iPad either way up; 2026-12-03 landscape, 2026-12-04 portrait too, the user's asks) folds the sidebar to its icons while the
  page is open (`sidebarAuto` in store/ui, set by `useRecordAutoCollapse` in Sidebar.tsx; not saved, the saved choice is left alone;
  the toggle or Ctrl+B opens it again). Other pages and mouse screens keep the saved choice.
  The game page's 戰報摘要 is number cards too (2026-12-03, the user's ask): `FindingTiles` titled 本場重點 from `data/recap.ts`
  (each `RecapLine` has `name`, `figure` + `unit`, `facts`: 勝負轉折 「第 4 局上 / 2:1 取得領先」, 關鍵半局 「2 分」, 打擊代表 「3-4」,
  勝投／先發 「5.0 局」); a half-inning card opens its 逐球 (`onPick`), a player card his page (`href`), 待核對 is the `note` beside
  the title. `text` (the sentence) is kept only for the share text pasted into LINE.
  對手失誤 moved to 打擊 (2026-12-04, the user's pick; all three sites): 守備's 每場失誤 (`ErrorsByGameCard`) is our errors only — a
  column a game with its count, the season average dashed, our unearned runs as a red line over the bars on the same scale (2026-12-04, the user's ask: first a strip of its own, then one chart), a click picks a game and its card
  opens it (看這場). 打擊's 圖表 has 怎麼上壘的 (`components/charts/ReachCard`, `data/reach.ts`): 安打 / 保送・觸身 / 失誤上壘 (ROE)
  on one bar, 上壘率 and 算進失誤 ((H+BB+HBP+ROE) over OBP's denominator), 對手非自責分 (the runs we scored that rule 9.16
  makes unearned for them: `unearnedRunsScored` in data/intrasquad, our batting rows read as their pitching rows by
  `battingAsPitching` — also what mirrorGame uses — and played through record/earned with one pitcher, the team's errorless
  inning; a half the timeline cannot follow counts only a batter who reached on 失誤／妨礙 and scored) and who reached on an error.
  總覽's 我隊和對手 keeps its 每場失誤 row; recording, R/H/E, the 文字轉播 and Excel keep the opponent's errors as they were.
- 長時間軸 A＋B (2026-12-04, the user's pick 「做A, B」 after a 150-game simulation over five seasons; all three sites): A — once the
  played games (not scheduled, not 練習) cover two seasons, the filter starts on the latest one (`hooks/useSeasonDefault`, called in
  AppShell: `seasonFrom` in store/data, `resetFilters` and 重設 go back to it, the period counts as a filter only when it differs);
  全部 is `?from=all` in the address so a link keeps it; a range that is exactly one season reads as its name (`periodName` in
  data/seasons: 「2029 年」). B — `data/timeScale.ts` (`spansSeasons`, `pointDate` 'yyyy/mm/dd' across seasons, `trendWindow` 5 → 10,
  `seasonBreaks`, `seasonStarts`, `byMonth`, `bySeason`): across seasons GameDiffCard is 逐月得失分 (a column a month: net runs, the
  record, the season's name and a dashed divider where it starts; a click narrows to that month, `onMonth`), ErrorsByGameCard a
  column a month (errors and unearned runs a game; 只看這個月 ›), WorkloadCard a segment a season (`onSeason`), the trend lines
  (總覽 OPS, 投球 ERA／WHIP) a 10-game window, and the player's cumulative lines start again each season. LineChartCard `breaks`
  draws the dividers on an index x axis (dates can repeat; a string x would not draw). `src/test/timeScale.test.tsx`.
  落點 百分比 (2026-12-04, the user's pick 「D」 with a switch; all three sites): every `SprayChart` (總覽 打線落點, 打擊 全隊落點,
  球員 落點 / 被擊球落點) has a 「百分比」 switch under the field (`PctSwitch`, role switch): each slice as its share of the balls
  shown (`pctOf`: whole percent, <1 for a ball that rounds to 0; colours stay by count, the hover gives both), one setting for
  every chart, kept on the device (`sprayPct` in store/ui, `bafin.spray.pct.v1`). 賽前近況's field and 守備's 球場 keep counts.
  `src/test/sprayPct.test.tsx`.
- 帳號對應球員 (2026-12-04, opening 球員 on the signed-in player's own page, `editors.player` / `2026-12-04_member_player.sql`): **the 校隊's and
  霸龍's sites only** — built here too, then taken back out the next day at the user's word 「系隊不用這項功能」. Do not port it here.
- 球員卡照片 (2026-12-05, the user's ask, layout 「A 景深海報」 from a canvas of three; all three sites): per player a background photo
  and a cut-out front photo on the 球員 card. `player_photos` (player, bg, fg = paths, `look` jsonb) + the public Storage bucket
  `player-photos` (`2026-12-05_player_photos.sql`; anyone reads, `is_admin()` writes; the storage part is skipped where there is
  no storage schema, as in the permission test). `data/playerPhotos.ts` (`PhotoLook`, `cleanLook`, `encodePhoto` → WebP within
  1920 / 1400 px, `hasTransparency`: a cut-out PNG is used as it is), `hooks/usePlayerPhotos` (read once, `refreshPlayerPhotos`
  after a save; `missing` before the migration), `components/ui/PlayerPhotoDialog.tsx` (管理者 only, the 「照片」 button on the
  card: 自動去背 / 手動修邊 / 「用背景照片去背」, sliders, a 電腦／手機 preview; 儲存 uploads new files under fresh names and removes
  the replaced ones) and `PlayerPhotoPlanes` in PlayerArt.tsx (background, its dark, `.pcard-fade` into the card, the number,
  the player; from sm the photo fills the card's top block reaching past its 20px body inset, on a phone a 300px band; the
  entrance waits for the pictures (≤ 1.5 s), then background out of a blur, number up, player up, words in, with the Web
  Animations API; `--hp` parallax; still under reduced motion). The stories and the compare picker sit below the photo block.
  A renamed player keeps his photos (`pushRoster`). `src/test/playerPhotos.test.tsx`. The card holds three 看點, so a pitcher
  gets up to three of his top-3 places too (`playerStories`: 防禦率, WHIP, 三振, 三振率, 保送率, 被打擊率 among 規定局數, and 最快球速).
  The card's actions (照片／限動／成績卡／上一位／下一位) sit in its bottom-right corner beside 比較 (the user, same day).
  The background is placed by hand (`BgPhoto` in PlayerArt.tsx: cover × 放大, then 左右／上下 pick which part of the overflow shows;
  with `object-position` a wide photo on the wide card could not move sideways, the user's report), and the dialog says when one
  way has no room (「左右已經填滿，先放大才能移動」). It measures layout size (`clientWidth`), not the dialog's scaled-in size.
  Later the same day (the user's asks): the photos fill the whole card (滿版: the planes cover the top block and the bottom
  row, a dark wash `.pcard-scrim` instead of the fade into the card colour, the words set light by `.on-photo` in either
  theme; the roster panel keeps its own surface) and the front photo is no longer a hard cut-out but the player with a
  little of his own photo round him, fading out (`featherCut` in lib/cutout.ts, `featherAlpha` in cutoutMath: the mask
  grown and blurred, faded at the picture's edges; 暈開 slider while the mask is in hand, `look.fg.soft`), and 明亮
  (`look.fg.bright`, a CSS brightness) — a different moment of the same player, over the background photo.
  On a phone (the user's screenshot) the photo over the whole tall card showed only a thin strip of its middle, so there the
  sharp photo sits in the 300px band on top (`.pcard-bg-band`) over the same photo blurred and darker behind the rest of the
  card (`.pcard-bg-full`); 左右 then mostly serves phones. 比較 keeps 8rem so the action row wraps instead of overlapping it.
  The phone has its own front-photo position (`look.fg.px`, 10–90, default 50: centred; the user found 位置 did nothing in the
  手機 preview): the dialog's 位置 slider moves `px` in the 手機 preview and `x` in the 電腦 one (`--fg-px` / `--fg-x`).
  換球員 (2026-12-05, the user: 「球員的下拉式選單……很難弄」; all three sites): `components/ui/PlayerPicker.tsx` opens where the name is —
  a dropdown under it from 640 px (portal, fixed, follows scroll; the page scrolls up first when under 420 px is left below the name;
  the search takes the focus), a sheet from the bottom (85vh) on a phone (no autofocus, so no keyboard over the list). Search by name
  or the start of the jersey number (`matches`), 全部／投手／捕手／內野／外野 chips with counts (`inGroup`, second position counts too),
  ↑ ↓ Enter Esc; the sort toggle and 報名名單 tabs under the chips, 報名名單／編輯名單 at the bottom. Rows come from `pickerRows` in
  pages/Players.tsx. The panel keeps `id="roster-panel"`. `src/test/playerPicker.test.tsx`.
- 相簿 by 盃賽 + 誰可以編輯相簿 (2026-12-05, the user's ask; all three sites): the 相簿 page lists each year's albums in one group per
  盃賽 (`albumGroups` in data/albums: `${year}|g|${tournament}`, albums not tied to a game in 其他活動, a game's missing-photos
  placeholder in its own group), newest group first; each group's head is a button (name, 相簿／影片／還沒有 counts, the dates)
  that folds it; only the newest is open until this device opens or closes one (`bafin.photos.open.v1`), 全部展開／全部收合
  over them, and the album being edited keeps its group open. 管理者 tick 「可編輯相簿」 for a 球員／教練 account in 帳號管理
  (`editors.albums`, `2026-12-05_album_editors.sql`: `can_edit_albums()` = is_editor() or that tick, the albums write policy
  "album editors write", `set_member_albums` admins only, `grant select (albums)`); the store's `cloud.albumEditor` (read with
  `fetchCanEditAlbums` once the role is player / coach) and `canEditAlbums()` open the 相簿 page and the game page's 照片與影片
  to them. Before the migration the box is hidden and only recorders and admins edit albums. `src/test/albumGroups.test.tsx`.
- 用詞 (2026-12-06, a speak-human-tw check of the docs and the site's text, the user: 「都改」; all three sites): one word for one
  thing — 我隊 (not 我方／本隊), 紀錄 for the noun and the verb (紀錄員, 紀錄我隊投手球速), 還沒／還沒有 (not 尚未／尚無), 杯賽 (the Excel
  column's spelling; not 盃賽), 占 (not 佔), 點一下 (not 點擊), 沒辦法／不能／讀不出來 where 無法 reads stiff, 就好／就可以 (not 即可), a
  colon or a full stop instead of ——. No mainland wording and no stock phrases were found; keep it that way.
  Same day (the user: 「減少網站文字敘述」; all three sites): the ⓘ notes, page descriptions and empty states on the reader pages
  (總覽／打擊／投球／守備／球員／比賽／即時比分／賽前近況／投手休息表／相簿 and the chart cards) say only what cannot be seen by looking —
  a legend, a threshold, a formula, what is left out — with no 「點一下看…」 line and no restating of the title. The win-probability
  caveat (「描述這場發生了什麼，不代表預測能力」) stays: `winProb.test.tsx` asks for it. The screens people operate (紀錄比賽, 修改資料,
  先發陣容, 資料匯入, 帳號管理) and 使用指南 keep their instructions.
- 一件事一個地方＋鍵盤與第一眼 (2026-12-06, an unslop-anything review of 總覽 and 球員, the user: 「treat，Ask first 三項都做」; all three sites):
  總覽 has one row of highlights, 本季看點 in the opening (`highlights` in pages/Overview.tsx: `teamStories` without `last5` — the
  win/loss squares already say it — plus 得分最多的局 from `overviewFindings` when there is room); the 本季重點 `FindingTiles` is gone
  from 總覽 (the other pages keep theirs). The opening photo on a phone is `min(400px, 42svh)` tall. A `FindingTiles` tag is plain
  text, not a pill. `StatHint` shows the focus ring; on a `StatTile` that is a link the label is no tab stop of its own
  (`tab={false}`) and the link's keyboard focus opens the hint (`show`). The web fonts' stylesheet does not hold back the first
  paint (index.html `media="print" data-fonts`, set to `all` by public/boot.js once loaded: no inline handler, the CSP).
  `usePrefetchPages` (App.tsx) leaves the staff pages (`STAFF_PAGES`) to 紀錄員／管理者 and prefetches nothing for a reader with
  Save-Data on. `GameDiffCard` columns share the card's width and the band under the zero line is only as tall as the worst loss.
  A 球員 card with a photo keeps the 打者／投手／守備 chips under the three numbers. `PercentileBars` prints a code line only when it
  differs from the name. `TeamLogo` asks for `public/mark-s.png` (128 px) before the 512 px mark (a new mark needs a new small
  copy). 近況 writes ties (「4 勝 0 敗 1 和」). 總覽's two 完整數據 / 全部比賽 links name their section in the aria-label.
  From the fresh look at the result: the 連勝中 card on 總覽 says what the streak adds up to (「2 場 18 得・9 失」, written in
  pages/Overview.tsx; `teamStories` keeps its own sentence) since the squares and the 最近一場 pill already give the last game;
  the desktop sidebar's menu scrolls inside the sidebar (`min-h-0 overflow-y-auto`) — the 紀錄員／管理者 menu on a screen
  under ~830 px tall used to squash the brand and push 收合側邊欄 off the bottom.
  A chart is a keyboard stop (recharts' arrow-key layer): index.css keeps no ring for a tap (`:focus`) and draws one for the
  keyboard (`.recharts-surface:focus-visible`).
  球員 loads `RosterEditor` lazily (it reads Excel: data/rosterImport → xlsx, 160 KB gzipped, used to come with the page for
  every reader). Measured after (emulated 4G, 4× CPU, 系隊 總覽 on a phone): first paint did not move (3.9 s) — it waits for the
  entry bundle (index 211 KB + common 106 KB gzipped), not the fonts; splitting that is the next step if speed matters.
  Not done: DataTable's clickable rows are still `tr` + tabIndex (a real link needs an href from every caller).
  The visits are in the 系隊 repo's `.unslop-anything/visits/`.
- 第一眼變快 (2026-12-07, the user: 「拆主程式讓第一眼變快」; all three sites). Measured first on the live 系隊 總覽 as a slow phone
  (1.6 Mbps, 150 ms, 4× CPU): first paint 4.2 s, content 9.35 s. The entry bundle is mostly the framework (react-dom, framer-motion,
  the router), so the gain was not in cutting it up but in what waited for what: the app's file only started after boot.js and
  shared the line with the fonts' list (270 KB), the page then could not draw before recharts (`common`, 105 KB gzipped), and the
  tab icon (the 100 KB mark) and the prefetch of the other pages downloaded beside it. Now:
  (1) pages take their chart cards from `components/charts/lazy.tsx` (React.lazy; `ChartWait` holds the card's title and height
  meanwhile, so nothing jumps): recharts is in no stats page's own files. **A chart card on a page is imported from there**, never
  from `BarChartCard.tsx` … directly (the game page's `WinProbChart` still is).
  (2) `appFirst` (vite.config.ts) writes the built page with the app's script and stylesheet ahead of boot.js and a preconnect to
  Supabase. (3) `lib/contentShown.ts`: `<ContentShown>` (App.tsx, inside the pages' Suspense) calls `markContentShown` once the
  page's file and the data are in (the cloud answered, or this device has a copy); it fires the `bafin:content` window event and
  runs `whenContentShown` callbacks. Waiting for it: the web fonts' list (index.html `<meta name="bafin-fonts">`; public/boot.js
  asks for it at once when `bafin.fonts.at` says this device fetched it within 20 h, else on the event or 8 s after load — a
  first visit reads in the device's fonts until then), `usePrefetchPages` (2 s and an idle moment after content; 15 s at the
  latest) and the tab icon (`%TEAM_MARK_S%` = mark-s.png for the default mark). Also: `main` clips sideways overflow under md —
  總覽's 近期比賽 slides in from the side (`Reveal x`) and made the phone page scroll 12 px sideways. `src/test/firstView.test.tsx`.
  (4) 總覽's opening photo (the largest thing on the first screen; the 系隊 has one, 211 KB on a phone) starts with the app on
  the front page (`fetchHeroAhead` in config/hero.ts, called by main.tsx) instead of when SeasonHero has been drawn, and a photo
  that is already here is shown at once (`heroArrived`; the 700 ms fade-in is for one still on its way).
  Measured after on the live 系隊 總覽, same profile (five runs): first paint 2.3 s (was 4.2), largest paint 4.8 s (was 9.35;
  one run in five still read 6.9 s, when the photo landed after the page). Left as it is: the entry bundle itself (276 KB over
  the wire) and the game page's direct `WinProbChart` / `GameEditor`.
- 限動自己選數據 (2026-12-09, the user: 「限動那邊希望數據種類可以讓球員自己選」; all three sites): each card carries `pool` (every number it may
  show: `StoryPick` = key, label, value and a scorebook `code`) and `picks` (the keys shown, by default the site's big + small);
  `applyPicks(card, keys)` puts them in the order picked, three in large type and up to four (`PICK_MAX` 7) under them; the poster templates' `stats` / `statLine` follow the picks (安打-打數 first, a game's 0 left out).
  StoryDialog → 內容 → 「卡片上的數據」 chips, numbered in order, 還原; kept per kind of card on the device (`bafin.story.picks.v1`).
- 帳號管理排序 (2026-12-09, the user's ask; all three sites): a 「帳號排序」 dropdown over the list (`sortEditors` / `EDITOR_SORT_LABEL` in
  data/editors: 新增時間 either way — the default is oldest first, as the database returns it —, 身分 管理者 first, 備註 (empty last),
  Email, 狀態 (an expired code first, then waiting)), kept on the device (`bafin.accounts.sort.v1`). `src/data/editorSort.test.ts`.
- 限動編輯器補完整 第一批 (2026-12-09, the user: 「功能希望可以越完整越好」, then 「18 項全部做」; all three sites). **One shared copy now**:
  the 系隊's story code (lib/storyImage, storyFonts, storyAdjust, storyKit, storyExtras, data/storyCard, components/ui/StoryDialog
  and components/ui/story/*, their tests) is the same file in all three repos — copy it, do not port by hand. The poster templates
  and the brush face are `TEAM.storyPosters` (teamDefaults: 系隊 true, 校隊／霸龍 false: hidden, a stored poster look reads as 滿版,
  storyFonts skips 王漢宗顏楷體 so the other sites' CSP is never hit). New: 復原／重做 (`lib/storyKit` History over {style, view},
  a step once a change settles 450 ms or a drag ends; Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y outside text fields), 對齊 (`snapBox`: a
  dragged block snaps its edges / centre to the card's middle, the 72 px margins and, on 限動, IG's safe lines; a pink guide; Alt
  moves freely), the arrow keys nudge (Shift ×10), Delete takes an added thing off, two fingers size and turn (fingers map →
  `pinch`), Ctrl + scroll sizes (a native non-passive wheel listener, attached once the canvas mounts: `canvasEl`); 調色
  (`lib/storyAdjust`: 亮度／對比／飽和／色溫／褪色 on the pixels — no ctx.filter, older Safari — cached per photo and look,
  `FILTERS` 原圖／黑白／高對比／復古／暖色／冷色／淡雅／夜賽) for the background (`style.bgAdj`) and each front photo
  (`fg.adj`); the background turns 90° and mirrors (`view.rot` / `view.flip`, `viewSize` for panning), a front photo turns
  freely, mirrors and fades (`fg.rot` / `flip` / `opacity`); 沒有背景照片時的底 (`style.ground`: 跟著版型／純色／漸層／紋理 圓點
  斜線 方格 菱格 縫線, `paintGround`); 加字貼紙 (`lib/storyExtras`, `style.extras` ≤ 16, on the 圖層 list as `x:<id>`):
  文字方塊 (multi-line, 字級, 粗體, 對齊, 文字顏色／外框／底色塊, 陰影 — in the card's one font stack) and 貼紙 (隊徽, 比分牌,
  日期, 標章 MVP／勝投／… in 色塊／圓章／外框, drawn 棒球 星星 皇冠 閃電 火焰 愛心), each sized, turned, faded, 置中, 複製;
  尺寸 (`style.size`: 限動 9:16, 貼文 4:5, 正方形 1:1 — `sizeFrame`: the same 1080 × 1920 card seen through a window round the
  readable band, drawn with one transform; full-bleed parts cover the window); 輸出 PNG／JPG (`bafin.story.format.v1`) and
  複製圖片 (ClipboardItem with the blob's promise, so Safari allows it); 我的範本 (`bafin.story.looks.v1`, ≤ 20: save, 套用,
  rename, delete; 範本碼 `STORY1.` + base64url JSON to paste in LINE, read back through readStyle). Panels: 內容, 版面 (尺寸,
  版型, 配色, 底), 照片, 文字, 加字貼紙, 圖層, 範本. New things land in turn on open spots round the card (`SPOTS`).
  `src/lib/storyEditor.test.ts`, `src/test/storyDialog.test.tsx`.
- 限動編輯器補完整 第二批 (2026-12-09, the same ask; all three sites, the same shared files): 數據圖形 — `card.charts` (data/storyCard:
  `pa` 本場打席 chips from `paChip` (hit／HR／walk／K／on by error／out), `spray` 落點圖 by `ZONE_OF` slice, `innings` 逐局用球數,
  `strikes` 好壞球比例, `line` 逐局比分 from summarizeGame, away on top, an inning not batted null) drawn by `lib/storyGraphics`
  (`storyGraphic`, each centred at (0, 0) on a dark plate; `graphicsFor(card)` = the ones with records; `graphicSize` so a new chart
  starts centred and scaled to fit) as `graphic` extras; 一鍵全隊 (a game page's 「全隊每人一張」: the 全隊總結 and every player's
  card of the game — 單場打擊, else 單場投球 — in the card's look and picks, no front photos, zipped by `lib/zip` (store-only,
  CRC32, UTF-8 names; no package); 里程碑 (`milestones(src, name)`: over the career's games — not 隊內賽, not mirrored —, the
  highest mark passed in a game: 安打 1／10／25／50／75／100 then every 50, 全壘打 1／5／10 then every 5, 打點, 盜壘, 出賽 50／100,
  三振, 勝投, 救援; `milestoneCard` leads with 「生涯安打 100」, the career line under it, the milestone as the role and the
  faint `backdrop`); 全隊總結 (`teamCard`: 得分, 安打, 全壘打 or 投手三振, 勝投, 打擊之星 — most bases, walks, RBIs, runs —, the
  score as the backdrop; a game page only, no player picker). StoryKind gains 'milestone' (gid = the milestone's key) and 'team'.
  `src/lib/zip.test.ts`, the 第二批 block in `src/data/storyCard.test.ts`.
- IG 貼紙 (2026-12-13, the user's ask after Strava's story sharing: 「照這個方向做貼紙模式」; all three sites, shared files like the
  rest of the story code): Strava hands a transparent sticker to Instagram through the app-only story API; a web page cannot, so
  the sticker goes by the clipboard — pasted into an IG story it is a sticker that can be moved and sized over the reader's own
  photo or video. `lib/storySticker.ts` (`drawSticker`: 三個數字 `numbers` — the card's `big` —, 比分牌 `score` from
  `stickerScore` (result 「勝 8:5」 + title 「vs …」; game cards only), 一行成績 `line` (name + `statLine`, only as wide as its
  words); tones 深色底板／白字／深色字; transparent outside, always PNG) and `components/ui/story/StickerPanel.tsx` (StoryDialog's
  last tab 「IG 貼紙」: preview on a checkerboard, 複製貼紙／下載貼紙／分享貼紙, the four steps; the look kept in
  `bafin.story.sticker.v1`; the card's own 分享／下載 row is hidden on that tab). It follows the card's picks, accent and font
  stack. Checked in Chromium (transparent corners, the nine looks); the paste into Instagram was not tried on a real phone.
  `src/lib/storySticker.test.ts`.
- 邀請碼自動寄信 (2026-12-09, the user: 「信箱登入的驗證碼有辦法自動一鍵幫我寄出」, picked 「網站直接幫你寄，完全自動」; all three sites):
  the Edge Function `supabase/functions/send-invite/index.ts` (the same file in each repo; the maintainer deploys it from the
  Supabase dashboard's editor and sets the secrets `GMAIL_USER` / `GMAIL_APP_PASSWORD` — a Gmail app password, never in the site)
  sends the 邀請碼 letter (the same words as inviteMessage) by Gmail SMTP on port 465 (Supabase functions may not use 25 / 587).
  It calls `is_admin()` and reads `editors` with the caller's own token: only an admin, only to an email on the list that has not
  activated, ≤ 30 a call; answers no_mail_config / not_admin / mail_login (a wrong Gmail password, once) / per-email results.
  The site: `mailInvites` + `MAIL_OFF_TEXT` in data/supabase.ts (404 = not deployed), EditorsPanel's 「新增後自動寄邀請信」 tick
  (`bafin.accounts.mail.v1`, on by default), sent after 新增, 整批新增 (this batch only) and 重發邀請碼, 已寄出／寄送中／why per
  code and a 寄信 button to retry; 複製訊息 stays. Setup steps: docs (SUPABASE_SETUP.md here, SETUP.md on the Cloudflare sites).
  Tested here only with stand-ins for Supabase and Gmail (Deno could not be installed in the session).
- 比賽推播通知 (2026-12-11, the user's pick 「先做 A，三站都加推播」 after an App Store evaluation: a PWA with push, no store app;
  all three sites): a device turns notifications on from 即時比分's 「比賽通知」 (`components/ui/PushButton.tsx`: 開打／得分／終場
  ticks; on an iPhone in Safari it says to add the site to the home screen first — iOS 16.4+ gives push only there; hidden
  without Supabase and in saved versions). `lib/push.ts` registers `public/sw.js` (notifications and a tap's page only: no
  fetch handler, no cache — main.tsx still removes any other worker, keeps this one and calls `refreshPush`) and saves the
  subscription with `push_subscribe` (`2026-12-11_push.sql`: `push_subscriptions` nobody reads directly, any device adds or
  removes its own — push-service hosts only —; `push_targets` / `push_claim` / `push_drop` for `is_editor()`; `push_log` makes
  one key go out once). The recording page sends (`record/pushEvents`: `pushNews` after each sync — the first save of a new
  game is 開打, a higher score is 得分 with the RBI play's sentence; 結束比賽 sends `endMessage`; never a practice or a
  suspended game) through the Edge Function `supabase/functions/send-push/index.ts` (same file in each repo; Web Push
  encryption RFC 8291 and VAPID RFC 8292 on WebCrypto, no package; secrets `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`,
  made in the browser by 帳號管理's `PushKeysCard`; a score's Topic is its game, so a newer score replaces a waiting one).
  Checked with http_ece decrypting its output, a stand-in Supabase and push services, and Chromium (the worker shows a
  delivered push); a real phone was not tried (the session's Chromium has no push service).
  The migration stops before changing anything where a `push_subscriptions` that is not ours (no `p256dh` column) already stands —
  the 系隊's database holds one of unknown origin (found 2026-12-23, left alone) — and its message gives the line that renames
  it; run over it, the file would have looked fine, left notifications dead and taken that table's grants (`taken` in tests/run.sh).
- 總控台 (2026-12-11, the user: 「一站式監管的平台」, picked 「走 B，開新的私人 repo」; all three sites): the maintainer's private
  console (`alanwu14832-bit/stathq`, its own repo and notes) reads two things from each site, and nothing else here knows about it.
  (1) `/version.json`, written after every build by `web/scripts/version.mjs` (npm `postbuild`, after archive.mjs; never fails
  the build; a saved 網站版本 copy has none): the commit, when it was built, the Supabase address and publishable key (both in
  the site's JavaScript already) and `web/schema-manifest.json` — what each migration makes (tables, columns, functions) and the
  Edge Functions, written by `node web/scripts/schema-manifest.mjs` (**run it after adding a migration or a function**;
  `src/test/schemaManifest.test.ts` fails on a stale manifest). (2) `site_health(p_token)` (`2026-12-11_site_health.sql`): the
  database's own report — the migrations run, its tables / columns / functions, its size and counts of games, players, accounts
  by role, albums, push devices and stored photos; never a name, an email or a game's content. It answers only to the key whose
  SHA-256 is in `hub_tokens` (set from the SQL Editor with `select hub_set_token('…');`, the line the console shows once; both
  tables closed to the API). **Every new migration ends with its own line in the ledger**
  (`insert into schema_migrations (id) values ('<file name without .sql>') on conflict (id) do nothing;`) **and is added to the
  list at the end of `schema.sql`**: the same test asks for both. Older migrations are told from what they made, so one that
  makes nothing new cannot be seen missing.
- 每一頁的瀏覽次數 (2026-12-12, the user: 「細到每一頁，走各站自己記」; all three sites): `lib/pageViews.ts` — the shell
  (`usePageViews` in AppShell) adds one view of the page just opened through `track_view(p_path)`
  (`2026-12-12_page_views.sql`: `page_views` day (Taipei) × page, nobody reads it through the API; ≤ 200 pages a day, 400
  days kept). Only the address pattern is sent (`viewKey`: no query, a game or any id segment as `:id`), never who opened it;
  the first page waits for `whenContentShown`; nothing from a saved 網站版本 copy, the single-file build, tests, an automated
  browser (`navigator.webdriver`) or before the migration (the first "no such function" stops the tab). The console reads
  the totals with `site_views(p_token)` (the same key as site_health). A new page needs no change here; the console names
  pages in its own list. `src/lib/pageViews.test.ts`, the page-view block in `supabase/tests/permissions.sql`.
- 維護與數據 (2026-12-12, the user: 「先做系統維護者跟數據分析師」; all three sites; `2026-12-12_insights.sql`): `track_view` also
  counts the hour (`view_hours`, Taipei); `lib/siteErrors.ts` counts the site's own program errors through
  `track_error(p_path, p_kind, p_message)` (`site_errors`: day × page × error / promise / render × the message cut by
  `cleanMessage` — no links, emails or long numbers; ≤ 100 a day, 400 days; a lost connection, an extension or the
  ResizeObserver notice is `isNoise`): `watchErrors()` in main.tsx (window error, unhandledrejection) and
  `PageErrorBoundary.componentDidCatch`; same `canRecord()` as the page views, ≤ 20 a tab, the same error once a minute.
  `site_views()` v 2 adds `hours` (weekday × hour, 28 days), `error_days`, `errors` (top 20), `game_days` and `quality`
  (the last 90 days' games: batted balls with 落點＋軌跡, with 強度, pitches with a 球速, games with a 勝／敗投). Nobody reads
  the tables through the API. `src/lib/siteErrors.test.ts`, the 維護與數據 block in permissions.sql.
- 2026-11-25 (players' and recorders' asks): 打擊 page's 擊球強度 is a 強擊率 Hard Hit% bar chart (強 ÷ batted balls with a 強度);
  即時比分 shows 球速 (under each pitch of 本打席, the last one, the pitcher's 最快 today) lit 黃 125–134 / 紅 135+ (`speedTone` in
  data/speeds.ts; theme colours `speedClass` in the 文字轉播 and pitch chips); 修改資料 stays open after 儲存修改 (GameView remounts
  it from the saved game via `key`, at the same tab / plate appearance via `view`), and its 取消 reads 結束修改 when nothing is unsaved.
- 2026-11-25 (2): the game page's 逐球紀錄 rows open 修改資料 at that plate appearance for 紀錄員／管理者 (`openPa` in GameView; anyone
  else gets plain rows); the 紀錄比賽 setup form is kept on the device while it is filled in (`SetupSnap`, `bafin.record.setup.v1`, for
  that day, cleared on 開始紀錄) so a phone reloading the page brings it back; each page offers its own filters (`hooks/usePageFilters`:
  總覽／投球／比賽 no 守位, 打擊／守備／球員 all, other pages none) and a filter a page does not offer does not apply there (`useStats`).
- 未完成打席 (2026-11-25): its own panel in 修改資料 (`UnfinishedPanel` in PaEditor: who was up — 打者 on our side, 投手 on theirs —,
  every pitch inserted / changed / deleted / added (no ball in play), 球速, 備註); the runner's out stays on his own row.
- 每個打席換守備 (2026-11-26, the user's ask): 修改資料 → 我隊投球 → 逐打席, each of their plate appearances has a 守備陣容 section
  (`DefenseByInning` with `at={inning,row}`, passed to PaPanel as `defense`): the alignment as it stood for that one
  (`defenseTimeline(inning, half, row)`), and a change starts from it (a DEF sub with `row` = the rows before it in that half);
  the plate appearances before keep the old alignment, errors follow. Not in the live editor (紀錄比賽 has its own 換人).
- 2026-11-25 (3), the look (all three sites: this one, the 校隊's and `alanwu14832-bit/aloongstat`): a `Card`'s `subtitle` folds behind
  the ⓘ beside its title (`components/ui/InfoNote.tsx`; `noteOpen` opens it for a warning; printing shows every note); the stitches
  (`Stitches`) stay on page titles only; 選球紀律 lists batters by 打席 with the numbers on the bars; phones get 區塊快捷鈕 on 打擊, 投球, 守備 and
  球員 (`components/layout/SectionNav.tsx`, targets by id / `<Section>`), a fade on the right edge of a table that scrolls sideways
  (`components/ui/ScrollFade.tsx`, in `DataTable` and the hand-built tables) and dots under 本季看點 (`StoryRow`). 總覽 opens with the
  開場形象區 (`SeasonHero`: the team's name as the page's h1 over its real record; planes in `components/ui/HeroArt.tsx`, the team's own
  art, moved by `--hp` on scroll, still under reduced motion, no scroll cue). The team photo is `web/public/hero.jpg` (+ `hero-m.jpg`
  for phones; `heroPhoto*` in teamDefaults.ts, found at build time by vite.config.ts → `config/hero.ts`); without the file the drawn
  backdrop stands in. The design rules came from the scroll-craft plugin (.claude/settings.json).
- 2026-11-26, more of the look (all three sites): the 球員卡 has planes of its own (`components/ui/PlayerArt.tsx`: the team colour, the
  jersey number drawn huge and faint, the seams) moved by the same `--hp` as 總覽's opening (`hooks/useDepthScroll.ts`, shared by both);
  its three numbers roll when the player changes. 總覽 below the opening reads as stretches (`SummaryHead`: a larger head with a line of
  real numbers and more air above it: 打擊摘要, 投球與守備摘要, 球季走勢) that each arrive differently: the tiles count up when scrolled
  to (`StatTile count` → `RollingNumber onView`), the four charts wipe in from the left (`ChartFrame wipe`), 近期比賽 comes in from the
  side (`Reveal x`). All of it is still under reduced motion.
- Games are written by the `save_games()` RPC, one transaction per batch (`supabase/migrations/2026-10-13_save_games.sql`);
  `pushCloudDataset` queues saves per device and falls back to piecewise writes before that migration. The record page
  syncs every change (record_drafts each time, the game rows only when they changed). Before writing the rows it reads the
  game back (`fetchCloudGame`) and takes in what another device changed since its own last save (`record/outsideEdits`, a
  field-by-field three-way merge against the copy read right after that save; flow changes the live game cannot follow are
  left out and the recorder is told): a 球速 typed in 修改資料 on a second device mid-game used to be written over (2026-11-26).
- 備份補球員卡照片設定 (2026-12-13, the user: 「先補漏掉的球員照片設定」; all three sites): the daily backup (`.github/workflows/backup.yml`)
  also saves `player_photos` (which photo, where it sits). The photo files, accounts (`editors`), `audit_log` and the rest stay out:
  the repo is public, so its Actions artifacts can be downloaded; anything with an email goes to the private console instead.
- 更多字體 (2026-12-13, the user: 「我想把很多字體加進來，讓我以後有更多選擇」, of the 王漢宗 faces 「都加進來」; all three sites):
  `lib/fontCatalog.ts` lists every face a 限動 card may use (`CARD_FONTS`: id, label, group, family, `bold` = the weight its heavy
  text is set in, and `google` or `file`); the old ids (figure / sans / serif / brush / condensed, sans / serif / brush) keep their
  faces. Google faces: free (OFL); the Chinese ones (粗黑體 Chiron Hei HK, 文楷, 芫荽, 麥克筆, 粉圓, 圓體 Chiron GoRound, 宋體 Chiron Sung,
  古典明體) were checked against every player name on the three sites and draw all of them; the Japanese ones (粗黑標題, 鉛筆, 圓胖)
  miss a few. Simplified Chinese faces are left out (a third of the names missing). `sparse` faces are checked on each card
  (`cardFace`: any character missing sets the card's Chinese in the serif, as 顏楷 did). Loading: `loadCardFonts(ids, text)` asks
  only for the card's own characters (Google's Chinese faces come in slices; `drawsAll` remembers an answer only once those
  slices are in, `slicesReady`), 全隊每人一張 loads every card's characters first. The picker is `components/ui/story/FontPicker.tsx`
  (radio groups 中文字型 / 英文數字字型, a sample in each face: the player's name, 「HR 3-4 .333」; the Google samples come from one
  stylesheet, `linkPreviewFonts`). The 王漢宗 files (隸書, 勘亭流, 綜藝體; the backup's 魏碑 is the simplified one and draws 臺灣擊
  as 台湾击, so none) wait for a public font repo: `FONT_FILES` '' hides them; 顏楷 keeps `YANKAI_URL` and stays with the posters.

- 球員快看＋手機底部分頁 (2026-12-17, designs A＋C, the user's pick 「先做A/C」 from a canvas of three drawn with the
  ui-ux-pro-max plugin; all three sites; the look stays the site's own — the plugin's blue / Fira Code palette was not taken):
  A — a row (or a name on a chart) on 打擊／投球／守備 no longer leaves the page: `usePlayerPeek(tab)` + `<PlayerPeek>`
  (components/ui/PlayerPeek.tsx; the player open is `peek` in store/ui) show `data/peek.ts` `peekData` — three main numbers,
  four counts, his last 5 games (打擊: a square a plate appearance; 投球: 局／失分／三振 a game), 看完整球員頁, 上一位／下一位
  in the table's own order (`DataTable onOrder`, rows carry `data-row-key`). From 1280 px (`PEEK_DOCKED`) it is a panel fixed on
  the right, not modal: the shell gives it room (`xl:pr-[360px]` on main), the picked row is held where it was on the screen
  while the page settles (charts above re-measure a frame later), ↑ ↓ step and Esc closes while the focus is on the panel or
  a row, the table scrolls only inside itself (`scrollToHighlight="nearest"`). Below 1280 it is the site's `Sheet` (bottom
  sheet on a phone, a dialog on a tablet). The filter row's 重設 carries the count of filters in force (「↺ 2」).
  C — below md the site has bottom tabs (components/layout/BottomNav.tsx: 數據・球員・即時・比賽・更多 since the same day's reorder; 更多 opens the
  drawer, so the ☰ is hidden there; no tabs on 紀錄比賽 and print pages: `hasBottomNav`), frosted like the top bar and plain
  under `prefers-reduced-transparency`; `--bottom-nav` (tokens.css, set in index.css while `[data-bottom-nav]` is on the page)
  keeps the page's end and the toasts clear of it. On 總覽／打擊／投球／守備 the top bar shows `DataSwitch` (the four as
  links) instead of the page's name — not a second sticky row, so SectionNav's offsets stand. The stats tables' phone toggle
  gains 卡片 (`useTableView({ cards: true })`, `components/ui/StatCards.tsx`: place, name, sample, the 精簡 columns large,
  a bar of the sorted number with the team's as a dashed mark, a 排序 dropdown; tables that cannot be cards read the stored
  choice as 精簡). The 球員 card swipes sideways for the next / previous player (`hooks/useSwipeStep`: not from the left
  edge — that opens the menu —, not on a row that scrolls sideways) and shows 「3 / 23」 between the arrows.
  Not built: B (every chart against a reference line, 百分位 cell colours). `src/test/designAC.test.tsx`.
- 玻璃統一＋有意義的動態 (2026-12-17, the user: 「做玻璃統一和動態」, after an evaluation of Liquid Glass and motion; all three sites):
  玻璃 — one frosted material, index.css `.glass` (the page's ground at 88%, 76% until 2026-12-23, over blur(20px) saturate(160%), a thin light line on
  the top edge), for the bars that float over the page and nothing else: the top bar, the 區塊快捷鈕 row, the phone's bottom
  tabs, and 即時比分's pinned score bar as `.glass-dark` (the board's own dark through `--glass-bg`). Cards, tables, charts,
  the scoreboard and the recording screens stay solid. Without backdrop-filter the bars are nearly solid; under
  `prefers-reduced-transparency` they are plain. True refraction (an SVG filter in backdrop-filter) is Chromium-only — no
  iPhone browser draws it — so it was not built. **A new floating bar takes `.glass`, not its own blur.**
  動態 — three, each says where something goes: the bottom tabs' lit pill is one element that slides to the open tab
  (`layoutId="bottom-tab-pill"`); the 卡片 list moves each card to its new place on a new order (`motion.li layout="position"`,
  up to `MOVING_CARDS` 40); 球員快看 → 球員 goes through the browser's View Transition (`lib/viewTransition.ts`
  `withViewTransition(update, ready)`): the summary's name and number and the 球員 card's name and badge carry the same
  `view-transition-name` (`player-name`, `player-number`), so they travel and resize into place. The update waits (a timer,
  not an animation frame: frames are held back inside the callback) until `#p-card` is there, since the page is lazy;
  while a transition runs `viewTransitionActive()` makes PageTransition, Reveal and the photo card skip their own entrances
  (an ancestor still fading in when the browser hands the element back would dim it). No View Transitions, or reduced
  motion: the plain link. The panel also leaves from the height of the picked row and the next player's numbers come in
  from his side of the list (↑ ↓). `Button` passes `onClick` to its link form. Not built: the 球員 card as a carousel with
  the neighbours showing. `src/test/glassMotion.test.tsx`; checked in Chromium (the three transition groups run, 1440 and 390).
- 球員快看更完整＋底部分頁順序 (2026-12-17, the user after seeing A＋C live: 「右邊顯示出來的概覽資訊太少、太陽春。另外背景如果該球員
  有上傳圖片幫我直接用他的圖片」, 「順序由左到右我希望是數據、球員、即時、比賽、更多」; all three sites): the summary's head is his
  球員卡照片 where he has any (`usePlayerPhotos`: the background photo at the place the admin set, its dark, the cut-out player on
  the right, a wash, the words light by `.on-photo`; `header[data-photo]`), else the team colour with his number faint; the
  badge and the name carry the view-transition names. Under it (`data/peek.ts`): up to two 看點 (`playerStories`, good news
  only), 近 5 場 with the hits a game, 隊內百分位 of five rates (`percentileRows` on `teamPool`, the short `PctBar`; 打擊: 打擊率
  上壘率 長打率 三振率 保送率; 投球: ERA WHIP 被打擊率 K% BB%), 落點 / 被擊球落點 on `FieldSlices` with 對左投／對右投 OPS beside it
  when both hands have plate appearances, 守備: a line a position (場・次機會・失誤), and 累計 as eight counts (a catcher gets 阻殺
  被盜 阻殺率 捕逸). 看完整球員頁 and 上一位／下一位 are a sticky foot. The panel is 380 px (`xl:pr-[396px]` on main).
  The bottom tabs run 數據・球員・即時・比賽・更多 (`TABS` in BottomNav.tsx). `src/test/peekPhoto.test.tsx`.
- iPad 也是 App 版 (2026-12-17, the user: 「Ipad也要有APP版，像是手機」; all three sites): the shell is one of three states that
  never overlap, as Tailwind variants in index.css and one query in `components/layout/shell.ts` (`APP_SHELL`, `NO_SIDEBAR`,
  `noSidebar()`): `app:` — the phone's shell (bottom tabs, the full menu behind 更多, the 總覽｜打擊｜投球｜守備 switch in the top
  bar): below 768 px, **and a touch screen up to 1400 px either way up** (`pointer: coarse`; an iPad Pro 13" is 1376 px on its
  side) — no sidebar there; `mid:` — a mouse window 768–1023 px (the ☰, no tabs); `side:` — the sidebar (a mouse screen from
  1024 px, any screen over 1400). **Anything that follows the shell uses these, not md: / lg:** (Sidebar `hidden side:flex`,
  the drawer `side:hidden`, the grid `side:grid-cols-[…]`, BottomNav `hidden app:block`, the ☰ `hidden mid:inline-flex` with
  tabs and `inline-flex side:hidden` without — 紀錄比賽 on an iPad —, SectionNav and 即時比分's pinned score bar `side:hidden`).
  The page's bottom padding and the docked 球員快看 panel keep clear of the tabs at every width (`--bottom-nav`); on a tablet
  the five tabs stay together in the middle (640 px). Phone-only things (the 卡片／精簡 table views, below 768 px) are as
  they were. `src/test/appShellTablet.test.tsx`; checked in Chromium at 744, 820, 1180 and 1376 px touch and 900, 1180, 1440 mouse.
- 改進清單＋紀錄分頁 (2026-12-17, the user: 「1,2,3,5,6,7,8,9,10,11,13 可以照你說的改」 and 「APP版下面的應該要有「紀錄」給記錄員點」;
  all three sites; item 8, tablets with tabs, was already done by 「iPad 也是 App 版」; 4 Chinese card labels and 12 photo preload
  not picked): **the open 球員快看 is in the address** (`?peek=名字`, `PEEK_PARAM`; usePlayerPeek reads it): opening pushes a
  history entry, stepping replaces it, closing goes back over the entry this page pushed (or takes the parameter off when it
  came with the link) — so the back button closes it and a link opens it; the store's `peek` (the shell's room) follows what
  PlayerPeek shows, and a name with no data draws nothing (a link may come before the data). useLinkedSort keeps its table key
  when only `peek` changed, so the reader's sort stays. Below 1280 px and from 640 (`PEEK_SIDE`) the summary is a non-modal
  panel over the page's right side (it was a dialog in the middle); only from 1280 does the page make room, and then the
  tables show fewer columns (`usePeekNarrow`, a `NARROW` set per view, compactColumns). A phone's sheet swipes to the next /
  previous player (`useSwipeStep` on the sheet's box). Under 10 PA / 10 BF the summary shows no 隊內百分位, only `pctNote`
  (「樣本還小：4 打席，滿 10 打席才排」); a row under its own metric's minimum shows 樣本少 and no PR circle. The 卡片 view ends
  with a 球隊合計 card (`team-card`; 守備 builds its team line from the page's totals). Bottom tabs: 紀錄 (/record) for level
  ≥ 2, before 更多 (six then; the HIG's five is passed on purpose, the user's ask); a red dot on 即時 while `useLiveIds()` has a
  game (`data-live-dot`, aria 「即時（比賽進行中）」); a lock on a tab — and on DataSwitch's 打擊／投球／守備 — whose page asks for
  more than the reader has (the 校隊's and 霸龍's gated sites signed out; 數據 then opens 總覽); 數據 opens the stats page this
  device read last (`bafin.data.last.v1`); a tap on the open tab scrolls to the top. `src/test/listImprovements.test.tsx`.
- 全站檢查後的修正 (2026-12-23, the user: 「持續精進網頁內容、設計、功能、使用者介面」; all three sites; ten checks of the live sites as a fan, a player, a
  coach and a recorder on phones and iPads, each finding reproduced before it was fixed, next to outside research):
  紀錄比賽不掉資料 — **one device records a game at a time**: every sync reads the cloud's draft head first (`fetchDraftHead`, `state.device` =
  `bafin.device.v1`, the copy this device last saw in `bafin.record.seen.v1`; `record/oneDevice.ts`, `saveCloudDraft` answers 'moved'); when another
  device has gone on, this one stops and asks (`StaleCard`: 接續另一台的紀錄 / 用這台的進度取代雲端 …) and 結束比賽 checks the same way. A failed role
  read keeps the last known role (`bafin.role.v1`), and the hourly auth event no longer remounts the page (staySignedIn.test). 沒有網路 is said, saved
  on the device, retried when the line is back; the play being filled in is kept (`<draft key>.play`, matched on game + updatedAt); the screen stays on
  (`useKeepAwake`); a double tap on 左打／右打 is no pitch (0.45 s by the events' own `timeStamp`: tools/gamesim waits 0.5 s there); 送出 has a sticky bar
  of its own; 結束比賽 says 「勝投還沒選」 (saving stays allowed).
  A second look the same day (twenty more cases, `test/recordSync.test.tsx`, `test/twoDevices.test.tsx`): nothing is written on a check that got no
  answer (every cloud request gives up after 30 s, `ANSWER_MS`; `lib/errorText` says 沒有網路 in one way for every browser), a save that did not go
  through goes again by itself, `closing` keeps every other save out while 結束比賽 is written, two games of a day started apart get two numbers
  (`giveNumber`, 「這是另一場，兩場都留」; asked first when the other one is still being recorded). What this device knows of the cloud's rows is kept on it
  (`CloudRows`, `bafin.record.base.v1`: `known` = after its last save, `lost` = a save whose answer never came, which may have gone in all the same;
  `cameFrom` tells which of the two the cloud holds), so another device's fix is told from its own play, a 復原 after a lost answer too. A save belongs to
  the progress it began with (`round`: 結束比賽, 放棄, 接續 end it). Known limit: a fix saved in 修改資料 in the same split second as the recorder's own save
  can still be written over (that takes a version check inside `save_games`). 修改資料 saves over the game as it is **now**: `withNewer` (pages/GameView) reads it again and `data/editMerge.mergeNewer`
  joins the two (`data/rowMerge`: a three-way merge of the plate-appearance lists; what cannot be joined is asked), and adding, deleting or moving a plate
  appearance of a game still being recorded asks first (`mayReorder` in GameEditor). 即時比分 says how old it is past 5 minutes (`useMinutesSince`, `QUIET_MIN`) and stops blinking.
  第一次打開 — while the cloud's answer is on its way the pages wait (`hooks/useArrival`, `layout/PageData`) instead of drawing sample or empty numbers;
  a page's file that fails in the background never reloads the page (`lib/staleFiles`). Each page has its own title (`lib/pageTitle`), an open game is in the
  address (`?game=`) and counts as a view of `/games/:id`; a new page opens at its top (`useNewPageTop`; back keeps the place).
  LINE／社群預覽 — a shared game link shows the score: `web/share/preview.mjs` (pure, tested) behind Vercel's `web/api/share.js` (`vercel.json` rewrites
  crawlers only) here, behind `web/worker/index.js` (wrangler `main`) on the Cloudflare sites, where the worker also answers a missing hashed file with 404
  instead of the page (a deploy in progress used to be cached as a broken file for a year). A shared finished game carries `?s=10-4` (`scoreQuery`: LINE keeps
  a preview per address); GamePage takes it off again.
  Shell: `roomy:` (index.css: ≥ 1280 px, or a touch screen ≥ 1080 px) = room for a second column. `.glass` is 88% now (76% let text show through) and an open
  tab's word is ink. `--bars-top` (index.css) is what the pinned bars take: a new `scroll-mt-*` class needs its line beside it. Dark boards carry `data-board`
  (light focus ring). The light theme is `color-scheme: only light` (Safari 27.3 darkens pages by itself otherwise).
  比賽頁 — 文字轉播 is the second tab; on a phone only the score and the tabs stay pinned (`usePinned`), nothing under 480 px of height; `Tabs` fade at the right
  and bring the picked tab into view; 分享 is a Sheet with 傳到 LINE on touch; 失誤 names the position (`data/gameNotesDefense`: 「張三（2B）」); a win is the
  team's colour, a loss plain. 即時比分's line score follows the inning in play; coaches read the pitcher's rest warning there. 比賽通知 asks for the site's
  push key before it shows any step.
  One date for readers: `readerDate` 「2026/12/13（日）」 / `slashDate` 「2026/12/13」 (lib/dates); ISO stays in staff texts. Milestones and records say
  「有紀錄以來」, not 生涯 (the records start with this site); a rank needs three qualified players and is never the last place.
  投手休息: every "who can pitch" view counts both sides of a 隊內賽 (`armOutings`), though the numbers leave 隊內賽 out. 賽前近況 lists the roster's pitchers and
  everyone who threw this season, and leaves the opponent's half out before a first meeting. 先發陣容: 帶入上一場 (`record/lineup.lastStarters`), picking a
  batter already in the order swaps the two, holes are listed.
  表格 — a set of columns too wide for its box is measured before the paint (`useTableView({ fit, held })` in ui/jerseyColumn: put `box` on an element round
  the table, name what is in it in `fit`): 8 px narrower cells when that is enough (`snug`), else the page's `NARROW` set opens with 精簡｜完整 over it (kept in
  `bafin.tableView.wide`; a phone keeps its own). `DataTable all` = every column, so the one the table is sorted by is always drawn. A column's `hint` (a
  glossary key) says in the head's title what differs from the code (投球's 被安打, 被保送…). A filter with no game shows `ui/NoGames` (重設篩選), never tiles of
  zeros. Pictures go out through `lib/savePicture` (the share sheet on touch, a download elsewhere). Figures on a 百分位 circle take `prInk` (lib/fmt; the
  `--pr-ink-*` tokens, 4.4:1 or better in both themes). LOB% outside 0–100% is a dash, in the workbook too. 投球's fourth tile is 失分／自責分.
  `ComparePicker` keeps the picks until the sheet closes: a list built from the address loses one of two quick taps (navigation renders as a transition).
  限動 editor on a phone: the preview stays at the top, small (`story/useDockedPreview`), 分享／下載 at the bottom, 文字's controls above the fonts.
  Home screen: `public/icon-180.png` / `icon-512.png` (opaque) when a site has them, else the mark.
  Not loaded is not empty: `NoData again` offers 再試一次 when the cloud did not answer, `albumsFailed` (never read yet) keeps 相簿 from saying there are
  none, 即時比分 waits for a read made after the game ended (`cloud.read`, `readsStarted`) before it draws FINAL, and a game not
  played yet opens as `components/game/NotPlayed` (when, where, against whom), never as a box score of zeros. 保留比賽 is not 比賽進行中
  (`liveText`, `anyPlaying` in data/liveGames). A pitch belongs to the pitcher who threw it even when he was changed mid-count (`pitchesOf` in data/speeds).
  /v/<id>/… of a version no longer kept is handed over once (boot.js), not for ever.
  重的工具要用才載入: `lib/onDemand.tsx` — unlike React.lazy, a file that does not come leaves the page standing and offers 再試一次. **Pages take 修改資料,
  限動 and 球員照片 from `components/ui/lazy.tsx` and every chart, `WinProbChart` too, from `components/charts/lazy.tsx`** (紀錄比賽 imports GameEditor
  itself: it must open without a signal). A game's page brings 106 KB of files instead of 313, 比賽 112 instead of 319 (gzip, beside the entry bundle).
  `loadCloud` keeps the same `base` object when the rows are the same, so a page in view is not worked out again every time the tab comes back.
- 沒網路也打得開紀錄比賽 (2026-12-23, the user's pick; all three sites): **the devices of 紀錄員 and 管理者 keep a whole copy of the site**, readers none.
  `web/offline/build.ts` (vite plugin, after every build) lists the built files, gives them a version, writes `dist/sw-offline.js` (= `public/sw.js`, the
  notifications, + `offline/worker.js` with the list) and puts the version and the files 紀錄比賽 cannot open without into the page (`<meta name="bafin-copy">`).
  The worker stores its page last (a copy that has it is whole), answers a page with the server's when that comes within 2.5 s — a newer version only with
  those files in hand, 5 s in all —, else with the kept one, keeps the three versions before it (an open page still asks for its files), and leaves /v/, /api/
  and addresses with a dot alone. `lib/offline.ts` registers it (`useKeepCopy` in AppShell). **Never unregister a worker to change what it does** (the
  notifications go with the registration; `lib/serviceWorkers.isOurs` knows both files), **never leave sw-offline.js out of a build** (the off switch
  `KEEP_COPY = false` writes one that takes the copies away), **never message the worker to ask it something** (a message while a newer one takes over leaves
  that one waiting for good in Chromium: a page looks in `caches` itself).
  Sign-in without a signal: `storedUser()` + the kept role open the page as the 紀錄員 at once; `send()` is the client's fetch: a write never goes out as
  nobody (the session is renewed first, else it fails the way it does without a network); a refusal (42501) is never "the table is not there yet"; signing out
  is for this device only. A game's save only adds that game's players the cloud does not have (this device's list may be days old).
  結束比賽 without a network offers 「先存在這台」: the game goes to `record/waitingList` (`bafin.record.waiting.v1`), the page is free for the next one of the
  day (its number stays taken), and `hooks/useSendWaiting` → `record/sendWaiting` sends it from any page once there is a network, with the recording page's
  own check (`record/askCloud`): another device's copy waits for 處理, another game under its number gives it the next one. A sign-in that ends mid-game no
  longer closes the page. `record/OfflineReady`: the setup screen's line on whether this device is ready — on an iPad Safari and the home-screen icon are two
  places, each with its own copy, sign-in and data.
  From the review of it (four agents, 25 findings, all fixed before it went live): rows in the cloud are this device's own only when it knows of a save of its
  own (`landed`; an empty copy it once read is not one, nor one with more rows, a 勝投 or an end time than the save whose answer got lost had); two games are
  the same one from 12 comparable plate appearances on and 0.7 alike (`sameGame`: on the three sites' records two whole different games are at most 0.47
  alike). A game started from the 賽程 keeps its number whatever the entry says since (`RecordState.planned`; `false` = typed in by hand); any other takes the
  next one that nobody uses, and the note says which game has it. What would lose plate appearances that were never uploaded says how many and asks
  (`onlyHere`). **A device keeps one progress, whichever tab records it**: before every
  write and every save a page compares what stands on the device with the words it last wrote there (`followTab` in pages/Record): another tab's is taken over,
  one finished, put aside or given up there is let go of (`bafin.record.gone.v1`), and only the tab that records sends to the cloud (`lent`).
  結束比賽's picks are kept beside the progress (`KeptFinish`); a waiting game opened again keeps them while the same side is ahead. The sender looks the game
  up again right before it saves, tries a refusal again after 2–10 minutes and keeps on taking the finished game's progress out of the cloud until that is
  answered (`bafin.record.left.v1`; `clearProgress(id, seen, after)`: on that list before anything is waited for, off it once a save still on its way has
  ended). A dot on 紀錄 and a line on every other page (`layout/WaitingLine`) tell of a game that waits.
  **賽程 entries are saved with `saveEntry` / `deleteEntry`** (the cloud is asked first: an old list on the device used to write an entry over a game recorded
  since; a new one is sent as `saveEntry(game, sent)`, `sent` = what its form has sent without an answer, so it is there once, and leaves out the number of a
  game being recorded), 報名名單 and 編輯名單 are to read until the cloud has answered.
  The worker falls back on any whole copy when its own is damaged or slow (`any`, each cache looked at by itself), and **every wait for the browser's store has
  an end** (`within`, `promptly`): a damaged one can hang, and the browser holds every page of the site back until the worker's `activate` has ended — one
  old copy that could not be deleted kept the whole site shut, network or not. A new worker is ready only 3 s after its copy is whole and asks to take over a
  second time 3 s later: where it met the old one busy with the page just opened it waited, and the next opening hung (3 in 20 in a driven Chromium, none in
  one with nothing attached). Live updates the browser refuses (`listen` in data/supabase) and the files of a page being left (`lib/staleFiles`: Safari calls
  them failed, and the reload took the reader back) no longer decide what opens. Checked by a second review of the fixes (two agents) with random days: one
  device, two devices, two windows, fixes typed in 修改資料 meanwhile.
  `src/test/offlineWorker.test.ts`, `offlineCopy.test.ts`, `offlineSignIn.test.ts`, `waitingGames.test.tsx`, `scheduleEntries.test.tsx`, `waitingLine.test.tsx`;
  `tools/gamesim/offline.mjs` plays a whole day with the network cut (rerun it after changes to the worker, the sign-in or the saving). A real iPad was not tried.
- 上下兩排不跟著跑 (2026-12-25, the user's screenshot of 即時比分 on an iPhone: the bottom tabs stood in the middle of the screen and moved with
  the page, the top bar was gone; all three sites): iOS can go on counting a keyboard that has closed (WebKit 297779, 300523), and then
  everything pinned to the window stands up to a keyboard's height too high. `lib/steadyBars.ts` (started in main.tsx, touch screens only)
  reads `visualViewport` and puts the distance in `--shift` on <html> (`data-shifted`); index.css puts back the bars, sheets, toasts and the docked
  球員快看 by it. As a field is left it moves the page a point and back, and a link pressed while typing takes the focus off the field first.
  **A new bar pinned to the window needs its line there** (`.glass.sticky.top-0` / `.top-14`, `.fixed.inset-x-0`, `.fixed.inset-0` have one; others
  use `var(--shift,0px)` in their own top / bottom). Tested with a pretended `visualViewport` only: the fault itself was not reproduced on an iPhone.
- 動畫只做三件事 (2026-12-25, the user's pick of the motion proposal: 「滑鼠到哪該頁面就會放大 原本的會縮小」, 「好」 to 圖一多三個數字、停在最後一張 and 圖二 A; all three
  sites): something **opens**, something **goes along**, plates are **hung** — and the rest stands still. Where an older entry above says that a card
  fades or rises in, that tiles come from the side, or that a hover lifts by 2 px, this one stands. **One set** in `lib/motion.ts` (FAST .15 / BASE .2 /
  SLOW .3 / OPEN .48 s, one curve EASE, one SPRING, SPRING_OUT without the bounce) and the same in styles/tokens.css (`--dur-*`, `--ease-out`): new
  movement takes these; `src/test/motion.test.tsx` fails on any other length, curve or spring. Clocks of their own: 得分動畫 (`lib/scoreMotion`,
  `components/live`), the rolling figures, the recording board's flash, 限動.
  打開 — `PeopleTiles` (總覽): the tile under the mouse (or the keyboard) grows, the open one gives its room back, the last one stays; the open one has
  three more numbers (`data/personMore`: good news only). One number, `--open` 0 → 1 (index.css `@property`, `.opens`), moves width, photo and words
  together. Only where the four stand side by side; phones and iPads as before. `SeasonBoard`: a game's column opens (from a window of about 1366 px:
  under that the shut plates would not hold two digits) to its innings, the cup and who decided it, the next game's to 「N 天後」 and `lastMeeting`; its height never changes. 跟著走 — a click on a tile grows it into the 球員 page's opening
  (`withViewTransition(…, { from: 'tile' })` → `[data-from="tile"]` in index.css names `#p-card .lead` `player-stage` for that one move only);
  `useRowsMove` in every `FigureTable` slides rows to their new places and runs the bars (each cell's content: Safari draws no moved rows).
  掛上去 — the season's plates (the total adds up with them) and 投球's 三振牌, once each time the site is opened.
  **No white tooltips on figures**: a part of a chart carries `data-say`, and `hooks/useSaid` (in `Card`, and in 球員快看's sections) writes it beside the
  card's title while the pointer or the keyboard is on it. `title=` is left for buttons with only an icon, badges and what a rule means. Under
  prefers-reduced-motion nothing moves: things open and change at once.
- 美術更新 A＋B (2026-12-24, the user's pick 「A 和 B 一起做」 of the art-direction proposal; all three sites; the look stays each site's own —
  serif titles, Barlow figures, white cards, stitches, team colours): 即時比分 and 大螢幕 (A), 總覽／打擊／投球／比賽／球員 (B). **C, the
  紀錄格 (scorebook diamonds, 整季紀錄紙, 重播得分), is not built: a recorder has to confirm the marks first.** 守備, 賽前近況, 紀錄簿 and
  相簿 follow the same rules since the same day (the user: 「改剩下四頁」). Where an older entry above describes the board or the cards of
  these nine pages, this one stands.
  字級 — nine sizes and no others on the pages of `components/layout/nine.ts` (12 14 17 20 28 40 60 88 136; 12 is the floor, for codes):
  `scripts/nine-sizes.ts` (a build step in vite.config.ts) turns every px `font-size` into `var(--nine-…)`, given a value only under
  `[data-nine]` (AppShell), so `text-[13px]` is 14 px there and 13 px elsewhere. Adding a page to that list is the first step of giving
  it the look. Under `.nine-page` every direct child is as wide as the cards; `.lead`, `.section-row` and `[data-bleed]` run edge to edge.
  One largest figure a page: 總覽 the record, 打擊 the average, 投球 the ERA, 守備 the 守備率, 球員 his OPS, 賽前近況 and 相簿 a day, 紀錄簿 a record.
  顏色 — `--ours` (amber: 我隊, a hit, above the team's average), `--ours-pale` (below it), `--theirs` (grey: the opponent), a dashed line =
  全隊平均; `teamDefaults.ours / oursInk`, tokens.css. On a board (`--board*`): lit = just scored / at bat / this half, white = both
  scores, grey = the side that lost, red = the out lamps and LIVE. A colour that says nothing is not used; a loss gets no plaque.
  得分動畫 — pure and testable: `data/boardPlay` (what happened between two saves: who ran, who came home; what cannot be followed is
  not guessed), `lib/scoreMotion` (the board at any moment: runners run home, the score's plate changes as each touches it, about a
  second a play; the score can be read all the time), `hooks/usePlays` (plays what is new in a save before the page goes on; more than
  three waiting, a hidden tab, reduced motion: the board just shows how it stands), drawn by `components/live/*` (`ScoreBoard` = one
  board for /live, 大螢幕, the FINAL board and a game's page; `PhotoCard` only for a home run or a walk-off; `AtBat` = 本打席). Nothing
  of it touches how 紀錄比賽 saves. `components/live/boardSize` works out every size of the board from the room it has (大螢幕 goes by the
  screen's height; below `WALL_FROM` it is a small wall); on a phone the photo card reaches up over the board's foot and keeps clear of the
  tabs (`lift`, `seen`: `useCardRoom` in pages/Live.tsx). A board is one game's (`key`): two games recorded at once never play one into the other.
  排版的零件 — `Lead` (the dark opening), `Plate`, `BarActions` (a page's buttons in the top bar), `Cols` (columns by the page's own room),
  `FigureTable` (names, one leading figure, a bar, the team's dashed line: `ROW_DASH`), `Card` (`corner`, `label`), `lib/boxHeight` (a long
  table's box ends in the middle of a row), `Portrait` (a player lit in front of his own photo, the ground dark; his number huge and
  faint without one). Where he stands in the photo is `look.who` (`data/photoWho.json` for the photos of that day, found by the photo
  dialog when one is saved; `data/playerPhotos`), so no new files and no migration. `lib/photoSrc` asks Vercel for a small copy
  (`vercel.json` `images`; the Cloudflare sites get the photo itself). **照片 opens only once the stored rows have been read**
  (`refreshPlayerPhotos()` answers true; `settled` in `usePlayerPhotos`): opened on an empty look it saved that over the placement; after a
  save whose answer got lost the rows are read again before any file is taken away.
  總覽 = the record over the team photo, the season as one line score (`SeasonBoard`), four players (`data/people`, good news only), 我隊和對手,
  各局得分合計, 打席最多的十個人, 投最多局的五個人, 累計得失分差, OPS 走勢; 逐月得失分 and 逐季戰績 only across seasons. 打擊 = 我隊 vs 對手, 打席
  bar (every length strictly to scale: a figure's own room may not lengthen its piece), 成績表, 落點 + 擊球型態, the rankings (`RankGrid`
  `more`: 「還有 N 人 .500」 where a tie is cut off). 投球 = ERA over the pitcher with the most innings, the K wall (`KWall`, `data/strikeouts`:
  a K turned round = took the third strike), 投手, 最近四場的用球數 (in 誰可以投's order, both sides of a 隊內賽), 誰可以投. 比賽 = the board, 得分經過
  (`ScoringPlays`), who decided it (`data/gameStars`: a winner who had blown the save steps back for the best batter), `data/gameLayout`
  decides what stands beside what. An opponent written by his number reads 「35 號」 (`spoken`). A game without a single plate appearance is
  「還沒紀錄」, never 0:0 (`notPlayed`; a recorder still gets its page, to type it in or delete it). Dates on charts and tables: 「12/1」 (`shortDate`).
  球員 = his OPS (防禦率 on 投球; `data/playerLead`, `PlayerLead`) over his 球員卡照片 (`photoFor`: a front photo that shows him at bat steps
  back on 投球), 全隊第一 (`data/playerPlaces`, `PlayerPlacesCard`: good news only, the 看點's rules), 數據 as one card (`PlayerNumbersCard`),
  落點 beside 隊內百分位 (one line while the sample is small; bars and radar rank by the same ruler), 走勢, 每一場的每一個打席, the splits, and for
  a player who bats and pitches a dark block of his other half that opens that tab (`OtherHalf`).
  守備 = 我隊守備率 beside the nine on the field (`FieldingLead`: at each position who stood there the most innings, `data/fieldingView.mostAt`),
  每個守位 (`PositionFieldCard`: a slice a position by its errors or its chances; the one picked tells who stood there and its games with an
  error), 守備成績 with 球隊合計 (推定 said once where every row has it), 每場失誤 (`ErrorsByGameCard`, no recharts; the red line of 非自責分 is the
  user's own wish), 捕手 (`CatchersCard`; beside 每場失誤 only from four catchers on, `BESIDE`), 領先者. `FindingTiles` and the cards of
  `data/findings` are gone: the openings say what they said (only `INSIGHT_PA` is left there).
  賽前近況 (`components/pregame/*`) = the day of the game, large, and the meetings as one line score on plates (`MeetingsBoard`; never met: our
  last five games on `SeasonBoard`), 賽前重點 as rows, 我隊近況 (who batted fewer than five times behind 「其他 N 人」, nine shown at least; on
  paper everybody), 投手可用度 (14 days, on a phone under each name; few arms: beside 賽前重點, `short` in pages/Pregame), then the other side
  in greys (`tone="theirs"`): 對方打線 (a row picks whose balls 守備參考 shows: `FigureTable pressed`), 守備參考, 對方投手.
  紀錄簿 = one record and who holds it (`RecordLead`; `data/records.headline`: the first list one person holds alone), then the lists on one
  card (`RecordsCard`): a value once, on its plate, and beside it all who hold it (`valueRows`); what every row would repeat (the year,
  進行中, 現役) once over them (`saidOnce`); the lists nobody is on yet last, a line each with what they ask for (`none`).
  相簿 = the newest day with photos or a video, its links to press and the man of that game (`AlbumLead`, `newestEntry`), then a card a 杯賽
  that folds as before, in it one row a game with everything linked to it (`albumEntries`; 「影片 2」 counts by when it was put there,
  `created_at`), for whoever may add also the games without photos (補上); the form opens in the row it was asked for (`AlbumForm`).
  `src/test/fieldingPage`, `pregamePage`, `recordBook`, `photosPage.test.tsx`.
  Paper (index.css `@media print`): the board's halves one under the other, charts as wide as their card, no row cut between two sheets,
  比賽附註 on one sheet — print a game after changing the board or a chart.
  A field chart's five depths (`DEPTHS` in charts/FieldSlices) are picked so the figure on a slice reads ≥ 4.5:1 in every team's colours,
  light and dark (`nine.test` works it out from the tokens); what slides in from the side is cut at the page's own edge, or an iPad's
  page could be dragged sideways until it had.
  `tools/gamesim/gamepage.mjs` reads a game's page back against the answer keys: rerun it with game1–4 after changes to that page.

## Security (docs/SECURITY.md)
- Writes are allowed only for the account bound to an `editors` row (`is_bound_editor()` checks `user_id = auth.uid()`;
  binding by the admin's `admin_bind_editor`, a 邀請碼 or an email code — `supabase/migrations/2026-10-08_security.sql`),
  or for a live 快速登入 session (anonymous sign-in + the shared password checked in the database, `quick_sessions`;
  `supabase/migrations/2026-10-10_quick_login.sql`). `is_editor()` = either; the 紀錄員名單, `audit_log` and the quick
  password itself stay with `is_bound_editor()`. Never check that password in the site.
  身分分層 (`supabase/migrations/2026-11-05_roles.sql`): `editors.role` is player / coach / recorder / admin (教練 `coach` reads like a
  player, `2026-11-12_coach_role.sql`); `is_bound_editor()`
  counts recorders and admins only (so players never write), the account list and `add_member` / `set_member_role` /
  `reset_editor` need `is_admin()`, `my_role()` tells the site. The site gates pages by level (`hooks/useAccess.ts`,
  `components/layout/Gate.tsx`, `level` on the menu items): 0 一般人 (即時比分, 比賽, 紀錄簿, 使用指南, 數據字典, a short
  總覽, 練習紀錄, 相簿 — open since 2026-12-01), 1 球員, 2 紀錄員, 3 管理者 (帳號管理 at /accounts, 網站版本). That gate is only what the site shows: the
  plate-appearance rows stay publicly readable because 比賽 and 紀錄簿 are built from them. **This site runs with
  `openStats` on (teamDefaults.ts, 2026-11-17): the 球員 pages are open to everyone, so only 紀錄員 and 管理者 need an
  account; the tests keep the gate on (`VITE_TEAM_OPEN_STATS=0` in vite.config.ts) and the 校隊 keeps it.** 快速登入 is in the sign-in form again
  (2026-11-07) and counts as a 紀錄員 (`my_role()` gives 'recorder'); its settings card is on 資料匯入.
- Never write an email into a public table (`updated_by`/`created_by` are stamped by a trigger with the recorder's name).
- Keep the Content-Security-Policy (`web/src/config/security.ts`, written into index.html at build) and the headers in
  `web/vercel.json`; no inline scripts in index.html (put them in `web/public/boot.js`). Run `npm audit` when adding packages.
