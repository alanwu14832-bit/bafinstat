/**
 * 賽前近況 (2026-12-01, the user's ask: a page for the coaches before a game). For one game — by default the next one on
 * the schedule — what earlier games against that opponent say (record, their pitchers and how we hit them, their
 * batters and where they hit the ball, their last batting order), how our batters have been doing lately against the
 * whole season and against left- and right-handed pitchers, and which of our pitchers may pitch that day (投手休息表's
 * rules). Only games really played count (a scheduled or cancelled game has no rows); 隊內賽 never do.
 * Everything is read from data the site already keeps: no pitch types or locations are recorded, and an opponent's
 * names are there only where a recorder typed them, so small samples are said to be small instead of read into.
 */
import { lastOppLineup } from './opponents'
import { isIntra } from './intrasquad'
import { playedGames } from './filters'
import { asBattingPA } from './splits'
import { lineFor, summarizeGame, type BattingLine, type GameSummary } from './stats'
import { dirWord } from './broadcast'
import { restBoard } from './pitchRest'
import { seasonOfDate } from './seasons'
import { isPA, oppBatterName, type BattingPA, type Dataset, type Game, type OppHand } from './types'

/** fewer plate appearances than this: a line is shown but called 樣本小 */
export const PREGAME_SMALL = 5
/** how many of our last games make up 近況 */
export const RECENT_GAMES = 5
/** the counts a coach can pick for 近況 */
export const RECENT_CHOICES = [3, 5, 10] as const

export interface Meetings {
  /** played games against this opponent, newest first */
  games: GameSummary[]
  w: number; l: number; t: number
  runsUs: number; runsOpp: number
}
export interface OppPitcherScout {
  name: string
  hand?: OppHand
  /** games we faced him in */
  games: number
  /** our batting against him */
  line: BattingLine
  small: boolean
}
export interface OppBatterScout {
  name: string
  /** his plate appearances against us (as a batting line: 打數、安打、保送、三振…) */
  line: BattingLine
  /** where his batted balls went, most first: 「左外野 3」 */
  spray: Array<{ where: string; n: number }>
  /** his batting-order slot in the last game against us that has him */
  lastOrder?: number
  small: boolean
}
export interface FormRow {
  name: string
  recent: BattingLine
  season: BattingLine
  /** OPS in the last games against the season's: hot = 0.150 or more above, cold = 0.150 or more below (with enough plate appearances) */
  trend: 'hot' | 'cold' | null
  vsL: BattingLine
  vsR: BattingLine
}
export interface PregameReport {
  game: Game
  meetings: Meetings
  oppPitchers: OppPitcherScout[]
  oppBatters: OppBatterScout[]
  lastLineup: ReturnType<typeof lastOppLineup>
  /** our batters with a plate appearance in the last `recent` games (by recent plate appearances) */
  form: FormRow[]
  /** the games 近況 is over, oldest first */
  recentGames: Game[]
  rest: ReturnType<typeof restBoard>
}

const same = (a: string, b: string) => a.trim() === b.trim()
const played = (ds: Dataset) => playedGames(ds).filter((g) => !isIntra(g))

/** The game a coach most likely wants: the first scheduled one from today on, else the latest scheduled one. */
export function defaultPregameGame(ds: Dataset, today: string): Game | undefined {
  const scheduled = ds.games.filter((g) => g.status === 'scheduled' && !isIntra(g)).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id.localeCompare(b.id))
  return scheduled.find((g) => g.date >= today) ?? scheduled[scheduled.length - 1]
}

/** Games a coach can pick: every scheduled game, then the played ones (newest first) to look back at. */
export function pregameChoices(ds: Dataset): Game[] {
  const scheduled = ds.games.filter((g) => g.status === 'scheduled' && !isIntra(g)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  return [...scheduled, ...played(ds).reverse()]
}

export function pregameReport(ds: Dataset, game: Game, recent: number = RECENT_GAMES): PregameReport {
  // only what happened before this game counts (looking back at a played game shows what was known then)
  const before = played(ds).filter((g) => g.id !== game.id && (g.date < game.date || (g.date === game.date && (g.time ?? '') < (game.time ?? '') && !!game.time)))
  const beforeIds = new Set(before.map((g) => g.id))
  const vs = before.filter((g) => same(g.opponent, game.opponent)).reverse()
  const scoped: Dataset = { ...ds, games: ds.games.filter((g) => beforeIds.has(g.id)) }

  const summaries = vs.map((g) => summarizeGame(ds, g, new Set()))
  const meetings: Meetings = {
    games: summaries,
    w: summaries.filter((s) => s.result === 'W').length, l: summaries.filter((s) => s.result === 'L').length, t: summaries.filter((s) => s.result === 'T').length,
    runsUs: summaries.reduce((a, s) => a + s.runsUs, 0), runsOpp: summaries.reduce((a, s) => a + s.runsOpp, 0),
  }

  // their pitchers: our plate appearances against each (the name the recorder typed), newest hand kept
  const byPitcher = new Map<string, { hand?: OppHand; rows: BattingPA[] }>()
  for (const g of vs) for (const p of ds.batting) {
    if (p.gameId !== g.id || !p.oppPitcher?.trim()) continue
    const name = p.oppPitcher.trim()
    const e = byPitcher.get(name) ?? { rows: [] }
    if (!e.hand && p.oppHand) e.hand = p.oppHand
    e.rows.push(p)
    byPitcher.set(name, e)
  }
  const oppPitchers: OppPitcherScout[] = [...byPitcher].map(([name, e]) => {
    const line = lineFor(name, e.rows, ds.roster)
    return { name, ...(e.hand ? { hand: e.hand } : {}), games: new Set(e.rows.map((r) => r.gameId)).size, line, small: line.pa < PREGAME_SMALL }
  }).sort((a, b) => b.line.pa - a.line.pa || a.name.localeCompare(b.name))

  // their batters: our pitching rows that name him
  const byBatter = new Map<string, { rows: BattingPA[]; lastOrder?: number; lastDate: string }>()
  for (const g of vs) for (const p of ds.pitching) {
    if (p.gameId !== g.id || !isPA(p)) continue
    const name = oppBatterName(p.oppBatter)
    if (!name) continue
    const e = byBatter.get(name) ?? { rows: [], lastDate: '' }
    e.rows.push({ ...asBattingPA(p), batter: name })
    // vs is newest first: the first game seen is his last one against us
    if (!e.lastDate) e.lastDate = g.date
    if (e.lastDate === g.date && e.lastOrder === undefined && p.oppOrder) e.lastOrder = p.oppOrder
    byBatter.set(name, e)
  }
  const oppBatters: OppBatterScout[] = [...byBatter].map(([name, e]) => {
    const line = lineFor(name, e.rows, [])
    const counts = new Map<string, number>()
    for (const r of e.rows) { const w = dirWord(r.loc); if (w) counts.set(w, (counts.get(w) ?? 0) + 1) }
    const spray = [...counts].map(([where, n]) => ({ where, n })).sort((a, b) => b.n - a.n || a.where.localeCompare(b.where))
    return { name, line, spray, ...(e.lastOrder ? { lastOrder: e.lastOrder } : {}), small: line.pa < PREGAME_SMALL }
  }).sort((a, b) => (a.lastOrder ?? 99) - (b.lastOrder ?? 99) || b.line.pa - a.line.pa || a.name.localeCompare(b.name))

  // our batters: the last `recent` games before this one against the season so far
  const season = seasonOfDate(game.date)
  const seasonGames = before.filter((g) => seasonOfDate(g.date) === season)
  const recentGames = before.slice(-Math.max(1, recent))
  const recentIds = new Set(recentGames.map((g) => g.id)), seasonIds = new Set(seasonGames.map((g) => g.id))
  const names = [...new Set(ds.batting.filter((p) => recentIds.has(p.gameId) && p.batter).map((p) => p.batter))]
  const form: FormRow[] = names.map((name) => {
    const mine = ds.batting.filter((p) => p.batter === name)
    const recent = lineFor(name, mine.filter((p) => recentIds.has(p.gameId)), ds.roster)
    const seasonRows = mine.filter((p) => seasonIds.has(p.gameId))
    const seasonLine = lineFor(name, seasonRows, ds.roster)
    const diff: number = recent.ops !== null && seasonLine.ops !== null && recent.pa >= PREGAME_SMALL * 2 ? recent.ops - seasonLine.ops : 0
    return {
      name, recent, season: seasonLine, trend: (diff >= 0.15 ? 'hot' : diff <= -0.15 ? 'cold' : null) as FormRow['trend'],
      vsL: lineFor(name, seasonRows.filter((p) => p.oppHand === 'L'), ds.roster), vsR: lineFor(name, seasonRows.filter((p) => p.oppHand === 'R'), ds.roster),
    }
  }).sort((a, b) => b.recent.pa - a.recent.pa || a.name.localeCompare(b.name))

  return {
    game, meetings, oppPitchers, oppBatters,
    lastLineup: lastOppLineup(scoped, game.opponent),
    form, recentGames,
    // pitchers on the game's day, from the games before it
    rest: restBoard(scoped, game.date),
  }
}
