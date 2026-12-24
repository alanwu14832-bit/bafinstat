/**
 * 2026-12-23, the review of the round: what a page says when its own read failed (即時比分's list, the albums), a game that
 * has just ended, and 全部 in a shared link before the data are in. The fake reads are held by the test.
 */
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DATASET, type Dataset } from '../data/types'

type Held = { resolve: (a: unknown) => void; reject: (e: Error) => void }
const ctl = vi.hoisted(() => ({ reads: [] as Held[], drafts: [] as Held[], heads: [] as Held[], albums: [] as Held[] }))
const held = (list: Held[]) => () => new Promise((resolve, reject) => { list.push({ resolve, reject }) })

vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  cloudConfigured: true,
  fetchCloudDataset: held(ctl.reads),
  listCloudDrafts: held(ctl.drafts),
  listCloudDraftHeads: held(ctl.heads),
  currentUser: async () => null,
  onAuthChange: () => () => undefined,
  subscribeCloudChanges: () => () => undefined,
}))
vi.mock('../data/albums', async (orig) => ({ ...(await orig<typeof import('../data/albums')>()), loadCloudAlbums: held(ctl.albums) }))
vi.mock('../data/registrations', async (orig) => ({ ...(await orig<typeof import('../data/registrations')>()), loadCloudRegistrations: async () => null }))

const GAME = 'G20261213-01'
const pa = (seq: number, run: number, gameId = GAME) => ({ gameId, seq, inning: 1, order: seq, batter: '王小明', pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi: run })
const data = (runs: number, more: Partial<Dataset> = {}): Dataset => ({
  ...EMPTY_DATASET,
  games: [{ id: GAME, date: '2026-12-13', tournament: '新生盃', opponent: '資機霸A', homeAway: '客', innings: 6 }],
  batting: [1, 2, 3].map((k) => pa(k, k <= runs ? 1 : 0)), ...more,
})
const answer = (d: Dataset) => ({ dataset: d, missing: [] })
const lost = () => new Error('Failed to fetch')
/** the board between games: how the last one ended */
const ENDED = /最近一場/
/** the score on it (since 2026-12-24 each side's stands on its own plate; the board's name says both) */
const final = () => screen.getByRole('region', { name: /^最近一場/ }).getAttribute('aria-label')
const text = () => document.querySelector('main')?.textContent ?? ''
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 40)) })
const put = async (fn: () => void) => { await act(async () => { fn() }); await settle() }

async function open(path: string) {
  vi.resetModules()
  for (const l of [ctl.reads, ctl.drafts, ctl.heads, ctl.albums]) l.length = 0
  const { AppRoutes } = await import('../App')
  const { useDataStore } = await import('../store/data')
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
  await waitFor(() => expect(ctl.reads.length).toBeGreaterThan(0))
  return useDataStore
}
/** a game being recorded, as record_drafts gives it */
async function draft(at = new Date().toISOString()) {
  const { newGame } = await import('../record/model')
  const state = newGame({ id: GAME, date: '2026-12-13', tournament: '新生盃', opponent: '資機霸A', homeAway: '客', innings: 6 }, ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'].map((pos, i) => ({ name: `員${i}`, pos })), '員0')
  return { game_id: GAME, state: { ...state, startedAt: at, updatedAt: at }, updated_by: null, updated_at: at }
}

/** /live open and its full list on its way: the shell's own quick check (ids only) answers first */
async function toFullRead(live: string[] = []) {
  await waitFor(() => expect(ctl.heads.length + ctl.drafts.length).toBeGreaterThan(0))
  const at = new Date().toISOString()
  for (const h of ctl.heads.splice(0)) h.resolve(live.map((id) => ({ game_id: id, updated_at: at, finished: null, practice: null })))
  await waitFor(() => expect(ctl.drafts.length).toBeGreaterThan(0))
}

configure({ asyncUtilTimeout: 10_000 })   // (the first page's file takes longer than a second on a busy machine)
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('即時比分 when its list was not read', () => {
  it('says so: no 「目前沒有進行中的比賽」, and a game known to be live is not shown as FINAL', async () => {
    sessionStorage.setItem('bafin.liveGames', JSON.stringify({ ids: [GAME], at: Date.now() }))
    await open('/live')
    await toFullRead([GAME])
    await put(() => ctl.reads[0].resolve(answer(data(2))))
    await put(() => ctl.drafts[0].reject(lost()))
    expect(text()).toContain('資料讀不出來')
    expect(text()).not.toMatch(/目前沒有進行中的比賽|FINAL|最近一場|Failed to fetch/)
    // 再讀一次 asks for the list too
    const before = ctl.drafts.length
    fireEvent.click(screen.getByRole('button', { name: '再讀一次' }))
    await waitFor(() => expect(ctl.drafts.length).toBeGreaterThan(before))
  })

  it('a later read that fails, with nothing live before it, keeps the last game and says it in words', async () => {
    await open('/live')
    await toFullRead()
    await put(() => ctl.reads[0].resolve(answer(data(2))))
    await put(() => ctl.drafts[0].resolve([]))
    expect(text()).toContain('目前沒有進行中的比賽')
    const { refreshLiveGames } = await import('../hooks/useLiveGames')
    await put(() => { void refreshLiveGames() })
    await put(() => ctl.drafts.at(-1)!.reject(lost()))
    expect(text()).toContain('網路不穩，會自動再讀。')
    expect(text()).toMatch(ENDED)
  })
})

describe('a game that has just ended', () => {
  it('its rows are read again before the FINAL board is drawn', async () => {
    await open('/live')
    await toFullRead()
    await put(() => ctl.reads[0].resolve(answer(data(1))))
    const live = await draft()
    await put(() => ctl.drafts[0].resolve([live]))
    expect(text()).toContain('LIVE')
    const reads = ctl.reads.length
    const { refreshLiveGames } = await import('../hooks/useLiveGames')
    await put(() => { void refreshLiveGames() })
    await put(() => ctl.drafts.at(-1)!.resolve([]))
    // over: not yet the score this device read in the 1st
    expect(text()).not.toMatch(/FINAL|最近一場|LIVE/)
    expect(ctl.reads.length).toBeGreaterThan(reads)
    await put(() => ctl.reads.at(-1)!.resolve(answer(data(3))))
    expect(text()).toMatch(ENDED)
    expect(final()).toContain('3:0')
  })

  it('any read started since then will do, not only the one asked for here (it may be the one that gets no answer)', async () => {
    const store = await open('/live')
    await toFullRead()
    await put(() => ctl.reads[0].resolve(answer(data(1))))
    const live = await draft()
    await put(() => ctl.drafts[0].resolve([live]))
    // a read already under way when the game ends brings the rows from before the end
    await put(() => { void store.getState().loadCloud() })
    const early = ctl.reads.at(-1)!
    const { refreshLiveGames } = await import('../hooks/useLiveGames')
    await put(() => { void refreshLiveGames() })
    await put(() => ctl.drafts.at(-1)!.resolve([]))
    await put(() => early.resolve(answer(data(2))))
    expect(text()).not.toMatch(/FINAL|最近一場|LIVE/)
    // the reader comes back to the page: this read answers, the first one still does not
    await put(() => { void store.getState().loadCloud() })
    await put(() => ctl.reads.at(-1)!.resolve(answer(data(3))))
    expect(text()).toMatch(ENDED)
    expect(final()).toContain('3:0')
  })
})

describe('保留比賽', () => {
  it('reads 保留中 on the board and the tab has no red dot; no word about a lost connection', async () => {
    const d = await draft(new Date(Date.now() - 3 * 86400_000).toISOString())
    await open('/live')
    await toFullRead()
    await put(() => ctl.reads[0].resolve(answer(data(1))))
    await put(() => ctl.drafts[0].resolve([{ ...d, state: { ...d.state, suspended: d.updated_at } }]))
    expect(text()).toContain('保留中')
    expect(text()).not.toMatch(/LIVE|天前更新/)
    expect(document.querySelector('[title*="暫時沒有網路"]')).toBeNull()
    expect(screen.queryByLabelText('進攻中')?.style.visibility ?? 'hidden').toBe('hidden')
    expect(document.querySelector('[data-live-dot]')).toBeNull()
  })
})

describe('相簿 when the albums were not read', () => {
  it('says so, not 「還沒有相簿」; 再讀一次 reads the albums', async () => {
    await open('/photos')
    await waitFor(() => expect(ctl.albums.length).toBeGreaterThan(0))
    await put(() => ctl.reads[0].resolve(answer(data(1))))
    await put(() => { for (const a of ctl.albums) a.reject(lost()) })
    // (the page's own file may still be on its way)
    await waitFor(() => expect(text()).toContain('資料讀不出來'))
    expect(text()).not.toContain('還沒有相簿')
    const n = ctl.albums.length
    fireEvent.click(screen.getByRole('button', { name: '再讀一次' }))
    await waitFor(() => expect(ctl.albums.length).toBeGreaterThan(n))
    await put(() => ctl.albums.at(-1)!.resolve([]))
    expect(text()).toContain('還沒有相簿')
  })

  it('an empty list read once is known: a later read that fails takes no open form away', async () => {
    const store = await open('/photos')
    await waitFor(() => expect(ctl.albums.length).toBeGreaterThan(0))
    await put(() => ctl.reads[0].resolve(answer(data(1))))
    await put(() => { for (const a of ctl.albums) a.resolve([]) })
    await put(() => store.setState({ canEditAlbums: () => true }))
    // (the button's name since 2026-12-24)
    fireEvent.click(screen.getByRole('button', { name: '新增相簿' }))
    const field = screen.getByLabelText(/^攝影師/) as HTMLInputElement
    fireEvent.change(field, { target: { value: '小華' } })
    await put(() => { void store.getState().loadAlbums() })
    await put(() => ctl.albums.at(-1)!.reject(lost()))
    expect((screen.getByLabelText(/^攝影師/) as HTMLInputElement).value).toBe('小華')
    expect(text()).not.toContain('資料讀不出來')
  })
})

describe('a shared 全部', () => {
  it('stays while the data that say where the season starts are still on their way', async () => {
    const store = await open('/games?view=results&from=all')
    await settle()
    const two = data(1)
    await put(() => ctl.reads[0].resolve(answer({ ...two, games: [...two.games, { ...two.games[0], id: 'G20270310-01', date: '2027-03-10' }], batting: [...two.batting, pa(1, 1, 'G20270310-01')] })))
    expect(store.getState().seasonFrom).toBe('2027-01-01')
    expect(store.getState().filters.from).toBe('')
  })
})
