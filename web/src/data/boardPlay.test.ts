/**
 * 計分板 (2026-12-24): what happened between two reads of a game, played over whole random games the way a phone on 即時比分 sees
 * them — every pitch, every other save, a phone that slept — and held against the recording model itself.
 */
import { describe, expect, it } from 'vitest'
import { buildFeed, liveSourceOf } from './broadcast'
import { boardOf, heroOf, playsBetween, viewOf, type BoardView, type PlayScene } from './boardPlay'
import { addPitch, commitPA, courtesyRunner, defaultPlan, newGame, runnerEvent, score, weBatTop, type RecordState } from '../record/model'
import { halfPlayed } from '../record/upNext'
import { NAMES, playGameWith } from '../test/simGame'

const num = (name: string) => { const i = NAMES.indexOf(name); return i < 0 || i === 3 ? undefined : String(i + 10) }
const view = (s: RecordState): BoardView => viewOf(s, buildFeed({ homeAway: s.game.homeAway, opponent: s.game.opponent, batting: s.batting, pitching: s.pitching, subs: s.subs, ...(halfPlayed(s, score(s), 7) ? { live: liveSourceOf(s) } : {}) }), { num, regulation: 7 })
const steps = (seed: number) => { const all: RecordState[] = []; playGameWith(seed, undefined, { onStep: (s) => { if (all.at(-1) !== s) all.push(s) } }); return all }
const on = (l: Array<{ key: string; base?: unknown; from?: unknown }>, k: 'base' | 'from') => l.map((r) => `${r.key}@${r[k]}`).sort()
const homes = (p: PlayScene) => p.run.filter((r) => r.to === 4 && !r.out).length
const runsOf = (p: PlayScene) => p.to.sides[p.from.half].runs - p.from.sides[p.from.half].runs

/** Everything that must hold for a scene, whatever the game. */
function check(p: PlayScene, where: string) {
  // everyone who was on base is either running or standing still, and nobody else is
  expect([...on(p.run.filter((r) => r.from > 0), 'from'), ...on(p.stay, 'base')].sort(), where).toEqual(on(p.from.runners, 'base'))
  // every run is somebody coming home, and only the side at bat scores
  expect(homes(p), where).toBe(runsOf(p))
  expect(p.to.sides[1 - p.from.half].runs, where).toBe(p.from.sides[1 - p.from.half].runs)
  // whoever is left on base stands where the board has him
  if (!p.change && !p.to.over) {
    const left = [...p.run.filter((r) => r.to < 4 && !r.out).map((r) => `${r.key}@${r.to}`), ...on(p.stay, 'base')].sort()
    expect(left, where).toEqual(on(p.to.runners, 'base'))
  }
  // nobody runs backwards, two men never end on one base
  for (const r of p.run) expect(r.to >= r.from, `${where} ${r.key} ${r.from}→${r.to}`).toBe(true)
  const ends = [...p.run.filter((r) => r.to < 4 && !r.out).map((r) => r.to), ...p.stay.map((r) => r.base)]
  expect(new Set(ends).size, where).toBe(ends.length)
}

let outsOnBases = 0
describe('the board follows the recorder', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('game %i: every play, one read at a time', (seed) => {
    const all = steps(seed)
    let a = view(all[0]), plays = 0
    for (let i = 1; i < all.length; i++) {
      const s = all[i], was = all[i - 1]
      const rows = s.batting.length + s.pitching.length - was.batting.length - was.pitching.length
      const b = view(s), p = playsBetween(a, b), where = `seed ${seed}, step ${i}`
      const sc = score(s), sc0 = score(was)
      if (rows || (s.plays?.length ?? 0) > (was.plays?.length ?? 0) || s.half !== was.half) {
        // (a run is never hung without its runner, a plate appearance never goes by without its play)
        if (sc.us + sc.opp > sc0.us + sc0.opp) expect(p.length, where).toBe(1)
        for (const x of p) { check(x, where); plays++; if (x.run.some((r) => r.out)) outsOnBases++ }
        if (p.length) { expect(p[0].from, where).toEqual(a.board); expect(p.at(-1)!.to, where).toBe(b.board) }
      } else expect(p, where).toEqual([])
      a = b
      // (the random games play on after a walk-off: the board does not)
      if (b.board.over) break
    }
    expect(plays).toBeGreaterThan(40)
  })
  it('some of those were runners put out', () => expect(outsOnBases).toBeGreaterThan(40))

  it.each([1, 2, 3, 7, 12, 21])('game %i: reads that skip: at most two plays, or the board just changes', (seed) => {
    const all = steps(seed)
    for (const jump of [2, 3, 5, 9, 40]) {
      let a = view(all[0])
      for (let i = jump; i < all.length; i += jump) {
        const b = view(all[i]), p = playsBetween(a, b)
        expect(p.length).toBeLessThanOrEqual(2)
        if (p.length) expect(p.at(-1)!.to).toBe(b.board)
        for (const x of p.slice(0, -1)) expect(homes(x)).toBe(runsOf(x))
        a = b
      }
    }
  })

  it('a play taken back, a game changed, a page that slept: nothing is played', () => {
    const all = steps(5), at = (i: number) => view(all[i])
    expect(playsBetween(at(60), at(20))).toEqual([])
    expect(playsBetween(at(5), at(all.length - 1))).toEqual([])
    expect(playsBetween(at(20), { ...at(24), s: { ...all[24], game: { ...all[24].game, id: 'other' } } })).toEqual([])
    const same = at(30)
    expect(playsBetween(same, at(30))).toEqual([])
  })
})

describe('a 臨時代跑', () => {
  // (written on the runner alone, not on the row: his disc turned into the batter's number while he ran, and back)
  it('wears his own number all the way', () => {
    const pa = (s: RecordState, r: string) => { const x = addPitch(s, 'IP'); return commitPA(x, defaultPlan(x, r)) }
    const men = NAMES.slice(0, 9), game = newGame({ id: 'G20261224-09', date: '2026-12-24', tournament: '友誼賽', opponent: '對手', homeAway: '客', innings: 7 }, men.map((name) => ({ name, pos: 'DH' })), men[8])
    const s = courtesyRunner(pa(game, '一安'), 0, men[6]), his = num(men[6])
    expect(view(s).board.runners.map((r) => r.n)).toEqual([his])
    const single = playsBetween(view(s), view(pa(s, '一安')))[0], steal = playsBetween(view(s), view(runnerEvent(s, 0, 'us', 'sb')))[0]
    expect([single.run.find((r) => r.from === 1)!.n, steal.run[0].n]).toEqual([his, his])
  })
})

describe('what the board says', () => {
  it('the score, the line score, the hits and who is on base are the recording model’s', () => {
    for (const s of steps(9)) {
      const b = boardOf(s, [], { num, regulation: 7 }), sc = score(s), us = weBatTop(s) ? 0 : 1
      expect([b.sides[us].runs, b.sides[1 - us].runs]).toEqual([sc.us, sc.opp])
      for (const x of b.sides) expect(x.line.reduce<number>((a, v) => a + (typeof v === 'number' ? v : 0), 0)).toBe(x.runs)
      if (!b.over) expect(b.runners.map((r) => r.base).sort()).toEqual(s.runners.map((r) => r.base).sort())
    }
  })
  it('an opponent the recorder wrote by his number wears it on the bases; one with a name, or none, his place in the order', () => {
    const s = steps(3).find((x) => x.runners.length > 1 && x.runners.every((r) => r.side === 'opp'))!
    const [a, b] = s.runners, wrote = (n: string | undefined, m: string | undefined) => boardOf({ ...s, pitching: s.pitching.map((p, i) => (i === a.row ? { ...p, oppBatter: n } : i === b.row ? { ...p, oppBatter: m } : p)) }, [], { num, regulation: 7 }).runners.slice(0, 2).map((r) => r.n)
    const order = [a, b].map((r) => String(s.pitching[r.row].oppOrder))
    expect(wrote('14', '88')).toEqual(['14', '88'])
    expect(wrote('陳某', undefined)).toEqual(order)
  })
  it('our strikeout is the pitcher’s: his name, whom he struck out, how many today, and the cards', () => {
    const found: Array<ReturnType<typeof view>> = []
    for (const s of steps(3)) { const v = view(s); if (v.board.ks.length > 1) found.push(v) }
    expect(found.length).toBeGreaterThan(0)
    for (const { board } of found) {
      expect(board.last.what.startsWith('三振 ')).toBe(true)
      expect(board.last.back).toBe(`今天第 ${board.ks.length} 個三振`)
    }
  })
})

describe('the photo card', () => {
  it('stands from the home run (or the play that ended the game) until the next batter sees a pitch', () => {
    let seen = 0
    for (let seed = 1; seed <= 12; seed++) for (const s of steps(seed)) {
      const v = view(s), hero = heroOf(v), last = s.batting.at(-1)
      if (!hero) continue
      seen++
      expect(s.pitches.length === 0 || v.board.over).toBe(true)
      expect(hero.name).toBe(last!.batter)
      if (hero.walkoff) expect(v.board.over).toBe(true)
      else expect([last!.result, hero.big]).toEqual(['全壘打', ['', '陽春', '兩分', '三分', '滿貫'][last!.rbi]])
    }
    expect(seen).toBeGreaterThan(5)
  })
})
