/** 守備頁的整理 (數據呈現改版 A＋B, 2026-12-02; 美術更新, 2026-12-24): who stood where the longest, what each position made of its chances, who caught, and our errors game by game. */
import type { FieldingLine, PitchingPA, StatParams } from './types'
import { teamPitching, type GameSummary, type SummaryResult } from './stats'
import { opponentLabel } from './intrasquad'

export const FIELD_POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const
export type FieldPos = (typeof FIELD_POS)[number]
export const POS_WORD: Record<FieldPos, string> = { P: '投手', C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', LF: '左外野', CF: '中外野', RF: '右外野' }
/** a position with fewer chances than this is not compared on 守備率 */
export const POS_SMALL_TC = 20
/** a catcher with fewer steals tried on him than this has no 阻殺率 to speak of yet */
export const CS_SMALL_TRIES = 5

/** the innings of a line as outs (8.1 = 25): thirds are added up whole */
const outsOf = (f: FieldingLine) => Math.round((f.innings ?? 0) * 3)

export interface PosPlayer { name: string; outs: number; games: number; tc: number; e: number; fpct: number | null }
export interface PosStat {
  pos: FieldPos; tc: number; po: number; a: number; e: number; fpct: number | null
  /** everyone who stood there, the most chances first */
  players: PosPlayer[]
  /** the games with an error at this position, newest first: who made it (`n` times) */
  errorGames: Array<{ gameId: string; e: number; by: Array<{ name: string; n: number }> }>
}

/** `order`: the game ids oldest first, so each position's error games come newest first */
export function positionStats(lines: FieldingLine[], order: string[] = []): Record<FieldPos, PosStat> {
  const out = {} as Record<FieldPos, PosStat>
  for (const pos of FIELD_POS) out[pos] = { pos, tc: 0, po: 0, a: 0, e: 0, fpct: null, players: [], errorGames: [] }
  const byPlayer = new Map<string, PosPlayer>()
  const seen = new Set<string>()
  for (const f of lines) {
    const p = out[f.pos as FieldPos]
    if (!p || !f.player) continue
    p.po += f.po; p.a += f.a; p.e += f.e
    const key = `${f.pos}\u0000${f.player}`
    let pl = byPlayer.get(key)
    if (!pl) { pl = { name: f.player, outs: 0, games: 0, tc: 0, e: 0, fpct: null }; byPlayer.set(key, pl); p.players.push(pl) }
    // (a man who left the position and came back has two lines of one game)
    if (!seen.has(`${key}\u0000${f.gameId}`)) { seen.add(`${key}\u0000${f.gameId}`); pl.games++ }
    pl.outs += outsOf(f); pl.tc += f.po + f.a + f.e; pl.e += f.e
    if (f.e > 0) {
      let g = p.errorGames.find((x) => x.gameId === f.gameId)
      if (!g) { g = { gameId: f.gameId, e: 0, by: [] }; p.errorGames.push(g) }
      g.e += f.e
      const his = g.by.find((x) => x.name === f.player)
      if (his) his.n += f.e; else g.by.push({ name: f.player, n: f.e })
    }
  }
  const at = new Map(order.map((id, i) => [id, i]))
  for (const p of Object.values(out)) {
    p.tc = p.po + p.a + p.e
    p.fpct = p.tc > 0 ? (p.po + p.a) / p.tc : null
    for (const pl of p.players) pl.fpct = pl.tc > 0 ? (pl.tc - pl.e) / pl.tc : null
    p.players.sort((a, b) => b.tc - a.tc || b.outs - a.outs)
    if (order.length) p.errorGames.sort((a, b) => (at.get(b.gameId) ?? -1) - (at.get(a.gameId) ?? -1))
  }
  return out
}

/** 守最多局的人: the man of each position is the one with the most innings there; level, the one with more games there, then with more
 *  chances. A position nobody has played is null. */
export function mostAt(stats: Record<FieldPos, PosStat>): Record<FieldPos, PosPlayer | null> {
  const out = {} as Record<FieldPos, PosPlayer | null>
  for (const pos of FIELD_POS) out[pos] = [...stats[pos].players].sort((a, b) => b.outs - a.outs || b.games - a.games || b.tc - a.tc)[0] ?? null
  return out
}

export interface CatcherLine { name: string; outs: number; sb: number; cs: number; pb: number; /** the steals tried on him */ tries: number; csPct: number | null }
/** 捕手: what each of them did behind the plate (his innings at other positions are not in it), the most innings first. */
export function catcherLines(lines: FieldingLine[]): CatcherLine[] {
  const by = new Map<string, CatcherLine>()
  for (const f of lines) {
    if (f.pos !== 'C' || !f.player) continue
    const c = by.get(f.player) ?? { name: f.player, outs: 0, sb: 0, cs: 0, pb: 0, tries: 0, csPct: null }
    c.outs += outsOf(f); c.sb += f.sb; c.cs += f.cs; c.pb += f.pb
    by.set(f.player, c)
  }
  for (const c of by.values()) { c.tries = c.sb + c.cs; c.csPct = c.tries > 0 ? c.cs / c.tries : null }
  return [...by.values()].sort((a, b) => b.outs - a.outs || b.tries - a.tries)
}

/** 非自責分 of each game: the runs our pitchers gave up that errors and passed balls let in. */
export function unearnedRuns(pitching: PitchingPA[], params: StatParams): Map<string, number> {
  const rows = new Map<string, PitchingPA[]>()
  for (const p of pitching) { const a = rows.get(p.gameId); if (a) a.push(p); else rows.set(p.gameId, [p]) }
  return new Map([...rows].map(([id, list]) => { const t = teamPitching(list, params); return [id, Math.max(0, t.r - t.er)] as const }))
}

export interface GameErrors { id: string; date: string; opponent: string; us: number; /** null: not said (some positions only: no run can be put down to one of them) */ unearned: number | null; result: SummaryResult }

/** Our errors of each game (a 隊內賽 the filter counts is there once a side). `at`: only the errors on these lines (a 守位 filter). */
export function gameErrors(summaries: GameSummary[], unearned: Map<string, number> | null, at?: FieldingLine[]): GameErrors[] {
  const mine = new Map<string, number>()
  for (const f of at ?? []) mine.set(f.gameId, (mine.get(f.gameId) ?? 0) + f.e)
  return summaries.map((g) => ({
    id: g.game.id, date: g.game.date, opponent: opponentLabel(g.game), result: g.result,
    us: at ? mine.get(g.game.id) ?? 0 : g.errorsUs,
    unearned: unearned ? unearned.get(g.game.id) ?? 0 : null,
  }))
}
