/**
 * 計分板 (2026-12-24, the art direction the user picked): what the board of 即時比分, of 大螢幕 and of a game's page shows, and
 * what happened between two saves of the recorder's — who ran from which base to which, where the ball went, who came home —,
 * so that the board can play it (lib/scoreMotion works out every moment of it, components/live draws it).
 *
 * Pure. The recording page saves the whole state every few seconds; nothing here asks it for more: a play is the row that was not
 * there a moment ago, followed by record/timeline the way the 文字轉播 follows it. What cannot be followed is not guessed: the
 * score still changes, the runners just stand where they are now.
 */
import { HIT_BASE_COUNT, isNoBatter, isPA, isPlaced, oppBatterName, type BattingPA, type PitchingPA, type PlayEvent } from './types'
import { hitWhere } from './gameText'
import { oppErrorCount, ourErrorCount } from './errors'
import { tookThird } from './strikeouts'
import { latestItem, liveRow, liveSourceOf, wordsOf, type FeedHalf, type FeedItem, type FeedSide, type PlayWords } from './broadcast'
import { boardLine, type GameSummary } from './stats'
import { count, offense, score, weBatTop, type RecordState } from '../record/model'
import { inferHalf, midOf, reachedOn, stepAfter, type End, type Step } from '../record/timeline'
import { gameOverNow, halfPlayed } from '../record/upNext'

type Row = BattingPA | PitchingPA
/** 0 = the visitors (they bat in the top half, their row is the first), 1 = the home team */
export type Half2 = 0 | 1
export type Spot = 0 | 1 | 2 | 3 | 4

/** Someone on base: what stands in his disc (ours: the jersey number, theirs: the batting order). */
export interface BoardRunner { key: string; n: string; base: 1 | 2 | 3 }
/** `line`: null = not reached yet, 'X' = a home half that was not needed */
export interface BoardSide { runs: number; line: Array<number | 'X' | null>; h: number; e: number }
export interface BoardState {
  half: Half2; inning: number
  /** how many innings the board has room for */
  innings: number
  sides: [BoardSide, BoardSide]
  us: Half2
  outs: number; balls: number; strikes: number
  runners: BoardRunner[]
  last: PlayWords
  /** the last play was our pitcher's strikeout: his of today, the newest last (true = the batter took the third strike) */
  ks: boolean[]
  over: boolean
  /** 保留比賽: put off to another day, so nobody is at bat now */
  held?: boolean
}

/** Everything about one moment of a game being recorded. */
export interface BoardView { s: RecordState; feed: FeedHalf[]; board: BoardState; opts: BoardOpts }
export interface BoardOpts {
  /** a player's jersey number */
  num: (name: string) => string | undefined
  regulation: number
}

const halfNo = (h: 'top' | 'bottom'): Half2 => (h === 'top' ? 0 : 1)
const halfOf = (s: RecordState, side: FeedSide): Half2 => ((side === 'us') === weBatTop(s) ? 0 : 1)
const rowsOf = (s: RecordState, side: FeedSide): Row[] => (side === 'us' ? s.batting : s.pitching)
const key = (side: FeedSide, row: number) => `${side}:${row}`
const isHit = (r: Row) => r.result in HIT_BASE_COUNT

/** What a runner's disc says: his number — an opponent the recorder wrote by it too —, else an opponent's place in the order. One of ours
 *  without a number: the first character of his name. */
function tagOf(s: RecordState, side: FeedSide, row: Row | undefined, name: string, num: BoardOpts['num']): string {
  if (side === 'us') return num(name) ?? name.slice(0, 1)
  const p = row as PitchingPA | undefined, theirs = p?.runner || oppBatterName(p?.oppBatter)
  return (s.intra && theirs ? num(theirs) : undefined) ?? (/^\d{1,3}$/.test(theirs) ? theirs : p?.oppOrder ? String(p.oppOrder) : '')
}

/** The last play in the board's words; our pitcher's strikeout is his (「楊家賢 三振 8 棒」) and brings his 三振牌. */
function lastOf(s: RecordState, it: FeedItem | null): { last: PlayWords; ks: boolean[] } {
  const row = it?.kind === 'pa' && it.side === 'opp' && it.result === '三振' ? s.pitching[it.row] : undefined
  if (!row?.pitcher || it?.kind !== 'pa' || it.words.what.startsWith('不死')) return { last: wordsOf(it), ks: [] }
  const his = s.pitching.slice(0, it.row + 1).filter((p) => p.pitcher === row.pitcher && p.result === '三振')
  return { last: { who: row.pitcher, what: `三振 ${it.words.who}`, back: his.length > 1 ? `今天第 ${his.length} 個三振` : '' }, ks: his.map((p) => tookThird(p.pitches)) }
}

/** The board of a game being recorded. */
export function boardOf(s: RecordState, feed: FeedHalf[], opts: BoardOpts): BoardState {
  const sc = score(s), side = offense(s), top = weBatTop(s), c = count(s.pitches)
  const inPlay = halfPlayed(s, sc, opts.regulation), over = gameOverNow(s, sc, opts.regulation)
  // (after the last out the recording page has already gone on to the next half, until 結束比賽 is tapped: no column for it,
  // and a home half that was not needed reads X)
  const ended = !inPlay && s.half === 'top' && s.inning > 1
  const reached = (i: number, half: Half2) => i + 1 < s.inning || (i + 1 === s.inning && (half === 0 || s.half === 'bottom'))
  const lineOf = (line: number[], half: Half2): BoardSide['line'] => (ended ? line.slice(0, s.inning - 1) : line).map((v, i) => (!inPlay && half === 1 && s.half === 'bottom' && i + 1 === s.inning ? 'X' : reached(i, half) ? v : null))
  const ours: BoardSide = { runs: sc.us, line: lineOf(sc.lineUs, top ? 0 : 1), h: s.batting.filter(isHit).length, e: ourErrorCount(s.pitching) + (side === 'opp' ? s.extras.errors?.length ?? 0 : 0) }
  const theirs: BoardSide = { runs: sc.opp, line: lineOf(sc.lineOpp, top ? 1 : 0), h: s.pitching.filter(isHit).length, e: oppErrorCount(s.batting) + (side === 'us' ? s.extras.oppErrors?.length ?? 0 : 0) }
  return {
    half: halfNo(s.half), inning: s.inning, innings: ended ? Math.max(s.inning - 1, opts.regulation) : Math.max(sc.lineUs.length, opts.regulation),
    sides: top ? [ours, theirs] : [theirs, ours], us: top ? 0 : 1,
    outs: s.outs, balls: c.balls, strikes: c.strikes,
    runners: over ? [] : s.runners.map((r) => ({ key: key(r.side, r.row), n: tagOf(s, r.side, rowsOf(s, r.side)[r.row], r.name, opts.num), base: r.base })),
    ...lastOf(s, latestItem(feed)), over, ...(s.suspended ? { held: true } : {}),
  }
}
export const viewOf = (s: RecordState, feed: FeedHalf[], opts: BoardOpts): BoardView => ({ s, feed, opts, board: boardOf(s, feed, opts) })

/** The board of a finished game (the FINAL board of 即時比分, a game's page). */
export function finalBoard(g: GameSummary, last: PlayWords = { who: '', what: '', back: '' }): BoardState {
  const innings = Math.max(g.lineUs.length, g.lineOpp.length, g.game.innings ?? 0), away = g.game.homeAway === '客'
  // (the site's one rule for a line score: X, or an empty plate for a half nobody batted)
  const lineOf = (side: 'us' | 'opp'): BoardSide['line'] => { const l = boardLine(g, side); return Array.from({ length: innings }, (_, i) => l[i] ?? null) }
  const ours: BoardSide = { runs: g.runsUs, line: lineOf('us'), h: g.hitsUs, e: g.errorsUs }
  const theirs: BoardSide = { runs: g.runsOpp, line: lineOf('opp'), h: g.hitsOpp, e: g.errorsOpp }
  return { half: 1, inning: innings, innings, sides: away ? [ours, theirs] : [theirs, ours], us: away ? 0 : 1, outs: 0, balls: 0, strikes: 0, runners: [], last, ks: [], over: true }
}

/* ------------------------------------------------------------------ the photo card */

/** A home run, or the play that ended the game: the batter's photo over 本打席 until the next batter's first pitch. */
export interface HeroCard { key: string; big: string; small: string; name: string; facts: string[]; slam: boolean; walkoff: boolean }
const WALKOFF: Record<string, string> = { 一安: '安打', 內安: '安打', 二安: '安打', 場地二安: '安打', 三安: '安打', 全壘打: '全壘打', 保送: '四壞球', 故四: '四壞球', 觸身: '觸身球', 犧飛: '犧牲飛球', 犧觸: '犧牲短打' }
const HR_NAME = ['', '陽春', '兩分', '三分', '滿貫']

/** How many runs the winners were behind at the worst of it (from the score after each scoring play). */
function wasBehind(feed: FeedHalf[], us: Half2): number {
  let worst = 0
  for (const h of feed) for (const it of h.items) if ('score' in it && it.score) worst = Math.max(worst, us === 0 ? it.score.home - it.score.away : it.score.away - it.score.home)
  return worst
}
/** The card that stands on the page now; null once the next batter has seen a pitch. Our batters only (隊內賽: either side's). */
export function heroOf({ s, feed, board }: BoardView): HeroCard | null {
  const it = latestItem(feed)
  if (it?.kind !== 'pa' || s.suspended || (!board.over && (s.pitches.length > 0 || !!s.plays?.length))) return null
  const row = rowsOf(s, it.side)[it.row]
  if (!row || (it.side === 'opp' && !(s.intra && oppBatterName((row as PitchingPA).oppBatter)))) return null
  const half = halfOf(s, it.side), rbi = row.rbi ?? 0, hr = row.result === '全壘打'
  const walkoff = board.over && half === 1 && it.runs > 0 && board.sides[1].runs > board.sides[0].runs && row.result in WALKOFF
  if (!hr && !walkoff) return null
  const where = hitWhere(row.loc), behind = walkoff ? wasBehind(feed, half) : 0
  return {
    key: it.key, name: it.side === 'us' ? (row as BattingPA).batter : oppBatterName((row as PitchingPA).oppBatter),
    big: walkoff ? '再見' : HR_NAME[Math.min(4, Math.max(1, rbi || it.runs))], small: hr ? '全壘打' : WALKOFF[row.result],
    facts: [where, hr && it.hrNo ? `本季第 ${it.hrNo} 支` : '', rbi ? `${rbi} 分打點` : '', behind > 1 ? `落後 ${behind} 分逆轉` : ''].filter(Boolean),
    slam: hr && rbi === 4, walkoff,
  }
}

/* ------------------------------------------------------------------ one play */

/** One man's way round the bases on this play: 0 = the plate, 4 = home again. `out`: put out at `to`. */
export interface SceneRun { key: string; n: string; from: Spot; to: Spot; out?: boolean }
export interface PlayScene {
  key: string
  from: BoardState; to: BoardState
  run: SceneRun[]; stay: BoardRunner[]
  /** where the ball came down on the board's 200 × 184 field, and how much its way bends */
  ball: { x: number; y: number; arc: number } | null
  hr: boolean
  /** a third strike */
  k: boolean
  /** the sides change with this play */
  change: boolean
  /** the game ends with it */
  final: boolean
  /** the plate appearance as it ended, for 本打席 (null: a runner's play, the batter is still up) */
  ended: { pitches: string[]; speeds?: Array<number | null>; what: string } | null
  hero: HeroCard | null
}

/** The fielders' spots on the board's field, home at (100, 168), the fence at (8, 76) – (100, 20) – (192, 76). */
const LAND: Record<number, [number, number]> = { 7: [42, 62], 78: [66, 42], 8: [100, 36], 89: [134, 42], 9: [158, 62], 5: [60, 112], 56: [66, 98], 6: [80, 84], 46: [100, 80], 4: [120, 84], 34: [134, 98], 3: [140, 112], 1: [100, 120], 2: [98, 152] }
const OVER: Record<number, [number, number]> = { 7: [34, 22], 78: [64, 10], 8: [100, 7], 89: [136, 10], 9: [166, 22] }
const BEND: Record<string, number> = { F: 15, P: 11, L: 6, G: 2, B: 1 }
const ballOf = (r: Row): PlayScene['ball'] => {
  const at = r.loc ? (r.result === '全壘打' ? OVER[r.loc] : undefined) ?? LAND[r.loc] : undefined
  return at ? { x: at[0], y: at[1], arc: r.result === '全壘打' ? 20 : BEND[r.traj ?? ''] ?? 8 } : null
}
/** Who runs for this row, by name (ours): the man the recording page has on the base — a 臨時代跑 is written on him alone, not on the row —,
 *  else the row's own runner, else its batter. */
const manOn = (rows: Row[], side: FeedSide, row: number, ...states: RecordState[]): string => {
  if (side !== 'us') return ''
  const r = rows[row] as BattingPA
  return states.flatMap((s) => s.runners).find((x) => x.side === side && x.row === row)?.name || r.runner || r.batter
}
const outSpot = (e: PlayEvent | undefined): Spot | undefined => (e?.outAt === undefined ? undefined : e.outAt === 'home' ? 4 : e.outAt)

/** More plate appearances than this in one read, or more than this many of either side's rows: the page was asleep for a while —
 *  the board just shows how it stands. */
const AT_ONCE = 2, ROWS_AT_ONCE = 4

/** The step of the timeline that is this row (null: the half cannot be followed). */
function stepOf(s: RecordState, side: FeedSide, i: number): Step | null {
  const rows = rowsOf(s, side), inning = rows[i].inning, tl = side === 'us' ? 'bat' : 'pit'
  const idx = rows.flatMap((r, k) => (r.inning === inning && !isNoBatter(r) ? [k] : []))
  const half = offense(s) === side && s.inning === inning ? inferHalf([...rows, liveRow(liveSourceOf(s), side, inning)], [...idx, rows.length], tl) : inferHalf(rows, idx, tl)
  return half?.steps.find((x) => x.index === i) ?? null
}

/** Where a man on base when the row began is after it: the plays between pitches, then the batted ball. */
function waysOf(step: Step, row: Row, start: Array<{ row: number; base: number }>): Array<{ row: number; from: Spot; to: Spot; out?: boolean }> {
  const mid = midOf(step), events = row.events ?? []
  return start.map(({ row: r, base }) => {
    const from = base as Spot, end: End | undefined = step.dest[r], on = mid.find((o) => o.row === r)?.base
    if (end === 'home') return { row: r, from, to: 4 }
    // (put out on the play: at the base the recorder said, else the next one)
    if (end === 'out') return { row: r, from, to: outSpot(events.find((e) => e.play && e.to === 'out' && !e.batter && e.from === on)) ?? (Math.min(4, (on ?? base) + 1) as Spot), out: true }
    if (typeof end === 'number') return { row: r, from, to: end }
    const m = step.moves.filter((x) => x.row === r).at(-1)
    if (m?.to === 'home') return { row: r, from, to: 4 }
    if (m?.to === 'out') return { row: r, from, to: outSpot(m) ?? (m.kind === 'pk' ? m.from : Math.min(4, m.from + 1) as Spot), out: true }
    return { row: r, from, to: from }
  })
}

const homesOf = (run: SceneRun[]) => run.filter((r) => r.to === 4 && !r.out).length
const same = (a: PlayEvent, b: PlayEvent) => a.at === b.at && a.kind === b.kind && a.from === b.from && a.to === b.to
const itemAt = (feed: FeedHalf[], k: string): FeedItem | null => { for (const h of feed) for (const it of h.items) if (it.key === k) return it; return null }

/** The board after a play that is not the newest one: worked out from the one before it (the newest one's is the real thing). */
function boardAfter(from: BoardState, half: Half2, d: { runs: number; hit: boolean; outs: number; runners: BoardRunner[]; change: boolean; last: PlayWords; ks: boolean[] }): BoardState {
  const sides = from.sides.map((x, i) => (i !== half ? x : { ...x, runs: x.runs + d.runs, h: x.h + (d.hit ? 1 : 0), line: x.line.map((v, k) => (k + 1 === from.inning ? (Number(v) || 0) + d.runs : v)) })) as [BoardSide, BoardSide]
  const next: BoardState = { ...from, sides, last: d.last, ks: d.ks, balls: 0, strikes: 0, outs: d.change ? 0 : d.outs, runners: d.change ? [] : d.runners }
  return d.change ? turned(next, half === 1 ? from.inning + 1 : from.inning, half === 1 ? 0 : 1) : next
}
const turned = (b: BoardState, inning: number, half: Half2): BoardState => ({ ...b, inning, half, sides: b.sides.map((x, i) => (i === half ? { ...x, line: x.line.map((v, k) => (k + 1 === inning ? v ?? 0 : v)) } : x)) as [BoardSide, BoardSide] })

/**
 * What happened between two reads of the same game, a scene a play, the oldest first. [] when there is nothing to play: another
 * pitch, a substitution, a play taken back or put right, a phone that was asleep for an inning. The last scene ends on `b` itself.
 */
export function playsBetween(a: BoardView, b: BoardView): PlayScene[] {
  const A = a.s, B = b.s
  if (A.game.id !== B.game.id || A.suspended || B.suspended || a.board.over) return []
  const dB = B.batting.length - A.batting.length, dP = B.pitching.length - A.pitching.length
  if (dB < 0 || dP < 0 || dB + dP > ROWS_AT_ONCE) return []
  const fresh = [...Array.from({ length: dB }, (_, k) => ({ side: 'us' as FeedSide, i: A.batting.length + k })), ...Array.from({ length: dP }, (_, k) => ({ side: 'opp' as FeedSide, i: A.pitching.length + k }))]
    .filter(({ side, i }) => isPA(rowsOf(B, side)[i]))
    .map((x) => ({ ...x, ord: rowsOf(B, x.side)[x.i].inning * 2 + halfOf(B, x.side) })).sort((x, y) => x.ord - y.ord || x.i - y.i)
  if (!fresh.length) { const one = runnersOnly(a, b); return one ? [one] : [] }
  if (fresh.length > AT_ONCE || fresh[0].ord < A.inning * 2 + halfNo(A.half)) return []

  const out: PlayScene[] = []
  let from = a.board
  for (const [n, f] of fresh.entries()) {
    const rows = rowsOf(B, f.side), r = rows[f.i], half = halfOf(B, f.side), step = stepOf(B, f.side, f.i), newest = n === fresh.length - 1
    // (the sides had changed with nothing to show for it)
    if (from.half !== half || from.inning !== r.inning) from = turned({ ...from, outs: 0, balls: 0, strikes: 0, runners: [] }, r.inning, half)
    const tag = (row: number) => tagOf(B, f.side, rows[row], manOn(rows, f.side, row, A, B), b.opts.num)
    // (where they stood on the board a moment ago; the 突破僵局 runners put on since then are the row's own)
    const already = n === 0 && offense(A) === f.side && A.inning === r.inning && !rows.slice(rowsOf(A, f.side).length, f.i).some(isPlaced)
    const start = already ? A.runners.filter((x) => x.side === f.side).map((x) => ({ row: x.row, base: x.base })) : step?.before ?? []
    const ways = step ? waysOf(step, r, start) : []
    const run: SceneRun[] = ways.filter((w) => w.to !== w.from || w.out).map((w) => ({ key: key(f.side, w.row), n: tag(w.row), from: w.from, to: w.to, ...(w.out ? { out: true } : {}) }))
    if (step) {
      const mark = (r.events ?? []).find((e) => e.play && e.batter && e.to === 'out')
      const to: Spot | null = step.batter === 'home' ? 4 : typeof step.batter === 'number' ? step.batter : reachedOn(r.result) ? outSpot(mark) ?? 1 : null
      if (to) run.push({ key: key(f.side, f.i), n: tag(f.i), from: 0, to, ...(step.batter === 'out' ? { out: true } : {}) })
    }
    const next = newest ? null : fresh[n + 1], change = newest ? B.inning * 2 + halfNo(B.half) !== f.ord : next!.ord !== f.ord
    const it = itemAt(b.feed, `${f.side}:${f.i}`), said = newest ? { last: b.board.last, ks: b.board.ks } : lastOf(B, it)
    const on = step ? stepAfter(step).map((o) => ({ key: key(f.side, o.row), n: tag(o.row), base: o.base })) : from.runners
    const to = newest ? b.board : boardAfter(from, half, { runs: homesOf(run), hit: isHit(r), outs: (r.outsBefore ?? 0) + (step?.outs.length ?? 0), runners: on, change, ...said })
    // (runs the runners' ways do not explain: the board stays right, nothing is played wrong)
    if (to.sides[half].runs < from.sides[half].runs + homesOf(run)) return []
    out.push({
      key: key(f.side, f.i), from, to, run, stay: step ? ways.filter((w) => w.to === w.from && !w.out).map((w) => ({ key: key(f.side, w.row), n: tag(w.row), base: w.from as 1 | 2 | 3 })) : from.runners,
      ball: ballOf(r), hr: r.result === '全壘打', k: r.result === '三振', change, final: !from.over && to.over,
      ended: { pitches: r.pitches ?? [], ...(r.speeds ? { speeds: r.speeds } : {}), what: endWord(r) }, hero: newest ? heroOf(b) : null,
    })
    from = to
  }
  return out
}

/** How the plate appearance ended, under its last pitch: 「安打」「三振」「出局」. */
const END: Record<string, string> = { 一安: '安打', 內安: '內野安打', 二安: '二壘安打', 場地二安: '二壘安打', 三安: '三壘安打', 全壘打: '全壘打', 三振: '三振', 保送: '保送', 故四: '保送', 觸身: '觸身球', 失誤: '失誤上壘', 野選: '野選', 妨礙: '妨礙', 犧觸: '犧牲短打', 犧飛: '犧牲飛球', 雙殺: '雙殺' }
export const endWord = (r: { result: string }): string => END[r.result] ?? '出局'

/** No new plate appearance: a steal, a wild pitch, a pickoff… while the batter stays up, or the third out on the bases. */
function runnersOnly(a: BoardView, b: BoardView): PlayScene | null {
  const A = a.s, B = b.s, side = offense(A), at = A.inning * 2 + halfNo(A.half), change = B.inning * 2 + halfNo(B.half) !== at
  const rows = rowsOf(B, side), on = A.runners.filter((x) => x.side === side).map((x) => ({ row: x.row, from: x.base as Spot, now: x.base as Spot, out: false, done: false }))
  const tag = (row: number) => tagOf(B, side, rows[row], manOn(rows, side, row, A, B), b.opts.num)
  if (!change) {
    const had = A.plays ?? [], has = B.plays ?? []
    if (has.length <= had.length || !had.every((e, i) => same(e, has[i]))) return null
    for (const e of has.slice(had.length)) {
      const who = on.find((x) => !x.done && x.now === e.from)
      if (!who) return null
      if (e.to === 'out') { who.out = who.done = true; who.now = outSpot(e) ?? (e.kind === 'pk' ? e.from : Math.min(4, e.from + 1) as Spot) } else { who.now = e.to === 'home' ? 4 : e.to; who.done = e.to === 'home' }
    }
  } else {
    // the third out between pitches: the live text names the runner
    const it = b.feed.find((h) => h.inning === A.inning && h.half === A.half)?.items.filter((x) => x.kind !== 'sub').at(-1)
    const who = A.outs === 2 && it?.kind === 'event' && it.ran.length === 1 && it.ran[0].to === 'out' ? on.find((x) => x.row === it.ran[0].row) : undefined
    if (!who) return null
    who.out = who.done = true
    who.now = it!.kind === 'event' && it!.words.what.startsWith('牽制') ? who.from : (Math.min(4, who.from + 1) as Spot)
  }
  const run: SceneRun[] = on.filter((x) => x.now !== x.from || x.out).map((x) => ({ key: key(side, x.row), n: tag(x.row), from: x.from, to: x.now, ...(x.out ? { out: true } : {}) }))
  const half = halfNo(A.half)
  if (!run.length || b.board.sides[half].runs < a.board.sides[half].runs + homesOf(run)) return null
  return {
    key: `${side}:run:${rows.length}:${B.plays?.length ?? 0}`, from: a.board, to: b.board, run, stay: on.filter((x) => x.now === x.from && !x.out).map((x) => ({ key: key(side, x.row), n: tag(x.row), base: x.from as 1 | 2 | 3 })),
    ball: null, hr: false, k: false, change, final: !a.board.over && b.board.over, ended: null, hero: null,
  }
}
