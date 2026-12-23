/**
 * 數據故事: short, true sentences picked out of the numbers ("梁睿至 連續 5 場有安打", "目前 3 連勝").
 * Everything is computed from the same filtered slice the page shows, so a story never disagrees with a table.
 * Thresholds keep them honest for amateur sample sizes: a leader needs a fair share of the team's plate
 * appearances / innings, a hot streak needs at-bats behind it.
 */
import { minOutsPitched, minPlateAppearances } from './qualify'
import { pitchesOf, speedSummary } from './speeds'
import { battingLines, finishedSummaries, isHitResult, NON_AB_RESULTS, pitchingLines, teamBatting, teamPitching, type BattingLine, type GameSummary, type PitchingLine } from './stats'
import type { BattingPA, Dataset, PitchingPA, Player, StatParams } from './types'
import { DEFAULT_PARAMS, isPA, pitchesByPitcher } from './types'
import { hitStreaks, hitTest, historyPlayers, streakRuns, type HistoryIndex } from './history'
import { milestoneCandidates, milestoneFigure } from './milestones'

export type StoryTone = 'good' | 'bad' | 'neutral'
export interface Story {
  id: string
  /** short label above the sentence (e.g. 連勝, 打擊率領先) */
  kicker: string
  /** the headline number, drawn large (e.g. ".391", "5") */
  figure?: string
  text: string
  tone: StoryTone
  /** player the story is about (links to their page) */
  player?: string
}

/** 「第一」「第 2」; for a rate where low is good 「最低」「第 2 低」 (after 規定打席 / 規定局數: the group it is a place in) */
const placeWord = (r: number, low: boolean) => (low ? (r === 1 ? '最低' : `第 ${r} 低`) : r === 1 ? '第一' : `第 ${r}`)
const f3 = (v: number | null) => (v === null ? '—' : v.toFixed(3).replace(/^0/, ''))
const f2 = (v: number | null) => (v === null ? '—' : v.toFixed(2))

/** Most recent run of the same result (W or L; a tie ends it; a game still being recorded is skipped). */
export function currentStreak(summaries: GameSummary[]): { result: 'W' | 'L'; n: number } | null {
  const done = finishedSummaries(summaries)
  const last = done[done.length - 1]
  if (!last || last.result === 'T' || last.result === 'live') return null
  let n = 0
  for (let i = done.length - 1; i >= 0 && done[i].result === last.result; i--) n++
  return { result: last.result, n }
}

/** Per game (in order) a player's hits, at bats and sacrifice flies, for the games they batted in. */
export function hitsByGame(pas: BattingPA[], gameOrder: string[]): Map<string, Array<{ gameId: string; h: number; ab: number; sf: number }>> {
  const per = new Map<string, Map<string, { h: number; ab: number; sf: number }>>()
  for (const p of pas) {
    // (a tie-break runner's row is no at bat)
    if (!p.batter || !isPA(p)) continue
    let m = per.get(p.batter)
    if (!m) { m = new Map(); per.set(p.batter, m) }
    const g = m.get(p.gameId) ?? { h: 0, ab: 0, sf: 0 }
    if (isHitResult(p.result)) g.h++
    if (!NON_AB_RESULTS.has(p.result)) g.ab++
    if (p.result === '犧飛') g.sf++
    m.set(p.gameId, g)
  }
  const out = new Map<string, Array<{ gameId: string; h: number; ab: number; sf: number }>>()
  for (const [name, m] of per) out.set(name, gameOrder.filter((id) => m.has(id)).map((id) => ({ gameId: id, ...m.get(id)! })))
  return out
}

/**
 * Games in a row (ending with the player's latest game) with at least one hit. A game with no at bat and no
 * sacrifice fly (only walks, HBP, sacrifice bunts, interference — MLB 9.23(b)) neither extends nor breaks it; that
 * only applies when `ab` is given (plain {h} lists count every game, as before).
 */
export function hitStreak(games: Array<{ h: number; ab?: number; sf?: number }>): number {
  let n = 0
  for (let i = games.length - 1; i >= 0; i--) {
    const g = games[i]
    if (g.h > 0) { n++; continue }
    if (g.ab !== undefined && g.ab === 0 && !g.sf) continue
    break
  }
  return n
}

/** Batters with a fair share of the plate appearances: at least 2 per team game and at least 10. */
/** 規定打席 / 規定局數 (data/qualify, 大專規程): the same minimum as the 打擊 and 投球 pages' leaders (2026-11-27: 總覽 used its own) */
export const qualifiedBatters = (lines: BattingLine[], games: number) => lines.filter((l) => l.pa >= minPlateAppearances('college', games))
/** Pitchers with at least one inning per team game and at least 3 innings. */
export const qualifiedPitchers = (lines: PitchingLine[], games: number) => lines.filter((l) => l.outs >= minOutsPitched('college', games))

const top = <T,>(xs: T[], key: (x: T) => number | null, dir: 'max' | 'min' = 'max'): T | undefined => {
  const ok = xs.filter((x) => key(x) !== null)
  if (!ok.length) return undefined
  const best = ok.reduce((a, b) => ((dir === 'max' ? key(b)! > key(a)! : key(b)! < key(a)!) ? b : a))
  // a tie for first is not a story
  return ok.filter((x) => key(x) === key(best)).length === 1 ? best : undefined
}

export interface StoryInput {
  dataset: Dataset; summaries: GameSummary[]; batting: BattingPA[]; pitching: PitchingPA[]; params?: StatParams
  /** every game (data/history.ts): adds 里程碑 stories and the all-time rank of a hitting streak, but only when the
   *  filtered games include the team's latest game (a past slice gets no 「再 2 支」 about today) */
  history?: HistoryIndex
}

/** The history, when the slice on screen reaches the team's latest game (else nothing all-time is said). */
const liveHistory = (history: HistoryIndex | undefined, summaries: GameSummary[]): HistoryIndex | undefined => {
  const last = history?.games[history.games.length - 1]
  return last && summaries.some((s) => s.game.id === last.id) ? history : undefined
}

/**
 * Where a current hitting streak of n games stands among everyone's longest (all games): 1 + other players whose best
 * is longer, + 1 if his own earlier best is longer.
 */
export function streakRank(h: HistoryIndex, name: string, n: number): number {
  let rank = 1
  for (const other of h.batGames.keys()) if (other !== name && (hitStreaks(h, other).best?.n ?? 0) > n) rank++
  const runs = streakRuns(h.batGames.get(name) ?? [], hitTest)
  const cur = hitStreaks(h, name).current
  if (runs.some((r) => r.toId !== cur?.toId && r.n > n)) rank++
  return rank
}
/**
 * The filtered streak (games in `order`, the filter bar's slice) is his real one only when it is the same run as his
 * all-game current streak: same first and last game, same length. A date, tournament, opponent or result filter can
 * cut a streak short or skip the hitless games that broke it, and then nothing all-time may be said about it.
 */
export function isWholeStreak(h: HistoryIndex, name: string, games: Array<{ gameId: string; h: number; ab?: number; sf?: number }>, n: number): boolean {
  const all = hitStreaks(h, name).current
  if (!all || all.n !== n || !n) return false
  const ids: string[] = []
  for (let i = games.length - 1; i >= 0 && ids.length < n; i--) {
    const g = games[i]
    if (g.h > 0) ids.push(g.gameId)
    else if (!(g.ab !== undefined && g.ab === 0 && !g.sf)) break
  }
  return ids.length === n && ids[0] === all.toId && ids[n - 1] === all.fromId
}
/** Someone else's best run is just as long (2026-12-22: two players at 4 games were each 「隊上最長」). */
export const streakShared = (h: HistoryIndex, name: string, n: number): boolean => [...h.batGames.keys()].some((other) => other !== name && hitStreaks(h, other).best?.n === n)
const rankNote = (rank: number, shared: boolean) => (rank === 1 ? (shared ? '，平隊上最長' : '，有紀錄以來隊上最長') : rank <= 3 ? `，有紀錄以來隊上第 ${rank} 長` : '')

/** 里程碑 stories (「里程碑達成」 in the team's latest game first, then 「里程碑在望」), from every game; `player` narrows to one person. */
export function milestoneStories(h: HistoryIndex, roster: Player[], { player, max = 1 }: { player?: string; max?: number } = {}): Story[] {
  // (current players only for 在望; 達成 needs the latest game — milestones.ts checks both)
  const names = player ? [player] : historyPlayers(h)
  const known = new Set(roster.map((p) => p.name))
  return milestoneCandidates(h, names.filter((n) => !roster.length || known.has(n) || !!player)).slice(0, max).map((m) => ({
    id: `milestone-${m.player}-${m.key}`, kicker: m.kind === 'reached' ? '里程碑達成' : '里程碑在望', figure: milestoneFigure(m.key, m.target), tone: 'good' as const, player: m.player,
    // on the player's own card the name is already the headline
    text: player && m.text.startsWith(`${m.player} `) ? m.text.slice(m.player.length + 1) : m.text,
  }))
}

/** How many must reach the minimum before anyone is called first among them (2026-12-22: with one pitcher over 規定局數 the
 *  card said 隊內最佳 of a ranking of one, over percentile bars that ranked him lower; the charts already ask for 3). */
export const RANK_FIELD_MIN = 3
/** His place among the values that count (1 = first), or null: he has none, too few have one, or he is last (the third of
 *  three is no good news). */
function placeAmong<T>(xs: T[], me: T, key: (x: T) => number | null, dir: 'max' | 'min' = 'max'): number | null {
  const v = key(me), all = xs.map(key).filter((x): x is number => x !== null)
  if (v === null || all.length < RANK_FIELD_MIN) return null
  if (!all.some((x) => (dir === 'max' ? x < v : x > v))) return null
  return all.filter((x) => (dir === 'max' ? x > v : x < v)).length + 1
}

/** Better than the team's own number? */
const beats = (v: number | null, team: number | null, dir: 'max' | 'min') => v !== null && (team === null || (dir === 'max' ? v > team : v < team))

/** Up to `max` team stories, most interesting first, at most one per player. */
export function teamStories({ dataset, summaries, batting, pitching, params = DEFAULT_PARAMS, history }: StoryInput, max = 4): Story[] {
  const h = liveHistory(history, summaries)
  const out: Story[] = []
  const used = new Set<string>()
  const add = (s: Story) => { if (out.length >= max || (s.player && used.has(s.player))) return; out.push(s); if (s.player) used.add(s.player) }
  const order = summaries.map((s) => s.game.id)
  const games = summaries.length
  if (!games) return out

  // (W-L stories count finished games only: a game being recorded has no result yet)
  const done = finishedSummaries(summaries)
  const streak = currentStreak(summaries)
  const lastDone = done[done.length - 1]
  // (when the latest game is still being recorded, the streak's game is the latest finished one, and says so)
  const lastWord = summaries[games - 1].result === 'live' ? '最近完賽的一場' : '最近一場'
  // only good news here (the user, 2026-12-03): a winning streak, never a losing one
  if (streak && streak.n >= 2 && lastDone && streak.result === 'W') {
    add({ id: 'streak', kicker: streak.result === 'W' ? '連勝中' : '連敗中', figure: String(streak.n), tone: streak.result === 'W' ? 'good' : 'bad',
      text: streak.result === 'W' ? `目前 ${streak.n} 連勝，${lastWord} ${lastDone.runsUs}：${lastDone.runsOpp} 擊敗${lastDone.game.opponent}` : `目前 ${streak.n} 連敗，${lastWord} ${lastDone.runsUs}：${lastDone.runsOpp} 輸給${lastDone.game.opponent}` })
  }

  const byGame = hitsByGame(batting, order)
  const streaks = [...byGame].map(([name, g]) => ({ name, g, n: hitStreak(g) })).filter((s) => s.n >= 3).sort((a, b) => b.n - a.n)
  // (the all-time rank only when the slice holds his whole current streak)
  for (const s of streaks.slice(0, 1)) add({ id: `hit-${s.name}`, kicker: '連續安打', figure: String(s.n), tone: 'good', player: s.name, text: `${s.name} 連續 ${s.n} 場有安打${h && isWholeStreak(h, s.name, s.g, s.n) ? rankNote(streakRank(h, s.name, s.n), streakShared(h, s.name, s.n)) : ''}` })
  // one 里程碑 (reached in the latest game, or in reach), for someone not already in a story
  if (h) { const m = milestoneStories(h, dataset.roster, { max: 20 }).find((x) => !x.player || !used.has(x.player)); if (m) add(m) }

  // hot over the last 5 team games
  if (games >= 6) {
    const recent = new Set(order.slice(-5))
    const hot = battingLines(dataset, batting.filter((p) => recent.has(p.gameId)), params).filter((l) => l.ab >= 8 && (l.avg ?? 0) >= 0.4)
    const best = top(hot, (l) => l.avg)
    if (best) add({ id: `hot-${best.name}`, kicker: '近 5 場手感', figure: f3(best.avg), tone: 'good', player: best.name, text: `${best.name} 近 5 場 ${best.ab} 打數 ${best.h} 安，打擊率 ${f3(best.avg)}` })
  }

  const lines = battingLines(dataset, batting, params)
  // (a first place needs someone to be first of: RANK_FIELD_MIN)
  const enough = <T,>(xs: T[]) => (xs.length >= RANK_FIELD_MIN ? xs : [])
  const q = enough(qualifiedBatters(lines, games))
  const avg = top(q, (l) => l.avg)
  if (avg) add({ id: `avg-${avg.name}`, kicker: '打擊率領先', figure: f3(avg.avg), tone: 'neutral', player: avg.name, text: `${avg.name} ${avg.ab} 打數 ${avg.h} 安` })
  const ops = top(q, (l) => l.ops)
  if (ops) add({ id: `ops-${ops.name}`, kicker: 'OPS 領先', figure: f3(ops.ops), tone: 'neutral', player: ops.name, text: `${ops.name} 上壘率 ${f3(ops.obp)}・長打率 ${f3(ops.slg)}` })
  const hr = top(lines.filter((l) => l.hr > 0), (l) => l.hr)
  if (hr) add({ id: `hr-${hr.name}`, kicker: '全壘打', figure: String(hr.hr), tone: 'neutral', player: hr.name, text: hr.name })
  const sb = top(lines.filter((l) => l.sb >= 3), (l) => l.sb)
  if (sb) add({ id: `sb-${sb.name}`, kicker: '盜壘', figure: String(sb.sb), tone: 'neutral', player: sb.name, text: `${sb.name} ${sb.sb} 次盜壘成功${sb.cs ? `、${sb.cs} 次失敗` : '，還沒失手過'}` })

  const pl = pitchingLines(pitching, summaries.map((s) => s.game), params)
  const era = top(enough(qualifiedPitchers(pl, games)), (l) => l.era, 'min')
  if (era) add({ id: `era-${era.name}`, kicker: '防禦率最佳', figure: f2(era.era), tone: 'neutral', player: era.name, text: `${era.name} ${era.ipDisplay} 局` })
  const k = top(pl.filter((l) => l.k >= 5), (l) => l.k)
  if (k) add({ id: `k-${k.name}`, kicker: '三振', figure: String(k.k), tone: 'neutral', player: k.name, text: `${k.name} ${k.ipDisplay} 局` })

  if (out.length < max && done.length >= 5) {
    const last5 = done.slice(-5)
    const w = last5.filter((s) => s.result === 'W').length, l = last5.filter((s) => s.result === 'L').length
    const rs = last5.reduce((a, s) => a + s.runsUs, 0)
    if (w > l) add({ id: 'last5', kicker: '近 5 場', figure: `${w}-${l}`, tone: w > l ? 'good' : w < l ? 'bad' : 'neutral', text: `近 5 場 ${w} 勝 ${l} 敗${5 - w - l ? ` ${5 - w - l} 和` : ''}，場均得 ${(rs / 5).toFixed(1)} 分` })
  }
  return out
}

/** Up to `max` sentences about one player, from the same slice the player page shows. */

export function playerStories(name: string, { dataset, summaries, batting, pitching, params = DEFAULT_PARAMS, history }: StoryInput, max = 3): Story[] {
  const h = liveHistory(history, summaries)
  const out: Story[] = []
  const add = (s: Story) => { if (out.length < max) out.push(s) }
  const games = summaries.length
  if (!games) return out
  const order = summaries.map((s) => s.game.id)
  const lines = battingLines(dataset, batting, params)
  const me = lines.find((l) => l.name === name)
  const q = qualifiedBatters(lines, games)

  const mine = hitsByGame(batting, order).get(name) ?? []
  const streak = hitStreak(mine)
  if (streak >= 2) add({ id: 'streak', kicker: '連續安打', figure: String(streak), tone: 'good', text: `連續 ${streak} 場有安打` })
  if (h) for (const m of milestoneStories(h, dataset.roster, { player: name, max: 1 })) add({ ...m, player: undefined })

  if (me && q.some((l) => l.name === name)) {
    // (a place that is no better than the team's own number is no good news: 4 men tied for third with .167)
    const team = teamBatting(dataset, batting, params)
    const rank = (key: (l: BattingLine) => number | null, dir: 'max' | 'min' = 'max') => (beats(key(me), key(team), dir) ? placeAmong(q, me, key, dir) : null)
    const ranked: Array<{ id: string; label: string; r: number | null; fig: string; note: string }> = [
      { id: 'avg', label: '打擊率', r: rank((l) => l.avg), fig: f3(me.avg), note: `${me.ab} 打數 ${me.h} 安` },
      { id: 'ops', label: 'OPS', r: rank((l) => l.ops), fig: f3(me.ops), note: `上壘率 ${f3(me.obp)}・長打率 ${f3(me.slg)}` },
      { id: 'obp', label: '上壘率', r: rank((l) => l.obp), fig: f3(me.obp), note: `${me.bb + me.hbp} 次保送觸身` },
      { id: 'k', label: '三振率', r: rank((l) => l.kPct, 'min'), fig: me.kPct === null ? '—' : `${Math.round(me.kPct * 100)}%`, note: `${me.pa} 打席 ${me.so} 次三振` },
      { id: 'whiff', label: '揮空率', r: rank((l) => l.whiffPct, 'min'), fig: me.whiffPct === null ? '—' : `${Math.round(me.whiffPct * 100)}%`, note: `${me.swings} 次揮棒 ${me.whiffs} 次落空` },
      { id: 'risp', label: '得點圈打擊率', r: me.rispAB >= 5 ? rank((l) => (l.rispAB >= 5 ? l.rispAvg : null)) : null, fig: f3(me.rispAvg), note: `${me.rispAB} 打數 ${me.rispH} 安` },
    ]
    for (const x of ranked.filter((x) => x.r !== null && x.r <= 3).sort((a, b) => a.r! - b.r!)) {
      const low = x.id === 'k' || x.id === 'whiff'
      add({ id: x.id, kicker: `${x.label}・規定打席${placeWord(x.r!, low)}`, figure: x.fig, tone: x.r === 1 ? 'good' : 'neutral', text: x.note })
    }
  }

  if (mine.length >= 6) {
    const last = mine.slice(-5)
    const h = last.reduce((a, g) => a + g.h, 0), ab = last.reduce((a, g) => a + g.ab, 0)
    if (ab >= 8 && h / ab >= 0.3) add({ id: 'last5', kicker: '個人近 5 場', figure: f3(ab ? h / ab : null), tone: h / ab >= 0.35 ? 'good' : 'neutral', text: `${ab} 打數 ${h} 安` })
  }
  const best = mine.reduce<{ gameId: string; h: number } | null>((a, g) => (g.h >= 3 && (!a || g.h > a.h) ? g : a), null)
  if (best) {
    const g = summaries.find((s) => s.game.id === best.gameId)!.game
    add({ id: 'best', kicker: '單場最多安打', figure: String(best.h), tone: 'good', text: `${g.date.slice(5).replace('-', '/')} 對${g.opponent}` })
  }

  const pl = pitchingLines(pitching, summaries.map((s) => s.game), params)
  const p = pl.find((l) => l.name === name)
  if (p && p.outs >= 9) {
    const qp = qualifiedPitchers(pl, games)
    const isQ = qp.some((l) => l.name === name)
    // 2026-12-05 (the user: the bigger card holds about three): a pitcher's top-3 places in the team, like a batter's —
    // only where he is among the best (good news only), ranked among the pitchers who reach 規定局數
    const placed: Array<{ id: string; kicker: string; r: number; fig: string; note: string }> = []
    if (isQ) {
      // (三振 is a count, no minimum asked: his place among every pitcher)
      const team = teamPitching(pitching, params, summaries.map((s) => s.game))
      const rank = (key: (l: PitchingLine) => number | null, dir: 'max' | 'min', all = false) => placeAmong(all ? pl : qp, p, key, dir)
      const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`)
      const list: Array<{ id: string; label: string; dir: 'max' | 'min'; key: (l: PitchingLine) => number | null; fig: string; note: string }> = [
        { id: 'era', label: '防禦率', dir: 'min', key: (l) => l.era, fig: f2(p.era), note: `投 ${p.ipDisplay} 局` },
        { id: 'whip', label: 'WHIP', dir: 'min', key: (l) => l.whip, fig: f2(p.whip), note: `${p.h} 安 ${p.bb} 保送` },
        { id: 'pk', label: '三振', dir: 'max', key: (l) => l.k, fig: String(p.k), note: `${p.bf} 位打者` },
        { id: 'pkpct', label: '三振率', dir: 'max', key: (l) => l.kPct, fig: pct(p.kPct), note: `${p.bf} 位打者 ${p.k} 次三振` },
        { id: 'pbb', label: '保送率', dir: 'min', key: (l) => l.bbPct, fig: pct(p.bbPct), note: `${p.bf} 位打者 ${p.bb} 次保送` },
        { id: 'oppavg', label: '被打擊率', dir: 'min', key: (l) => l.oppAvg, fig: f3(p.oppAvg), note: `${p.ab} 打數 ${p.h} 安` },
      ]
      for (const x of list) {
        const count = x.id === 'pk'
        const r = rank(x.key, x.dir, count)
        if (r === null || r > 3 || (!count && !beats(x.key(p), x.key(team), x.dir))) continue
        const low = x.dir === 'min' && x.id !== 'era' && x.id !== 'whip'
        placed.push({ id: x.id, kicker: count ? `${x.label}隊內${r === 1 ? '最多' : placeWord(r, false)}` : `${x.label}・規定局數${placeWord(r, low)}`, r, fig: x.fig, note: x.note })
      }
    }
    // the fastest pitch, against every pitcher with a measured one
    const fastest = new Map<string, number>()
    for (const who of new Set(pitching.flatMap((r) => pitchesByPitcher(r).map((x) => x.pitcher)))) { const sp = speedSummary(pitchesOf(pitching, who)); if (sp) fastest.set(who, sp.max) }
    const mineMax = fastest.get(name)
    if (mineMax !== undefined && fastest.size >= 2) {
      const r = [...fastest.values()].filter((v) => v > mineMax).length + 1
      if (r <= 3) placed.push({ id: 'velo', kicker: r === 1 ? '最快球速隊內第一' : `最快球速隊內第 ${r}`, r, fig: String(mineMax), note: 'km/h' })
    }
    for (const x of placed.sort((a, b) => a.r - b.r)) add({ id: x.id, kicker: x.kicker, figure: x.fig, tone: x.r === 1 ? 'good' : 'neutral', text: x.note })
    if (!placed.length) add({ id: 'ip', kicker: '投球', figure: p.ipDisplay, tone: 'neutral', text: `${p.g} 場登板，${p.k} 次三振` })
  }
  return out
}
