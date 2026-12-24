import { describe, expect, it } from 'vitest'
import { currentStreak, hitStreak, playerStories } from './stories'
import { buildHistory } from './history'
import { summarizeGame } from './stats'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from './types'

const bat = (gameId: string, batter: string, result: string, run = 0): BattingPA => ({ gameId, inning: 1, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi: 0 })
const pit = (gameId: string, pitcher: string, result: string, code?: string): PitchingPA => ({ gameId, inning: 1, pitcher, pitches: ['IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...(code ? { code } : {}) })
const game = (n: number, opponent = '對手'): Game => ({ id: `G2026100${n}-01`, date: `2026-10-0${n}`, tournament: '秋季聯賽', opponent, homeAway: '主', innings: 7 })

/** Games where we score `us` runs (甲 scores them) and allow `opp`; 甲 always gets a hit, 乙 never does. */
function season(results: Array<[number, number]>): Dataset {
  const games = results.map((_, i) => game(i + 1))
  const batting: BattingPA[] = []
  const pitching: PitchingPA[] = []
  results.forEach(([us, opp], i) => {
    const id = games[i].id
    batting.push(bat(id, '甲', '一安', us), bat(id, '甲', '內滾'), bat(id, '乙', '三振'), bat(id, '乙', '內滾'), bat(id, '丙', i % 2 ? '二安' : '外飛'))
    for (let k = 0; k < 9; k++) pitching.push(pit(id, '丁', '三振', ['I', 'II', 'III'][k % 3]))
    for (let k = 0; k < opp; k++) pitching.push(pit(id, '丁', '一安', 'ER'))
  })
  return { ...EMPTY_DATASET, games, batting, pitching }
}
/** `n` hits and `outs` groundouts in the first game: a teammate over 規定打席 to be ranked with */
const bats = (gameId: string, name: string, n: number, outs: number) => [...Array.from({ length: n }, () => bat(gameId, name, '一安')), ...Array.from({ length: outs }, () => bat(gameId, name, '內滾'))]
/** `outs` outs and `er` earned runs on hits: a teammate over 規定局數 */
const arm = (gameId: string, name: string, outs: number, er: number) => [...Array.from({ length: outs }, (_, k) => pit(gameId, name, '內滾', ['I', 'II', 'III'][k % 3])), ...Array.from({ length: er }, () => pit(gameId, name, '一安', 'ER'))]
const input = (ds: Dataset) => ({ dataset: ds, summaries: ds.games.map((g) => summarizeGame(ds, g)), batting: ds.batting, pitching: ds.pitching })

describe('數據故事：基本判斷', () => {
  it('counts the current streak and stops at a tie or the other result', () => {
    const ds = season([[1, 2], [3, 1], [4, 0], [2, 1]])
    expect(currentStreak(input(ds).summaries)).toEqual({ result: 'W', n: 3 })
    expect(currentStreak(input(season([[1, 1]])).summaries)).toBeNull()
  })
  it('counts games in a row with a hit, ending with the latest game', () => {
    expect(hitStreak([{ h: 1 }, { h: 0 }, { h: 2 }, { h: 1 }])).toBe(2)
    expect(hitStreak([{ h: 1 }, { h: 0 }])).toBe(0)
  })
})

describe('數據故事：個人', () => {
  it('describes a player through streaks and team ranks', () => {
    const base = season([[3, 1], [4, 2], [5, 0], [2, 1], [1, 3], [2, 2]])
    // (規定打席 is 2.1 × 6 games = 13: 甲 needs one more than his two a game to be ranked)
    const g = base.games[0].id
    const ds = { ...base, batting: [...base.batting, bat(g, '甲', '保送'), ...bats(g, '己', 3, 11), ...bats(g, '庚', 4, 10)] }
    const s = playerStories('甲', input(ds), 5)
    expect(s[0]).toMatchObject({ kicker: '連續安打', figure: '6' })
    // (2026-12-22: the place names the group it is in)
    expect(s.find((x) => x.id === 'avg')?.kicker).toBe('打擊率・規定打席第一')
    // the last of the three is no story
    expect(playerStories('己', input(ds), 9).some((x) => x.id === 'avg')).toBe(false)
  })
  it('nobody is first of one or two: under three at the minimum there is no place', () => {
    const base = season([[3, 1], [4, 2], [5, 0], [2, 1], [1, 3], [2, 2]])
    const g = base.games[0].id
    const two = { ...base, batting: [...base.batting, bat(g, '甲', '保送'), ...bats(g, '己', 3, 11)] }
    expect(playerStories('甲', input(two), 9).some((x) => /第一|最低|最佳/.test(x.kicker))).toBe(false)
    expect(playerStories('丁', input(two), 9).some((x) => x.kicker.includes('防禦率'))).toBe(false)
  })
  it('a place no better than the team’s own number is no highlight (third of four with .167)', () => {
    const g = game(1)
    const ds = { ...EMPTY_DATASET, games: [g], batting: [...bats(g.id, '甲', 7, 7), ...bats(g.id, '乙', 6, 9), ...bats(g.id, '丙', 3, 15), ...bats(g.id, '丁', 1, 17)], pitching: arm(g.id, '戊', 9, 0) }
    const kickers = (n: string) => playerStories(n, input(ds), 20).map((x) => x.kicker)
    expect(kickers('丙').filter((x) => x.startsWith('打擊率') || x.startsWith('OPS') || x.startsWith('上壘率'))).toEqual([])
    expect(kickers('乙')).toContain('打擊率・規定打席第 2')
  })
  it('names the best qualified pitcher by ERA', () => {
    const ds = season([[3, 1], [4, 2], [5, 0]]), g = ds.games[0].id
    const s = playerStories('丁', input({ ...ds, pitching: [...ds.pitching, ...arm(g, '戊', 9, 6), ...arm(g, '己', 9, 8)] }), 9)
    expect(s.find((x) => x.id === 'era')).toMatchObject({ kicker: '防禦率・規定局數第一', text: '投 9.0 局' })
    expect(s.find((x) => x.id === 'pk')).toMatchObject({ kicker: '三振隊內最多' })
  })
  it('a pitcher gets up to three of his top-3 places (2026-12-05), and the fastest pitch among the team', () => {
    const ds = season([[3, 1], [4, 2], [5, 0]])
    const g = ds.games[0].id
    const pitching = ds.pitching.map((r, i) => (r.pitcher === '丁' && i === 0 ? { ...r, pitches: ['S', 'S', 'S'], result: '三振', speeds: [131, null, 128] } : r))
      .concat({ ...pit(g, '戊', '三振'), pitches: ['S', 'S', 'S'], speeds: [118, 120, 119] }, ...arm(g, '己', 9, 6), ...arm(g, '庚', 9, 8))
    const s = playerStories('丁', input({ ...ds, pitching }), 3)
    expect(s).toHaveLength(3)
    expect(s.every((x) => /隊內|規定局數/.test(x.kicker))).toBe(true)
    const all = playerStories('丁', input({ ...ds, pitching }), 10)
    expect(all.find((x) => x.id === 'velo')).toMatchObject({ kicker: '最快球速隊內第一', figure: '131', text: 'km/h' })
  })
})

describe('突破僵局 runners are no at bats', () => {
  it('a player whose only row in his latest game is a placed runner keeps his hitting streak', () => {
    const ds = season([[1, 0], [1, 0], [1, 0], [1, 0]])
    // 甲 hits in games 1–3; in game 4 he only ran as the tie-break runner
    const id4 = ds.games[3].id
    const batting = ds.batting.filter((p) => !(p.gameId === id4 && p.batter === '甲')).concat({ ...bat(id4, '甲', '突破僵局', 1), pitches: [], inning: 8, code: 'R' })
    expect(playerStories('甲', input({ ...ds, batting }), 10).find((x) => x.id === 'streak')?.figure).toBe('3')
    expect(hitStreak([{ h: 1 }, { h: 1 }, { h: 1 }])).toBe(3)
  })
})

describe('連續安打：沒有打數的比賽（MLB 9.23(b)）', () => {
  it('skips a game with no at bat and no sacrifice fly, but not a lone sacrifice fly', () => {
    expect(hitStreak([{ h: 1, ab: 2 }, { h: 0, ab: 0 }, { h: 1, ab: 3 }])).toBe(2)
    expect(hitStreak([{ h: 1, ab: 2 }, { h: 0, ab: 0, sf: 1 }])).toBe(0)
    // plain {h} lists behave as before
    expect(hitStreak([{ h: 1 }, { h: 0 }, { h: 2 }, { h: 1 }])).toBe(2)
  })
})

describe('數據故事：里程碑', () => {
  // 甲 hits in all 4 games; 丙 has a 二安 in games 2 and 4; 乙 hits his first home run in the latest game
  const base = season([[3, 1], [4, 2], [5, 0], [2, 1]]), last = base.games[3].id
  const ds = { ...base, batting: [...base.batting, bat(last, '乙', '全壘打', 1)] }
  const full = input(ds), history = buildHistory(ds)
  const reached = (over: Partial<Parameters<typeof playerStories>[1]>) => playerStories('乙', { ...full, ...over }, 10).filter((x) => x.kicker.startsWith('里程碑'))
  it('one, on his own card, and nothing all-time without the history', () => {
    expect(reached({ history }).map((x) => x.kicker)).toEqual(['里程碑達成'])
    expect(reached({ history })[0].text).toMatch(/^10\/04 對對手敲出有紀錄以來第一支全壘打$/)
    expect(reached({})).toEqual([])
  })
  it('only when the latest game is on screen: a past slice says nothing about today', () => {
    const past = { summaries: full.summaries.slice(0, 3), batting: full.batting.filter((p) => p.gameId !== last), pitching: full.pitching.filter((p) => p.gameId !== last) }
    expect(reached({ ...past, history })).toEqual([])
  })
})
