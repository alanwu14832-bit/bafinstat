// 沒網路也打得開紀錄比賽 (2026-12-23): a day at a field without a signal, in a real browser with the network really gone.
// An iPad signed in as a 紀錄員 opens the site once at home; at the field — no host, no database, the sign-in run out — it is
// opened cold, a scheduled game is recorded (the page thrown away and opened again in the middle of a plate appearance),
// finished and left waiting on the device (先存在這台), and a second game is started. Then the network comes back: the
// first game goes by itself, the second one syncs and is finished the usual way. What the database holds in the end is
// compared with the script. Then two tabs of one device, each left on another game, and side by side on a slow one: nothing
// of either game may go. The screens are also looked at on a phone and a computer. Exit code 1 when anything is off.
//   node tools/gamesim/offline.mjs <the built site> [folder for pictures]     (how to build it: README.md)
import { createRequire } from 'node:module'
const { chromium } = await import('playwright').catch(() => createRequire(`${process.cwd()}/`)('playwright'))
import { answerAsks } from './answer.mjs'
import { session, startCloud, startHost } from './offline-net.mjs'
const [dir, S] = process.argv.slice(2)   // (S: a folder for the pictures; none given, none taken)
const NAMES = ['王一', '林二', '陳三', '張四', '李五', '黃六', '吳七', '劉八', '蔡九', '楊十', '許甲', '鄭乙'], POS = ['SS', 'C', '1B', '2B', '3B', 'LF', 'CF', 'RF', 'P']
const date = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10), id = (n) => `G${date.replace(/-/g, '')}-0${n}`
const host = await startHost(dir, 4320)
const cloud = await startCloud(5410, {
  players: NAMES.map((name, i) => ({ name, number: String(i + 1), primary_pos: POS[i] ?? 'P', secondary_pos: null, bats: 'R', throws: 'R', status: null, note: null })),
  games: [{ id: id(1), date, time: '09:00', tournament: '聯賽', opponent: '政治', home_away: '主', venue: null, status: 'scheduled', updated_at: '2026-12-20T00:00:00+00:00' }],
  registrations: [{ season: Number(date.slice(0, 4)), tournament: '聯賽', players: NAMES, updated_at: '2026-12-20T00:00:00+00:00' }],
})
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {})
const fails = [], errs = []
const want = (ok, what) => { if (!ok) fails.push(what); console.log(`${ok ? '  ok ' : ' BAD '} ${what}`) }

const LINEUP = { field: Object.fromEntries(POS.map((x, i) => [x, NAMES[i]])), dh: '', order: NAMES.slice(0, 9), bench: NAMES.slice(9), gameId: '', regKey: '', reentry: false, updatedAt: new Date().toISOString() }
async function device(view) {
  const ctx = await b.newContext({ ...view, locale: 'zh-TW', timezoneId: 'Asia/Taipei' })
  ctx.setDefaultTimeout(8000)
  await ctx.addInitScript(([s, l]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('sb-localhost-auth-token', s); localStorage.setItem('bafin.lineup.v1', l) } }, [JSON.stringify(session()), JSON.stringify(LINEUP)])
  return ctx
}
/** a page of the site as somebody opens it: nothing of it was there before */
async function open(ctx, path = '/') {
  for (const old of ctx.pages()) await old.close()
  return tab(ctx, path)
}
/** one more beside those that are open */
async function tab(ctx, path) {
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
  const t = Date.now()
  await p.goto(host.base + path, { waitUntil: 'commit' }); await p.locator('main h1').first().waitFor()
  return { p, main: p.locator('main'), ms: Date.now() - t }
}
const cut = async (ctx) => { host.down(); cloud.down(); await ctx.setOffline(true) }
const back = async (ctx) => { host.up = true; cloud.up = true; await ctx.setOffline(false) }
const ready = (p, on = 'visible') => p.getByText('這台裝置沒有網路也打得開').waitFor({ state: on, timeout: 25_000 }).then(() => true, () => false)
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const picture = async (p, name) => { if (S) await p.screenshot({ path: `${S}/offline-${name}.png` }) }

// ---------------------------------------------------------------- the recording screen
const PITCH = { B: '壞球', CS: '好球・未揮', SS: '揮空', IP: '擊進場內' }
const pitch = async ({ p, main }, c) => { await answerAsks(p, main); await main.getByRole('button', { name: new RegExp('^' + PITCH[c]) }).first().click(); await p.waitForTimeout(60) }
const send = async ({ p, main }) => { await main.getByRole('button', { name: /^送出/ }).click(); await p.waitForTimeout(150) }
const strikeout = async (s) => { for (const c of ['CS', 'SS', 'SS']) await pitch(s, c); await send(s) }
/** hit into play: 一安 to 中外野, or a home run */
const hit = async (s, result, loc) => {
  await pitch(s, 'IP')
  await s.main.getByRole('button', { name: result, exact: true }).first().click(); await s.p.waitForTimeout(100)
  await s.main.getByRole('button', { name: new RegExp(`^${loc} `) }).first().click()
  await s.main.getByRole('button', { name: '平飛 L', exact: true }).click(); await s.p.waitForTimeout(60)
  await send(s)
}
const start = async ({ p, main }) => { await main.getByRole('button', { name: '開始紀錄' }).click(); await main.getByRole('button', { name: '結束比賽' }).waitFor({ timeout: 8000 }) }
const sheet = (p) => p.getByRole('dialog', { name: '結束比賽' })
const finish = async ({ p, main }, win) => {
  await main.getByRole('button', { name: '結束比賽' }).click(); await sheet(p).waitFor()
  await p.getByLabel('勝投').selectOption(win)
  await sheet(p).getByRole('button', { name: '儲存並結束' }).click()
}

// ---------------------------------------------------------------- at home: opened once with a network
const ipad = await device({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })
let s = await open(ipad, '/record')
want(await ready(s.p), '在家有網路打開一次：紀錄比賽寫「這台裝置沒有網路也打得開」')
await picture(s.p, '1-ready')

// ---------------------------------------------------------------- at the field: no network, the sign-in run out
await s.p.evaluate((x) => localStorage.setItem('sb-localhost-auth-token', x), JSON.stringify(session(-120)))
await cut(ipad)
s = await open(ipad)
want(s.ms < 4000, `沒有網路打開網站：${s.ms} 毫秒`)
await s.p.getByRole('navigation').getByRole('link', { name: '紀錄', exact: true }).last().click()
await s.main.getByRole('button', { name: '開始紀錄' }).waitFor({ timeout: 8000 })
want((await s.main.innerText()).includes('vs 政治'), '賽程那場已經帶入（政治）')
want((await s.main.getByText('王一').count()) > 0, '先發打線還在')
await start(s)
await strikeout(s); await strikeout(s); await hit(s, '一安', 8); await strikeout(s)          // 1 上: K K 一安 K
await strikeout(s); await pitch(s, 'B')                                                      // 1 下: K, then one ball to 林二
s = await open(ipad, '/record')                                                              // (the page is thrown away)
want(/1\s*壞|壞球[^\d]*1/.test((await s.main.innerText()).replace(/\s+/g, ' ')) || await s.main.getByRole('button', { name: '刪最後一球' }).count() > 0, '頁面被關掉再打開：記到一半的打席還在')
await hit(s, '全壘打', 7); await strikeout(s); await strikeout(s)                             // 林二 全壘打, K K
want(await s.main.getByText(/沒有網路：紀錄存在這台裝置/).first().waitFor().then(() => true, () => false), '狀態列寫「沒有網路：紀錄存在這台裝置」')
await finish(s, '蔡九')
want(await sheet(s.p).getByText(/可以先存在這台裝置/).first().waitFor({ timeout: 1500 }).then(() => true, () => false), '結束比賽：馬上說可以先存在這台裝置')
await sheet(s.p).getByRole('alert').waitFor()
await picture(s.p, '2-finish')
await sheet(s.p).getByRole('button', { name: '先存在這台' }).click()
await s.main.getByText('還沒上傳的比賽').waitFor()
want((await s.main.innerText()).includes('1：0 政治'), '這場在「還沒上傳的比賽」，比分 1：0')
want(!(await s.main.innerText()).includes('vs 政治（'), '賽程不再帶入同一場')
await picture(s.p, '3-waiting')

// the second game of the day, while the first one still waits
const against = async ({ main }, name) => {
  await main.getByLabel('對手', { exact: true }).last().fill(name)
  if (!(await main.getByLabel('杯賽').first().inputValue())) await main.getByLabel('杯賽').first().fill('聯賽')
}
await against(s, '東吳')
await start(s)
await strikeout(s); await hit(s, '一安', 8)
want(cloud.db.record_drafts.length === 0 && cloud.db.batting_pa.length + cloud.db.pitching_pa.length === 0, '到這裡雲端什麼都還沒有')

// ---------------------------------------------------------------- the network is back
await back(ipad)
const until = async (ok, ms = 40_000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 250))) if (ok()) return true; return false }
const game = (n) => cloud.db.games.find((g) => g.id === id(n)), rows = (t, n) => cloud.db[t].filter((r) => r.game_id === id(n))
want(await until(() => rows('pitching_pa', 1).length > 0), '接回網路：第一場自己上傳')
want(await until(() => cloud.db.record_drafts.some((d) => d.game_id === id(2))), '第二場的進度也同步了')
want(game(1)?.opponent === '政治' && game(1)?.winning_pitcher === '蔡九' && !game(1)?.status, `第一場：政治、勝投蔡九（${game(1)?.opponent}、${game(1)?.winning_pitcher}）`)
want(rows('pitching_pa', 1).map((r) => r.result).join(' ') === '三振 三振 一安 三振', `第一場對方打席：${rows('pitching_pa', 1).map((r) => r.result).join(' ')}`)
want(rows('batting_pa', 1).map((r) => r.result).join(' ') === '三振 全壘打 三振 三振', `第一場我隊打席：${rows('batting_pa', 1).map((r) => r.result).join(' ')}`)
want(JSON.stringify(rows('batting_pa', 1)[1]?.pitches) === '["B","IP"]', `林二的打席：${JSON.stringify(rows('batting_pa', 1)[1]?.pitches)}`)
await strikeout(s); await strikeout(s)
await finish(s, '')
await s.p.waitForURL(/\/games/, { timeout: 15_000 }).catch(() => undefined)
want(/\/games\?game=/.test(s.p.url()) || /\/games\//.test(s.p.url()), '第二場照常結束，打開比賽頁')
want(game(2)?.opponent === '東吳' && rows('pitching_pa', 2).length === 4, `第二場：${game(2)?.opponent}、對方 ${rows('pitching_pa', 2).length} 個打席`)
want(await until(() => cloud.db.record_drafts.length === 0, 15_000), '雲端沒有留下進行中的紀錄')
want(cloud.asNobody.length === 0, `沒有任何一次用「沒登入」的身分寫入${cloud.asNobody.length ? `：${cloud.asNobody.join('、')}` : ''}`)
await s.p.waitForTimeout(500)
want(await s.p.evaluate(() => !localStorage.getItem('bafin.record.waiting.v1') && !localStorage.getItem('bafin.record.draft.v1')), '裝置上沒有留下沒上傳的東西')
await ipad.close()

// ---------------------------------------------------------------- two tabs of one device: it keeps one progress, whichever records
{
  for (const t of ['games', 'batting_pa', 'pitching_pa', 'fielding_lines', 'record_drafts']) cloud.db[t] = []
  const ctx = await device({ viewport: { width: 1180, height: 820 } })
  const aside = async (t) => { await finish(t, ''); await sheet(t.p).getByRole('button', { name: '先存在這台' }).click({ timeout: 20_000 }); await t.main.getByText('還沒上傳的比賽').waitFor() }
  const front = async (t) => { await t.p.bringToFront(); await t.p.evaluate(() => window.dispatchEvent(new Event('focus'))); await t.p.waitForTimeout(300) }
  const one = (x) => (x ? `${x.game.opponent} ${x.batting.length + x.pitching.length}` : '沒有')
  const here = async (t) => { const [d, w] = await t.p.evaluate(() => ['bafin.record.draft.v1', 'bafin.record.waiting.v1'].map((k) => JSON.parse(localStorage.getItem(k) ?? 'null'))); return `在記：${one(d)}；等上傳：${(w ?? []).map((x) => one(x.state)).join('、') || '沒有'}` }
  const A = await open(ctx, '/record'); await ready(A.p); await cut(ctx)
  await against(A, '政治'); await start(A); await strikeout(A); await strikeout(A); await aside(A)
  await against(A, '東吳'); await start(A); await strikeout(A)
  const B = await tab(ctx, '/record'); await aside(B)
  await B.main.getByRole('listitem').filter({ hasText: '政治' }).getByRole('button', { name: '打開' }).click(); await B.p.waitForTimeout(300)
  await front(A); await pitch(A, 'B')                                                        // (A was left on 東吳)
  want((await here(A)) === '在記：政治 2；等上傳：東吳 1', `兩個分頁各停在一場：點了舊的那頁，兩場都還在（${await here(A)}）`)
  for (const t of [A, B]) await (await ctx.newCDPSession(t.p)).send('Emulation.setCPUThrottlingRate', { rate: 6 })
  for (let i = 0; i < 6; i++) await strikeout(i % 2 ? B : A)
  await B.p.waitForTimeout(1500)
  want((await here(B)) === '在記：政治 8；等上傳：東吳 1', `兩個視窗並排輪流記：一個打席都沒少（${await here(B)}）`)
  await back(ctx); await front(A)
  const has = (name) => { const g = cloud.db.games.find((x) => x.opponent === name); return g ? ['batting_pa', 'pitching_pa'].flatMap((t) => cloud.db[t]).filter((r) => r.game_id === g.id).length : 0 }
  want(await until(() => has('東吳') === 1), '接回網路：等著的那場自己上傳')
  await finish(A, ''); await A.p.waitForURL(/\/games/, { timeout: 30_000 }).catch(() => undefined)
  await B.p.waitForTimeout(3000)
  want(has('政治') === 8 && cloud.db.games.length === 2 && cloud.db.record_drafts.length === 0, `在一頁結束後，另一頁沒有再寫東西（政治 ${has('政治')} 個打席、${cloud.db.games.length} 場、進行中 ${cloud.db.record_drafts.length} 場）`)
  want(await B.main.getByRole('button', { name: '開始紀錄' }).count() > 0, '另一頁也回到空的紀錄比賽')
  await ctx.close()
}

// ---------------------------------------------------------------- the same screens on a phone and a computer
for (const [name, view] of [['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['desktop', { viewport: { width: 1440, height: 900 } }]]) {
  // (a day of its own for each: with the phone's game still there, the computer would rightly stop and ask)
  for (const t of ['batting_pa', 'pitching_pa', 'fielding_lines']) cloud.db[t] = cloud.db[t].filter((r) => r.game_id !== id(3))
  cloud.db.games = cloud.db.games.filter((g) => g.id !== id(1) && g.id !== id(3)).concat({ id: id(3), date, time: '13:00', tournament: '聯賽', opponent: '政治', home_away: '主', venue: null, status: 'scheduled', updated_at: '2026-12-20T00:00:00+00:00' })
  const ctx = await device(view)
  s = await open(ctx, '/record')
  want(await ready(s.p) && await sideways(s.p) <= 0, `${name}：離線狀態看得到、不會左右捲動`)
  await picture(s.p, `${name}-1`)
  await cut(ctx)
  s = await open(ctx, '/record')
  await start(s); await strikeout(s)
  await finish(s, ''); await sheet(s.p).getByRole('alert').waitFor(); await picture(s.p, `${name}-2`)
  want(await sideways(s.p) <= 0, `${name}：結束比賽的畫面不會左右捲動`)
  await sheet(s.p).getByRole('button', { name: '先存在這台' }).click(); await s.main.getByText('還沒上傳的比賽').waitFor(); await picture(s.p, `${name}-3`)
  want(await sideways(s.p) <= 0, `${name}：還沒上傳的比賽不會左右捲動`)
  await back(ctx)
  want(await s.main.getByText(/已上傳/).first().waitFor({ timeout: 40_000 }).then(() => true, () => false), `${name}：接回網路後寫「已上傳」`)
  await picture(s.p, `${name}-4`)
  await ctx.close()
}

await b.close(); await host.close(); await cloud.close()
if (errs.length) { fails.push(`網頁錯誤：${[...new Set(errs)].join(' / ')}`); console.log(fails[fails.length - 1]) }
console.log(fails.length ? `\n${fails.length} 項不符` : '\n全部相符')
process.exitCode = fails.length ? 1 : 0
