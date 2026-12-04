/**
 * 長時間軸 (2026-12-04, the user's pick 「A, B」 after a 150-game simulation): what the site does once the games it shows
 * cover more than one season. A: the filter starts on the season the latest played game is in (useSeasonDefault).
 * B: a chart over several seasons changes how it draws time — a column a month instead of a game, a 10-game window
 * instead of 5 on the trend lines, cumulative lines that start again each season, a segment a season instead of a game,
 * and a divider with the season's name where each season starts.
 */
import { seasonLabel, seasonOfDate, seasonRange, SEASON_START } from './seasons'
import { shortDate } from '../lib/fmt'

/** The seasons a list of dates covers, oldest first (blank dates left out). */
export function seasonsOf(dates: string[], start = SEASON_START): number[] {
  return [...new Set(dates.map((d) => seasonOfDate(d, start)).filter((s) => s > 0))].sort((a, b) => a - b)
}

/** True when the dates cover two seasons or more. */
export const spansSeasons = (dates: string[], start = SEASON_START): boolean => seasonsOf(dates, start).length >= 2

/** A point's x label: 'mm/dd' within one season, 'yyyy/mm/dd' across seasons (so the year says which one). */
export const pointDate = (iso: string, multi: boolean): string => (multi && iso.length >= 10 ? `${iso.slice(0, 4)}/${shortDate(iso)}` : shortDate(iso))

/** The trend lines' window: 5 games within a season, 10 across seasons (a 5-game line over 100+ games is a saw). */
export const trendWindow = (multi: boolean): number => (multi ? 10 : 5)

export interface SeasonBreak { x: string; label: string }
/** Where each season after the first starts: the first point's x label and the season's name, for a divider line. */
export function seasonBreaks(points: Array<{ date: string; name: string }>, start = SEASON_START): SeasonBreak[] {
  const out: SeasonBreak[] = []
  let prev = 0
  for (const p of points) {
    const s = seasonOfDate(p.date, start)
    if (s && prev && s !== prev) out.push({ x: p.name, label: seasonLabel(s, start) })
    if (s) prev = s
  }
  return out
}

/** For each index, the first index of its season in the list (a cumulative line starts again there). */
export function seasonStarts(dates: string[], start = SEASON_START): number[] {
  let first = 0, prev = 0
  return dates.map((d, i) => {
    const s = seasonOfDate(d, start)
    if (i === 0 || (s && s !== prev)) first = i
    if (s) prev = s
    return first
  })
}

export interface MonthBucket<T> {
  /** 'yyyy-mm' */
  key: string
  month: number
  /** the season's name on the first month of each season (a divider goes before it), else '' */
  seasonStart: string
  from: string
  to: string
  items: T[]
}
/** Items (in date order) grouped by calendar month, in the order they come. */
export function byMonth<T>(items: T[], dateOf: (t: T) => string, start = SEASON_START): Array<MonthBucket<T>> {
  const out: Array<MonthBucket<T>> = []
  let prevSeason = 0
  for (const t of items) {
    const d = dateOf(t)
    const key = d.slice(0, 7)
    const last = out[out.length - 1]
    if (last && last.key === key) { last.items.push(t); continue }
    const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7))
    const s = seasonOfDate(d, start)
    const pad = (n: number) => String(n).padStart(2, '0')
    const end = new Date(Date.UTC(y, m, 0)).getUTCDate()
    out.push({ key, month: m, seasonStart: s && s !== prevSeason ? seasonLabel(s, start) : '', from: `${key}-01`, to: `${y}-${pad(m)}-${pad(end)}`, items: [t] })
    if (s) prevSeason = s
  }
  return out
}

export interface SeasonBucket<T> { season: number; label: string; from: string; to: string; items: T[] }
/** Items grouped by season, oldest first. */
export function bySeason<T>(items: T[], dateOf: (t: T) => string, start = SEASON_START): Array<SeasonBucket<T>> {
  const map = new Map<number, T[]>()
  for (const t of items) { const s = seasonOfDate(dateOf(t), start); map.set(s, [...(map.get(s) ?? []), t]) }
  return [...map].sort((a, b) => a[0] - b[0]).map(([season, list]) => ({ season, label: seasonLabel(season, start), ...(season ? seasonRange(season, start) : { from: '', to: '' }), items: list }))
}
