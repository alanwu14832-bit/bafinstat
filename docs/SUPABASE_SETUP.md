# Supabase 設定（全隊共用雲端資料庫）

設定完成後：任何人打開網站都看到同一份最新資料（不用登入）；紀錄員登入後在「資料匯入」上傳總表，即寫入雲端，所有人的畫面即時更新。
沒有設定時網站維持本地模式（資料只在各自瀏覽器）。

## 1. 建立專案（約 3 分鐘）
1. 到 <https://supabase.com> 註冊，New project → 名稱 `bafinstat`，Region 選 **Northeast Asia (Tokyo)**，設定資料庫密碼（記下來但網站不會用到）。
2. 左側 **SQL Editor → New query**，把 `supabase/schema.sql` 全部貼上 → **Run**。會建立 5 張表、讀寫權限（RLS）與即時同步。

## 2. 取得金鑰
Project Settings → **API**：
- `Project URL` → `VITE_SUPABASE_URL`
- `anon public` key → `VITE_SUPABASE_ANON_KEY`

anon key 可以放在前端，因為資料表已開啟 RLS：未登入只能讀，登入才能寫。

## 3. 登入方式（紀錄員）
帳號由網站上的「帳號管理」管理（管理者才看得到）：新增對方的 email 並選身分（球員／紀錄員／管理者），拿到一組 10 碼邀請碼；對方在登入框選「第一次使用」，輸入 email、邀請碼並設定密碼。沒有邀請碼的帳號只能瀏覽。為此要設定：
- Authentication → Sign In / Providers → Email：打開 **Allow new users to sign up**、關閉 **Confirm email**、Minimum password length 設 **8**（「第一次使用」要能建立帳號；不用擔心陌生人註冊，沒有邀請碼寫不了任何東西）。
- 要用「快速登入」的話，同一頁再打開 **Allow anonymous sign-ins**（見 docs/SECURITY.md）。
- 還沒有任何紀錄員時（第一位）：Authentication → Users → **Add user → Create new user**（勾 Auto Confirm User），再到 SQL Editor 執行 `select admin_bind_editor('對方email','名字');`。
- Authentication → URL Configuration → Site URL 填網站網址，Redirect URLs 也加同一個網址。

登入流程：右上角登入 → 輸入 email 與密碼 → 就能紀錄與上傳。

## 4. 部署設定
### GitHub Pages
Repo → Settings → Secrets and variables → Actions → **Variables** 新增：
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

之後 push 到 `main`，workflow 會自動帶入並重新建置。

### 本機開發
```bash
cd web
cp .env.example .env.local   # 填入兩個值
npm run dev
```

## 5. 第一次匯入
1. 網站 → 資料匯入 → 右側「雲端資料庫」登入。
2. 拖入 `data/BAFIN_棒球數據總表.xlsx` → 「以此檔取代雲端全部資料」。
3. 之後每場比賽：在總表貼好新一場 → 上傳 → 「合併（略過重複的比賽ID）」，只會新增新的比賽。

## 資料模型
| 表 | 對應工作表 | 主鍵 |
|---|---|---|
| `players` | 球員名單 | `name` |
| `games` | 比賽清單 | `id`（比賽ID） |
| `batting_pa` | 打席紀錄 | `(game_id, seq)` |
| `pitching_pa` | 投球紀錄 | `(game_id, seq)` |
| `fielding_lines` | 守備紀錄 | `(game_id, seq)` |
| `record_drafts` | 網站「紀錄比賽」進行中的狀態：換裝置接續、公開的「即時比分」頁讀取（任何人可讀，登入者可寫） | `game_id` |
| `albums` | 相簿連結（每場比賽或活動的 Google Drive 資料夾） | `id` |
| `registrations` | 報名名單：某年某杯賽報名的球員（球員頁 →「報名名單」） | `(season, tournament)` |

`games.day_roster`（jsonb）是那場的**當日登錄名單**：先發（含棒次、守位）、板凳（到場未先發）、替補紀錄（代打／代跑／守備／換投）與「允許再上場」。由「先發陣容 → 紀錄比賽」自動存入，也可在比賽頁「修改資料 → 登錄名單」補登。

刪除 `games` 的一列會連帶刪掉該場所有打席（on delete cascade）。統計全部由網站計算，資料庫只存原始紀錄。

## 已建好的專案要補的表
後來加的，舊專案到 SQL Editor 各執行一次（重複執行安全）：
- `supabase/migrations/2026-09-10_record_drafts.sql`：換裝置接續逐球紀錄、即時比分頁。沒執行時紀錄頁仍能用，只是不能在另一台裝置接續。
- `supabase/migrations/2026-09-11_editors.sql`：**紀錄員名單**。執行後只有 `editors` 表裡的 email 能寫入；先把裡面的預設 email 改成你們的管理員。沒執行時維持「任何登入者都能寫」。
- `supabase/migrations/2026-11-05_roles.sql`：**身分分層**（一般人 → 球員 → 紀錄員 → 管理者）。`editors` 多一欄身分，原本名單上的人都是紀錄員，備註「管理員」的那一列（沒有的話最早啟用的帳號）成為管理者；球員只能看、不能寫入，帳號管理只有管理者。執行完最下面會列出每個人的身分。沒執行前網站照常運作，名單上的人照舊都能管理名單。
- `supabase/migrations/2026-09-12_albums_schedule.sql`：**相簿連結與賽程**。建立 `albums` 表（每場比賽或活動的 Google Drive 連結）並在 `games` 加 `status` 欄（預定／取消）。沒執行時相簿頁會提示尚未開通，賽程仍可用但「預定」狀態存不進雲端。
- `supabase/migrations/2026-09-26_rosters.sql`：**當日登錄名單與報名名單**。在 `games` 加 `day_roster` 欄（先發、板凳、替補紀錄、允許再上場），並建立 `registrations` 表（某年某杯賽的報名名單）。沒執行時比賽照常紀錄與儲存，只是登錄名單存不進雲端（存檔時會提醒）、比賽頁的「當日登錄名單」改由打席紀錄推定、球員頁的報名名單會提示尚未開通，先發陣容與紀錄比賽的候選名單則列出全隊。
- `supabase/migrations/2026-10-07_play_events.sql`、`2026-10-08_security.sql`、`2026-10-09_baserunning_outs.sql`、`2026-10-10_quick_login.sql`、`2026-10-12_quick_login_fix.sql`：逐球跑壘、資料安全、壘死、快速登入（說明見各檔開頭與 `docs/SECURITY.md`）。
- `supabase/migrations/2026-10-13_save_games.sql`：**存檔保護**。一場比賽（比賽資料＋打擊／投球／守備紀錄）由資料庫一次存完，中途失敗就整筆不算、舊紀錄還在；也加上快速登入的「解除暫停」。沒執行時照舊分段儲存（修改比賽後會提醒）。
- `supabase/migrations/2026-10-14_record_fields.sql`：**比賽結束時間、對方投手**。在 `games` 加 `end_time`（結束時間；開賽時間沿用 `time`，比賽時間由兩者算出），在 `batting_pa` 加 `opp_pitcher`（對方投手姓名，選填）、`opp_hand`（L 左投／R 右投），並把 `save_games()` 更新成也存結束時間。沒執行時網站照常運作：結束時間和對方投手只是不會存進雲端，紀錄比賽頁不會問對方投手、會在上方提醒，存檔時也會提醒。重複執行也安全。**系隊、校隊兩個 Supabase 專案都要各執行一次**：Supabase → 選專案 → 左側「SQL Editor」→「New query」→ 貼上整個檔案 →「Run」。
- `supabase/migrations/2026-10-15_opp_runner.sql`：**對方代跑、對方失誤、對方打點**（讓紀錄對方打擊和我隊一樣完整）。加三個欄位：`pitching_pa.runner`（對方代跑的姓名或背號，選填，最多 40 字，記在那位跑者上壘的那一列）、`batting_pa.errors`（我隊打擊時對方守備員的失誤守位，每次一個，`?` 是不知道是誰，最多 20 個）、`pitching_pa.rbi`（對方打者的打點，0–4，預設 0）；`save_games()` 也換成同一版（投球紀錄沒帶打點時當 0，2026-10-13、2026-10-14 檔案裡的是同一版）。沒執行時網站照常運作：紀錄時一樣可以記，只是這三樣不會存進雲端，存檔時會提醒。重複執行也安全。**系隊、校隊兩個 Supabase 專案都要各執行一次**：Supabase → 選專案 → 左側「SQL Editor」→「New query」→ 貼上整個檔案 →「Run」。
- `supabase/migrations/2026-10-16_opp_bats.sql`：**對方打者左打／右打**。在 `pitching_pa` 加 `opp_bats`（L 左打／R 右打，不知道就空白），紀錄比賽時對方打擊會問、同一棒這場自動帶入，用來算我隊投手對左打／對右打。`save_games()` 本來就整列照存，不用改。沒執行時網站照常運作：紀錄比賽頁只是不會問對方打者左右打（上方會提醒），匯入的 Excel 有這一欄時存檔會提醒「對方打者左打／右打沒有存進雲端」。重複執行也安全。**系隊、校隊兩個 Supabase 專案都要各執行一次**：Supabase → 選專案 → 左側「SQL Editor」→「New query」→ 貼上整個檔案 →「Run」。
- `supabase/migrations/2026-10-18_prior_pitchers.sql`：**換投時這個打席已投的球算給誰**。在 `pitching_pa` 加 `prior_pitchers`（jsonb，例如 `[{"name":"林昱丞","pitches":3}]`：一個打席投到一半換投時，換下的投手在這個打席已經投的球數，照順序）。換下的投手那幾球算他自己的用球數、好壞球、揮空，不再全算給接手的投手。`save_games()` 本來就整列照存，不用改。沒執行時網站照常運作：紀錄比賽照常記，只是這幾球存進雲端時算給接手的投手（儲存時會提醒）；已經存在雲端的資料不受影響。

## 誰能登入、誰能寫
- 帳號：紀錄員在網站「資料匯入 → 紀錄員名單」新增 email，對方用邀請碼在登入框的「第一次使用」設定密碼（第一位紀錄員見上面第 3 節）。
- 寫入權限：要在紀錄員名單上、而且用邀請碼啟用過的帳號才寫得進去；在名單按「移除」即刻失效。
- 網站側欄底部有「紀錄員登入」；登入且在名單內的人才看得到「紀錄比賽」「資料匯入」與比賽頁的「修改資料」。
- 更完整的制度見 `docs/SECURITY.md`。

## 常見問題
- **登入信沒收到**：檢查垃圾郵件；Supabase 免費方案每小時寄信有上限，或到 Authentication → Users 確認帳號存在。
- **點連結後回到網站但沒登入**：Redirect URLs 沒有加網站網址。
- **上傳顯示權限錯誤（row-level security）**：未登入，或 schema.sql 沒有執行成功。
- **想換成需要登入才能看**：把 `schema.sql` 裡的 `"public read"` policy 改成 `to authenticated`。

## 邀請碼自動寄信（選用，2026-12-09）

設定好之後，在「帳號管理」新增帳號、整批新增或「重發邀請碼」時，網站會直接把邀請碼寄到對方信箱（寄件人是你設定的 Gmail）。
沒設定前一切照舊，網站會提示「自動寄信還沒設定」，邀請碼照樣可以複製給對方。每個 Supabase 專案要各設定一次。

1. **申請 Gmail 應用程式密碼**（建議用一個球隊專用的 Gmail）：
   打開 https://myaccount.google.com/security → 先開「兩步驟驗證」→ 回到安全性頁搜尋「應用程式密碼」→
   名稱填 `stats` → 建立 → 抄下那 16 個英文字母（只會顯示一次）。
2. **建立寄信的函式**：Supabase 專案 → 左邊「Edge Functions」→「Deploy a new function」→「Via Editor」→
   函式名稱填 `send-invite`（一定要這個名字）→ 把 repo 裡 `supabase/functions/send-invite/index.ts` 的全部內容貼進去 → 「Deploy function」。
3. **放寄件信箱和密碼**：Edge Functions →「Secrets」→ 新增兩筆：
   - `GMAIL_USER`：那個 Gmail 地址
   - `GMAIL_APP_PASSWORD`：第 1 步的 16 個字母
   →「Save」。密碼只存在 Supabase，網站上看不到。
4. **試一次**：「帳號管理」新增一個自己的另一個信箱，邀請碼旁邊出現「已寄出」，信箱收到信就好了。
   如果寫「寄件的 Gmail 登不進去」，代表第 3 步的信箱或應用程式密碼打錯了。

Gmail 一天最多寄約 500 封。函式只讓管理者用，而且只寄給帳號名單上、還沒啟用的 email，信的內容固定。

## 比賽推播通知（選用，2026-12-11）

設定好之後，球員、家長在「即時比分」按「比賽通知」→「開啟通知」，手機或電腦就會在比賽開打、每次得分、比賽終場時跳通知，
點一下直接打開即時比分（終場打開那場比賽）。通知是紀錄員在「紀錄比賽」時自動送出的，不用另外按。
沒設定前一切照舊，「比賽通知」會說還沒設定好。每個 Supabase 專案要各設定一次，三個網站各用各的金鑰。

1. **建立資料表**：Supabase → SQL Editor → New query → 貼上 `supabase/migrations/2026-12-11_push.sql` 的全部內容 → Run。
   如果跳出「這個資料庫已經有一張 push_subscriptions 表，但不是本站建的」，代表資料庫裡有別的程式留下的同名表，這時什麼都還沒改。
   照訊息最後那一行先把它改名（資料都留著），再重新貼上整份執行。
2. **建立送通知的函式**：Supabase → 左邊「Edge Functions」→「Deploy a new function」→「Via Editor」→
   函式名稱填 `send-push`（一定要這個名字）→ 把 repo 裡 `supabase/functions/send-push/index.ts` 的全部內容貼進去 →「Deploy function」。
3. **產生推播金鑰**：用管理者帳號登入網站 →「帳號管理」→「推播金鑰」卡片 →「產生一組」。金鑰是在你的電腦上產生的，不會傳到網站。
4. **放金鑰**：Supabase → Edge Functions →「Secrets」→ 新增兩筆，各按「複製」貼上：
   - `VAPID_PUBLIC_KEY`：公開金鑰
   - `VAPID_PRIVATE_KEY`：私密金鑰（只放在這裡，不要傳給別人）
   →「Save」。回「帳號管理」重新整理，「推播金鑰」寫「已設定好」就完成了。
5. **試一次**：自己的手機打開網站 →「即時比分」→「比賽通知」→「開啟通知」，會先跳一則「比賽通知已開啟」。
   iPhone、iPad 要先在 Safari 按「分享」→「加入主畫面」，從主畫面的圖示打開網站才能開（iOS 16.4 以上）。

只有紀錄員以上能送通知，同一則只會送一次（兩台裝置記同一場也一樣）；練習紀錄和保留中的比賽不送。
資料庫只存瀏覽器給的推播地址，不存名字或 email。之後換了金鑰，每個人要重新按一次「開啟通知」。
