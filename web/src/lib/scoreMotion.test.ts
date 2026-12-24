/**
 * 得分動畫 (2026-12-24): every play of whole random games, held still at many moments — it starts on the board as it was, ends on
 * the board as it is, and in between no plate ever says a score that never was.
 */
import { describe, expect, it } from 'vitest'
import { buildFeed, liveSourceOf } from '../data/broadcast'
import { playsBetween, viewOf, type BoardState, type BoardView, type PlayScene } from '../data/boardPlay'
import { addPitch, commitPA, defaultPlan, newGame, score, type RecordState } from '../record/model'
import { halfPlayed } from '../record/upNext'
import { NAMES, playGameWith } from '../test/simGame'
import { frame, plan, rest, type Frame } from './scoreMotion'

const num = (name: string) => String(NAMES.indexOf(name) + 10)
const view = (s: RecordState): BoardView => viewOf(s, buildFeed({ homeAway: s.game.homeAway, opponent: s.game.opponent, batting: s.batting, pitching: s.pitching, subs: s.subs, ...(halfPlayed(s, score(s), 7) ? { live: liveSourceOf(s) } : {}) }), { num, regulation: 7 })
function scenes(seed: number): PlayScene[] {
  const out: PlayScene[] = []
  let was: BoardView | null = null, prev: RecordState | null = null
  playGameWith(seed, undefined, { onStep: (s) => {
    if (s === prev || was?.board.over) return
    const same = prev && prev.batting.length === s.batting.length && prev.pitching.length === s.pitching.length && (prev.plays?.length ?? 0) === (s.plays?.length ?? 0) && prev.half === s.half
    const v = view(s)
    if (was && !same) out.push(...playsBetween(was, v))
    was = v; prev = s
  } })
  return out
}
const all = Array.from({ length: 14 }, (_, i) => scenes(i + 1)).flat()
/** What can be read off the board, without how it is moving. */
const read = (f: Frame) => ({
  // (once it is over the board says 終場, no inning)
  inning: f.over ? 0 : f.inning, half: f.over ? 0 : f.half, over: f.over, batting: f.batting, score: f.score.map((x) => x.now), line: f.line.map((l) => ({ cells: l.cells.map((c) => [c.now, c.slot, c.lit]), r: l.r.now, h: l.h.now, e: l.e })),
  lamps: f.lamps, men: f.men.map((m) => `${m.key}:${m.n}@${m.x.toFixed(0)},${m.y.toFixed(0)}`).sort(), last: f.said.now, plaque: f.plaque?.text ?? null,
})

describe('a play on the board', () => {
  it('there are plays of every kind', () => {
    expect(all.length).toBeGreaterThan(700)
    for (const k of ['hr', 'k', 'change', 'final'] as const) expect(all.filter((p) => p[k]).length, k).toBeGreaterThan(3)
    expect(all.filter((p) => p.run.some((r) => r.out)).length).toBeGreaterThan(20)
  })
  it('starts on the board before it and ends on the board after it, standing still', () => {
    for (const p of all) {
      const pl = plan(p), end = frame(p, pl.end, pl)
      expect(read(frame(p, 0, pl)), p.key).toEqual(read(rest(p.from)))
      expect(read(end), p.key).toEqual(read(rest(p.to, { alone: !!p.hero })))
      expect([...end.score, ...end.line.flatMap((l) => [...l.cells, l.r, l.h])].every((x) => x.up === 0), p.key).toBe(true)
      expect([end.score.map((x) => x.lit), end.glow, end.touch, end.whole, end.crosses.length, end.ball?.o ?? 0, end.paths.map((x) => x.o)], p.key).toEqual([[0, 0], [0, 0], 0, 0, 0, 0, [0, 0, 0, 0]])
      expect(end.men.every((m) => m.o === 1), p.key).toBe(true)
      expect(end.score.map((x) => x.dim), p.key).toEqual(rest(p.to).score.map((x) => x.dim))
    }
  })
  it('the score only ever counts up, one plate a runner, and is never blank', () => {
    for (const p of all) {
      const pl = plan(p)
      let low = p.from.sides.map((x) => x.runs)
      for (let t = 0; t <= pl.end; t += 60) {
        const f = frame(p, t, pl), now = f.score.map((x) => Number(x.now))
        now.forEach((v, i) => { expect(v >= low[i] && v <= p.to.sides[i].runs && f.score[i].now !== '' && f.score[i].was !== '', `${p.key} at ${t}`).toBe(true) })
        expect(f.line.map((l) => l.r.now), p.key).toEqual(f.score.map((x) => x.now))
        expect(f.men.every((m) => m.o > 0 && m.o <= 1 && Number.isFinite(m.x + m.y)), p.key).toBe(true)
        low = now
      }
    }
  })
  it('a runner who comes home changes the score as he touches the plate, about a second into a hit', () => {
    let quick = 0
    for (const p of all) {
      const pl = plan(p)
      pl.homes.forEach((h, k) => { expect(pl.hung[k].t - h).toBe(40); expect(Number(frame(p, h + 41, pl).score[p.from.half].now)).toBe(p.from.sides[p.from.half].runs + k + 1) })
      if (pl.homes.length === 1 && p.run.find((r) => r.to === 4)!.from === 3) { quick++; expect(pl.hung[0].t).toBeLessThan(600) }
      expect(pl.end).toBeLessThan(6500)
    }
    expect(quick).toBeGreaterThan(10)
  })
  it('the third out shows, then the sides change', () => {
    for (const p of all.filter((x) => x.change && !x.final)) {
      const pl = plan(p), before = frame(p, pl.turn! - 20, pl), after = frame(p, pl.turn! + 20, pl)
      expect([before.half, before.lamps?.o]).toEqual([p.from.half, 2])
      expect([after.half, after.inning, after.lamps?.o]).toEqual([p.to.half, p.to.inning, 0])
    }
  })
})

describe('a walk-off', () => {
  // (2026-12-24: the lamps counted to three as if the side were being retired by the winning hit)
  it('ends the game with the outs it had: no lamp comes on that nobody was put out for', () => {
    const pa = (s: RecordState, r: string) => { const x = addPitch(s, 'IP'); return commitPA(x, defaultPlan(x, r)) }
    const men = NAMES.slice(0, 9), last = (outs: number): RecordState => ({ ...newGame({ id: 'G20261224-09', date: '2026-12-24', tournament: '友誼賽', opponent: '對手', homeAway: '主', innings: 7 }, men.map((name) => ({ name, pos: 'DH' })), men[8]), inning: 7, half: 'bottom', outs })
    const offs = [...all.filter((p) => p.final && !p.change), ...[0, 1, 2].flatMap((outs) => { const third = pa(last(outs), '三安'); return [...playsBetween(view(last(outs)), view(pa(last(outs), '全壘打'))), ...playsBetween(view(third), view(pa(third, '一安')))] })]
    expect(offs.length).toBeGreaterThan(6)
    for (const p of offs) {
      const pl = plan(p), seen = new Set(Array.from({ length: Math.ceil(pl.fin! / 20) }, (_, i) => frame(p, i * 20 + 1, pl).lamps?.o))
      expect(Math.max(...[...seen].map(Number)), p.key).toBe(Math.min(2, p.to.outs))
    }
  })
})

describe('減少動態 (reduced motion)', () => {
  it('shows how it ended at once: nobody runs, the new score in the light colour for three seconds', () => {
    for (const p of all) {
      const pl = plan(p), f = frame(p, 1, pl, true)
      expect(read(f), p.key).toEqual(read(rest(p.to, { alone: !!p.hero })))
      expect([...f.score, ...f.line.flatMap((l) => l.cells)].every((x) => x.up === 0)).toBe(true)
      expect(f.score[p.from.half].lit).toBe(pl.hung.length ? 1 : 0)
      expect(frame(p, 3001, pl, true).score[p.from.half].lit).toBe(0)
    }
  })
})

describe('the board standing still', () => {
  const base: BoardState = { half: 1, inning: 7, innings: 7, us: 1, outs: 1, balls: 2, strikes: 1, runners: [], last: { who: '甲', what: '安打', back: '' }, ks: [], over: false,
    sides: [{ runs: 4, line: [1, 0, 0, 3, 0, 0, 0], h: 5, e: 1 }, { runs: 5, line: [0, 5, 0, 0, 0, 0, 0], h: 7, e: 0 }] }
  it('while it is on nobody is grey; once it is over the losing side is, and only a win or a tie says so', () => {
    expect(rest(base).score.map((x) => x.dim)).toEqual([0, 0])
    expect(rest(base).plaque).toBeNull()
    const won = rest({ ...base, over: true })
    expect([won.score.map((x) => x.dim), won.plaque?.text, won.lamps, won.batting]).toEqual([[1, 0], '勝', null, null])
    expect(rest({ ...base, over: true, us: 0 }).plaque).toBeNull()
    expect(rest({ ...base, over: true, sides: [base.sides[0], { ...base.sides[1], runs: 4 }] }).plaque?.text).toBe('和')
  })
  it('put off to another day (保留比賽) nobody is at bat; the count and the runners stay for the day it goes on', () => {
    const live = all.find((p) => p.to.runners.length && !p.to.over)!.to, f = rest({ ...live, held: true })
    expect(rest(live).batting).toBe(live.half)
    expect([f.batting, f.over, f.men.length, f.lamps?.o]).toEqual([null, false, live.runners.length, Math.min(2, live.outs)])
  })
  it('an inning nobody has reached is an empty slot, the one being played is lit', () => {
    const f = rest({ ...base, inning: 3, sides: [{ ...base.sides[0], line: [1, 0, 0, null, null, null, null] }, { ...base.sides[1], line: [0, 5, 1, null, null, null, null] }] })
    expect(f.line[1].cells.map((c) => [c.now, c.slot, c.lit])).toEqual([['0', false, 0], ['5', false, 0], ['1', false, 1], ['', true, 0], ['', true, 0], ['', true, 0], ['', true, 0]])
    expect(f.line[0].cells.map((c) => c.lit)).toEqual([0, 0, 0, 0, 0, 0, 0])
  })
})
