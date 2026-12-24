import { useMemo, useRef, useState, type ReactNode } from 'react'
import { usePageFilters } from '../hooks/usePageFilters'
import { Download, Printer } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { downloadCsv } from '../lib/csv'
import { TEAM_NAME } from '../data/seed'
import { useLocation } from 'react-router-dom'
import { useLinkedSort } from '../hooks/useLinkedSort'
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
import { minPlateAppearances, paGapText } from '../data/qualify'
import { DemoBanner } from '../components/ui/DemoBanner'
import { useUiStore } from '../store/ui'
import { NoGames } from '../components/ui/NoGames'
import { BelowMinimum, compactColumns, tagNameColumn, useTableView, withFraction, withJerseyColumn, withLinked } from '../components/ui/jerseyColumn'
import { withNumbers } from '../data/rosterSort'
import { LeaderStrip, leaderOf, tieNote, type Leader, type LeaderResult } from '../components/ui/Leaders'
import { BarChartCard } from '../components/charts/lazy'
import { FlightCard } from '../components/charts/FlightCard'
import { PaPartsCard } from '../components/charts/PaPartsCard'
import { SprayFilterCard } from '../components/charts/SprayFilterCard'
import { ReachCard } from '../components/charts/ReachCard'
import { EmptyState } from '../components/ui/EmptyState'
import { reachSummary } from '../data/reach'
import { RankGrid, type RankMetric } from '../components/charts/RankGrid'
import { Fig, FigureTable, NameCell, RefBar, RefHead } from '../components/ui/FigureTable'
import { AverageLead } from '../components/ui/AverageLead'
import { INSIGHT_PA } from '../data/findings'
import { useStats } from '../hooks/useStats'
import { flightCounts, type BattingLine } from '../data/stats'
import { f2, f3, pct, signed1, signed2 } from '../lib/fmt'
import { useWinData } from '../hooks/useWinData'
import { teamWinBatting, withWinBatting } from '../data/winTimeline'

type View = 'basic' | 'advanced' | 'process' | 'batted'

// 排行門檻: under 隊內 (the default) one plate appearance is enough to be ranked (the team asked for it); a small sample
// still shows its numerator / denominator next to every rate. 大專規程: PA ≥ 2.1 × games (data/qualify.ts).

function columnsFor(view: View): Column<BattingLine>[] {
  const name: Column<BattingLine> = { key: 'name', header: '球員', className: 'font-medium', sortable: true }
  const n = (key: keyof BattingLine & string, header: string): Column<BattingLine> => ({ key, header, align: 'right', sortable: true })
  const r3 = (key: keyof BattingLine & string, header: string): Column<BattingLine> => ({ key, header, align: 'right', sortable: true, format: (v) => f3(v as number | null) })
  const p = (key: keyof BattingLine & string, header: string): Column<BattingLine> => ({ key, header, align: 'right', sortable: true, format: (v) => pct(v as number | null) })
  // rates with their numerator / denominator next to them (a .500 on 2 at-bats should look like one)
  const frac = (key: keyof BattingLine & string, header: string, parts: (r: BattingLine) => [number, number], fmt: (v: number | null) => string): Column<BattingLine> => ({ key, header, align: 'right', sortable: true, format: (v, r) => withFraction(fmt(v as number | null), ...parts(r)), text: (v) => fmt(v as number | null) })
  const plus: Column<BattingLine> = { key: 'opsPlus', header: 'OPS+', align: 'right', sortable: true, format: (v) => (v === null || v === undefined ? '—' : String(v)) }
  const wrc: Column<BattingLine> = { key: 'wrcPlus', header: 'wRC+', align: 'right', sortable: true, format: (v) => (v === null || v === undefined ? '—' : String(v)) }
  // 獲勝機率模型 (data/winTimeline): site only, never in the Excel 總表
  const wpa: Column<BattingLine> = { key: 'wpa', header: 'WPA', align: 'right', sortable: true, format: signed2 }
  const re24: Column<BattingLine> = { key: 're24', header: 'RE24', align: 'right', sortable: true, format: signed1 }
  if (view === 'basic') return [name, n('g', 'G'), n('pa', 'PA'), n('ab', 'AB'), n('r', 'R'), n('h', 'H'), n('h2', '2B'), n('h3', '3B'), n('hr', 'HR'), n('rbi', 'RBI'), n('bb', 'BB'), n('hbp', 'HBP'), n('so', 'SO'), n('sb', 'SB'), n('cs', 'CS'), n('baserunningOuts', '跑壘失誤'), frac('avg', 'AVG', (r) => [r.h, r.ab], f3), r3('obp', 'OBP'), r3('slg', 'SLG'), r3('ops', 'OPS'), plus]
  if (view === 'batted') return [name, n('pa', 'PA'), ...battedColumns<BattingLine>()]
  if (view === 'advanced') return [name, n('pa', 'PA'), r3('ops', 'OPS'), plus, r3('iso', 'ISO'), r3('babip', 'BABIP'), r3('woba', 'wOBA'), wrc, wpa, re24, frac('kPct', 'K%', (r) => [r.so, r.pa], pct), frac('bbPct', 'BB%', (r) => [r.bb, r.pa], pct), { key: 'bbK', header: 'BB/K', align: 'right', sortable: true, format: (v) => f2(v as number | null) }, r3('rispAvg', 'RISP AVG'), n('rispAB', 'RISP AB'), p('qabPct', 'QAB%'), n('tb', 'TB'), n('xbh', 'XBH'), n('gidp', 'GIDP'), n('buntH', '觸擊安打'), n('roe', 'ROE'), frac('sbPct', 'SB%', (r) => [r.sb, r.sb + r.cs], pct)]
  // 兩好球纏鬥: the count, with the plate appearances that reached two strikes in small grey type (CSV: the count only)
  const battles: Column<BattingLine> = { key: 'twoStrikeBattles', header: '兩好球纏鬥', align: 'right', sortable: true, format: (v, r) => <span className="inline-flex items-baseline gap-1 justify-end">{String(v)}<span className="text-[11px] text-muted font-normal">/{r.twoStrikePA}</span></span>, text: (v) => String(v) }
  return [name, n('pa', 'PA'), { key: 'pPerPA', header: 'P/PA', align: 'right', sortable: true, format: (v) => f2(v as number | null) }, n('longPA', '6球以上'), battles, p('swingPct', 'Swing%'), p('whiffPct', 'Whiff%'), p('contactPct', 'Contact%'), p('fpsPct', '首球揮棒%'), n('bip', 'BIP'), frac('gbPct', 'GB%', (r) => [r.gb, r.bipTraj], pct), p('fbPct', 'FB%'), p('iffbPct', 'IFFB%'), p('ldPct', 'LD%'), frac('hardPct', 'Hard%（判讀）', (r) => [r.hard, r.bipQuality], pct), p('pullPct', 'Pull%'), p('centerPct', 'Center%'), p('oppoPct', 'Oppo%'),
    // 跑壘（打擊球上，Baseball-Reference 的 XBT%）: 安打時多跑一個壘（一壘上三壘、二壘回本壘…）的機會與成功；被刺殺＝安打時多跑被傳殺、打者打完被刺殺（不含盜壘失敗）
    frac('xbtPct', 'XBT%', (r) => [r.xbt, r.xbtOpp], pct), n('xbtOut', '擴張被殺'), n('thrownOut', '被刺殺')]
}


export function BattingPage() {
  const s = useStats()
  const linked = useLinkedSort<View>(['basic', 'advanced', 'process', 'batted'], 'basic')
  const { view, setView } = linked
  // a player's tile linked here (球員頁「全隊排行」): mark his row
  const { search } = useLocation()
  const hl = new URLSearchParams(search).get('hl') ?? undefined
  // a row (or a name on a chart) opens 球員快看 beside the page; its 「看完整球員頁」 goes to the player
  const peek = usePlayerPeek('batting')
  const [order, setOrder] = useState<string[]>([])
  const peeked = useRef(false)
  if (peek.name) peeked.current = true
  const openPlayer = (d: { name: string }) => peek.open(d.name)
  const [qualifiedOnly, setQualifiedOnly] = useState(false)
  const [rule, setRule] = useQualRule()
  const college = rule === 'college'
  const minPA = minPlateAppearances(rule, s.summary.games)
    // WPA / RE24 from the win-probability model, on the filtered plate appearances
  const win = useWinData()
  const batters = useMemo(() => withWinBatting(s.batters, s.batting, win), [s.batters, s.batting, win])
  const teamWin = useMemo(() => teamWinBatting(s.batting, win), [s.batting, win])
  const winNote = `WPA、RE24 依獲勝機率模型估計，Excel 總表不計算${teamWin.approxPas ? `；其中 ${Math.round((100 * teamWin.approxPas) / teamWin.pas)}% 打席的壘上狀況是推估` : ''}；描述發生了什麼，不代表預測能力`
  const rows = useMemo(() => (qualifiedOnly ? batters.filter((b) => b.pa >= minPA) : batters), [batters, qualifiedOnly, minPA])

  // the charts below rank the batters who reach the 門檻; while fewer than 3 do (early in a season), they rank the ones
  // with 5 plate appearances or more instead and say the sample is small, rather than drawing an empty chart (2026-12-01)
  const chartPool = useMemo(() => {
    const q = s.batters.filter((b) => b.pa >= minPA)
    return q.length >= 3 || minPA <= 5 ? { list: q, small: false } : { list: s.batters.filter((b) => b.pa >= 5), small: true }
  }, [s.batters, minPA])
  const chartNote = chartPool.small ? `還沒有 3 位打者達門檻（PA ≥ ${minPA}），先列打席 ≥ 5 的打者，樣本還小，僅供參考` : '達門檻打者'
  const flight = useMemo(() => { const f = flightCounts(s.batting); return [{ key: 'ld', label: '平飛', ...f.ld }, { key: 'fb', label: '高飛', ...f.fb }, { key: 'gb', label: '滾地', ...f.gb }] }, [s.batting])
  // (only the batted balls that have a 軌跡; the card says so when some lack it)
  const trajNote = s.team.bip > s.team.bipTraj ? `BIP ${s.team.bip} 球，${s.team.bip - s.team.bipTraj} 球沒記軌跡，不列入` : undefined
  // 強擊率 (Hard Hit%): the share of a batter's batted balls with a 強度 that were 強, highest first
  // (of the same batters as 六項排行 over it: two lists of one number never disagree)
  const hardHit = useMemo(() => chartPool.list.filter((b) => b.bipQuality >= 3).sort((a, b) => (b.hardPct ?? 0) - (a.hardPct ?? 0) || b.pa - a.pa).slice(0, 12)
    .map((b) => ({ name: b.name, hard: Number(((b.hardPct ?? 0) * 100).toFixed(1)), n: `${b.hard}/${b.bipQuality}` })), [chartPool])
  const teamHard = s.team.hardPct
  // 選球紀律: the batters who came up most first (the numbers that mean the most on top), each with his plate appearances
  const discipline = useMemo(() => [...chartPool.list].sort((a, b) => b.pa - a.pa || (a.kPct ?? 0) - (b.kPct ?? 0)).slice(0, 12).map((b) => ({ name: b.name, pa: `${b.pa} 打席`, 'K%': Number(((b.kPct ?? 0) * 100).toFixed(1)), 'BB%': Number(((b.bbPct ?? 0) * 100).toFixed(1)) })), [chartPool])

  // 每個人的 OPS / 六項排行 (數據呈現改版 A＋B, 2026-12-02; as bars against the team's own number since 2026-12-24)
  const opsRows = useMemo(() => [...chartPool.list].filter((b) => b.ops !== null).sort((a, b) => b.pa - a.pa || (b.ops ?? 0) - (a.ops ?? 0)).slice(0, 12), [chartPool])
  const opsMax = Math.max(0.1, ...opsRows.map((b) => b.ops as number), s.team.ops ?? 0) * 1.04
  const rankMetrics = useMemo<RankMetric[]>(() => {
    const pool = chartPool.list
    const mk = (key: string, title: string, get: (b: BattingLine) => number | null, avg: number | null, format: (v: number) => string, low = false, ok: (b: BattingLine) => boolean = () => true): RankMetric => {
      // (level: the one who has batted more first; who is left out of the four by it is counted under them)
      const all = pool.filter((b) => ok(b) && get(b) !== null).map((b) => ({ name: b.name, value: get(b) as number, pa: b.pa })).sort((a, b) => (low ? a.value - b.value : b.value - a.value) || b.pa - a.pa)
      const rows = all.slice(0, 4), last = rows[3], more = last ? all.slice(4).filter((b) => format(b.value) === format(last.value)).length : 0
      const top = Math.max(0, ...rows.map((r) => r.value), avg ?? 0)
      return { key, title, low, avg, max: top * 1.15 || 1, format, rows, more }
    }
    const p1 = (v: number) => `${(v * 100).toFixed(0)}%`
    return [
      mk('avg', '打擊率', (b) => b.avg, s.team.avg, f3), mk('obp', '上壘率', (b) => b.obp, s.team.obp, f3), mk('slg', '長打率', (b) => b.slg, s.team.slg, f3),
      mk('k', '三振率', (b) => b.kPct, s.team.kPct, p1, true, (b) => b.pa >= INSIGHT_PA), mk('bb', '保送率', (b) => b.bbPct, s.team.bbPct, p1, false, (b) => b.pa >= INSIGHT_PA),
      mk('hard', '強擊率', (b) => b.hardPct, s.team.hardPct, p1, false, (b) => b.bipQuality >= 3),
    ]
  }, [chartPool, s.team])
  const reach = useMemo(() => reachSummary(s.team, s.batters, s.batting), [s.team, s.batters, s.batting])
  const numbers = useMemo(() => new Map(s.dataset.roster.map((p) => [p.name, p.number])), [s.dataset.roster])
  const leaders = useMemo(() => {
    const q = (b: BattingLine) => b.pa >= minPA
    const to = (n: string) => `/players?player=${encodeURIComponent(n)}&tab=batting`
    const out: Leader[] = []
    const add = (label: string, l: LeaderResult | null, fmt: (v: number) => string, note?: (n: string) => string | undefined) => {
      // a leader decided by a tie-break (大專規程) says so: 「同率 2 人，比長打率」
      if (l) out.push({ label, value: fmt(l.value), names: l.names, to: to(l.names[0]), note: [note?.(l.names[0]), tieNote(l)].filter(Boolean).join('・') || undefined })
    }
    const line = (n: string) => s.batters.find((b) => b.name === n)
    // 大專規程 breaks ties in a fixed order (counting awards need no plate appearance minimum)
    const ab = { get: (b: BattingLine) => b.ab, low: true, label: '打數少' }
    const ties = college ? {
      avg: [{ get: (b: BattingLine) => b.slg, label: '長打率' }, { get: (b: BattingLine) => b.obp, label: '上壘率' }],
      hr: [ab, { get: (b: BattingLine) => b.rbi, label: '打點' }],
      rbi: [ab, { get: (b: BattingLine) => b.tb, label: '壘打數' }],
    } : { avg: undefined, hr: undefined, rbi: undefined }
    const early = (label: string) => s.batters.length > 0 && out.push({ label, value: '樣本還小', names: [], to: '', note: `還沒有人達 PA ≥ ${minPA}` })
    const avgL = leaderOf(s.batters, (b) => b.avg, { qualifies: q, ties: ties.avg }), opsL = leaderOf(s.batters, (b) => b.ops, { qualifies: q })
    if (avgL) add('打擊率', avgL, f3, (n) => `${line(n)?.h} 安 / ${line(n)?.ab} 打數`); else early('打擊率')
    if (opsL) add('OPS', opsL, f3, (n) => `${line(n)?.pa} 打席`); else early('OPS')
    add('全壘打', leaderOf(s.batters, (b) => b.hr, { ties: ties.hr }), String)
    add('安打', leaderOf(s.batters, (b) => b.h), String, (n) => `${line(n)?.ab} 打數`)
    add('打點', leaderOf(s.batters, (b) => b.rbi, { ties: ties.rbi }), String)
    add('盜壘', leaderOf(s.batters, (b) => b.sb), String, (n) => `失敗 ${line(n)?.cs ?? 0}`)
    return out.slice(0, 5)
  }, [s.batters, minPA, college])

  // phones: 精簡 shows the name and four columns of the tab being read; 完整 is the whole table
  // (the page makes room at the click, the address follows a moment later)
  const opening = useUiStore((st) => st.peek?.name ?? null)
  const narrow = usePeekNarrow(peek.name ?? opening)
  const tableView = useTableView({ cards: true, held: narrow, fit: `${linked.tableKey}|${view}|${minPA}|${rows.length}|${s.team.pa}` })
  const short = tableView.short || narrow
  const below = (r: BattingLine) => (r.pa < minPA ? <BelowMinimum gap={college ? paGapText(r.pa, minPA) : undefined} /> : null)
  const COMPACT: Record<View, string[]> = { basic: ['pa', 'avg', 'obp', 'ops'], advanced: ['pa', 'ops', 'wrcPlus', 'woba'], process: ['pa', 'whiffPct', 'hardPct', 'gbPct'], batted: ['bip', 'gbPct', 'fbPct', 'hardPct'] }
  const full = withJerseyColumn(columnsFor(view))
  // where the full table is wider than its box, and beside an open, docked 球員快看: the columns people look up, not all twenty
  const NARROW: Record<View, string[]> = { basic: ['pa', 'h', 'hr', 'rbi', 'bb', 'so', 'avg', 'obp', 'ops'], advanced: ['pa', 'ops', 'opsPlus', 'woba', 'wrcPlus', 'iso', 'kPct', 'bbPct'], process: ['pa', 'pPerPA', 'swingPct', 'whiffPct', 'contactPct', 'gbPct', 'hardPct'], batted: ['bip', 'gbPct', 'fbPct', 'ldPct', 'hardPct', 'pullPct'] }
  const tableColumns = tableView.compact ? compactColumns(full, COMPACT[view], below) : short ? compactColumns(full, NARROW[view], below) : tagNameColumn(full, below)
  // 卡片: the short set, and the column a link asked for when it is not in it (長打率 from its 領先者 tile)
  const cardColumns = withLinked(tableColumns, full, linked.sortKey)
  // 匯出 CSV: the full table of this tab (every column), with what it covers on top
  const csvFilters = usePageFilters()
  const csvButton = <Button size="sm" variant="ghost" className="print:hidden" icon={<Download />} title="把目前的表格（全部欄位）下載成 CSV，可用 Excel 開" onClick={() => downloadCsv(`打擊成績.csv`, full, withNumbers(rows, s.dataset.roster), [`${TEAM_NAME} 打擊成績`, scopeText(csvFilters, s.games), `OPS+、wRC+ 以篩選範圍的全隊為 100；未達門檻（${college ? '大專規程' : '隊內'}）：PA < ${minPA}`, winNote, `來源：${window.location.href}`])}>CSV</Button>

  // 門檻: 隊內 (PA ≥ 1) or 大專規程 (PA ≥ 2.1 × games); remembered on this device and kept in the link
  const qualSelect = <Select size="sm" label="門檻" aria-label="排行門檻" value={rule} onChange={(e) => setRule(e.target.value === 'college' ? 'college' : 'team')}
    options={[{ value: 'team', label: `隊內（PA ≥ ${minPlateAppearances('team', s.summary.games)}）` }, { value: 'college', label: `規定打席（PA ≥ ${minPlateAppearances('college', s.summary.games)}）` }]} />
  // 情境拆分: the whole team, or one batter (by plate appearances)
  const [splitWho, setSplitWho] = useState('')
  const splitRows = useMemo(() => (splitWho ? s.batting.filter((p) => p.batter === splitWho) : s.batting), [s.batting, splitWho])
  const splitPicker = <Select size="sm" label="對象" aria-label="情境拆分的對象" value={splitWho} onChange={(e) => setSplitWho(e.target.value)}
    options={[{ value: '', label: '全隊' }, ...s.batters.filter((b) => b.pa > 0).map((b) => ({ value: b.name, label: `${b.name}（${b.pa} 打席）` }))]} />
  // 列印: one A4 page of the batting and pitching totals in the current filter (the filters travel in the link)
  const printButton = <Button size="sm" variant="ghost" icon={<Printer />} to={`/print/stats${search}`} title="依目前篩選印出一頁累計成績表">列印</Button>

  const footer = useMemo(() => {
    const t = { ...s.team, wpa: teamWin.wpa, re24: teamWin.re24 }
    const f: Partial<Record<keyof BattingLine, ReactNode>> = { name: '球隊合計' }
    for (const c of columnsFor(view)) {
      if (c.key === 'name') continue
      const v = t[c.key]
      f[c.key] = c.format ? c.format(v, t) : String(v ?? '')
    }
    return f
  }, [s.team, view, teamWin])

  if (!s.summary.games && !s.batting.length) return <NoGames title="打擊"><PlayerPeek tab="batting" name={peek.name} order={order} onPick={peek.open} /></NoGames>
  return (
    <>
      <AverageLead title="打擊" us={s.team} them={s.teamPitch} />
      <SectionNav items={[{ id: 'reach', label: '打席' }, { id: 'stats', label: '成績表' }, { id: 'spray', label: '落點' }, { id: 'ranks', label: '排行' }, { id: 'leaders', label: '領先者' }, { id: 'platoon', label: '左右投' }, { id: 'splits', label: '情境' }, { id: 'charts', label: '圖表' }]} />
      <FilterChips />
      <DemoBanner />
      <PaPartsCard id="reach" data={reach} />
      <Card id="stats" title="打擊成績" subtitle={`OPS+、wRC+ 以目前篩選範圍的全隊為 100${minPA > 1 ? `；PA < ${minPA} 標${college ? '還差幾個打席' : '「未達門檻」'}，不列入打擊率、OPS 領先者` : '；率值旁的小字是分子／分母，樣本少時請一起看'}${view === 'advanced' ? `。${winNote}` : view === 'batted' ? '。每個比率只算有記那一項的擊球，小字是 分子/分母；GB＋LD＋FB＋PU＝100%（PU 是內野飛球），Pull／Center／Oppo 用球員名單的打擊慣用加落點；BABIP 不含全壘打與觸擊' : ''}`} flush action={<span className="flex items-center gap-3 flex-wrap justify-end">{tableView.toggle}{csvButton}{printButton}{qualSelect}<Checkbox label="只看達門檻" checked={qualifiedOnly} onChange={setQualifiedOnly} /></span>}>
        {/* the column set sits right on the table it changes (on a phone the table is screens below the page title) */}
        <div className="px-[var(--card-x)] py-3 border-b border-border"><Tabs size="sm" aria-label="欄位組" value={view} onChange={setView} items={[{ value: 'basic', label: '基本' }, { value: 'advanced', label: '進階' }, { value: 'process', label: '過程指標' }, { value: 'batted', label: '擊球剖面' }]} /></div>
        {tableView.cards
          ? <StatCards columns={cardColumns} lowFirst={['whiffPct', 'kPct', 'so']} scrollTo={hl} rows={withNumbers(rows, s.dataset.roster)} rowKey={(r) => r.name} key={`cards-${linked.tableKey}`} defaultSort={linked.sortKey && columnsFor(view).some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as never, dir: linked.dir } : { key: view === 'process' ? 'pa' : view === 'batted' ? 'bip' : 'ops', dir: 'desc' }} team={{ ...s.team, wpa: teamWin.wpa, re24: teamWin.re24 }} highlightKey={peek.name ?? hl} onRowClick={openPlayer} onOrder={setOrder} />
          : <div ref={tableView.box}><DataTable columns={tableColumns} all={full} tight={tableView.compact || short} snug={tableView.snug || narrow} rows={withNumbers(rows, s.dataset.roster)} rowKey={(r) => r.name} footer={footer} key={linked.tableKey} revealSort={!!linked.sortKey} defaultSort={linked.sortKey && columnsFor(view).some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as never, dir: linked.dir } : { key: view === 'process' ? 'pa' : view === 'batted' ? 'bip' : 'ops', dir: 'desc' }} highlightKey={peek.name ?? hl} scrollToHighlight={peeked.current ? 'nearest' : true} onRowClick={openPlayer} onOrder={setOrder} dense maxHeight={520} /></div>}
      </Card>
      <Cols className="@4xl:grid-cols-2">
        <SprayFilterCard id="spray" title="落點" rows={s.batting} />
        <FlightCard rows={flight} subtitle={trajNote} extra={[{ label: '二壘安打', n: s.team.h2 }, { label: '三壘安打', n: s.team.h3 }, { label: '全壘打', n: s.team.hr }, { label: '盜壘', n: s.team.sb }]} />
      </Cols>
      <Section id="ranks">
        <Card title="每個人的 OPS" subtitle={`${chartNote}，打席多的在上面`}>
          {opsRows.length === 0 ? <EmptyState title="還沒有打者打滿 5 個打席" /> : (
            <FigureTable label="每個人的 OPS" rows={opsRows} rowKey={(b) => b.name} onRow={openPlayer} rowLabel={(b) => `${b.name}：OPS ${f3(b.ops)}，${b.pa} 打席`}
              columns={[
                { key: 'name', width: 22, align: 'left', cell: (b) => <NameCell name={b.name} /> },
                { key: 'pa', head: '打席', width: 10, cell: (b) => <Fig soft>{b.pa}</Fig> },
                { key: 'avg', head: '打擊率', width: 13, hide: 'max-md:hidden', cell: (b) => <Fig>{f3(b.avg)}</Fig> },
                { key: 'ops', head: 'OPS', width: 19, cell: (b) => <Fig lead>{f3(b.ops)}</Fig> },
                { key: 'bar', head: s.team.ops === null ? undefined : <span className="block ml-3.5 md:ml-5"><RefHead line={s.team.ops} max={opsMax}>全隊 {f3(s.team.ops)}</RefHead></span>, width: 36, align: 'left', cell: (b) => <RefBar className="ml-3.5 md:ml-5" value={b.ops as number} max={opsMax} line={s.team.ops} /> },
              ]} />
          )}
        </Card>
        <RankGrid title="六項排行" subtitle={`${chartNote}；虛線是全隊`} metrics={rankMetrics} onPick={(name) => openPlayer({ name })} />
      </Section>
      <LeaderStrip id="leaders" leaders={leaders} numbers={numbers} rule={`打擊率、OPS：${college ? '規定打席' : '隊內'} PA ≥ ${minPA}`} caption={college ? `・規定打席：打擊率、OPS 需 PA ≥ ${minPA}（大專規程 2.1 × ${s.summary.games} 場，小數進位）；同數依規程比較` : `・依上方篩選；打擊率、OPS 需 PA ≥ ${minPA}`} />
      <PlatoonCard id="platoon" side="bat" rows={s.batting} tight />
      {/* (the switch over the 球數 grid ends with its words, not with the card) */}
      <div className="[&_div:has(>[role=tablist])]:self-start"><SplitsCard id="splits" side="bat" rows={splitRows} who={splitWho || '全隊'} action={splitPicker} perPlayer={!!splitWho} tight /></div>
      <Section id="charts">
      <ReachCard data={reach} onPlayer={(name) => openPlayer({ name })} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--page-gap)]">
        <BarChartCard title="強擊率 Hard Hit%" subtitle={`強勁擊球 ÷ 有記強度的擊球，由高到低（${chartNote}，有記強度的擊球 ≥ 3，前 12 名）${teamHard === null ? '' : `；全隊 ${(teamHard * 100).toFixed(1)}%`}`}
          data={hardHit} onBarClick={openPlayer} series={[{ key: 'hard', label: '強擊率', color: 'var(--ours)' }]} layout="horizontal" showLabels categoryWidth={64}
          formatValue={(v) => `${v.toFixed(1)}%`} nameFor={(_k, d) => `強擊率（強 ${d.n}）`} />
        <BarChartCard title="選球紀律" subtitle={`三振率 K% 與保送率 BB%，打席多的在上面（${chartNote}，前 12 名）；名字下面是打席數`} emptyText="還沒有打者打滿 5 個打席" data={discipline} onBarClick={openPlayer} series={[{ key: 'K%', label: 'K%', color: 'var(--ink-2)' }, { key: 'BB%', label: 'BB%', color: 'var(--ours)' }]} layout="horizontal" showLabels xSubKey="pa" categoryWidth={64} formatValue={(v) => `${v.toFixed(1)}%`} />
      </div>
      </Section>
      <PlayerPeek tab="batting" name={peek.name} order={order} onPick={peek.open} />
    </>
  )
}
