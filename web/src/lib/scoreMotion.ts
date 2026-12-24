/**
 * The board of 即時比分 at any moment of a play (2026-12-24, the approved 得分動畫): what stands on every plate, where every runner
 * is, how far the ball has gone. Pure — a play and a time in, one picture out —, so the page only has to keep asking, a test can
 * hold any moment still, and nothing is left half-way when a frame is dropped.
 *
 * What moves says where something goes: the runners run home on the field and the score changes its own plate as each one touches
 * the plate, in the team's light colour until it cools to white. The score can be read all the time. Under reduced motion nothing
 * travels: the board shows how the play ended at once, the new figure in the light colour for three seconds.
 */
import type { BoardSide, BoardState, Half2, PlayScene, SceneRun } from '../data/boardPlay'
import type { PlayWords } from '../data/broadcast'

/** One figure's plate: what hangs there, what it covers, how far the new one still has to come up (0 = in place, 1 = below).
 *  `lit`: 1 = the light colour (just hung, or this half's), 0 = the board's ink (`wasLit`: the plate it covers); `dim`: 1 = the
 *  loser's grey once it is over. */
export interface PlateNow { now: string; was: string; up: number; lit: number; wasLit: number; dim: number }
/** …of an inning: `slot` = nothing hung there yet */
export interface CellNow extends PlateNow { slot: boolean }
export interface LineNow { cells: CellNow[]; r: PlateNow; h: PlateNow; e: string }
export interface ManNow { key: string; n: string; x: number; y: number; o: number }
export interface Frame {
  inning: number; half: Half2; over: boolean
  /** the side at bat (its lamp); null once it is over, or put off to another day */
  batting: Half2 | null
  score: [PlateNow, PlateNow]
  /** the light behind our plate as a run is hung, 0–1 */
  glow: [number, number]
  line: [LineNow, LineNow]
  /** the count and the outs; null once it is over */
  lamps: { s: number; b: number; o: number } | null
  men: ManNow[]
  /** what the runners who came home leave on the four base paths: `off` = how much is not drawn yet (0–1), `o` its strength */
  paths: Array<{ off: number; o: number }>
  ball: { path: string; x: number; y: number; r: number; o: number; trail: number; land: { x: number; y: number; r: number; o: number } } | null
  crosses: Array<{ key: string; x: number; y: number; o: number }>
  /** the plate lights up as each one touches it; a home run fills the diamond; the field goes dark once it is over */
  touch: number; whole: number; field: number
  plaque: { text: '勝' | '和'; up: number } | null
  /** the last line: the words before, the words now, how far they have turned (0–1); `alone`: who came home, by itself */
  said: { was: PlayWords; now: PlayWords; turn: number; what: number; back: number; alone: number }
  /** our pitcher's strikeouts today, the newest coming up */
  ks: { cards: boolean[]; up: number }
  /** how far the photo card is in, 0–1 */
  card: number
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const span = (t: number, from: number, dur: number) => clamp((t - from) / dur)
const outCubic = (x: number) => 1 - Math.pow(1 - clamp(x), 3)
/** comes up, a touch too far, and stops: a plate being hung */
const slam = (x: number) => { const k = clamp(x) - 1, s = 1.25; return 1 + (s + 1) * k * k * k + s * k * k }

/** The board's field, 200 × 184: home, first, second, third, home. */
export const BASE_AT: ReadonlyArray<readonly [number, number]> = [[100, 168], [150, 118], [100, 68], [50, 118], [100, 168]]
/** A place on the way round, 0–4. */
const placeOf = (p: number): [number, number] => { const i = Math.min(3, Math.max(0, Math.floor(p))), f = p - i; return [BASE_AT[i][0] + (BASE_AT[i + 1][0] - BASE_AT[i][0]) * f, BASE_AT[i][1] + (BASE_AT[i + 1][1] - BASE_AT[i][1]) * f] }

export interface Plan {
  run: Array<SceneRun & { go: number; arrive: number }>
  /** when each new run is hung */
  hung: Array<{ t: number; v: number }>
  homes: number[]
  last: number; ball: number; cell: number; name: number; what: number; back: number | null
  /** when each new out lights up */
  outs: number[]
  /** the sides change on the board */
  turn: number | null
  card: number | null; fin: number | null; cool: number; end: number
}
const TAG = 260, HANG = 290

/** When everything happens, in ms from the start of the play. */
export function plan(p: PlayScene): Plan {
  const bat = p.from.half, step = p.hr ? 270 : 300
  const run = [...p.run].sort((a, b) => b.from - a.from).map((r, i) => { const go = (p.hr ? 260 : 120) + i * 85; return { ...r, go, arrive: go + Math.max(1, r.to - r.from) * step } })
  const homes = run.filter((r) => r.to === 4 && !r.out).map((r) => r.arrive).sort((a, b) => a - b)
  const runs = Math.max(0, p.to.sides[bat].runs - p.from.sides[bat].runs), start = p.from.sides[bat].runs
  const hung = homes.slice(0, runs).map((t, k) => ({ t: t + 40, v: start + k + 1 }))
  // (runs nobody was seen bringing home: together, after the ones who were)
  if (runs > hung.length) hung.push({ t: (hung.at(-1)?.t ?? 440) + 80, v: start + runs })
  const last = hung.length ? Math.max(hung.at(-1)!.t - 40, homes.at(-1) ?? 0) : 0
  const ball = p.hr ? 720 : 430, tags = run.filter((r) => r.out).map((r) => r.arrive + TAG).sort((a, b) => a - b)
  // the outs: the runners as they are tagged, the batter's own as the ball is caught (a third strike at once)
  // (a walk-off ends the game with the outs it had: only a half that is over had three)
  const made = Math.max(0, (p.change ? 3 : p.to.outs) - p.from.outs), own = p.k ? 120 : p.ball ? ball : 300
  const outs = [...tags, ...Array.from({ length: Math.max(0, made - tags.length) }, () => (tags.length ? Math.max(own, tags.at(-1)! + 180) : own))].slice(0, made).sort((a, b) => a - b)
  const settled = Math.max(last, p.ball ? ball : 0, outs.at(-1) ?? 0, ...run.map((r) => r.arrive))
  const turn = p.change && !p.final ? Math.max(900, settled + 640) : null, fin = p.final ? settled + 520 : null
  const quiet = !hung.length
  const said = quiet && (p.k || p.change) ? 180 : null
  const card = p.hero ? last + (p.final ? 1150 : 420) : null
  const cool = last + 1500
  return {
    run, hung, homes, last, ball, outs, turn, fin, card, cool,
    cell: quiet ? (turn === null ? 0 : Math.max(560, turn - 340)) : last + 130,
    name: said ?? 40, what: said ?? (p.ball ? ball : 300), back: said ?? (p.hero && !p.final ? null : (quiet ? (p.ball ? ball : 300) : last) + 300),
    end: Math.max(card === null ? 0 : card + 2600, quiet ? settled + 1300 : cool + 700, (turn ?? 0) + 700, (fin ?? 0) + 1100),
  }
}

const NONE: PlayWords = { who: '', what: '', back: '' }
const text = (v: number | 'X' | null | undefined) => (v === null || v === undefined ? '' : String(v))
const still0 = (now: string, lit = 0, dim = 0): PlateNow => ({ now, was: now, up: 0, lit, wasLit: lit, dim })
/** A plate through its changes: the newest one hung at `t`, over the one before it. */
function plate(first: string, changes: Array<{ t: number; v: string }>, t: number): PlateNow & { since: number | null } {
  let was = first, now = first, up = 0, since: number | null = null
  for (const c of changes) if (t >= c.t) { was = now; now = c.v; since = c.t; up = 1 - slam((t - c.t) / HANG) }
  return { was, now, up, lit: 0, wasLit: 0, dim: 0, since }
}
const plaqueOf = (b: BoardState): '勝' | '和' | null => { const d = b.sides[b.us].runs - b.sides[1 - b.us as Half2].runs; return d > 0 ? '勝' : d === 0 ? '和' : null }
const loses = (b: BoardState, i: number) => (b.sides[i].runs < b.sides[1 - i].runs ? 1 : 0)

/** The board standing still. `alone`: the photo card says who and what, so the last line says who came home. */
export function rest(b: BoardState, opts: { alone?: boolean; lit?: Half2 | null } = {}): Frame {
  const line = (x: BoardSide, i: number): LineNow => ({
    cells: Array.from({ length: b.innings }, (_, k) => { const v = x.line[k] ?? null; return { ...still0(text(v), !b.over && b.half === i && k + 1 === b.inning ? 1 : 0), slot: v === null } }),
    r: still0(text(x.runs), opts.lit === i ? 1 : 0, b.over ? loses(b, i) : 0), h: still0(text(x.h)), e: String(x.e),
  })
  const won = b.over ? plaqueOf(b) : null
  return {
    inning: b.inning, half: b.half, over: b.over, batting: b.over || b.held ? null : b.half,
    score: [0, 1].map((i) => still0(text(b.sides[i].runs), opts.lit === i ? 1 : 0, b.over ? loses(b, i) : 0)) as [PlateNow, PlateNow], glow: [0, 0],
    line: [line(b.sides[0], 0), line(b.sides[1], 1)],
    lamps: b.over ? null : { s: Math.min(2, b.strikes), b: Math.min(3, b.balls), o: Math.min(2, b.outs) },
    men: b.runners.map((r) => ({ key: r.key, n: r.n, x: BASE_AT[r.base][0], y: BASE_AT[r.base][1], o: 1 })),
    paths: [0, 1, 2, 3].map(() => ({ off: 1, o: 0 })), ball: null, crosses: [], touch: 0, whole: 0, field: b.over ? 0.28 : 1,
    plaque: won ? { text: won, up: 0 } : null,
    said: { was: NONE, now: b.last, turn: 1, what: 1, back: 1, alone: opts.alone && b.last.back ? 1 : 0 },
    ks: { cards: b.ks, up: 0 }, card: opts.alone ? 1 : 0,
  }
}

/** Under reduced motion the new figure stays in the light colour this long, and nothing else moves. */
export const STILL_LIT = 3000

/** The board `t` ms into a play. */
export function frame(p: PlayScene, t: number, pl: Plan = plan(p), still = false): Frame {
  if (still) return rest(p.to, { alone: !!p.hero, lit: pl.hung.length && t < STILL_LIT ? p.from.half : null })
  if (t <= 0) return rest(p.from)
  const a = p.from, b = p.to, bat = a.half, turned = pl.turn !== null && t >= pl.turn, closed = pl.fin !== null && t >= pl.fin
  const half: Half2 = turned ? b.half : bat, inning = turned ? b.inning : a.inning
  // the figure just hung keeps the light colour, then cools to white; once it is over the loser goes grey
  const heat = pl.hung.length && t >= pl.hung[0].t ? 1 - span(t, pl.cool, 700) : 0
  const fade = closed ? span(t, pl.fin!, 400) : 0
  const runsOf = (i: number): PlateNow => {
    const x = plate(text(a.sides[i].runs), i === bat ? pl.hung.map((h) => ({ t: h.t, v: text(h.v) })) : [], t)
    // (a second run hung over the first: both in the light colour)
    return { now: x.now, was: x.was, up: x.up, lit: i === bat ? heat : 0, wasLit: x.was === text(a.sides[i].runs) ? 0 : 1, dim: fade * loses(b, i) }
  }
  const score = [runsOf(0), runsOf(1)] as [PlateNow, PlateNow]
  const flash = Math.max(0, ...pl.hung.map((h) => (t < h.t ? 0 : 1 - span(t, h.t + 80, 900)))) * 0.85
  const columns = turned || closed ? Math.max(a.innings, b.innings) : a.innings
  const line = [0, 1].map((i): LineNow => ({
    cells: Array.from({ length: columns }, (_, k) => {
      const f = a.sides[i].line[k] ?? null, v = b.sides[i].line[k] ?? null, mine = i === bat && k + 1 === a.inning
      // this half's figure is hung again when a run is in, and for good when the side is retired; the next half's 0 as the sides change
      const at = mine ? (f !== v || p.change || p.final ? pl.cell : null) : f !== v ? pl.turn ?? pl.fin : null
      const x = plate(text(f), at === null ? [] : [{ t: at, v: text(v) }], t)
      const mineNow = mine && !turned && !closed && !(p.change && x.since !== null)
      return { now: x.now, was: x.was, up: x.up, lit: mineNow || (turned && half === i && k + 1 === inning) ? 1 : 0, wasLit: mine ? 1 : 0, dim: 0, slot: x.now === '' && x.was === '' }
    }),
    r: score[i],
    h: (() => { const x = plate(text(a.sides[i].h), a.sides[i].h !== b.sides[i].h ? [{ t: (pl.hung.length ? pl.cell : pl.what) + 140, v: text(b.sides[i].h) }] : [], t); return { now: x.now, was: x.was, up: x.up, lit: 0, wasLit: 0, dim: 0 } })(),
    e: String(t >= (pl.hung.length ? pl.cell : pl.what) + 140 ? b.sides[i].e : a.sides[i].e),
  })) as [LineNow, LineNow]

  // the runners, and what the ones who came home leave on the paths
  const reach = pl.run.map((r) => { const x = clamp((t - r.go) / (r.arrive - r.go)); return r.from + (r.to - r.from) * (r.to === 4 ? Math.pow(x, 1.12) : x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)) })
  // (everyone leaves the field as the sides change, or when it is over)
  const left = pl.turn !== null ? 1 - span(t, pl.turn - 260, 260) : pl.fin !== null ? 1 - span(t, pl.fin, 200) : 1
  const men: ManNow[] = [
    ...pl.run.map((r, i) => {
      const [x, y] = placeOf(reach[i])
      const o = r.out && t >= r.arrive + TAG ? 1 - span(t, r.arrive + TAG, 200) : r.to === 4 && !r.out && t >= r.arrive ? 1 - span(t, r.arrive, 160) : r.from === 0 ? span(t, 0, 120) : 1
      return { key: r.key, n: r.n, x, y, o: Math.min(o, left) }
    }),
    ...p.stay.map((r) => ({ key: r.key, n: r.n, x: BASE_AT[r.base][0], y: BASE_AT[r.base][1], o: left })),
  ].filter((m) => m.o > 0)
  const cooling = 1 - span(t, pl.last + 900, 600)
  const paths = [0, 1, 2, 3].map((i) => { let f = 0; pl.run.forEach((r, j) => { if (r.to === 4 && !r.out && r.from <= i) f = Math.max(f, clamp(reach[j] - i)) }); return { off: 1 - f, o: f ? (p.hr && t < pl.last + 200 ? 1 : cooling) : 0 } })

  // the ball: out of the bat fast, slowing down, a ring where it lands
  let ball: Frame['ball'] = null
  if (p.ball && t < pl.ball + 1400) {
    const { x: bx, y: by, arc } = p.ball, k = clamp(t / pl.ball)
    const mx = (100 + bx) / 2 + (bx < 100 ? -arc : arc) * (bx === 100 ? 0.55 : 0.4), my = (168 + by) / 2 - arc * 0.3
    const u = outCubic(k * 0.94), at = (q0: number, q1: number, q2: number) => (1 - u) * (1 - u) * q0 + 2 * u * (1 - u) * q1 + u * u * q2
    ball = {
      path: `M100 168Q${mx.toFixed(1)} ${my.toFixed(1)} ${bx} ${by}`, x: at(100, mx, bx), y: at(168, my, by), r: 3.4 + 2.2 * Math.sin(Math.PI * k),
      o: (1 - span(t, pl.ball + 500, 400)) * left, trail: 0.5 * k * (1 - span(t, pl.ball + 700, 700)) * left,
      land: { x: bx, y: by, r: 4 + 9 * outCubic(span(t, pl.ball - 40, 420)), o: t > pl.ball - 40 ? 0.9 * (1 - span(t, pl.ball + 100, 520)) * left : 0 },
    }
  }
  const crosses = pl.run.filter((r) => r.out && t >= r.arrive + TAG).map((r) => ({ key: r.key, x: BASE_AT[r.to][0], y: BASE_AT[r.to][1], o: Math.min(1 - span(t, r.arrive + 1050, 400), left) })).filter((x) => x.o > 0)
  const touch = Math.max(0, ...pl.homes.map((h) => (t < h ? 0 : 1 - span(t, h + 60, 420))))
  const outs = turned ? b.outs : a.outs + pl.outs.filter((x) => t >= x).length
  const won = b.over ? plaqueOf(b) : null
  const turn = outCubic(span(t, pl.name, 280)), alone = pl.card !== null && b.last.back ? outCubic(span(t, pl.card, 320)) : 0
  return {
    inning, half, over: closed, batting: closed ? null : half, score, glow: [0, 1].map((i) => (i === bat && i === a.us ? flash : 0)) as [number, number], line,
    lamps: closed ? null : { s: p.ended ? (p.k && t < (pl.turn ?? 500) ? 2 : 0) : turned ? 0 : Math.min(2, b.strikes), b: p.ended ? (p.k && t < (pl.turn ?? 500) ? Math.min(3, a.balls) : 0) : turned ? 0 : Math.min(3, b.balls), o: Math.min(2, outs) },
    men, paths, ball, crosses, touch, whole: p.hr ? span(t, pl.last, 240) * cooling : 0, field: pl.fin !== null ? 1 - 0.72 * span(t, pl.fin, 300) : 1,
    plaque: won && pl.fin !== null && t > pl.fin + 120 ? { text: won, up: 1 - slam(span(t, pl.fin + 120, 360)) } : null,
    said: { was: a.last, now: b.last, turn, what: outCubic(span(t, pl.what, 200)), back: pl.back === null ? 0 : outCubic(span(t, pl.back, 240)), alone },
    ks: { cards: b.ks, up: b.ks.length ? 1 - slam(span(t, 120, 300)) : 0 }, card: pl.card === null ? 0 : outCubic(span(t, pl.card, 440)),
  }
}
