/**
 * 球速 (km/h), one per pitch: `speeds[k]` goes with `pitches[k]` (null = not measured). Stored only when at least one
 * pitch has a speed, and always as long as `pitches` (padded with null, cut to length).
 */
import { pitchesByPitcher, type PriorPitch } from './types'

export const SPEED_MIN = 40
export const SPEED_MAX = 170
/** A typed speed as stored: a whole number in range, else null. */
export const speedOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= SPEED_MIN && v <= SPEED_MAX ? Math.round(v) : null)
/** The speeds lined up with `count` pitches, or undefined when none is known (so the row leaves them out). */
export function alignSpeeds(speeds: ReadonlyArray<number | null | undefined> | undefined, count: number): Array<number | null> | undefined {
  if (!speeds?.length) return undefined
  const out = Array.from({ length: count }, (_, k) => speedOf(speeds[k] ?? null))
  return out.some((v) => v !== null) ? out : undefined
}
/** 「132,,128」 (修改資料): the speeds of a plate appearance as text, in pitch order, blanks for the ones not measured. */
export const speedsText = (speeds: ReadonlyArray<number | null> | undefined) => (speeds?.some((v) => v !== null) ? speeds.map((v) => (v === null ? '' : String(v))).join(',') : '')
/**
 * The text back to speeds. A comma (，、 too) closes a pitch, so 「132,,128」 is 132, not measured, 128 and 「132, 128, 125」
 * is three speeds (the space after a comma is not a pitch of its own); numbers only separated by spaces
 * (「132 128」) are still read one each. An empty field is "not measured"; anything that is not a number is too.
 */
export const parseSpeedsText = (text: string, count: number) =>
  alignSpeeds(text.split(/[,，、]/).flatMap((field) => { const parts = field.trim().split(/\s+/).filter(Boolean); return parts.length ? parts.map(Number) : [null] }), count)

/** 「135 公里」 */
export const kmhText = (v: number) => `${v} 公里`

export interface SpeedLine { /** measured pitches */ n: number; max: number; avg: number }
export interface SpeedSummary extends SpeedLine {
  /** every pitch thrown in these rows, measured or not */
  pitches: number
  /** the game of the fastest pitch (its first time) */
  maxGameId: string
  /** in the order of the rows (the games' order), only games with a measured pitch */
  byGame: Array<SpeedLine & { gameId: string }>
  /** by the game's inning, low to high */
  byInning: Array<SpeedLine & { inning: number }>
}
type SpeedRow = { gameId: string; inning: number; pitches: string[]; speeds?: Array<number | null> }
/** The pitches `name` threw himself: after a pitching change in the middle of a count the row carries both men's
 *  (PitchingPA.priorPitchers), and the one who left threw part of a plate appearance another man finished. */
export function pitchesOf(rows: ReadonlyArray<SpeedRow & { pitcher: string; priorPitchers?: PriorPitch[] }>, name: string): SpeedRow[] {
  return rows.flatMap((r) => {
    let from = 0
    return pitchesByPitcher(r).flatMap((part) => {
      const at = from
      from += part.pitches.length
      return part.pitcher === name ? [{ gameId: r.gameId, inning: r.inning, pitches: part.pitches, ...(r.speeds ? { speeds: r.speeds.slice(at, from) } : {}) }] : []
    })
  })
}
const line = (vs: number[]): SpeedLine => ({ n: vs.length, max: Math.max(...vs), avg: Math.round((vs.reduce((a, v) => a + v, 0) / vs.length) * 10) / 10 })

/**
 * 球速 of a pitcher's plate appearances: the fastest, the average of every measured pitch (no pitch types are recorded,
 * so fastballs and breaking balls go in together), per game and per inning. Null when no pitch was measured.
 */
export function speedSummary(rows: ReadonlyArray<SpeedRow>): SpeedSummary | null {
  const all: number[] = [], games = new Map<string, number[]>(), innings = new Map<number, number[]>()
  let pitches = 0, maxGameId = '', max = -1
  for (const r of rows) {
    pitches += r.pitches.length
    for (const v of alignSpeeds(r.speeds, r.pitches.length) ?? []) {
      if (v === null) continue
      all.push(v)
      if (v > max) { max = v; maxGameId = r.gameId }
      if (!games.has(r.gameId)) games.set(r.gameId, [])
      games.get(r.gameId)!.push(v)
      if (!innings.has(r.inning)) innings.set(r.inning, [])
      innings.get(r.inning)!.push(v)
    }
  }
  if (!all.length) return null
  return {
    ...line(all), pitches, maxGameId,
    byGame: [...games].map(([gameId, vs]) => ({ gameId, ...line(vs) })),
    byInning: [...innings].sort((a, b) => a[0] - b[0]).map(([inning, vs]) => ({ inning, ...line(vs) })),
  }
}

/** How a speed stands out: 135 and up 'fast' (red), 125–134 'quick' (yellow), anything slower plain. */
export type SpeedTone = 'fast' | 'quick' | null
export const speedTone = (v: number | null | undefined): SpeedTone => (typeof v !== 'number' ? null : v >= 135 ? 'fast' : v >= 125 ? 'quick' : null)
/** Text classes for a speed on the page (theme colours for small words: 黃 for 125–134, 紅 for 135+). */
export const SPEED_TEXT: Record<'fast' | 'quick', string> = { fast: 'text-critical-text font-semibold', quick: 'text-warning-text font-semibold' }
export const speedClass = (v: number | null | undefined): string => { const t = speedTone(v); return t ? SPEED_TEXT[t] : '' }
/** The fastest and the latest measured speed of some plate appearances (the last one's pitches last). */
export function speedFacts(rows: ReadonlyArray<{ pitches: string[]; speeds?: Array<number | null> }>): { max: number | null; last: number | null } {
  let max: number | null = null, last: number | null = null
  for (const r of rows) for (const v of alignSpeeds(r.speeds, r.pitches.length) ?? []) if (v !== null) { last = v; if (max === null || v > max) max = v }
  return { max, last }
}
