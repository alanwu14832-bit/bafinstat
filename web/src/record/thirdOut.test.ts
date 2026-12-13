/** Rule 5.08(a): no run on a play whose third out is the batter or a force out; a tag out is a reminder only. */
import { describe, expect, it } from 'vitest'
import { addPitch, commitPA, defaultPlan, newGame, planProblems, thirdOutRule, type RecordState } from './model'

const game = { id: 'G20261019-01', date: '2026-10-19', tournament: '友誼賽', opponent: '測試隊', homeAway: '主' as const, innings: 7 }
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF', 'P'][i] }))
const out = (s: RecordState) => commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '內滾'), loc: 6, traj: 'G' })
const walk = (s: RecordState) => { for (let i = 0; i < 4; i++) s = addPitch(s, 'B'); return commitPA(s, defaultPlan(s, '保送')) }
const single = (s: RecordState) => commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '一安'), loc: 8, traj: 'L' })
const row = (s: RecordState, base: number) => s.runners.find((r) => r.base === base)!.row

describe('the third out on the play', () => {
  const loaded2 = () => walk(walk(walk(out(out(newGame(game, lineup, '壬'))))))
  it('野選 with two out: the forced runner is the third out, nobody scores by default, no RBI', () => {
    const s = addPitch(loaded2(), 'IP')
    expect(s.outs).toBe(2)
    const plan = defaultPlan(s, '野選')
    expect(Object.values(plan.runners).filter((d) => d === 'home')).toHaveLength(0)
    expect(plan.rbi).toBe(0)
    expect(planProblems(s, plan)).toEqual([])
    // the recorder sends the runner from third home anyway: blocked, it is a force out
    const forced = { ...plan, runners: { ...plan.runners, [row(s, 3)]: 'home' as const } }
    expect(planProblems(s, forced).some((m) => m.includes('封殺') && m.includes('5.08'))).toBe(true)
  })
  it('a ground out for the third out: a run is blocked (the batter never reached first)', () => {
    const s = addPitch(loaded2(), 'IP')
    const plan = defaultPlan(s, '內滾')
    expect(planProblems(s, plan)).toEqual([])
    const bad = { ...plan, runners: { ...plan.runners, [row(s, 3)]: 'home' as const } }
    expect(planProblems(s, bad).some((m) => m.includes('打者出局'))).toBe(true)
  })
  it('a runner tagged out at the plate for the third out while another scores: a reminder, not a block', () => {
    // two out, runners on 2nd and 3rd (no force), single: the runner from 3rd scores, the one from 2nd is thrown out at home
    let s = out(out(newGame(game, lineup, '壬')))
    s = single(s)
    s = commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '二安'), loc: 9, traj: 'L', runners: { [s.runners[0].row]: 3 }, batter: 2, rbi: 0 })
    expect(s.runners.map((r) => r.base).sort()).toEqual([2, 3])
    s = addPitch(s, 'IP')
    const plan = { ...defaultPlan(s, '一安'), loc: 8, traj: 'L', runners: { [row(s, 3)]: 'home' as const, [row(s, 2)]: 'out' as const } }
    expect(planProblems(s, plan)).toEqual([])
    expect(thirdOutRule(s, plan).warn).toMatch(/踩到本壘/)
  })
  it('with one out a double play still ends it: a run on a 雙殺 is blocked, and none scores by default', () => {
    let s = walk(walk(walk(out(newGame(game, lineup, '壬')))))
    s = addPitch(s, 'IP')
    expect(s.outs).toBe(1)
    const plan = defaultPlan(s, '雙殺')
    expect(Object.values(plan.runners).includes('home')).toBe(false)
    expect(planProblems(s, { ...plan, runners: { ...plan.runners, [row(s, 3)]: 'home' } }).some((m) => m.includes('5.08'))).toBe(true)
  })
})

describe('no more than three outs', () => {
  it('a 雙殺 with two out, or a runner marked out on top of the third out, is blocked', () => {
    const s = addPitch(walk(out(out(newGame(game, lineup, '壬')))), 'IP')
    const dp = defaultPlan(s, '雙殺')
    expect(planProblems(s, dp).some((m) => m.includes('4 個出局') && m.includes('兩出局時不會有雙殺'))).toBe(true)
    const one = defaultPlan(s, '內滾')
    expect(planProblems(s, one)).toEqual([])
  })
})

// 2026-12-13 check of the recording rules: two tag plays that were blocked, and results the play cannot be
describe('the third out is a tag, not the batter before first', () => {
  it('a single, the run scores, the batter thrown out going to second: a reminder (he had reached first)', () => {
    let s = out(out(newGame(game, lineup, '壬')))
    s = commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '三安'), loc: 8, traj: 'L' })
    s = addPitch(s, 'IP')
    const plan = { ...defaultPlan(s, '一安'), loc: 8, traj: 'L', runners: { [row(s, 3)]: 'home' as const }, batter: 'out' as const }
    expect(thirdOutRule(s, plan).block).toBeUndefined()
    expect(thirdOutRule(s, plan).warn).toBeTruthy()
    expect(planProblems(s, plan)).toEqual([])
  })
  it('a line drive caught, the runner from first doubled off, the runner from third tagged and scored first: a reminder', () => {
    let s = out(newGame(game, lineup, '壬'))
    s = single(s)
    s = commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '一安'), loc: 7, traj: 'L', runners: { [s.runners[0].row]: 3 } })
    expect(s.outs).toBe(1)
    s = addPitch(s, 'IP')
    const plan = { ...defaultPlan(s, '雙殺'), loc: 6, traj: 'L', runners: { [row(s, 3)]: 'home' as const, [row(s, 1)]: 'out' as const } }
    expect(thirdOutRule(s, plan).block).toBeUndefined()
    expect(planProblems(s, plan)).toEqual([])
    // the same on the ground: the batter is the last out, before first base — no run
    expect(planProblems(s, { ...plan, traj: 'G' }).some((m) => m.includes('打者出局'))).toBe(true)
  })
  it('a fly caught for the third out: still no run', () => {
    let s = out(out(newGame(game, lineup, '壬')))
    s = commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '三安'), loc: 8, traj: 'L' })
    s = addPitch(s, 'IP')
    const plan = { ...defaultPlan(s, '外飛'), loc: 8, traj: 'F', runners: { [row(s, 3)]: 'home' as const } }
    expect(planProblems(s, plan).some((m) => m.includes('打者出局'))).toBe(true)
  })
})

describe('results the play cannot be', () => {
  const empty = () => addPitch(newGame(game, lineup, '壬'), 'IP')
  it('雙殺 with the bases empty, or with one out on it', () => {
    expect(planProblems(empty(), defaultPlan(empty(), '雙殺')).some((m) => m.includes('不會有雙殺'))).toBe(true)
    const s = addPitch(single(newGame(game, lineup, '壬')), 'IP')
    const plan = defaultPlan(s, '雙殺')
    expect(planProblems(s, plan)).toEqual([])
    expect(planProblems(s, { ...plan, runners: { [row(s, 1)]: 2 } }).some((m) => m.includes('兩個出局'))).toBe(true)
  })
  it('犧飛 and 犧觸 with two out', () => {
    let s = out(out(newGame(game, lineup, '壬')))
    s = addPitch(commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '三安'), loc: 8, traj: 'L' }), 'IP')
    expect(planProblems(s, defaultPlan(s, '犧飛')).some((m) => m.includes('兩出局時不算犧飛'))).toBe(true)
    expect(planProblems(s, defaultPlan(s, '犧觸')).some((m) => m.includes('兩出局時不算犧觸'))).toBe(true)
  })
  it('犧飛 nobody scored on, 犧觸 that moved nobody up or with the bases empty', () => {
    let s = newGame(game, lineup, '壬')
    s = addPitch(commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '三安'), loc: 8, traj: 'L' }), 'IP')
    expect(planProblems(s, defaultPlan(s, '犧飛'))).toEqual([])
    expect(planProblems(s, { ...defaultPlan(s, '犧飛'), runners: { [row(s, 3)]: 3 } }).some((m) => m.includes('沒有人得分'))).toBe(true)
    expect(planProblems(s, defaultPlan(s, '犧觸'))).toEqual([])
    expect(planProblems(s, { ...defaultPlan(s, '犧觸'), runners: { [row(s, 3)]: 3 } }).some((m) => m.includes('跑者都沒動'))).toBe(true)
    expect(planProblems(empty(), defaultPlan(empty(), '犧觸')).some((m) => m.includes('不會有犧觸'))).toBe(true)
  })
})
