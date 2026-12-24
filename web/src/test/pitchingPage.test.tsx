/**
 * 投球 (2026-12-24, the art direction's second page): the opening, the wall of strikeouts, 投手, the last four games, who may pitch,
 * the charts — on hand-made games whose every figure can be worked out on paper (7 innings a game).
 *
 *   G1 10/04 資管  甲 7.0 IP, 1 HR (1 ER), 51 pitches
 *   G2 10/10 會計  乙 5.0 IP, 4 HR (4 ER), 43 pitches; 丙 2.0 IP, 4 BB, 30 pitches
 *   G3 10/10 經濟  丁 7.0 IP, 3 HR (3 ER), 55 pitches — the second game of that day
 *   G4 10/18 資工  only the batting was typed in
 *   G5 11/01 機械  甲 6.0 IP, 42 pitches; 戊 1.0 IP, one plate appearance without its pitches
 *   the staff: 28.0 IP, 8 ER, 8 H, 4 BB → 防禦率 2.00, WHIP 0.43; 55 strikeouts, 27 of them looking
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'
import { useDataStore } from '../store/data'
import { PitchingPage } from '../pages/Pitching'

/** what the page hands its line chart (recharts draws nothing in jsdom) */
const charts = vi.hoisted(() => ({ line: [] as Array<Record<string, unknown>> }))
vi.mock('../components/charts/lazy', async (original) => ({
  ...(await original<typeof import('../components/charts/lazy')>()),
  LineChartCard: (props: Record<string, unknown>) => { charts.line.push(props); return <section><h2>{String(props.title)}</h2></section> },
}))

const OUTS = ['I', 'II', 'III']
const KS = ['CS', 'SS', 'SS'], KC = ['SS', 'F', 'CS']
type Play = [result: string, pitches: string[], code?: string]
const CLEAN: Play[] = [['三振', KS], ['三振', KC], ['內滾', ['IP']]]
const HR: Play = ['全壘打', ['B', 'IP'], 'ER'], BB: Play = ['保送', ['B', 'B', 'B', 'B'], 'L']

/** half an inning of ours in the field: an out takes the next of I, II, III */
function half(gameId: string, inning: number, pitcher: string, plays: Play[] = CLEAN): PitchingPA[] {
  let outs = 0
  return plays.map(([result, pitches, code], i) => {
    const row: PitchingPA = { gameId, inning, outsBefore: outs, basesBefore: '無', oppOrder: (i % 9) + 1, pitcher, pitches, result, code: code ?? OUTS[outs], sba: 0, cs: 0, wp: 0, pb: 0, pk: 0 }
    if (!code) outs++
    return row
  })
}
const clean = (gameId: string, pitcher: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => half(gameId, from + i, pitcher)).flat()
const atBat = (gameId: string, batter: string, more: Partial<BattingPA> = {}): BattingPA => ({ gameId, inning: 1, outsBefore: 0, basesBefore: '無', order: 1, pos: 'CF', batter, pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, code: 'L', ...more } as BattingPA)
const game = (id: string, date: string, opponent: string, more: Partial<Game> = {}): Game => ({ id, date, opponent, tournament: '友誼賽', homeAway: '主', ...more })

const G1 = [...half('G1', 1, '甲', [HR, ...CLEAN]), ...clean('G1', '甲', 2, 7)]
const G2 = [...clean('G2', '乙', 1, 4), ...half('G2', 5, '乙', [HR, HR, HR, HR, ...CLEAN]), ...half('G2', 6, '丙', [BB, BB, ...CLEAN]), ...half('G2', 7, '丙', [BB, BB, ...CLEAN])]
const G3 = [1, 2, 3].flatMap((n) => half('G3', n, '丁', [HR, ...CLEAN])).concat(clean('G3', '丁', 4, 7))
const G5 = [...clean('G5', '甲', 1, 6), ...half('G5', 7, '戊', [['三振', KS], ['外飛', []], ['內滾', ['IP']]])]
const roster = [['甲', '18'], ['乙', '22'], ['丙', '1'], ['丁', '82'], ['戊', '9'], ['己', '7']].map(([name, number]) => ({ name, number, positions: 'P', primaryPos: 'P' }))
const DATA: Dataset = {
  ...EMPTY_DATASET, roster,
  games: [game('G1', '2026-10-04', '資管', { winningPitcher: '甲' }), game('G2', '2026-10-10', '會計', { time: '09:00' }), game('G3', '2026-10-10', '經濟', { time: '14:00' }), game('G4', '2026-10-18', '資工'), game('G5', '2026-11-01', '機械')],
  batting: ['G1', 'G2', 'G3', 'G4', 'G5'].map((g) => atBat(g, '己')),
  pitching: [...G1, ...G2, ...G3, ...G5],
}

let where = ''
function Where() { const l = useLocation(); where = decodeURIComponent(l.pathname + l.search); return null }
const open = (data: Dataset = DATA, url = '/pitching') => {
  useDataStore.setState({ base: data, demo: false, filters: DEFAULT_FILTERS, seasonFrom: '' })
  return render(<MemoryRouter initialEntries={[url]}><Where /><Routes><Route path="/pitching" element={<PitchingPage />} /><Route path="*" element={<p>elsewhere</p>} /></Routes></MemoryRouter>)
}
const heads = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const section = (id: string) => document.getElementById(id)!
/** a FigureTable's rows as their cells' words */
const cells = (label: string) => [...screen.getByRole('table', { name: label }).querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent))
const last = <T,>(list: T[]): T => list[list.length - 1]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 2, 10, 0))
  charts.line.length = 0
  try { localStorage.clear() } catch { /* none */ }
})
afterEach(() => { cleanup(); vi.useRealTimers(); useDataStore.setState({ filters: DEFAULT_FILTERS }) })

describe('投球: the numbers of the page', () => {
  it('the opening: 我隊防禦率 large, the man with the most innings, each figure a way into the table', () => {
    open()
    const lead = screen.getByRole('heading', { level: 1, name: '投球' }).closest('header')!
    expect(within(lead).getByRole('link', { name: '我隊防禦率 2.00' })).toHaveAttribute('href', '/pitching?view=basic&sort=era&dir=asc#stats')
    // (8 hits of 92 at bats: 84 outs and the 8 home runs; the four walks are none)
    expect(within(lead).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['28.0局', '.087被打擊率', '0.43WHIP', expect.stringMatching(/%CSW$/)])
    expect(within(lead).getByRole('button')).toHaveTextContent('甲1813.0 局防禦率 0.54')
  })
  it('the wall: a card a strikeout in the order they came, turned round for a third strike looked at', () => {
    open()
    const wall = screen.getByRole('region', { name: '55 次三振' })
    expect(within(wall).getAllByRole('button').map((b) => b.querySelector('span:last-child')!.closest('button')!.textContent!.replace(/^(.)K*/, '$1 '))).toEqual(['甲 26 次三振，13 次沒揮棒', '丁 14 次三振，7 次沒揮棒', '乙 10 次三振，5 次沒揮棒', '丙 4 次三振，2 次沒揮棒', '戊 1 次三振'])
  })
  it('投手: the most innings first, a rate under the minimum in grey, the staff under the line', () => {
    open()
    expect(cells('投手')).toEqual([
      ['甲', '13.0', '0.54', '0.08', '1'], ['丁', '7.0', '3.00', '0.43', '3'], ['乙', '5.0', '5.60', '0.80', '4'], ['丙', '2.0', '0.00', '2.00', '0'], ['戊', '1.0', '0.00', '0.00', '0'],
    ])
    const table = screen.getByRole('table', { name: '投手' })
    expect([...table.querySelectorAll('tfoot tr > *')].map((c) => c.textContent)).toEqual(['全隊', '28.0', '2.00', '0.43', '8'])
    // five games played: five innings make a rate (大專規程); 丙's two do not, and it says so
    const era = (name: string) => within(within(table).getByRole('button', { name: new RegExp(`^${name}：`) }).closest('tr')!).getAllByText(/^\d\.\d\d$/)[0]
    expect(era('乙').className).not.toContain('text-ink-2')
    expect(era('丙').className).toContain('text-ink-2')
    expect(within(section('pitchers')).getByText('防禦率每 7 局。灰字：未滿 5 局')).toBeInTheDocument()
  })
  it('最近四場: the four with a pitching row (the game typed in with its batting only is none), 沒記完 where pitches are missing; the pitchers as in 誰可以投 beside it', () => {
    open()
    const table = screen.getByRole('table', { name: '最近四場的用球數' })
    expect(within(table).getAllByRole('columnheader').slice(1).map((h) => h.textContent)).toEqual(['資管10/4', '會計10/10', '經濟10/10', '機械11/1'])
    expect(cells('最近四場的用球數')).toEqual([['甲', '51', '', '', '42'], ['戊', '', '', '', '沒記完'], ['丁', '', '', '55', ''], ['乙', '', '43', '', ''], ['丙', '', '30', '', '']])
  })
  it('誰可以投: who has to rest first, then the last to have thrown; the ones without an outing by name', () => {
    open()
    // 42 pitches yesterday: one day of rest; 55 and 43 three weeks ago: long over
    expect(cells('誰可以投').map((r) => [r[0], r[1], r[2], r[3]])).toEqual([
      ['甲', '11/1', '42', '11/3（二）起可投'], ['戊', '11/1', '沒記完', '可以上場'], ['丁', '10/10', '55', '可以上場'], ['乙', '10/10', '43', '可以上場'], ['丙', '10/10', '30', '可以上場'],
    ])
    expect(screen.getByText('也可以上場：己')).toBeInTheDocument()
  })
  it('the trend: a point a game with pitching, two games of one day each its own', () => {
    open()
    const line = last(charts.line) as { data: unknown[] }
    expect(line.data).toEqual([
      { id: 'G1', name: '10/4', ERA: 1, WHIP: 0.14 }, { id: 'G2', name: '10/10', ERA: 2.5, WHIP: 0.64 }, { id: 'G3', name: '10/10', ERA: 2.67, WHIP: 0.57 }, { id: 'G5', name: '11/1', ERA: 2, WHIP: 0.43 },
    ])
  })
  it('a game without an out yet has no rate: no 0.00 on the line', () => {
    open({ ...DATA, pitching: [...half('G1', 1, '甲', [HR]), ...G2, ...G3] })
    expect((last(charts.line) as { data: Array<{ id: string; ERA: number }> }).data.map((d) => [d.id, d.ERA])).toEqual([['G2', 5], ['G3', 4]])
  })
})

describe('投球: what a click does', () => {
  it('a pitcher anywhere opens 球員快看, his name in the address', async () => {
    for (const row of [() => within(section('strikeouts')).getAllByRole('button')[1], () => within(section('pitchers')).getByRole('button', { name: /^丁：7\.0 局，防禦率 3\.00，WHIP 0\.43，失 3 分$/ }), () => within(section('workload')).getByRole('button', { name: '丁：10/10 對 經濟 55 球' }), () => screen.getByRole('button', { name: '丁：10/10 投 55 球，可以上場' }), () => screen.getByRole('button', { name: /^丁：防禦率 3\.00/ }), () => screen.getByRole('button', { name: /^丁：CSW/ })]) {
      open()
      await act(async () => { fireEvent.click(row()) })
      expect(where).toBe('/pitching?peek=丁')
      cleanup()
    }
  })
  it('a game\'s head opens the game; 投手休息表 is the way to the rest table', async () => {
    open()
    expect(screen.getByRole('link', { name: '投手休息表' })).toHaveAttribute('href', '/pitching/rest')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '經濟 10/10' })) })
    expect(where).toMatch(/^\/games\?game=G3/)
  })
  it('two seasons: 投手 narrows the page to one', async () => {
    const old = game('G0', '2024-10-05', '國企')
    open({ ...DATA, games: [old, ...DATA.games], pitching: [...clean('G0', '甲', 1, 7), ...DATA.pitching] })
    expect(cells('投手')[0]).toEqual(['甲', '20.0', '0.35', '0.05', '1'])
    const seasons = within(screen.getByRole('group', { name: '只看一季' })).getAllByRole('button')
    expect(seasons).toHaveLength(2)
    await act(async () => { fireEvent.click(seasons[0]) })
    expect(cells('投手')).toEqual([['甲', '7.0', '0.00', '0.00', '0']])
    expect(useDataStore.getState().filters.from <= '2024-10-05' && useDataStore.getState().filters.to >= '2024-10-05').toBe(true)
  })
})

describe('投球: little, or nothing, to show', () => {
  it('the charts pair up, and every part says something of its own', () => {
    open()
    expect(heads().slice(-6)).toEqual(['情境拆分', '防禦率和 FIP', 'ERA / WHIP 走勢', '好壞球分佈', 'CSW% 排行', '甲 的每一場'])
  })
  it('one game: its pitches once, no line through one point, no FIP of an inning', () => {
    open({ ...DATA, games: [DATA.games[1]], batting: [atBat('G2', '己')], pitching: G2 })
    expect(screen.getByRole('heading', { name: '這場的用球數' })).toBeInTheDocument()
    expect(heads().slice(-2)).toEqual(['好壞球分佈', 'CSW% 排行'])
    expect(charts.line).toHaveLength(0)
  })
  it('a ranking of one is none: 好壞球分佈 has the row to itself', () => {
    open({ ...DATA, games: [DATA.games[0]], batting: [atBat('G1', '己')], pitching: G1 })
    expect(heads()).not.toContain('CSW% 排行')
    expect(screen.getByRole('heading', { name: '好壞球分佈' }).closest('section, [class*="col-span-2"]')!.className).toContain('col-span-2')
    // and a staff of one has no line under it
    expect(screen.getByRole('table', { name: '投手' }).querySelector('tfoot')).toBeNull()
  })
  it('games typed in with the batting only: said once, and who may pitch', () => {
    open({ ...DATA, games: [DATA.games[3]], batting: [atBat('G4', '己')], pitching: [] })
    expect(screen.getByText('這場沒有投球紀錄')).toBeInTheDocument()
    expect(heads()).toEqual(['誰可以投'])
    expect(screen.getByText('可以上場：甲、乙、丙、丁、戊、己')).toBeInTheDocument()
  })
  it('no strikeout: no wall, and no chip that leads nowhere', async () => {
    open({ ...DATA, pitching: DATA.pitching.map((p) => (p.result === '三振' ? { ...p, result: '內滾', pitches: ['IP'] } : p)) })
    expect(section('strikeouts')).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: '投手' })).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: '三振' })).toBeNull()
  })
})

describe('投球: 隊內賽', () => {
  // the day before: 丙 for our side (21 batters of 5 pitches: 105), 乙 for the other (3 of 11: 33)
  const intra: Dataset = {
    ...DATA,
    games: [...DATA.games, game('G6', '2026-11-01', '白隊', { time: '16:00', dayRoster: { starters: [], bench: [], reentry: false, intra: { team: '紅隊', opp: { starters: [{ name: '己', pos: 'CF', order: 1 }], bench: [] } } } as unknown as Game['dayRoster'] })],
    batting: [...DATA.batting, ...[0, 1, 2].map((o) => atBat('G6', '甲', { outsBefore: o, code: OUTS[o], result: '外飛', pitches: [...Array(10).fill('F'), 'IP'], oppPitcher: '乙' } as Partial<BattingPA>))],
    pitching: [...DATA.pitching, ...clean('G6', '丙', 1, 7).map((p) => ({ ...p, result: '內滾', pitches: ['F', 'F', 'F', 'F', 'IP'], oppBatter: '己' }))],
  }
  it('the numbers leave it out, the arms do not: both sides of it count for who may pitch', () => {
    open(intra)
    expect(screen.getByRole('link', { name: '我隊防禦率 2.00' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: '最近四場的用球數' }).textContent).not.toContain('隊內賽')
    const board = new Map(cells('誰可以投').map((r) => [r[0], r.slice(1)]))
    // (105 pitches: four days; 33: one)
    expect(board.get('丙')).toEqual(['11/1', '105', '11/6（五）起可投'])
    expect(board.get('乙')).toEqual(['11/1', '33', '11/3（二）起可投'])
  })
  it('counted in: one game, one column, the pitchers of both sides', async () => {
    open(intra)
    await act(async () => { useDataStore.getState().setFilters({ intra: 'include' }) })
    const table = screen.getByRole('table', { name: '最近四場的用球數' })
    expect(within(table).getAllByRole('columnheader').slice(1).map((h) => h.textContent)).toEqual(['會計10/10', '經濟10/10', '機械11/1', '隊內賽11/1'])
    const rows = new Map(cells('最近四場的用球數').map((r) => [r[0], r]))
    expect([rows.get('乙')![4], rows.get('丙')![4]]).toEqual(['33', '105'])
  })
  it('one who threw for both sides of it: one number, as in 誰可以投', async () => {
    open({ ...intra, pitching: [...intra.pitching, ...half('G6', 8, '乙', [['內滾', ['F', 'IP']]])] })
    await act(async () => { useDataStore.getState().setFilters({ intra: 'include' }) })
    const of = (table: string) => cells(table).find((r) => r[0] === '乙')!
    expect([of('最近四場的用球數')[4], of('誰可以投')[2]]).toEqual(['35', '35'])
  })
})
