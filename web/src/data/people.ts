/**
 * 總覽的四個人 (2026-12-24, the art direction): who the season's games are about, each with one figure a visitor understands at a
 * glance — 「4 場 連續安打」, 「10 分 得分，全隊最多」. Good news only (the user, 2026-12-03), four different players where the games
 * allow it, three who hit and one who pitched, a running hitting streak first. They stand where 本季看點 stood.
 *
 * A place is said only when it is true: 全隊最多 needs three players with something to count (RANK_FIELD_MIN), a shared lead is 並列.
 * The lead somebody holds alone comes before a rate, a rate before a shared lead, a shared lead before a second place.
 */
import { minOutsPitched, minPlateAppearances } from './qualify'
import { hitsByGame, hitStreak, RANK_FIELD_MIN } from './stories'
import { battingLines, pitchingLines, type BattingLine, type GameSummary, type PitchingLine } from './stats'
import { DEFAULT_PARAMS, type BattingPA, type Dataset, type PitchingPA, type StatParams } from './types'

export interface PersonFact {
  id: string
  player: string
  side: 'bat' | 'pitch'
  figure: string
  /** what the figure is counted in (場, 分, 次…); '' for a rate */
  unit: string
  /** what it counts: 得分, 連續安打, 防禦率 */
  what: string
  /** what makes it news: 全隊最多, 並列最多, 沒失手 ('' when the figure says it all) */
  note: string
}

export interface PeopleInput { dataset: Dataset; summaries: GameSummary[]; batting: BattingPA[]; pitching: PitchingPA[]; params?: StatParams }

const f3 = (v: number) => v.toFixed(3).replace(/^0/, '')
/** The least that is worth a picture: a home run always, a stolen base or a strikeout only from a few on. */
const COUNTS: Array<{ key: 'hr' | 'r' | 'sb' | 'h' | 'rbi'; what: string; unit: string; min: number }> = [
  { key: 'hr', what: '全壘打', unit: '支', min: 1 },
  { key: 'r', what: '得分', unit: '分', min: 2 },
  { key: 'sb', what: '盜壘', unit: '次', min: 3 },
  { key: 'h', what: '安打', unit: '支', min: 2 },
  { key: 'rbi', what: '打點', unit: '分', min: 2 },
]
const STREAK_MIN = 3, K_MIN = 3, OUTS_MIN = 9

interface Place<T> { row: T; v: number; /** 1 = the most */ rank: number; /** someone else has as many */ shared: boolean; /** how many have any */ field: number }
/** Everybody with at least `min`, the most first; equal ones by `tie` (who needed less for it). */
function places<T>(rows: T[], key: (r: T) => number, min: number, tie: (r: T) => number): Array<Place<T>> {
  const some = rows.filter((r) => key(r) > 0)
  return some.filter((r) => key(r) >= min).sort((a, b) => key(b) - key(a) || tie(a) - tie(b))
    .map((row) => ({ row, v: key(row), rank: some.filter((x) => key(x) > key(row)).length + 1, shared: some.filter((x) => key(x) === key(row)).length > 1, field: some.length }))
}
/** 全隊最多, 並列最多, 全隊第 2…; nothing where too few have any (first of two is no place) */
const placeNote = (p: Place<unknown>) => (p.field < RANK_FIELD_MIN ? '' : p.rank === 1 ? (p.shared ? '並列最多' : '全隊最多') : `${p.shared ? '並列' : '全隊'}第 ${p.rank}`)
/** the one with the best rate among those who reach 規定打席／規定局數, when there are enough of them and nobody shares it */
function bestRate<T>(rows: T[], key: (r: T) => number | null, dir: 'max' | 'min'): { row: T; v: number } | null {
  const xs = rows.flatMap((row) => { const v = key(row); return v === null ? [] : [{ row, v }] }).sort((a, b) => (dir === 'max' ? b.v - a.v : a.v - b.v))
  return xs.length >= RANK_FIELD_MIN && xs[0].v !== xs[1].v ? xs[0] : null
}

/** Everything worth saying about the batters, the best news first (a player may come up more than once). */
function batterFacts({ dataset, summaries, batting, params }: PeopleInput): PersonFact[] {
  const out: PersonFact[] = [], order = summaries.map((s) => s.game.id), games = summaries.length
  const add = (id: string, player: string, figure: string, unit: string, what: string, note = '') => out.push({ id: `${id}-${player}`, player, side: 'bat', figure, unit, what, note })
  const lines = battingLines(dataset, batting, params)
  const streaks = [...hitsByGame(batting, order)].map(([name, g]) => ({ name, n: hitStreak(g), h: g.slice(-hitStreak(g) || g.length).reduce((a, x) => a + x.h, 0) }))
    .filter((s) => s.n >= STREAK_MIN).sort((a, b) => b.n - a.n || b.h - a.h)
  if (streaks[0]) add('streak', streaks[0].name, String(streaks[0].n), '場', '連續安打')
  const counts = COUNTS.map((c) => ({ c, places: places(lines, (l: BattingLine) => l[c.key], c.min, (l) => l.pa) }))
  // (never caught says more about a base stealer than being first)
  const say = (c: (typeof COUNTS)[number], p: Place<BattingLine>) => add(c.key, p.row.name, String(p.v), c.unit, c.what, c.key === 'sb' && !p.row.cs ? '沒失手' : placeNote(p))
  for (const { c, places: ps } of counts) if (ps[0] && !ps[0].shared) say(c, ps[0])
  if (games >= 6) {
    const recent = new Set(order.slice(-5))
    const hot = battingLines(dataset, batting.filter((p) => recent.has(p.gameId)), params).filter((l) => l.ab >= 8 && (l.avg ?? 0) >= 0.4).sort((a, b) => b.avg! - a.avg! || b.ab - a.ab)[0]
    if (hot) add('hot', hot.name, f3(hot.avg!), '', '近 5 場打擊率')
  }
  const q = lines.filter((l) => l.pa >= minPlateAppearances('college', games))
  const avg = bestRate(q, (l) => l.avg, 'max'); if (avg && avg.v > 0) add('avg', avg.row.name, f3(avg.v), '', '打擊率', '全隊最高')
  const ops = bestRate(q, (l) => l.ops, 'max'); if (ops && ops.v > 0) add('ops', ops.row.name, f3(ops.v), '', 'OPS', '全隊最高')
  // a lead two share, then the next places: still good news once three have something and he is not the last of them
  for (const { c, places: ps } of counts) for (const p of ps) if (p.rank === 1 && p.shared) say(c, p)
  for (const { c, places: ps } of counts) for (const p of ps) if (p.rank > 1 && p.rank <= 3 && p.field >= RANK_FIELD_MIN && p.v > Math.min(...ps.map((x) => x.v))) say(c, p)
  return out
}

function pitcherFacts({ summaries, pitching, params = DEFAULT_PARAMS }: PeopleInput): PersonFact[] {
  const out: PersonFact[] = [], games = summaries.length
  const add = (id: string, player: string, figure: string, unit: string, what: string, note = '') => out.push({ id: `${id}-${player}`, player, side: 'pitch', figure, unit, what, note })
  const lines = pitchingLines(pitching, summaries.map((s) => s.game), params)
  const ks = places(lines, (l: PitchingLine) => l.k, K_MIN, (l) => l.outs), ip = places(lines, (l: PitchingLine) => l.outs, OUTS_MIN, (l) => l.pc)
  const k = (p: Place<PitchingLine>) => add('k', p.row.name, String(p.v), '次', '三振', placeNote(p))
  if (ks[0] && !ks[0].shared) k(ks[0])
  const era = bestRate(lines.filter((l) => l.outs >= minOutsPitched('college', games)), (l) => l.era, 'min')
  if (era) add('era', era.row.name, era.v.toFixed(2), '', '防禦率', '全隊最低')
  if (ip[0] && !ip[0].shared) add('ip', ip[0].row.name, ip[0].row.ipDisplay, '局', '投球', placeNote(ip[0]))
  for (const p of ks) if (p.rank <= 3 && (p.shared || p.rank > 1) && (p.rank === 1 || (p.field >= RANK_FIELD_MIN && p.v > ks[ks.length - 1].v))) k(p)
  return out
}

/** Up to `max` people, the first of them the one to be shown largest. */
export function seasonPeople(input: PeopleInput, max = 4): PersonFact[] {
  if (!input.summaries.length) return []
  const used = new Set<string>(), bats: PersonFact[] = [], pits: PersonFact[] = []
  const bat = batterFacts(input), pit = pitcherFacts(input)
  const take = (from: PersonFact[], to: PersonFact[], n: number) => { for (const f of from) if (to.length < n && !used.has(f.player)) { used.add(f.player); to.push(f) } }
  // three who hit, one who pitched; whoever has nobody leaves his place to the other side
  take(bat, bats, max - 1); take(pit, pits, 1); take(bat, bats, max - pits.length); take(pit, pits, max - bats.length)
  return [...bats, ...pits]
}
