/**
 * 各頁開頭的「重點」幾句話 (2026-12-02, 數據呈現改版 A): written from the numbers on the page, a line only when the numbers
 * carry it (a sample too small, or a gap too narrow, writes nothing). The part worth reading first is marked `b`.
 * 賽前近況 has its own (data/pregame.ts pregamePoints); the shape is the same, so one card draws both.
 */
import type { PointPart } from './pregame'
import type { BattingLine, GameSummary, PitchingLine, TeamSummary } from './stats'
import { f2, f3, pct0 } from '../lib/fmt'
import { POS_WORD, type FieldPos } from './fieldingView'
const word = (pos: string) => POS_WORD[pos as FieldPos] ?? pos

export interface Insight { tag: string; lines: PointPart[][] }
const t = (s: string): PointPart => ({ t: s })
const b = (s: string): PointPart => ({ t: s, b: true })
const one = (tag: string, ...parts: PointPart[]): Insight => ({ tag, lines: [parts] })
const names = (l: string[]) => l.join('、')
const share = (a: number, whole: number) => (whole > 0 ? Math.round((100 * a) / whole) : 0)

/** a sample of this many plate appearances (outs of a pitcher) is worth naming */
export const INSIGHT_PA = 10
export const INSIGHT_OUTS = 9

/* ------------------------------------------------------------------ 總覽 */

export interface OverviewInput { summaries: GameSummary[]; summary: TeamSummary; teamPitch: PitchingLine; errors: number }

export function overviewInsights({ summaries, summary, teamPitch, errors }: OverviewInput): Insight[] {
  const out: Insight[] = []
  const done = summaries.filter((s) => s.result === 'W' || s.result === 'L' || s.result === 'T')
  if (done.length >= 3) {
    const last = done.slice(-5)
    const w = last.filter((s) => s.result === 'W').length, l = last.filter((s) => s.result === 'L').length
    const rs = last.reduce((a, s) => a + s.runsUs, 0), ra = last.reduce((a, s) => a + s.runsOpp, 0)
    out.push(one('近況', t('最近 '), b(`${last.length} 場 ${w} 勝 ${l} 敗`), t(`，得 ${rs} 分、失 ${ra} 分${rs > ra ? `，淨勝 ${rs - ra} 分` : rs < ra ? `，淨輸 ${ra - rs} 分` : ''}。`)))
  }
  if (summary.games >= 3 && summary.runsPerGame !== null && summary.runsAllowedPerGame !== null) {
    const big = done.filter((s) => s.runsUs >= 10).length
    out.push(one('得分', t('每場得 '), b(summary.runsPerGame.toFixed(1)), t(' 分、失 '), b(summary.runsAllowedPerGame.toFixed(1)), t(` 分，累積${summary.diff >= 0 ? '淨勝' : '淨輸'} ${Math.abs(summary.diff)} 分${big ? `；有 ${big} 場得分 10 分以上` : ''}。`)))
  }
  if (summary.games >= 3) {
    const top = (arr: number[]) => arr.reduce((m, v, i) => (v > arr[m] ? i : m), 0)
    const us = top(summary.runsByInningUs), opp = top(summary.runsByInningOpp)
    const u = summary.runsByInningUs[us], o = summary.runsByInningOpp[opp]
    if (u >= 3 && o >= 3) out.push(one('局數', t('得分最多在第 '), b(`${us + 1} 局`), t(`，共 ${u} 分；失分最多在第 `), b(`${opp + 1} 局`), t(`，共 ${o} 分。`)))
  }
  const unearned = Math.max(0, teamPitch.r - teamPitch.er)
  if (errors >= 3 && unearned >= 2 && teamPitch.r > 0) out.push(one('失誤', t(`失誤 ${errors} 次，非自責分 `), b(`${unearned} 分`), t(`，佔全部失分的 ${share(unearned, teamPitch.r)}%。`)))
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

export function battingInsights({ pool, team, teamPitch, platoon }: BattingInput): Insight[] {
  const out: Insight[] = []
  const ranked = pool.filter((p) => p.ops !== null).sort((a, c) => (c.ops ?? 0) - (a.ops ?? 0))
  if (ranked.length >= 4 && team.rbi >= 5) {
    const top = ranked.slice(0, 3)
    const rbi = top.reduce((a, p) => a + p.rbi, 0)
    out.push(one('火力', t('OPS 最高的 3 位是 ' + names(top.map((p) => p.name)) + '，合計'), b(`打下全隊 ${share(rbi, team.rbi)}% 的打點`), t(`；最高 ${f3(top[0].ops)}。`)))
  }
  const ks = pool.filter((p) => p.pa >= INSIGHT_PA && p.kPct !== null).sort((a, c) => (c.kPct ?? 0) - (a.kPct ?? 0)).slice(0, 2)
  if (ks.length >= 1 && team.kPct !== null && (ks[0].kPct ?? 0) >= team.kPct * 1.3) {
    const shown = ks.filter((p) => (p.kPct ?? 0) >= team.kPct! * 1.3)
    out.push(one('弱點', t('三振率最高：'), b(shown.map((p) => `${p.name} ${pct0(p.kPct)}`).join('、')), t(`，全隊平均 ${pct0(team.kPct)}。`)))
  }
  if (team.pa >= 30 && team.bbPct !== null && team.kPct !== null && teamPitch.bf >= 30 && teamPitch.bbPct !== null && teamPitch.kPct !== null) {
    const ours = team.bbPct - team.kPct, theirs = teamPitch.bbPct - teamPitch.kPct
    out.push(one('選球', t(`全隊保送率 ${pct0(team.bbPct)}、三振率 ${pct0(team.kPct)}；對手 ${pct0(teamPitch.bbPct)}、${pct0(teamPitch.kPct)}，`), b(ours >= theirs ? '選球比對手好' : '選球比對手差'), t('。')))
  }
  if (platoon && platoon.L.pa >= INSIGHT_PA && platoon.R.pa >= INSIGHT_PA && platoon.L.ops !== null && platoon.R.ops !== null && Math.abs(platoon.L.ops - platoon.R.ops) >= 0.1) {
    const weakLeft = platoon.L.ops < platoon.R.ops
    out.push(one('左右投', t(`對左投 OPS ${f3(platoon.L.ops)}，對右投 ${f3(platoon.R.ops)}，`), b(weakLeft ? '碰到左投明顯變弱' : '碰到右投明顯變弱'), t('。')))
  }
  return out
}

/* ------------------------------------------------------------------ 投球 */

export interface PitchingInput { pitchers: PitchingLine[]; teamPitch: PitchingLine }

export function pitchingInsights({ pitchers, teamPitch }: PitchingInput): Insight[] {
  const out: Insight[] = []
  const used = pitchers.filter((p) => p.outs >= INSIGHT_OUTS)
  if (used.length >= 2 && teamPitch.outs > 0) {
    const ace = [...used].sort((a, c) => c.outs - a.outs)[0]
    const s = share(ace.outs, teamPitch.outs)
    if (s >= 25) {
      const lowest = used.every((p) => p === ace || (p.era ?? 99) >= (ace.era ?? 99))
      out.push(one('王牌', t(`${ace.name} 投了全隊 `), b(`${s}% 的局數`), t(`，防禦率 ${f2(ace.era)}${lowest ? '，全隊最低' : ''}${ace.kPct !== null ? `，三振率 ${pct0(ace.kPct)}` : ''}。`)))
    }
  }
  const walkers = pitchers.filter((p) => p.bf >= 15 && p.bbPct !== null).sort((a, c) => (c.bbPct ?? 0) - (a.bbPct ?? 0))
  if (walkers.length >= 2 && teamPitch.bbPct !== null && (walkers[0].bbPct ?? 0) >= teamPitch.bbPct * 1.2) {
    out.push(one('保送', t(`全隊每 9 局保送 ${f2(teamPitch.bb9)} 次；`), b(`${walkers[0].name} 的保送率 ${pct0(walkers[0].bbPct)}`), t(` 最高，全隊平均 ${pct0(teamPitch.bbPct)}。`)))
  }
  if (teamPitch.pc >= 60 && teamPitch.strikePct !== null && teamPitch.fStrikePct !== null) {
    const low = teamPitch.fStrikePct <= teamPitch.strikePct - 0.08
    out.push(one('好球', t(`好球率 ${pct0(teamPitch.strikePct)}；首球好球率 `), low ? b(`只有 ${pct0(teamPitch.fStrikePct)}`) : t(pct0(teamPitch.fStrikePct)), t(low ? '，一開始就容易落後。' : '。')))
  }
  const gaps = used.filter((p) => p.era !== null && p.fip !== null).map((p) => ({ p, gap: (p.era as number) - (p.fip as number) })).sort((a, c) => Math.abs(c.gap) - Math.abs(a.gap))
  if (gaps.length >= 2 && Math.abs(gaps[0].gap) >= 0.5) {
    const { p, gap } = gaps[0]
    out.push(one('運氣', t(`${p.name} 防禦率 ${f2(p.era)}，FIP ${f2(p.fip)}，`), b(gap > 0 ? '失分比三振、保送、全壘打該有的多' : '失分比三振、保送、全壘打該有的少'), t(gap > 0 ? '，可能被守備或運氣拖累。' : '，可能有守備或運氣幫忙。')))
  }
  return out
}

/* ------------------------------------------------------------------ 守備 */

export interface FieldingInput { errorsByPos: Record<string, number>; teamPitch: PitchingLine; sb: number; cs: number }

export function fieldingInsights({ errorsByPos, teamPitch, sb, cs }: FieldingInput): Insight[] {
  const out: Insight[] = []
  const e = (...p: string[]) => p.reduce((a, k) => a + (errorsByPos[k] ?? 0), 0)
  const total = Object.values(errorsByPos).reduce((a, v) => a + v, 0)
  if (total >= 4) {
    const left = e('SS', '3B')
    if (share(left, total) >= 40) out.push(one('範圍', t('游擊和三壘合計'), b(`失誤 ${left} 次`), t(`，佔全隊的 ${share(left, total)}%。`)))
    else {
      const worst = Object.entries(errorsByPos).sort((a, c) => c[1] - a[1])[0]
      if (worst && worst[1] >= 2) out.push(one('範圍', t('失誤最多的守位是'), b(`${word(worst[0])} ${worst[1]} 次`), t(`，佔全隊的 ${share(worst[1], total)}%。`)))
    }
  }
  const unearned = Math.max(0, teamPitch.r - teamPitch.er)
  if (total >= 3 && unearned >= 3 && teamPitch.r > 0) out.push(one('代價', t(`失誤之後丟了 `), b(`${unearned} 分非自責分`), t(`，佔全部失分的 ${share(unearned, teamPitch.r)}%。`)))
  if (total >= 4) {
    const of = e('LF', 'CF', 'RF')
    out.push(one('外野', t(`外野三個位置合計 ${of} 次失誤${of === 0 ? '，' : '；'}`), b(of === 0 ? '外野整季零失誤' : `內野 ${total - of} 次`), t('。')))
  }
  if (sb + cs >= 5) out.push(one('捕手', t('對手盜壘 '), b(`${sb + cs} 次抓到 ${cs} 次`), t(`，阻殺率 ${pct0(cs / (sb + cs))}${cs / (sb + cs) < 0.3 ? '，對手跑得很放心。' : '，對手不太敢跑。'}`)))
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

export function playerBatInsights({ bat, team, pool, platoon, field, teamFpct }: PlayerBatInput): Insight[] {
  const out: Insight[] = []
  const rankOf = (get: (l: BattingLine) => number | null, low = false) => {
    const mine = get(bat)
    if (mine === null) return null
    const xs = pool.map(get).filter((x): x is number => x !== null)
    if (xs.length < 3) return null
    return { rank: xs.filter((x) => (low ? x < mine : x > mine)).length + 1, of: xs.length }
  }
  if (bat.bipQuality >= 8 && bat.hardPct !== null && team.hardPct !== null) {
    const r = rankOf((l) => (l.bipQuality >= 8 ? l.hardPct : null))
    if (r && r.rank <= 2) out.push(one('長打', t('強擊率 '), b(pct0(bat.hardPct)), t(`${r.rank === 1 ? '，全隊最高' : '，全隊第 2'}，全隊平均 ${pct0(team.hardPct)}；${bat.hr} 支全壘打、${bat.rbi} 分打點。`)))
    else if (bat.hardPct >= team.hardPct * 1.3) out.push(one('長打', t('強擊率 '), b(pct0(bat.hardPct)), t(`，高於全隊 ${pct0(team.hardPct)}；${bat.hr} 支全壘打、${bat.rbi} 分打點。`)))
  }
  if (bat.pa >= INSIGHT_PA && bat.kPct !== null && bat.bbPct !== null && team.kPct !== null) {
    const r = rankOf((l) => (l.pa >= INSIGHT_PA ? l.kPct : null), true)
    out.push(one('選球', t(`保送 ${bat.bb}、三振 ${bat.so}，`), b(`三振率 ${pct0(bat.kPct)}`), t(`，全隊平均 ${pct0(team.kPct)}${r && r.rank <= 2 ? `，全隊第 ${r.rank} 低` : ''}。`)))
  }
  if (platoon && platoon.L.pa >= INSIGHT_PA && platoon.R.pa >= INSIGHT_PA && platoon.L.ops !== null && platoon.R.ops !== null && Math.abs(platoon.L.ops - platoon.R.ops) >= 0.15) {
    out.push(one('左右投', t(`對左投 OPS ${f3(platoon.L.ops)}、對右投 ${f3(platoon.R.ops)}，`), b(platoon.L.ops < platoon.R.ops ? '對左投明顯比較弱' : '對右投明顯比較弱'), t('。')))
  }
  if (bat.rispAB >= 8 && bat.rispAvg !== null && team.rispAvg !== null && Math.abs(bat.rispAvg - team.rispAvg) >= 0.08) {
    out.push(one('得點圈', t('得點圈打擊率 '), b(f3(bat.rispAvg)), t(`，${bat.rispAB} 打數 ${bat.rispH} 安，全隊 ${f3(team.rispAvg)}。`)))
  }
  if (field && field.tc >= 15 && field.fpct !== null) {
    const low = teamFpct !== null && teamFpct !== undefined && field.fpct <= teamFpct - 0.03
    out.push(one('守備', t(`${field.positions.slice(0, 3).join('・')}${field.positions.length > 3 ? ' 等' : ''} ${field.tc} 次機會 ${field.e} 次失誤，守備率 `), low ? b(f3(field.fpct)) : t(f3(field.fpct)), t(low ? `，低於全隊 ${f3(teamFpct)}。` : '。')))
  }
  return out
}

export interface PlayerPitInput { pit: PitchingLine; teamPitch: PitchingLine; pool: PitchingLine[] }

export function playerPitInsights({ pit, teamPitch, pool }: PlayerPitInput): Insight[] {
  const out: Insight[] = []
  if (pit.outs >= INSIGHT_OUTS && teamPitch.outs > 0) out.push(one('局數', t(`投了 ${pit.ipDisplay} 局，`), b(`佔全隊 ${share(pit.outs, teamPitch.outs)}%`), t(`；防禦率 ${f2(pit.era)}、WHIP ${f2(pit.whip)}。`)))
  if (pit.bf >= INSIGHT_PA && pit.kPct !== null && pit.bbPct !== null && teamPitch.kPct !== null && teamPitch.bbPct !== null) {
    const better = pit.kPct - pit.bbPct >= teamPitch.kPct - teamPitch.bbPct
    out.push(one('三振保送', t(`三振率 ${pct0(pit.kPct)}、保送率 ${pct0(pit.bbPct)}，全隊 ${pct0(teamPitch.kPct)}、${pct0(teamPitch.bbPct)}，`), b(better ? '比全隊投手群穩' : '比全隊投手群不穩'), t('。')))
  }
  if (pit.pc >= 60 && pit.strikePct !== null && pit.fStrikePct !== null) out.push(one('好球', t(`好球率 ${pct0(pit.strikePct)}，首球好球率 ${pct0(pit.fStrikePct)}${teamPitch.fStrikePct !== null ? `，全隊 ${pct0(teamPitch.fStrikePct)}` : ''}。`)))
  if (pit.outs >= INSIGHT_OUTS && pit.era !== null && pit.fip !== null && Math.abs(pit.era - pit.fip) >= 0.5 && pool.length >= 2) {
    const gap = pit.era - pit.fip
    out.push(one('運氣', t(`防禦率 ${f2(pit.era)}，FIP ${f2(pit.fip)}，`), b(gap > 0 ? '失分比三振、保送、全壘打該有的多' : '失分比三振、保送、全壘打該有的少'), t('。')))
  }
  return out
}
