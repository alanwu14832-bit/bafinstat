/**
 * 球員快看 (2026-12-17, design A): what the side panel says about one player when his row is picked on 打擊, 投球 or
 * 守備 — three main numbers, four smaller ones and his last five games, from the numbers the page already has
 * (the same filter). Pure: `peekData(stats, name, tab)`.
 */
import { pitchingLines, type BattingLine, type FieldingStat, type GameSummary, type PitchingLine } from './stats'
import { playerGamePAs, type PaCell } from './playerView'
import type { BattingPA, Dataset, PitchingPA, StatParams } from './types'
import { opponentLabel } from './intrasquad'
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
export interface PeekData {
  name: string; number?: string; tab: PeekTab
  /** 「SS 游擊手・右打」 */
  sub: string
  headline: PeekFigure[]
  facts: PeekFigure[]
  recent: PeekGame[]
}

export interface PeekSource {
  dataset: Dataset
  batters: BattingLine[]; pitchers: PitchingLine[]; fielders: FieldingStat[]
  batting: BattingPA[]; pitching: PitchingPA[]
  allSummaries: GameSummary[]
  params: StatParams
}

export const PEEK_GAMES = 5
const hand = (b?: string) => (b ? (b === 'L' ? '左打' : b === 'S' ? '左右開弓' : '右打') : '')

export function peekData(s: PeekSource, name: string, tab: PeekTab): PeekData | null {
  const player = s.dataset.roster.find((p) => p.name === name)
  const sub = player ? [player.primaryPos ? posLabel(player.primaryPos) : '', hand(player.bats)].filter(Boolean).join('・') : ''
  const base = { name, number: player?.number, tab, sub }
  // the games in the filter, oldest first: the last five he played in, newest on the right
  const games = s.allSummaries.map((g) => g.game)

  if (tab === 'batting') {
    const b = s.batters.find((x) => x.name === name)
    if (!b) return null
    const byGame = playerGamePAs(s.batting, name)
    const recent = games.filter((g) => byGame.has(g.id)).slice(-PEEK_GAMES)
      .map((g) => ({ id: g.id, date: g.date, opponent: opponentLabel(g), cells: byGame.get(g.id) }))
    return {
      ...base,
      headline: [{ label: '打擊率', value: f3(b.avg) }, { label: '上壘率', value: f3(b.obp) }, { label: 'OPS', value: f3(b.ops) }],
      facts: [{ label: '打席', value: String(b.pa) }, { label: '安打', value: String(b.h) }, { label: '打點', value: String(b.rbi) }, { label: '盜壘', value: String(b.sb) }],
      recent,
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
    return {
      ...base,
      headline: [{ label: '防禦率', value: f2(p.era) }, { label: 'WHIP', value: f2(p.whip) }, { label: '三振', value: String(p.k) }],
      facts: [{ label: '局數', value: p.ipDisplay }, { label: '出賽', value: String(p.g) }, { label: '保送', value: String(p.bb) }, { label: '好球率', value: pct0(p.strikePct) }],
      recent,
    }
  }
  const f = s.fielders.find((x) => x.name === name)
  if (!f) return null
  return {
    ...base,
    sub: [f.positions.join(' / '), hand(player?.bats)].filter(Boolean).join('・') || sub,
    headline: [{ label: '守備率', value: f3(f.fpct) }, { label: '守備機會', value: String(f.tc) }, { label: '失誤', value: String(f.e) }],
    facts: [{ label: '出賽', value: String(f.g) }, { label: '刺殺', value: String(f.po) }, { label: '助殺', value: String(f.a) }, { label: '雙殺', value: String(f.dp) }],
    recent: [],
  }
}
