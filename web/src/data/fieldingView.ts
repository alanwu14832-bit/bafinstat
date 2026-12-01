/** 守備頁的球場圖和逐場失誤用的整理 (數據呈現改版 A＋B, 2026-12-02): per position, who played there and which games had an error; per game, the errors both sides made. */
import type { FieldingLine } from './types'
import type { GameSummary } from './stats'

export const FIELD_POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const
export type FieldPos = (typeof FIELD_POS)[number]
export const POS_WORD: Record<FieldPos, string> = { P: '投手', C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', LF: '左外野', CF: '中外野', RF: '右外野' }
/** a position with fewer chances than this is not compared on 守備率 */
export const POS_SMALL_TC = 20

export interface PosPlayer { name: string; tc: number; e: number; fpct: number | null }
export interface PosStat {
  pos: FieldPos; tc: number; po: number; a: number; e: number; fpct: number | null
  players: PosPlayer[]
  /** the games with an error at this position, newest first: who made it */
  errorGames: Array<{ gameId: string; e: number; players: string[] }>
}

/** `order`: the game ids oldest first, so each position's error games come newest first */
export function positionStats(lines: FieldingLine[], order: string[] = []): Record<FieldPos, PosStat> {
  const out = {} as Record<FieldPos, PosStat>
  for (const pos of FIELD_POS) out[pos] = { pos, tc: 0, po: 0, a: 0, e: 0, fpct: null, players: [], errorGames: [] }
  const byPlayer = new Map<string, PosPlayer>()
  for (const f of lines) {
    const p = out[f.pos as FieldPos]
    if (!p || !f.player) continue
    p.po += f.po; p.a += f.a; p.e += f.e
    const key = `${f.pos}\u0000${f.player}`
    let pl = byPlayer.get(key)
    if (!pl) { pl = { name: f.player, tc: 0, e: 0, fpct: null }; byPlayer.set(key, pl); p.players.push(pl) }
    pl.tc += f.po + f.a + f.e; pl.e += f.e
    if (f.e > 0) {
      let g = p.errorGames.find((x) => x.gameId === f.gameId)
      if (!g) { g = { gameId: f.gameId, e: 0, players: [] }; p.errorGames.push(g) }
      g.e += f.e; if (!g.players.includes(f.player)) g.players.push(f.player)
    }
  }
  for (const p of Object.values(out)) {
    p.tc = p.po + p.a + p.e
    p.fpct = p.tc > 0 ? (p.po + p.a) / p.tc : null
    for (const pl of p.players) pl.fpct = pl.tc > 0 ? (pl.tc - pl.e) / pl.tc : null
    p.players.sort((a, b) => b.tc - a.tc)
    if (order.length) { const at = new Map(order.map((id, i) => [id, i])); p.errorGames.sort((a, b) => (at.get(b.gameId) ?? -1) - (at.get(a.gameId) ?? -1)) }
  }
  return out
}

export interface GameErrors { id: string; date: string; opponent: string; us: number; opp: number; unearned: number; result: string }

export function gameErrors(summaries: GameSummary[], unearned: Map<string, number>): GameErrors[] {
  return summaries.map((g) => ({ id: g.game.id, date: g.game.date, opponent: g.game.opponent, us: g.errorsUs, opp: g.errorsOpp, unearned: unearned.get(g.game.id) ?? 0, result: g.result }))
}

/** 失誤比對手多的場次是不是都輸了 (a sentence only when it holds and there are at least two such games) */
export function moreErrorsNote(games: GameErrors[]): string | null {
  const more = games.filter((g) => g.us > g.opp && (g.result === 'W' || g.result === 'L' || g.result === 'T'))
  if (more.length < 2) return null
  const lost = more.filter((g) => g.result === 'L').length
  return lost === more.length ? `失誤比對手多的 ${more.length} 場都輸了。` : `失誤比對手多的 ${more.length} 場裡輸了 ${lost} 場。`
}
