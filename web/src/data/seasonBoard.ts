/**
 * 整季計分牌 (2026-12-24, the art direction): the season as one line score — a column a game, the newest on the right, everything
 * before them summed into one column (更早 N 場), and the total at the end. The sums count finished games only, as the record over
 * them does: a game being recorded keeps its column with the score so far and is in no sum.
 */
import { isIntra } from './intrasquad'
import { playedGames } from './filters'
import { scheduledGames } from './schedule'
import { finishedSummaries, resultText, summarizeGame, type GameSummary } from './stats'
import type { Dataset, Filters, Game } from './types'

/** What a group of games adds up to. */
export interface Tally { games: number; w: number; l: number; t: number; us: number; opp: number }
export function tally(summaries: GameSummary[]): Tally {
  const done = finishedSummaries(summaries), of = (r: GameSummary['result']) => done.filter((s) => s.result === r).length
  return { games: done.length, w: of('W'), l: of('L'), t: of('T'), us: done.reduce((a, s) => a + s.runsUs, 0), opp: done.reduce((a, s) => a + s.runsOpp, 0) }
}
/** 「7–1」, 「7–1–1」 with a tie */
export const recordText = (r: Pick<Tally, 'w' | 'l' | 't'>) => [r.w, r.l, ...(r.t ? [r.t] : [])].join('–')
/** 「7 勝 1 敗 1 和」 */
export const recordWords = (r: Pick<Tally, 'w' | 'l' | 't'>) => `${r.w} 勝 ${r.l} 敗${r.t ? ` ${r.t} 和` : ''}`

/** The columns: the newest `room` games, and the ones before them together. One game more than that has its own column too: a
 *  「更早 1 場」 would take the same room and say less. `summaries` come oldest first. */
export function seasonColumns(summaries: GameSummary[], room = 7): { earlier: Tally | null; games: GameSummary[]; total: Tally } {
  const cut = summaries.length > room + 1 ? summaries.length - room : 0
  const earlier = tally(summaries.slice(0, cut))
  return { earlier: earlier.games ? earlier : null, games: summaries.slice(cut), total: tally(summaries) }
}

/**
 * The next game on the schedule, from `today` on: the board's empty place. The page's filters hold for it as for the games beside it
 * (data/filters `filterGames`): a board of the games against one team, or of last season, does not end with somebody else's date. A
 * game still to be played has no result, so a 勝敗 filter leaves none; a 隊內賽 is never on the board.
 */
export function nextGame(games: Game[], f: Filters, today: string): Game | undefined {
  if (f.result.length) return undefined
  const one = (picked: string[], v: string) => !picked.length || picked.includes(v)
  return scheduledGames(games).find((g) => g.date >= today && !isIntra(g) && one(f.tournament, g.tournament) && one(f.opponent, g.opponent)
    && (!f.from || g.date >= f.from) && (!f.to || g.date <= f.to) && (f.homeAway === 'all' || g.homeAway === f.homeAway))
}

/** How the last game against the team of a coming one ended: 「上次 3:9 敗」. */
export function lastMeeting(ds: Dataset, next: Game): string {
  const before = playedGames(ds).filter((g) => !isIntra(g) && g.opponent.trim() === next.opponent.trim() && g.date <= next.date)
  const last = finishedSummaries(before.map((g) => summarizeGame(ds, g))).pop()
  return last ? `上次 ${last.runsUs}:${last.runsOpp} ${resultText(last.result)}` : '還沒交手過'
}

export interface InningTotal { inning: number; us: number; opp: number; /** games that got that far */ games: number }
/**
 * 各局得分合計: every finished game together, inning by inning: the team's regulation innings and any extra one that was played.
 * A game counts for an inning either side batted in (a line score is as long as the game was to be, not as it was).
 */
export function inningTotals(summaries: GameSummary[], regulation: number): InningTotal[] {
  const done = finishedSummaries(summaries), far = (s: GameSummary) => Math.max(s.playedUs ?? s.lineUs.length, s.playedOpp ?? s.lineOpp.length)
  const n = Math.max(regulation, ...done.map(far))
  return Array.from({ length: n }, (_, i) => ({
    inning: i + 1, games: done.filter((s) => far(s) > i).length,
    us: done.reduce((a, s) => a + (s.lineUs[i] ?? 0), 0), opp: done.reduce((a, s) => a + (s.lineOpp[i] ?? 0), 0),
  }))
}
