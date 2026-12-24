/**
 * 比賽頁的新排版 (2026-12-24, 美術更新 B): the scoring plays add up to the score, the dark block names the people who decided the game,
 * and the parts stand where there is room for them.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ScoringPlays, scoringRows } from '../components/ui/ScoringPlays'
import { gameLayout, LONG_STORY, type GamePart } from '../data/gameLayout'
import { gameStars } from '../data/gameStars'
import { buildFeed } from '../data/broadcast'
import { summarizeGame } from '../data/stats'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'
import { GameView } from '../pages/GameView'
import { score } from '../record/model'
import { useDataStore } from '../store/data'
import { playGame } from './simGame'

const game: Game = { id: 'G1', date: '2026-10-03', tournament: '友誼賽', opponent: '測試隊', homeAway: '客', innings: 6, winningPitcher: '甲', savePitcher: '乙', time: '09:00', endTime: '10:30', venue: '河濱球場', recorder: '小明' }
const b = (inning: number, order: number, batter: string, result: string, p: Partial<BattingPA> = {}): BattingPA => ({ gameId: 'G1', inning, order, batter, pitches: ['B', 'IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...p })
const p = (inning: number, pitcher: string, result: string, code: string, oppOrder: number): PitchingPA => ({ gameId: 'G1', inning, pitcher, oppOrder, pitches: result === '三振' ? ['S', 'S', 'S'] : ['IP'], result, code, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0 })
const three = (inning: number, pitcher: string, from: number) => [p(inning, pitcher, '三振', 'I', from), p(inning, pitcher, '內滾', 'II', from + 1), p(inning, pitcher, '內飛', 'III', from + 2)]
const ds: Dataset = {
  ...EMPTY_DATASET, games: [game],
  batting: [
    b(1, 1, '子', '全壘打', { run: 1, rbi: 1, loc: 8, traj: 'F' }), b(1, 2, '丑', '內滾', { code: 'I' }), b(1, 3, '寅', '內飛', { code: 'II' }), b(1, 4, '卯', '內飛', { code: 'III' }),
    b(2, 5, '辰', '全壘打', { run: 1, rbi: 1, loc: 7, traj: 'F' }), b(2, 6, '巳', '內滾', { code: 'I' }), b(2, 7, '午', '內飛', { code: 'II' }), b(2, 8, '未', '內飛', { code: 'III' }),
  ],
  pitching: [p(1, '甲', '全壘打', 'ER', 1), ...three(1, '甲', 2), ...three(2, '乙', 5)],
}
const feedOf = (set: Dataset, g: Game) => buildFeed({ homeAway: g.homeAway, opponent: g.opponent, batting: set.batting.filter((x) => x.gameId === g.id), pitching: set.pitching.filter((x) => x.gameId === g.id), subs: g.dayRoster?.subs })
const show = () => render(<MemoryRouter><GameView summary={summarizeGame(ds, game)} mode="page" onClose={() => undefined} /></MemoryRouter>)

beforeEach(() => { localStorage.clear(); useDataStore.setState({ base: ds, demo: false, albums: [], albumsSupported: true, albumsRead: true }) })
afterEach(cleanup)

describe('得分經過', () => {
  it('the last play leaves the score the game ended on, in forty games played at random', () => {
    let plays = 0
    for (let seed = 1; seed <= 40; seed++) {
      const g = playGame(seed), sc = score(g), rows = scoringRows(buildFeed({ homeAway: g.game.homeAway, opponent: g.game.opponent, batting: g.batting, pitching: g.pitching, subs: g.subs })), end = rows.at(-1)
      plays += rows.length
      const at = end ? (end.it === null ? end.score : 'score' in end.it ? end.it.score : null) : { away: 0, home: 0 }
      expect(at && [at.away, at.home], `seed ${seed}`).toEqual(g.game.homeAway === '客' ? [sc.us, sc.opp] : [sc.opp, sc.us])
    }
    expect(plays).toBeGreaterThan(100)
  })
  it('a half nobody can follow (an old import) is one row with its runs', () => {
    render(<ScoringPlays feed={feedOf(ds, game)} weTop story />)   // (these rows say who came home, not on what: no 壘上紀錄)
    const rows = within(screen.getByRole('list')).getAllByRole('listitem').map((x) => x.textContent)
    expect(rows).toHaveLength(3)
    for (const r of rows) expect(r).toMatch(/1 分沒有壘上紀錄/)
    expect(rows[2]).toContain('2:1')
  })
  it("on a game's page it runs from the first run on, and a play opens to its pitches; 即時比分 has the newest first", () => {
    const g = [...Array(40)].map((_, i) => playGame(i + 1)).find((x) => score(x).us > 2 && score(x).opp > 1)!
    const feed = buildFeed({ homeAway: g.game.homeAway, opponent: g.game.opponent, batting: g.batting, pitching: g.pitching, subs: g.subs })
    const list = (story: boolean) => { cleanup(); render(<ScoringPlays feed={feed} weTop={g.game.homeAway === '客'} story={story} />); return within(screen.getByRole('list')).getAllByRole('listitem').map((x) => x.textContent) }
    const newest = list(false), told = list(true)
    expect(told).toHaveLength(newest.length)
    expect(told[0]).toMatch(/1:0|0:1|[2-4]:0|0:[2-4]/)
    expect(newest.at(-1)).toBe(told[0])
    const row = within(screen.getByRole('list')).getAllByRole('button')[0]
    expect(row).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(row); expect(row).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('誰決定了這一場', () => {
  it('a win: the 勝投 leads, then the 救援 and the best batter', () => {
    const s = gameStars(summarizeGame(ds, game), ds)
    expect(s.map((x) => [x.label, x.name])).toEqual([['勝投', '甲'], ['救援', '乙'], ['打擊', '子']])
    expect(s[0].figures).toEqual([{ value: '1.0', label: '局' }, { value: '1', label: '三振' }, { value: '0', label: '保送' }, { value: '1', label: '自責' }])
  })
  it('nobody entered as 勝投 (a loss, a tie, a game still being played): the best batter leads', () => {
    const g = { ...game, winningPitcher: undefined, savePitcher: undefined }, set = { ...ds, games: [g] }
    expect(gameStars(summarizeGame(set, g), set).map((x) => x.label)).toEqual(['打擊', '先發'])
    expect(gameStars({ ...summarizeGame(ds, game), result: 'live' }, ds).map((x) => x.label)).toEqual(['打擊', '先發'])
  })
  it('no records, nobody', () => { expect(gameStars(summarizeGame({ ...ds, batting: [], pitching: [] }, game), { ...ds, batting: [], pitching: [] })).toEqual([]) })
})

describe('the wide layout', () => {
  const all: Record<GamePart, boolean> = { runs: true, stars: true, bat: true, arms: true, prob: true, keys: true }
  it('every part stands once, whatever is missing', () => {
    for (const plays of [0, 1, 5, 11, LONG_STORY, LONG_STORY + 1, 32]) for (const arms of [1, 3, 6]) for (let m = 0; m < 64; m++) {
      const has = Object.fromEntries((Object.keys(all) as GamePart[]).map((k, i) => [k, !(m & (1 << i))])) as Record<GamePart, boolean>
      const { areas, rows } = gameLayout(plays, arms, has), named = new Set(areas.match(/[a-z]+/g))
      expect([...named].sort()).toEqual((Object.keys(all) as GamePart[]).filter((k) => has[k]).sort())
      expect((areas.match(/"/g)?.length ?? 0) / 2).toBe(rows ? rows.split(' ').length : 0)
    }
  })
  it('many scoring plays take the whole width; a few leave room for the chart under them', () => {
    expect(gameLayout(32, 6, all).areas).toBe('"stars arms" "runs runs" "bat bat" "prob keys"')
    expect(gameLayout(11, 2, all).areas).toBe('"runs stars" "runs arms" "bat bat" "prob keys"')
    expect(gameLayout(1, 1, all).areas).toBe('"runs stars" "prob stars" "prob arms" "bat bat" "keys keys"')
  })
})

describe('the page', () => {
  it('the board says who won, the foot when, where and who kept the score', () => {
    const { container } = show()
    expect(within(screen.getByRole('region', { name: /2:1/ })).getByText('勝')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: '逐局比分' })).toBeInTheDocument()
    expect(container).toHaveTextContent('河濱球場')
    expect(container).toHaveTextContent('1 小時 30 分')
    expect(container).toHaveTextContent('小明')
  })
})
