/** 2026-12-24, 總覽's four people (data/people): who gets a picture and what is said — good news only, and a place only when it is true. */
import { describe, expect, it } from 'vitest'
import { seasonPeople, type PersonFact } from './people'
import { summarizeGame } from './stats'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from './types'

const gid = (n: number) => `G2026100${n}-01`
type Row = { hits?: number; outs?: number; hr?: number; r?: number; sb?: number; cs?: number; bb?: number }
/** `games[n][batter]`: what he did in that game */
const batting = (games: Array<Record<string, Row>>): BattingPA[] => games.flatMap((g, i) => Object.entries(g).flatMap(([batter, x]) => {
  const results = [...Array(x.hr ?? 0).fill('全壘打'), ...Array(x.hits ?? 0).fill('一安'), ...Array(x.bb ?? 0).fill('保送'), ...Array(x.outs ?? 0).fill('內滾')] as string[]
  return results.map((result, k): BattingPA => ({ gameId: gid(i + 1), inning: 1, batter, order: 1, pitches: ['IP'], result, sb: k ? 0 : x.sb ?? 0, cs: k ? 0 : x.cs ?? 0, advOnError: 0, outOnBase: 0, run: k < (x.r ?? 0) ? 1 : 0, rbi: 0 }))
}))
/** `games[n]`: one pitcher's [strikeouts, other outs, earned runs], three outs an inning, the runs before the first of them */
const pitching = (games: Array<Record<string, [number, number, number]>>): PitchingPA[] => games.flatMap((g, i) => Object.entries(g).flatMap(([pitcher, [k, outs, er]]) => {
  const row = (inning: number, result: string, code: string): PitchingPA => ({ gameId: gid(i + 1), inning, pitcher, oppBatter: '', pitches: ['IP'], result, code, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0 })
  return [...Array.from({ length: er }, () => row(1, '全壘打', 'ER')), ...Array.from({ length: k + outs }, (_, j) => row(Math.floor(j / 3) + 1, j < k ? '三振' : '內滾', ['I', 'II', 'III'][j % 3]))]
}))
function people(bat: Array<Record<string, Row>>, pit: Array<Record<string, [number, number, number]>> = [], max?: number): PersonFact[] {
  const n = Math.max(bat.length, pit.length), games = Array.from({ length: n }, (_, i): Game => ({ id: gid(i + 1), date: `2026-10-0${i + 1}`, tournament: '系際盃', opponent: '資管', homeAway: '主', innings: 7 }))
  const dataset: Dataset = { ...EMPTY_DATASET, games, batting: batting(bat), pitching: pitching(pit) }
  return seasonPeople({ dataset, summaries: games.map((g) => summarizeGame(dataset, g)), batting: dataset.batting, pitching: dataset.pitching }, max)
}
/** 「甲 4 場 連續安打」, 「乙 10 分 得分，全隊最多」 */
const says = (ps: PersonFact[]) => ps.map((p) => `${p.player} ${p.figure}${p.unit} ${p.what}${p.note && `，${p.note}`}`)

describe('總覽的四個人', () => {
  it('a running hitting streak first, then the leads somebody holds alone, one pitcher last; nobody twice', () => {
    const day = { 甲: { hits: 1, outs: 2, r: 1 }, 乙: { outs: 3, r: 2, bb: 1 }, 丙: { outs: 2, bb: 1, sb: 2, r: 1 } }
    const ps = people([day, { ...day, 丁: { hr: 1, outs: 2, r: 1 } }, day], [{ 戊: [4, 5, 0] }, { 己: [2, 7, 1] }, { 庚: [1, 8, 0] }])
    expect(says(ps)).toEqual(['甲 3場 連續安打', '丁 1支 全壘打', '乙 6分 得分，全隊最多', '戊 4次 三振，全隊最多'])
    expect(ps.map((p) => p.side)).toEqual(['bat', 'bat', 'bat', 'pitch'])
    expect(new Set(ps.map((p) => p.player)).size).toBe(4)
  })
  it('two games in a row are no streak yet, and a streak ends with a hitless game', () => {
    const hit = { 甲: { hits: 2, outs: 1 } }, not = { 甲: { outs: 3 } }
    expect(says(people([hit, hit])).some((s) => s.includes('連續安打'))).toBe(false)
    expect(says(people([hit, hit, hit, not])).some((s) => s.includes('連續安打'))).toBe(false)
    expect(says(people([not, hit, hit, hit]))[0]).toBe('甲 3場 連續安打')
  })
  it('全隊最多 needs three who have any; of two, the figure alone', () => {
    const [a] = people([{ 甲: { outs: 3, r: 3, bb: 1 }, 乙: { outs: 3, r: 1 } }])
    expect(says([a])).toEqual(['甲 3分 得分'])
    const [b] = people([{ 甲: { outs: 3, r: 3, bb: 1 }, 乙: { outs: 3, r: 1 }, 丙: { outs: 3, r: 1 } }])
    expect(says([b])).toEqual(['甲 3分 得分，全隊最多'])
  })
  it('a shared lead is 並列最多, the one who needed fewer plate appearances first', () => {
    const ps = people([{ 甲: { outs: 4, r: 3 }, 乙: { outs: 3, r: 3 }, 丙: { outs: 3, r: 1 } }])
    expect(says(ps).slice(0, 2)).toEqual(['乙 3分 得分，並列最多', '甲 3分 得分，並列最多'])
  })
  it('stolen bases: never caught says so, otherwise the place', () => {
    const team = (cs: number) => people([{ 甲: { bb: 3, sb: 5, cs }, 乙: { bb: 1, sb: 1 }, 丙: { bb: 1, sb: 1 } }])
    expect(says(team(0))).toContain('甲 5次 盜壘，沒失手')
    expect(says(team(1))).toContain('甲 5次 盜壘，全隊最多')
  })
  it('近 5 場打擊率 once there are six games, from .400 on 8 at bats up', () => {
    // 乙 has the most hits, from long ago; 甲 went hitless in the last game (no streak): 2 for 3 in the four before it, 8 for 15 over his last five
    const early = { 甲: { outs: 3 }, 乙: { hits: 4 } }, warm = { 甲: { hits: 2, outs: 1 }, 乙: { outs: 4 } }, cold = { 甲: { outs: 3 }, 乙: { outs: 4 } }
    expect(says(people([early, early, early, warm, warm, warm, warm, cold]))).toEqual(['乙 12支 安打', '甲 .533 近 5 場打擊率'])
    // five games in all: that is his whole season
    expect(says(people([early, warm, warm, warm, cold])).some((s) => s.includes('近 5 場'))).toBe(false)
    // 4 for 15 is no news
    expect(says(people([early, early, early, cold, cold, warm, warm, cold])).some((s) => s.includes('近 5 場'))).toBe(false)
  })
  it('a pitcher only with something to say: no strikeouts and few innings leave his place to a batter', () => {
    const bat = [{ 甲: { outs: 3, r: 3, bb: 1 }, 乙: { outs: 2, sb: 3, bb: 1 }, 丙: { hr: 1, outs: 2, r: 1 }, 丁: { hits: 2, outs: 1 } }]
    expect(people(bat, [{ 戊: [2, 4, 3] }]).map((p) => p.side)).toEqual(['bat', 'bat', 'bat', 'bat'])
    expect(says(people(bat, [{ 戊: [2, 7, 0] }])).at(-1)).toBe('戊 3.0局 投球')
  })
  it('the lowest 防禦率 among three who pitched enough, and nobody’s when two share it', () => {
    // three games: 規定局數 is 3 innings; nobody struck out three
    const era = (a: number, b: number, c: number) => says(people([], [{ 戊: [2, 7, a] }, { 己: [2, 7, b] }, { 庚: [2, 7, c] }])).filter((s) => s.includes('防禦率'))
    expect(era(1, 2, 3)).toHaveLength(1)
    expect(era(1, 2, 3)[0]).toMatch(/^戊 \d+\.\d\d 防禦率，全隊最低$/)
    expect(era(1, 1, 3)).toEqual([])
  })
  it('only good news: the places after the first are second and third, never the last of those who have some', () => {
    const ps = people([{ 甲: { outs: 1, r: 1, bb: 5 }, 乙: { outs: 1, bb: 4 }, 丙: { outs: 1, bb: 3 } }].map((g) => ({ ...g, 甲: { bb: 5, r: 5 }, 乙: { bb: 4, r: 4 }, 丙: { bb: 3, r: 3 } })))
    expect(says(ps)).toEqual(['甲 5分 得分，全隊最多', '乙 4分 得分，全隊第 2'])
  })
  it('nobody without games; as many as asked for', () => {
    expect(people([])).toEqual([])
    const day = { 甲: { hits: 1, r: 1 }, 乙: { outs: 1, bb: 1, r: 2, sb: 4 }, 丙: { hr: 2, r: 2 } }
    expect(people([day, day, day], [], 2)).toHaveLength(2)
  })
})
