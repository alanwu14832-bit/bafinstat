/**
 * 紀錄簿's page as it is laid out since 2026-12-24: one record over the page with its holder, then a value a row with everyone who
 * holds it. Five games made by hand, so every figure here can be counted from the rows below.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDataStore } from '../store/data'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'
import { RecordsPage } from '../pages/Records'
import { columnsUsed } from '../components/ui/RecordCard'
import { downloadCsv } from '../lib/csv'
import { localDate } from '../lib/dates'

vi.mock('../lib/csv', async (real) => ({ ...(await real<typeof import('../lib/csv')>()), downloadCsv: vi.fn() }))

// this year's games, so the season is 進行中 whenever the test is run
const Y = localDate().slice(0, 4)
const game = (n: number, day: string, opponent: string): Game => ({ id: `g${n}`, date: `${Y}-${day}`, tournament: '新生盃', opponent, homeAway: '主', innings: 7 })
const games = [game(1, '01-02', '醫學'), game(2, '01-03', '經濟'), game(3, '01-04', '國企'), game(4, '01-05', '機械'), game(5, '01-06', '資工')]
const bat = (gameId: string, batter: string, result: string, run = 0, rbi = 0): BattingPA => ({ gameId, inning: 1, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi, ...(run ? { code: 'R' } : {}) })
const pit = (gameId: string, pitcher: string, result: string, code: string): PitchingPA => ({ gameId, inning: 1, pitcher, pitches: ['IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, code })
const many = <T,>(n: number, make: () => T) => Array.from({ length: n }, make)
const ds: Dataset = {
  ...EMPTY_DATASET, games,
  roster: [{ name: '甲', number: '7' }, { name: '乙', number: '8' }, { name: '丙', status: '畢業' }],
  batting: [
    // g1: 甲 3 hits (a home run: 6 bases), 乙 2; we score 3
    bat('g1', '甲', '一安', 1), bat('g1', '甲', '一安', 1), bat('g1', '甲', '全壘打', 1, 3), bat('g1', '乙', '一安'), bat('g1', '乙', '一安'),
    // g2: 乙 3 hits; 2 runs. g3: 甲 3 hits again, nobody scores
    bat('g2', '乙', '一安', 1), bat('g2', '乙', '一安', 1), bat('g2', '乙', '一安'), ...many(3, () => bat('g3', '甲', '一安')),
    bat('g4', '丙', '三振', 0), bat('g4', '乙', '保送', 1, 0), bat('g5', '乙', '保送', 1, 0),
  ],
  // we win g1 3:1, g2 2:0, lose g3 0:2, win g4 1:0, g5 1:0; 丁 strikes out 4 in g1 and 5 in g2
  pitching: [
    pit('g1', '丁', '一安', 'R'), ...many(4, () => pit('g1', '丁', '三振', 'I')), ...many(5, () => pit('g2', '丁', '三振', 'I')),
    pit('g3', '戊', '一安', 'R'), pit('g3', '戊', '一安', 'ER'), pit('g4', '戊', '三振', 'I'), pit('g5', '戊', '三振', 'I'),
  ],
}
const cloud0 = useDataStore.getState().cloud
const Url = () => { const { pathname, search } = useLocation(); return <output data-testid="url">{decodeURIComponent(pathname + search)}</output> }
const at = (path: string, base: Dataset = ds) => {
  useDataStore.setState({ base, demo: false, filters: DEFAULT_FILTERS })
  return render(<MemoryRouter initialEntries={[path]}><RecordsPage /><Url /></MemoryRouter>)
}
const visitor = () => useDataStore.setState({ cloud: { ...cloud0, configured: true, status: 'ready', authReady: true, user: null, role: null, isEditor: false } })
const url = () => screen.getByTestId('url').textContent
/** the dark opening's words */
const lead = () => document.querySelector<HTMLElement>('.lead')!
const listed = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((li) => li.textContent)

beforeEach(() => { localStorage.clear(); useDataStore.setState({ cloud: cloud0 }) })
afterEach(() => { cleanup(); useDataStore.setState({ cloud: cloud0 }); vi.clearAllMocks() })

describe('開場', () => {
  it('shows the first record one person holds alone, with his game and his number', () => {
    at('/recordbook')
    // 安打 3 is 甲's and 乙's: 壘打數 6 is 甲's alone
    expect(lead()).toHaveTextContent('單場壘打數6壘打甲71/2 對 醫學')
    expect(within(lead()).getByRole('link', { name: '甲' })).toHaveAttribute('href', '/players?player=%E7%94%B2&tab=career')
    expect(within(lead()).getByRole('link', { name: '1/2 對 醫學' })).toHaveAttribute('href', '/games?game=g1')
    expect(document.querySelector('[data-portrait]')).toHaveAttribute('data-portrait', 'number')
    expect(lead()).not.toHaveTextContent('另有')
  })
  it('shows the newest holder and how many others where nobody leads a list alone', () => {
    // only the hits: 甲 and 乙 have 3 each, 甲 the last time on 1/4
    at('/recordbook', { ...ds, batting: ds.batting.filter((p) => p.result === '一安').map((p) => ({ ...p, run: 0, rbi: 0, code: undefined })).filter((p) => p.gameId !== 'g1') })
    expect(lead()).toHaveTextContent('單場安打3支甲7另有 1 人1/4 對 國企')
  })
  it('opens 球隊 with the game, its score on two plates', () => {
    at('/recordbook?view=team')
    expect(lead()).toHaveTextContent('單場最多得分3分對 醫學1/2')
    expect(within(lead()).getByRole('link', { name: '對 醫學' })).toHaveAttribute('href', '/games?game=g1')
    expect(within(lead()).getByRole('img', { name: '比分 3 比 1' })).toHaveTextContent('31')
    expect(document.querySelector('[data-portrait]')).toBeNull()
  })
  it('has one largest figure, and none where nothing is recorded yet', () => {
    at('/recordbook?side=pit', { ...ds, pitching: [] })
    expect(lead()).toHaveTextContent('單場投球還沒有紀錄')
    expect(lead().querySelector('.figure')).toBeNull()
    expect(within(screen.getByRole('list', { name: '還沒有紀錄' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['三振還沒有人單場 4 次', '投球局數還沒有人單場 3 局'])
  })
})

describe('榜', () => {
  it('writes a value once and everyone who holds it beside it, a person once with all his games', () => {
    at('/recordbook')
    expect(listed('安打')).toEqual(['3甲1/2 對 醫學1/4 對 國企乙1/3 對 經濟', '2乙1/2 對 醫學'])
    expect(listed('壘打數')).toEqual(['6甲1/2 對 醫學'])
    expect(within(screen.getByRole('list', { name: '安打' })).getAllByRole('link', { name: '甲' })).toHaveLength(1)
  })
  it('says once over the lists what every row would repeat', () => {
    at('/recordbook?view=season')
    expect(document.querySelector('.scope-line')).toHaveTextContent(`${Y} 年，進行中・5 場・資料截至 1/6`)
    expect(screen.getByRole('list', { name: '安打' })).not.toHaveTextContent(/進行中|年/)
    // 規定打席 of 5 games: 2.1 × 5, rounded up; nobody has that many
    expect(screen.getByRole('list', { name: '還沒有紀錄' })).toHaveTextContent('還沒有人滿 11 打席')
  })
  it('names the only season once for its lists, and who beat whom by how much for the games', () => {
    at('/recordbook?view=team')
    expect(listed('最多得分')).toEqual(['3對 醫學1/23:1', '2對 經濟1/32:0', '1對 機械1/51:0對 資工1/61:0'])
    const season = screen.getByRole('heading', { name: '單季' }).closest('section')!
    expect(season).toHaveTextContent('單季5 場 4 勝 1 敗，進行中')
    expect(within(season).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['4最多勝', '.800最高勝率', '1.4場均得分最多', '0.6場均失分最少'])
    // two runs of two wins, the second still on
    expect(listed('最長連勝')).toEqual(['21/2–1/31/5–1/6進行中'])
  })
  it('puts a row’s day away while there is only one game: the line over the lists has it', () => {
    at('/recordbook', { ...ds, games: [games[0]] })
    expect(document.querySelector('.scope-line')).toHaveTextContent(`${Y} 年・1 場・資料截至 1/2`)
    expect(listed('安打')).toEqual(['3甲', '2乙'])
    cleanup()
    at('/recordbook?view=team', { ...ds, games: [games[0]] })
    const one = screen.getByRole('heading', { name: '1/2 對 醫學' }).closest('section')!
    expect(within(one).getByRole('link')).toHaveAttribute('href', '/games?game=g1')
    expect(within(one).getAllByRole('listitem')[0]).toHaveTextContent('3最多得分')
  })
  it('has links to a player only for a reader who may open 球員', () => {
    visitor()
    at('/recordbook')
    expect(document.querySelector('a[href^="/players"]')).toBeNull()
    expect(lead()).toHaveTextContent('甲')
    expect(within(screen.getByRole('list', { name: '安打' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['1/2 對 醫學', '1/4 對 國企', '1/3 對 經濟', '1/2 對 醫學'])
  })
})

describe('切換', () => {
  it('keeps the address as it was: ?view= and side=pit, 單場 and 打擊 the plain ones', () => {
    at('/recordbook')
    fireEvent.click(screen.getByRole('tab', { name: '投球' }))
    expect(url()).toBe('/recordbook?side=pit')
    expect(lead()).toHaveTextContent('單場三振5次丁')
    fireEvent.click(screen.getByRole('tab', { name: '單季' }))
    expect(url()).toBe('/recordbook?side=pit&view=season')
    expect(lead()).toHaveTextContent('單季三振9次丁')
    fireEvent.click(screen.getByRole('tab', { name: '單場' }))
    fireEvent.click(screen.getByRole('tab', { name: '打擊' }))
    expect(url()).toBe('/recordbook')
  })
  it('offers 只看現役 where a season or a career can be a graduate’s', () => {
    at('/recordbook')
    expect(screen.queryByLabelText('只看現役')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: '生涯' }))
    expect(screen.getByRole('list', { name: '出賽' })).toHaveTextContent('丙')
    fireEvent.click(screen.getByLabelText('只看現役'))
    expect(url()).toBe('/recordbook?view=career&active=1')
    expect(screen.getByRole('list', { name: '出賽' })).not.toHaveTextContent('丙')
  })
  it('gives the open lists as CSV, every row with its place', () => {
    at('/recordbook')
    fireEvent.click(screen.getByRole('button', { name: 'CSV' }))
    const [file, , rows] = vi.mocked(downloadCsv).mock.calls[0]
    expect(file).toBe('紀錄簿_單場_打擊.csv')
    expect((rows as unknown as Array<{ item: string; rank: number; player: string; value: string }>).filter((r) => r.item === '安打').map((r) => [r.rank, r.player, r.value])).toEqual([[1, '甲', '3'], [1, '乙', '3'], [1, '甲', '3'], [4, '乙', '2']])
  })
})

describe('columnsUsed', () => {
  it('asks for no third column that would stand empty', () => {
    expect(columnsUsed([], 3)).toBe(1)
    expect(columnsUsed([300, 260], 3)).toBe(2)
    expect(columnsUsed([330, 80, 160], 3)).toBe(2)
    expect(columnsUsed([300, 280, 290], 3)).toBe(3)
    expect(columnsUsed([200, 200, 200, 200, 200, 200, 200], 3)).toBe(3)
  })
})
