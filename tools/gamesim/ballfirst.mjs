import { createRequire } from 'node:module'
const { chromium } = await import('playwright').catch(() => createRequire(`${process.cwd()}/`)('playwright'))
// 先點擊球、網站判斷結果 (2026-12-13): on /record?practice=1, 擊進場內 → 落點／軌跡 → 打者到哪 works the result out
// (一安; 內滾 → a runner 壘死 → 雙殺; a fly with no 落點 is asked for, then 外飛), at 1280 and 390 px. Screenshots with an out dir.
const URL = process.env.GAMESIM_URL ?? 'http://localhost:4173', OUT = process.argv[2]
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {})
const fails = []
for (const vp of [{ w: 1280, h: 1000 }, { w: 390, h: 844 }]) {
  const p = await b.newPage({ viewport: { width: vp.w, height: vp.h } })
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
  const main = p.locator('main')
  await p.goto(`${URL}/lineup`, { waitUntil: 'networkidle' })
  const names = (await p.locator('select[aria-label="DH 指定打擊"] option').allTextContents()).filter((t) => t && !t.includes('不用')).map((t) => t.replace(/（.*$/, ''))
  const pos = ['SS', 'C', '1B', '2B', '3B', 'LF', 'CF', 'RF', 'P']
  await p.evaluate(({ L }) => { localStorage.removeItem('bafin.record.practice.v1'); localStorage.setItem('bafin.lineup.v1', JSON.stringify(L)) },
    { L: { field: Object.fromEntries(pos.map((x, i) => [x, names[i]])), dh: '', order: names.slice(0, 9), bench: [], gameId: '', regKey: '', reentry: false, updatedAt: new Date().toISOString() } })
  await p.goto(`${URL}/record?practice=1`, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: '開始練習', exact: true }).click(); await p.waitForTimeout(300)
  const side = async () => { const g = main.getByRole('group', { name: '對方打者左打或右打' }); if (await g.count()) { await g.getByRole('button', { name: '右打', exact: true }).click(); await p.waitForTimeout(120) } }
  const ip = async () => { await side(); await main.getByRole('button', { name: /^擊進場內/ }).first().click(); await p.waitForTimeout(250) }
  const loc = (re) => main.getByRole('group', { name: '落點' }).getByRole('button', { name: re }).first().click()
  const traj = (n) => main.getByRole('group', { name: '軌跡' }).getByRole('button', { name: n }).click()
  const to = (n) => main.getByRole('group', { name: '打者到哪' }).getByRole('button', { name: n, exact: true }).click()
  const head = async () => (await main.getByText(/自動判斷：/).first().locator('..').innerText().catch(() => '')).replace(/\s+/g, ' ')
  const send = async () => { await main.getByRole('button', { name: /^送出/ }).click(); await p.waitForTimeout(300) }
  const want = async (label, re) => { const h = await head(); if (!re.test(h)) fails.push(`${vp.w} ${label}: 「${h}」`) }

  // 1. single to centre
  await ip(); if (OUT) await p.screenshot({ path: `${OUT}/ball-${vp.w}-1-panel.png`, fullPage: vp.w < 500 })
  await loc(/^8 CF/); await traj('平飛 L'); await to('1B'); await p.waitForTimeout(200)
  await want('一安', /^一安/); if (OUT) await p.screenshot({ path: `${OUT}/ball-${vp.w}-2-auto.png`, fullPage: vp.w < 500 }); await send()
  // 2. grounder to short, batter out, then runner out too -> 雙殺
  await ip(); await loc(/^6 SS/); await traj('滾地 G'); await to('出局'); await p.waitForTimeout(200)
  await want('內滾', /^內滾/)
  await main.getByRole('button', { name: '壘死', exact: true }).first().click(); await p.waitForTimeout(300)
  await want('雙殺', /^雙殺/); if (OUT) await p.screenshot({ path: `${OUT}/ball-${vp.w}-3-dp.png`, fullPage: vp.w < 500 }); await send()
  // 3. ask: fly, batter out, no 落點
  await ip(); await traj('飛球 F'); await to('出局'); await p.waitForTimeout(200)
  if (!(await main.getByText(/判斷不出結果：先點落點/).count())) fails.push(`${vp.w} 沒有提醒先點落點`)
  if (OUT) await p.screenshot({ path: `${OUT}/ball-${vp.w}-4-ask.png`, fullPage: vp.w < 500 })
  await loc(/^8 CF/); await p.waitForTimeout(200); await want('外飛', /^外飛/); await send()
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem('bafin.record.practice.v1')))
  const rows = d.pitching.length ? d.pitching : d.batting
  const got = rows.map((r) => `${r.result}/${r.loc}/${r.traj}/${r.code ?? ''}`).join(' ')
  if (got !== '一安/8/L/I 雙殺/6/G/II 外飛/8/F/III') fails.push(`${vp.w} 存下來的是 ${got}`)
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fails.push(`${vp.w} 會左右捲動`)
  if (errs.length) fails.push(`${vp.w} 頁面錯誤 ${errs.join('/')}`)
  await p.close()
}
await b.close()
if (fails.length) { console.log('FAIL\n' + fails.map((f) => `・${f}`).join('\n')); process.exit(1) }
console.log('先點擊球：全部相符')
