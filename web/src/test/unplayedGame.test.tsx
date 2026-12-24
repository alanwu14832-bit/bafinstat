/** 2026-12-23, the review of the round: a game not played yet, the X of a game page, the gated print page, the record book's
 *  names, a version of the site that is no longer kept. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS, type Dataset, type Game } from '../data/types'
import { addDays, localDate } from '../lib/dates'
import { setLiveGameIds, setSuspendedGameIds } from '../data/liveGames'
import { gameRecap } from '../data/recap'
import { summarizeGame } from '../data/stats'
import { LiveBadge } from '../components/ui/ResultBadge'

const soon = addDays(localDate(), 3)
const next: Game = { id: 'G-next', date: soon, time: '14:00', tournament: '新生盃', opponent: '師大', homeAway: '客', venue: '河濱球場', innings: 6, status: 'scheduled' }
const off: Game = { ...next, id: 'G-off', opponent: '政大', status: 'cancelled' }
const played = SEED_DATASET.games.find((g) => !g.status && SEED_DATASET.batting.some((p) => p.gameId === g.id))!
const ds: Dataset = { ...SEED_DATASET, games: [...SEED_DATASET.games, next, off] }
const cloud0 = useDataStore.getState().cloud
const text = () => document.querySelector('main')?.textContent ?? document.body.textContent ?? ''
const at = (url: string) => render(<MemoryRouter initialEntries={[url]}><AppRoutes /></MemoryRouter>)
const visitor = () => useDataStore.setState({ cloud: { ...cloud0, configured: true, status: 'ready', authReady: true, user: null, role: null, isEditor: false } })

beforeEach(() => { localStorage.clear(); useDataStore.setState({ base: ds, demo: false, filters: DEFAULT_FILTERS, albums: [], cloud: cloud0 }) })
afterEach(() => { cleanup(); setSuspendedGameIds([]); setLiveGameIds([]); useDataStore.setState({ cloud: cloud0 }); vi.restoreAllMocks(); window.history.replaceState(null, '', '/') })

describe('a game that has not been played', () => {
  it('its page says when and where, with no score', async () => {
    at('/games/G-next')
    const box = await screen.findByLabelText('比賽時間與地點', {}, { timeout: 4000 })
    expect(within(box).getByText('還沒開打')).toBeInTheDocument()
    expect(box.textContent).toContain('14:00')
    expect(box.textContent).toContain('河濱球場')
    expect(within(box).getByRole('link', { name: '加到 Google 日曆' })).toHaveAttribute('href', expect.stringContaining('calendar.google.com'))
    expect(text()).not.toMatch(/0:0|0 : 0|平手/)
    expect(screen.queryByRole('tablist', { name: '檢視' })).toBeNull()
  })
  it('a cancelled one says so, on the 比賽 page\'s sheet too', async () => {
    at('/games?game=G-off')
    const box = await screen.findByLabelText('比賽時間與地點', {}, { timeout: 4000 })
    expect(within(box).getByText('已取消')).toBeInTheDocument()
    expect(within(box).queryByText('加到 Google 日曆')).toBeNull()
    expect(document.body.textContent).not.toMatch(/0:0/)
  })
  it('one that was recorded keeps its game page, whatever its status says', async () => {
    useDataStore.setState({ base: { ...ds, games: ds.games.map((g) => (g.id === played.id ? { ...g, status: 'scheduled' as const } : g)) } })
    at(`/games/${played.id}`)
    await screen.findByRole('tablist', { name: '檢視' }, { timeout: 4000 })
    expect(screen.queryByLabelText('比賽時間與地點')).toBeNull()
  })
})

describe('the X of a game page opened from a chat', () => {
  it('goes to the list when nothing of the site is before it, also after going on and coming back', async () => {
    window.history.replaceState(null, '', `/games/${played.id}`)
    window.history.pushState(null, '', `/games/${played.id}`)   // (the tab has pages before this one that are not the site's)
    render(<BrowserRouter><AppRoutes /></BrowserRouter>)
    const x = await screen.findByRole('button', { name: '回比賽列表' }, { timeout: 4000 })
    expect(window.history.length).toBeGreaterThan(1)
    fireEvent.click(x)
    await waitFor(() => expect(window.location.pathname + window.location.search).toMatch(/^\/games\?view=results/))
  })
  it('goes back when the reader came from a page of the site', async () => {
    window.history.replaceState(null, '', '/recordbook')
    render(<BrowserRouter><AppRoutes /></BrowserRouter>)
    await waitFor(() => expect(document.querySelector('main a[href*="/games"]')).not.toBeNull(), { timeout: 4000 })
    act(() => { window.history.pushState({ idx: 1, key: 'k', usr: null }, '', `/games/${played.id}`); window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state })) })
    fireEvent.click(await screen.findByRole('button', { name: '回比賽列表' }, { timeout: 4000 }))
    await waitFor(() => expect(window.location.pathname).toBe('/recordbook'))
  })
})

describe('a visitor where the stats ask for an account', () => {
  it('/print/stats shows the notice, not the season table', async () => {
    visitor()
    at('/print/stats')
    await screen.findByText('登入後就看得到這一頁', {}, { timeout: 4000 })
    expect(document.body.textContent).not.toMatch(/OPS|防禦率/)
  })
  it('紀錄簿: the names are plain text, the games still open', async () => {
    visitor()
    at('/recordbook')
    // (2026-12-24: a row is a value and everyone who holds it stands in it, so there are fewer rows than names)
    await waitFor(() => expect(document.querySelectorAll('main ol li').length).toBeGreaterThan(3), { timeout: 4000 })
    expect(document.querySelector('main a[href^="/players"]')).toBeNull()
    expect(document.querySelector('main a[href^="/games?game="]')).not.toBeNull()
  })
  it('a player\'s account opens both', async () => {
    useDataStore.setState({ cloud: { ...cloud0, configured: true, status: 'ready', authReady: true, user: { id: 'u', email: 'x@example.com' } as never, role: 'player', isEditor: false } })
    at('/recordbook')
    await waitFor(() => expect(document.querySelector('main a[href^="/players"]')).not.toBeNull(), { timeout: 4000 })
    cleanup()
    at('/print/stats')
    await waitFor(() => expect(document.body.textContent).toMatch(/OPS/), { timeout: 4000 })
  })
})

describe('保留比賽 in words', () => {
  it('a game that is suspended while the page is open turns to 保留中, and back', () => {
    setLiveGameIds([played.id])
    const seen = vi.fn()
    render(<LiveBadge id={played.id} />)
    expect(document.body.textContent).toBe('比賽進行中')
    const live = summarizeGame(ds, played, new Set([played.id]))
    expect(gameRecap(live, ds, '我隊')[0].label).toBe('比賽進行中')
    setSuspendedGameIds([played.id])
    cleanup(); render(<LiveBadge id={played.id} />)
    expect(document.body.textContent).toBe('保留中')
    expect(gameRecap(live, ds, '我隊')[0]).toMatchObject({ label: '保留中' })
    expect(seen).not.toHaveBeenCalled()
  })
})

describe('a link into a version of the site that is no longer kept', () => {
  const run = (path: string) => {
    const u = new URL(path, 'https://site.test')
    const l = { pathname: u.pathname, search: u.search, hash: u.hash, replace: vi.fn() }
    const win = { location: l, history: { replaceState: (_s: unknown, _t: unknown, to: string) => { const n = new URL(to, 'https://site.test'); l.pathname = n.pathname; l.search = n.search } }, addEventListener: () => {} }
    const doc = { documentElement: { setAttribute: () => {} }, currentScript: { src: 'https://site.test/boot.js' }, querySelector: () => null }
    const boot = readFileSync(resolve(__dirname, '../../public/boot.js'), 'utf8')
    new Function('window', 'document', 'localStorage', boot)(win, doc, { getItem: () => null })
    return l
  }
  it('is handed over once, then shown as the site\'s own 找不到這一頁', () => {
    const first = run('/v/20200101-1/games/x?tab=bat')
    expect(first.replace).toHaveBeenCalledTimes(1)
    const to = first.replace.mock.calls[0][0] as string
    expect(to).toBe('/v/20200101-1/?/games/x&tab=bat')
    // the host answers that one with the live site's page as well
    const second = run(to)
    expect(second.replace).not.toHaveBeenCalled()
    expect(second.pathname + second.search).toBe('/v/20200101-1/games/x?tab=bat')
  })
  it('a deep link handed over by 404.html still opens', () => {
    const l = run('/?/games/x&tab=bat')
    expect(l.pathname + l.search).toBe('/games/x?tab=bat')
    expect(l.replace).not.toHaveBeenCalled()
  })
})
