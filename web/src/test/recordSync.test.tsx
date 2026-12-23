/**
 * 紀錄比賽 and the cloud when things go wrong (2026-12-23, from a review that broke it on purpose): the automatic retry
 * going off while 結束比賽 is being saved, a check that gets no answer, a fix made in 修改資料 while the page was closed,
 * two games of a day under one number, plate appearances put in elsewhere. In every one a game lost plays, its 勝投 or a
 * fix. The clock is a stand-in, so are the cloud's tables; everything between them is the real page and the real store.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import type { BattingPA, Dataset, Game, PitchingPA } from '../data/types'
import type { RecordState } from '../record/model'

interface Rows { game?: Game; batting: BattingPA[]; pitching: PitchingPA[] }
/** the cloud: `rows` a game, `draft` the progress; `fail` = the next n requests of a kind get no answer, `slow` = they
 *  take that long, `hang` = they never come back, `lose` = the next save goes in and its answer gets lost */
const net = vi.hoisted(() => ({ down: false, lose: false, fail: {} as Record<string, number>, slow: {} as Record<string, number>, hang: '' }))
const cloud = vi.hoisted(() => ({ draft: null as { id: string; at: string; by: string; state: unknown } | null, games: {} as Record<string, unknown> }))
const copy = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T)
const wire = async (name: string) => {
  if (net.hang === name) await new Promise(() => undefined)
  if (net.slow[name]) await new Promise((r) => setTimeout(r, net.slow[name]))
  if (net.down) throw new Error('TypeError: Failed to fetch')
  if (net.fail[name]) { net.fail[name]--; throw new Error('TypeError: Failed to fetch') }
}
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchDraftHead: async (id: string) => { await wire('head'); const d = cloud.draft; return d?.id === id ? { at: d.at, by: d.by, stateAt: (d.state as RecordState).updatedAt ?? null, device: (d.state as RecordState).device ?? null } : null },
  saveCloudDraft: async (id: string, state: RecordState, _email: string, c: { at: string; seen?: string | null }) => {
    await wire('draft')
    if (c.seen && cloud.draft?.at !== c.seen) return 'moved'
    cloud.draft = { id, at: c.at, by: '小明', state: copy(state) }
    return true
  },
  listCloudDrafts: async () => { await wire('list'); const d = cloud.draft; return d ? [{ game_id: d.id, state: copy(d.state), updated_at: d.at, updated_by: d.by }] : [] },
  deleteCloudDraft: async () => { await wire('delete'); cloud.draft = null },
  fetchCloudGame: async (id: string) => { await wire('rows'); return copy((cloud.games[id] as Rows | undefined) ?? { batting: [], pitching: [] }) },
  pushCloudDataset: async (ds: Dataset) => { await wire('save'); cloud.games[ds.games[0].id] = copy({ game: ds.games[0], batting: ds.batting, pitching: ds.pitching }); if (net.lose) { net.lose = false; throw new Error('TypeError: Load failed') } return { games: 1, skippedRegistrations: false, dropped: [] } },
}))
vi.mock('../lib/push', async (orig) => ({ ...(await orig<typeof import('../lib/push')>()), sendPush: async () => undefined }))

import { RecordPage } from '../pages/Record'
import { useDataStore } from '../store/data'
import { normalizeGameEdit } from '../data/edit'
import { readDraft, writeDraft } from '../record/draft'
import { deviceTag, keepBase, setSeen } from '../record/oneDevice'
import { commitPA, defaultPlan, newGame, toGameEdit } from '../record/model'
import { answered } from './answered'

const ID = 'G20261222-01'
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = { id: ID, date: '2026-12-22', tournament: '聯賽', opponent: '政大', homeAway: '主' as const }
/** their batters hitting one single after another: `n` plate appearances in */
const played = (n: number, at: string): RecordState => {
  let s = newGame(game, lineup, '甲')
  for (let i = 0; i < n; i++) s = commitPA({ ...s, pitches: ['S', 'IP'] }, defaultPlan({ ...s, pitches: ['S', 'IP'] }, '一安'))
  return { ...answered(s), updatedAt: at }
}
const T0 = '2026-12-22T05:00:00.000Z', LATER = '2026-12-22T06:00:00.000Z'
/** the rows of a game as they stand in the cloud */
const inCloud = (s: RecordState, extra: Partial<Game> = {}): Rows => {
  const { games, batting, pitching } = normalizeGameEdit([], toGameEdit(s, extra)).fragment
  return copy({ game: { ...games[0], ...extra }, batting, pitching })
}
const now = (id = ID) => cloud.games[id] as Rows
const mount = () => render(<MemoryRouter initialEntries={['/record']}><Routes><Route path="/record" element={<RecordPage />} /><Route path="/games" element={<p>比賽頁</p>} /></Routes></MemoryRouter>)
/** time goes by, the page drawn along the way (what one step sets off waits for the end of its own `act`) */
const pass = async (ms: number) => { for (let left = ms; left > 0; left -= 250) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(250, left)) }) }
const open = async (s: RecordState) => { writeDraft(s); mount(); await pass(1300) }
/** the iPad dropped the page, and it is opened again */
const reopen = async () => { cleanup(); mount(); await pass(1300) }
const press = async (name: string | RegExp, i = 0) => { await act(async () => { fireEvent.click(screen.getAllByRole('button', { name })[i]) }); await pass(100) }
const ball = () => fireEvent.click(screen.getByRole('button', { name: /^壞球/ }))
/** their next batter walks: four balls, and 送出 */
const walk = async () => { for (let i = 0; i < 4; i++) { ball(); await pass(100) } await press(/^送出/) }
const online = () => act(async () => { window.dispatchEvent(new Event('online')) })
const sheet = () => screen.getByRole('dialog', { name: '結束比賽' })
const openFinish = (loss = false) => {
  fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
  if (loss) fireEvent.change(within(sheet()).getAllByRole('combobox')[1], { target: { value: '甲' } })
}
const saveFinish = () => act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: /儲存並結束|再試一次/ })) })
/** another iPad went on with the game: `n` plate appearances, and its progress in the cloud */
const elsewhere = (n: number, extra: Partial<Game> = {}) => {
  const s = { ...played(n, LATER), device: 'the-other-one' }
  cloud.games[ID] = inCloud(s, extra)
  cloud.draft = { id: ID, at: LATER, by: '小華', state: copy(s) }
}
const speeds = (id = ID) => now(id).pitching[0].speeds
const before = useDataStore.getState()
/** the store's own reading of the whole site, from the stand-in's tables */
const loadCloud = async () => {
  const set = (c: object, more: object = {}) => useDataStore.setState({ ...more, cloud: { ...useDataStore.getState().cloud, ...c } })
  try {
    await wire('all')
    const all = copy(Object.values(cloud.games)) as Rows[]
    set({ status: 'ready', error: null }, { base: { roster: [], games: all.flatMap((g) => (g.game ? [g.game] : [])), batting: all.flatMap((g) => g.batting), pitching: all.flatMap((g) => g.pitching), fielding: [] } })
  } catch (e) { set({ status: 'error', error: (e as Error).message }) }
}
let asked: string[] = []
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], now: new Date('2026-12-22T05:10:00.000Z') })
  Object.assign(net, { down: false, lose: false, fail: {}, slow: {}, hang: '' })
  cloud.draft = null; cloud.games = {}; asked = []
  setSeen(null); keepBase(null)
  useDataStore.setState({ loadCloud, base: { roster: [], games: [], batting: [], pitching: [], fielding: [] }, cloud: { ...before.cloud, configured: true, status: 'ready', user: { id: 'u1', email: 'a@b.c' } as User, isEditor: true, role: 'recorder' } })
  vi.spyOn(window, 'confirm').mockImplementation((t) => { asked.push(String(t)); return true })
  vi.spyOn(window, 'alert').mockImplementation(() => undefined)
})
afterEach(() => { cleanup(); writeDraft(null); setSeen(null); keepBase(null); useDataStore.setState({ cloud: before.cloud, base: before.base, loadCloud: before.loadCloud }); vi.restoreAllMocks(); vi.useRealTimers() })

describe('結束比賽 is not undone', () => {
  it('by the automatic retry going off while it is being saved', async () => {
    await open(played(4, T0))
    net.down = true
    await walk(); await pass(1300)
    expect(screen.getByText(/^沒有網路：/)).toBeInTheDocument()
    net.down = false; net.slow.save = 3000
    openFinish(true)
    await saveFinish()
    await pass(500); await online(); await pass(16_000); await pass(4000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(now().game?.losingPitcher).toBe('甲')
    expect(now().pitching).toHaveLength(5)
    expect(cloud.draft).toBeNull()
  })

  it('nor held up by a request that never comes back', async () => {
    await open(played(3, T0))
    net.hang = 'draft'
    await walk(); await pass(1500)
    openFinish()
    await saveFinish()
    await pass(9000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(now().pitching).toHaveLength(4)
  })

  it('再想想 waits for it too: it cannot be half taken back', async () => {
    await open(played(4, T0))
    net.slow.save = 4000
    openFinish()
    await saveFinish()
    expect(within(sheet()).getByRole('button', { name: '再想想' })).toBeDisabled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(sheet()).toBeInTheDocument()
    await pass(5000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
  })

  it('and takes in a fix that was just being read', async () => {
    await open(played(3, T0))
    await walk(); await pass(1500)
    now().pitching[0].speeds = [128, 131]
    await walk()
    net.slow.rows = 700; net.slow.head = 700
    await pass(1200)
    openFinish()
    await saveFinish()
    await pass(6000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(speeds()).toEqual([128, 131])
    expect(now().pitching).toHaveLength(5)
  })

  it('by a check from before it that is answered long after', async () => {
    await open(played(4, T0))
    net.slow.head = 14_000
    await walk(); await pass(1200)              // (the automatic save asks the cloud, and waits)
    net.slow = {}
    openFinish(true)
    await saveFinish()
    await pass(9000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    const left = () => now().pitching.filter((p) => p.code === 'L')
    expect([now().game?.losingPitcher, left().length]).toEqual(['甲', 3])
    await pass(10_000)
    expect([now().game?.losingPitcher, left().length, now().pitching.length]).toEqual(['甲', 3, 5])
    expect(cloud.draft).toBeNull()
  })

  it('in the middle of a plate appearance, its answer lost: 再試一次 finishes it', async () => {
    await open(played(4, T0))
    ball(); await pass(100); ball(); await pass(1300)
    net.lose = true
    openFinish(true)
    await saveFinish(); await pass(300)
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('沒有網路，還沒存到雲端')
    expect(now().pitching).toHaveLength(5)      // (it is there all the same, with the 未完成打席)
    await saveFinish(); await pass(4000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(now().game?.losingPitcher).toBe('甲')
    expect(now().pitching.map((p) => p.result ?? '')).toEqual(['一安', '一安', '一安', '一安', '未完成打席'])
    expect(cloud.draft).toBeNull()
  })

  it('…and 再想想 there goes on with the game, the finish taken back', async () => {
    await open(played(4, T0))
    ball(); await pass(1300)
    net.lose = true
    openFinish(true)
    await saveFinish(); await pass(300)
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: '再想想' })) })
    await pass(16_000)
    expect(screen.queryByText(/修改資料|雲端比這台多/)).toBeNull()
    expect(now().pitching.map((p) => p.code ?? '')).toEqual(['ER', '', '', ''])
    expect(now().game?.losingPitcher).toBeUndefined()
    expect(readDraft()).toMatchObject({ pitches: ['B'], runners: [{}, {}, {}] })
  })

  it('its progress is taken out of the cloud even when that fails first', async () => {
    await open(played(3, T0))
    net.fail.delete = 2
    openFinish()
    await saveFinish()
    await pass(500)
    expect(cloud.draft).not.toBeNull()
    await pass(15_000)
    expect(cloud.draft).toBeNull()
  })

  it('a finish that found no network leaves the game saving itself again', async () => {
    await open(played(3, T0))
    await walk()
    net.down = true
    openFinish(true)
    await saveFinish()
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('沒有網路，還沒存到雲端')
    net.down = false
    await act(async () => { fireEvent.click(within(sheet()).getByRole('button', { name: '再想想' })) })
    await pass(16_000)
    expect(now().pitching).toHaveLength(4)
    expect(now().game?.losingPitcher).toBeUndefined()
  })
})

describe('放棄這場', () => {
  it('without signal, then the same game again: the late clean-up leaves the new progress alone', async () => {
    await open(played(0, T0))
    ball(); await pass(1500)
    expect(cloud.draft).not.toBeNull()
    net.down = true
    await press('放棄這場'); await pass(1000)
    expect(readDraft()).toBeNull()
    cleanup(); net.down = false                 // (the page as it is after 開始紀錄 with the right lineup)
    await open(played(0, LATER))
    ball(); await pass(1500)
    await pass(15_000)
    expect((cloud.draft?.state as RecordState | undefined)?.pitches).toEqual(['B'])
    ball(); await pass(1500)
    expect(screen.queryByText('這場已經在另一台裝置結束')).toBeNull()
    expect((cloud.draft?.state as RecordState | undefined)?.pitches).toEqual(['B', 'B'])
  })

  it('takes the progress out of the cloud once there is signal', async () => {
    await open(played(0, T0))
    ball(); await pass(1500)
    net.down = true
    await press('放棄這場'); await pass(1000)
    net.down = false
    await pass(15_000)
    expect(cloud.draft).toBeNull()
  })
})

describe('a check that gets no answer is not a yes', () => {
  it('the stale iPad keeps its hands off a game that went on elsewhere', async () => {
    await open(played(4, T0))
    net.down = true
    ball(); await pass(1300)
    elsewhere(9)
    net.down = false; net.fail = { head: 1, rows: 1 }
    ball(); ball(); ball(); await press(/^送出/)
    await pass(1600)
    expect(now().pitching).toHaveLength(9)
    await pass(16_000)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(now().pitching).toHaveLength(9)
  })

  it('nor off one finished elsewhere, though nobody touches it', async () => {
    await open(played(4, T0))
    net.down = true
    await walk(); await pass(1300)
    elsewhere(9, { winningPitcher: '甲', endTime: '11:20' }); cloud.draft = null
    net.down = false; net.fail = { head: 1, rows: 1 }
    await online(); await pass(20_000)
    expect(screen.getByText('這場已經在另一台裝置結束')).toBeInTheDocument()
    expect(now().pitching).toHaveLength(9)
    expect(now().game).toMatchObject({ winningPitcher: '甲', endTime: '11:20' })
    expect(cloud.draft).toBeNull()
    // 用這台繼續記 says what would go
    vi.mocked(window.confirm).mockImplementation((t) => { asked.push(String(t)); return false })
    await press('用這台繼續記')
    expect(asked.at(-1)).toContain('雲端已經結束的那場（9 個打席、勝敗投、結束時間）會被換掉')
    expect(now().pitching).toHaveLength(9)
  })

  it('a progress from before the check, of a game that has its 勝投 by now, is asked about', async () => {
    cloud.games[ID] = inCloud(played(4, T0), { winningPitcher: '甲', endTime: '11:20' })
    await open(played(4, T0))
    expect(screen.getByText('這場已經在另一台裝置結束')).toBeInTheDocument()
    expect(now().game?.winningPitcher).toBe('甲')
    expect(cloud.draft).toBeNull()
  })

  it('the site\'s games that never came are asked for again, and the save follows', async () => {
    useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, status: 'error', error: 'TypeError: Failed to fetch' } })
    await open(played(3, T0))
    expect(screen.getByText(/^沒有網路：/)).toBeInTheDocument()
    expect(cloud.games[ID]).toBeUndefined()
    await pass(17_000)
    expect(now().pitching).toHaveLength(3)
  })
})

describe('a fix made in 修改資料 during the game stays', () => {
  it('typed after the page was opened again', async () => {
    await open(played(3, T0))
    await reopen()
    now().pitching[0].speeds = [128, 131]
    await walk(); await pass(1500)
    expect(now().pitching).toHaveLength(4)
    expect(speeds()).toEqual([128, 131])
    expect(screen.getByText('已收進「修改資料」的修改（1 處）。')).toBeInTheDocument()
  })

  it('typed while the page was closed: on the screen as soon as it is back', async () => {
    await open(played(3, T0))
    cleanup()
    now().pitching[0].speeds = [128, 131]
    mount(); await pass(1300)
    expect(readDraft()?.pitching[0].speeds).toEqual([128, 131])
    await walk(); await pass(1500)
    expect(speeds()).toEqual([128, 131])
  })

  it('and without the kept copy of the cloud\'s rows (接續 from another iPad, no room on this one)', async () => {
    await open(played(3, T0))
    cleanup(); keepBase(null)
    now().pitching[0].speeds = [128, 131]; now().pitching[1].note = '第二個打者'
    mount(); await pass(1300)
    expect(screen.getByText('已收進「修改資料」的修改（2 處）。')).toBeInTheDocument()
    await walk(); await pass(1500)
    expect(speeds()).toEqual([128, 131])
    expect(now().pitching[1].note).toBe('第二個打者')
  })

  it('while the recorder goes on tapping, and through 復原', async () => {
    await open(played(3, T0))
    await walk(); await pass(1500)
    now().pitching[0].speeds = [128, 131]
    net.slow.rows = 600; net.slow.head = 600
    await walk(); await pass(1200)
    ball()                                      // (the cloud is being read)
    await pass(5000)
    expect(speeds()).toEqual([128, 131])
    expect(readDraft()?.pitches).toEqual(['B'])
    await press('復原上一步'); await press('復原上一步')
    await pass(4000)
    expect(now().pitching).toHaveLength(4)
    expect(speeds()).toEqual([128, 131])
  })
})

describe('plate appearances put in or taken out elsewhere during the game', () => {
  it('leave this device\'s rows as they are, and say so', async () => {
    await open(played(3, T0))
    await walk(); await pass(1500)
    const mine = copy(now().pitching)
    now().pitching = [{ ...mine[0], result: '三振', oppOrder: 9 }, ...mine.map((p, i) => ({ ...p, note: `第${i + 1}個` }))]
    await walk(); await pass(1700)
    expect(now().pitching.map((p) => [p.oppOrder, p.result])).toEqual([[1, '一安'], [2, '一安'], [3, '一安'], [4, '保送'], [5, '保送']])
    expect(now().pitching.map((p) => p.note ?? '')).toEqual(['', '', '', '', ''])
    expect(screen.getByText(/有人在「修改資料」加了、刪了或移動了打席/)).toBeInTheDocument()
  })

  it('taken out', async () => {
    await open(played(3, T0))
    await walk(); await pass(1500)
    now().pitching = now().pitching.filter((_, i) => i !== 1).map((p) => ({ ...p, note: '改過' }))
    await walk(); await pass(1700)
    expect(now().pitching.map((p) => p.oppOrder)).toEqual([1, 2, 3, 4, 5])
    expect(now().pitching.some((p) => p.note)).toBe(false)
    expect(screen.getByText(/有人在「修改資料」加了、刪了或移動了打席/)).toBeInTheDocument()
  })

  it('put in on this very device: asked, with the game going on from here', async () => {
    await open(played(4, T0))
    cleanup()
    const mine = now().pitching
    now().pitching = [...mine.slice(0, 2), { ...mine[1], result: '保送', note: '補的' }, ...mine.slice(2)]
    mount(); await pass(4600)
    expect(screen.getByText('雲端比這台多 1 個打席')).toBeInTheDocument()
    expect(now().pitching).toHaveLength(5)
    await press('用這台繼續記'); await pass(300)
    expect(asked.at(-1)).toContain('雲端多出來的紀錄會不見')
    expect(now().pitching).toHaveLength(4)
    await walk(); await pass(1500)
    expect(now().pitching).toHaveLength(5)
  })

  it('a save whose answer got lost is this device\'s own: nothing is said', async () => {
    await open(played(3, T0))
    await walk(); await pass(1500)
    net.lose = true
    await walk(); await pass(1700)
    expect(now().pitching).toHaveLength(5)
    expect(screen.getByText(/^沒有網路：/)).toBeInTheDocument()
    await walk(); await pass(1700)
    expect(now().pitching).toHaveLength(6)
    expect(screen.queryByText(/修改資料/)).toBeNull()
  })
})

describe('a save that went in while its answer got lost', () => {
  const codes = () => now().pitching.map((p) => p.code ?? '')
  const strikeOut = async () => { for (let i = 0; i < 3; i++) { await press(/^揮空/) } await press(/^送出/) }
  /** three on; a walk brings a run in, and nobody hears that it is saved; the recorder takes it back */
  const undoneWalk = async () => {
    await open(played(3, T0))
    net.lose = true
    await walk(); await pass(1500)
    expect(codes()).toEqual(['ER', '', '', ''])
    for (let i = 0; i < 5; i++) await press('復原上一步')
    expect(readDraft()).toMatchObject({ pitches: [], runners: [{}, {}, {}] })
  }

  it('is not taken for a fix made elsewhere once it is undone: no run out of nowhere', async () => {
    await undoneWalk()
    await strikeOut(); await pass(1500)
    expect(now().pitching.map((p) => p.result)).toEqual(['一安', '一安', '一安', '三振'])
    expect(codes()).toEqual(['', '', '', 'I'])
    expect(readDraft()?.runners).toHaveLength(3)
    expect(screen.queryByText(/修改資料/)).toBeNull()
  })

  it('is taken back in the cloud too, before the next plate appearance', async () => {
    await undoneWalk()
    await pass(17_000)
    expect(codes()).toEqual(['', '', ''])
  })

  it('a fix typed elsewhere right after it still comes in', async () => {
    await undoneWalk()
    now().pitching[1].speeds = [128, 131]
    await strikeOut(); await pass(1500)
    expect(now().pitching[1].speeds).toEqual([128, 131])
    expect(codes()).toEqual(['', '', '', 'I'])
    expect(screen.getByText('已收進「修改資料」的修改（1 處）。')).toBeInTheDocument()
  })

  it('also when the page was closed before anything else', async () => {
    await open(played(3, T0))
    net.lose = true
    await walk(); await pass(1200)
    cleanup()
    now().pitching[1].speeds = [128, 131]
    mount(); await pass(1500)
    expect(screen.getByText('已收進「修改資料」的修改（1 處）。')).toBeInTheDocument()
    await walk(); await pass(1500)
    expect(now().pitching[1].speeds).toEqual([128, 131])
    expect(codes()).toEqual(['ER', 'ER', '', '', ''])
  })

  it('and when only the rows could not be read back after it', async () => {
    await open(played(3, T0))
    net.slow.save = 600
    await walk(); await pass(1300)
    net.fail.rows = 1; net.slow = {}
    await pass(1500)
    expect(net.fail.rows).toBe(0)
    now().pitching[1].speeds = [128, 131]
    await walk(); await pass(1500)
    expect(now().pitching).toHaveLength(5)
    expect(now().pitching[1].speeds).toEqual([128, 131])
  })
})

describe('two games of one day under one number', () => {
  const morning = () => { cloud.games[ID] = inCloud(played(5, '2026-12-22T03:00:00.000Z'), { opponent: '資機霸', winningPitcher: '甲', endTime: '11:20' }) }

  it('the one recorded without signal gets the next number: both are kept', async () => {
    morning()
    net.down = true
    await open(played(5, LATER))
    await walk(); await pass(1500)
    net.down = false
    await online(); await pass(3000)
    expect(now()).toMatchObject({ game: { opponent: '資機霸', winningPitcher: '甲' } })
    expect(now().pitching).toHaveLength(5)
    expect(readDraft()?.game.id).toBe('G20261222-02')
    expect(now('G20261222-02')).toMatchObject({ game: { id: 'G20261222-02', opponent: '政大' } })
    expect(now('G20261222-02').pitching.map((p) => p.gameId)).toEqual(Array(6).fill('G20261222-02'))
    expect(screen.getByText('G20261222-01 已經是另一場（vs 資機霸），這場改用 G20261222-02，兩場都會留著。')).toBeInTheDocument()
    // 復原 stays in the new game
    await press('復原上一步'); await pass(1500)
    expect(now('G20261222-02').pitching).toHaveLength(5)
    expect(now().pitching).toHaveLength(5)
  })

  it('also when it has fewer plate appearances, and at 結束比賽', async () => {
    morning()
    net.down = true
    await open(played(2, LATER))
    openFinish(true)
    net.down = false
    await saveFinish(); await pass(1000)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(now().pitching).toHaveLength(5)
    expect(now('G20261222-02')).toMatchObject({ game: { opponent: '政大', losingPitcher: '甲' } })
  })

  it('against the same team: the recorder says so', async () => {
    cloud.games[ID] = inCloud(played(5, '2026-12-22T03:00:00.000Z'), { winningPitcher: '甲', endTime: '11:20' })
    await open(played(2, LATER))
    expect(screen.getByText('這場已經在另一台裝置結束')).toBeInTheDocument()
    await press('這是另一場，兩場都留'); await pass(1500)
    expect(now().pitching).toHaveLength(5)
    expect(now('G20261222-02').pitching).toHaveLength(2)
    expect(screen.queryByText('這場已經在另一台裝置結束')).toBeNull()
  })

  it('its opponent put right on the iPad that goes on with it: asked, and not split in two', async () => {
    elsewhere(6, { opponent: '政治大學' })
    await open(played(4, T0))
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(Object.keys(cloud.games)).toEqual([ID])
    expect(now().pitching).toHaveLength(6)
    // (it may be another game all the same)
    await press('這是另一場，兩場都留'); await pass(1500)
    expect(now().pitching).toHaveLength(6)
    expect(now('G20261222-02').pitching).toHaveLength(4)
  })

  it('a game from the 賽程 is no other game: it keeps its number', async () => {
    cloud.games[ID] = { game: { ...game, opponent: '政治大學', status: 'scheduled' } as Game, batting: [], pitching: [] }
    await open({ ...played(2, T0), planned: true })
    expect(readDraft()?.game.id).toBe(ID)
    expect(now().pitching).toHaveLength(2)
  })

  it('an entry put on the 賽程 since, against someone else: it stays, and this game gets the next number', async () => {
    cloud.games[ID] = { game: { ...game, opponent: '東吳', status: 'scheduled' } as Game, batting: [], pitching: [] }
    await open({ ...played(2, T0), planned: false })
    expect(now()).toMatchObject({ game: { opponent: '東吳', status: 'scheduled' }, pitching: [] })
    expect(now('G20261222-02').pitching).toHaveLength(2)
    expect(screen.getByText(/已經是另一場（vs 東吳）/)).toBeInTheDocument()
  })

  it('a progress from before games carried that mark may have been started from the entry: it keeps its number', async () => {
    cloud.games[ID] = { game: { ...game, opponent: '政治大學', status: 'scheduled' } as Game, batting: [], pitching: [] }
    await open(played(2, T0))
    expect(Object.keys(cloud.games)).toEqual([ID])
    expect(now().pitching).toHaveLength(2)
  })
})

describe('two tabs of one iPad', () => {
  it('the older one goes on from the newer one\'s progress', async () => {
    await open(played(4, T0))
    // the other tab: same device, same storage
    const nine = { ...played(9, LATER), device: deviceTag() }
    cloud.games[ID] = inCloud(nine); cloud.draft = { id: ID, at: LATER, by: '小明', state: copy(nine) }
    writeDraft(nine)
    localStorage.setItem('bafin.record.seen.v1', JSON.stringify({ id: ID, at: LATER }))
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    await pass(1300)
    ball(); await pass(1500)
    expect(readDraft()?.pitching).toHaveLength(9)
    expect((cloud.draft?.state as RecordState).pitching).toHaveLength(9)
    expect(now().pitching).toHaveLength(9)
    expect(screen.queryByText('另一台裝置接著記了這場')).toBeNull()
  })
})
