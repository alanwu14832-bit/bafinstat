/**
 * 2026-12-24, the review of 美術更新 A＋B: what the reviewers found on the five pages, each by its own small case.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { PaPartsCard } from '../components/charts/PaPartsCard'
import { RankGrid } from '../components/charts/RankGrid'
import { SeasonBoard } from '../components/ui/SeasonBoard'
import { Broadcast } from '../components/ui/Broadcast'
import { GameStarsCard } from '../components/game/GameStarsCard'
import { buildFeed } from '../data/broadcast'
import { blewSave, gameStars } from '../data/gameStars'
import type { ReachSummary } from '../data/reach'
import { SEED_DATASET } from '../data/seed'
import { summarizeGame } from '../data/stats'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'
import { setLiveGameIds, setSuspendedGameIds } from '../data/liveGames'
import { useDataStore } from '../store/data'

const cloud0 = useDataStore.getState().cloud
beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); setSuspendedGameIds([]); setLiveGameIds([]); useDataStore.setState({ cloud: cloud0 }) })

const B = (gameId: string, inning: number, batter: string, x: Partial<BattingPA> = {}): BattingPA => ({ gameId, inning, batter, order: 1, pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...x })
const P = (gameId: string, inning: number, pitcher: string, x: Partial<PitchingPA> = {}): PitchingPA => ({ gameId, inning, pitcher, oppOrder: 1, pitches: ['IP'], result: '內滾', code: 'I', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...x })

describe('a game that was started and left without a plate appearance', () => {
  const left: Game = { id: 'G-left', date: '2026-10-05', tournament: '友誼賽', opponent: '師大', homeAway: '客', innings: 6 }
  const as = (role: 'recorder' | null) => useDataStore.setState({
    base: { ...SEED_DATASET, games: [...SEED_DATASET.games, left] }, demo: false, filters: DEFAULT_FILTERS, albums: [],
    cloud: { ...cloud0, configured: true, status: 'ready', authReady: true, user: role ? ({ id: 'u1', email: 'a@team.tw' } as never) : null, role, isEditor: !!role },
  })
  const open = () => render(<MemoryRouter initialEntries={['/games/G-left']}><AppRoutes /></MemoryRouter>)
  const text = () => document.querySelector('main')?.textContent ?? ''
  it('a reader: 還沒紀錄, no 0:0 that is over', async () => {
    as(null); open()
    expect(within(await screen.findByLabelText('比賽時間與地點', {}, { timeout: 4000 })).getByText('還沒紀錄')).toBeInTheDocument()
    expect(text()).not.toMatch(/終場|和局|0:0/)
  })
  it('a recorder: its own page (where it can be typed in or deleted), which says 還沒紀錄 too', async () => {
    as('recorder'); open()
    await screen.findByRole('tablist', { name: '檢視' }, { timeout: 4000 })
    expect(screen.queryByLabelText('比賽時間與地點')).toBeNull()
    expect(text()).toContain('還沒紀錄')
    expect(text()).not.toContain('終場')
  })
})

describe('誰決定了這一場: a 勝投 who had lost the lead he came in to hold', () => {
  // us first: 4 runs in the 1st; 甲 five clean innings, 乙 comes in 4:0 ahead with the bases… and gives up 4, then we score again
  const game: Game = { id: 'G1', date: '2026-10-03', tournament: '友誼賽', opponent: '測試隊', homeAway: '客', innings: 6, winningPitcher: '乙' }
  const clean = (n: number, who: string) => ['I', 'II', 'III'].map((code, i) => P('G1', n, who, { code, oppOrder: i + 1 }))
  const ds: Dataset = {
    ...EMPTY_DATASET, games: [game],
    batting: [B('G1', 1, '子', { result: '全壘打', run: 1, rbi: 1 }), B('G1', 6, '丑', { result: '全壘打', run: 1, rbi: 1 }), B('G1', 6, '丑', { result: '全壘打', run: 1, rbi: 1 })],
    pitching: [...[1, 2, 3, 4].flatMap((n) => clean(n, '甲')), P('G1', 5, '乙', { result: '全壘打', code: 'ER' }), ...clean(5, '乙'), ...clean(6, '乙')],
  }
  it('the best batter leads, the 勝投 stands under him; one who kept the lead still leads', () => {
    const s = summarizeGame(ds, game)
    expect(blewSave(s, ds, '乙')).toBe(true)
    expect(blewSave(s, ds, '甲')).toBe(false)
    expect(gameStars(s, ds).map((x) => [x.label, x.name])).toEqual([['打擊', '丑'], ['勝投', '乙']])
    const kept = { ...ds, games: [{ ...game, winningPitcher: '甲' }] }
    expect(gameStars(summarizeGame(kept, kept.games[0]), kept).map((x) => x.name)).toEqual(['甲', '丑'])
  })
  it('a batter with a home run: his line has it, and every name is a link with a finger\'s room', () => {
    const stars = gameStars(summarizeGame(ds, game), ds)
    expect(stars[0].line).toBe('2 打數 2 安・2 轟・2 打點')
    render(<MemoryRouter><GameStarsCard stars={stars} open /></MemoryRouter>)
    const links = screen.getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['丑', '乙'])
    for (const a of links) expect(a).toHaveClass('tap-44')
  })
})

describe('the charts', () => {
  it('六項排行: as many as read the same as the last of the four are counted under it', () => {
    const row = (name: string, value: number) => ({ name, value })
    const { rerender } = render(<MemoryRouter><RankGrid metrics={[{ key: 'a', title: '打擊率', avg: 0.3, max: 0.6, format: (v) => v.toFixed(3), more: 2, rows: [row('甲', 0.6), row('乙', 0.5), row('丙', 0.5), row('丁', 0.5)] }]} /></MemoryRouter>)
    expect(within(screen.getByRole('region', { name: '打擊率' })).getByText(/還有 2 人/)).toHaveTextContent('還有 2 人 0.500')
    rerender(<MemoryRouter><RankGrid metrics={[{ key: 'a', title: '打擊率', avg: 0.3, max: 0.6, format: (v) => v.toFixed(3), more: 0, rows: [row('甲', 0.6)] }]} /></MemoryRouter>)
    expect(screen.queryByText(/還有/)).toBeNull()
  })
  it('打席: each piece is as wide as its share, whatever the words under it need', () => {
    const data: ReachSummary = { pa: 40, hits: 1, walks: 9, roe: 2, times: 12, obp: 0.25, obpWithErrors: 0.3, giftRuns: 0, byBatter: [] }
    const { container } = render(<PaPartsCard data={data} />)
    const grow = [...container.querySelectorAll<HTMLElement>('[data-part]')].map((x) => [x.dataset.part, x.style.flexGrow])
    expect(Object.fromEntries(grow)).toMatchObject({ hits: '1', walks: '9' })
  })
})

describe('the pages\' small print', () => {
  it('整季計分牌: a Latin letter in a name written downwards has a square of its own (Safari laid it on the next character)', () => {
    const g = (id: string, opponent: string): Game => ({ id, date: '2026-10-03', tournament: '友誼賽', opponent, homeAway: '客', innings: 6 })
    const ds: Dataset = { ...EMPTY_DATASET, games: [g('G1', '資機霸A'), g('G2', 'NTUST')], batting: [B('G1', 1, '子', { run: 1 }), B('G2', 1, '子', { run: 1 })], pitching: [P('G1', 1, '甲'), P('G2', 1, '甲')] }
    render(<MemoryRouter><SeasonBoard summaries={ds.games.map((x) => summarizeGame(ds, x))} /></MemoryRouter>)
    const [mixed, latin] = screen.getAllByRole('link')
    expect([...mixed.querySelectorAll('[class*="text-combine-upright"]')].map((x) => x.textContent)).toEqual(['A'])
    expect(latin.querySelector('[class*="text-combine-upright"]')).toBeNull()
    expect(mixed.textContent).toContain('資機霸A')
  })
  it('文字轉播: a finished half says its runs once, at the end of its line; the rest under it when it is open', () => {
    const rows = [B('g', 1, '甲', { result: '全壘打', run: 1, rbi: 1, loc: 8, traj: 'F' }), ...['I', 'II', 'III'].map((code, i) => B('g', 1, '乙丙丁'[i], { order: i + 2, result: '內滾', code, loc: 6 }))]
    render(<Broadcast halves={buildFeed({ homeAway: '客', opponent: '對手', batting: rows, pitching: [P('g', 1, '壬')] })} weTop allOpen />)
    const half = screen.getByRole('region', { name: /^一局上/ }), head = within(half).getAllByRole('button')[0]
    expect(head.textContent!.match(/1 分/g)).toHaveLength(1)
    expect(head.textContent).toContain('1 安打')
  })
  it('文字轉播: the half being played is marked in the row of chips, which moves by itself and never the page', () => {
    const into = Element.prototype.scrollIntoView
    let moved = 0
    Element.prototype.scrollIntoView = () => { moved++ }
    try {
      const halves = buildFeed({ homeAway: '客', opponent: '對手', batting: [B('g', 1, '甲'), B('g', 2, '乙')], pitching: [P('g', 1, '壬')] })
      render(<Broadcast halves={halves.map((h, i) => (i === halves.length - 1 ? { ...h, done: false } : h))} weTop />)
      expect(within(screen.getByRole('navigation', { name: '跳到某一局' })).getAllByRole('button').filter((b) => b.hasAttribute('aria-current'))).toHaveLength(1)
      expect(moved).toBe(0)
    } finally { Element.prototype.scrollIntoView = into }
  })
})

describe('球員快看: 投球 has a pitcher in several tables', () => {
  it('closing gives the keyboard back to the name it was opened from, not to the first table he is in', async () => {
    const had = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: /min-width: (1280|640)px/.test(q), media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as never
    try {
      useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS })
      render(<MemoryRouter initialEntries={['/pitching']}><AppRoutes /></MemoryRouter>)
      const tables = await screen.findAllByRole('table', {}, { timeout: 8000 })
      const withRows = tables.map((t) => [...t.querySelectorAll<HTMLElement>('[data-row-key]')]).filter((r) => r.length)
      const first = withRows[0].map((r) => r.dataset.rowKey), again = withRows.slice(1).flat().find((r) => first.includes(r.dataset.rowKey) && r.querySelector('button'))!
      const name = again.querySelector<HTMLElement>('button')!
      name.focus(); fireEvent.click(name)
      const panel = await screen.findByTestId('player-peek')
      fireEvent.click(within(panel).getByRole('button', { name: '關閉球員摘要' }))
      await waitFor(() => expect(document.activeElement).toBe(name))
    } finally { window.matchMedia = had }
  })
})
