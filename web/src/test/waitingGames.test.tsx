/**
 * 先存在這台 (2026-12-23, with 「沒網路也打得開紀錄比賽」): a game finished without a network waits on the device and goes by
 * itself; the page is free for the next game of the day. Before, the first of two games held the only place there is, and
 * could only be thrown away. And a sign-in that ends in the middle of a game no longer closes the page.
 * The cloud's tables and the clock are stand-ins; the page, the store and what lies between are the real ones.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import type { BattingPA, Dataset, Game, PitchingPA } from '../data/types'
import type { RecordState } from '../record/model'

interface Rows { game?: Game; batting: BattingPA[]; pitching: PitchingPA[] }
const net = vi.hoisted(() => ({ down: false, lose: false, hang: '', refuse: '', release: [] as Array<() => void> }))
const cloud = vi.hoisted(() => ({ drafts: {} as Record<string, { at: string; by: string; state: unknown }>, games: {} as Record<string, unknown>, saves: [] as string[], pushes: [] as string[] }))
const copy = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T)
const wire = async (name: string) => {
  if (net.hang === name) await new Promise<void>((r) => net.release.push(r))
  if (net.down) throw new Error('TypeError: Failed to fetch')
  if (net.refuse === name) throw new Error('儲存比賽: 你的帳號不在紀錄員名單')
}
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchDraftHead: async (id: string) => { await wire('head'); const d = cloud.drafts[id], s = d?.state as RecordState; return d ? { at: d.at, by: d.by, stateAt: s.updatedAt ?? null, device: s.device ?? null } : null },
  saveCloudDraft: async (id: string, state: RecordState, _email: string, c: { at: string; seen?: string | null }) => {
    await wire('draft')
    if (c.seen && cloud.drafts[id]?.at !== c.seen) return 'moved'
    cloud.drafts[id] = { at: c.at, by: '小明', state: copy(state) }
    return true
  },
  listCloudDrafts: async () => { await wire('list'); return Object.entries(cloud.drafts).map(([id, d]) => ({ game_id: id, state: copy(d.state), updated_at: d.at, updated_by: d.by })) },
  deleteCloudDraft: async (id: string, at?: string) => { await wire('delete'); if (!at || cloud.drafts[id]?.at === at) delete cloud.drafts[id] },
  fetchCloudGame: async (id: string) => { await wire('rows'); return copy((cloud.games[id] as Rows | undefined) ?? { batting: [], pitching: [] }) },
  pushCloudDataset: async (ds: Dataset) => {
    await wire('save')
    cloud.saves.push(ds.games[0].id)
    cloud.games[ds.games[0].id] = copy({ game: ds.games[0], batting: ds.batting, pitching: ds.pitching })
    if (net.lose) { net.lose = false; throw new Error('TypeError: Load failed') }
    return { games: 1, skipped: 0, dropped: [] }
  },
}))
vi.mock('../lib/push', async (orig) => ({ ...(await orig<typeof import('../lib/push')>()), sendPush: async (m: { key?: string }) => { cloud.pushes.push(String(m.key ?? '')) } }))

import '../record/sendWaiting'
import { RecordPage } from '../pages/Record'
import { RequireLevel } from '../components/layout/Gate'
import { useAccess } from '../hooks/useAccess'
import { useSendWaiting } from '../hooks/useSendWaiting'
import { useDataStore } from '../store/data'
import { normalizeGameEdit } from '../data/edit'
import { hasDraft, isGone, markGone, readDraft, writeDraft } from '../record/draft'
import { keepBase, setSeen } from '../record/oneDevice'
import { commitPA, defaultPlan, newGame, toGameEdit } from '../record/model'
import { putWaiting, rereadWaiting, waiting } from '../record/waitingList'
import { answered } from './answered'

Element.prototype.scrollIntoView ??= () => {}
const G1 = 'G20261222-01', G2 = 'G20261222-02', T0 = '2026-12-22T05:00:00.000Z'
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = { id: G1, date: '2026-12-22', tournament: '聯賽', opponent: '政大', homeAway: '主' as const }
/** `n` singles off our pitcher */
const played = (n: number, at = T0, g: Partial<Game> = {}): RecordState => {
  let s = newGame({ ...game, ...g }, lineup, '甲')
  for (let i = 0; i < n; i++) s = commitPA({ ...s, pitches: ['S', 'IP'] }, defaultPlan({ ...s, pitches: ['S', 'IP'] }, '一安'))
  return { ...answered(s), updatedAt: at }
}
const rowsOf = (s: RecordState, extra: Partial<Game> = {}): Rows => {
  const { games, batting, pitching } = normalizeGameEdit([], toGameEdit(s, extra)).fragment
  return copy({ game: { ...games[0], ...extra }, batting, pitching })
}
const inCloud = (id: string) => cloud.games[id] as Rows | undefined
/** the page as the site shows it: behind its gate, the shell's sender beside it */
function Site() {
  useSendWaiting()
  const access = useAccess()
  return <RequireLevel level={2} open={access.level < 2 && (hasDraft() || waiting().games.length > 0)}><RecordPage /></RequireLevel>
}
const mount = () => render(<MemoryRouter initialEntries={['/record']}><Routes><Route path="/record" element={<Site />} /><Route path="/games" element={<p>比賽頁</p>} /></Routes></MemoryRouter>)
const pass = async (ms: number) => { for (let left = ms; left > 0; left -= 250) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(250, left)) }) }
const open = async (s: RecordState) => { writeDraft(s); mount(); await pass(1500) }
/** the game went on: as if it had been recorded on this page */
const later = async (s: RecordState) => { writeDraft(s); await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }); await pass(300) }
const press = async (name: string | RegExp, i = 0) => { await act(async () => { fireEvent.click(screen.getAllByRole('button', { name })[i]) }); await pass(100) }
const ball = () => fireEvent.click(screen.getByRole('button', { name: /^壞球/ }))
const online = async () => { net.down = false; await act(async () => { window.dispatchEvent(new Event('online')) }); await pass(1000) }
const sheet = () => screen.getByRole('dialog', { name: '結束比賽' })
/** 結束比賽, 甲 the 敗投 */
const finish = async (loss = true) => {
  fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
  if (loss) fireEvent.change(within(sheet()).getAllByRole('combobox')[1], { target: { value: '甲' } })
  await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: /儲存並結束|再試一次/ })) })
}
const aside = () => act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: '先存在這台' })) })
const before = useDataStore.getState()
const setCloud = (c: object, more: object = {}) => useDataStore.setState({ ...more, cloud: { ...useDataStore.getState().cloud, ...c } })
const loadCloud = async () => {
  try {
    await wire('all')
    const all = copy(Object.values(cloud.games)) as Rows[]
    setCloud({ status: 'ready', error: null }, { base: { ...useDataStore.getState().base, games: [...schedule.filter((g) => !cloud.games[g.id]), ...all.flatMap((g) => (g.game ? [g.game] : []))], batting: all.flatMap((g) => g.batting), pitching: all.flatMap((g) => g.pitching) } })
  } catch (e) { setCloud({ status: 'error', error: (e as Error).message }) }
}
let schedule: Game[] = []
let asked: string[] = []
const recorder = { user: { id: 'u1', email: 'a@b.c' } as User, isEditor: true, role: 'recorder', authReady: true }
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], now: new Date('2026-12-22T05:10:00.000Z') })
  Object.assign(net, { down: false, lose: false, hang: '', refuse: '', release: [] })
  Object.assign(cloud, { drafts: {}, games: {}, saves: [], pushes: [] }); schedule = []; asked = []
  localStorage.clear(); setSeen(null); keepBase(null); rereadWaiting()
  setCloud({ configured: true, status: 'ready', error: null, ...recorder }, { loadCloud, base: { roster: [], games: [], batting: [], pitching: [], fielding: [] } })
  vi.spyOn(window, 'confirm').mockImplementation((t) => { asked.push(String(t)); return true })
  vi.spyOn(window, 'alert').mockImplementation(() => undefined)
})
afterEach(() => { cleanup(); localStorage.clear(); setSeen(null); keepBase(null); rereadWaiting(); useDataStore.setState({ cloud: before.cloud, base: before.base, loadCloud: before.loadCloud }); vi.restoreAllMocks(); vi.useRealTimers() })

describe('結束比賽 without a network', () => {
  it('waits on this device, and goes by itself once there is one', async () => {
    net.down = true
    await open(played(4))
    await finish()
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('沒有網路，還沒存到雲端。可以先存在這台裝置：回到有網路的地方再打開網站，就會自動上傳。')
    await aside(); await pass(500)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: '開始紀錄' })).toBeInTheDocument()
    expect(screen.getByText(/12\/22.*0：1 政大/)).toBeInTheDocument()
    expect(screen.getByText('存在這台裝置：回到有網路的地方再打開網站，就會自動上傳')).toBeInTheDocument()
    expect(readDraft()).toBeNull()
    expect(waiting().games).toHaveLength(1)
    // (the page closed and opened again meanwhile)
    cleanup(); mount(); await pass(1500)
    expect(screen.getByText('還沒上傳的比賽')).toBeInTheDocument()
    await online(); await pass(1000)
    expect(inCloud(G1)?.pitching).toHaveLength(4)
    expect(inCloud(G1)?.game).toMatchObject({ losingPitcher: '甲' })
    expect(waiting().games).toEqual([])
    expect(screen.queryByText('還沒上傳的比賽')).toBeNull()
    expect(screen.getByText(/12\/22 vs 政大 已上傳/)).toBeInTheDocument()
    expect(localStorage.getItem('bafin.record.waiting.v1')).toBeNull()
  })

  it('takes the progress that was in the cloud out of it', async () => {
    await open(played(3))
    expect(cloud.drafts[G1]).toBeDefined()
    net.down = true
    ball(); await pass(1500)
    await finish(); await aside(); await pass(500)
    expect(cloud.drafts[G1]).toBeDefined()
    await online(); await pass(1000)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    expect(cloud.drafts).toEqual({})
    expect(screen.queryByText(/另一台裝置/)).toBeNull()
  })

  it('leaves room for the next game of the day, under a number of its own; the first goes while that one is being recorded', async () => {
    schedule = [{ ...game, status: 'scheduled' }]
    setCloud({}, { base: { ...useDataStore.getState().base, games: schedule } })
    net.down = true
    mount(); await pass(500)
    const offered = () => screen.queryByText(/^2026-12-22.*vs 政大$/)
    expect(offered()).toBeInTheDocument()
    cleanup()
    await open(played(4))
    await finish(); await aside(); await pass(500)
    // (the game that waits is not offered again)
    expect(screen.getByText('還沒上傳的比賽')).toBeInTheDocument()
    expect(offered()).toBeNull()
    cleanup()
    await open(played(1, '2026-12-22T07:00:00.000Z', { id: G2, opponent: '清大' }))
    ball(); await pass(1300)
    expect(cloud.games).toEqual({})
    await online(); await pass(16_000)
    expect(inCloud(G1)?.game).toMatchObject({ opponent: '政大', losingPitcher: '甲' })
    expect(inCloud(G2)?.game).toMatchObject({ opponent: '清大' })
    expect(inCloud(G2)?.pitching).toHaveLength(1)
    expect(readDraft()?.game.id).toBe(G2)
    expect((cloud.drafts[G2]?.state as RecordState).pitches).toEqual(['B'])
    expect(cloud.drafts[G1]).toBeUndefined()
    ball(); await pass(1300)
    expect((cloud.drafts[G2]?.state as RecordState).pitches).toEqual(['B', 'B'])
  })

  it('a game started after one that waits gets the next number, not the same one', async () => {
    net.down = true
    await open(played(2))
    await finish(false); await aside(); await pass(500)
    const { numbersHere } = await import('../record/waitingList')
    expect(numbersHere()).toEqual([G1])
  })

  it('a network that does not answer: it may wait after five seconds, and the try still under way changes nothing any more', async () => {
    await open(played(4))
    net.hang = 'head'
    await finish()
    await pass(3000)
    expect(within(sheet()).queryByRole('button', { name: '先存在這台' })).toBeNull()
    await pass(3000)
    expect(within(sheet()).getByRole('status')).toHaveTextContent('網路很慢，還在試')
    await aside(); await pass(500)
    expect(screen.getByRole('button', { name: '開始紀錄' })).toBeInTheDocument()
    net.hang = ''; for (const r of net.release.splice(0)) r()
    await pass(1000); await online(); await pass(1000)
    expect(screen.queryByText('比賽頁')).toBeNull()        // (the recorder is not taken to another page)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    expect(cloud.drafts).toEqual({})
    expect(waiting().games).toEqual([])
    expect(cloud.pushes.filter((k) => /end|終場|final/i.test(k)).length).toBeLessThanOrEqual(1)
  })

  it('a save whose answer got lost is this device\'s own: no question, one game', async () => {
    await open(played(4))
    ball(); await pass(1300)
    net.lose = true
    await finish(); await pass(300)
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('沒有網路')
    await aside(); await pass(1500)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    expect(inCloud(G1)?.pitching.map((p) => p.result ?? '')).toEqual(['一安', '一安', '一安', '一安', '未完成打席'])
    expect(waiting().games).toEqual([])
    expect(cloud.drafts).toEqual({})
  })

  it('a fix made in 修改資料 on another device meanwhile is kept', async () => {
    await open(played(4))
    net.down = true
    await finish(); await aside(); await pass(500)
    inCloud(G1)!.pitching[0].speeds = [128, 131]
    await online(); await pass(1000)
    expect(inCloud(G1)?.pitching[0].speeds).toEqual([128, 131])
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })
})

describe('when the cloud has something else', () => {
  it('another game under that number: this one gets the next free one, and that is said', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    cloud.games[G1] = rowsOf(played(2, T0, { opponent: '東吳' }), { losingPitcher: '甲' })
    await online(); await pass(1500)
    expect(inCloud(G1)?.game?.opponent).toBe('東吳')
    expect(inCloud(G1)?.pitching).toHaveLength(2)
    expect(inCloud(G2)?.game).toMatchObject({ opponent: '政大', losingPitcher: '甲' })
    expect(waiting().games).toEqual([])
    expect(screen.getByText(/G20261222-01 已經是另一場（vs 東吳），這場改用 G20261222-02/)).toBeInTheDocument()
  })

  it('the same game kept by two people who wrote the opponent in two ways: asked, not saved twice', async () => {
    net.down = true
    await open(played(14))
    await finish(); await aside(); await pass(500)
    cloud.games[G1] = rowsOf(played(13, T0, { opponent: '政治大學' }), { losingPitcher: '甲', endTime: '15:00' })
    await online(); await pass(1500)
    expect(Object.keys(cloud.games)).toEqual([G1])
    expect(inCloud(G1)?.pitching).toHaveLength(13)
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
    await press('處理'); await pass(1500)
    expect(screen.getByText(/雲端的這場：vs 政治大學、/)).toHaveTextContent('13 個打席')
  })

  it('another recorder finished the game while this device had only ever been answered "nothing there": never written over', async () => {
    // (the check got its answer, the save after it did not)
    net.hang = 'save'
    await open(played(4))
    net.down = true; net.hang = ''; for (const r of net.release.splice(0)) r()
    await pass(1000)
    expect(cloud.games).toEqual({})
    await finish(); await aside(); await pass(500)
    const theirs = rowsOf(played(3), { winningPitcher: '乙', endTime: '15:10' })
    theirs.pitching.forEach((p) => { p.result = '三振' })
    cloud.games[G1] = copy(theirs); cloud.saves = []
    await online(); await pass(1500)
    expect(cloud.saves).toEqual([])
    expect(inCloud(G1)).toEqual(theirs)
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
  })

  it('nor when it holds the very plate appearances of the save that got no answer, and more: those were never sent from here', async () => {
    net.hang = 'save'
    await open(played(5))
    net.down = true; net.hang = ''; for (const r of net.release.splice(0)) r()
    await pass(1000)
    // (the game went on without a network; the other recorder typed the speeds from the sixth on)
    await later(played(14, '2026-12-22T06:30:00.000Z'))
    await finish(); await aside(); await pass(500)
    const theirs = rowsOf(played(14), { winningPitcher: '乙', endTime: '15:10' })
    theirs.pitching.forEach((p, i) => { if (i > 4) p.speeds = [120 + i, 121 + i] })
    cloud.games[G1] = copy(theirs); cloud.saves = []
    await online(); await pass(5000)
    expect(cloud.saves).toEqual([])
    expect(inCloud(G1)).toEqual(theirs)
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
  })

  it('nor when somebody else finished it with no more than that save had', async () => {
    net.hang = 'save'
    await open(played(5))
    net.down = true; net.hang = ''; for (const r of net.release.splice(0)) r()
    await pass(1000)
    await finish(); await aside(); await pass(500)
    const theirs = rowsOf(played(5), { winningPitcher: '乙', endTime: '15:10' })
    cloud.games[G1] = copy(theirs); cloud.saves = []
    await online(); await pass(5000)
    expect(cloud.saves).toEqual([])
    expect(inCloud(G1)).toEqual(theirs)
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
  })

  it.each([0, 3])('the next number is that of a game another device is recording (%i plate appearances so far): this one gets the one after', async (n) => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    cloud.games[G1] = rowsOf(played(2, T0, { opponent: '東吳' }), { losingPitcher: '甲' })
    const theirs = { ...played(n, '2026-12-22T05:20:00.000Z', { id: G2, opponent: '清大' }), device: 'the-other-one' }
    cloud.drafts[G2] = { at: '2026-12-22T05:20:01.000Z', by: '小華', state: copy(theirs) }
    if (n) cloud.games[G2] = rowsOf(theirs)
    await online(); await pass(1500)
    expect(waiting().games).toEqual([])
    expect(inCloud('G20261222-03')?.game).toMatchObject({ opponent: '政大', losingPitcher: '甲' })
    expect(inCloud(G2)?.pitching ?? []).toHaveLength(n)
    expect(Object.keys(cloud.drafts)).toEqual([G2])
    expect(screen.getByText(/G20261222-01 已經是另一場（vs 東吳），這場改用 G20261222-03/)).toBeInTheDocument()
  })

  it('the next number holds this very game, kept by somebody else too: asked, not saved twice', async () => {
    net.down = true
    await open(played(14))
    await finish(); await aside(); await pass(500)
    cloud.games[G1] = rowsOf(played(2, T0, { opponent: '東吳' }), { losingPitcher: '甲' })
    cloud.games[G2] = rowsOf(played(14, T0, { id: G2 }), { losingPitcher: '甲', endTime: '15:00' })
    await online(); await pass(1500)
    expect(Object.keys(cloud.games)).toEqual([G1, G2])
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
    await press('處理'); await pass(1500)
    expect(screen.getByText('這場已經在另一台裝置結束')).toBeInTheDocument()
    expect(readDraft()?.game.id).toBe(G2)
    expect(Object.keys(cloud.games)).toEqual([G1, G2])
  })

  it('a field left empty in 結束比賽 takes nothing away: the 敗投 put in meanwhile stays', async () => {
    await open(played(4))
    net.down = true
    await finish(false); await aside(); await pass(500)
    inCloud(G1)!.game!.losingPitcher = '甲'
    await online(); await pass(1000)
    expect(cloud.saves.length).toBeGreaterThan(1)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })

  it('what 修改資料 did there and this one could not take in is said', async () => {
    await open(played(4))
    net.down = true
    await finish(); await aside(); await pass(500)
    inCloud(G1)!.pitching.push(copy(inCloud(G1)!.pitching[0]))
    // (more plate appearances than here, the progress in the cloud still this device's: put in with 修改資料)
    await online(); await pass(4500)
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
    cleanup(); localStorage.clear(); rereadWaiting(); setSeen(null); keepBase(null); Object.assign(cloud, { drafts: {}, games: {}, saves: [] })
    await open(played(4))
    net.down = true
    await finish(); await aside(); await pass(500)
    const rows = inCloud(G1)!.pitching
    rows.shift()
    await online(); await pass(1500)
    expect(screen.getByText(/加了、刪了或移動了打席，沒有收進來/)).toBeInTheDocument()
    expect(inCloud(G1)?.pitching).toHaveLength(4)
  })

  it('this device\'s progress was to go over the cloud\'s: the one that is there goes with it', async () => {
    await open(played(2))
    const theirs = { ...played(6, '2026-12-22T06:00:00.000Z'), device: 'the-other-one' }
    cloud.drafts[G1] = { at: '2026-12-22T06:00:00.000Z', by: '小華', state: copy(theirs) }
    cloud.games[G1] = rowsOf(theirs)
    ball(); await pass(1500)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    net.down = true
    await press('用這台的進度取代雲端'); await pass(1000)
    await finish(); await aside(); await pass(500)
    await online(); await pass(1500)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    expect(inCloud(G1)?.pitching).toHaveLength(3)   // (two, and the plate appearance under way)
    expect(cloud.drafts).toEqual({})
  })

  it('another device went on with it: nothing is written, and the recorder is asked in the page', async () => {
    await open(played(2))
    net.down = true
    await finish(); await aside(); await pass(500)
    const theirs = { ...played(6, '2026-12-22T06:00:00.000Z'), device: 'the-other-one' }
    cloud.drafts[G1] = { at: '2026-12-22T06:00:00.000Z', by: '小華', state: copy(theirs) }
    cloud.games[G1] = rowsOf(theirs)
    cloud.saves = []
    await online(); await pass(1000)
    expect(screen.getByText('另一台裝置也有這場的紀錄，要你決定用哪一份')).toBeInTheDocument()
    expect(cloud.saves).toEqual([])
    await pass(65_000)
    expect(cloud.saves).toEqual([])
    await press('處理'); await pass(2000)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(waiting().games).toEqual([])
    expect(inCloud(G1)?.pitching).toHaveLength(6)
  })

  it('a refusal is said and not tried over and over; 再試一次 sends it', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    net.refuse = 'save'
    await online(); await pass(1000)
    expect(screen.getByText(/沒有存成功：.*不在紀錄員名單/)).toBeInTheDocument()
    net.refuse = ''
    await pass(65_000)
    expect(inCloud(G1)).toBeUndefined()
    await press('再試一次'); await pass(500)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })

  it('and it goes by itself after a while (a database that was waking up)', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    net.refuse = 'save'
    await online(); await pass(1000)
    net.refuse = ''
    await pass(150_000)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    expect(waiting().games).toEqual([])
  })

  it('no room on the device for what the next try has to know: not sent, and said; it goes once there is some', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    const real = Storage.prototype.setItem
    let full = true
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) { if (full && k === 'bafin.record.waiting.v1') throw new DOMException('full', 'QuotaExceededError'); real.call(this, k, v) })
    await online(); await pass(1000)
    expect(cloud.saves).toEqual([])
    expect(screen.getByText(/沒有存成功：這台裝置的空間滿了/)).toBeInTheDocument()
    expect(waiting().games).toHaveLength(1)
    full = false
    await press('再試一次'); await pass(500)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })

  it('its progress stays in the cloud when that got no answer, and comes out the next time the site is open', async () => {
    await open(played(4))
    expect(cloud.drafts[G1]).toBeDefined()
    net.refuse = 'delete'
    await finish(); await pass(1000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(cloud.drafts[G1]).toBeDefined()
    cleanup(); rereadWaiting(); net.refuse = ''
    mount(); await pass(1500)
    expect(cloud.drafts).toEqual({})
    expect(localStorage.getItem('bafin.record.left.v1')).toBeNull()
  })
})

describe('a save of the progress still on its way when the game is finished', () => {
  // (the page is closed before that save is answered, or given up on: up to half a minute)
  const left = () => Object.keys(JSON.parse(localStorage.getItem('bafin.record.left.v1') ?? '{}') as object)
  const closed = async () => {
    expect(cloud.drafts[G1]).toBeDefined()
    expect(left()).toEqual([G1])
    cleanup(); rereadWaiting(); net.refuse = ''; net.hang = ''
    mount(); await pass(1500)
    expect(cloud.drafts).toEqual({})
    // (what a closed page was waiting for goes with it; here the old one's request is still there: it fails)
    net.down = true; for (const r of net.release.splice(0)) r()
    await pass(500); net.down = false; await pass(35_000)
    expect(left()).toEqual([])
  }

  it('the finished game does not go on reading 比賽進行中 when the page is closed right after', async () => {
    await open(played(6))
    net.hang = 'draft'; ball(); await pass(1500)
    net.refuse = 'delete'
    await finish(); await pass(9000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    await closed()
  })

  it('nor when that save goes in after its progress was taken out', async () => {
    // (the very first save of a game: nothing says which copy it goes over, so it goes in whatever is there)
    net.hang = 'draft'
    await open(played(6))
    await finish(); await pass(9000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(left()).toEqual([G1])
    net.hang = ''; for (const r of net.release.splice(0)) r()
    await pass(1500)
    expect(cloud.drafts).toEqual({})
    expect(left()).toEqual([])
  })

  it('nor one that was put aside first', async () => {
    await open(played(6))
    net.hang = 'draft'; ball(); await pass(1500)
    net.refuse = 'delete'
    await finish(); await pass(5500)   // (結束比賽 waits for that save; it may be put aside from the fifth second on)
    await aside(); await pass(3000)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    await closed()
  })
})

describe('a game that waits', () => {
  it('opens again to go on with it: what 結束比賽 was told is still there', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    await press('打開'); await pass(300)
    expect(waiting().games).toEqual([])
    expect(readDraft()?.pitching).toHaveLength(4)
    ball(); await pass(1300)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect((within(sheet()).getAllByRole('combobox')[1] as HTMLSelectElement).value).toBe('甲')
  })

  it('opened again while the site was still reading the cloud: the old copy does not go', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    setCloud({ status: 'error' })
    net.down = false; net.hang = 'all'
    await act(async () => { window.dispatchEvent(new Event('online')) }); await pass(500)
    expect(net.release).toHaveLength(1)
    await press('打開'); await pass(300)
    net.hang = ''; for (const r of net.release.splice(0)) r()
    ball(); await pass(3000)
    expect(waiting().games).toEqual([])
    expect(inCloud(G1)?.game?.losingPitcher).toBeUndefined()   // (not finished: it is being gone on with)
    expect((cloud.drafts[G1].state as RecordState).pitches).toEqual(['B'])
  })

  it('is not offered as one in progress on another device', async () => {
    await open(played(6))
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }); await pass(500)   // (the list of those is read)
    net.down = true
    await finish(); await aside(); await pass(500)
    expect(screen.getByText('還沒上傳的比賽')).toBeInTheDocument()
    expect(screen.queryByText('雲端有進行中的比賽')).toBeNull()
    expect(screen.queryByRole('button', { name: '接續' })).toBeNull()
    // (nor once it was sent, the page still open: its progress is no longer there)
    await online(); await pass(5000)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
    expect(cloud.drafts).toEqual({})
    expect(screen.queryByText('雲端有進行中的比賽')).toBeNull()
  })

  it('opened again at home for a forgotten batter: the game still ended when it did', async () => {
    const hhmm = (at: string) => new Date(at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
    const times = () => [...sheet().querySelectorAll('input')].map((i) => i.value)
    const FIRST = '2026-12-22T05:00:00.000Z', LAST = '2026-12-22T07:20:00.000Z'
    vi.setSystemTime(new Date('2026-12-22T07:25:00.000Z'))
    net.down = true
    await open({ ...played(9, LAST), startedAt: FIRST, firstPitchAt: FIRST, lastPlayAt: LAST })
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect(times()).toEqual([hhmm(FIRST), hhmm(LAST)])
    // (the umpire's last call was a quarter of an hour later)
    const END = hhmm('2026-12-22T07:35:00.000Z')
    fireEvent.change([...sheet().querySelectorAll('input')][1], { target: { value: END } })
    await press('再想想'); await pass(1000)
    await finish(); await aside(); await pass(500)
    vi.setSystemTime(new Date('2026-12-22T10:30:00.000Z'))
    await press('打開'); await pass(300)
    for (const name of [/^好球・未揮/, /^揮空/, /^揮空/, /^送出/]) await press(name)
    expect(readDraft()?.pitching).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect(times()).toEqual([hhmm(FIRST), END])
  })

  it('opened again and played on, the rain over: it ended when that did', async () => {
    const hhmm = (at: string) => new Date(at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
    const FIRST = '2026-12-22T05:00:00.000Z', RAIN = '2026-12-22T06:10:00.000Z', LAST = '2026-12-22T07:20:00.000Z'
    vi.setSystemTime(new Date('2026-12-22T06:12:00.000Z'))
    net.down = true
    await open({ ...played(9, RAIN), startedAt: FIRST, firstPitchAt: FIRST, lastPlayAt: RAIN })
    await finish(); await aside(); await pass(500)
    vi.setSystemTime(new Date('2026-12-22T07:25:00.000Z'))
    await press('打開'); await pass(300)
    await later({ ...played(12, LAST), startedAt: FIRST, firstPitchAt: FIRST, lastPlayAt: LAST })
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect([...sheet().querySelectorAll('input')].map((i) => i.value)).toEqual([hhmm(FIRST), hhmm(LAST)])
    expect((within(sheet()).getAllByRole('combobox')[1] as HTMLSelectElement).value).toBe('甲')
  })

  const reopened = async (then: RecordState) => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    await press('打開'); await pass(300)
    writeDraft(then); await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }); await pass(300)
    expect(readDraft()?.pitching).toHaveLength(then.pitching.length)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    return (within(sheet()).getAllByRole('combobox')[1] as HTMLSelectElement).value
  }
  it('a forgotten batter added: 敗投 stays, they are ahead as before', async () => { expect(await reopened(played(5, '2026-12-22T05:20:00.000Z'))).toBe('甲') })
  it('nobody is ahead any more: 勝敗投 are asked again', async () => { expect(await reopened(played(2, '2026-12-22T05:20:00.000Z'))).toBe('') })
  it('a sheet that was only looked at in the middle of a game keeps nothing once the game goes on', async () => {
    await open(played(4))
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    fireEvent.change(within(sheet()).getAllByRole('combobox')[1], { target: { value: '甲' } })
    fireEvent.click(within(sheet()).getByRole('button', { name: '再想想' }))
    writeDraft(played(5, '2026-12-22T05:20:00.000Z')); await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }); await pass(300)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect((within(sheet()).getAllByRole('combobox')[1] as HTMLSelectElement).value).toBe('')
  })

  it('no room on the device: it stays in the page, and that is said', async () => {
    net.down = true
    await open(played(4))
    await finish()
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) { if (k === 'bafin.record.waiting.v1') throw new DOMException('full', 'QuotaExceededError'); real.call(this, k, v) })
    await aside()
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('空間滿了')
    expect(readDraft()?.pitching).toHaveLength(4)
    expect(waiting().games).toEqual([])
  })
})

describe('結束比賽 itself', () => {
  it('two taps on 先存在這台 are one game', async () => {
    net.down = true
    await open(played(4))
    await finish()
    const b = within(sheet()).getByRole('button', { name: '先存在這台' })
    await act(async () => { fireEvent.click(b); fireEvent.click(b) }); await pass(300)
    expect(waiting().games).toHaveLength(1)
  })

  it('what was picked is still there when the page was dropped and opened again', async () => {
    net.down = true
    await open(played(4))
    await finish(); await pass(300)
    fireEvent.change(within(sheet()).getByLabelText('結束'), { target: { value: '15:45' } })
    cleanup(); mount(); await pass(500)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect((within(sheet()).getAllByRole('combobox')[1] as HTMLSelectElement).value).toBe('甲')
    expect(within(sheet()).getByLabelText('結束')).toHaveValue('15:45')
  })

  it('may be pressed while a save is still under way', async () => {
    await open(played(4))
    setCloud({ pushing: true })
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    expect(within(sheet()).getByRole('button', { name: '儲存並結束' })).toBeEnabled()
  })

  it('a fix taken in from another device is not lost when the save does not go through', async () => {
    await open(played(4))
    inCloud(G1)!.pitching[0].speeds = [128, 131]
    net.refuse = 'save'
    await finish(); await pass(500)
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('沒有存成功')
    net.refuse = ''
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: '再試一次' })) }); await pass(1000)
    expect(inCloud(G1)?.pitching[0].speeds).toEqual([128, 131])
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })
})

describe('two tabs of one device', () => {
  const back = async () => { await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }); await pass(300) }
  /** the setup screen as it was filled in: a tap on 開始紀錄 is all that is left */
  const filledIn = (g: Partial<Game> = {}, more: object = {}) => localStorage.setItem('bafin.record.setup.v1', JSON.stringify({
    savedAt: T0, date: '2026-12-22', fromSchedule: '', applied: false, infoOpen: true, lineupOpen: true, game: { ...game, id: '', ...g }, lineup, ourCount: 9, pitcher: '甲', bench: [],
    reentry: false, reentryPick: null, oppLineup: Array(9).fill(''), oppSlots: 9, tbOffset: 0, tbBases: '12', intraOn: false, teamA: '紅隊', themLineup: [], themCount: 9, themPitcher: '', ...more,
  }))

  it('a page without a game goes on with the one another tab is recording', async () => {
    mount(); await pass(500)
    expect(screen.getByRole('button', { name: '開始紀錄' })).toBeInTheDocument()
    writeDraft(played(3))
    await back()
    expect(screen.queryByRole('button', { name: '開始紀錄' })).toBeNull()
    ball(); await pass(1500)
    expect(readDraft()).toMatchObject({ pitches: ['B'], game: { id: G1 } })
    expect(inCloud(G1)?.pitching).toHaveLength(3)
  })

  it('a page left on the first game does not put it back over the second one', async () => {
    await open(played(4))
    // (the other tab: the first game finished there, the second one under way)
    writeDraft(played(2, '2026-12-22T07:00:00.000Z', { id: G2, opponent: '清大' }))
    await back()
    ball(); await pass(1500)
    expect(readDraft()).toMatchObject({ pitches: ['B'], game: { id: G2, opponent: '清大' } })
    expect(inCloud(G2)?.pitching).toHaveLength(2)
  })

  // (2026-12-23, second review: tab A shows the second game; tab B puts it aside and opens the first one again. Back in A,
  // one ball wrote the second over the first, and B went on with the second too: the first was nowhere any more)
  const second = (n: number, at = '2026-12-22T07:00:00.000Z') => ({ ...played(n, at, { id: G2, opponent: '清大' }), startedAt: '2026-12-22T06:30:00.000Z' })
  const reopened = 'the first game, opened again in the other tab'
  it(`a page left on the second game goes on with ${reopened}, though that one was changed last hours ago`, async () => {
    await open(second(3))
    writeDraft(played(6))
    await back()
    expect(screen.getByText('這台裝置的另一個分頁正在記 12/22 vs 政大，這裡跟著換過來。')).toBeInTheDocument()
    ball(); await pass(1500)
    expect(readDraft()).toMatchObject({ pitches: ['B'], game: { id: G1, opponent: '政大' } })
    expect(readDraft()?.pitching).toHaveLength(6)
    expect(inCloud(G1)?.pitching).toHaveLength(6)
  })

  it(`tapped before it has noticed, it writes nothing over ${reopened}`, async () => {
    net.down = true
    await open(second(3))
    writeDraft(played(6))
    ball(); await pass(1500)
    expect(readDraft()).toMatchObject({ pitches: [], game: { id: G1 } })
    expect(readDraft()?.pitching).toHaveLength(6)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('政大')
    // … nor does a 結束比賽 pressed on the old page take it off the device
    writeDraft(second(3)); fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: /儲存並結束/ })) }); await pass(500)
    expect(readDraft()).toMatchObject({ game: { id: G2 } })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('清大')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  /** the first game, begun once */
  const first = (n: number, at?: string) => ({ ...played(n, at), startedAt: T0 })
  /** the other tab, in a window beside this one: this page hears of what it writes */
  const beside = async (s: RecordState | null) => { writeDraft(s); await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: 'bafin.record.draft.v1' })) }); await pass(100) }
  const comeBack = async () => { await act(async () => { window.dispatchEvent(new Event('focus')) }); await pass(100) }

  it('a page beside it (two windows on an iPad) follows as it is recorded, a 復原 too', async () => {
    await open(first(4, '2026-12-22T05:05:00.000Z'))
    await beside({ ...first(4, '2026-12-22T05:06:00.000Z'), pitches: ['B', 'B'] })
    ball(); await pass(100)
    expect(readDraft()?.pitches).toEqual(['B', 'B', 'B'])
    await beside(first(3))   // (the state 復原 goes back to is an older one)
    ball(); await pass(100)
    expect(readDraft()).toMatchObject({ pitches: ['B'] })
    expect(readDraft()?.pitching).toHaveLength(3)
  })

  it('and leaves the sending to the one that records, until the recorder comes to it', async () => {
    await open(first(4))
    cloud.saves = []; const was = cloud.drafts[G1].at
    await beside(first(5, '2026-12-22T05:09:00.000Z'))
    await pass(20_000)
    expect(screen.getByText('這場正在另一個分頁紀錄')).toBeInTheDocument()
    expect(cloud.saves).toEqual([]); expect(cloud.drafts[G1].at).toBe(was)
    await comeBack(); await pass(1500)
    expect(inCloud(G1)?.pitching).toHaveLength(5)
    expect(screen.getByText(/^已同步到雲端/)).toBeInTheDocument()
  })

  it('a play half filled in stays with the game it was opened on', async () => {
    await open(second(3))
    ball(); fireEvent.click(screen.getAllByRole('button', { name: /^擊進場內/ })[0]); await pass(100)
    fireEvent.click(screen.getAllByRole('button', { name: '一安' })[0]); await pass(100)
    expect(screen.getByRole('button', { name: /^送出/ })).toBeInTheDocument()
    writeDraft(played(6))
    await back()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('政大')
    expect(screen.queryByRole('button', { name: /^送出/ })).toBeNull()
  })

  it.each(['put aside', 'finished'])('a game %s in the other tab leaves this one, and nothing of it is written any more', async (how) => {
    const s = played(4)
    await open(s)
    ball(); await pass(300)
    const last = readDraft()!
    cloud.saves = []
    // (the other tab: it has the rows with the 敗投 in the cloud, and the progress out of it — this page's next save is due)
    if (how === 'finished') cloud.games[G1] = rowsOf(last, { losingPitcher: '甲' })
    else putWaiting({ at: '2026-12-22T07:00:00.000Z', state: last, finish: { w: '', l: '甲', sv: '', holds: [], start: '', end: '', live: false }, seen: null, rows: null })
    delete cloud.drafts[G1]
    markGone(last); writeDraft(null)
    if (how === 'put aside') net.down = true
    await pass(5000)
    expect(cloud.drafts).toEqual({}); expect(cloud.saves).toEqual([])
    expect(screen.getByRole('button', { name: '開始紀錄' })).toBeInTheDocument()
    expect(waiting().games).toHaveLength(how === 'finished' ? 0 : 1)
    expect(readDraft()).toBeNull()
    if (how === 'finished') expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })

  it('a progress that is gone from the device for no such reason stays on the page, and is written there again', async () => {
    net.down = true
    await open(played(4))
    localStorage.removeItem('bafin.record.draft.v1')
    await back()
    ball(); await pass(300)
    expect(readDraft()?.pitching).toHaveLength(4)
    expect(readDraft()?.pitches).toEqual(['B'])
  })

  it('a game opened again is no longer among those that are gone', async () => {
    net.down = true
    await open(first(4))
    await finish(); await aside(); await pass(500)
    expect(isGone(first(4))).toBe(true)
    await press('打開'); await pass(300)
    expect(isGone(first(4))).toBe(false)
  })

  it('a game this device had no room for is only on that page: it stays there, and is not written over another one', async () => {
    net.down = true
    await open(played(4))
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) { if (k === 'bafin.record.draft.v1') throw new DOMException('full', 'QuotaExceededError'); real.call(this, k, v) })
    ball(); await pass(300)
    vi.mocked(Storage.prototype.setItem).mockRestore()
    writeDraft(second(3))
    await back()
    ball(); await pass(300)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('政大')
    expect(readDraft()).toMatchObject({ pitches: [], game: { id: G2 } })
    await online(); await pass(1500)
    expect((cloud.drafts[G1]?.state as RecordState | undefined)?.pitches).toEqual(['B', 'B'])
  })

  it('a waiting game is not opened over it: it stays where it is, and the page says which one is being recorded', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    writeDraft(played(2, '2026-12-22T07:00:00.000Z', { id: G2, opponent: '清大' }))
    await press('打開'); await pass(300)
    expect(screen.getByText('這台裝置正在記 12/22 vs 清大：先結束這場，再打開另一場。')).toBeInTheDocument()
    expect(waiting().games).toHaveLength(1)
    expect(readDraft()?.game.id).toBe(G2)
  })

  it('nor is a new one started over it: what was filled in stays for later', async () => {
    filledIn({ opponent: '清大' })
    mount(); await pass(500)
    writeDraft(played(3))
    await press('開始紀錄'); await pass(300)
    expect(screen.getByText('這台裝置正在記 12/22 vs 政大：先結束這場，再開始新的一場。')).toBeInTheDocument()
    expect(readDraft()).toMatchObject({ game: { id: G1, opponent: '政大' } })
    expect(readDraft()?.pitching).toHaveLength(3)
    expect(JSON.parse(localStorage.getItem('bafin.record.setup.v1') ?? '{}')).toMatchObject({ game: { opponent: '清大' } })
  })

  it('a new game leaves out the number of one in progress in the cloud', async () => {
    cloud.drafts[G1] = { at: T0, by: '小華', state: { ...played(0), device: 'the-other-one' } }
    filledIn({ opponent: '清大' })
    mount(); await pass(500)
    await press('開始紀錄'); await pass(1500)
    expect(readDraft()?.game).toMatchObject({ id: G2, opponent: '清大' })
    expect(screen.queryByText('另一台裝置接著記了這場')).toBeNull()
  })

  it('one started from the 賽程 is that entry, whatever was put right in it since', async () => {
    const entry = { ...game, status: 'scheduled' as const }
    schedule = [entry]; setCloud({}, { base: { ...useDataStore.getState().base, games: schedule } })
    filledIn({ ...entry }, { fromSchedule: G1 })
    mount(); await pass(500)
    cloud.games[G1] = { game: { ...entry, opponent: '政治大學' }, batting: [], pitching: [] }
    await press('開始紀錄'); await pass(1500)
    expect(readDraft()).toMatchObject({ planned: true, game: { id: G1 } })
  })
})

describe('the recorder is asked before anything that is on this device alone goes', () => {
  const elsewhere = (n: number, g: Partial<Game> = {}) => {
    const theirs = { ...played(n, '2026-12-22T06:00:00.000Z', g), device: 'the-other-one' }
    cloud.drafts[G1] = { at: '2026-12-22T06:00:00.000Z', by: '小華', state: copy(theirs) }
    cloud.games[G1] = rowsOf(theirs)
  }
  const no = () => vi.mocked(window.confirm).mockImplementation((t) => { asked.push(String(t)); return false })

  it('不在這台記了: how many plate appearances would be gone, and which game is there', async () => {
    net.down = true
    await open(played(4, T0, { opponent: '清大' }))
    elsewhere(2)
    await online(); await pass(16_000)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(screen.getByText(/雲端的這場：vs 政大、/)).toHaveTextContent('4 個打席，都還沒上傳')
    no()
    await press('不在這台記了')
    expect(asked).toEqual(['這台有 4 個打席還沒上傳，這樣做就沒有了，找不回來。確定？'])
    await press('接續另一台的紀錄')
    expect(asked).toHaveLength(2)
    expect(readDraft()?.pitching).toHaveLength(4)
    // (two games: both stay)
    await press('這是另一場，兩場都留'); await pass(1500)
    expect(inCloud(G2)?.game?.opponent).toBe('清大')
    expect(inCloud(G1)?.pitching).toHaveLength(2)
  })

  it('a game there without a plate appearance yet may be another one too', async () => {
    net.down = true
    await open(played(3, T0, { opponent: '清大' }))
    cloud.drafts[G1] = { at: '2026-12-22T06:00:00.000Z', by: '小華', state: { ...played(0), device: 'the-other-one' } }
    await online(); await pass(16_000)
    await press('這是另一場，兩場都留'); await pass(1500)
    expect(inCloud(G2)?.pitching).toHaveLength(3)
    expect((cloud.drafts[G1].state as RecordState).game.opponent).toBe('政大')
  })

  it('no question when everything here is in the cloud too', async () => {
    await open(played(4))
    elsewhere(6)
    ball(); await pass(1500)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    no()
    await press('接續另一台的紀錄'); await pass(500)
    expect(asked).toEqual([])
    expect(readDraft()?.pitching).toHaveLength(6)
  })
})

describe('接續 on a second device while the first one goes on', () => {
  const there = (n: number, minute: string) => {
    const s = { ...played(n, `2026-12-22T05:${minute}:00.000Z`), device: 'the-other-one' }
    cloud.drafts[G1] = { at: `2026-12-22T05:${minute}:01.000Z`, by: '小華', state: copy(s) }; cloud.games[G1] = rowsOf(s)
  }
  it.each([[6, 8], [20, 23]])('the list was read at %i plate appearances, the game is at %i: nothing is only here, and it is no other game', async (had, has) => {
    there(had, '05'); mount(); await pass(1500)
    there(has, '09')
    await press('接續'); await pass(2500)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(screen.queryByText(/還沒上傳/)).toBeNull()
    expect(screen.queryByRole('button', { name: '這是另一場，兩場都留' })).toBeNull()
    await press('接續另一台的紀錄'); await pass(500)
    expect(asked).toEqual([])
    expect(readDraft()?.pitching).toHaveLength(has)
  })

  it('a result put right there since: what this device had uploaded was uploaded', async () => {
    await open(played(10))
    const s = copy(cloud.drafts[G1].state as RecordState)
    s.pitching[2].result = '失誤'
    const theirs = { ...s, device: 'the-other-one', updatedAt: '2026-12-22T05:20:00.000Z' }
    cloud.drafts[G1] = { at: '2026-12-22T05:20:01.000Z', by: '小華', state: theirs }; cloud.games[G1] = rowsOf(theirs)
    ball(); await pass(2500)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(screen.queryByText(/還沒上傳/)).toBeNull()
  })
})

describe('the sign-in ends in the middle of a game', () => {
  it('the game goes on, on this device alone, and is saved once a 紀錄員 is signed in again', async () => {
    await open(played(2))
    expect(cloud.drafts[G1]).toBeDefined()
    await act(async () => { setCloud({ user: null, isEditor: false, role: null }) })
    expect(screen.getByText('還沒用紀錄員登入：紀錄只存在這台裝置，登入後會自動同步')).toBeInTheDocument()
    ball(); await pass(1500)
    expect(readDraft()?.pitches).toEqual(['B'])
    expect((cloud.drafts[G1].state as RecordState).pitches).toEqual([])
    await act(async () => { setCloud(recorder) }); await pass(1500)
    expect((cloud.drafts[G1].state as RecordState).pitches).toEqual(['B'])
    expect(screen.queryByText(/還沒用紀錄員登入/)).toBeNull()
  })

  it('finished meanwhile: it waits for the sign-in', async () => {
    await open(played(4))
    await act(async () => { setCloud({ user: null, isEditor: false, role: null }) })
    await finish(); await pass(300)
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('請先登入')
    await aside(); await pass(500)
    expect(screen.getByText('存在這台裝置，紀錄員登入後會自動上傳')).toBeInTheDocument()
    await act(async () => { setCloud(recorder) }); await pass(1500)
    expect(inCloud(G1)?.game?.losingPitcher).toBe('甲')
  })

  it('without a game on this device the page asks for the sign-in, as before', async () => {
    setCloud({ user: null, isEditor: false, role: null })
    mount(); await pass(300)
    expect(screen.getByText('這一頁要紀錄員登入')).toBeInTheDocument()
  })
})

describe('放棄這場', () => {
  it('says so when the game, or the end of it, is on this device alone', async () => {
    net.down = true
    await open(played(4))
    vi.mocked(window.confirm).mockImplementation((t) => { asked.push(String(t)); return false })
    await press('放棄這場')
    expect(asked).toEqual(['這場還沒上傳，放棄就沒有了。確定放棄？'])
    await online(); await pass(16_000)
    await press('放棄這場')
    expect(asked[1]).toMatch(/已儲存到雲端的打席不受影響/)
    net.down = true
    ball(); await pass(1500)
    await press('放棄這場')
    expect(asked[2]).toBe('這場最後記的還沒上傳，放棄就沒有了。確定放棄？')
    expect(readDraft()).not.toBeNull()
  })
})
