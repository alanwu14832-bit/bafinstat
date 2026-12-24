/**
 * 各頁開頭的「重點數字」(數據呈現改版 A, 2026-12-02; 2026-12-02 改成數字卡: the site shows numbers, not sentences — the user's call):
 * a few cards, each with the figure first, a name, a small ruler against the team's own number and one line of facts. A card
 * only when the sample and the gap carry it (a small sample or a narrow gap draws nothing). **Only good news** (the user,
 * 2026-12-03: 「重點摘要的部分不要放不好的數據」): the best at something, a strength, a lead over the opponents — never the worst
 * at something, a weakness or a loss; when the number is not good the card is simply not drawn.
 */
import type { PointPart } from './pregame'
import { f3, pct0 } from '../lib/fmt'
import { POS_WORD, type FieldPos, type PosStat } from './fieldingView'

/** the ruler on a card: `value` between `lo` and `hi`, the team's number `avg` as a dashed tick, `value2` a second (hollow) dot */
export interface Rail { lo: number; hi: number; value: number; value2?: number; avg?: number; /** the value is the one to look at, drawn in the cool colour */ cool?: boolean }
export interface Finding {
  tag: string
  /** who or what it is about (a player, a position…) */
  name?: string
  figure: string
  unit?: string
  rail?: Rail
  /** one line of numbers, the ones worth reading first marked `b` */
  facts: PointPart[]
  /** the id of the section below that shows it: the card jumps there */
  to?: string
  /** or: what tapping the card does / the page it opens (the game page's cards), with `hint` in place of 看圖 ↓ */
  onPick?: () => void
  href?: string
  hint?: string
}
const t = (s: string): PointPart => ({ t: s })
const b = (s: string): PointPart => ({ t: s, b: true })
const word = (pos: string) => POS_WORD[pos as FieldPos] ?? pos

/** a sample of this many plate appearances is worth naming */
export const INSIGHT_PA = 10

/* ------------------------------------------------------------------ 守備 */

export interface FieldingInput {
  posStats: Record<FieldPos, PosStat>
  fielders: Array<{ name: string; tc: number; e: number; dp: number; positions: string[] }>
  sb: number; cs: number; dp: number
}

export function fieldingFindings({ posStats, fielders, sb, cs, dp }: FieldingInput): Finding[] {
  const out: Finding[] = []
  const steady = Object.values(posStats).filter((p) => p.tc >= 20 && p.fpct !== null).sort((a, c) => (c.fpct ?? 0) - (a.fpct ?? 0) || c.tc - a.tc)[0]
  if (steady) out.push({ tag: '最穩', name: word(steady.pos), figure: f3(steady.fpct), unit: '守備率', facts: [b(String(steady.tc)), t(' 次機會・'), b(String(steady.e)), t(' 次失誤')], to: 'errors' })
  const clean = fielders.filter((f) => f.tc >= 15 && f.e === 0).sort((a, c) => c.tc - a.tc)[0]
  if (clean) out.push({ tag: '零失誤', name: clean.name, figure: String(clean.tc), unit: '次機會', facts: [t(`${clean.positions.slice(0, 3).join('・')}・`), b('0'), t(' 次失誤')], to: 'stats' })
  if (dp >= 3) {
    const most = [...fielders].sort((a, c) => c.dp - a.dp)[0]
    out.push({ tag: '雙殺', name: '全隊雙殺', figure: String(dp), unit: '次', facts: most && most.dp > 0 ? [t(`${most.name} `), b(String(most.dp)), t(' 次')] : [], to: 'stats' })
  }
  if (sb + cs >= 5 && cs / (sb + cs) >= 0.3) out.push({ tag: '阻殺', name: '盜壘阻殺率', figure: pct0(cs / (sb + cs)), facts: [b(String(sb + cs)), t(' 次盜壘・抓到 '), b(String(cs)), t(' 次')], to: 'catchers' })
  return out
}
