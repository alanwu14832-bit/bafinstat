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
  deleteCloudDraft: async (id: string) => { await wire('delete'); delete cloud.drafts[id] },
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
import { hasDraft, readDraft, writeDraft } from '../record/draft'
import { keepBase, setSeen } from '../record/oneDevice'
import { commitPA, defaultPlan, newGame, toGameEdit } from '../record/model'
import { rereadWaiting, waiting } from '../record/waitingList'
import { answered } from './answered'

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
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('沒有網路，還沒存到雲端。可以先存在這台裝置，有網路會自動上傳。')
    await aside(); await pass(500)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: '開始紀錄' })).toBeInTheDocument()
    expect(screen.getByText(/12\/22.*0：1 政大/)).toBeInTheDocument()
    expect(screen.getByText('存在這台裝置，有網路會自動上傳')).toBeInTheDocument()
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
    const { numbersHere } = await import('../record/sendWaiting')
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
  it('another game under that number: this one gets the next free one', async () => {
    net.down = true
    await open(played(4))
    await finish(); await aside(); await pass(500)
    cloud.games[G1] = rowsOf(played(2, T0, { opponent: '東吳' }), { losingPitcher: '甲' })
    await online(); await pass(1500)
    expect(inCloud(G1)?.game?.opponent).toBe('東吳')
    expect(inCloud(G1)?.pitching).toHaveLength(2)
    expect(inCloud(G2)?.game).toMatchObject({ opponent: '政大', losingPitcher: '甲' })
    expect(waiting().games).toEqual([])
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
