import { describe, expect, it } from 'vitest'
import { addPitch, commitPA, defaultPlan, newGame, type PAPlan, type RecordState } from '../record/model'
import { unearnedRunsScored } from './intrasquad'
import { reachSummary } from './reach'
import type { BattingLine } from './stats'

// we are the away team, so we bat first and every plate appearance here is ours
const game = { id: 'G20260301-01', date: '2026-03-01', tournament: '友誼賽', opponent: '測試隊', homeAway: '客' as const, innings: 7 }
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF', 'P'][i] }))
const pa = (s: RecordState, result: string, patch: Partial<PAPlan> = {}) => {
  const plan = defaultPlan(s, result)
  return commitPA(addPitch(s, 'IP'), { ...plan, ...patch, runners: { ...plan.runners, ...patch.runners } })
}

describe('怎麼上壘的', () => {
  it('the run of a batter who reached on their error is unearned for them; the home run is earned', () => {
    let s = pa(newGame(game, lineup, '壬'), '失誤')
    s = pa(s, '全壘打')
    expect(s.batting.filter((b) => b.run > 0)).toHaveLength(2)
    expect(unearnedRunsScored(s.batting)).toBe(1)
  })
  it('no error, no unearned run', () => {
    let s = pa(newGame(game, lineup, '壬'), '一安')
    s = pa(s, '全壘打')
    expect(unearnedRunsScored(s.batting)).toBe(0)
  })
  it('splits the times on base and puts the errors back into 上壘率', () => {
    let s = pa(newGame(game, lineup, '壬'), '失誤')
    s = pa(s, '全壘打')
    const team = { pa: 10, ab: 8, h: 3, bb: 1, hbp: 1, sf: 0, roe: 2 } as BattingLine
    const r = reachSummary(team, [{ name: '乙', roe: 1 }, { name: '甲', roe: 2 }, { name: '丙', roe: 0 }], s.batting)
    expect(r).toMatchObject({ hits: 3, walks: 2, roe: 2, times: 7, giftRuns: 1 })
    expect(r.obp).toBeCloseTo(5 / 10)
    expect(r.obpWithErrors).toBeCloseTo(7 / 10)
    expect(r.byBatter.map((b) => b.name)).toEqual(['甲', '乙'])
  })
})
