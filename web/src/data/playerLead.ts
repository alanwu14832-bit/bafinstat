/**
 * What the 球員 page's opening says (2026-12-24, 每頁只有一個最大的數字): one figure for the tab being read — OPS, or 防禦率 on 投球 —,
 * the games it stands on beside its name, and five figures along the foot. The dark block at the end of a two-way player's page
 * says the same of his other half. Nothing is worked out here: every number is the line's own (data/stats).
 */
import { f2, f3 } from '../lib/fmt'
import type { BattingLine, PitchingLine } from './stats'
import type { Player } from './types'

/** `rate`: a share of something, grey where the sample is small; a count never is. */
export interface LeadStat { label: string; value: string; rate?: boolean }
export interface PlayerLeadData { figure?: LeadStat & { note: string }; facts: LeadStat[] }

/** 「1–0」 */
export const winLoss = (p: Pick<PitchingLine, 'w' | 'l'>) => `${p.w}–${p.l}`
const decision = (p: PitchingLine): LeadStat => ({ label: p.sv ? `勝敗，${p.sv} 救援` : '勝敗', value: winLoss(p) })

export function battingLead(b?: BattingLine): PlayerLeadData {
  if (!b) return { facts: [] }
  return {
    figure: { label: 'OPS', value: f3(b.ops), note: `${b.g} 場・${b.pa} 打席`, rate: true },
    facts: [{ label: '打擊率', value: f3(b.avg), rate: true }, { label: '上壘率', value: f3(b.obp), rate: true }, { label: '長打率', value: f3(b.slg), rate: true }, { label: '全壘打', value: String(b.hr) }, { label: '得分', value: String(b.r) }],
  }
}

export function pitchingLead(p?: PitchingLine): PlayerLeadData {
  if (!p) return { facts: [] }
  return {
    figure: { label: '防禦率', value: f2(p.era), note: `${p.g} 場`, rate: true },
    facts: [{ label: '局', value: p.ipDisplay }, { label: '三振', value: String(p.k) }, { label: '保送', value: String(p.bb) }, { label: 'WHIP', value: f2(p.whip), rate: true }, decision(p)],
  }
}

/** Every game, whatever the filter says. A pitcher (his 主守位, or he never batted) leads with his pitching, anyone else with the bat. */
export function careerLead(b: BattingLine | undefined, p: PitchingLine | undefined, player: Pick<Player, 'primaryPos'> | undefined, seasons: string): PlayerLeadData {
  const bat = b && b.pa > 0 ? b : undefined
  if (p && (!bat || player?.primaryPos === 'P')) {
    return {
      figure: { label: '生涯防禦率', value: f2(p.era), note: seasons, rate: true },
      facts: [{ label: '局', value: p.ipDisplay }, { label: '三振', value: String(p.k) }, decision(p), { label: 'WHIP', value: f2(p.whip), rate: true }, { label: '出賽', value: String(p.g) }],
    }
  }
  if (!bat) return { facts: [] }
  return {
    figure: { label: '生涯 OPS', value: f3(bat.ops), note: `${seasons}・${bat.pa} 打席`, rate: true },
    facts: [{ label: '出賽', value: String(bat.g) }, { label: '安打', value: String(bat.h) }, { label: '全壘打', value: String(bat.hr) }, { label: '打點', value: String(bat.rbi) }, { label: '打擊率', value: f3(bat.avg), rate: true }],
  }
}

const POSITION: Record<string, string> = { P: '投手', C: '捕手', '1B': '一壘手', '2B': '二壘手', '3B': '三壘手', SS: '游擊手', LF: '左外野手', CF: '中外野手', RF: '右外野手', DH: '指定打擊', IF: '內野手', OF: '外野手', UT: '工具人' }
const THROWS: Record<string, string> = { L: '左投', R: '右投', S: '左右投' }, BATS: Record<string, string> = { L: '左打', R: '右打', S: '左右開弓' }
/** 「游擊手、投手・右投右打」, what the roster knows of him; 休賽 and the like said at the end */
export function playerSub(p?: Player): string {
  if (!p) return ''
  const pos = [p.primaryPos, p.secondaryPos].filter((x): x is string => !!x).map((x) => POSITION[x] ?? x)
  const throws = (p.throws && THROWS[p.throws]) ?? '', bats = (p.bats && BATS[p.bats]) ?? ''
  return [[...new Set(pos)].join('、'), p.bats === 'S' ? [throws, bats].filter(Boolean).join('、') : throws + bats, p.status && p.status !== '現役' ? p.status : ''].filter(Boolean).join('・')
}
