/**
 * 限時動態 (Instagram story) cards: what each one says, worked out from the records. The numbers always come from here;
 * the one sentence under them (`headline`) is composed here too and the reader may reword it before sharing.
 * lib/storyImage.ts draws a card; components/ui/StoryDialog.tsx picks one.
 */
import { battingLines, pitchingLines, pitchTotals, resultText, summarizeGame, type BattingLine, type PitchingLine } from './stats'
import { isSuspendedGame } from './liveGames'
import { HIT_BASE_COUNT, isPA, type BattingPA, type Dataset, type Game, type StatParams } from './types'
import { FIELD_ZONES, ZONE_OF, type FieldZone } from './pregame'
import { opponentLabel, isIntra, isMirror } from './intrasquad'
import { seasonLabel, seasonOfDate } from './seasons'
import { f2, f3, pct0 } from '../lib/fmt'

export type StoryKind = 'game-bat' | 'game-pit' | 'season-bat' | 'season-pit' | 'milestone' | 'team'
export const STORY_KIND_LABEL: Record<StoryKind, string> = { 'game-bat': '單場打擊', 'game-pit': '單場投球', 'season-bat': '本季打擊', 'season-pit': '本季投球', milestone: '里程碑', team: '全隊總結' }
export interface StoryStat { label: string; value: string }
/** 數據圖形 (lib/storyGraphics.ts draws them as stickers): what the records say, worked out with the card. */
export type PaTone = 'hr' | 'hit' | 'walk' | 'k' | 'reach' | 'out'
export interface LineSide { name: string; runs: Array<number | null>; r: number; h: number; e: number; us: boolean }
export interface StoryCharts {
  /** 本場打席: each plate appearance in order, a short word and a tone */
  pa?: Array<{ text: string; tone: PaTone; inning: number }>
  /** 落點圖: batted balls (and hits) per slice of the field */
  spray?: { title: string; n: Record<FieldZone, number>; h: Record<FieldZone, number>; total: number }
  /** 逐局用球數: a pitcher's pitches (and strikes) each inning of the game */
  innings?: Array<{ inning: number; pitches: number; strikes: number }>
  /** 好壞球比例 */
  strikes?: { strikes: number; balls: number }
  /** 逐局比分: the line score, away on top */
  line?: { innings: number; away: LineSide; home: LineSide }
}
/** One number the reader may put on the card: its name and value, and (for the poster templates) its scorebook code. */
export interface StoryPick extends StoryStat { key: string; code: string; codeValue: string }
export interface StoryCard {
  kind: StoryKind
  team: string
  /** 「vs 長安國中」 / 「114 學年」 */
  title: string
  /** a game's outcome and score, ours first: 「勝 8:5」 */
  result?: { text: string; win: boolean }
  /** 「2026.11.18・大專盃」 / 「12 場・截至 2026.11.18」 */
  sub: string
  name: string; number?: string
  /** 「第 3 棒・游擊手」 / 「先發投手」 */
  role: string
  /** the two or three numbers in large type */
  big: StoryStat[]
  /** the smaller line under them (at most four) */
  small: StoryStat[]
  /** every number this card may show, for the reader to pick from (`applyPicks`), and the keys of the ones shown now */
  pool: StoryPick[]
  picks: string[]
  /** the poster templates' numbers, scorebook style: 「H-AB 2-4」「HR 1」… / 「IP 3.2」「K 3」… */
  stats: StoryStat[]
  /** the same in one line: 「2-4 1HR 3RBI 1SB」 / 「3.2 IP  3 K  0 BB  0 R」 (the reader may reword it) */
  statLine: string
  /** 好球率 bar (pitchers, when pitches were recorded) */
  bar?: { strikes: number; balls: number }
  headline: string
  /** 「114 學年 打擊率 .345・3 全壘打・12 打點」; '' when the season may not be shown */
  footer: string
  /** the site's address without https:// */
  site: string
  /** 數據圖形 the card can carry */
  charts?: StoryCharts
  /** what the 純數據 card writes huge and faint behind it when there is no photo (else the jersey number / the first character) */
  backdrop?: string
}

export interface StorySource {
  team: string; site: string
  /** every game, a 隊內賽 with both views (useStats().full): a single game's rows come from here */
  full: Dataset
  /** the games the season counts (useStats().dataset: the 隊內賽 filter applied) */
  counted: Dataset
  params: StatParams
  /** false: leave out anything about the season (the reader may only see single games) */
  season: boolean
}

const POS: Record<string, string> = { P: '投手', C: '捕手', '1B': '一壘手', '2B': '二壘手', '3B': '三壘手', SS: '游擊手', LF: '左外野手', CF: '中外野手', RF: '右外野手', DH: '指定打擊', PH: '代打', PR: '代跑' }
const dots = (iso: string) => iso.replaceAll('-', '.')
const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/** The games a player has a card for, newest first: those he batted (or ran) in, those he pitched in. */
export function storyGames(full: Dataset, name: string): { bat: Game[]; pit: Game[] } {
  const bat = new Set(full.batting.filter((p) => (p.batter === name && isPA(p)) || p.runner === name).map((p) => p.gameId))
  const pit = new Set(full.pitching.filter((p) => p.pitcher === name).map((p) => p.gameId))
  const played = full.games.filter((g) => g.status !== 'scheduled' && g.status !== 'cancelled').sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1))
  return { bat: played.filter((g) => bat.has(g.id)), pit: played.filter((g) => pit.has(g.id)) }
}

/** Our players in a game, batting order first, then the pitchers who did not bat. */
export function storyPlayers(full: Dataset, gameId: string): string[] {
  const names: string[] = []
  const add = (n?: string) => { if (n && !names.includes(n)) names.push(n) }
  for (const p of full.batting) if (p.gameId === gameId) { if (isPA(p)) add(p.batter); add(p.runner) }
  for (const p of full.pitching) if (p.gameId === gameId) add(p.pitcher)
  return names
}

function gameHead(src: StorySource, game: Game): Pick<StoryCard, 'team' | 'title' | 'result' | 'sub' | 'site'> {
  const s = summarizeGame(src.full, game)
  const text = s.result === 'live' ? (isSuspendedGame(s.game.id) ? '保留中' : '進行中') : resultText(s.result)
  return {
    team: src.team, site: host(src.site), title: `vs ${opponentLabel(game)}`,
    result: { text: `${text} ${s.runsUs}:${s.runsOpp}`, win: s.result === 'W' },
    sub: [dots(game.date), game.tournament].filter(Boolean).join('・'),
  }
}
const numberOf = (ds: Dataset, name: string) => ds.roster.find((p) => p.name === name)?.number || undefined

const SHORT: Record<string, string> = { 場地二安: '二安', 全壘打: '全壘', 其他出局: '出局', 內滾: '滾地', 外飛: '飛球', 界外飛: '界飛' }
const WALKS = new Set(['保送', '故四', '觸身'])
const REACH = new Set(['失誤', '野選', '妨礙'])
/** a result as two characters and how it reads (a hit, a walk, a strikeout, on by an error, an out) */
export function paChip(result: string): { text: string; tone: PaTone } {
  const tone: PaTone = result === '全壘打' ? 'hr' : HIT_BASE_COUNT[result] ? 'hit' : WALKS.has(result) ? 'walk' : result === '三振' ? 'k' : REACH.has(result) ? 'reach' : 'out'
  return { text: SHORT[result] ?? result.slice(0, 2), tone }
}
/** batted balls with a 落點, by slice */
function sprayOf(rows: Array<Pick<BattingPA, 'result' | 'loc'>>, title: string): StoryCharts['spray'] | undefined {
  const n = Object.fromEntries(FIELD_ZONES.map((z) => [z, 0])) as Record<FieldZone, number>
  const h = { ...n }
  let total = 0
  for (const p of rows) {
    const z = p.loc ? ZONE_OF[p.loc] : undefined
    if (!z || !isPA(p)) continue
    n[z]++; total++
    if (HIT_BASE_COUNT[p.result]) h[z]++
  }
  return total ? { title, n, h, total } : undefined
}
/** the game's line score: innings a side did not bat read null (the home side that did not need the last half) */
function lineOf(src: StorySource, game: Game): StoryCharts['line'] {
  const s = summarizeGame(src.full, game)
  const n = Math.max(s.lineUs.length, s.lineOpp.length, game.innings ?? 0)
  const side = (us: boolean): LineSide => {
    const line = us ? s.lineUs : s.lineOpp, batted = new Set(us ? s.battedUs : s.battedOpp)
    return { name: us ? src.team : opponentLabel(game), runs: Array.from({ length: n }, (_, i) => (batted.has(i + 1) ? line[i] ?? 0 : null)), r: us ? s.runsUs : s.runsOpp, h: us ? s.hitsUs : s.hitsOpp, e: us ? s.errorsUs : s.errorsOpp, us }
  }
  const us = side(true), them = side(false)
  return game.homeAway === '主' ? { innings: n, away: them, home: us } : { innings: n, away: us, home: them }
}

/** The season's rows: the counted games of the season `date` falls in, up to and including that day. */
function seasonRows(src: StorySource, date: string) {
  const season = seasonOfDate(date)
  const ids = new Set(src.counted.games.filter((g) => !isMirror(g) && seasonOfDate(g.date) === season && g.date <= date).map((g) => g.id))
  return { season, games: src.counted.games.filter((g) => ids.has(g.id)), batting: src.counted.batting.filter((p) => ids.has(p.gameId)), pitching: src.counted.pitching.filter((p) => ids.has(p.gameId)) }
}
const seasonBatText = (season: number, l: BattingLine) => `${seasonLabel(season)} 打擊率 ${f3(l.avg)}・${l.hr} 全壘打・${l.rbi} 打點`
const seasonPitText = (season: number, l: PitchingLine) => `${seasonLabel(season)} 防禦率 ${f2(l.era)}・${l.w} 勝 ${l.l} 敗・${l.k} 三振`

/** 「猛打賞：4 打數 3 安打，1 全壘打、2 打點」: the line as a sentence, the at bats first, then what stands out. */
export function batHeadline(l: Pick<BattingLine, 'ab' | 'h' | 'hr' | 'rbi' | 'r' | 'sb' | 'bb' | 'hbp'>): string {
  const extras = [l.hr && `${l.hr} 全壘打`, l.rbi && `${l.rbi} 打點`, l.r && `${l.r} 得分`, l.sb && `${l.sb} 盜壘`, l.bb + l.hbp && (l.hbp ? `${l.bb + l.hbp} 四死球` : `${l.bb} 保送`)].filter(Boolean).slice(0, 3) as string[]
  const base = l.ab ? `${l.ab} 打數 ${l.h} 安打` : ''
  const text = [base, extras.join('、')].filter(Boolean).join('，')
  return `${l.h >= 3 ? '猛打賞：' : ''}${text || '上場'}`
}
/** 「勝投：6.0 局 8 三振，失 1 分」 */
export function pitHeadline(l: Pick<PitchingLine, 'ipDisplay' | 'k' | 'r' | 'w' | 'l' | 'sv' | 'hld'>): string {
  const dec = l.w ? '勝投：' : l.sv ? '救援成功：' : l.hld ? '中繼成功：' : ''
  return `${dec}${l.ipDisplay} 局 ${l.k} 三振，${l.r ? `失 ${l.r} 分` : '無失分'}`
}

/** A single game's batting in scorebook shorthand: 安打-打數 first, then what happened (at most four more). */
export function batStats(l: Pick<BattingLine, 'ab' | 'h' | 'hr' | 'rbi' | 'r' | 'sb' | 'bb' | 'hbp' | 'h2' | 'h3'>): StoryStat[] {
  const more = ([['HR', l.hr], ['3B', l.h3], ['2B', l.h2], ['RBI', l.rbi], ['BB', l.bb], ['HBP', l.hbp], ['SB', l.sb], ['R', l.r]] as const).filter(([, v]) => v > 0).slice(0, 4)
  return [{ label: 'H-AB', value: `${l.h}-${l.ab}` }, ...more.map(([label, v]) => ({ label, value: String(v) }))]
}
/** A single game's pitching: 局數, 三振, 四壞, 失分 (always all four: a 0 there is the good news). */
export function pitStats(l: Pick<PitchingLine, 'ipDisplay' | 'k' | 'bb' | 'r'>): StoryStat[] {
  return [{ label: 'IP', value: l.ipDisplay }, { label: 'K', value: String(l.k) }, { label: 'BB', value: String(l.bb) }, { label: 'R', value: String(l.r) }]
}
/** The numbers in one line: a game's 安打-打數 stands alone, the rest read 「1HR」; pitching and seasons read 「3.2 IP」. */
export function statLine(stats: StoryStat[]): string {
  // 「1HR」, but a double reads 「2B」 (one) or 「2×2B」, never 「12B」
  const one = (x: StoryStat) => (/^\d/.test(x.label) ? (x.value === '1' ? x.label : `${x.value}×${x.label}`) : `${x.value}${x.label}`)
  if (stats[0]?.label === 'H-AB') return [stats[0].value, ...stats.slice(1).map(one)].join(' ')
  return stats.map((x) => `${x.value} ${x.label}`).join('  ')
}
const withStats = (stats: StoryStat[]) => ({ stats, statLine: statLine(stats) })

const pk = (key: string, label: string, value: string | number, code: string, codeValue?: string | number): StoryPick =>
  ({ key, label, value: String(value), code, codeValue: String(codeValue ?? value) })
/** The pool and the keys of the numbers the card shows by default (big, then small). */
function withPool(pool: StoryPick[], big: StoryStat[], small: StoryStat[]) {
  const picks = [...big, ...small].map((b) => pool.find((p) => p.label === b.label)?.key).filter((k): k is string => !!k)
  return { pool, picks }
}
/** At most this many numbers on a card: three in large type, four in the line under them. */
export const PICK_MAX = 7

/** 單場打擊: null when he has no line in that game. */
export function gameBatCard(src: StorySource, gameId: string, name: string): StoryCard | null {
  const game = src.full.games.find((g) => g.id === gameId)
  if (!game) return null
  const rows = src.full.batting.filter((p) => p.gameId === gameId)
  const l = battingLines(src.full, rows, src.params).find((x) => x.name === name)
  if (!l || !(l.pa || l.r || l.sb)) return null
  const first = rows.find((p) => p.batter === name && isPA(p))
  const role = first ? [first.order ? `第 ${first.order} 棒` : '', POS[first.pos ?? ''] ?? ''].filter(Boolean).join('・') : '代跑'
  // after 打數–安打: the two that stand out most (never empty: 打點 and 得分 fill in), the rest below
  const rest: StoryStat[] = [['全壘打', l.hr], ['打點', l.rbi], ['得分', l.r], ['盜壘', l.sb], ['二安', l.h2], ['三安', l.h3], ['保送', l.bb], ['觸身', l.hbp]].filter(([, v]) => (v as number) > 0).map(([label, v]) => ({ label: label as string, value: String(v) }))
  const big = [{ label: '打數–安打', value: `${l.ab}-${l.h}` }, ...rest.slice(0, 2)]
  for (const label of ['打點', '得分']) if (big.length < 3 && !big.some((b) => b.label === label)) big.push({ label, value: '0' })
  const pool = [pk('hab', '打數–安打', `${l.ab}-${l.h}`, 'H-AB', `${l.h}-${l.ab}`), pk('h', '安打', l.h, 'H'), pk('hr', '全壘打', l.hr, 'HR'), pk('rbi', '打點', l.rbi, 'RBI'),
    pk('r', '得分', l.r, 'R'), pk('sb', '盜壘', l.sb, 'SB'), pk('h2', '二安', l.h2, '2B'), pk('h3', '三安', l.h3, '3B'), pk('bb', '保送', l.bb, 'BB'), pk('hbp', '觸身', l.hbp, 'HBP'), pk('tb', '壘打數', l.tb, 'TB')]
  let footer = ''
  if (src.season) {
    const sr = seasonRows(src, game.date)
    const sl = battingLines(src.counted, sr.batting, src.params).find((x) => x.name === name)
    if (sl && sl.pa) footer = seasonBatText(sr.season, sl)
  }
  const mine = rows.filter((p) => p.batter === name && isPA(p))
  const charts: StoryCharts = { pa: mine.map((p) => ({ ...paChip(p.result), inning: p.inning })), spray: sprayOf(mine, '本場落點'), line: lineOf(src, game) }
  return { kind: 'game-bat', ...gameHead(src, game), name, number: numberOf(src.full, name), role, big, small: rest.slice(2, 6), ...withPool(pool, big, rest.slice(2, 6)), ...withStats(batStats(l)), headline: batHeadline(l), footer, charts }
}

/** 單場投球: null when he did not pitch in that game. */
export function gamePitCard(src: StorySource, gameId: string, name: string): StoryCard | null {
  const game = src.full.games.find((g) => g.id === gameId)
  if (!game) return null
  const rows = src.full.pitching.filter((p) => p.gameId === gameId)
  const l = pitchingLines(rows, [game], src.params).find((x) => x.name === name)
  if (!l) return null
  const role = rows.find((p) => p.pitcher)?.pitcher === name ? '先發投手' : '後援投手'
  const small: StoryStat[] = [{ label: '被安打', value: String(l.h) }, { label: '四死球', value: String(l.bb + l.hbp) }, { label: '自責分', value: String(l.er) }]
  if (l.pc) small.push({ label: '用球數', value: String(l.pc) })
  const big: StoryStat[] = [{ label: '局數', value: l.ipDisplay }, { label: '三振', value: String(l.k) }, { label: '失分', value: String(l.r) }]
  const pool = [pk('ip', '局數', l.ipDisplay, 'IP'), pk('k', '三振', l.k, 'K'), pk('r', '失分', l.r, 'R'), pk('er', '自責分', l.er, 'ER'), pk('h', '被安打', l.h, 'H'),
    pk('bb', '保送', l.bb, 'BB'), pk('bbhbp', '四死球', l.bb + l.hbp, 'BB+HBP'), pk('bf', '面對打者', l.bf, 'BF'),
    ...(l.pc ? [pk('pc', '用球數', l.pc, 'PC')] : []), ...(l.strikePct != null ? [pk('strike', '好球率', pct0(l.strikePct), 'STR%')] : [])]
  let footer = ''
  if (src.season) {
    const sr = seasonRows(src, game.date)
    const sl = pitchingLines(sr.pitching, sr.games, src.params).find((x) => x.name === name)
    if (sl) footer = seasonPitText(sr.season, sl)
  }
  return {
    kind: 'game-pit', ...gameHead(src, game), name, number: numberOf(src.full, name), role,
    big, small, ...withPool(pool, big, small), ...withStats(pitStats(l)),
    ...(l.strikes + l.balls > 0 ? { bar: { strikes: l.strikes, balls: l.balls } } : {}), headline: pitHeadline(l), footer,
    charts: {
      innings: inningsOf(rows.filter((p) => p.pitcher === name)),
      ...(l.strikes + l.balls > 0 ? { strikes: { strikes: l.strikes, balls: l.balls } } : {}), line: lineOf(src, game),
    },
  }
}
/** a pitcher's pitches each inning (innings with no pitch recorded are left out) */
function inningsOf(rows: Array<{ inning: number; pitches: string[] }>): StoryCharts['innings'] {
  const by = new Map<number, { pitches: number; strikes: number }>()
  for (const p of rows) { const t = pitchTotals(p.pitches), was = by.get(p.inning) ?? { pitches: 0, strikes: 0 }; by.set(p.inning, { pitches: was.pitches + t.pitches, strikes: was.strikes + t.strikes }) }
  const out = [...by].filter(([, v]) => v.pitches > 0).sort((a, b) => a[0] - b[0]).map(([inning, v]) => ({ inning, ...v }))
  return out.length ? out : undefined
}

/** The season a player's newest counted game is in, and that game's date; null when he has none. */
function latest(src: StorySource, name: string, side: 'bat' | 'pit'): string | null {
  const ids = new Set(side === 'bat' ? src.counted.batting.filter((p) => (p.batter === name && isPA(p)) || p.runner === name).map((p) => p.gameId) : src.counted.pitching.filter((p) => p.pitcher === name).map((p) => p.gameId))
  const dates = src.counted.games.filter((g) => ids.has(g.id) && !isMirror(g)).map((g) => g.date).sort()
  return dates.length ? dates[dates.length - 1] : null
}
const seasonHead = (src: StorySource, season: number, g: number, date: string): Pick<StoryCard, 'team' | 'title' | 'sub' | 'site'> => ({ team: src.team, site: host(src.site), title: `${seasonLabel(season)}累計`, sub: `${g} 場・截至 ${dots(date)}` })

function seasonBatPicks(l: BattingLine) {
  const big = [{ label: '打擊率', value: f3(l.avg) }, { label: '全壘打', value: String(l.hr) }, { label: '打點', value: String(l.rbi) }]
  const small = [{ label: '安打', value: String(l.h) }, { label: '上壘率', value: f3(l.obp) }, { label: 'OPS', value: f3(l.ops) }, { label: '盜壘', value: String(l.sb) }]
  const pool = [pk('avg', '打擊率', f3(l.avg), 'AVG'), pk('hr', '全壘打', l.hr, 'HR'), pk('rbi', '打點', l.rbi, 'RBI'), pk('h', '安打', l.h, 'H'), pk('obp', '上壘率', f3(l.obp), 'OBP'),
    pk('slg', '長打率', f3(l.slg), 'SLG'), pk('ops', 'OPS', f3(l.ops), 'OPS'), pk('sb', '盜壘', l.sb, 'SB'), pk('r', '得分', l.r, 'R'), pk('h2', '二安', l.h2, '2B'),
    pk('bb', '保送', l.bb, 'BB'), pk('g', '出賽', l.g, 'G'), pk('ab', '打數', l.ab, 'AB')]
  return { big, small, ...withPool(pool, big, small) }
}
function seasonPitPicks(l: PitchingLine) {
  const big = [{ label: '防禦率', value: f2(l.era) }, { label: '局數', value: l.ipDisplay }, { label: '三振', value: String(l.k) }]
  const small = [{ label: '勝–敗', value: `${l.w}-${l.l}` }, ...(l.sv ? [{ label: '救援', value: String(l.sv) }] : []), { label: 'WHIP', value: f2(l.whip) }, { label: '四死球', value: String(l.bb + l.hbp) }]
  const pool = [pk('era', '防禦率', f2(l.era), 'ERA'), pk('ip', '局數', l.ipDisplay, 'IP'), pk('k', '三振', l.k, 'K'), pk('wl', '勝–敗', `${l.w}-${l.l}`, 'W-L'),
    ...(l.sv ? [pk('sv', '救援', l.sv, 'SV')] : []), ...(l.hld ? [pk('hld', '中繼', l.hld, 'HLD')] : []), pk('whip', 'WHIP', f2(l.whip), 'WHIP'),
    pk('bbhbp', '四死球', l.bb + l.hbp, 'BB+HBP'), pk('k9', '每九局三振', f2(l.k9), 'K/9'), pk('oavg', '被打擊率', f3(l.oppAvg), 'OAVG'),
    pk('g', '出賽', l.g, 'G'), ...(l.gs ? [pk('gs', '先發', l.gs, 'GS')] : [])]
  return { big, small, ...withPool(pool, big, small) }
}

/** 本季打擊: the season of his newest game, every counted game of it. */
export function seasonBatCard(src: StorySource, name: string): StoryCard | null {
  const date = src.season ? latest(src, name, 'bat') : null
  if (!date) return null
  const sr = seasonRows(src, date)
  const l = battingLines(src.counted, sr.batting, src.params).find((x) => x.name === name)
  if (!l || !l.pa) return null
  const pos = src.counted.roster.find((p) => p.name === name)?.primaryPos
  return {
    kind: 'season-bat', ...seasonHead(src, sr.season, l.g, date), name, number: numberOf(src.counted, name), role: POS[pos ?? ''] ?? '打者',
    ...seasonBatPicks(l),
    ...withStats([{ label: 'AVG', value: f3(l.avg) }, { label: 'HR', value: String(l.hr) }, { label: 'RBI', value: String(l.rbi) }, { label: 'OPS', value: f3(l.ops) }]),
    headline: `${l.g} 場 ${l.ab} 打數 ${l.h} 安打，${l.hr} 全壘打、${l.rbi} 打點`, footer: '',
    charts: { spray: sprayOf(sr.batting.filter((p) => p.batter === name), `${seasonLabel(sr.season)}落點`) },
  }
}

/** 本季投球 */
export function seasonPitCard(src: StorySource, name: string): StoryCard | null {
  const date = src.season ? latest(src, name, 'pit') : null
  if (!date) return null
  const sr = seasonRows(src, date)
  const l = pitchingLines(sr.pitching, sr.games, src.params).find((x) => x.name === name)
  if (!l) return null
  return {
    kind: 'season-pit', ...seasonHead(src, sr.season, l.g, date), name, number: numberOf(src.counted, name), role: '投手',
    ...seasonPitPicks(l),
    ...withStats([{ label: 'ERA', value: f2(l.era) }, { label: 'IP', value: l.ipDisplay }, { label: 'K', value: String(l.k) }, { label: 'WHIP', value: f2(l.whip) }]),
    ...(l.strikes + l.balls > 0 ? { bar: { strikes: l.strikes, balls: l.balls } } : {}),
    headline: `${l.g} 場 ${l.ipDisplay} 局，${l.k} 三振、防禦率 ${f2(l.era)}`, footer: '',
    ...(l.strikes + l.balls > 0 ? { charts: { strikes: { strikes: l.strikes, balls: l.balls } } } : {}),
  }
}

// ---------------------------------------------------------------- 里程碑

/** what a milestone counts: a batter's 安打／全壘打／打點／盜壘／出賽, a pitcher's 三振／勝投／救援 */
export type MilestoneWhat = 'h' | 'hr' | 'rbi' | 'sb' | 'g' | 'k' | 'w' | 'sv'
/** `total`: the count after that game (11 strikeouts on the day of the 10th); `games`: the games so far, one in which he only pitched too */
export interface Milestone { key: string; gameId: string; date: string; what: MilestoneWhat; n: number; total: number; games: number; label: string; side: 'bat' | 'pit' }
/** the marks worth a card, then every `then` after the last */
const MARKS: Record<MilestoneWhat, { at: number[]; then: number }> = {
  h: { at: [1, 10, 25, 50, 75, 100], then: 50 }, hr: { at: [1, 5, 10], then: 5 }, rbi: { at: [1, 10, 25, 50, 100], then: 50 }, sb: { at: [1, 10, 20, 30], then: 10 },
  g: { at: [50, 100], then: 50 }, k: { at: [1, 10, 25, 50, 100], then: 50 }, w: { at: [1, 5, 10], then: 5 }, sv: { at: [1, 5, 10], then: 5 },
}
const WHAT_LABEL: Record<MilestoneWhat, string> = { h: '安打', hr: '全壘打', rbi: '打點', sb: '盜壘', g: '出賽', k: '三振', w: '勝投', sv: '救援成功' }
const WHAT_CODE: Record<MilestoneWhat, string> = { h: 'H', hr: 'HR', rbi: 'RBI', sb: 'SB', g: 'G', k: 'K', w: 'W', sv: 'SV' }
/** The highest mark passed going from `before` to `after` (0 when none). */
export function markPassed(what: MilestoneWhat, before: number, after: number): number {
  const m = MARKS[what]
  let best = 0
  for (const t of m.at) if (before < t && t <= after) best = t
  const last = m.at[m.at.length - 1]
  for (let t = last + m.then; t <= after; t += m.then) if (before < t) best = t
  return best
}
/** 「有紀錄以來第一支安打」「有紀錄以來第 100 支安打」… (2026-12-22: not 「生涯」 — the site only knows the games recorded in it) */
export function milestoneLabel(what: MilestoneWhat, n: number): string {
  const nth = n === 1 ? '第一' : `第 ${n} `
  return `有紀錄以來${nth}${({ h: '支安打', hr: '支全壘打', rbi: '分打點', sb: '次盜壘', g: '場出賽', k: '次三振', w: '勝', sv: '次救援成功' } as const)[what]}`
}

/** The career's games in order (not 隊內賽, not the mirrored side, played only). */
function careerGames(src: StorySource): Game[] {
  return src.full.games.filter((g) => !isMirror(g) && !isIntra(g) && g.status !== 'scheduled' && g.status !== 'cancelled')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1))
}
/** Every milestone a player reached, newest first (one per count per game: the highest mark passed). */
export function milestones(src: StorySource, name: string): Milestone[] {
  const out: Milestone[] = []
  const tot: Record<MilestoneWhat, number> = { h: 0, hr: 0, rbi: 0, sb: 0, g: 0, k: 0, w: 0, sv: 0 }
  for (const game of careerGames(src)) {
    const bat = src.full.batting.filter((p) => p.gameId === game.id)
    const pit = src.full.pitching.filter((p) => p.gameId === game.id)
    const b = bat.some((p) => p.batter === name || p.runner === name) ? battingLines(src.full, bat, src.params).find((x) => x.name === name) : undefined
    const q = pit.some((p) => p.pitcher === name) ? pitchingLines(pit, [game], src.params).find((x) => x.name === name) : undefined
    if (!b && !q) continue
    const add: Partial<Record<MilestoneWhat, number>> = { g: 1, ...(b ? { h: b.h, hr: b.hr, rbi: b.rbi, sb: b.sb } : {}), ...(q ? { k: q.k, w: q.w, sv: q.sv } : {}) }
    for (const what of Object.keys(add) as MilestoneWhat[]) {
      const before = tot[what], after = before + (add[what] ?? 0)
      tot[what] = after
      const n = markPassed(what, before, after)
      if (n) out.push({ key: `${game.id}|${what}|${n}`, gameId: game.id, date: game.date, what, n, total: after, games: tot.g, label: milestoneLabel(what, n), side: what === 'k' || what === 'w' || what === 'sv' || (what === 'g' && !b) ? 'pit' : 'bat' })
    }
  }
  return out.reverse()
}
/** 里程碑: the game's card with the milestone in front and the totals so far under it (「累計」: every recorded game up to this one). */
export function milestoneCard(src: StorySource, key: string, name: string): StoryCard | null {
  const ms = milestones(src, name).find((m) => m.key === key)
  if (!ms) return null
  const game = src.full.games.find((g) => g.id === ms.gameId)
  const base = ms.side === 'bat' ? gameBatCard(src, ms.gameId, name) : gamePitCard(src, ms.gameId, name)
  if (!game || !base) return null
  const ids = new Set(careerGames(src).filter((g) => g.date < game.date || (g.date === game.date && g.id <= game.id)).map((g) => g.id))
  let career: StoryPick[] = []
  const cg = pk('cg', '累計出賽', ms.games, 'G')
  if (ms.side === 'bat') {
    const l = battingLines(src.full, src.full.batting.filter((p) => ids.has(p.gameId)), src.params).find((x) => x.name === name)
    if (l) career = [pk('ch', '累計安打', l.h, 'H'), pk('chr', '累計全壘打', l.hr, 'HR'), pk('crbi', '累計打點', l.rbi, 'RBI'), pk('cavg', '累計打擊率', f3(l.avg), 'AVG'), cg]
  } else {
    const games = src.full.games.filter((g) => ids.has(g.id))
    const l = pitchingLines(src.full.pitching.filter((p) => ids.has(p.gameId)), games, src.params).find((x) => x.name === name)
    if (l) career = [pk('ck', '累計三振', l.k, 'K'), pk('cw', '累計勝投', l.w, 'W'), pk('cip', '累計局數', l.ipDisplay, 'IP'), pk('cera', '累計防禦率', f2(l.era), 'ERA'), cg]
  }
  // (the total after that game, not the mark it passed: the mark is the title's. Counted as the milestone was: the 50th
  // game of someone who bats in 40 and only pitches in 10 read 「累計出賽 40」, 2026-12-23)
  const lead = pk('ms', `累計${WHAT_LABEL[ms.what]}`, ms.total, WHAT_CODE[ms.what])
  career = career.filter((c) => c.label !== lead.label)
  const big = [lead, ...base.big.slice(0, 2)].map(({ label, value }) => ({ label, value }))
  const small = career.slice(0, 4).map(({ label, value }) => ({ label, value }))
  const pool = [lead, ...base.pool, ...career].filter((p, i, a) => a.findIndex((x) => x.key === p.key) === i)
  return {
    ...base, kind: 'milestone', role: ms.label, backdrop: String(ms.n), big, small, ...withPool(pool, big, small),
    ...withStats([{ label: WHAT_CODE[ms.what], value: String(ms.total) }, ...base.stats.slice(0, 3)]),
    headline: `${ms.label}：${base.headline}`,
  }
}

// ---------------------------------------------------------------- 全隊賽後總結

/** 全隊總結: the team's game — the score, hits, home runs, who won it and who hit best. */
export function teamCard(src: StorySource, gameId: string): StoryCard | null {
  const game = src.full.games.find((g) => g.id === gameId)
  if (!game || game.status === 'scheduled' || game.status === 'cancelled') return null
  const bat = src.full.batting.filter((p) => p.gameId === gameId), pit = src.full.pitching.filter((p) => p.gameId === gameId)
  if (!bat.length && !pit.length) return null
  const s = summarizeGame(src.full, game)
  const bl = battingLines(src.full, bat, src.params), pl = pitchingLines(pit, [game], src.params)
  const sum = (k: 'hr' | 'rbi' | 'sb' | 'bb' | 'hbp') => bl.reduce((a, l) => a + l[k], 0)
  const k = pl.reduce((a, l) => a + l.k, 0)
  const win = pl.find((l) => l.w) ?? (game.winningPitcher ? pl.find((l) => l.name === game.winningPitcher) : undefined)
  const save = pl.find((l) => l.sv)
  // 打擊之星: the most bases and runs driven in (a hit is worth its bases, a walk one)
  const score = (l: BattingLine) => l.tb + l.bb + l.hbp + l.rbi * 1.2 + l.r * 0.5 + l.sb * 0.5
  const star = [...bl].filter((l) => l.pa > 0).sort((a, b) => score(b) - score(a) || b.h - a.h)[0]
  const pool = [
    pk('runs', '得分', s.runsUs, 'R'), pk('hits', '安打', s.hitsUs, 'H'), pk('hr', '全壘打', sum('hr'), 'HR'), pk('rbi', '打點', sum('rbi'), 'RBI'),
    pk('sb', '盜壘', sum('sb'), 'SB'), pk('bb', '四死球', sum('bb') + sum('hbp'), 'BB'), pk('k', '投手三振', k, 'K'), pk('err', '失誤', s.errorsUs, 'E'), pk('lob', '殘壘', s.lobUs, 'LOB'),
    ...(win ? [pk('win', '勝投', win.name, 'W')] : []), ...(save ? [pk('save', '救援成功', save.name, 'SV')] : []),
    ...(star ? [pk('star', '打擊之星', star.name, 'MVP'), pk('starline', `${star.name} 安打-打數`, `${star.h}-${star.ab}`, 'H-AB')] : []),
  ]
  const big = [pool[0], pool[1], sum('hr') ? pool[2] : pool[6]].map(({ label, value }) => ({ label, value }))
  const small = pool.filter((p) => ['win', 'star', 'sb', 'save'].includes(p.key)).slice(0, 4).map(({ label, value }) => ({ label, value }))
  const parts = [win ? `勝投 ${win.name} ${win.ipDisplay} 局 ${win.k} 三振` : '', star ? `打擊之星 ${star.name} ${star.ab} 打數 ${star.h} 安打${star.rbi ? `、${star.rbi} 打點` : ''}` : '']
  return {
    kind: 'team', ...gameHead(src, game), name: '賽後總結', backdrop: `${s.runsUs}:${s.runsOpp}`, role: [game.tournament, game.venue].filter(Boolean).join('・') || `vs ${opponentLabel(game)}`,
    big, small, ...withPool(pool, big, small), ...withStats([{ label: 'R', value: String(s.runsUs) }, { label: 'H', value: String(s.hitsUs) }, { label: 'HR', value: String(sum('hr')) }]),
    headline: parts.filter(Boolean).join('；') || `${s.runsUs} 分 ${s.hitsUs} 安打`, footer: '',
    charts: { line: lineOf(src, game), spray: sprayOf(bat.filter((p) => isPA(p)), '全隊落點') },
  }
}

/** The card of a kind (a game kind needs `gameId`; 里程碑 a milestone's key; 全隊總結 the game, no player). */
export function storyCard(src: StorySource, kind: StoryKind, name: string, gameId?: string): StoryCard | null {
  if (kind === 'game-bat') return gameId ? gameBatCard(src, gameId, name) : null
  if (kind === 'game-pit') return gameId ? gamePitCard(src, gameId, name) : null
  if (kind === 'milestone') return gameId ? milestoneCard(src, gameId, name) : null
  if (kind === 'team') return gameId ? teamCard(src, gameId) : null
  return kind === 'season-bat' ? seasonBatCard(src, name) : seasonPitCard(src, name)
}

/**
 * The card with the reader's own numbers: `keys` in the order picked, the first three in large type, the next four in the
 * line under them (keys the card does not have are skipped). The poster templates' numbers follow the same picks.
 * No usable key: the card as it was.
 */
export function applyPicks(card: StoryCard, keys: string[] | null | undefined): StoryCard {
  const chosen = (keys ?? []).map((k) => card.pool.find((p) => p.key === k)).filter((p): p is StoryPick => !!p)
    .filter((p, i, a) => a.indexOf(p) === i).slice(0, PICK_MAX)
  if (!chosen.length) return card
  const plain = (p: StoryPick): StoryStat => ({ label: p.label, value: p.value })
  // the scorebook line: a game's 安打-打數 leads, and a game's 0 is left out (「0HR」 reads oddly)
  const game = card.kind === 'game-bat'
  const lead = chosen.filter((p) => p.code === 'H-AB')
  const codes = [...lead, ...chosen.filter((p) => p.code !== 'H-AB')].filter((p) => !game || p.code === 'H-AB' || p.codeValue !== '0')
    .slice(0, 5).map((p) => ({ label: p.code, value: p.codeValue }))
  return { ...card, big: chosen.slice(0, 3).map(plain), small: chosen.slice(3).map(plain), picks: chosen.map((p) => p.key), ...(codes.length ? withStats(codes) : {}) }
}

/** 「限動_林昱丞_2026-11-18.png」 */
export const storyFileName = (card: StoryCard, date?: string) => `限動_${card.name}_${date ?? card.kind}.png`
