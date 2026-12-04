/**
 * 怎麼上壘的 (打擊, 2026-12-04, the user's pick): how our batters got on — 安打, 保送／觸身, and the times the other side's
 * error put them on (ROE, 失誤上壘). 上壘率 (OBP) leaves ROE out by the rules; `obpWithErrors` puts it back over the same
 * denominator. `giftRuns` are the runs we scored that the rules (9.16) make unearned for the other side: each game's
 * errorless half-innings played on our batting rows (data/intrasquad unearnedRunsScored, record/earned).
 */
import type { BattingLine } from './stats'
import type { BattingPA } from './types'
import { unearnedRunsScored } from './intrasquad'

export interface ReachSummary {
  pa: number; hits: number; walks: number; roe: number; times: number
  obp: number | null; obpWithErrors: number | null
  giftRuns: number
  /** batters who reached on an error, most first */
  byBatter: Array<{ name: string; roe: number }>
}

export function reachSummary(team: BattingLine, batters: Array<{ name: string; roe: number }>, rows: BattingPA[]): ReachSummary {
  const walks = team.bb + team.hbp
  const times = team.h + walks + team.roe
  const den = team.ab + team.bb + team.hbp + team.sf
  const games = new Map<string, BattingPA[]>()
  for (const r of rows) { const a = games.get(r.gameId); if (a) a.push(r); else games.set(r.gameId, [r]) }
  let giftRuns = 0
  for (const list of games.values()) giftRuns += unearnedRunsScored(list)
  return {
    pa: team.pa, hits: team.h, walks, roe: team.roe, times,
    obp: den ? (team.h + walks) / den : null, obpWithErrors: den ? times / den : null,
    giftRuns,
    byBatter: batters.filter((b) => b.roe > 0).map((b) => ({ name: b.name, roe: b.roe })).sort((a, b) => b.roe - a.roe || a.name.localeCompare(b.name, 'zh-Hant')),
  }
}
