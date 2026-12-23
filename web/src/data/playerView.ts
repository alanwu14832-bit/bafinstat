/** 球員頁「每一場的每一個打席」(數據呈現改版 C, 2026-12-02): each plate appearance a small square, a game a column. */
import { HIT_BASE_COUNT, isPA, type BattingPA } from './types'

export type PaKind = 'hit' | 'reach' | 'out'
export interface PaCell { kind: PaKind; label: string; inning: number; result: string; rbi: number; pitches: number }

const HIT_LABEL: Record<string, string> = { 一安: '安', 內安: '安', 二安: '二', 場地二安: '二', 三安: '三', 全壘打: '全' }
const REACH_LABEL: Record<string, string> = { 保送: '保', 故四: '保', 觸身: '觸', 失誤: '失', 野選: '選', 妨礙: '妨' }
const OUT_LABEL: Record<string, string> = { 三振: '振', 犧飛: '飛', 犧觸: '犧', 犧牲: '犧', 雙殺: '殺' }

export function paCell(p: BattingPA): PaCell {
  const base = { inning: p.inning, result: p.result, rbi: p.rbi, pitches: (p.pitches ?? []).length }
  if (p.result in HIT_BASE_COUNT) return { ...base, kind: 'hit', label: HIT_LABEL[p.result] ?? '安' }
  if (p.result in REACH_LABEL) return { ...base, kind: 'reach', label: REACH_LABEL[p.result] }
  return { ...base, kind: 'out', label: OUT_LABEL[p.result] ?? '' }
}

/** a batter's plate appearances by game, in the order the rows were recorded */
export function playerGamePAs(rows: BattingPA[], name: string): Map<string, PaCell[]> {
  const out = new Map<string, PaCell[]>()
  for (const p of rows) {
    if (p.batter !== name || !isPA(p)) continue
    const list = out.get(p.gameId) ?? []
    list.push(paCell(p)); out.set(p.gameId, list)
  }
  return out
}

/** at-bats among a game's plate appearances (失誤 and 野選 are at-bats too: 1-for-3, not 1-for-1) */
export const paAtBats = (cells: PaCell[]): number => cells.filter((c) => c.kind === 'hit' || (c.kind === 'out' && c.label !== '飛' && c.label !== '犧') || c.label === '失' || c.label === '選').length

/** 「3 打數 2 安・1 全壘打・3 打點・1 保送・1 觸身」 */
export function paSummary(cells: PaCell[]): string {
  const ab = paAtBats(cells)
  const h = cells.filter((c) => c.kind === 'hit').length
  const hr = cells.filter((c) => c.result === '全壘打').length
  const rbi = cells.reduce((a, c) => a + c.rbi, 0)
  const bb = cells.filter((c) => c.label === '保').length
  const hbp = cells.filter((c) => c.label === '觸').length
  return [`${ab} 打數 ${h} 安`, hr ? `${hr} 全壘打` : '', rbi ? `${rbi} 打點` : '', bb ? `${bb} 保送` : '', hbp ? `${hbp} 觸身` : ''].filter(Boolean).join('・')
}
