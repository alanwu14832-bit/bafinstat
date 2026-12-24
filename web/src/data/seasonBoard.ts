/**
 * 整季計分牌 (2026-12-24, the art direction): the season as one line score — a column a game, the newest on the right, everything
 * before them summed into one column (更早 N 場), and the total at the end. The sums count finished games only, as the record over
 * them does: a game being recorded keeps its column with the score so far and is in no sum.
 */
import { finishedSummaries, type GameSummary } from './stats'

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
