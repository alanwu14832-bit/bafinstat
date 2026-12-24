/**
 * 本打席 (2026-12-24): what the strip under the board says about the man at the plate — his number and photo, his season, today, every
 * pitch with the count after it — and, while they bat, about our pitcher. Pure: a recording state in, words and figures out. While a
 * play is being shown on the board the strip stays on the man who has just made it (`stateAt`), then the next one takes his place.
 */
import { HIT_BASE_COUNT, isPA, OPP_BATS_LABEL, OPP_HAND_LABEL, oppBatterName, type BattingPA, type PitchingPA, type PlayEvent } from './types'
import { batterRowsToday, basesLine, oppPitcherToday, oppStintRows, pitcherToday, pitchList, runnerShort, spoken } from './broadcast'
import { ipDisplay, pitchingLines, type BattingLine } from './stats'
import { gridCell, type GridTone } from './gameText'
import { pitchesOf, speedFacts } from './speeds'
import { seasonLine, type LiveContext } from './liveFacts'
import { f3 } from '../lib/fmt'
import { liveSplit, offense, oppBatterOf, oppPitchCount, speedAsked, type RecordState } from '../record/model'
import { onDeckOf, type UpBatter } from '../record/upNext'

type Row = BattingPA | PitchingPA
/** A pitch, or what a runner did between two of them. `tone`: the colour over it. */
export interface AtBatMark {
  key: string; tone: 'ball' | 'strike' | 'play' | 'run'
  word: string
  /** under it: the count after the pitch, or where the runner got to */
  foot: string
  /** the plate appearance's own end stands under its last pitch */
  end?: boolean
  kmh?: number | null
  /** the whole sentence, for a screen reader and a pointer */
  title: string
}
export interface AtBat {
  side: 'us' | 'opp'
  /** whose photo and number: our batter, our pitcher while they bat, either side's batter in a 隊內賽 ('' = nobody of ours) */
  name: string; pitching: boolean
  /** 「4 棒 RF」 「左打」; 「今天 2 打數 1 安」 */
  role: string; today: string
  /** his plate appearances today, one word each */
  results: Array<{ text: string; title: string; tone: GridTone }>
  figures: Array<{ value: string; label: string }>
  /** 「本季第 1 個打席」 in place of the figures */
  first?: string
  marks: AtBatMark[]; pitches: number
  /** the speed column is on: a pitch without one says so */
  speeds: boolean
  /** the other one: their pitcher while we bat, their batter while they do */
  other: { label: '投手' | '打者'; who: string; facts: string; fastest: number | null }
  /** our pitcher's fastest today, while he is the one shown */
  fastest: number | null
  next: UpBatter[]; bases: string
}

const PITCH: Record<string, { word: string; tone: AtBatMark['tone'] }> = {
  B: { word: '壞球', tone: 'ball' }, S: { word: '好球', tone: 'strike' }, CS: { word: '看好球', tone: 'strike' }, SS: { word: '揮空', tone: 'strike' }, F: { word: '界外', tone: 'strike' }, T: { word: '擦棒', tone: 'strike' },
  HP: { word: '觸身球', tone: 'ball' }, IP: { word: '擊出', tone: 'play' }, CI: { word: '捕手妨礙', tone: 'play' },
}
const PLAY: Record<string, string> = { sb: '盜壘', cs: '盜壘', wp: '暴投', pb: '捕逸', bk: '投手犯規', pk: '牽制', pkSafe: '牽制', err: '失誤', throw: '傳球', advance: '進壘', score: '得分', out: '跑壘' }
const BASE_TO: Record<number, string> = { 1: '一壘', 2: '二壘', 3: '三壘' }
/** 「上二、三壘」 「回本壘」 「出局」 */
function whereTo(list: PlayEvent[]): string {
  if (list.some((e) => e.to === 'out')) return '出局'
  if (list.some((e) => e.to === 'home')) return '得分'
  const to = [...new Set(list.map((e) => e.to as number))].sort()
  return to.length > 1 ? `上${to.map((b) => BASE_TO[b][0]).join('、')}壘` : `上${BASE_TO[to[0]] ?? ''}`
}
/** The plays of one moment and kind together, as the live text tells them. */
function groupsOf(plays: PlayEvent[]): PlayEvent[][] {
  const out: PlayEvent[][] = []
  for (const e of plays) { const last = out.at(-1); if (last && last[0].at === e.at && last[0].kind === e.kind) last.push(e); else out.push([e]) }
  return out
}

/** The pitches of a plate appearance with the runner plays where they happened; `end`: how it ended, under the last pitch. */
export function marksOf(pitches: string[], speeds: Array<number | null> | undefined, plays: PlayEvent[], texts: string[] = [], end?: string): AtBatMark[] {
  const list = pitchList(pitches, speeds), groups = groupsOf(plays.filter((e) => !e.play && e.kind !== 'pkSafe'))
  const play = (g: PlayEvent[], k: number): AtBatMark => ({ key: `r${k}`, tone: g.some((e) => e.to === 'home') ? 'run' : 'play', word: PLAY[g[0].kind] ?? '跑壘', foot: whereTo(g), title: texts[k] ?? `${PLAY[g[0].kind] ?? '跑壘'}，${whereTo(g)}` })
  const at = (f: (n: number) => boolean) => groups.flatMap((g, k) => (f(g[0].at) ? [play(g, k)] : []))
  const out = at((n) => n <= 0)
  list.forEach((p, i) => {
    const last = i === list.length - 1, w = PITCH[p.code] ?? { word: p.word, tone: 'play' as const }
    // (a pitch that hit him or was called 捕手妨礙 is its own end)
    const over = last && end !== undefined, same = over && end === w.word
    out.push({ key: `p${p.n}`, tone: w.tone, word: w.word, foot: over ? (same ? '上一壘' : end!) : p.count, ...(over ? { end: true } : {}), ...(p.kmh ? { kmh: p.kmh } : {}), title: `第 ${p.n} 球 ${p.word}${over ? `，${end}` : ` ${p.count}`}${p.kmh ? `，${p.kmh} 公里` : ''}` })
    out.push(...at((n) => n === p.n || (last && n > p.n)))
  })
  // (a plate appearance written down without its pitches still ended somehow)
  if (!list.length && end) out.push({ key: 'end', tone: 'play', word: '打席結束', foot: end, end: true, title: end })
  return out
}

/** 「今天 2 打數 1 安 1 保送」, 「今天 2 次保送」, 「今天第 1 個打席」. */
export function todayText(rows: Row[]): string {
  if (!rows.length) return '今天第 1 個打席'
  const n = (f: (r: Row) => boolean) => rows.filter(f).length
  const bb = n((r) => r.result === '保送' || r.result === '故四'), hbp = n((r) => r.result === '觸身'), sac = n((r) => r.result === '犧飛' || r.result === '犧觸'), other = n((r) => r.result === '妨礙')
  const ab = rows.length - bb - hbp - sac - other, h = n((r) => r.result in HIT_BASE_COUNT)
  if (!ab && bb === rows.length) return `今天 ${bb} 次保送`
  return `今天 ${[ab ? `${ab} 打數 ${h} 安` : '', bb ? `${bb} 保送` : '', hbp ? `${hbp} 觸身` : '', sac ? `${sac} 犧牲打` : ''].filter(Boolean).join(' ') || `${rows.length} 個打席`}`
}

/** The state as that plate appearance ended, its own row not in yet (the board is still showing it). null: not a row of ours to show. */
export function stateAt(s: RecordState, key: string): RecordState | null {
  const [side, no] = key.split(':'), i = Number(no)
  if (!Number.isInteger(i)) return null
  if (side === 'us') {
    const r = s.batting[i]
    if (!r) return null
    const slot = Math.max(0, (r.order || 1) - 1), top = s.game.homeAway === '客'
    return { ...s, batting: s.batting.slice(0, i), inning: r.inning, half: top ? 'top' : 'bottom', outs: r.outsBefore ?? 0, slot, lineup: s.lineup.map((l, k) => (k === slot ? { name: r.batter, pos: r.pos || l.pos } : l)), pitches: r.pitches ?? [], speeds: r.speeds, plays: r.events ?? [], runners: [], priorPitchers: undefined }
  }
  const r = s.pitching[i]
  if (!r) return null
  return { ...s, pitching: s.pitching.slice(0, i), inning: r.inning, half: s.game.homeAway === '客' ? 'bottom' : 'top', outs: r.outsBefore ?? 0, oppOrder: r.oppOrder ?? s.oppOrder, oppBatter: oppBatterName(r.oppBatter), pitcher: r.pitcher, pitches: r.pitches ?? [], speeds: r.speeds, plays: r.events ?? [], runners: [], priorPitchers: undefined }
}

/** The strip. `ctx`: this season before today; `end`: the plate appearance is over and ended so (its state from `stateAt`); `texts`: the
 *  live text's sentences for its runner plays; `inPlay`: false once the game is over and nobody is up. */
export function atBatOf(s: RecordState, ctx: LiveContext, { end, texts, names }: { end?: string; texts?: string[]; names?: { opp: string } } = {}): AtBat {
  const side = offense(s), rows = batterRowsToday(s), up = onDeckOf(s)
  const results = rows.map((p) => { const g = gridCell(p); return { text: g.text, title: g.title, tone: g.tone } })
  const marks = marksOf(s.pitches, s.speeds, s.plays ?? [], texts, end)
  const now = { pitches: s.pitches, speeds: s.speeds }
  const common = {
    side, results, marks, pitches: s.pitches.length, next: [up.onDeck, up.inHole].filter((b): b is UpBatter => !!b),
    bases: basesLine(s.runners.map((r) => ({ base: r.base, name: r.side === 'us' ? r.name : runnerShort(s.pitching[r.row], 'opp', r.name) }))),
  }
  if (side === 'us') {
    const slot = s.lineup[s.slot], name = slot?.name ?? '', stint = oppStintRows(s.batting, s.oppPitcher, s.oppPitcherFrom)
    const line = batterLine(ctx, s.batting, name), fastest = speedFacts([...stint, now]).max
    return {
      ...common, name, pitching: false, role: roleOf(s.slot + 1, slot?.pos), today: todayText(rows),
      ...(line ? { figures: [{ value: line.ab ? f3(line.avg) : f3(line.obp), label: line.ab ? '打擊率' : '上壘率' }, { value: String(line.hr), label: '全壘打' }, { value: String(line.rbi), label: '打點' }] } : { figures: [], first: '本季第 1 個打席' }),
      other: { label: '投手', who: theirPitcher(s, names?.opp), facts: `${oppPitchCount(s)} 球`, fastest }, fastest: null, speeds: speedAsked(s) || fastest !== null,
    }
  }
  const named = oppBatterName(oppBatterOf(s)), split = liveSplit(s), hand = s.oppBatsBySlot?.[s.oppOrder]
  const his = [...pitchesOf(s.pitching, s.pitcher), { pitches: s.pitches.slice(s.pitches.length - split.current), speeds: s.speeds?.slice(s.pitches.length - split.current) }]
  const fastest = speedFacts(his).max, tag = hand === 'L' || hand === 'R' ? OPP_BATS_LABEL[hand] : ''
  // 隊內賽: their batter is one of ours, with a photo and a number
  if (s.intra && named) return { ...common, name: named, pitching: false, role: roleOf(s.oppOrder, s.intra.pos?.[s.oppOrder - 1]), today: todayText(rows), figures: [], other: { label: '投手', who: s.pitcher, facts: `${pitcherToday(s.pitching, s.pitcher, split.current, s.priorPitchers).pc} 球`, fastest }, fastest: null, speeds: speedAsked(s) || fastest !== null }
  const l = pitchingLines(s.pitching, []).find((x) => x.name === s.pitcher), order = [...new Set(s.pitching.map((p) => p.pitcher))]
  const nth = order.includes(s.pitcher) ? order.indexOf(s.pitcher) + 1 : order.length + 1
  return {
    ...common, results: [], name: s.pitcher, pitching: true, role: '投手', today: nth === 1 ? '今天先發' : `今天第 ${nth} 任投手`,
    figures: [{ value: ipDisplay(l?.outs ?? 0), label: '局數' }, { value: String(l?.k ?? 0), label: '三振' }, { value: String(pitcherToday(s.pitching, s.pitcher, split.current, s.priorPitchers).pc), label: '用球數' }],
    other: { label: '打者', who: [`${s.oppOrder} 棒`, spoken(named), tag].filter(Boolean).join(' '), facts: todayText(rows), fastest: null }, fastest, speeds: speedAsked(s) || fastest !== null,
  }
}

/** 「4 棒 RF」, 「4 棒代打」. */
const roleOf = (order: number, pos?: string) => (pos === 'PH' ? `${order} 棒代打` : pos === 'PR' ? `${order} 棒代跑` : `${order} 棒${pos ? ` ${pos}` : ''}`)
/** 「右投」 「陳某 左投」; nothing known: 「對方投手」. */
export function theirPitcher(s: RecordState, opp?: string): string {
  const p = s.oppPitcher
  return [spoken(p?.name ?? ''), p?.hand ? OPP_HAND_LABEL[p.hand] : ''].filter(Boolean).join(' ') || (s.intra && opp ? `${opp}投手` : '對方投手')
}
/** Their pitcher's line against us today. */
export const theirPitcherToday = (s: RecordState): string => oppPitcherToday(oppStintRows(s.batting, s.oppPitcher, s.oppPitcherFrom))

/** The batter's season, today counted in; with no game before this one, today by itself. null: his first plate appearance. */
function batterLine(ctx: LiveContext, today: BattingPA[], name: string): BattingLine | null {
  if (!name) return null
  return seasonLine(ctx, today, name) ?? (today.some((p) => p.batter === name && isPA(p)) ? seasonLine({ ...ctx, battingBy: new Map([[name, today.filter((p) => p.batter === name)]]) }, [], name) : null)
}
