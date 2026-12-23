/**
 * Before the first answer (2026-12-22). A device that has never read the site's database (a first visit, LINE's own
 * browser) used to see pages drawn from nothing until it came: 「找不到這場比賽」 on a shared game, 「沒有比賽」 on 比賽, the two
 * built-in games on the 系隊's 總覽. Now nothing is said before it is known. The fake read is held by the test.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DATASET, type Dataset } from '../data/types'
import { TEAM } from '../config/team'

const ctl = vi.hoisted(() => ({
  reads: [] as Array<{ resolve: (a: unknown) => void; reject: (e: Error) => void }>,
  drafts: [] as Array<{ resolve: (a: unknown) => void; reject: (e: Error) => void }>,
  heads: [] as Array<(a: unknown) => void>,
}))

vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  cloudConfigured: true,
  fetchCloudDataset: () => new Promise((resolve, reject) => { ctl.reads.push({ resolve, reject }) }),
  listCloudDrafts: () => new Promise((resolve, reject) => { ctl.drafts.push({ resolve, reject }) }),
  listCloudDraftHeads: () => new Promise((resolve) => { ctl.heads.push(resolve) }),
  currentUser: async () => null,
  onAuthChange: () => () => undefined,
  subscribeCloudChanges: () => () => undefined,
}))
vi.mock('../data/albums', async (orig) => ({ ...(await orig<typeof import('../data/albums')>()), loadCloudAlbums: async () => [] }))
vi.mock('../data/registrations', async (orig) => ({ ...(await orig<typeof import('../data/registrations')>()), loadCloudRegistrations: async () => null }))

const GAME = 'G20261213-01'
const pa = (seq: number, result: string, run = 0) => ({ gameId: GAME, seq, inning: 1, order: seq, batter: '王小明', pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi: run }) as unknown as Dataset['batting'][number]
const data = (id = GAME): Dataset => ({
  ...EMPTY_DATASET,
  games: [{ id, date: '2026-12-13', tournament: '新生盃', opponent: '資機霸A', homeAway: '客', innings: 6 }],
  batting: [pa(1, '一安', 1), pa(2, '滾地出局')].map((p) => ({ ...p, gameId: id })),
})
const answer = (d: Dataset) => ({ dataset: d, missing: [] })
const NOT_FOUND = '找不到這場比賽'

/** the site as a fresh tab: a new store, so what the device has stored is read again */
async function open(path: string) {
  vi.resetModules()
  ctl.reads.length = 0; ctl.drafts.length = 0; ctl.heads.length = 0
  const { AppRoutes } = await import('../App')
  const { useDataStore } = await import('../store/data')
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
  await waitFor(() => expect(ctl.reads.length).toBeGreaterThan(0))
  return useDataStore
}
const text = () => document.querySelector('main')?.textContent ?? ''
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 60)) })

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('a device that has never read the site', () => {
  it('starts empty, not from the built-in games', async () => {
    const store = await open('/guide')
    expect(store.getState().base.games).toHaveLength(0)
  })

  it('a shared game waits for the data, then shows the game', async () => {
    await open(`/games/${GAME}`)
    await waitFor(() => expect(document.querySelector('main [aria-label="載入中"]')).toBeTruthy(), { timeout: 5000 })
    await settle()
    expect(text()).not.toContain(NOT_FOUND)
    await act(async () => { ctl.reads[0].resolve(answer(data())) })
    await waitFor(() => expect(text()).toContain('資機霸A'), { timeout: 8000 })
    expect(document.title).toBe(`${(await import('../data/seed')).TEAM_NAME} 1:0 資機霸A｜${TEAM.short} Stats`)
  }, 20_000)

  it('a game that is not there is only called missing once the data is in', async () => {
    await open('/games/G-NOPE')
    await settle()
    expect(text()).not.toContain(NOT_FOUND)
    await act(async () => { ctl.reads[0].resolve(answer(data())) })
    await waitFor(() => expect(text()).toContain(NOT_FOUND), { timeout: 8000 })
  }, 20_000)

  it('比賽 does not say 沒有比賽 meanwhile', async () => {
    await open('/games?view=results')
    await settle()
    expect(text()).not.toMatch(/沒有比賽|0 場/)
    await act(async () => { ctl.reads[0].resolve(answer(data())) })
    await waitFor(() => expect(text()).toContain('資機霸A'), { timeout: 8000 })
  }, 20_000)

  it('總覽 opens with the team and no numbers', async () => {
    await open('/')
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(TEAM.org), { timeout: 8000 })
    expect(text()).not.toMatch(/沒有比賽|0 場|勝率/)
    await act(async () => { ctl.reads[0].resolve(answer(data())) })
    await waitFor(() => expect(text()).toContain('勝率'), { timeout: 8000 })
  }, 20_000)

  const NOTHING_ON = '目前沒有進行中的比賽'
  it('即時比分 does not say that nothing is on before the list is read', async () => {
    await open('/live')
    await waitFor(() => expect(text()).toContain('即時比分'), { timeout: 8000 })
    await act(async () => { ctl.reads[0].resolve(answer(data())) })
    await settle()
    expect(text()).not.toContain(NOTHING_ON)
    await act(async () => { for (const h of ctl.heads) h([]); for (const d of ctl.drafts) d.resolve([]) })
    await waitFor(() => expect(text()).toContain(NOTHING_ON), { timeout: 8000 })
  }, 20_000)

  it('即時比分 waits for the recording when the list says a game is on', async () => {
    await open('/live')
    await waitFor(() => expect(text()).toContain('即時比分'), { timeout: 8000 })
    const now = new Date().toISOString()
    await act(async () => { ctl.reads[0].resolve(answer(data())); for (const h of ctl.heads) h([{ game_id: 'G-NOW', updated_at: now, finished: false, practice: false }]) })
    await settle()
    expect(ctl.heads.length).toBeGreaterThan(0)
    expect(text()).not.toContain(NOTHING_ON)
  }, 20_000)

  it('a read that fails says so and can be tried again', async () => {
    await open(`/games/${GAME}`)
    await act(async () => { ctl.reads[0].reject(new Error('Failed to fetch')) })
    await waitFor(() => expect(text()).toContain('資料讀不出來'), { timeout: 8000 })
    expect(text()).not.toContain(NOT_FOUND)
    fireEvent.click(screen.getByRole('button', { name: '再讀一次' }))
    expect(ctl.reads).toHaveLength(2)
    await act(async () => { ctl.reads[1].resolve(answer(data())) })
    await waitFor(() => expect(text()).toContain('資機霸A'), { timeout: 8000 })
  }, 20_000)
})

describe('a device with a copy from last time', () => {
  it('shows it at once, and a newer game than the copy waits for the fresh answer', async () => {
    localStorage.setItem('bafin.dataset.v1', JSON.stringify({ base: data('G20261206-01'), importedAt: '2026-12-06T10:00:00Z' }))
    const store = await open(`/games/${GAME}`)
    expect(store.getState().base.games).toHaveLength(1)
    await settle()
    expect(text()).not.toContain(NOT_FOUND)
    await act(async () => { ctl.reads[0].resolve(answer(data())) })
    await waitFor(() => expect(text()).toContain('資機霸A'), { timeout: 8000 })
  }, 20_000)

  it('the list is drawn from the copy without waiting', async () => {
    localStorage.setItem('bafin.dataset.v1', JSON.stringify({ base: data(), importedAt: '2026-12-06T10:00:00Z' }))
    await open('/games?view=results')
    await waitFor(() => expect(text()).toContain('資機霸A'), { timeout: 8000 })
    expect(ctl.reads).toHaveLength(1)
  }, 20_000)
})
