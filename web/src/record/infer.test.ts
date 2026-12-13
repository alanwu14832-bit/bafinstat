import { describe, expect, it } from 'vitest'
import { inferResult, type BallFacts } from './infer'
import type { Runner } from './model'

const on = (...bases: number[]): Runner[] => bases.map((b, i) => ({ base: b as 1 | 2 | 3, side: 'us', row: i, name: `R${b}` }))
const r = (outs: number, runners: Runner[], f: BallFacts) => { const x = inferResult({ outs, runners }, f); return 'result' in x ? x.result : `ask:${x.ask}` }

describe('先點擊球、網站判斷結果', () => {
  it('asks for what is missing, never guesses it', () => {
    expect(r(0, [], { loc: 8, batter: 1 })).toBe('ask:先點軌跡')
    expect(r(0, [], { loc: 8, traj: 'L' })).toBe('ask:先點打者到哪裡')
    expect(r(0, [], { traj: 'L', batter: 1 })).toBe('ask:先點落點')
    expect(r(0, [], { traj: 'F', batter: 'out' })).toBe('ask:先點落點')
  })
  it('hits by where the batter stopped', () => {
    expect(r(0, [], { loc: 8, traj: 'L', batter: 1 })).toBe('一安')
    expect(r(0, [], { loc: 56, traj: 'G', batter: 1 })).toBe('一安')
    expect(r(0, [], { loc: 6, traj: 'G', batter: 1 })).toBe('內安')
    expect(r(0, [], { loc: 1, traj: 'B', batter: 1 })).toBe('內安')
    expect(r(0, [], { loc: 78, traj: 'L', batter: 2 })).toBe('二安')
    expect(r(0, [], { loc: 9, traj: 'F', batter: 2, groundRule: true })).toBe('場地二安')
    expect(r(0, [], { loc: 89, traj: 'L', batter: 3 })).toBe('三安')
    expect(r(0, [], { loc: 7, traj: 'F', batter: 'home' })).toBe('全壘打')
  })
  it('an error is only what the recorder says', () => {
    expect(r(0, [], { loc: 6, traj: 'G', batter: 1, error: true })).toBe('失誤')
    expect(r(0, [], { loc: 6, traj: 'G', batter: 2, error: true })).toBe('失誤')
  })
  it('outs on the ground', () => {
    expect(r(0, [], { loc: 6, traj: 'G', batter: 'out' })).toBe('內滾')
    expect(r(0, on(1), { loc: 6, traj: 'G', batter: 'out', runners: { 0: 'out' } })).toBe('雙殺')
    expect(r(0, on(1, 2), { loc: 5, traj: 'G', batter: 'out', runners: { 0: 'out', 1: 'out' } })).toBe('雙殺')
    expect(r(2, on(1), { loc: 6, traj: 'G', batter: 'out', runners: { 0: 'out' } })).toMatch(/^ask:/)
    // a bunt that moved the runner up with fewer than two out is a sacrifice; with two out, or nobody moved, a ground out
    expect(r(0, on(1), { loc: 1, traj: 'B', batter: 'out', runners: { 0: 2 } })).toBe('犧觸')
    expect(r(2, on(1), { loc: 1, traj: 'B', batter: 'out', runners: { 0: 2 } })).toBe('內滾')
    expect(r(0, on(1), { loc: 1, traj: 'B', batter: 'out' })).toBe('內滾')
  })
  it('a fielder’s choice: an infield grounder, a runner out, the batter on first', () => {
    expect(r(0, on(1), { loc: 4, traj: 'G', batter: 1, runners: { 0: 'out' } })).toBe('野選')
    // a runner thrown out at third on a single to the outfield: still a hit
    expect(r(0, on(1), { loc: 8, traj: 'L', batter: 1, runners: { 0: 'out' } })).toBe('一安')
  })
  it('caught flies', () => {
    expect(r(0, [], { loc: 8, traj: 'F', batter: 'out' })).toBe('外飛')
    expect(r(0, [], { loc: 6, traj: 'P', batter: 'out' })).toBe('內飛')
    expect(r(0, [], { loc: 4, traj: 'L', batter: 'out' })).toBe('內飛')
    expect(r(0, [], { loc: 2, traj: 'P', batter: 'out', foul: true })).toBe('界外飛')
    expect(r(1, on(3), { loc: 8, traj: 'F', batter: 'out', runners: { 0: 'home' } })).toBe('犧飛')
    // two out: the catch ends the half, no 犧飛
    expect(r(2, on(3), { loc: 8, traj: 'F', batter: 'out' })).toBe('外飛')
    // a line drive caught and the runner doubled off
    expect(r(0, on(1), { loc: 6, traj: 'L', batter: 'out', runners: { 0: 'out' } })).toBe('雙殺')
  })
  it('what does not add up is asked', () => {
    expect(r(0, [], { loc: 2, traj: 'P', batter: 1, foul: true })).toMatch(/^ask:/)
    expect(r(0, [], { loc: 56, traj: 'F', batter: 'out' })).toMatch(/^ask:/)
  })
})
