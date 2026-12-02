/**
 * 各頁開頭的「重點數字」(數據呈現改版 A, 2026-12-02; 2026-12-02 改成數字卡: the site shows numbers, not sentences — the user's call):
 * a few cards, each with the figure first, a name, a small ruler against the team's own number and one line of facts. A card
 * only when the sample and the gap carry it (a small sample or a narrow gap draws nothing).
 */
import type { PointPart } from './pregame'
import type { BattingLine, GameSummary, PitchingLine, TeamSummary } from './stats'
import { f2, f3, pct0 } from '../lib/fmt'
import { POS_WORD, type FieldPos } from './fieldingView'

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
}
const t = (s: string): PointPart => ({ t: s })
const b = (s: string): PointPart => ({ t: s, b: true })
const names = (l: string[]) => l.join('、')
const share = (a: number, whole: number) => (whole > 0 ? Math.round((100 * a) / whole) : 0)
const word = (pos: string) => POS_WORD[pos as FieldPos] ?? pos
const sgn = (v: number, d = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`

/** a sample of this many plate appearances (outs of a pitcher) is worth naming */
export const INSIGHT_PA = 10
export const INSIGHT_OUTS = 9
/** ERA against FIP needs a real sample: under five innings, or a FIP below zero, says nothing */
const LUCK_OUTS = 15

/* ------------------------------------------------------------------ 總覽 */

export interface OverviewInput { summaries: GameSummary[]; summary: TeamSummary; teamPitch: PitchingLine; errors: number }

export function overviewFindings({ summaries, summary, teamPitch, errors }: OverviewInput): Finding[] {
  const out: Finding[] = []
  const done = summaries.filter((s) => s.result === 'W' || s.result === 'L' || s.result === 'T')
  if (done.length >= 3) {
    const last = done.slice(-5)
    const w = last.filter((s) => s.result === 'W').length, l = last.filter((s) => s.result === 'L').length
    const rs = last.reduce((a, s) => a + s.runsUs, 0), ra = last.reduce((a, s) => a + s.runsOpp, 0)
    out.push({ tag: '近況', name: `最近 ${last.length} 場`, figure: `${w} 勝 ${l} 敗`, rail: { lo: 0, hi: 1, value: w / last.length, ...(summary.winPct !== null ? { avg: summary.winPct } : {}) }, facts: [t('得 '), b(String(rs)), t('・失 '), b(String(ra)), t(`・${rs >= ra ? '淨勝' : '淨輸'} `), b(String(Math.abs(rs - ra)))] })
  }
  if (summary.games >= 3 && summary.runsPerGame !== null && summary.runsAllowedPerGame !== null) {
    const big = done.filter((s) => s.runsUs >= 10).length
    out.push({ tag: '得分', name: '每場得分', figure: summary.runsPerGame.toFixed(1), facts: [t('失 '), b(summary.runsAllowedPerGame.toFixed(1)), t(`・累積${summary.diff >= 0 ? '淨勝' : '淨輸'} `), b(String(Math.abs(summary.diff))), ...(big ? [t(`・${big} 場 10 分以上`)] : [])] })
  }
  if (summary.games >= 3) {
    const top = (arr: number[]) => arr.reduce((m, v, i) => (v > arr[m] ? i : m), 0)
    const us = top(summary.runsByInningUs), opp = top(summary.runsByInningOpp)
    const u = summary.runsByInningUs[us], o = summary.runsByInningOpp[opp]
    if (u >= 3 && o >= 3) out.push({ tag: '局數', name: '得分最多', figure: `第 ${us + 1} 局`, facts: [b(`${u} 分`), t('・失分最多第 '), b(`${opp + 1} 局`), t(` ${o} 分`)] })
  }
  const unearned = Math.max(0, teamPitch.r - teamPitch.er)
  if (errors >= 3 && unearned >= 2 && teamPitch.r > 0) out.push({ tag: '失誤', name: `${errors} 次失誤`, figure: String(unearned), unit: '分非自責分', rail: { lo: 0, hi: 1, value: unearned / teamPitch.r }, facts: [t('佔失分 '), b(`${share(unearned, teamPitch.r)}%`)] })
  return out
}

/* ------------------------------------------------------------------ 打擊 */

export interface BattingInput {
  /** the batters worth ranking (達門檻, or the small pool said so on the page) */
  pool: BattingLine[]
  team: BattingLine
  /** our pitching staff's line: its K% and BB% are the opponents' batters' */
  teamPitch: PitchingLine
  /** the team against lefties / righties (OPS, plate appearances), when the recorder picked the hand */
  platoon?: { L: { pa: number; ops: number | null }; R: { pa: number; ops: number | null } }
}

export function battingFindings({ pool, team, teamPitch, platoon }: BattingInput): Finding[] {
  const out: Finding[] = []
  const ranked = pool.filter((p) => p.ops !== null).sort((a, c) => (c.ops ?? 0) - (a.ops ?? 0))
  if (ranked.length >= 4 && team.rbi >= 5) {
    const top = ranked.slice(0, 3)
    const rbi = top.reduce((a, p) => a + p.rbi, 0)
    out.push({ tag: '火力', name: `OPS 前 3 名`, figure: `${share(rbi, team.rbi)}%`, unit: '的全隊打點', rail: { lo: 0, hi: 1, value: rbi / team.rbi }, facts: [t(names(top.map((p) => p.name))), t('・最高 '), b(f3(top[0].ops))], to: 'ranks' })
  }
  const ks = pool.filter((p) => p.pa >= INSIGHT_PA && p.kPct !== null).sort((a, c) => (c.kPct ?? 0) - (a.kPct ?? 0))
  if (ks.length >= 2 && team.kPct !== null && (ks[0].kPct ?? 0) >= team.kPct * 1.3) {
    const next = ks[1]
    out.push({ tag: '三振', name: ks[0].name, figure: pct0(ks[0].kPct), unit: '三振率', rail: { lo: 0, hi: Math.max(0.5, (ks[0].kPct ?? 0) * 1.2), value: ks[0].kPct ?? 0, avg: team.kPct, cool: true }, facts: [t('全隊 '), b(pct0(team.kPct)), t(`・${next.name} `), b(pct0(next.kPct))], to: 'ranks' })
  }
  if (team.pa >= 30 && team.bbPct !== null && team.kPct !== null && teamPitch.bf >= 30 && teamPitch.bbPct !== null && teamPitch.kPct !== null) {
    out.push({ tag: '選球', name: '保送率／三振率', figure: `${pct0(team.bbPct)}／${pct0(team.kPct)}`, facts: [t('對手 '), b(`${pct0(teamPitch.bbPct)}／${pct0(teamPitch.kPct)}`)], to: 'charts' })
  }
  if (platoon && platoon.L.pa >= INSIGHT_PA && platoon.R.pa >= INSIGHT_PA && platoon.L.ops !== null && platoon.R.ops !== null && Math.abs(platoon.L.ops - platoon.R.ops) >= 0.1) {
    out.push({ tag: '左右投', name: '對左投／對右投 OPS', figure: `${f3(platoon.L.ops)}／${f3(platoon.R.ops)}`, facts: [t('差 '), b(f3(Math.abs(platoon.L.ops - platoon.R.ops))), t(`・${platoon.L.ops < platoon.R.ops ? '左投' : '右投'}比較弱`)], to: 'platoon' })
  }
  return out
}

/* ------------------------------------------------------------------ 投球 */

export interface PitchingInput { pitchers: PitchingLine[]; teamPitch: PitchingLine }

/** the pitcher whose ERA and FIP are furthest apart, when the gap and the sample are real */
function luckOf(list: PitchingLine[]): { p: PitchingLine; gap: number } | null {
  const c = list.filter((p) => p.outs >= LUCK_OUTS && p.era !== null && p.fip !== null && (p.fip as number) > 0).map((p) => ({ p, gap: (p.era as number) - (p.fip as number) })).sort((a, d) => Math.abs(d.gap) - Math.abs(a.gap))
  return c.length >= 2 && Math.abs(c[0].gap) >= 0.5 ? c[0] : null
}
const luckCard = (p: PitchingLine, gap: number, withName: boolean): Finding => {
  const era = p.era as number, fip = p.fip as number
  const lo = Math.max(0, Math.floor(Math.min(era, fip) - 1)), hi = Math.ceil(Math.max(era, fip) + 1)
  return { tag: '運氣', ...(withName ? { name: p.name } : { name: '防禦率和 FIP' }), figure: sgn(gap), unit: gap > 0 ? '防禦率比 FIP 高' : '防禦率比 FIP 低', rail: { lo, hi, value: era, value2: fip }, facts: [t('防禦率 '), b(f2(era)), t('・FIP '), b(f2(fip))], to: 'fip' }
}

export function pitchingFindings({ pitchers, teamPitch }: PitchingInput): Finding[] {
  const out: Finding[] = []
  const used = pitchers.filter((p) => p.outs >= INSIGHT_OUTS)
  if (used.length >= 2 && teamPitch.outs > 0) {
    const ace = [...used].sort((a, c) => c.outs - a.outs)[0]
    const s = share(ace.outs, teamPitch.outs)
    if (s >= 25) {
      const lowest = used.every((p) => p === ace || (p.era ?? 99) >= (ace.era ?? 99))
      out.push({ tag: '王牌', name: ace.name, figure: `${s}%`, unit: '的局數', rail: { lo: 0, hi: 1, value: s / 100 }, facts: [t('防禦率 '), b(f2(ace.era)), t(lowest ? '（最低）' : ''), ...(ace.kPct !== null ? [t('・三振率 '), b(pct0(ace.kPct))] : [])], to: 'workload' })
    }
  }
  const walkers = pitchers.filter((p) => p.bf >= 20 && p.bbPct !== null).sort((a, c) => (c.bbPct ?? 0) - (a.bbPct ?? 0))
  if (walkers.length >= 2 && teamPitch.bbPct !== null && (walkers[0].bbPct ?? 0) >= teamPitch.bbPct * 1.2) {
    const w = walkers[0]
    out.push({ tag: '保送', name: w.name, figure: pct0(w.bbPct), unit: '保送率', rail: { lo: 0, hi: Math.max(0.3, (w.bbPct ?? 0) * 1.25), value: w.bbPct ?? 0, avg: teamPitch.bbPct, cool: true }, facts: [t('全隊 '), b(pct0(teamPitch.bbPct)), t('・每 9 局 '), b(f2(teamPitch.bb9))], to: 'stats' })
  }
  if (teamPitch.pc >= 60 && teamPitch.strikePct !== null && teamPitch.fStrikePct !== null) {
    const low = teamPitch.fStrikePct <= teamPitch.strikePct - 0.08
    out.push({ tag: '好球', name: '首球好球率', figure: pct0(teamPitch.fStrikePct), rail: { lo: 0, hi: 1, value: teamPitch.fStrikePct, avg: teamPitch.strikePct, cool: low }, facts: [t('整體好球率 '), b(pct0(teamPitch.strikePct))], to: 'charts' })
  }
  const luck = luckOf(used)
  if (luck) out.push(luckCard(luck.p, luck.gap, true))
  return out
}

/* ------------------------------------------------------------------ 守備 */

export interface FieldingInput { errorsByPos: Record<string, number>; teamPitch: PitchingLine; sb: number; cs: number }

export function fieldingFindings({ errorsByPos, teamPitch, sb, cs }: FieldingInput): Finding[] {
  const out: Finding[] = []
  const e = (...p: string[]) => p.reduce((a, k) => a + (errorsByPos[k] ?? 0), 0)
  const total = Object.values(errorsByPos).reduce((a, v) => a + v, 0)
  if (total >= 4) {
    const left = e('SS', '3B')
    if (share(left, total) >= 40) out.push({ tag: '範圍', name: '游擊＋三壘', figure: String(left), unit: '次失誤', rail: { lo: 0, hi: 1, value: left / total }, facts: [t('佔全隊 '), b(`${share(left, total)}%`)], to: 'errors' })
    else {
      const worst = Object.entries(errorsByPos).sort((a, c) => c[1] - a[1])[0]
      if (worst && worst[1] >= 2) out.push({ tag: '範圍', name: word(worst[0]), figure: String(worst[1]), unit: '次失誤', rail: { lo: 0, hi: 1, value: worst[1] / total }, facts: [t('佔全隊 '), b(`${share(worst[1], total)}%`)], to: 'errors' })
    }
  }
  const unearned = Math.max(0, teamPitch.r - teamPitch.er)
  if (total >= 3 && unearned >= 3 && teamPitch.r > 0) out.push({ tag: '代價', name: '非自責分', figure: String(unearned), unit: '分', rail: { lo: 0, hi: 1, value: unearned / teamPitch.r }, facts: [t('佔失分 '), b(`${share(unearned, teamPitch.r)}%`)], to: 'errors' })
  if (total >= 4) {
    const of = e('LF', 'CF', 'RF')
    out.push({ tag: '外野', name: '外野失誤', figure: String(of), unit: '次', facts: [t('內野 '), b(String(total - of)), t(' 次')], to: 'errors' })
  }
  if (sb + cs >= 5) out.push({ tag: '捕手', name: '盜壘阻殺率', figure: pct0(cs / (sb + cs)), rail: { lo: 0, hi: 1, value: cs / (sb + cs) }, facts: [b(String(sb + cs)), t(' 次盜壘・抓到 '), b(String(cs)), t(' 次')], to: 'catchers' })
  return out
}

/* ------------------------------------------------------------------ 球員 */

export interface PlayerBatInput {
  bat: BattingLine; team: BattingLine
  /** the batters worth comparing with (the page's 隊內百分位 pool) */
  pool: BattingLine[]
  platoon?: { L: { pa: number; ops: number | null }; R: { pa: number; ops: number | null } }
  field?: { positions: string[]; tc: number; e: number; fpct: number | null }
  teamFpct?: number | null
}

export function playerBatFindings({ bat, team, pool, platoon, field, teamFpct }: PlayerBatInput): Finding[] {
  const out: Finding[] = []
  const rankOf = (get: (l: BattingLine) => number | null, low = false) => {
    const mine = get(bat)
    if (mine === null) return null
    const xs = pool.map(get).filter((x): x is number => x !== null)
    if (xs.length < 3) return null
    return { rank: xs.filter((x) => (low ? x < mine : x > mine)).length + 1, of: xs.length }
  }
  if (bat.bipQuality >= 8 && bat.hardPct !== null && team.hardPct !== null) {
    const r = rankOf((l) => (l.bipQuality >= 8 ? l.hardPct : null))
    if ((r && r.rank <= 2) || bat.hardPct >= team.hardPct * 1.3) out.push({ tag: '長打', name: '強擊率', figure: pct0(bat.hardPct), rail: { lo: 0, hi: 1, value: bat.hardPct, avg: team.hardPct }, facts: [t('全隊 '), b(pct0(team.hardPct)), ...(r && r.rank <= 2 ? [t(`・全隊第 ${r.rank}`)] : []), t(`・${bat.hr} 全壘打 ${bat.rbi} 打點`)] })
  }
  if (bat.pa >= INSIGHT_PA && bat.kPct !== null && bat.bbPct !== null && team.kPct !== null) {
    out.push({ tag: '選球', name: '三振率', figure: pct0(bat.kPct), rail: { lo: 0, hi: Math.max(0.5, bat.kPct * 1.2), value: bat.kPct, avg: team.kPct }, facts: [t('全隊 '), b(pct0(team.kPct)), t(`・保送 ${bat.bb}・三振 ${bat.so}`)] })
  }
  if (platoon && platoon.L.pa >= INSIGHT_PA && platoon.R.pa >= INSIGHT_PA && platoon.L.ops !== null && platoon.R.ops !== null && Math.abs(platoon.L.ops - platoon.R.ops) >= 0.15) {
    out.push({ tag: '左右投', name: '對左投／對右投 OPS', figure: `${f3(platoon.L.ops)}／${f3(platoon.R.ops)}`, facts: [t('差 '), b(f3(Math.abs(platoon.L.ops - platoon.R.ops))), t(`・${platoon.L.ops < platoon.R.ops ? '左投' : '右投'}比較弱`)] })
  }
  if (bat.rispAB >= 8 && bat.rispAvg !== null && team.rispAvg !== null && Math.abs(bat.rispAvg - team.rispAvg) >= 0.08) {
    out.push({ tag: '得點圈', name: '得點圈打擊率', figure: f3(bat.rispAvg), rail: { lo: 0, hi: 0.6, value: bat.rispAvg, avg: team.rispAvg }, facts: [t(`${bat.rispAB} 打數 ${bat.rispH} 安・全隊 `), b(f3(team.rispAvg))] })
  }
  if (field && field.tc >= 15 && field.fpct !== null) {
    const low = teamFpct !== null && teamFpct !== undefined && field.fpct <= teamFpct - 0.03
    out.push({ tag: '守備', name: `${field.positions.slice(0, 3).join('・')}${field.positions.length > 3 ? ' 等' : ''}`, figure: f3(field.fpct), unit: '守備率', rail: { lo: 0.8, hi: 1, value: field.fpct, ...(teamFpct !== null && teamFpct !== undefined ? { avg: teamFpct } : {}), cool: low }, facts: [b(String(field.tc)), t(' 次機會・'), b(String(field.e)), t(' 次失誤')] })
  }
  return out
}

export interface PlayerPitInput { pit: PitchingLine; teamPitch: PitchingLine; pool: PitchingLine[] }

export function playerPitFindings({ pit, teamPitch, pool }: PlayerPitInput): Finding[] {
  const out: Finding[] = []
  if (pit.outs >= INSIGHT_OUTS && teamPitch.outs > 0) out.push({ tag: '局數', name: '全隊局數', figure: `${share(pit.outs, teamPitch.outs)}%`, rail: { lo: 0, hi: 1, value: pit.outs / teamPitch.outs }, facts: [b(pit.ipDisplay), t(' 局・防禦率 '), b(f2(pit.era)), t('・WHIP '), b(f2(pit.whip))] })
  if (pit.bf >= INSIGHT_PA && pit.kPct !== null && pit.bbPct !== null && teamPitch.kPct !== null && teamPitch.bbPct !== null) {
    out.push({ tag: '三振保送', name: '三振率／保送率', figure: `${pct0(pit.kPct)}／${pct0(pit.bbPct)}`, facts: [t('全隊 '), b(`${pct0(teamPitch.kPct)}／${pct0(teamPitch.bbPct)}`)] })
  }
  if (pit.pc >= 60 && pit.strikePct !== null && pit.fStrikePct !== null) out.push({ tag: '好球', name: '好球率', figure: pct0(pit.strikePct), rail: { lo: 0, hi: 1, value: pit.strikePct, ...(teamPitch.strikePct !== null ? { avg: teamPitch.strikePct } : {}) }, facts: [t('首球 '), b(pct0(pit.fStrikePct)), ...(teamPitch.fStrikePct !== null ? [t(`・全隊首球 ${pct0(teamPitch.fStrikePct)}`)] : [])] })
  if (pit.outs >= LUCK_OUTS && pit.era !== null && pit.fip !== null && pit.fip > 0 && Math.abs(pit.era - pit.fip) >= 0.5 && pool.length >= 2) out.push(luckCard(pit, pit.era - pit.fip, false))
  return out
}
