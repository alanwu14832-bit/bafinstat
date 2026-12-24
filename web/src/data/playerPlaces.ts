/**
 * 全隊第一／全隊前三 on the 球員 page (2026-12-24): where he stands in the team over the games shown, good news only. Same rules as
 * the 看點 (data/stories): a rate is ranked among those with 規定打席／規定局數 and has to beat the team's own number; three must be
 * in the ranking before anyone is first of it, and the last of them is no news. A count (得分, 三振…) needs no minimum: everyone who
 * batted (or pitched, or stood in the field) is in its ranking, and he needs one to have a place.
 */
import { f2, f3, pct0 } from '../lib/fmt'
import { scorelessStreak, type PitSegment } from './history'
import { hitsByGame, hitStreak, qualifiedBatters, qualifiedPitchers, RANK_FIELD_MIN } from './stories'
import { ipDisplay, isHitResult, type BattingLine, type FieldingStat, type PitchingLine } from './stats'
import { isPA, type BattingPA } from './types'

export interface Place { key: string; label: string; value: string; /** 1, 2 or 3 */ place: number; /** someone else has the same number */ shared: boolean; /** the ranking it is a place in (the page adds ?hl=) */ to?: string }

/** shared by more than this many others, a place is no news (four men with one triple each) */
const SHARED_MAX = 2
/** 守備率: this many chances before it is a number to compare (the same as 守備重點) */
const FIELD_TC = 15
/** 得點圈打擊率: this many at-bats with runners in scoring position */
const RISP_AB = 5

interface Metric<T> { key: string; label: string; get: (l: T) => number | null; show: (v: number) => string; to: string; low?: boolean; /** a share: only among the qualified, and only where he beats the team */ rate?: boolean }

/** His place among `field`, 1 = best: null when he has no number, too few have one, he is last, he is past third, or too many share it. */
function placeOf<T>(me: T, field: T[], m: Pick<Metric<T>, 'get' | 'low'>): { place: number; shared: boolean } | null {
  const v = m.get(me), all = field.map(m.get).filter((x): x is number => x !== null)
  if (v === null || all.length < RANK_FIELD_MIN) return null
  const tie = (x: number) => Math.abs(x - v) < 1e-9
  const better = all.filter((x) => !tie(x) && (m.low ? x < v : x > v)).length, same = all.filter(tie).length - 1
  if (better + same + 1 >= all.length || better >= 3 || same > SHARED_MAX) return null
  return { place: better + 1, shared: same > 0 }
}

function placesOf<T extends { name: string }>(metrics: Metric<T>[], me: T, everyone: T[], qualified: T[], team?: T): Place[] {
  return metrics.flatMap((m) => {
    const field = m.rate ? qualified : everyone, v = m.get(me)
    if (v === null || (!m.rate && v <= 0) || !field.some((l) => l.name === me.name)) return []
    if (m.rate && team) { const t = m.get(team); if (t !== null && (m.low ? v >= t : v <= t)) return [] }
    const p = placeOf(me, field, m)
    // (one of something that others have one of too is no news)
    if (p?.shared && !m.rate && v === 1) return []
    return p ? [{ key: m.key, label: m.label, value: m.show(v), to: m.to, ...p }] : []
  })
}

const n = String
const BAT: Metric<BattingLine>[] = [
  { key: 'r', label: '得分', get: (l) => l.r, show: n, to: '/batting?sort=r' },
  { key: 'h', label: '安打', get: (l) => l.h, show: n, to: '/batting?sort=h' },
  { key: 'tb', label: '壘打數', get: (l) => l.tb, show: n, to: '/batting?view=advanced&sort=tb' },
  { key: 'hr', label: '全壘打', get: (l) => l.hr, show: n, to: '/batting?sort=hr' },
  { key: 'rbi', label: '打點', get: (l) => l.rbi, show: n, to: '/batting?sort=rbi' },
  { key: 'sb', label: '盜壘', get: (l) => l.sb, show: n, to: '/batting?sort=sb' },
  { key: 'avg', label: '打擊率', get: (l) => l.avg, show: f3, to: '/batting?sort=avg', rate: true },
  { key: 'obp', label: '上壘率', get: (l) => l.obp, show: f3, to: '/batting?sort=obp', rate: true },
  { key: 'slg', label: '長打率', get: (l) => l.slg, show: f3, to: '/batting?sort=slg', rate: true },
  { key: 'ops', label: 'OPS', get: (l) => l.ops, show: f3, to: '/batting?sort=ops', rate: true },
  { key: 'bb', label: '保送', get: (l) => l.bb, show: n, to: '/batting?sort=bb' },
  { key: 'h2', label: '二壘安打', get: (l) => l.h2, show: n, to: '/batting?sort=h2' },
  { key: 'h3', label: '三壘安打', get: (l) => l.h3, show: n, to: '/batting?sort=h3' },
  { key: 'rispAvg', label: '得點圈打擊率', get: (l) => (l.rispAB >= RISP_AB ? l.rispAvg : null), show: f3, to: '/batting?view=advanced&sort=rispAvg', rate: true },
  { key: 'kPct', label: '三振率最低', get: (l) => l.kPct, show: pct0, to: '/batting?view=advanced&sort=kPct&dir=asc', rate: true, low: true },
  { key: 'whiffPct', label: '揮空率最低', get: (l) => l.whiffPct, show: pct0, to: '/batting?view=process&sort=whiffPct&dir=asc', rate: true, low: true },
]
const PIT: Metric<PitchingLine>[] = [
  { key: 'era', label: '防禦率', get: (l) => l.era, show: f2, to: '/pitching?view=basic&sort=era&dir=asc', rate: true, low: true },
  { key: 'k', label: '三振', get: (l) => l.k, show: n, to: '/pitching?view=basic&sort=k' },
  { key: 'outs', label: '局', get: (l) => l.outs, show: ipDisplay, to: '/pitching?view=basic&sort=outs' },
  { key: 'w', label: '勝投', get: (l) => l.w, show: n, to: '/pitching?view=basic&sort=w' },
  { key: 'sv', label: '救援', get: (l) => l.sv, show: n, to: '/pitching?view=basic&sort=sv' },
  { key: 'hld', label: '中繼', get: (l) => l.hld, show: n, to: '/pitching?view=basic&sort=hld' },
  { key: 'whip', label: 'WHIP', get: (l) => l.whip, show: f2, to: '/pitching?view=basic&sort=whip&dir=asc', rate: true, low: true },
  { key: 'oppAvg', label: '被打擊率最低', get: (l) => l.oppAvg, show: f3, to: '/pitching?view=advanced&sort=oppAvg&dir=asc', rate: true, low: true },
  { key: 'kPct', label: '三振率', get: (l) => l.kPct, show: pct0, to: '/pitching?view=advanced&sort=kPct', rate: true },
  { key: 'bbPct', label: '保送率最低', get: (l) => l.bbPct, show: pct0, to: '/pitching?view=advanced&sort=bbPct&dir=asc', rate: true, low: true },
  { key: 'strikePct', label: '好球率', get: (l) => l.strikePct, show: pct0, to: '/pitching?view=process&sort=strikePct', rate: true },
  { key: 'cswPct', label: 'CSW%', get: (l) => l.cswPct, show: pct0, to: '/pitching?view=process&sort=cswPct', rate: true },
]
const FIELD: Metric<FieldingStat>[] = [
  { key: 'a', label: '助殺', get: (l) => l.a, show: n, to: '/fielding?sort=a' },
  { key: 'dp', label: '參與雙殺', get: (l) => l.dp, show: n, to: '/fielding?sort=dp' },
  { key: 'fpct', label: '守備率', get: (l) => l.fpct, show: f3, to: '/fielding?sort=fpct', rate: true },
]

/** first places first, a place of his own before a shared one; the metrics' order decides the rest */
const inOrder = (ps: Place[]) => ps.map((p, i) => ({ p, i })).sort((a, b) => a.p.place - b.p.place || Number(a.p.shared) - Number(b.p.shared) || a.i - b.i).map((x) => x.p)

export function battingPlaces({ name, batters, team, games, fielders = [], teamFpct = null }: { name: string; batters: BattingLine[]; team: BattingLine; games: number; fielders?: FieldingStat[]; teamFpct?: number | null }): Place[] {
  const me = batters.find((l) => l.name === name), fld = fielders.find((f) => f.name === name)
  const bat = me ? placesOf(BAT, me, batters, qualifiedBatters(batters, games), team) : []
  const field = fld ? placesOf(FIELD, fld, fielders, fielders.filter((f) => f.tc >= FIELD_TC), teamFpct === null ? undefined : { ...fld, fpct: teamFpct }) : []
  return inOrder([...bat, ...field])
}

export function pitchingPlaces({ name, pitchers, team, games, speeds }: { name: string; pitchers: PitchingLine[]; team: PitchingLine; games: number; /** every pitcher's fastest measured pitch */ speeds?: Map<string, number> }): Place[] {
  const me = pitchers.find((l) => l.name === name)
  const out = me ? placesOf(PIT, me, pitchers, qualifiedPitchers(pitchers, games), team) : []
  const mine = speeds?.get(name)
  const fast = mine === undefined ? null : placeOf(mine, [...speeds!.values()], { get: (v: number) => v })
  if (fast) out.push({ key: 'velo', label: '最快球速', value: n(mine), ...fast })
  return inOrder(out)
}

/** What the card shows: 全隊第一 when he is first in anything, else 全隊前三, else nothing. Up to eight. */
export function placeCard(places: Place[]): { title: '全隊第一' | '全隊前三'; items: Place[] } | null {
  const first = places.filter((p) => p.place === 1)
  const items = (first.length ? first : places).slice(0, 8)
  return items.length ? { title: first.length ? '全隊第一' : '全隊前三', items } : null
}

/** A run that is still going at the end of the games shown: 「4 場」 「連續安打」. */
export interface Running { key: 'hit' | 'onBase' | 'scoreless'; label: string; n: string; unit: string }
const WALKED = new Set(['保送', '故四', '觸身'])

/** 連續安打 from two games on (as the 看點 say it), 連續上壘 from three where it is longer than that. `order`: the games' ids, oldest first. */
export function battingRuns(rows: BattingPA[], order: string[], name: string): Running[] {
  const hits = hitStreak(hitsByGame(rows, order).get(name) ?? [])
  const on = new Map<string, boolean>()
  for (const p of rows) if (p.batter === name && isPA(p)) on.set(p.gameId, (on.get(p.gameId) ?? false) || isHitResult(p.result) || WALKED.has(p.result))
  let reached = 0
  for (const id of order.filter((g) => on.has(g)).reverse()) { if (!on.get(id)) break; reached++ }
  return [
    ...(hits >= 2 ? [{ key: 'hit' as const, label: '連續安打', n: String(hits), unit: '場' }] : []),
    ...(reached >= 3 && reached > hits ? [{ key: 'onBase' as const, label: '連續上壘', n: String(reached), unit: '場' }] : []),
  ]
}
/** 連續無失分 from three innings on. `segments`: his innings in the games shown, in order (data/history). */
export function pitchingRuns(segments: PitSegment[]): Running[] {
  const outs = scorelessStreak(segments).current?.n ?? 0
  return outs >= 9 ? [{ key: 'scoreless', label: '連續無失分', n: ipDisplay(outs), unit: '局' }] : []
}
