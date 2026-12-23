import { useDataStore } from '../store/data'
import { StrikeRatioCard } from '../components/charts/StrikeRatioCard'
import { usePageFilters } from '../hooks/usePageFilters'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { BedDouble, Download, Printer } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { downloadCsv } from '../lib/csv'
import { scopeText } from '../components/layout/FilterChips'
import { TEAM_NAME } from '../data/seed'
import { useLocation } from 'react-router-dom'
import { useLinkedSort } from '../hooks/useLinkedSort'
import { useOpenGame } from '../hooks/useOpenGame'
import { PageHeader } from '../components/layout/PageHeader'
import { Section, SectionNav } from '../components/layout/SectionNav'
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
import { StatGroup, StatTile } from '../components/ui/StatTile'
import { DemoBanner } from '../components/ui/DemoBanner'
import { useUiStore } from '../store/ui'
import { NoGames } from '../components/ui/NoGames'
import { BelowMinimum, compactColumns, tagNameColumn, useTableView, withFraction, withJerseyColumn, withLinked } from '../components/ui/jerseyColumn'
import { withNumbers } from '../data/rosterSort'
import { LeaderStrip, leaderOf, tieNote, type Leader, type LeaderResult } from '../components/ui/Leaders'
import { BarChartCard } from '../components/charts/lazy'
import { LineChartCard } from '../components/charts/lazy'
import { WorkloadCard, type WorkloadRow, type WorkloadSeg } from '../components/charts/WorkloadCard'
import { pointDate, seasonBreaks, spansSeasons, trendWindow } from '../data/timeScale'
import { DumbbellCard } from '../components/charts/DumbbellCard'
import { PitchCountCard, type PitchOuting } from '../components/charts/PitchCountCard'
import { AvailabilityCard } from '../components/charts/AvailabilityCard'
import { FindingTiles } from '../components/ui/FindingTiles'
import { pitchingFindings } from '../data/findings'
import { outings, restBoard } from '../data/pitchRest'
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
  const csw = useMemo(() => [...s.pitchers].filter((p) => p.pc >= 20).sort((a, b) => (b.cswPct ?? 0) - (a.cswPct ?? 0)).map((p) => ({ name: p.name, csw: Number(((p.cswPct ?? 0) * 100).toFixed(1)) })), [s.pitchers])
  // 長時間軸 (2026-12-04): across seasons a 10-game window, dates with their year and a divider at each season
  const multi = useMemo(() => spansSeasons(s.summaries.map((g) => g.game.date)), [s.summaries])
  const trendWin = trendWindow(multi)
  const trendBreaks = useMemo(() => (multi ? seasonBreaks(s.summaries.map((g) => ({ date: g.game.date, name: pointDate(g.game.date, true) }))) : undefined), [s.summaries, multi])
  const trend = useMemo(() => s.summaries.map((g, i) => {
    const window = s.summaries.slice(Math.max(0, i - trendWin + 1), i + 1).map((x) => x.game.id)
    const line = pitchingLines(s.pitching.filter((p) => window.includes(p.gameId)), [], params)
    const outs = line.reduce((a, l) => a + l.outs, 0), er = line.reduce((a, l) => a + l.er, 0), bb = line.reduce((a, l) => a + l.bb, 0), h = line.reduce((a, l) => a + l.h, 0)
    return { id: g.game.id, name: pointDate(g.game.date, multi), ERA: outs ? Number(((er * params.inningsPerGame) / (outs / 3)).toFixed(2)) : 0, WHIP: outs ? Number(((bb + h) / (outs / 3)).toFixed(2)) : 0 }
  }), [s.summaries, s.pitching, params, trendWin, multi])

  // 重點 / 誰投了多少 / 防禦率和 FIP / 每場用球數 / 誰可以投 (數據呈現改版 A＋C, 2026-12-02)
  const findings = useMemo(() => pitchingFindings({ pitchers: s.pitchers, teamPitch: s.teamPitch }), [s.pitchers, s.teamPitch])
  const setFilters = useDataStore((st) => st.setFilters)
  const allOutings = useMemo(() => outings(s.dataset), [s.dataset])
  const gameIds = useMemo(() => new Set(s.summaries.map((g) => g.game.id)), [s.summaries])
  const workload = useMemo<WorkloadRow[]>(() => {
    const by = new Map<string, WorkloadSeg[]>()
    for (const o of allOutings) {
      if (!gameIds.has(o.gameId) || o.pitches <= 0) continue
      by.set(o.pitcher, [...(by.get(o.pitcher) ?? []), { gameId: o.gameId, date: o.date, opponent: o.opponent, pitches: o.pitches }])
    }
    return [...by].map(([name, segs]) => ({ name, segs, total: segs.reduce((a, g) => a + g.pitches, 0), ipText: s.pitchers.find((p) => p.name === name)?.ipDisplay ?? '0.0' })).sort((a, b) => b.total - a.total).slice(0, 8)
  }, [allOutings, gameIds, s.pitchers])
  const dumbbell = useMemo(() => [...eraPool.list].filter((p) => p.era !== null && p.fip !== null).sort((a, b) => b.outs - a.outs).slice(0, 10).map((p) => ({ name: p.name, a: p.era as number, b: p.fip as number, n: `${p.ipDisplay} 局` })), [eraPool])
  const dumbbellScale = useMemo(() => {
    const vs = dumbbell.flatMap((d) => [d.a, d.b])
    const lo = Math.max(0, Math.floor(Math.min(...vs, 3) - 0.5)), hi = Math.ceil(Math.max(...vs, 3) + 0.5)
    const step = (hi - lo) / 3
    return { lo, hi, ticks: [lo, lo + step, lo + 2 * step, hi].map((v) => Number(v.toFixed(2))) }
  }, [dumbbell])
  const pitchGames = useMemo(() => s.summaries.map((g) => ({ id: g.game.id, date: g.game.date, opponent: g.game.opponent })), [s.summaries])
  const gameOutings = useMemo(() => {
    const out = new Map<string, Map<string, PitchOuting>>()
    for (const [gameId, lines] of pitchingByGame(s.pitching, [], params)) for (const [pitcher, l] of lines) {
      if (l.pc <= 0 && l.bf <= 0) continue
      const m = out.get(pitcher) ?? new Map<string, PitchOuting>(); m.set(gameId, { pitches: l.pc, ip: l.ipDisplay, r: l.r, k: l.k, bb: l.bb }); out.set(pitcher, m)
    }
    return out
  }, [s.pitching, params])
  const countPitchers = useMemo(() => [...gameOutings].map(([name, m]) => ({ name, total: [...m.values()].reduce((a, o) => a + o.pitches, 0) })).sort((a, b) => b.total - a.total).map((x) => x.name), [gameOutings])
  const today = localDate()
  // (every game, 隊內賽 from both sides too: an arm does not know which games the page counts)
  const board = useMemo(() => restBoard(s.full, today), [s.full, today])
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
  const csvButton = <Button size="sm" variant="ghost" icon={<Download />} title="把目前的表格（全部欄位）下載成 CSV，可用 Excel 開" onClick={() => downloadCsv(`投手成績.csv`, full, withNumbers(rows, s.dataset.roster), [`${TEAM_NAME} 投手成績`, scopeText(csvFilters, s.games), `ERA、FIP 以每場 ${params.inningsPerGame} 局換算；FIP 常數 ${params.fipConstant.toFixed(3)}；未達門檻（${college ? '大專規程' : '隊內'}）：IP < ${minIP}`, winNote, `來源：${window.location.href}`])}>CSV</Button>

  const qualSelect = <Select size="sm" label="門檻" aria-label="排行門檻" value={rule} onChange={(e) => setRule(e.target.value === 'college' ? 'college' : 'team')}
    options={[{ value: 'team', label: `隊內（IP ≥ ${ipDisplay(minOutsPitched('team', s.summary.games)).replace(/\.0$/, '')}）` }, { value: 'college', label: `規定局數（IP ≥ ${ipDisplay(minOutsPitched('college', s.summary.games)).replace(/\.0$/, '')}）` }]} />
  // 情境拆分: the batters the whole staff faced, or one pitcher's (by batters faced)
  const [splitWho, setSplitWho] = useState('')
  const splitRows = useMemo(() => (splitWho ? s.pitching.filter((p) => p.pitcher === splitWho) : s.pitching), [s.pitching, splitWho])
  const splitPicker = <Select size="sm" label="對象" aria-label="情境拆分的對象" value={splitWho} onChange={(e) => setSplitWho(e.target.value)}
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
  return (
    <>
      <PageHeader scoped title="投球" description={`ERA、FIP 以每場 ${params.inningsPerGame} 局換算（FIP 常數由我隊所有比賽推算，全隊 FIP＝全隊 ERA）；K/9、BB/9 以 9 局為基準。圖表門檻 IP ≥ ${minIP}${college ? '（大專規程）' : ''}。`}
        actions={<Button variant="outline" size="sm" icon={<BedDouble />} to="/pitching/rest" title="依 Pitch Smart 建議看每位投手要休幾天、哪天可以再投">投手休息表</Button>} />
      <SectionNav items={[{ id: 'highlights', label: '重點' }, { id: 'workload', label: '用球' }, { id: 'leaders', label: '領先者' }, { id: 'stats', label: '成績表' }, { id: 'platoon', label: '左右打' }, { id: 'splits', label: '情境' }, { id: 'charts', label: '圖表' }]} />
      <DemoBanner />
      <FindingTiles id="highlights" title="投手群重點" items={findings} />
      <StatGroup>
        <StatTile label="團隊 ERA" to="?view=basic&sort=era&dir=asc#stats" value={s.teamPitch.era ?? 0} format="era" note={`${s.teamPitch.ipDisplay} IP`} />
        {/* (not the team's FIP: its constant is set so that it equals the team's ERA, 2026-12-22) */}
        <StatTile label="失分／自責分" to="?view=basic&sort=r#stats" value={s.teamPitch.r} display={`${s.teamPitch.r} / ${s.teamPitch.er}`} note={`非自責分 ${s.teamPitch.r - s.teamPitch.er}`} />
        <StatTile label="CSW%" to="?view=process&sort=cswPct#stats" value={(s.teamPitch.cswPct ?? 0) * 100} format="pct" note="未揮棒好球＋揮空 ÷ 用球數" />
        <StatTile label="首球好球率" to="?view=process&sort=fStrikePct#stats" value={(s.teamPitch.fStrikePct ?? 0) * 100} format="pct" />
      </StatGroup>
      <div id="workload" className="scroll-mt-28 grid grid-cols-1 xl:grid-cols-2 gap-4 md:gap-5">
        <WorkloadCard rows={workload} onPick={(name) => openPlayer({ name })} onGame={(id) => openGame({ id })} onSeason={(from, to) => setFilters({ from, to })} />
        <DumbbellCard id="fip" title="防禦率和 FIP" subtitle={`${eraPool.small ? `還沒有 3 位投手達門檻（IP ≥ ${minIP}），先列投滿 3 局的投手，樣本還小。` : ''}FIP 只看三振、保送、全壘打；差距可能來自守備、事件順序或樣本太少`}
          rows={dumbbell} aLabel="防禦率" bLabel="FIP" lo={dumbbellScale.lo} hi={dumbbellScale.hi} ticks={dumbbellScale.ticks} format={(v) => v.toFixed(2)} onPick={(name) => openPlayer({ name })} emptyText="還沒有投手投滿 3 局" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 md:gap-5">
        <PitchCountCard className="xl:col-span-2" pitchers={countPitchers} games={pitchGames} outings={gameOutings} dailyMax={TEAM.pitchRest.dailyMax} onGame={(id) => openGame({ id })} />
        <AvailabilityCard available={board.available} resting={board.resting} idle={board.idle} today={today} />
      </div>
      <LeaderStrip id="leaders" leaders={leaders} numbers={numbers} rule={`防禦率、WHIP：${college ? '規定局數' : '隊內'} IP ≥ ${minIP}`} caption={college ? `・規定局數：防禦率、WHIP 需 IP ≥ ${minIP}（大專規程 1 局 × ${s.summary.games} 場）；防禦率同數比投球局數多、再比被安打少` : `・依上方篩選；防禦率、WHIP 需 IP ≥ ${minIP}`} />
      <Card id="stats" title="投手成績" subtitle={`IP < ${minIP} 標${college ? '還差幾局' : '「未達門檻」'}，不列入領先者與圖表${gapNote}${view === 'advanced' ? `。${winNote}；投手的 RE24 正值＝比一般情況少失分` : view === 'batted' ? '。每個比率只算有記那一項的擊球，小字是 分子/分母；GB＋LD＋FB＋PU＝100%（PU 是內野飛球），Pull／Center／Oppo 用對方打者左右打加落點；BABIP 不含全壘打與觸擊' : ''}`} flush action={<span className="flex items-center gap-3 flex-wrap justify-end">{tableView.toggle}{csvButton}{printButton}{qualSelect}<Checkbox label="只看達門檻" checked={qualifiedOnly} onChange={setQualifiedOnly} /></span>}>
        {/* the column set sits right on the table it changes (on a phone the table is screens below the page title) */}
        <div className="px-[var(--card-x)] py-3 border-b border-border"><Tabs size="sm" aria-label="欄位組" value={view} onChange={setView} items={[{ value: 'basic', label: '基本' }, { value: 'advanced', label: '進階' }, { value: 'process', label: '過程指標' }, { value: 'batted', label: '擊球剖面' }]} /></div>
        {tableView.cards
          ? <StatCards columns={cardColumns} lowFirst={LESS_IS_BETTER} scrollTo={hl} rows={withNumbers(rows, s.dataset.roster)} rowKey={(r) => r.name} key={`cards-${linked.tableKey}`} defaultSort={linked.sortKey && columnsFor(view).some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as never, dir: linked.dir } : { key: view === 'batted' ? 'bip' : 'outs', dir: 'desc' }} team={s.teamPitch} highlightKey={peek.name ?? hl} onRowClick={openPlayer} onOrder={setOrder} />
          : <div ref={tableView.box}><DataTable columns={tableColumns} all={full} tight={tableView.compact || short} snug={tableView.snug || narrow} rows={withNumbers(rows, s.dataset.roster)} rowKey={(r) => r.name} footer={footer} key={linked.tableKey} revealSort={!!linked.sortKey} defaultSort={linked.sortKey && columnsFor(view).some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as never, dir: linked.dir } : { key: view === 'batted' ? 'bip' : 'outs', dir: 'desc' }} highlightKey={peek.name ?? hl} scrollToHighlight={peeked.current ? 'nearest' : true} onRowClick={openPlayer} onOrder={setOrder} dense maxHeight={480} /></div>}
      </Card>
      <PlatoonCard id="platoon" side="pit" rows={s.pitching} />
      <SplitsCard id="splits" side="pit" rows={splitRows} who={splitWho || '全隊'} action={splitPicker} title="情境拆分（面對的打者）" />
      <Section id="charts">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
        <StrikeRatioCard rows={mix} onPick={(name) => openPlayer({ name })} />
        <BarChartCard title="CSW% 排行" subtitle="用球數 ≥ 20；未揮棒好球＋揮空 ÷ 用球數" data={csw} onBarClick={openPlayer} series={[{ key: 'csw', label: 'CSW%' }]} layout="horizontal" showLabels formatValue={(v) => `${v.toFixed(1)}%`} categoryWidth={64} />
        <LineChartCard title="ERA / WHIP 走勢" subtitle={s.summaries.length >= trendWin ? `近 ${trendWin} 場滾動${multi ? '（跨季時用 10 場，虛線是換季）' : ''}；點一下看那一場` : `目前 ${s.summaries.length} 場，為累計（滿 ${trendWin} 場後改為近 ${trendWin} 場滾動）；點一下看那一場`} onPointClick={openGame} data={trend} breaks={trendBreaks} series={[{ key: 'ERA', label: 'ERA' }, { key: 'WHIP', label: 'WHIP' }]} formatValue={(v) => v.toFixed(2)} />
      </div>
      </Section>
      <PlayerPeek tab="pitching" name={peek.name} order={order} onPick={peek.open} />
    </>
  )
}
