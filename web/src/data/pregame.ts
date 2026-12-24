/**
 * 賽前近況 (2026-12-01, the user's ask: a page for the coaches before a game). For one game — by default the next one on
 * the schedule — what earlier games against that opponent say (record, their pitchers and how we hit them, their
 * batters and where they hit the ball, their last batting order), how our batters have been doing lately against the
 * whole season and against left- and right-handed pitchers, and which of our pitchers may pitch that day (投手休息表's
 * rules). Only games really played count (a scheduled or cancelled game has no rows); 隊內賽 never do.
 * Everything is read from data the site already keeps: no pitch types or locations are recorded, and an opponent's
 * names are there only where a recorder typed them, so small samples are said to be small instead of read into.
 */
import { lastOppLineup } from './opponents'
import { isIntra, withMirrors } from './intrasquad'
import { playedGames } from './filters'
import { asBattingPA } from './splits'
import { boardLine, isHitResult, lineFor, pitchTotals, summarizeGame, teamBatting, type BattingLine, type GameSummary } from './stats'
import { dirWord } from './broadcast'
import { spoken } from './gameText'
import { restBoard, type RestStatus } from './pitchRest'
import { eligibleNames, registrationFor } from './registrations'
import { seasonOfDate } from './seasons'
import { addDays, mdw, monthDay } from '../lib/dates'
import { isPA, oppBatterName, type BattingPA, type Dataset, type Game, type OppHand, type Registration } from './types'

/** fewer plate appearances than this: a line is shown but called 樣本小 */
export const PREGAME_SMALL = 5
/** how many of our last games make up 近況 */
export const RECENT_GAMES = 5
/** the counts a coach can pick for 近況 */
export const RECENT_CHOICES = [3, 5, 10] as const

/** One inning of the meetings' line score: the runs of a side, X where it was at home and never needed its half, null where it did not bat */
export type LineCell = number | 'X' | null
export interface Meetings {
  /** played games against this opponent, newest first */
  games: GameSummary[]
  w: number; l: number; t: number
  runsUs: number; runsOpp: number
  /** the meetings as one line score: every inning either side batted in, all the games added up */
  line: { us: LineCell[]; opp: LineCell[] }
}
function meetingsLine(summaries: GameSummary[]): Meetings['line'] {
  const side = (who: 'us' | 'opp') => summaries.map((s) => boardLine(s, who) as LineCell[])
  const us = side('us'), opp = side('opp')
  // (a line score is as long as the game was to be, not as it was: the innings nobody reached are not on it)
  const far = Math.max(0, ...[...us, ...opp].map((l) => l.reduce<number>((a, v, i) => (v === null ? a : i + 1), 0)))
  const sum = (lines: LineCell[][]): LineCell[] => Array.from({ length: far }, (_, i) => {
    const runs = lines.map((l) => l[i]).filter((v): v is number => typeof v === 'number')
    return runs.length ? runs.reduce((a, v) => a + v, 0) : lines.some((l) => l[i] === 'X') ? 'X' : null
  })
  return { us: sum(us), opp: sum(opp) }
}
/** The field chart's slices: five in the outfield, four in the infield (a gap goes to the slice on its side), and the
 *  mound for a ball back to the pitcher or the catcher. */
export type FieldZone = 'LF' | 'LCF' | 'CF' | 'RCF' | 'RF' | '3B' | 'SS' | '2B' | '1B' | 'P'
export const FIELD_ZONES: FieldZone[] = ['LF', 'LCF', 'CF', 'RCF', 'RF', '3B', 'SS', '2B', '1B', 'P']
/** a 落點 code (1–9 and the gap codes) to its slice: gaps go to their side, the catcher with the pitcher */
export const ZONE_OF: Record<number, FieldZone> = { 7: 'LF', 78: 'LCF', 8: 'CF', 89: 'RCF', 9: 'RF', 5: '3B', 56: 'SS', 6: 'SS', 46: '2B', 4: '2B', 34: '1B', 3: '1B', 1: 'P', 2: 'P' }
/** left, centre, right of the field as the batter looks out (up the middle: 中外野, 二游間, the pitcher and catcher) */
export type FieldSide = 'L' | 'C' | 'R'
const SIDE_OF: Record<number, FieldSide> = { 7: 'L', 78: 'L', 5: 'L', 56: 'L', 6: 'L', 8: 'C', 46: 'C', 1: 'C', 2: 'C', 89: 'R', 9: 'R', 4: 'R', 34: 'R', 3: 'R' }
export const SIDE_WORD: Record<FieldSide, string> = { L: '左半邊', C: '中間', R: '右半邊' }
export interface FieldCounts {
  zones: Record<FieldZone, number>
  sides: Record<FieldSide, number>
  /** batted balls with a 落點 */
  bip: number
}
const emptyField = (): FieldCounts => ({ zones: Object.fromEntries(FIELD_ZONES.map((z) => [z, 0])) as Record<FieldZone, number>, sides: { L: 0, C: 0, R: 0 }, bip: 0 })
function addBall(f: FieldCounts, loc: number | undefined) {
  const z = loc ? ZONE_OF[loc] : undefined
  if (!z) return
  f.zones[z]++; f.sides[SIDE_OF[loc!]]++; f.bip++
}

export interface OppPitcherScout {
  name: string
  hand?: OppHand
  /** games we faced him in */
  games: number
  /** our batting against him */
  line: BattingLine
  /** how our plate appearances against him ended: 安打, 保送 (with 觸身), 三振, everything else */
  mix: { h: number; bb: number; so: number; other: number }
  /** of the pitches recorded: not balls; the first pitch of a plate appearance not a ball; pitches per plate appearance */
  strikePct: number | null
  firstStrikePct: number | null
  pPerPA: number | null
  small: boolean
}
export interface OppBatterScout {
  /** 「第 3 棒」 (`unnamed`) for the plate appearances of a spot whose batter was never typed */
  name: string
  unnamed?: boolean
  /** his plate appearances against us (as a batting line: 打數、安打、保送、三振…) */
  line: BattingLine
  /** where his batted balls went, most first: 「左外野 3」 */
  spray: Array<{ where: string; n: number }>
  /** the same balls on the field chart */
  field: FieldCounts
  /** each plate appearance against us, newest game first: 「左外野・一安」 */
  pas: Array<{ gameId: string; date: string; where: string; result: string; hit: boolean }>
  /** his batting-order slot in the last game against us that has him */
  lastOrder?: number
  small: boolean
}
export interface FormRow {
  name: string
  recent: BattingLine
  season: BattingLine
  /** OPS in the last games against the season's: hot = 0.150 or more above, cold = 0.150 or more below (with enough plate appearances) —
   *  and hot only above the team's OPS, cold only below it (2026-12-22: a hitter at 1.000 on a .989 team read 手感冷) */
  trend: 'hot' | 'cold' | null
  vsL: BattingLine
  vsR: BattingLine
}
export interface PregameReport {
  game: Game
  meetings: Meetings
  /** runs by inning over the meetings (our runs, theirs) */
  byInning: Array<{ inning: number; us: number; opp: number }>
  /** who started for them in each meeting (their pitcher in our first plate appearance), newest first */
  starters: Array<{ date: string; name: string; hand?: OppHand }>
  /** every batted ball of theirs in the meetings, named batter or not */
  oppField: FieldCounts
  oppPitchers: OppPitcherScout[]
  oppBatters: OppBatterScout[]
  lastLineup: ReturnType<typeof lastOppLineup>
  /** our batters with a plate appearance in the last `recent` games (by recent plate appearances) */
  form: FormRow[]
  /** the team's OPS over the season's games before this one */
  teamOps: number | null
  /** the games 近況 is over, oldest first */
  recentGames: Game[]
  /** those games are the season's all: its numbers and theirs are the same ones */
  sameGames: boolean
  /** 「上季」 while the new season has no game of its own yet: its numbers are the last one's */
  seasonWord: '本季' | '上季'
  /** our last games before this one, whoever they were against, oldest first (the opening's board where we never met) */
  lastGames: GameSummary[]
  /** what our numbers here are over: the season's games before this one, and the day of the last of them */
  counted: { games: number; last?: string }
  rest: ReturnType<typeof restBoard>
}

const same = (a: string, b: string) => a.trim() === b.trim()
const played = (ds: Dataset) => playedGames(ds).filter((g) => !isIntra(g))

/** The game a coach most likely wants: the first scheduled one from today on (none: the page takes todayGame). */
export function defaultPregameGame(ds: Dataset, today: string): Game | undefined {
  const scheduled = ds.games.filter((g) => g.status === 'scheduled' && !isIntra(g)).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id.localeCompare(b.id))
  return scheduled.find((g) => g.date >= today)
}

/** Nothing on the schedule (2026-12-22): a stand-in game today, no opponent — how we stand and who may pitch now, not the
 *  last game's eve. (24:00: what was played today counts, like on 投手休息表.) */
export const todayGame = (today: string): Game => ({ id: '', date: today, time: '24:00', tournament: '', opponent: '', homeAway: '主', status: 'scheduled' })

/** Games a coach can pick: every scheduled game, then the played ones (newest first) to look back at. */
export function pregameChoices(ds: Dataset): Game[] {
  const scheduled = ds.games.filter((g) => g.status === 'scheduled' && !isIntra(g)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  return [...scheduled, ...played(ds).reverse()]
}

/** `regs`: the 報名名單 — with one for the game's cup, only its players are offered as pitchers. `live`: the games being recorded now (an
 *  earlier game of the day against the same team has no result yet: it is in no record). */
export function pregameReport(ds: Dataset, game: Game, recent: number = RECENT_GAMES, regs: Registration[] = [], live: ReadonlySet<string> = new Set()): PregameReport {
  // only what happened before this game counts (looking back at a played game shows what was known then)
  const earlier = (g: Game) => g.id !== game.id && (g.date < game.date || (g.date === game.date && (g.time ?? '') < (game.time ?? '') && !!game.time))
  const before = played(ds).filter(earlier)
  const beforeIds = new Set(before.map((g) => g.id))
  const vs = before.filter((g) => game.opponent.trim() && same(g.opponent, game.opponent)).reverse()
  const scoped: Dataset = { ...ds, games: ds.games.filter((g) => beforeIds.has(g.id)) }

  const summaries = vs.map((g) => summarizeGame(ds, g, live))
  const meetings: Meetings = {
    games: summaries,
    w: summaries.filter((s) => s.result === 'W').length, l: summaries.filter((s) => s.result === 'L').length, t: summaries.filter((s) => s.result === 'T').length,
    runsUs: summaries.reduce((a, s) => a + s.runsUs, 0), runsOpp: summaries.reduce((a, s) => a + s.runsOpp, 0),
    line: meetingsLine(summaries),
  }
  const innings = Math.max(0, ...summaries.map((s) => Math.max(s.lineUs.length, s.lineOpp.length)))
  const byInning = Array.from({ length: innings }, (_, i) => ({ inning: i + 1, us: summaries.reduce((a, s) => a + (s.lineUs[i] ?? 0), 0), opp: summaries.reduce((a, s) => a + (s.lineOpp[i] ?? 0), 0) }))
  const starters = vs.flatMap((g) => {
    const first = ds.batting.find((p) => p.gameId === g.id && p.oppPitcher?.trim())
    return first ? [{ date: g.date, name: first.oppPitcher!.trim(), ...(first.oppHand ? { hand: first.oppHand } : {}) }] : []
  })
  const oppField = emptyField()
  for (const g of vs) for (const p of ds.pitching) if (p.gameId === g.id && isPA(p)) addBall(oppField, p.loc)

  // their pitchers: our plate appearances against each (the name the recorder typed), newest hand kept
  const byPitcher = new Map<string, { hand?: OppHand; rows: BattingPA[] }>()
  for (const g of vs) for (const p of ds.batting) {
    if (p.gameId !== g.id || !p.oppPitcher?.trim()) continue
    const name = p.oppPitcher.trim()
    const e = byPitcher.get(name) ?? { rows: [] }
    if (!e.hand && p.oppHand) e.hand = p.oppHand
    e.rows.push(p)
    byPitcher.set(name, e)
  }
  const oppPitchers: OppPitcherScout[] = [...byPitcher].map(([name, e]) => {
    const line = lineFor(name, e.rows, ds.roster)
    let pitches = 0, balls = 0, firsts = 0, firstStrikes = 0, pitched = 0
    for (const r of e.rows) {
      if (!isPA(r) || !r.pitches.length) continue
      const t = pitchTotals(r.pitches)
      pitches += t.pitches; balls += t.balls; pitched++
      firsts++; if (pitchTotals(r.pitches.slice(0, 1)).balls === 0) firstStrikes++
    }
    const bb = line.bb + line.hbp
    return {
      name, ...(e.hand ? { hand: e.hand } : {}), games: new Set(e.rows.map((r) => r.gameId)).size, line,
      mix: { h: line.h, bb, so: line.so, other: Math.max(0, line.pa - line.h - bb - line.so) },
      strikePct: pitches ? (pitches - balls) / pitches : null, firstStrikePct: firsts ? firstStrikes / firsts : null, pPerPA: pitched ? pitches / pitched : null,
      small: line.pa < PREGAME_SMALL,
    }
  }).sort((a, b) => b.line.pa - a.line.pa || a.name.localeCompare(b.name))

  // their batters: our pitching rows that name him; the rows without a name by their spot in the order (2026-12-22)
  const byBatter = new Map<string, { unnamed?: boolean; rows: BattingPA[]; dates: string[]; lastOrder?: number; lastDate: string }>()
  for (const g of vs) for (const p of ds.pitching) {
    if (p.gameId !== g.id || !isPA(p)) continue
    const typed = oppBatterName(p.oppBatter), name = typed || (p.oppOrder ? `第 ${p.oppOrder} 棒` : '')
    if (!name) continue
    const e = byBatter.get(name) ?? { ...(typed ? {} : { unnamed: true }), rows: [], dates: [], lastDate: '' }
    e.rows.push({ ...asBattingPA(p), batter: name })
    e.dates.push(g.date)
    // vs is newest first: the first game seen is his last one against us
    if (!e.lastDate) e.lastDate = g.date
    if (e.lastDate === g.date && e.lastOrder === undefined && p.oppOrder) e.lastOrder = p.oppOrder
    byBatter.set(name, e)
  }
  const oppBatters: OppBatterScout[] = [...byBatter].map(([name, e]) => {
    const line = lineFor(name, e.rows, [])
    const counts = new Map<string, number>()
    for (const r of e.rows) { const w = dirWord(r.loc); if (w) counts.set(w, (counts.get(w) ?? 0) + 1) }
    const spray = [...counts].map(([where, n]) => ({ where, n })).sort((a, b) => b.n - a.n || a.where.localeCompare(b.where))
    const field = emptyField()
    for (const r of e.rows) addBall(field, r.loc)
    const pas = e.rows.map((r, i) => ({ gameId: r.gameId, date: e.dates[i], where: dirWord(r.loc), result: r.result, hit: isHitResult(r.result) }))
    return { name, ...(e.unnamed ? { unnamed: true } : {}), line, spray, field, pas, ...(e.lastOrder ? { lastOrder: e.lastOrder } : {}), small: line.pa < PREGAME_SMALL }
  }).sort((a, b) => (a.lastOrder ?? 99) - (b.lastOrder ?? 99) || b.line.pa - a.line.pa || a.name.localeCompare(b.name))

  // our batters: the last `recent` games before this one against the season so far
  // (before a new season's first game: the last one's numbers — a game on 1/3 has no 本季 of its own yet)
  const own = seasonOfDate(game.date)
  const season = !before.length || before.some((g) => seasonOfDate(g.date) === own) ? own : seasonOfDate(before[before.length - 1].date)
  const seasonGames = before.filter((g) => seasonOfDate(g.date) === season)
  const recentGames = before.slice(-Math.max(1, recent))
  const recentIds = new Set(recentGames.map((g) => g.id)), seasonIds = new Set(seasonGames.map((g) => g.id))
  const teamOps = teamBatting(ds, ds.batting.filter((p) => seasonIds.has(p.gameId))).ops
  const names = [...new Set(ds.batting.filter((p) => recentIds.has(p.gameId) && p.batter).map((p) => p.batter))]
  const form: FormRow[] = names.map((name) => {
    const mine = ds.batting.filter((p) => p.batter === name)
    const recent = lineFor(name, mine.filter((p) => recentIds.has(p.gameId)), ds.roster)
    const seasonRows = mine.filter((p) => seasonIds.has(p.gameId))
    const seasonLine = lineFor(name, seasonRows, ds.roster)
    const diff: number = recent.ops !== null && seasonLine.ops !== null && recent.pa >= PREGAME_SMALL * 2 ? recent.ops - seasonLine.ops : 0
    const now = recent.ops ?? 0, team = teamOps ?? 0
    return {
      name, recent, season: seasonLine, trend: (diff >= 0.15 && now > team ? 'hot' : diff <= -0.15 && now < team ? 'cold' : null) as FormRow['trend'],
      vsL: lineFor(name, seasonRows.filter((p) => p.oppHand === 'L'), ds.roster), vsR: lineFor(name, seasonRows.filter((p) => p.oppHand === 'R'), ds.roster),
    }
  }).sort((a, b) => b.recent.pa - a.recent.pa || a.name.localeCompare(b.name))

  // pitchers on the game's day, from the games before it — a 隊內賽 too: the arm threw those pitches —; not someone the cup's
  // 報名名單 does not have
  const arms = withMirrors(ds)
  const board = restBoard({ ...arms, games: playedGames(arms).filter(earlier) }, game.date), reg = registrationFor(regs, game)
  const registered = (list: RestStatus[]) => { const ok = new Set(eligibleNames(list.map((s) => s.name), reg)); return list.filter((s) => ok.has(s.name)) }

  return {
    game, meetings, byInning, starters, oppField, oppPitchers, oppBatters,
    lastLineup: lastOppLineup(scoped, game.opponent),
    form, teamOps, recentGames,
    sameGames: recentGames.length === seasonGames.length && recentGames.every((g) => seasonIds.has(g.id)), seasonWord: season === own ? '本季' : '上季',
    lastGames: before.slice(-RECENT_GAMES).map((g) => summarizeGame(ds, g, live)),
    counted: { games: seasonGames.length, ...(before.length ? { last: before[before.length - 1].date } : {}) },
    rest: { available: registered(board.available), resting: registered(board.resting), idle: eligibleNames(board.idle, reg) },
  }
}

/** One pitcher on the 投手可用度 timeline: his pitches each day of the last `days` days up to the game, the days the
 *  rules ask him to rest, and whether he may pitch on the game's day. */
export interface TimelineRow {
  name: string
  available: boolean
  /** first day he may pitch (the game's day when available) */
  earliest: string
  reason?: string
  /** `unknown`: plate appearances of that day without their pitches (the count is too low) */
  cells: Array<{ date: string; pitches?: number; unknown?: boolean; rest: boolean }>
}
export function pitchTimeline(rest: PregameReport['rest'], date: string, days = 14): TimelineRow[] {
  const dates = Array.from({ length: days }, (_, i) => addDays(date, i - days + 1))
  const row = (s: RestStatus): TimelineRow => {
    const last = s.days.reduce((a, x) => (x.date > a ? x.date : a), '')
    return {
      name: s.name, available: s.available, earliest: s.earliest, ...(s.reason ? { reason: s.reason } : {}),
      cells: dates.map((d) => {
        const day = s.days.find((x) => x.date === d)
        // (two days in a row keep him out as well, however few his pitches: he rests until the day he may throw again)
        const rest = s.days.some((x) => x.date < d && d < x.until) || (!s.available && last !== '' && d > last && d < s.earliest)
        return { date: d, ...(day ? { pitches: day.pitches, ...(day.unknownPAs ? { unknown: true } : {}) } : {}), rest }
      }),
    }
  }
  return [...rest.available, ...rest.resting].map(row).filter((r) => r.cells.some((c) => c.pitches !== undefined || c.rest) || !r.available)
}

/** A point of 賽前重點: a tag and its lines — one line per kind of thing (手感熱 and 手感冷, who rests and who may pitch:
 *  never run together in one sentence, the user's call 2026-12-01) —, the part worth reading first marked `b`. */
export type PointPart = { t: string; b?: boolean }
export interface PregamePoint { tag: '打線' | '手感' | '投手' | '開局' | '守備'; lines: PointPart[][] }
const HAND_WORD: Record<OppHand, string> = { L: '左投', R: '右投' }
const avg3 = (v: number | null) => (v === null ? '—' : v.toFixed(3).replace(/^0/, ''))
/** 「右投林」, and 「右投 1 號」 for one the recorder wrote by his number (「右投1先發」 read as a slip) */
const handAnd = (hw: string, name: string) => { const who = spoken(name); return who === name ? `${hw}${who}` : `${hw} ${who}` }
/** What the numbers say before the game, in a few sentences: ours first (打線, 手感, 投手), then theirs (開局, 守備).
 *  A line is only written when the numbers carry it. */
export function pregamePoints(r: PregameReport): PregamePoint[] {
  const out: PregamePoint[] = []
  const st = r.starters[0]
  if (st?.hand) {
    const hw = HAND_WORD[st.hand]
    const all = r.starters.length > 1 && r.starters.every((x) => x.name === st.name)
    const best = r.form.map((f) => ({ f, l: st.hand === 'L' ? f.vsL : f.vsR })).filter((x) => x.l.pa >= PREGAME_SMALL && x.l.avg !== null)
      .sort((a, b) => (b.l.avg ?? 0) - (a.l.avg ?? 0)).slice(0, 3)
    out.push({ tag: '打線', lines: [
      [{ t: all ? `前 ${r.starters.length} 次交手都由` : '上次交手由' }, { t: handAnd(hw, st.name), b: true }, { t: '先發。' }],
      ...(best.length ? [[{ t: `我隊${r.seasonWord}對${hw}最好：` }, { t: best.map((x) => `${x.f.name} ${avg3(x.l.avg)}`).join('、') }, { t: '。' }]] : []),
    ] })
  }
  const hot = r.form.filter((f) => f.trend === 'hot').map((f) => f.name), cold = r.form.filter((f) => f.trend === 'cold').map((f) => f.name)
  if (hot.length || cold.length) out.push({ tag: '手感', lines: [
    ...(hot.length ? [[{ t: '手感熱：' }, { t: hot.join('、'), b: true }]] : []),
    ...(cold.length ? [[{ t: '手感冷：' }, { t: cold.join('、') }]] : []),
  ] })
  const resting = r.rest.resting, avail = r.rest.available.map((s) => s.name).concat(r.rest.idle)
  if (resting.length) {
    const s = resting[0], last = s.days[s.days.length - 1]
    const list = (xs: string[]) => `${xs.slice(0, 4).join('、')}${xs.length > 4 ? ` 等 ${xs.length} 人` : ''}`
    out.push({ tag: '投手', lines: [
      [{ t: '休息中：' }, { t: `${s.name}（${last ? `${monthDay(last.date)} 投 ${last.pitches} 球，` : ''}${mdw(s.earliest)}起可投）`, b: true }, ...(resting.length > 1 ? [{ t: `、${resting.slice(1).map((x) => x.name).join('、')}` }] : [])],
      ...(avail.length ? [[{ t: '可以投：' }, { t: list(avail) }]] : []),
    ] })
  } else if (avail.length) out.push({ tag: '投手', lines: [[{ t: '投手都可以投', b: true }, { t: `：${avail.slice(0, 4).join('、')}${avail.length > 4 ? ` 等 ${avail.length} 人` : ''}` }]] })
  const top = [...r.byInning].sort((a, b) => b.opp - a.opp)[0]
  if (top && r.meetings.runsOpp >= 2 && top.opp / r.meetings.runsOpp >= 0.4) out.push({ tag: '開局', lines: [[
    { t: `對方對我隊的 ${r.meetings.runsOpp} 分裡，` }, { t: `有 ${top.opp} 分在第 ${top.inning} 局`, b: true }, { t: '。' },
  ]] })
  const f = r.oppField
  if (f.bip >= 10) {
    const side = (['L', 'C', 'R'] as const).reduce((a, b) => (f.sides[b] > f.sides[a] ? b : a), 'L' as FieldSide)
    const pct = Math.round((f.sides[side] / f.bip) * 100)
    if (pct >= 50) out.push({ tag: '守備', lines: [[{ t: `對方 ${f.bip} 顆打進場內的球，` }, { t: `${f.sides[side]} 顆（${pct}%）打向${SIDE_WORD[side]}`, b: true }, { t: '。' }]] })
  }
  return out
}
