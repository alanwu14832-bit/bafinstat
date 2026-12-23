import type { PitchingPA } from './types'

/** The batter took the third strike instead of swinging at it (the 文字轉播 says 「好球沒揮棒」 for the same rows). Nothing recorded: no. */
export const tookThird = (pitches: readonly string[] | undefined): boolean => { const last = pitches?.[pitches.length - 1]; return last === 'CS' || last === 'S' }

export interface Strikeout { gameId: string; called: boolean }
/** 三振牌: every pitcher's strikeouts in the order they were recorded, a card each (投球's wall, a pitcher's own page). */
export function strikeoutCards(rows: readonly PitchingPA[]): Map<string, Strikeout[]> {
  const out = new Map<string, Strikeout[]>()
  for (const p of rows) if (p.result === '三振' && p.pitcher) out.set(p.pitcher, [...(out.get(p.pitcher) ?? []), { gameId: p.gameId, called: tookThird(p.pitches) }])
  return out
}
