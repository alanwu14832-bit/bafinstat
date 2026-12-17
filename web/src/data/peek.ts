/**
 * 球員快看 (2026-12-17, design A): what the side panel says about one player when his row is picked on 打擊, 投球 or
 * 守備 — three main numbers, four smaller ones and his last five games, from the numbers the page already has
 * (the same filter). Pure: `peekData(stats, name, tab)`.
 */
import { battingLines, pitchingLines, sprayCounts, type BattingLine, type FieldingStat, type GameSummary, type PitchingLine } from './stats'
import { playerGamePAs, type PaCell } from './playerView'
import { isPA, type BattingPA, type Dataset, type FieldingLine, type PitchingPA, type StatParams } from './types'
import { opponentLabel } from './intrasquad'
import { BAT_PCT, PCT_POOL_MIN, percentileRows, PIT_PCT, teamPool, type PctRow } from './playerMetrics'
import { playerStories, type Story } from './stories'
import type { HistoryIndex } from './history'
import { FIELD_ZONES, ZONE_OF, type FieldZone } from './pregame'
import { f2, f3, pct0, posLabel } from '../lib/fmt'

export type PeekTab = 'batting' | 'pitching' | 'fielding'
export interface PeekFigure { label: string; value: string }
export interface PeekGame {
  id: string; date: string; opponent: string
  /** 打擊: each plate appearance of the game */
  cells?: PaCell[]
  /** 投球: the game's line (局 / 失分 / 三振) */
  line?: PeekFigure[]
}
/** 對左投／對右投: the rate and what it stands on */
export interface PeekSplit { label: string; value: string; note: string }
export interface PeekPosition { pos: string; games: number; chances: number; errors: number }
export interface PeekData {
  name: string; number?: string; tab: PeekTab
  /** 「SS 游擊手・右打」 */
  sub: string
  headline: PeekFigure[]
  /** counts, four to a row */
  facts: PeekFigure[]
  recent: PeekGame[]
  /** his 看點 (good news only, as on his card): at most two */
  stories: Story[]
  /** 隊內百分位 of the rates that say the most, and how many teammates they are measured among */
  pct: PctRow[]; pctAmong: number
  /** no percentile under the pool's minimum (PCT_POOL_MIN): what he has and what it takes (the user's list, item 1) */
  pctNote?: string
  /** where his batted balls went (投球: the balls hit off him), by slice of the field; `balls` = how many have a 落點 */
  zones: Record<FieldZone, number>; balls: number
  /** 打擊: his OPS against left- and right-handed pitchers (only when both have plate appearances) */
  splits: PeekSplit[]
  /** 守備: a line a position he played */
  positions: PeekPosition[]
}

export interface PeekSource {
  dataset: Dataset
  batters: BattingLine[]; pitchers: PitchingLine[]; fielders: FieldingStat[]
  batting: BattingPA[]; pitching: PitchingPA[]; fielding?: FieldingLine[]
  /** the filtered games (看點 are about them) and every game with a row (近 5 場) */
  summaries?: GameSummary[]; allSummaries: GameSummary[]
  params: StatParams
  /** every game ever (里程碑 and all-time ranks in the 看點) */
  history?: HistoryIndex
}

export const PEEK_GAMES = 5
const PEEK_BAT_PCT = ['avg', 'obp', 'slg', 'kPct', 'bbPct'], PEEK_PIT_PCT = ['era', 'whip', 'oppAvg', 'kPct', 'bbPct']
const hand = (b?: string) => (b ? (b === 'L' ? '左打' : b === 'S' ? '左右開弓' : '右打') : '')
const zonesOf = (rows: Array<{ loc?: number; traj?: string; result?: string }>) => {
  const z = Object.fromEntries(FIELD_ZONES.map((k) => [k, 0])) as Record<FieldZone, number>
  let balls = 0
  sprayCounts(rows).all.forEach((n, code) => { const k = ZONE_OF[code]; if (k && n) { z[k] += n; balls += n } })
  return { zones: z, balls }
}

export function peekData(s: PeekSource, name: string, tab: PeekTab): PeekData | null {
  const player = s.dataset.roster.find((p) => p.name === name)
  const sub = player ? [player.primaryPos ? posLabel(player.primaryPos) : '', hand(player.bats)].filter(Boolean).join('・') : ''
  const stories = s.summaries ? playerStories(name, { dataset: s.dataset, summaries: s.summaries, batting: s.batting, pitching: s.pitching, params: s.params, history: s.history }, 2) : []
  const base = { name, number: player?.number, tab, sub, stories, pct: [] as PctRow[], pctAmong: 0, splits: [] as PeekSplit[], positions: [] as PeekPosition[], ...zonesOf([]) }
  // the games in the filter, oldest first: the last five he played in, newest on the right
  const games = s.allSummaries.map((g) => g.game)

  if (tab === 'batting') {
    const b = s.batters.find((x) => x.name === name)
    if (!b) return null
    const mine = s.batting.filter((p) => p.batter === name && isPA(p))
    const byGame = playerGamePAs(s.batting, name)
    const recent = games.filter((g) => byGame.has(g.id)).slice(-PEEK_GAMES)
      .map((g) => ({ id: g.id, date: g.date, opponent: opponentLabel(g), cells: byGame.get(g.id) }))
    const pool = teamPool(s.batters, (l) => l.pa, PCT_POOL_MIN.bat).pool
    const vs = (h: 'L' | 'R') => battingLines(s.dataset, mine.filter((p) => p.oppHand === h), s.params).find((x) => x.name === name)
    const L = vs('L'), R = vs('R')
    return {
      ...base, ...zonesOf(mine),
      headline: [{ label: '打擊率', value: f3(b.avg) }, { label: '上壘率', value: f3(b.obp) }, { label: 'OPS', value: f3(b.ops) }],
      facts: [
        { label: '打席', value: String(b.pa) }, { label: '安打', value: String(b.h) }, { label: '全壘打', value: String(b.hr) }, { label: '打點', value: String(b.rbi) },
        { label: '得分', value: String(b.r) }, { label: '保送', value: String(b.bb) }, { label: '三振', value: String(b.so) }, { label: '盜壘', value: String(b.sb) },
      ],
      recent,
      ...(b.pa >= PCT_POOL_MIN.bat
        ? { pct: percentileRows(b, pool, BAT_PCT.filter((m) => PEEK_BAT_PCT.includes(m.key))), pctAmong: pool.length }
        : { pctNote: `樣本還小：${b.pa} 打席，滿 ${PCT_POOL_MIN.bat} 打席才排` }),
      splits: L && R && L.pa > 0 && R.pa > 0 ? [{ label: '對左投 OPS', value: f3(L.ops), note: `${L.pa} 打席` }, { label: '對右投 OPS', value: f3(R.ops), note: `${R.pa} 打席` }] : [],
    }
  }
  if (tab === 'pitching') {
    const p = s.pitchers.find((x) => x.name === name)
    if (!p) return null
    const mine = s.pitching.filter((x) => x.pitcher === name)
    const ids = new Set(mine.map((x) => x.gameId))
    const recent = games.filter((g) => ids.has(g.id)).slice(-PEEK_GAMES).map((g) => {
      const l = pitchingLines(mine.filter((x) => x.gameId === g.id), [], s.params).find((x) => x.name === name)
      return { id: g.id, date: g.date, opponent: opponentLabel(g), line: l ? [{ label: '局', value: l.ipDisplay }, { label: '失分', value: String(l.r) }, { label: '三振', value: String(l.k) }] : [] }
    })
    const pool = teamPool(s.pitchers, (l) => l.bf, PCT_POOL_MIN.pit).pool
    return {
      ...base, ...zonesOf(mine),
      headline: [{ label: '防禦率', value: f2(p.era) }, { label: 'WHIP', value: f2(p.whip) }, { label: '三振', value: String(p.k) }],
      facts: [
        { label: '局數', value: p.ipDisplay }, { label: '出賽', value: String(p.g) }, { label: '勝-敗', value: `${p.w}-${p.l}` }, { label: '救援', value: String(p.sv) },
        { label: '被安打', value: String(p.h) }, { label: '保送', value: String(p.bb) }, { label: '用球數', value: String(p.pc) }, { label: '好球率', value: pct0(p.strikePct) },
      ],
      recent,
      ...(p.bf >= PCT_POOL_MIN.pit
        ? { pct: percentileRows(p, pool, PIT_PCT.filter((m) => PEEK_PIT_PCT.includes(m.key))), pctAmong: pool.length }
        : { pctNote: `樣本還小：面對 ${p.bf} 位打者，滿 ${PCT_POOL_MIN.pit} 位才排` }),
    }
  }
  const f = s.fielders.find((x) => x.name === name)
  if (!f) return null
  // a line a position, the one he played most first
  const at = new Map<string, PeekPosition & { ids: Set<string> }>()
  for (const l of s.fielding ?? []) {
    if (l.player !== name || !l.pos) continue
    const e = at.get(l.pos) ?? { pos: l.pos, games: 0, chances: 0, errors: 0, ids: new Set<string>() }
    e.ids.add(l.gameId); e.games = e.ids.size; e.chances += l.po + l.a + l.e; e.errors += l.e
    at.set(l.pos, e)
  }
  const catcher = f.sb + f.cs + f.pb > 0
  return {
    ...base,
    sub: [f.positions.join(' / '), hand(player?.bats)].filter(Boolean).join('・') || sub,
    headline: [{ label: '守備率', value: f3(f.fpct) }, { label: '守備機會', value: String(f.tc) }, { label: '失誤', value: String(f.e) }],
    facts: [
      { label: '出賽', value: String(f.g) }, { label: '刺殺', value: String(f.po) }, { label: '助殺', value: String(f.a) }, { label: '雙殺', value: String(f.dp) },
      ...(catcher ? [{ label: '阻殺', value: String(f.cs) }, { label: '被盜', value: String(f.sb) }, { label: '阻殺率', value: pct0(f.csPct) }, { label: '捕逸', value: String(f.pb) }] : []),
    ],
    recent: [],
    positions: [...at.values()].map(({ pos, games, chances, errors }) => ({ pos, games, chances, errors })).sort((a, b) => b.games - a.games || b.chances - a.chances),
  }
}
