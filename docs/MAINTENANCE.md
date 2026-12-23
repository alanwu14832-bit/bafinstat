# 維運手冊：把網站開放給全隊（約 80 人）之後

這份是給「管網站的人」看的，一頁就夠。資安細節在 `docs/SECURITY.md`，Supabase 設定在 `docs/SUPABASE_SETUP.md`。

## 0. 先搞清楚：這個站由三個免費服務組成

| 服務 | 負責什麼 | 誰登入 | 帳號建議 |
|---|---|---|---|
| **GitHub**（`alanwu14832-bit/bafinstat`） | 程式碼與 Excel 總表；合併 PR 就等於「發布新版」 | 管理員 | 隊上共用 Gmail 當 owner，個人帳號當 collaborator |
| **Vercel** | 把網頁放上網（`bafinstat.vercel.app`）；GitHub `main` 一有變動就自動重新部署 | 管理員 | 同一個共用 Gmail |
| **Supabase** | 資料庫（比賽、打席、名單）與紀錄員登入 | 管理員（後台）、紀錄員（網站登入） | 同一個共用 Gmail |

三個服務都用**隊上共用的 Gmail**（例如 `baseball.ntuba@gmail.com`）註冊，不要綁在某個人的個人帳號上。交接時只要交出這個信箱和密碼（放在隊長才看得到的密碼管理器），不用搬家。

## 1. 三種角色

| 角色 | 人數 | 能做什麼 | 要做什麼 |
|---|---|---|---|
| **看數據的隊員** | 約 80 | 開網址就能看所有頁面，不用帳號 | 什麼都不用做 |
| **紀錄員** | 2–4 | 登入後：紀錄比賽、先發陣容、賽程（在「比賽」頁）、資料匯入、修改比賽、編輯名單、相簿連結 | 賽後把當場記完、看一眼「可疑打席」；把攝影師給的相簿連結貼上 |
| **攝影師** | 1–3 | 不用網站帳號：把照片放進自己的 Google Drive，開連結分享 | 賽後把資料夾連結丟給紀錄員 |
| **管理員** | 1（＋1 備援） | 上面全部，加上 Supabase／Vercel／GitHub 後台 | 加減紀錄員、每月備份、每學期交接 |

紀錄員不需要懂程式；管理員也不需要，只要會照這份手冊點後台。

## 2. 加一個帳號：球員、紀錄員或管理者（約 1 分鐘，在網站上做）

身分分四層，每一層包含上一層：**一般人**（不用登入：即時比分、比賽、紀錄簿、使用指南、數據字典，總覽只看戰績和最近比賽）→ **球員、教練**（全部數據，只能看；「教練」要先執行 `supabase/migrations/2026-11-12_coach_role.sql`）→ **紀錄員**（紀錄、修改、資料匯入、先發陣容）→ **管理者**（帳號管理、網站版本）。資料庫：`supabase/migrations/2026-11-05_roles.sql`。

1. 管理者登入網站 → 側欄「**帳號管理**」→ 填對方的 email、選身分、寫備註 → 新增。畫面會出現一組 **10 碼邀請碼**（7 天內有效），私下傳給對方（不要貼在群組）。
2. 對方打開網站 → 「登入」（手機、iPad：最下面「更多」→「登入」；電腦：左下角）→ 選「**第一次使用**」→ 輸入 email、邀請碼、自己設定的密碼。

**整批新增**：同一頁選「整批新增」，一行貼一個 email（後面可以加名字、背號，會變成備註；從試算表整欄貼上也可以）→ 選身分 → 新增。每個人各有一組邀請碼，列在下面的表：「複製訊息」是可以直接傳給那個人的說明，「複製全部」可以貼到試算表。邀請碼只顯示這一次，關掉或重新整理網頁前先複製；沒傳到的人按他的「重發邀請碼」。一次最多 100 個。

改身分：帳號管理名單上那個人旁邊的選單（不能改自己，所以一定留著一位管理者）。移除：按他的「移除」，立即失效。換手機：用原本的 email 和密碼登入就好。忘記密碼：先到 Supabase → Authentication → Users 刪除他的帳號，再按他的「重發邀請碼」，他用新的邀請碼在「第一次使用」設新密碼（只重發不刪，新密碼設不進去）。

也可以在 Supabase 後台做（例如還沒有任何紀錄員時）：Authentication → Users → **Add user → Create new user**（勾 Auto Confirm User）→ SQL Editor 執行 `select admin_bind_editor('對方的email', '名字');`。

只是要讓人幫忙紀錄一場、不想給帳號的話，用「快速登入」（資料匯入頁的「快速登入」卡片設一組共用密碼）。

攝影師不需要帳號。做法：攝影師用自己的 Google 帳號在 Drive 建「2026-03-01 vs 群風」這類資料夾，右鍵 → 共用 → 一般存取權改成「知道連結的使用者：檢視者」，把連結傳給紀錄員；紀錄員到「相簿」頁「新增相簿連結」選那場比賽貼上。想讓攝影師或某位隊員自己貼：管理者在「帳號管理」替他的球員／教練帳號勾「可編輯相簿」（要先在 Supabase 執行 `supabase/migrations/2026-12-05_album_editors.sql`），他就能新增、修改相簿連結，比賽紀錄還是不能改。相簿頁依杯賽分組，每組可以收合。想集中管理的話，系隊 Gmail 建一個「球隊照片」資料夾，把攝影師的個人帳號加為「編輯者」，他們就能直接往裡面傳；上傳的檔案占攝影師自己的 Drive 空間。

比賽影片也一樣只存連結：整場影片上傳到 YouTube 設成「不公開」（或放 Google Drive 設「知道連結的使用者：檢視者」），紀錄員在比賽頁「照片與影片」按「＋ 比賽影片」貼上；它存在同一張相簿表（標成「比賽影片」），不用改資料庫，網站也不嵌入播放器，點了在新分頁打開。

## 3. 賽季中的固定節奏

**每場比賽**（紀錄員）
- 賽前 5 分鐘：「先發陣容」排好 → 帶到紀錄比賽。
- 賽中：逐球記，手機關掉也沒關係，重開網頁會接續；換手機在「紀錄比賽」頁按「接續」。
- 賽後：按「結束比賽」填勝敗投、中繼，核對比賽時間。到「比賽」頁點這場，「可疑打席」要是 0；不是就按「修改資料」改掉。

**每週**（管理員，1 分鐘）
- 開網站首頁看得到最新一場就好。開不了 → 看第 6 節。

**每月**（管理員，3 分鐘）
- 「資料匯入 → 匯出備份（總表格式）」下載一份，丟到隊上 Google Drive 的 `數據備份/` 資料夾，檔名已含日期。這是唯一的備份，免費方案沒有自動備份。

**每學期**（管理員，10 分鐘）
- 檢查 `editors` 名單：畢業的移除，新紀錄員加上。
- 「球員 → 編輯名單」：離隊的改狀態、新人用「匯入 Excel」一次加。
- Supabase → Settings → Usage 看一眼 Database size 與 Egress（正常各在 5% 以下）。照片不經過網站，所以相簿不占任何流量。
- GitHub 若有 Dependabot 的安全更新 PR，合併它，Vercel 會自動重新部署。

## 4. 每年交接（新任隊長／管理員）

1. 交出共用 Gmail 的帳密與 Supabase 後台的 2FA 備援碼。
2. 新管理員用該 Gmail 登入 GitHub、Vercel、Supabase 各一次確認都進得去。
3. 把上一任的個人帳號從 GitHub collaborators 與 Supabase 組織移除。
4. 用「加一個紀錄員」流程換掉紀錄員名單。
5. 把這份手冊的連結貼在隊上群組公告。

## 5. 改網站怎麼改

- 所有改動都走 GitHub：在 Claude Code 描述需求 → 它在開發分支上改好並推上去 → GitHub Actions（`.github/workflows/auto-deploy.yml`）自動跑測試與建置 → 通過就合併進 `main` → Vercel 約 1 分鐘後上線。**不用手動開 PR**。
- 測試沒過就不會合併，網站維持原樣；到 GitHub → Actions 看那次紅色的紀錄就知道卡在哪。除了網站本身的測試，還會在一個空的資料庫檢查權限（「資料庫權限測試」：沒登入、一般帳號、紀錄員、快速登入各自能做什麼）；這一步失敗多半是改了資料庫規則，把紅色那段貼給 Claude。
- 想改回「先看過再上線」：GitHub → Actions → 左邊選「測試通過就自動上線」→ 右上 ⋯ → Disable workflow。
- 出問題想退回：Vercel → Deployments → 找上一個正常的版本 → **Promote to Production**，10 秒退回，不用改程式。
- 資料庫結構有變動時（很少見），Claude 會附一個 `supabase/migrations/*.sql`，到 Supabase → SQL Editor 貼上執行一次。

### 公版 Excel 跟著網站更新

- 公版是 `data/BAFIN_棒球數據總表.xlsx`，由 `tools/build_workbook.py` 產生；網站每次建置會自動把它放到「下載總表範本」的連結。
- 網站的「匯出備份」多了哪個欄位或工作表，公版也要有。自動測試（`web/src/data/template.test.ts`）會比對兩邊，少了就測試失敗、網站不會上線，並寫出缺哪一欄。
- 修正方式：在 `tools/build_workbook.py` 加上那一欄，執行 `python3 tools/build_workbook.py`（Windows 用 `py tools\build_workbook.py`），一起推上去。請 Claude 改功能時，它會一併處理。

### Windows

- 每次推送，`.github/workflows/windows-check.yml` 會在真的 Windows 電腦上安裝、跑測試、建置、產生公版，並用 Edge 打開每一頁檢查錯誤與畫面溢出；GitHub → Actions → 「Windows 相容性檢查」看結果，截圖在該次執行的 Artifacts。這個檢查不影響上線。
- 公版只用 Excel 2007 以後都有的函數（SUMIFS、COUNTIFS、IFERROR、INDEX/MATCH），Windows 的 Excel 2010 以後都能開。

## 6. 壞了怎麼辦

| 症狀 | 原因 | 處理 |
|---|---|---|
| 網站打得開但數據是「示範」或空的、右上角「雲端失敗」 | Supabase 免費專案 **7 天沒人用會自動暫停**（休賽期最常見） | Supabase 後台 → 該專案 → **Restore project**，約 1 分鐘。這個 repo 有 `.github/workflows/keepalive.yml` 每 3 天自動戳一次資料庫防止暫停；只要 GitHub 的 Actions 沒被關掉就不會發生。注意：公開 repo **60 天沒有任何 commit**，GitHub 會自動停用排程 workflow（暑假最容易碰到）；到 GitHub → Actions → Keep Supabase awake 按 **Enable workflow** 即可 |
| 紀錄員登入後看不到「紀錄比賽」 | 信箱不在紀錄員名單，或還沒用邀請碼啟用 | 其他紀錄員在「紀錄員名單」新增他或按「重發邀請碼」，他再到登入框的「第一次使用」輸入邀請碼；或 SQL Editor 執行 `select admin_bind_editor('他的email');` |
| 匯錯資料、一場記了兩次 | — | 「比賽」頁點那場 → 右上角垃圾桶刪除；或「資料匯入」選「以此檔取代雲端全部資料」用上個月的備份整份還原 |
| 某個人的名字有兩種寫法、數據被拆開 | 打字不一致 | 「球員 → 編輯名單」把其中一個改名成另一個，所有紀錄會自動合併 |
| Vercel 寄信「Deployment Storage」用了 75%／100% | 每次上線 Vercel 都存一份網站（含最多 10 個舊版本副本，一份約 50 MB；2026-12-05 前是 30 個、約 136 MB，那天 10 GB 用滿），保留 30 天。只改文件、沒改到 `web/` 的上線不會重新部署 | Vercel → 專案 → **Settings → Security → Deployment Retention Policy**：Canceled、Errored、Pre-Production 選最短，Production 選 1 週 → Save（舊的會在約 2 天內清掉；最新 3 個正式版一定保留，可以退回）。網站設定已經只讓 `main` 建置（`web/vercel.json` 的 `git.deploymentEnabled`），不再建預覽版 |
| 某場比賽的紀錄突然變少或不見 | 例：2026-10-08 一支手機裡的舊紀錄進度蓋掉了 9/28 那場（之後網站已會擋：舊進度比雲端少時先不同步，跳出「這份紀錄進度比雲端舊」讓你選） | 先別再改那場；把畫面給 Claude。可用每日備份（GitHub → Actions → 每日備份資料 → Artifacts）還原，Claude 會產生一份 SQL（像 `supabase/restore/` 裡那份）讓你在 SQL Editor 執行 |
| 網站整個打不開（404 或空白） | Vercel 部署失敗 | Vercel → Deployments 看最新一筆是否 Error；Promote 上一版；把錯誤訊息貼給 Claude |
| 出現「Rate limit」或 Supabase 顯示流量超過 | 極不可能（見 SECURITY.md 第 6 節） | 升級 Supabase Pro（每月 25 美元）即解決，順便得到每日自動備份 |

## 7. 花費

全部免費方案就夠 80 人用：Vercel Hobby、Supabase Free、GitHub Free。唯一值得考慮花的錢是 Supabase Pro（每月 25 美元）換自動備份與不會暫停；如果隊費允許，賽季中開、休賽期關。

## 8. 告訴隊員的話（可直接貼群組）

> 系棒數據網站：https://bafinstat.vercel.app
> 手機直接開就能看，不用登入。每場比賽結束當天更新。左上角可以切換淺色／深色，數據名稱滑過去會有解釋。有發現數字怪怪的，直接在群組說一聲，紀錄員會改。

## 網站版本（看舊版、退回舊版）
- 網站每次上線，GitHub 會自動另外保存一份「只能瀏覽」的副本（`site-archive` 分支，保留最近 10 版；沒改到網站的上線不另外保存）。網站左邊「網站版本」頁（紀錄員登入後才看得到）列出每一版的日期與更新內容，點「打開這一版」就能看，頁面上方會有黃色提示「你在看舊版網站」。
- 舊版只能瀏覽：不能登入、紀錄或上傳；顯示的是現在的資料。
- 保存需要 GitHub → Settings → Secrets and variables → Actions → **Variables** 有 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`（和每日備份用的一樣）；沒有的話 Actions 會出現黃色警告「這一版沒有保存」。
- 剛上線的那一版要到下一次更新後才會出現在清單裡（它就是現在的網站）。
- **真的要把網站退回某一版**（不只是看）：
  1. 最快：Vercel → 專案 → **Deployments** → 找到那個時間的部署 → 右邊 ⋯ → **Instant Rollback**。之後要恢復自動更新，到同一頁按 **Undo Rollback**（或把新版 Promote 回來）。
  2. 或請 Claude「把網站退回 2026-10-07 23:00 那一版」，它會把程式退回並重新上線。

## 連結預覽（LINE、FB 貼網址時出現的圖和介紹）
- 在 LINE、Facebook、Messenger、Discord 貼本站任何網址，都會出現同一張預覽圖（`web/public/og.png`，深色記分板底、隊徽、隊名、網址）、標題「NTU BaFiN Stats — 台大工管財金系棒數據平台」和一句介紹。網站畫面本身沒有任何變化。
- **LINE、FB 會把預覽記住好幾天**：之前貼過的連結不會馬上換新圖。Facebook 可以到「分享偵錯工具」（developers.facebook.com/tools/debug）貼上網址 → 按「再次抓取」；LINE 通常幾天後自己更新。
- **換了隊徽或隊名**：請 Claude「重新產生連結預覽圖」（它會跑 `tools/og/make-og.mjs`，產生新的 `web/public/og.png` 再上線）。
- **總覽頁的球隊照片（開場形象區）**：把照片存成 `hero.jpg`（橫式，約 2000 × 1100，400 KB 以內），放進 `web/public/`（GitHub 網頁 → `web/public` 資料夾 → Add file → Upload files → Commit），或直接把照片傳給 Claude 請它放。手機想用另一張直式的，檔名用 `hero-m.jpg`（約 1100 × 1300）。沒有照片時，開場區會用隊徽和棒球縫線的底圖，網站照常運作。
- **買了自己的網域**：Vercel → 專案 → **Settings** → **Environment Variables** → 新增 `VITE_TEAM_SITE_URL`，值填完整網址（例如 `https://stats.example.org`，結尾不要 `/`），Production、Preview 都勾 → 到 **Deployments** 對最新一筆按 **Redeploy**。沒設的話預覽圖用 https://bafinstat.vercel.app 的網址。
- 舊版網站（`/v/…`）的預覽也指向正式網站的那張圖，不另外保存。

## 列印（記分表、累計成績表、陣容卡）
- 比賽頁標題列的「列印」→ 傳統記分表（A4 橫式，一隊一頁）；打擊頁、投球頁的「列印」→ 照目前篩選印一頁累計成績表（A4 直式）；先發陣容頁的「列印陣容卡」→ 先發名單（可一張印 2 份，中間虛線裁開）。
- 列印頁上方按「列印／存成 PDF」：列印視窗裡選「另存為 PDF」就能存檔。手機若印成直的，請在列印設定選「橫向」。
- 在 LINE 裡打開網站時，LINE 的瀏覽器可能叫不出列印：先點右上角 ⋯ →「用瀏覽器開啟」，再按列印。
- 深色模式印出來也是白紙黑字；側邊欄、上方列不會印出來。

## 總控台（集中看所有網站的狀況）

維護者另外有一個私人的「總控台」，把每個網站的狀況放在同一頁：網站通不通、跑哪一版、自動上線和備份有沒有成功、
資料庫缺哪些更新、容量用了多少。這個網站只提供兩樣東西給它：

- 網站上的 `version.json`（每次上線自動產生）：這一版是哪個 commit、資料庫應該有哪些更新。裡面沒有祕密。
- 資料庫的「狀況回報」：只回報更新跑了沒、容量，以及比賽、帳號的**數量**，讀不到名單、Email 或比賽內容，
  而且只回答持有權杖的人。

接上的步驟（做一次）：

1. Supabase → **SQL Editor** → **New query** → 貼上 `supabase/migrations/2026-12-11_site_health.sql` 的全部內容 → **Run**。
2. 到總控台的「設定」→ 這個網站的 **產生權杖** → **複製** 那一行 → 回到 SQL Editor 貼上 → **Run**。
3. 總控台「總覽」按 **重新檢查**。

要讓總控台不能再讀：在 SQL Editor 執行 `delete from hub_tokens where true;`。沒接上之前，網站一切照舊。

**每一頁的瀏覽次數**（2026-12-12）：網站每被打開一頁，就在自己的資料庫記一筆「哪一天、哪一頁、幾次」，不記是誰
（沒有帳號、IP 或裝置），總控台的「流量」分頁讀得到。開始記的步驟（做一次）：Supabase → **SQL Editor** → **New query** →
貼上 `supabase/migrations/2026-12-12_page_views.sql` 的全部內容 → **Run**。沒跑之前網站一切照舊，只是不記。

**維護與數據**（2026-12-12，接在上一個之後跑）：再記每個時段的瀏覽次數、網站自己發生的程式錯誤（哪一天、哪一頁、哪種錯誤，
不記是誰），並讓總控台讀到哪幾天有比賽和紀錄完整度（落點、球速、勝敗投有沒有填）。步驟一樣：SQL Editor 貼上
`supabase/migrations/2026-12-12_insights.sql` → **Run**。

## 把 GitHub repo 改成私人（不公開）
1. GitHub → repo → **Settings** → 最下面 **Danger Zone** → **Change repository visibility** → **Make private**。
2. 網站本身（Vercel）照常更新，不用改。
3. 「網站版本」要能讀到私人 repo 的舊版：
   - GitHub 右上頭像 → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**：
     Repository access 選 **Only select repositories** → 這個 repo；Permissions → Repository permissions → **Contents: Read-only**；到期日選最長，記下到期日。
   - Vercel → 專案 → **Settings** → **Environment Variables** → 新增 `ARCHIVE_TOKEN`，值貼上那串 token → 存好後到 Deployments 對最新一筆按 **Redeploy**。
   - token 到期前重新產生一個換上去（沒換的話網站照常，只是「網站版本」暫時列不出舊版）。
4. 私人 repo 的 GitHub Actions 每月免費 2,000 分鐘：每次上線約 1–2 分鐘，Windows 檢查改成每週日一次（Actions 也可手動跑）。用量在 GitHub → Settings → Billing 看。
5. GitHub Pages 備用網址（alanwu14832-bit.github.io/bafinstat）私人 repo 的免費方案不能用，已改成不自動更新；正式網址是 Vercel 的不受影響。

