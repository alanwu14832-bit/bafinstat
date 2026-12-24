/**
 * Where the parts of a game's 摘要 stand with room for two columns (2026-12-24). On a phone they follow each other: 得分經過, who decided
 * it, 打擊, 投手, 獲勝機率走勢, 本場關鍵 5 打席. Side by side the list of scoring plays sets the height: a game with a few runs has room for
 * the chart under it, one with many takes the whole width (its plays in two columns) under the two short cards.
 */
export type GamePart = 'runs' | 'stars' | 'bat' | 'arms' | 'prob' | 'keys'
export const LONG_STORY = 12
/** The list is clearly shorter than the block and the pitchers beside it (their heights in px, as they are drawn). */
const short = (plays: number, arms: number) => 108 + 58.5 * plays < 355 + 42 * arms

export function gameLayout(plays: number, arms: number, has: Record<GamePart, boolean>): { areas: string; rows: string } {
  const out: Array<[GamePart, GamePart, string]> = [], beside = (['stars', 'arms'] as const).filter((x) => has[x])
  let prob = has.prob
  if (has.runs && beside.length && plays <= LONG_STORY) {
    if (beside.length === 2 && prob && short(plays, arms)) { out.push(['runs', 'stars', 'auto'], ['prob', 'stars', '1fr'], ['prob', 'arms', 'auto']); prob = false }
    else beside.forEach((x, i) => out.push(['runs', x, beside.length > 1 && i === 0 ? '1fr' : 'auto']))
  } else {
    if (beside.length) out.push([beside[0], beside[1] ?? beside[0], 'auto'])
    if (has.runs) out.push(['runs', 'runs', 'auto'])
  }
  if (has.bat) out.push(['bat', 'bat', 'auto'])
  if (prob) out.push(['prob', has.keys ? 'keys' : 'prob', 'auto'])
  else if (has.keys) out.push(['keys', 'keys', 'auto'])
  return { areas: out.map(([a, b]) => `"${a} ${b}"`).join(' '), rows: out.map((r) => r[2]).join(' ') }
}
