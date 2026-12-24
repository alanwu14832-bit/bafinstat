/**
 * 累計得失分差 (2026-12-24): the lead the season has built, game by game. Across seasons it starts again at 0 with each one
 * (data/timeScale), as every cumulative line on the site does.
 */
import { seasonLabel, seasonOfDate } from './seasons'
import { seasonStarts, spansSeasons } from './timeScale'

export interface DiffGame { id: string; date: string; opponent: string; us: number; opp: number }
export interface DiffPoint { game: DiffGame; /** the sum after this game */ v: number; /** the first game of its season */ first: boolean; /** the last one */ last: boolean; /** the season's name where a new one starts, '' elsewhere */ season: string }

export function runningDiff(games: DiffGame[]): DiffPoint[] {
  const dates = games.map((g) => g.date), multi = spansSeasons(dates), starts = multi ? seasonStarts(dates) : dates.map(() => 0)
  let sum = 0
  return games.map((game, i) => {
    const first = starts[i] === i
    sum = (first ? 0 : sum) + game.us - game.opp
    return { game, v: sum, first, last: i === games.length - 1 || starts[i + 1] === i + 1, season: multi && first ? seasonLabel(seasonOfDate(game.date)) : '' }
  })
}

/** Where the points stand across the card, in games: a little room before the first (the line starts from 0 there) and after the last. */
export const BEFORE = 0.27, AFTER = 0.58
export const across = (i: number, n: number) => (i + BEFORE) / (n - 1 + BEFORE + AFTER)

/** the plot of a phone, px: what the two rules below are worked out for (a wider card only gets more air) */
const WIDTH = 326, HEIGHT = 96
/** half the width of a figure as it is written (the last one larger) */
export const halfOf = (text: string, last = false) => (text.length * (last ? 13.5 : 8.2)) / 2

/**
 * How far a point's figure leans off the line, px: left where the line climbs away from the point to the right, right where it came
 * down to it from the left, 0 where it stands clear (a peak; a valley's figure hangs under the point). Where a season ended it stands
 * wholly to the left: the next season's divider is right behind the point.
 */
export function leans(pts: DiffPoint[], texts: string[]): number[] {
  const n = pts.length, hi = Math.max(0, ...pts.map((p) => p.v)), range = Math.max(1, hi - Math.min(0, ...pts.map((p) => p.v)))
  const step = WIDTH / (n - 1 + BEFORE + AFTER), climbs = (from: DiffPoint, to?: DiffPoint) => !!to && ((to.v - from.v) / range) * HEIGHT > 0.45 * step
  return pts.map((p, i) => {
    if (i === n - 1) return 0
    if (p.last) return -halfOf(texts[i])
    const next = climbs(p, pts[i + 1]), before = !p.first && climbs(p, pts[i - 1])
    return next === before ? 0 : (next ? -1 : 1) * halfOf(texts[i])
  })
}

/**
 * Which points say their figure and their date: the last of all, then as many of the others as stand clear of each other, worked out
 * for the plot of a phone. Across seasons only where each of them ended is worth a figure: what is said stands apart then, and means
 * something. `texts` are the figures as written, `lean` how far each stands off its point.
 */
export function saidPoints(pts: DiffPoint[], texts: string[], lean: number[] = [], width = WIDTH): Set<number> {
  const n = pts.length, said = new Set<number>(), multi = pts.some((p) => p.season)
  let left = Infinity
  for (let i = n - 1; i >= 0; i--) {
    if (multi && !pts[i].last) continue
    // (a date takes 34 px and stands right under its point)
    const last = i === n - 1, half = halfOf(texts[i], last), off = lean[i] ?? 0
    const room = Math.max(17, half), x = Math.max(room, Math.min(across(i, n) * width, width - room)), from = Math.min(x - 17, x + off - half), to = Math.max(x + 17, x + off + half)
    if (to + 5 <= left || last) { said.add(i); left = from }
  }
  return said
}

/** how wide a season's name is as written, px (「2026 年」, 「2025–26」) */
export const nameWidth = (season: string) => Math.ceil([...season].reduce((a, c) => a + (c < '\u2e80' ? 7.2 : 14), 0))
/**
 * The seasons whose name has room over their part of the line, the newest first; the others keep their divider. The newest is always
 * named: with a game or two in it, its name ends at the card's edge.
 */
export function namedSeasons(pts: DiffPoint[], width = WIDTH): Set<number> {
  const n = pts.length, named = new Set<number>()
  let left = width + 10
  for (let i = n - 1; i >= 0; i--) {
    if (!pts[i].season) continue
    const wide = nameWidth(pts[i].season), from = Math.min(across(i - 0.5, n) * width + 6, width - wide)
    if (from + wide + 10 <= left) { named.add(i); left = from }
  }
  return named
}
