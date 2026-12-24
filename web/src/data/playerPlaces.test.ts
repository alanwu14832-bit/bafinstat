/**
 * 全隊第一／全隊前三 and the runs on the 球員 page (2026-12-24): who has a place, who has none, and in which order they stand.
 */
import { describe, expect, it } from 'vitest'
import { battingPlaces, battingRuns, pitchingPlaces, pitchingRuns, placeCard } from './playerPlaces'
import type { PitSegment } from './history'
import type { BattingLine, FieldingStat, PitchingLine } from './stats'
import type { BattingPA } from './types'

/** four games: 規定打席 is 9, 規定局數 4 (12 outs) */
const GAMES = 4
const NONE = { r: 0, h: 0, tb: 0, hr: 0, rbi: 0, sb: 0, bb: 0, h2: 0, h3: 0, avg: null, obp: null, slg: null, ops: null, rispAB: 0, rispAvg: null, kPct: null, whiffPct: null }
const bat = (name: string, over: Partial<BattingLine> = {}) => ({ name, pa: 10, ...NONE, ...over }) as BattingLine
const NO_ARM = { era: null, k: 0, w: 0, sv: 0, hld: 0, whip: null, oppAvg: null, kPct: null, bbPct: null, strikePct: null, cswPct: null }
const arm = (name: string, over: Partial<PitchingLine> = {}) => ({ name, outs: 12, ...NO_ARM, ...over }) as PitchingLine
const glove = (name: string, over: Partial<FieldingStat> = {}) => ({ name, a: 0, dp: 0, tc: 0, fpct: null, positions: [], ...over }) as unknown as FieldingStat

const places = (name: string, batters: BattingLine[], team: Partial<BattingLine> = {}, more: { fielders?: FieldingStat[]; teamFpct?: number } = {}) => battingPlaces({ name, batters, team: bat('全隊', team), games: GAMES, ...more })
const armPlaces = (name: string, pitchers: PitchingLine[], team: Partial<PitchingLine> = {}, speeds?: Map<string, number>) => pitchingPlaces({ name, pitchers, team: arm('全隊', team), games: GAMES, speeds })
const said = (ps: { label: string; value: string; place: number; shared: boolean }[]) => ps.map((p) => `${p.label} ${p.value} ${p.shared ? '並列' : ''}${p.place}`)

describe('全隊排名：次數', () => {
  it('ranks everyone who batted, however few plate appearances; his place is one more than the teammates ahead of him', () => {
    const team = [bat('甲', { h: 9 }), bat('乙', { h: 7 }), bat('丙', { h: 5, pa: 5 }), bat('丁', { h: 4 }), bat('戊', { h: 1 })]
    expect(said(places('甲', team))).toEqual(['安打 9 1'])
    expect(said(places('丙', team))).toEqual(['安打 5 3'])
    // past third, and last, is no news
    expect(places('丁', team)).toEqual([])
    expect(places('戊', team)).toEqual([])
  })
  it('a tie is said, with one or two others; four men with the same number are no news', () => {
    const team = (hr: number[]) => hr.map((n, i) => bat('甲乙丙丁戊'[i], { hr: n }))
    expect(said(places('甲', team([3, 3, 1, 0, 0])))).toEqual(['全壘打 3 並列1'])
    expect(said(places('甲', team([3, 3, 3, 0, 0])))).toEqual(['全壘打 3 並列1'])
    expect(places('甲', team([3, 3, 3, 3, 0]))).toEqual([])
    // two share first place: the next man is third
    expect(said(places('丙', team([3, 3, 2, 1, 0])))).toEqual(['全壘打 2 3'])
  })
  it('one of something that a teammate has one of too is no news, and neither is none', () => {
    const team = [bat('甲', { h3: 1 }), bat('乙', { h3: 1 }), bat('丙')]
    expect(places('甲', team)).toEqual([])
    expect(places('丙', team)).toEqual([])
    // alone with it he is first
    expect(said(places('甲', [bat('甲', { h3: 1 }), bat('乙'), bat('丙')]))).toEqual(['三壘安打 1 1'])
  })
  it('nobody is first of two', () => {
    expect(places('甲', [bat('甲', { h: 3 }), bat('乙', { h: 1 })])).toEqual([])
  })
  it('all the same number, or last by it: no place', () => {
    expect(places('甲', [bat('甲', { r: 2 }), bat('乙', { r: 2 }), bat('丙', { r: 2 })])).toEqual([])
    expect(places('丙', [bat('甲', { r: 4 }), bat('乙', { r: 3 }), bat('丙', { r: 2 })])).toEqual([])
  })
})

describe('全隊排名：比率', () => {
  const team = [bat('甲', { avg: 0.4 }), bat('乙', { avg: 0.35 }), bat('丙', { avg: 0.2 }), bat('代打', { avg: 1, pa: 1 })]
  it('only among those with 規定打席: a man with one hit in one at-bat neither leads nor pushes anyone down', () => {
    expect(said(places('甲', team, { avg: 0.3 }))).toEqual(['打擊率 .400 1'])
    expect(places('代打', team, { avg: 0.3 })).toEqual([])
  })
  it('and only where he beats the team’s own number', () => {
    expect(said(places('乙', team, { avg: 0.3 }))).toEqual(['打擊率 .350 2'])
    expect(places('乙', team, { avg: 0.35 })).toEqual([])
  })
  it('lower is better for 三振率 and 揮空率', () => {
    const k = [bat('甲', { kPct: 0.1, whiffPct: 0.3 }), bat('乙', { kPct: 0.2, whiffPct: 0.1 }), bat('丙', { kPct: 0.4, whiffPct: 0.4 })]
    expect(said(places('甲', k, { kPct: 0.25, whiffPct: 0.25 }))).toEqual(['三振率最低 10% 1'])
    expect(said(places('乙', k, { kPct: 0.25, whiffPct: 0.25 }))).toEqual(['揮空率最低 10% 1', '三振率最低 20% 2'])
  })
  it('得點圈打擊率 waits for five at-bats, 守備率 for fifteen chances', () => {
    const risp = (ab: number) => [bat('甲', { rispAB: ab, rispAvg: 0.8 }), bat('乙', { rispAB: 6, rispAvg: 0.4 }), bat('丙', { rispAB: 7, rispAvg: 0.1 }), bat('丁', { rispAB: 8, rispAvg: 0.1 })]
    expect(said(places('甲', risp(5), { rispAvg: 0.3 }))).toEqual(['得點圈打擊率 .800 1'])
    expect(places('甲', risp(4), { rispAvg: 0.3 })).toEqual([])
    const field = (tc: number) => [glove('甲', { tc, fpct: 1 }), glove('乙', { tc: 20, fpct: 0.9 }), glove('丙', { tc: 20, fpct: 0.8 }), glove('丁', { tc: 20, fpct: 0.7 })]
    expect(said(places('甲', [], {}, { fielders: field(15), teamFpct: 0.88 }))).toEqual(['守備率 1.000 1'])
    expect(places('甲', [], {}, { fielders: field(14), teamFpct: 0.88 })).toEqual([])
  })
})

describe('全隊排名：投手', () => {
  it('ERA among those with 規定局數, strikeouts among everyone, innings as innings', () => {
    const staff = [arm('甲', { era: 1.5, k: 9, outs: 13 }), arm('乙', { era: 3, k: 12, outs: 12 }), arm('丙', { era: 4, k: 2, outs: 15 }), arm('短局數', { era: 0, k: 1, outs: 3 })]
    expect(said(armPlaces('甲', staff, { era: 2.6 }))).toEqual(['防禦率 1.50 1', '三振 9 2', '局 4.1 2'])
    expect(armPlaces('短局數', staff, { era: 2.6 })).toEqual([])
  })
  it('最快球速 is a place too, among those with a measured pitch', () => {
    const staff = [arm('甲'), arm('乙'), arm('丙')]
    expect(said(armPlaces('甲', staff, {}, new Map([['甲', 131], ['乙', 124], ['丙', 118]])))).toEqual(['最快球速 131 1'])
    expect(armPlaces('甲', staff, {}, new Map([['甲', 131], ['乙', 124]]))).toEqual([])
    expect(armPlaces('甲', staff, {}, new Map([['乙', 124]]))).toEqual([])
  })
})

describe('全隊第一 card', () => {
  const field = (over: Partial<BattingLine>) => [bat('甲', over), bat('乙', { r: 5, h: 6, tb: 9, hr: 1, rbi: 4 }), bat('丙', { r: 1, h: 1, tb: 1, rbi: 1 }), bat('丁')]
  it('first places first, his own before a shared one, then the order the figures are listed in', () => {
    const ps = places('甲', field({ r: 5, h: 5, tb: 12, hr: 2, rbi: 3 }))
    expect(said(ps)).toEqual(['壘打數 12 1', '全壘打 2 1', '得分 5 並列1', '安打 5 2', '打點 3 2'])
    // with a first place the card is about those alone
    expect(placeCard(ps)).toMatchObject({ title: '全隊第一', items: [{ key: 'tb' }, { key: 'hr' }, { key: 'r' }] })
  })
  it('without a first place it says so in its title; without any there is no card', () => {
    expect(placeCard(places('甲', field({ h: 4, rbi: 2 })))).toMatchObject({ title: '全隊前三', items: [{ key: 'h', place: 2 }, { key: 'rbi', place: 2 }] })
    expect(placeCard([])).toBeNull()
  })
  it('eight at the most', () => {
    const all = bat('甲', { r: 9, h: 9, tb: 9, hr: 9, rbi: 9, sb: 9, bb: 9, h2: 9, h3: 9 })
    const ps = places('甲', [all, bat('乙'), bat('丙')])
    expect(ps).toHaveLength(9)
    expect(placeCard(ps)!.items.map((p) => p.key)).toEqual(['r', 'h', 'tb', 'hr', 'rbi', 'sb', 'bb', 'h2'])
  })
})

describe('連續紀錄', () => {
  const pa = (gameId: string, result: string, batter = '甲') => ({ gameId, batter, result, pitches: ['IP'] }) as unknown as BattingPA
  const order = ['g1', 'g2', 'g3', 'g4']
  const runs = (...games: string[][]) => battingRuns(games.flatMap((rs, i) => rs.map((r) => pa(order[i], r))), order, '甲').map((r) => `${r.label} ${r.n} ${r.unit}`)
  it('連續安打 from two games on, to the last game he batted in', () => {
    expect(runs(['內滾'], ['一安'], ['二安', '三振'])).toEqual(['連續安打 2 場'])
    expect(runs(['內滾'], ['內滾'], ['一安'])).toEqual([])
    expect(runs(['一安'], ['一安'], ['內滾'])).toEqual([])
    // the games he did not play in do not end it
    expect(runs(['一安'], [], ['一安'], [])).toEqual(['連續安打 2 場'])
  })
  it('連續上壘 from three, only where it is longer than the hitting one', () => {
    expect(runs(['內滾'], ['保送'], ['一安'], ['觸身'])).toEqual(['連續上壘 3 場'])
    expect(runs(['保送'], ['內滾'], ['一安'], ['觸身'])).toEqual([])
    expect(runs(['一安'], ['一安'], ['一安'], ['一安'])).toEqual(['連續安打 4 場'])
    expect(runs(['保送'], ['內滾'], ['一安'], ['一安'])).toEqual(['連續安打 2 場'])
    // on by an error is not on by himself
    expect(runs(['保送'], ['失誤'], ['一安'], ['保送'])).toEqual([])
  })
  it('a teammate’s hits are not his', () => {
    expect(battingRuns([pa('g1', '一安', '乙'), pa('g2', '一安', '乙')], order, '甲')).toEqual([])
  })
  it('連續無失分 from three innings on, over his last outings', () => {
    const seg = (outs: number, runsIn = 0) => ({ game: { id: 'g', date: '2026-10-01' }, inning: 1, outs, runs: runsIn }) as unknown as PitSegment
    expect(pitchingRuns([seg(3, 2), seg(3), seg(3), seg(3), seg(1)])).toEqual([{ key: 'scoreless', label: '連續無失分', n: '3.1', unit: '局' }])
    expect(pitchingRuns([seg(3), seg(3), seg(2)])).toEqual([])
    expect(pitchingRuns([seg(3), seg(3), seg(3), seg(3, 1)])).toEqual([])
    expect(pitchingRuns([])).toEqual([])
  })
})
