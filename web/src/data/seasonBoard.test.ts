/** 2026-12-24, 總覽's 整季計分牌 (data/seasonBoard): what the columns add up to, which games get one, the next game under the page's filters. */
import { describe, expect, it } from 'vitest'
import { filterGames } from './filters'
import { inningTotals, nextGame, recordText, recordWords, seasonColumns, tally } from './seasonBoard'
import type { GameSummary, SummaryResult } from './stats'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Filters, type Game } from './types'

const game = (id: string, extra: Partial<Game> = {}): Game => ({ id, date: `2026-10-${id.padStart(2, '0')}`, tournament: '系際盃', opponent: '資管', homeAway: '主', innings: 7, ...extra })
/** a game by its line score; `result` 'live': still being recorded */
const played = (id: string, us: number[], opp: number[], result?: SummaryResult): GameSummary => {
  const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0), to7 = (xs: number[]) => [...xs, ...Array(Math.max(0, 7 - xs.length)).fill(0)] as number[]
  const runsUs = sum(us), runsOpp = sum(opp)
  return { game: game(id), runsUs, runsOpp, hitsUs: 0, hitsOpp: 0, errorsUs: 0, errorsOpp: 0, lobUs: 0, lineUs: to7(us), lineOpp: to7(opp), playedUs: us.length, playedOpp: opp.length, pitchesUs: 0,
    result: result ?? (runsUs > runsOpp ? 'W' : runsUs < runsOpp ? 'L' : 'T') }
}
const season = (n: number) => Array.from({ length: n }, (_, i) => played(String(i + 1), [i % 3 === 2 ? 1 : 5], [i % 3 === 2 ? 4 : 2]))

describe('the sums', () => {
  it('count finished games only, as the record does', () => {
    const t = tally([played('1', [5], [2]), played('2', [1], [4]), played('3', [3], [3]), played('4', [9], [0], 'live')])
    expect(t).toEqual({ games: 3, w: 1, l: 1, t: 1, us: 9, opp: 9 })
    expect(tally([])).toEqual({ games: 0, w: 0, l: 0, t: 0, us: 0, opp: 0 })
  })
  it('a record says its ties only when there are any', () => {
    expect(recordText({ w: 7, l: 1, t: 0 })).toBe('7–1')
    expect(recordText({ w: 12, l: 10, t: 2 })).toBe('12–10–2')
    expect(recordWords({ w: 7, l: 1, t: 0 })).toBe('7 勝 1 敗')
    expect(recordWords({ w: 6, l: 0, t: 1 })).toBe('6 勝 0 敗 1 和')
  })
})

describe('the columns', () => {
  it('seven games or eight: each its own, in the order they were played', () => {
    for (const n of [1, 7, 8]) {
      const c = seasonColumns(season(n))
      expect(c.earlier).toBeNull()
      expect(c.games.map((s) => s.game.id)).toEqual(Array.from({ length: n }, (_, i) => String(i + 1)))
    }
  })
  it('from nine on the newest seven, the ones before them together; nothing is lost or counted twice', () => {
    const c = seasonColumns(season(15))
    expect(c.games.map((s) => s.game.id)).toEqual(['9', '10', '11', '12', '13', '14', '15'])
    // games 1–8: 5:2 six times, 1:4 twice
    expect(c.earlier).toEqual({ games: 8, w: 6, l: 2, t: 0, us: 32, opp: 20 })
    expect(c.earlier!.us + c.games.reduce((a, s) => a + s.runsUs, 0)).toBe(c.total.us)
    expect(c.earlier!.games + c.games.length).toBe(c.total.games)
    expect(seasonColumns(season(9)).earlier).toMatchObject({ games: 2 })
  })
  it('fewer columns where the screen is narrow', () => {
    const c = seasonColumns(season(9), 5)
    expect([c.earlier!.games, c.games.length]).toEqual([4, 5])
  })
  it('a game being recorded has its column and is in no sum', () => {
    const c = seasonColumns([...season(7), played('8', [6], [1], 'live')])
    expect(c.games.at(-1)!.game.id).toBe('8')
    expect(c.total.games).toBe(7)
  })
})

describe('各局得分合計', () => {
  it('adds every finished game inning by inning, and says how many got that far', () => {
    const t = inningTotals([played('1', [3, 0, 1], [0, 2, 0]), played('2', [1, 1, 0, 2], [0, 0, 5, 0]), played('3', [9, 9], [9, 9], 'live')], 7)
    expect(t).toHaveLength(7)
    expect(t.slice(0, 4)).toEqual([{ inning: 1, us: 4, opp: 0, games: 2 }, { inning: 2, us: 1, opp: 2, games: 2 }, { inning: 3, us: 1, opp: 5, games: 2 }, { inning: 4, us: 2, opp: 0, games: 1 }])
    // nobody got to the fifth: no 0 : 0 that was never played
    expect(t.slice(4).every((r) => r.games === 0)).toBe(true)
  })
  it('an inning only one side batted in counts, and extra innings get their own bars', () => {
    const t = inningTotals([played('1', [0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0, 0])], 7)
    expect(t).toHaveLength(8)
    expect(t[7]).toEqual({ inning: 8, us: 1, opp: 0, games: 1 })
  })
})

describe('下一場', () => {
  const next = (id: string, date: string, extra: Partial<Game> = {}) => game(id, { date, status: 'scheduled', ...extra })
  const all: Filters = { ...DEFAULT_FILTERS }
  it('the soonest one from today on; the earlier one of a doubleheader', () => {
    const games = [next('c', '2026-12-25', { time: '14:30' }), next('b', '2026-12-25', { time: '09:00' }), next('a', '2026-12-20'), next('d', '2026-12-30')]
    expect(nextGame(games, all, '2026-12-22')?.id).toBe('b')
    expect(nextGame(games, all, '2026-12-25')?.id).toBe('b')
    expect(nextGame(games, all, '2026-12-31')).toBeUndefined()
    // played and cancelled ones are not to come
    expect(nextGame([game('x', { date: '2026-12-28' }), next('y', '2026-12-29', { status: 'cancelled' })], all, '2026-12-22')).toBeUndefined()
  })
  it('never one the page’s filters leave out: the same answer as for a played game', () => {
    const g = next('n', '2026-12-25', { opponent: '政治', tournament: '新生盃', homeAway: '客' })
    const done = { ...g, status: undefined }, row: BattingPA = { gameId: 'n', inning: 1, batter: '甲', pitches: ['IP'], result: '內滾', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0 }
    const cases: Array<Partial<Filters>> = [{}, { opponent: ['政治'] }, { opponent: ['醫學'] }, { opponent: ['醫學', '政治'] }, { tournament: ['新生盃'] }, { tournament: ['系際盃'] }, { homeAway: '客' }, { homeAway: '主' },
      { from: '2026-12-25' }, { from: '2026-12-26' }, { to: '2026-12-25' }, { to: '2026-12-24' }, { from: '2025-01-01', to: '2025-12-31' }]
    for (const patch of cases) {
      const f = { ...all, ...patch }
      expect(`${JSON.stringify(patch)} ${!!nextGame([g], f, '2026-12-22')}`).toBe(`${JSON.stringify(patch)} ${filterGames({ ...EMPTY_DATASET, games: [done], batting: [row] }, f).games.length > 0}`)
    }
    // (a game to come has not been won or lost)
    expect(nextGame([g], { ...all, result: ['W'] }, '2026-12-22')).toBeUndefined()
    expect(nextGame([{ ...g, dayRoster: { intra: { team: '紅隊' } } as Game['dayRoster'] }], all, '2026-12-22')).toBeUndefined()
  })
})
