/**
 * 各頁開頭的「重點數字」(數據呈現改版 A, 2026-12-02; 2026-12-02 改成數字卡: the site shows numbers, not sentences — the user's call):
 * a few cards, each with the figure first, a name, a small ruler against the team's own number and one line of facts. A card
 * only when the sample and the gap carry it (a small sample or a narrow gap draws nothing). **Only good news** (the user,
 * 2026-12-03: 「重點摘要的部分不要放不好的數據」): the best at something, a strength, a lead over the opponents — never the worst
 * at something, a weakness or a loss; when the number is not good the card is simply not drawn.
 */
import type { PointPart } from './pregame'
import type { BattingLine, GameSummary, PitchingLine, TeamSummary } from './stats'
import { f2, f3, pct0 } from '../lib/fmt'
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
const names = (l: string[]) => l.join('、')
const share = (a: number, whole: number) => (whole > 0 ? Math.round((100 * a) / whole) : 0)
const word = (pos: string) => POS_WORD[pos as FieldPos] ?? pos

/** a sample of this many plate appearances (outs of a pitcher) is worth naming */
export const INSIGHT_PA = 10
export const INSIGHT_OUTS = 9

/* ------------------------------------------------------------------ 總覽 */

export interface OverviewInput { summaries: GameSummary[]; summary: TeamSummary; teamPitch: PitchingLine; errors: number }

export function overviewFindings({ summaries, summary }: OverviewInput): Finding[] {
  const out: Finding[] = []
  const done = summaries.filter((s) => s.result === 'W' || s.result === 'L' || s.result === 'T')
  if (done.length >= 3) {
    const last = done.slice(-5)
    const w = last.filter((s) => s.result === 'W').length, l = last.filter((s) => s.result === 'L').length
    const rs = last.reduce((a, s) => a + s.runsUs, 0)
    if (w > l) out.push({ tag: '近況', name: `最近 ${last.length} 場`, figure: `${w} 勝 ${l} 敗${last.length - w - l ? ` ${last.length - w - l} 和` : ''}`, rail: { lo: 0, hi: 1, value: w / last.length, ...(summary.winPct !== null ? { avg: summary.winPct } : {}) }, facts: [t('得 '), b(String(rs)), t(' 分'), ...(summary.winPct !== null ? [t('・全季勝率 '), b(pct0(summary.winPct))] : [])] })
  }
  if (summary.games >= 3 && summary.runsPerGame !== null && summary.runsAllowedPerGame !== null && summary.runsPerGame >= summary.runsAllowedPerGame) {
    const big = done.filter((s) => s.runsUs >= 10).length
    out.push({ tag: '得分', name: '每場得分', figure: summary.runsPerGame.toFixed(1), facts: [t('累積淨勝 '), b(String(summary.diff)), ...(big ? [t(`・${big} 場 10 分以上`)] : [])] })
  }
  if (summary.games >= 3) {
    const us = summary.runsByInningUs.reduce((m, v, i, arr) => (v > arr[m] ? i : m), 0)
    const u = summary.runsByInningUs[us]
    if (u >= 3 && summary.rs > 0) out.push({ tag: '局數', name: '得分最多', figure: `第 ${us + 1} 局`, facts: [b(`${u} 分`), t('・占全季得分 '), b(`${share(u, summary.rs)}%`)] })
  }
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

/** the best of a sorted list, 「等 N 人」 when others have the same number (as 領先者 says it) */
const tied = <T extends { name: string }>(xs: T[], key: (x: T) => number | null) => {
  const n = xs.filter((x) => key(x) === key(xs[0])).length
  return n > 1 ? `${xs[0].name} 等 ${n} 人` : xs[0].name
}

/** the hand the batters do better against, when the gap is real (a card about a strength, never 「比較弱」) */
function strongerSide(platoon: BattingInput['platoon'], gap: number) {
  if (!platoon || platoon.L.pa < INSIGHT_PA || platoon.R.pa < INSIGHT_PA || platoon.L.ops === null || platoon.R.ops === null || Math.abs(platoon.L.ops - platoon.R.ops) < gap) return null
  return platoon.L.ops > platoon.R.ops ? { word: '左投', ops: platoon.L.ops, pa: platoon.L.pa } : { word: '右投', ops: platoon.R.ops, pa: platoon.R.pa }
}

export function battingFindings({ pool, team, teamPitch, platoon }: BattingInput): Finding[] {
  const out: Finding[] = []
  const ranked = pool.filter((p) => p.ops !== null).sort((a, c) => (c.ops ?? 0) - (a.ops ?? 0))
  if (ranked.length >= 4 && team.rbi >= 5) {
    const top = ranked.slice(0, 3)
    const rbi = top.reduce((a, p) => a + p.rbi, 0)
    out.push({ tag: '火力', name: `OPS 前 3 名`, figure: `${share(rbi, team.rbi)}%`, unit: '的全隊打點', facts: [t(names(top.map((p) => p.name))), t('・最高 '), b(f3(top[0].ops))], to: 'ranks' })
  }
  const ks = pool.filter((p) => p.pa >= INSIGHT_PA && p.kPct !== null).sort((a, c) => (a.kPct ?? 0) - (c.kPct ?? 0))
  if (ks.length >= 3 && team.kPct !== null && (ks[0].kPct ?? 1) <= team.kPct) {
    out.push({ tag: '選球', name: tied(ks, (p) => p.kPct), figure: pct0(ks[0].kPct), unit: '三振率', rail: { lo: 0, hi: Math.max(0.4, team.kPct * 1.5), value: ks[0].kPct ?? 0, avg: team.kPct }, facts: [t('全隊最低・全隊 '), b(pct0(team.kPct))], to: 'ranks' })
  }
  const side = strongerSide(platoon, 0.1)
  if (side && team.ops !== null) out.push({ tag: '左右投', name: `對${side.word} OPS`, figure: f3(side.ops), rail: { lo: 0.3, hi: Math.max(1.2, side.ops + 0.1), value: side.ops, avg: team.ops }, facts: [b(String(side.pa)), t(' 打席・全隊 OPS '), b(f3(team.ops))], to: 'platoon' })
  if (team.pa >= 30 && team.bbPct !== null && team.kPct !== null && teamPitch.bf >= 30 && teamPitch.bbPct !== null && teamPitch.kPct !== null && team.bbPct - team.kPct > teamPitch.bbPct - teamPitch.kPct) {
    out.push({ tag: '紀律', name: '保送率／三振率', figure: `${pct0(team.bbPct)}／${pct0(team.kPct)}`, facts: [t('比對手好・對手 '), b(`${pct0(teamPitch.bbPct)}／${pct0(teamPitch.kPct)}`)], to: 'charts' })
  }
  return out
}

/* ------------------------------------------------------------------ 投球 */

export interface PitchingInput { pitchers: PitchingLine[]; teamPitch: PitchingLine }

export function pitchingFindings({ pitchers, teamPitch }: PitchingInput): Finding[] {
  const out: Finding[] = []
  const used = pitchers.filter((p) => p.outs >= INSIGHT_OUTS)
  if (used.length >= 2 && teamPitch.outs > 0) {
    const ace = [...used].sort((a, c) => c.outs - a.outs)[0]
    const s = share(ace.outs, teamPitch.outs)
    if (s >= 25) {
      const lowest = used.every((p) => p === ace || (p.era ?? 99) >= (ace.era ?? 99))
      const goodEra = ace.era !== null && teamPitch.era !== null && ace.era <= teamPitch.era
      out.push({ tag: '王牌', name: ace.name, figure: `${s}%`, unit: '的局數', facts: [b(ace.ipDisplay), t(' 局'), ...(goodEra ? [t('・防禦率 '), b(f2(ace.era)), t(lowest ? '（最低）' : '')] : [])], to: 'workload' })
    }
  }
  const faced = pitchers.filter((p) => p.bf >= 20)
  const ks = faced.filter((p) => p.kPct !== null).sort((a, c) => (c.kPct ?? 0) - (a.kPct ?? 0))
  if (ks.length >= 2 && teamPitch.kPct !== null && (ks[0].kPct ?? 0) >= teamPitch.kPct) {
    out.push({ tag: '三振', name: tied(ks, (p) => p.kPct), figure: pct0(ks[0].kPct), unit: '三振率', rail: { lo: 0, hi: Math.max(0.4, (ks[0].kPct ?? 0) * 1.25), value: ks[0].kPct ?? 0, avg: teamPitch.kPct }, facts: [b(String(ks[0].k)), t(' 次三振・全隊 '), b(pct0(teamPitch.kPct))], to: 'stats' })
  }
  const bbs = faced.filter((p) => p.bbPct !== null).sort((a, c) => (a.bbPct ?? 1) - (c.bbPct ?? 1))
  if (bbs.length >= 2 && teamPitch.bbPct !== null && (bbs[0].bbPct ?? 1) <= teamPitch.bbPct) {
    out.push({ tag: '控球', name: tied(bbs, (p) => p.bbPct), figure: pct0(bbs[0].bbPct), unit: '保送率', rail: { lo: 0, hi: Math.max(0.25, teamPitch.bbPct * 1.5), value: bbs[0].bbPct ?? 0, avg: teamPitch.bbPct }, facts: [t('全隊最低・全隊 '), b(pct0(teamPitch.bbPct))], to: 'stats' })
  }
  return out
}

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
  if (bat.pa >= INSIGHT_PA && bat.kPct !== null && team.kPct !== null && bat.kPct <= team.kPct) {
    out.push({ tag: '選球', name: '三振率', figure: pct0(bat.kPct), rail: { lo: 0, hi: Math.max(0.4, team.kPct * 1.5), value: bat.kPct, avg: team.kPct }, facts: [t('全隊 '), b(pct0(team.kPct)), t(`・保送 ${bat.bb}・三振 ${bat.so}`)] })
  }
  const side = strongerSide(platoon, 0.15)
  if (side && bat.ops !== null) out.push({ tag: '左右投', name: `對${side.word} OPS`, figure: f3(side.ops), rail: { lo: 0.3, hi: Math.max(1.2, side.ops + 0.1), value: side.ops, avg: bat.ops }, facts: [b(String(side.pa)), t(' 打席・整體 OPS '), b(f3(bat.ops))] })
  if (bat.rispAB >= 8 && bat.rispAvg !== null && team.rispAvg !== null && bat.rispAvg - team.rispAvg >= 0.08) {
    out.push({ tag: '得點圈', name: '得點圈打擊率', figure: f3(bat.rispAvg), rail: { lo: 0, hi: 0.6, value: bat.rispAvg, avg: team.rispAvg }, facts: [t(`${bat.rispAB} 打數 ${bat.rispH} 安・全隊 `), b(f3(team.rispAvg))] })
  }
  if (field && field.tc >= 15 && field.fpct !== null && teamFpct !== null && teamFpct !== undefined && field.fpct >= teamFpct) {
    out.push({ tag: '守備', name: `${field.positions.slice(0, 3).join('・')}${field.positions.length > 3 ? ' 等' : ''}`, figure: f3(field.fpct), unit: '守備率', rail: { lo: 0.8, hi: 1, value: field.fpct, avg: teamFpct }, facts: [b(String(field.tc)), t(' 次機會・全隊 '), b(f3(teamFpct))] })
  }
  return out
}

export interface PlayerPitInput { pit: PitchingLine; teamPitch: PitchingLine; pool: PitchingLine[] }

export function playerPitFindings({ pit, teamPitch }: PlayerPitInput): Finding[] {
  const out: Finding[] = []
  if (pit.outs >= INSIGHT_OUTS && teamPitch.outs > 0) out.push({ tag: '局數', name: '全隊局數', figure: `${share(pit.outs, teamPitch.outs)}%`, facts: [b(pit.ipDisplay), t(' 局・'), b(String(pit.g)), t(' 場')] })
  if (pit.bf >= INSIGHT_PA && pit.kPct !== null && teamPitch.kPct !== null && pit.kPct >= teamPitch.kPct) out.push({ tag: '三振', name: '三振率', figure: pct0(pit.kPct), rail: { lo: 0, hi: Math.max(0.4, pit.kPct * 1.25), value: pit.kPct, avg: teamPitch.kPct }, facts: [b(String(pit.k)), t(' 次三振・全隊 '), b(pct0(teamPitch.kPct))] })
  if (pit.bf >= INSIGHT_PA && pit.bbPct !== null && teamPitch.bbPct !== null && pit.bbPct <= teamPitch.bbPct) out.push({ tag: '控球', name: '保送率', figure: pct0(pit.bbPct), rail: { lo: 0, hi: Math.max(0.25, teamPitch.bbPct * 1.5), value: pit.bbPct, avg: teamPitch.bbPct }, facts: [t('全隊 '), b(pct0(teamPitch.bbPct))] })
  if (pit.pc >= 60 && pit.strikePct !== null && teamPitch.strikePct !== null && pit.strikePct >= teamPitch.strikePct) out.push({ tag: '好球', name: '好球率', figure: pct0(pit.strikePct), rail: { lo: 0, hi: 1, value: pit.strikePct, avg: teamPitch.strikePct }, facts: [t('全隊 '), b(pct0(teamPitch.strikePct))] })
  if (pit.outs >= INSIGHT_OUTS && pit.era !== null && teamPitch.era !== null && pit.era < teamPitch.era) out.push({ tag: '防禦率', name: '防禦率', figure: f2(pit.era), facts: [t('全隊 '), b(f2(teamPitch.era))] })
  return out.slice(0, 4)
}
