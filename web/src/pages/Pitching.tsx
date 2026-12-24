import { useDataStore } from '../store/data'
import { StrikeRatioCard, STRIKE_SMALL_SAMPLE } from '../components/charts/StrikeRatioCard'
import { usePageFilters } from '../hooks/usePageFilters'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Download, Printer } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { downloadCsv } from '../lib/csv'
import { TEAM_NAME } from '../data/seed'
import { useLocation } from 'react-router-dom'
import { useLinkedSort } from '../hooks/useLinkedSort'
import { useOpenGame } from '../hooks/useOpenGame'
import { FilterChips, scopeText } from '../components/layout/FilterChips'
import { Section, SectionNav } from '../components/layout/SectionNav'
import { Cols } from '../components/layout/Cols'
import { Card } from '../components/ui/Card'
import { DataTable, type Column } from '../components/ui/DataTable'
import { StatCards } from '../components/ui/StatCards'
import { PlayerPeek, usePeekNarrow, usePlayerPeek } from '../components/ui/PlayerPeek'
import { Tabs } from '../components/ui/Tabs'
import { Checkbox } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { SplitsCard } from '../components/ui/SplitsCard'
import { PlatoonCard } from '../components/ui/PlatoonCard'
import { battedColumns } from '../components/ui/BattedBallTable'
import { useQualRule } from '../hooks/useQualRule'
import { minOutsPitched, outsGapText } from '../data/qualify'
import { PitchingLead, byInnings, mostInnings } from '../components/ui/PitchingLead'
import { KWall } from '../components/ui/KWall'
import { strikeoutCards } from '../data/strikeouts'
import { usePlayerPhotos } from '../hooks/usePlayerPhotos'
import { DemoBanner } from '../components/ui/DemoBanner'
import { useUiStore } from '../store/ui'
import { NoGames } from '../components/ui/NoGames'
import { BelowMinimum, compactColumns, tagNameColumn, useTableView, withFraction, withJerseyColumn, withLinked } from '../components/ui/jerseyColumn'
import { withNumbers } from '../data/rosterSort'
import { LeaderStrip, leaderOf, tieNote, type Leader, type LeaderResult } from '../components/ui/Leaders'
import { LineChartCard } from '../components/charts/lazy'
import { PitcherTable, type PitcherRow } from '../components/charts/PitcherTable'
import { RecentPitchesCard, type RecentGame, type RecentRow } from '../components/charts/RecentPitchesCard'
import { bySeason, pointDate, seasonBreaks, spansSeasons, trendWindow } from '../data/timeScale'
import { DumbbellCard } from '../components/charts/DumbbellCard'
import { Fig, FigureTable, NameCell, nameWidth, RefBar, RefHead } from '../components/ui/FigureTable'
import { PitchCountCard, type PitchOuting } from '../components/charts/PitchCountCard'
import { availability, AvailabilityCard, type LastDay } from '../components/charts/AvailabilityCard'
import { armOutings, outings, restBoard } from '../data/pitchRest'
import { isIntra, storedId } from '../data/intrasquad'
import { seasonOfDate } from '../data/seasons'
import { localDate } from '../lib/dates'
import { TEAM } from '../config/team'
import { useStats } from '../hooks/useStats'
import { ipDisplay, pitchingByGame, pitchingLines, type PitchingLine } from '../data/stats'
import { f1, f2, f3, pct, signed1, signed2 } from '../lib/fmt'
import { useWinData } from '../hooks/useWinData'
import { teamWinPitching, withWinPitching } from '../data/winTimeline'

type View = 'basic' | 'advanced' | 'process' | 'batted'

function columnsFor(view: View): Column<PitchingLine>[] {
  const name: Column<PitchingLine> = { key: 'name', header: '投手', className: 'font-medium', sortable: true }
  // (`hint`: what the letters mean for a pitcher, where the batting tables use the same ones)
  const n = (key: keyof PitchingLine & string, header: string, hint?: string): Column<PitchingLine> => ({ key, header, align: 'right', sortable: true, hint })
  const r2 = (key: keyof PitchingLine & string, header: string): Column<PitchingLine> => ({ key, header, align: 'right', sortable: true, format: (v) => f2(v as number | null) })
  const r3 = (key: keyof PitchingLine & string, header: string): Column<PitchingLine> => ({ key, header, align: 'right', sortable: true, format: (v) => f3(v as number | null) })
  const p = (key: keyof PitchingLine & string, header: string): Column<PitchingLine> => ({ key, header, align: 'right', sortable: true, format: (v) => pct(v as number | null) })
  const frac = (key: keyof PitchingLine & string, header: string, parts: (r: PitchingLine) => [number, number]): Column<PitchingLine> => ({ key, header, align: 'right', sortable: true, format: (v, r) => withFraction(pct(v as number | null), ...parts(r)), text: (v) => pct(v as number | null) })
  const ip: Column<PitchingLine> = { key: 'outs', header: 'IP', align: 'right', sortable: true, format: (_, row) => row.ipDisplay }
  if (view === 'basic') return [name, n('g', 'G', 'pG'), n('gs', 'GS'), n('w', 'W'), n('l', 'L'), n('sv', 'SV'), n('hld', 'HLD'), ip, n('bf', 'BF'), n('pc', 'PC'), n('k', 'K'), n('bb', 'BB', 'pBB'), n('hbp', 'HBP', 'pHBP'), n('h', 'H', 'pH'), n('hr', 'HR', 'pHR'), n('r', 'R', 'pR'), n('er', 'ER'), r2('era', 'ERA'), r2('whip', 'WHIP')]
  // 獲勝機率模型 (data/winTimeline): site only, never in the Excel 總表; a pitcher's RE24 > 0 = fewer runs than expected
  const wpa: Column<PitchingLine> = { key: 'wpa', header: 'WPA', align: 'right', sortable: true, format: signed2 }
  const re24: Column<PitchingLine> = { key: 're24', header: 'RE24', align: 'right', sortable: true, format: signed1 }
  if (view === 'advanced') return [name, ip, r2('era', 'ERA'), r2('fip', 'FIP'), wpa, re24, r2('whip', 'WHIP'), r2('k7', 'K/7'), r2('k9', 'K/9'), r2('bb9', 'BB/9'), r2('h9', 'H/9'), r2('kbb', 'K/BB'), frac('kPct', 'K%', (r) => [r.k, r.bf]), frac('bbPct', 'BB%', (r) => [r.bb, r.bf]), r3('oppAvg', '被打擊率'), r3('oppObp', '被上壘率'), r3('babip', 'BABIP'), p('lobPct', 'LOB%'), n('wp', 'WP'), n('bk', 'BK'), n('sba', 'SBA'), n('cs', 'CS'), n('pk', 'PK'),
    // 繼承跑者 (IR) and how many scored, 救援失敗, walks who came around to score
    n('ir', 'IR'), frac('irsPct', 'IRS%', (r) => [r.irs, r.ir]), n('bs', 'BS'), frac('bbScoredPct', '保送得分%', (r) => [r.bbScored, r.bb])]
  // 擊球剖面 (Baseball Savant 版型，components/ui/BattedBallTable): 各比率只算有記那一項的擊球 (軌跡／落點＋對方打者左右打／強度)
  if (view === 'batted') return [name, ...battedColumns<PitchingLine>()]
  return [name, n('bf', 'BF'), n('pc', 'PC'), frac('strikePct', 'Strike%', (r) => [r.strikes, r.pc]), p('fStrikePct', 'F-Strike%'), p('cswPct', 'CSW%'), p('whiffPct', 'Whiff%'), { key: 'pPerIP', header: 'P/IP', align: 'right', sortable: true, format: (v) => f1(v as number | null) }, { key: 'pPerBF', header: 'P/BF', align: 'right', sortable: true, format: (v) => f2(v as number | null) }, n('bip', 'BIP'), p('gbPct', 'GB%'), p('fbPct', 'FB%'), p('iffbPct', 'IFFB%'), p('ldPct', 'LD%'), p('hardPct', 'Hard%'),
    { key: 'goAo', header: 'GO/AO', align: 'right', sortable: true, format: (v, r) => withFraction(f2(v as number | null), r.go, r.ao), text: (v) => f2(v as number | null) },
    frac('leadoffOutPct', '首打者出局%', (r) => [r.leadoffOuts, r.leadoffBf]), n('inn123', '三上三下'), frac('inn13Pct', '13球內局%', (r) => [r.inn13, r.pitchInn])]
}


/** 卡片: the lowest first when one of these is picked */
const LESS_IS_BETTER = ['era', 'whip', 'fip', 'bbPct', 'bb9', 'h9', 'oppAvg', 'oppObp', 'babip', 'hardPct', 'h', 'r', 'er', 'bb', 'hr', 'hbp', 'wp', 'pPerIP', 'pPerBF']

export function PitchingPage() {
  const s = useStats()
  const openGame = useOpenGame()
  const params = s.params
  const linked = useLinkedSort<View>(['basic', 'advanced', 'process', 'batted'], 'basic')
  const { view, setView } = linked
  // a player's tile linked here (球員頁「全隊排行」): mark his row
  const { search } = useLocation()
  const hl = new URLSearchParams(search).get('hl') ?? undefined
  // a row (or a name on a chart) opens 球員快看 beside the page; its 「看完整球員頁」 goes to the player
  const peek = usePlayerPeek('pitching')
  const [order, setOrder] = useState<string[]>([])
  const peeked = useRef(false)
  if (peek.name) peeked.current = true
  const openPlayer = (d: { name: string }) => peek.open(d.name)
  // 門檻: 隊內 (IP ≥ 0.7 × games) or 大專規程 (IP ≥ 1 × games), compared in outs (data/qualify.ts)
  const [rule, setRule] = useQualRule()
  const college = rule === 'college'
  const minOuts = minOutsPitched(rule, s.summary.games)
  const minIP = ipDisplay(minOuts).replace(/\.0$/, '')
  const [qualifiedOnly, setQualifiedOnly] = useState(false)
  // WPA / RE24 from the win-probability model, on the filtered plate appearances
  const win = useWinData()
  const pitchers = useMemo(() => withWinPitching(s.pitchers, s.pitching, win), [s.pitchers, s.pitching, win])
  const teamWin = useMemo(() => teamWinPitching(s.pitching, win), [s.pitching, win])
  const winNote = `WPA、RE24 依獲勝機率模型估計，Excel 總表不計算${teamWin.approxPas ? `；其中 ${Math.round((100 * teamWin.approxPas) / teamWin.pas)}% 打席的壘上狀況是推估` : ''}；描述發生了什麼，不代表預測能力`
  const rows = useMemo(() => (qualifiedOnly ? pitchers.filter((p) => p.outs >= minOuts) : pitchers), [pitchers, qualifiedOnly, minOuts])

  // ERA 與 FIP: the pitchers who reach the 門檻; while fewer than 3 do, the ones with 3 innings or more, said to be a small
  // sample (one bar for the one qualified pitcher read as the whole staff, 2026-12-01)
  const eraPool = useMemo(() => {
    const q = s.pitchers.filter((p) => p.outs >= minOuts)
    return q.length >= 3 || minOuts <= 9 ? { list: q, small: false } : { list: s.pitchers.filter((p) => p.outs >= 9), small: true }
  }, [s.pitchers, minOuts])
  // 好壞球分佈: every pitcher who threw (the card sorts them itself)
  const mix = useMemo(() => s.pitchers.filter((p) => p.pc > 0).map((p) => ({ name: p.name, strikes: p.strikes, balls: p.balls })), [s.pitchers])
  const csw = useMemo(() => s.pitchers.filter((p) => p.pc >= 20 && p.cswPct !== null).sort((a, b) => (b.cswPct as number) - (a.cswPct as number) || b.pc - a.pc).slice(0, 12), [s.pitchers])
  // (the team's line never so far right that its words leave the card)
  const cswMax = Math.max(0.05, ...csw.map((p) => (p.cswPct as number) * 1.04), (s.teamPitch.cswPct ?? 0) / 0.64)
  // 長時間軸 (2026-12-04): across seasons a 10-game window, dates with their year and a divider at each season
  const multi = useMemo(() => spansSeasons(s.summaries.map((g) => g.game.date)), [s.summaries])
  const trendWin = trendWindow(multi)
  // (the games with a pitching row: one typed in with the batting only would stand on the line as 0.00)
  const trendGames = useMemo(() => { const ids = new Set(s.pitching.map((p) => p.gameId)); return s.summaries.filter((g) => ids.has(g.game.id)) }, [s.summaries, s.pitching])
  const trendBreaks = useMemo(() => (multi ? seasonBreaks(trendGames.map((g) => ({ date: g.game.date, name: pointDate(g.game.date, true) }))) : undefined), [trendGames, multi])
  const trend = useMemo(() => trendGames.flatMap((g, i) => {
    const window = trendGames.slice(Math.max(0, i - trendWin + 1), i + 1).map((x) => x.game.id)
    const line = pitchingLines(s.pitching.filter((p) => window.includes(p.gameId)), [], params)
    const outs = line.reduce((a, l) => a + l.outs, 0), er = line.reduce((a, l) => a + l.er, 0), bb = line.reduce((a, l) => a + l.bb, 0), h = line.reduce((a, l) => a + l.h, 0)
    // (nobody out yet: there is no rate, and 0.00 would read as a perfect one)
    return outs ? [{ id: g.game.id, name: pointDate(g.game.date, multi), ERA: Number(((er * params.inningsPerGame) / (outs / 3)).toFixed(2)), WHIP: Number(((bb + h) / (outs / 3)).toFixed(2)) }] : []
  }), [trendGames, s.pitching, params, trendWin, multi])

  // (「12.00」 on the axis is a figure wider than 「3.00」)
  const trendAxis = Math.max(0, ...trend.flatMap((t) => [t.ERA, t.WHIP])) > 8 ? 50 : undefined

  // the opening: the pitcher with the most innings, and every strikeout on its card
  const ace = useMemo(() => mostInnings(s.pitchers), [s.pitchers])
  const inOrder = useMemo(() => s.pitchers.filter((p) => p.bf > 0 || p.outs > 0).sort(byInnings), [s.pitchers])
  const { photos, settled } = usePlayerPhotos()
  const configured = useDataStore((st) => st.cloud.configured)
  const kRows = useMemo(() => {
    // (in the order of the games: a game typed in later may stand after a newer one in the rows)
    const at = new Map(s.allSummaries.map((g, i) => [g.game.id, i]))
    const cards = strikeoutCards([...s.pitching].sort((a, b) => (at.get(a.gameId) ?? 0) - (at.get(b.gameId) ?? 0)))
    return inOrder.map((p) => ({ name: p.name, cards: cards.get(p.name) ?? [] })).filter((r) => r.cards.length).sort((a, b) => b.cards.length - a.cards.length)
  }, [s.pitching, inOrder, s.allSummaries])
  // the games with a pitching row, oldest first; a 隊內賽 the filter counts is one game, its two sides' pitchers together
  const thrown = useMemo<RecentGame[]>(() => {
    const ids = new Set(s.pitching.map((p) => storedId(p.gameId))), out = new Map<string, RecentGame>()
    for (const { game } of s.allSummaries) { const id = storedId(game.id); if (ids.has(id) && !out.has(id)) out.set(id, { id, date: game.date, opponent: isIntra(game) ? '隊內賽' : game.opponent }) }
    return [...out.values()]
  }, [s.pitching, s.allSummaries])
  const setFilters = useDataStore((st) => st.setFilters)
  const allOutings = useMemo(() => outings(s.dataset), [s.dataset])
  // 投手: every pitcher, the most innings first; across seasons each with his innings season by season
  const pitcherRows = useMemo<PitcherRow[]>(() => {
    const date = new Map(s.allSummaries.map((g) => [g.game.id, g.game.date]))
    const row = (p: PitchingLine): PitcherRow => ({ name: p.name, outs: p.outs, ip: p.ipDisplay, era: p.era, whip: p.whip, r: p.r })
    const by = new Map<string, Array<{ date: string; outs: number }>>()
    if (multi) for (const [gameId, lines] of pitchingByGame(s.pitching, [], params)) for (const [name, l] of lines) by.set(name, [...(by.get(name) ?? []), { date: date.get(gameId) ?? '', outs: l.outs }])
    return inOrder.map((p) => ({
      ...row(p),
      ...(multi ? { seasons: bySeason(by.get(p.name) ?? [], (x) => x.date).map((b) => ({ label: b.label, outs: b.items.reduce((n, x) => n + x.outs, 0) })).filter((x) => x.outs > 0).map((x) => ({ ...x, ip: ipDisplay(x.outs) })) } : {}),
    }))
  }, [inOrder, s.pitching, s.allSummaries, params, multi])
  const seasons = useMemo(() => (multi ? bySeason(s.summaries, (g) => g.game.date).filter((b) => b.from).map(({ label, from, to }) => ({ label, from, to })) : []), [s.summaries, multi])
  const dumbbell = useMemo(() => [...eraPool.list].filter((p) => p.era !== null && p.fip !== null).sort((a, b) => b.outs - a.outs).slice(0, 10).map((p) => ({ name: p.name, a: p.era as number, b: p.fip as number, n: `${p.ipDisplay} 局`, soft: p.outs < minOuts })), [eraPool, minOuts])
  const gameOutings = useMemo(() => {
    const out = new Map<string, Map<string, PitchOuting>>(), outs = new Map<string, number>(), partial = new Set(allOutings.filter((o) => o.unknownPAs).map((o) => `${o.gameId}|${o.pitcher}`))
    for (const [gameId, lines] of pitchingByGame(s.pitching, [], params)) for (const [pitcher, l] of lines) {
      if (l.pc <= 0 && l.bf <= 0) continue
      // (a 隊內賽 he pitched for both sides is one game of one arm)
      const m = out.get(pitcher) ?? new Map<string, PitchOuting>(), id = storedId(gameId), was = m.get(id), n = (outs.get(`${id}|${pitcher}`) ?? 0) + l.outs
      outs.set(`${id}|${pitcher}`, n)
      m.set(id, { pitches: l.pc + (was?.pitches ?? 0), partial: partial.has(`${gameId}|${pitcher}`) || !!was?.partial, ip: ipDisplay(n), r: l.r + (was?.r ?? 0), k: l.k + (was?.k ?? 0), bb: l.bb + (was?.bb ?? 0) })
      out.set(pitcher, m)
    }
    return out
  }, [s.pitching, params, allOutings])
  const countPitchers = useMemo(() => [...gameOutings].map(([name, m]) => ({ name, total: [...m.values()].reduce((a, o) => a + o.pitches, 0) })).sort((a, b) => b.total - a.total).map((x) => x.name), [gameOutings])
  const today = localDate()
  // (every game, 隊內賽 from both sides too: an arm does not know which games the page counts)
  const arms = useMemo(() => armOutings(s.full), [s.full])
  const board = useMemo(() => restBoard(s.full, today, undefined, arms), [s.full, today, arms])
  // the last day each of them threw, in the season of the latest outing
  const lastDays = useMemo(() => {
    const past = arms.filter((o) => o.date <= today), season = seasonOfDate(past.reduce((d, o) => (o.date > d ? o.date : d), ''))
    const out = new Map<string, LastDay>()
    for (const o of past) {
      if (seasonOfDate(o.date) !== season) continue
      const was = out.get(o.pitcher)
      if (!was || o.date > was.date) out.set(o.pitcher, { date: o.date, pitches: o.pitches, unknownPAs: o.unknownPAs })
      else if (o.date === was.date) out.set(o.pitcher, { ...was, pitches: was.pitches + o.pitches, unknownPAs: was.unknownPAs + o.unknownPAs })
    }
    return out
  }, [arms, today])
  // 最近四場的用球數: the pitchers who threw in them, in the order of 誰可以投 beside it (read across, a line is one man)
  const recentGames = useMemo(() => thrown.slice(-4), [thrown])
  const recentRows = useMemo<RecentRow[]>(() => {
    const ids = new Set(recentGames.map((g) => g.id)), by = new Map<string, RecentRow['by']>()
    for (const o of allOutings) {
      const id = storedId(o.gameId)
      if (!ids.has(id)) continue
      // (a 隊內賽 he pitched for both sides: every pitch of that day, as 誰可以投 counts them)
      const m: RecentRow['by'] = by.get(o.pitcher) ?? new Map(), was = m.get(id)
      by.set(o.pitcher, m.set(id, { pitches: o.pitches + (was?.pitches ?? 0), unknownPAs: o.unknownPAs + (was?.unknownPAs ?? 0) }))
    }
    const { wait, thrown: may } = availability({ ...board, last: lastDays }), place = new Map([...wait, ...may].map((r, i) => [r.name, i]))
    return inOrder.filter((p) => by.has(p.name)).map((p) => ({ name: p.name, by: by.get(p.name)! })).sort((a, b) => (place.get(a.name) ?? Infinity) - (place.get(b.name) ?? Infinity) || 0)
  }, [allOutings, recentGames, inOrder, board, lastDays])
  const numbers = useMemo(() => new Map(s.dataset.roster.map((p) => [p.name, p.number])), [s.dataset.roster])
  const leaders = useMemo(() => {
    const q = (p: PitchingLine) => p.outs >= minOuts
    const to = (n: string) => `/players?player=${encodeURIComponent(n)}&tab=pitching`
    const line = (n: string) => s.pitchers.find((p) => p.name === n)
    const out: Leader[] = []
    const add = (label: string, l: LeaderResult | null, fmt: (v: number) => string, note?: (n: string) => string | undefined) => {
      if (l) out.push({ label, value: fmt(l.value), names: l.names, to: to(l.names[0]), note: [note?.(l.names[0]), tieNote(l)].filter(Boolean).join('・') || undefined })
    }
    // 大專規程: an ERA tie goes to more innings, then fewer hits
    const eraTies = college ? [{ get: (p: PitchingLine) => p.outs, label: '投球局數' }, { get: (p: PitchingLine) => p.h, low: true, label: '被安打少' }] : undefined
    const early = (label: string) => s.pitchers.length > 0 && out.push({ label, value: '樣本還小', names: [], to: '', note: `還沒有人達 IP ≥ ${minIP}` })
    const eraL = leaderOf(s.pitchers, (p) => p.era, { low: true, qualifies: q, ties: eraTies }), whipL = leaderOf(s.pitchers, (p) => p.whip, { low: true, qualifies: q })
    if (eraL) add('防禦率', eraL, (v) => f2(v), (n) => `${line(n)?.ipDisplay} 局`); else early('防禦率')
    if (whipL) add('WHIP', whipL, (v) => f2(v), (n) => `${line(n)?.ipDisplay} 局`); else early('WHIP')
    add('三振', leaderOf(s.pitchers, (p) => p.k), String, (n) => `${line(n)?.bf} 名打者`)
    add('投球局數', leaderOf(s.pitchers, (p) => p.outs), (v) => `${Math.floor(v / 3)}.${v % 3}`, (n) => `${line(n)?.g} 場`)
    add('勝投', leaderOf(s.pitchers, (p) => p.w), String, (n) => `${line(n)?.w} 勝 ${line(n)?.l} 敗`)
    return out.slice(0, 5)
  }, [s.pitchers, minOuts, college])

  // (the page makes room at the click, the address follows a moment later)
  const opening = useUiStore((st) => st.peek?.name ?? null)
  const narrow = usePeekNarrow(peek.name ?? opening)
  const tableView = useTableView({ cards: true, held: narrow, fit: `${linked.tableKey}|${view}|${minOuts}|${rows.length}|${s.teamPitch.bf}` })
  const short = tableView.short || narrow
  const below = (r: PitchingLine) => (r.outs < minOuts ? <BelowMinimum gap={college ? outsGapText(r.outs, minOuts) : undefined} /> : null)
  const COMPACT: Record<View, string[]> = { basic: ['outs', 'era', 'whip', 'k'], advanced: ['outs', 'era', 'fip', 'k7'], process: ['pc', 'strikePct', 'cswPct', 'whiffPct'], batted: ['bip', 'gbPct', 'fbPct', 'hardPct'] }
  const full = withJerseyColumn(columnsFor(view))
  // where the full table is wider than its box, and beside an open, docked 球員快看: the columns people look up, not all twenty
  const NARROW: Record<View, string[]> = { basic: ['outs', 'era', 'whip', 'k', 'bb', 'h', 'r', 'er'], advanced: ['outs', 'era', 'fip', 'whip', 'k7', 'kPct', 'bbPct', 'oppAvg'], process: ['pc', 'strikePct', 'fStrikePct', 'cswPct', 'whiffPct', 'pPerIP'], batted: ['bip', 'gbPct', 'fbPct', 'ldPct', 'hardPct'] }
  const tableColumns = tableView.compact ? compactColumns(full, COMPACT[view], below) : short ? compactColumns(full, NARROW[view], below) : tagNameColumn(full, below)
  const cardColumns = withLinked(tableColumns, full, linked.sortKey)
  // 匯出 CSV: the full table of this tab (every column), with what it covers on top
  const csvFilters = usePageFilters()
  const csvButton = <Button size="sm" variant="ghost" className="print:hidden" icon={<Download />} title="把目前的表格（全部欄位）下載成 CSV，可用 Excel 開" onClick={() => downloadCsv(`投手成績.csv`, full, withNumbers(rows, s.dataset.roster), [`${TEAM_NAME} 投手成績`, scopeText(csvFilters, s.games), `ERA、FIP 以每場 ${params.inningsPerGame} 局換算；FIP 常數 ${params.fipConstant.toFixed(3)}；未達門檻（${college ? '大專規程' : '隊內'}）：IP < ${minIP}`, winNote, `來源：${window.location.href}`])}>CSV</Button>

  const qualSelect = <Select size="sm" label="門檻" aria-label="排行門檻" value={rule} onChange={(e) => setRule(e.target.value === 'college' ? 'college' : 'team')}
    options={[{ value: 'team', label: `隊內（IP ≥ ${ipDisplay(minOutsPitched('team', s.summary.games)).replace(/\.0$/, '')}）` }, { value: 'college', label: `規定局數（IP ≥ ${ipDisplay(minOutsPitched('college', s.summary.games)).replace(/\.0$/, '')}）` }]} />
  // 情境拆分: the batters the whole staff faced, or one pitcher's (by batters faced)
  const [splitWho, setSplitWho] = useState('')
  const splitRows = useMemo(() => (splitWho ? s.pitching.filter((p) => p.pitcher === splitWho) : s.pitching), [s.pitching, splitWho])
  const splitPicker = <Select size="sm" label="對象" aria-label="情境拆分的對象" className="max-sm:max-w-[13rem]" value={splitWho} onChange={(e) => setSplitWho(e.target.value)}
    options={[{ value: '', label: '全隊' }, ...[...s.pitchers].filter((p) => p.bf > 0).sort((a, b) => b.bf - a.bf).map((p) => ({ value: p.name, label: `${p.name}（面對 ${p.bf} 人次）` }))]} />
  const gapNote = s.teamPitch.sitGaps > 0 ? `；有 ${s.teamPitch.sitGaps} 次換投發生在沒有記壘上跑者的半局（較早匯入的比賽），IR、IRS%、BS 沒有算這幾次` : ''
  // 列印: one A4 page of the batting and pitching totals in the current filter (the filters travel in the link)
  const printButton = <Button size="sm" variant="ghost" icon={<Printer />} to={`/print/stats${search}`} title="依目前篩選印出一頁累計成績表">列印</Button>

  const footer = useMemo(() => {
    const t = { ...s.teamPitch, wpa: teamWin.wpa, re24: teamWin.re24 }
    const f: Partial<Record<keyof PitchingLine, ReactNode>> = { name: '球隊合計' }
    for (const c of columnsFor(view)) { if (c.key === 'name') continue; f[c.key] = c.format ? c.format(t[c.key], t) : String(t[c.key] ?? '') }
    return f
  }, [s.teamPitch, view, teamWin])

  if (!s.summary.games && !s.pitching.length) return <NoGames title="投球"><PlayerPeek tab="pitching" name={peek.name} order={order} onPick={peek.open} /></NoGames>
  const pick = (name: string) => openPlayer({ name })
  const lead = <PitchingLead title="投球" team={s.teamPitch} games={new Set(s.allSummaries.map((g) => storedId(g.game.id))).size} pitcher={ace} number={ace && numbers.get(ace.name)} photo={ace && photos.get(ace.name)} ready={settled || !configured} onPick={pick} />
  const mayPitch = <AvailabilityCard available={board.available} resting={board.resting} idle={board.idle} last={lastDays} today={today} room={recentRows.length || undefined} onPick={pick} />
  const peekPanel = <PlayerPeek tab="pitching" name={peek.name} order={order} onPick={peek.open} />
  // one game: no line through one point, no FIP out of an inning or two (進階 has it), and its pitches are said once (用球數)
  const one = thrown.length === 1
  // games without a pitching row (only the batting was typed in): said once, instead of a page of empty tables
  if (!ace) return <>{lead}<FilterChips /><DemoBanner />{mayPitch}{peekPanel}</>
  return (
    <>
      {lead}
      <KWall id="strikeouts" rows={kRows} onPick={pick} />
      <SectionNav items={[{ id: 'strikeouts', label: '三振' }, { id: 'pitchers', label: '投手' }, { id: 'workload', label: '用球' }, { id: 'leaders', label: '領先者' }, { id: 'stats', label: '成績表' }, { id: 'platoon', label: '左右打' }, { id: 'splits', label: '情境' }, { id: 'charts', label: '圖表' }]} />
      <FilterChips />
      <DemoBanner />
      <PitcherTable id="pitchers" rows={pitcherRows} team={{ name: '全隊', outs: s.teamPitch.outs, ip: s.teamPitch.ipDisplay, era: s.teamPitch.era, whip: s.teamPitch.whip, r: s.teamPitch.r }}
        minOuts={minOuts} minIP={minIP} inningsPerGame={params.inningsPerGame} seasons={seasons} onSeason={(from, to) => setFilters({ from, to })} onPick={pick} />
      <Section id="workload">
        <Cols className={recentRows.length ? '@4xl:grid-cols-[3fr_2fr]' : undefined}>
          <RecentPitchesCard games={recentGames} rows={recentRows} dailyMax={TEAM.pitchRest.dailyMax} onGame={(id) => openGame({ id })} onPick={pick} />
          {mayPitch}
        </Cols>
      </Section>
      <LeaderStrip id="leaders" whole leaders={leaders} numbers={numbers} rule={`防禦率、WHIP：${college ? '規定局數' : '隊內'} IP ≥ ${minIP}`} caption={college ? `・規定局數：防禦率、WHIP 需 IP ≥ ${minIP}（大專規程 1 局 × ${s.summary.games} 場）；防禦率同數比投球局數多、再比被安打少` : `・依上方篩選；防禦率、WHIP 需 IP ≥ ${minIP}`} />
      <Card id="stats" title="投手成績" subtitle={`ERA、FIP 以每場 ${params.inningsPerGame} 局換算；IP < ${minIP} 標${college ? '還差幾局' : '「未達門檻」'}，不列入領先者與圖表${gapNote}${view === 'advanced' ? `。FIP 常數由我隊所有比賽推算（全隊 FIP＝全隊 ERA）；K/9、BB/9 以 9 局為基準。${winNote}；投手的 RE24 正值＝比一般情況少失分` : view === 'batted' ? '。每個比率只算有記那一項的擊球，小字是 分子/分母；GB＋LD＋FB＋PU＝100%（PU 是內野飛球），Pull／Center／Oppo 用對方打者左右打加落點；BABIP 不含全壘打與觸擊' : ''}`} flush action={<span className="flex items-center gap-3 flex-wrap justify-end">{tableView.toggle}{csvButton}{printButton}{qualSelect}<Checkbox label="只看達門檻" checked={qualifiedOnly} onChange={setQualifiedOnly} /></span>}>
        {/* the column set sits right on the table it changes (on a phone the table is screens below the page title) */}
        <div className="px-[var(--card-x)] py-3 border-b border-border"><Tabs size="sm" aria-label="欄位組" value={view} onChange={setView} items={[{ value: 'basic', label: '基本' }, { value: 'advanced', label: '進階' }, { value: 'process', label: '過程指標' }, { value: 'batted', label: '擊球剖面' }]} /></div>
        {tableView.cards
          ? <StatCards columns={cardColumns} lowFirst={LESS_IS_BETTER} scrollTo={hl} rows={withNumbers(rows, s.dataset.roster)} rowKey={(r) => r.name} key={`cards-${linked.tableKey}`} defaultSort={linked.sortKey && columnsFor(view).some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as never, dir: linked.dir } : { key: view === 'batted' ? 'bip' : 'outs', dir: 'desc' }} team={s.teamPitch} highlightKey={peek.name ?? hl} onRowClick={openPlayer} onOrder={setOrder} />
          : <div ref={tableView.box}><DataTable columns={tableColumns} all={full} tight={tableView.compact || short} snug={tableView.snug || narrow} rows={withNumbers(rows, s.dataset.roster)} rowKey={(r) => r.name} footer={footer} key={linked.tableKey} revealSort={!!linked.sortKey} defaultSort={linked.sortKey && columnsFor(view).some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as never, dir: linked.dir } : { key: view === 'batted' ? 'bip' : 'outs', dir: 'desc' }} highlightKey={peek.name ?? hl} scrollToHighlight={peeked.current ? 'nearest' : true} onRowClick={openPlayer} onOrder={setOrder} dense maxHeight={600} /></div>}
      </Card>
      <PlatoonCard id="platoon" side="pit" rows={s.pitching} tight />
      {/* (the 球數 tab's own switch as wide as its words, not as the card) */}
      <div className="[&_div:has(>[role=tablist])]:self-start"><SplitsCard id="splits" side="pit" rows={splitRows} who={splitWho || '全隊'} action={splitPicker} tight /></div>
      <Section id="charts">
      {/* (what came of the pitching side by side, then the pitches: about as many rows on the left as on the right) */}
      <Cols className="@4xl:grid-cols-2">
        {!one && <DumbbellCard id="fip" className={trend.length > 1 ? undefined : '@4xl:col-span-2'} title="防禦率和 FIP" subtitle={`${eraPool.small ? `還沒有 3 位投手達門檻（IP ≥ ${minIP}），先列投滿 3 局的投手，樣本還小。` : ''}FIP 只看三振、保送、全壘打；差距可能來自守備、事件順序或樣本太少。虛線是全隊（全隊 FIP＝全隊防禦率）`}
          rows={dumbbell} team={s.teamPitch.era} aLabel="防禦率" bLabel="FIP" format={(v) => f2(v).replace('-', '−')} onPick={pick} emptyText="還沒有投手投滿 3 局" />}
        {trend.length > 1 && <LineChartCard title="ERA / WHIP 走勢" subtitle={trendGames.length >= trendWin ? `近 ${trendWin} 場滾動${multi ? '（跨季時用 10 場，虛線是換季）' : ''}；點一下看那一場` : `目前 ${trendGames.length} 場，為累計（滿 ${trendWin} 場後改為近 ${trendWin} 場滾動）；點一下看那一場`} onPointClick={openGame} data={trend} breaks={trendBreaks} series={[{ key: 'ERA', label: 'ERA', color: 'var(--ours)' }, { key: 'WHIP', label: 'WHIP', color: 'var(--ink-2)' }]} formatValue={(v) => v.toFixed(2)} yWidth={trendAxis} />}
        <StrikeRatioCard rows={mix} onPick={pick} className={csw.length > 1 ? undefined : '@4xl:col-span-2'} />
        {/* (one name is no ranking: 過程指標 has his) */}
        {csw.length > 1 && <Card title="CSW% 排行" subtitle={`沒揮棒的好球＋揮空 ÷ 用球數；用球數 ≥ 20 的投手，前 12 名；灰字：不到 ${STRIKE_SMALL_SAMPLE} 球`}>
          <div className="@container"><FigureTable label="CSW% 排行" rows={csw} rowKey={(p) => p.name} onRow={openPlayer} rowLabel={(p) => `${p.name}：CSW ${pct(p.cswPct)}，${p.pc} 球`}
              columns={[
                { key: 'name', head: <span className="sr-only">投手</span>, width: nameWidth(csw.map((p) => p.name), 25), align: 'left', cell: (p) => <NameCell name={p.name} /> },
                { key: 'pc', head: '球數', width: 12, cell: (p) => <Fig soft>{p.pc}</Fig> },
                { key: 'csw', head: 'CSW%', width: 21, cell: (p) => <Fig lead soft={p.pc < STRIKE_SMALL_SAMPLE} className={p.pc < STRIKE_SMALL_SAMPLE ? 'font-medium!' : undefined}>{pct(p.cswPct)}</Fig> },
                { key: 'bar', align: 'left', head: s.teamPitch.cswPct === null ? undefined : <span className="block ml-3.5 md:ml-5"><RefHead line={s.teamPitch.cswPct} max={cswMax}>全隊 {pct(s.teamPitch.cswPct)}</RefHead></span>, cell: (p) => <RefBar className="ml-3.5 md:ml-5" value={p.cswPct as number} max={cswMax} line={s.teamPitch.cswPct} /> },
              ]} /></div>
        </Card>}
      </Cols>
      {!one && <PitchCountCard pitchers={countPitchers} games={thrown} outings={gameOutings} dailyMax={TEAM.pitchRest.dailyMax} onGame={(id) => openGame({ id })} />}
      </Section>
      {peekPanel}
    </>
  )
}
