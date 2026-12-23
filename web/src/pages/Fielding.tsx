import { useDataStore } from '../store/data'
import { useMemo, useRef, useState } from 'react'
import { usePageFilters } from '../hooks/usePageFilters'
import { Download } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { downloadCsv } from '../lib/csv'
import { scopeText } from '../components/layout/FilterChips'
import { TEAM_NAME } from '../data/seed'
import { useLinkedSort } from '../hooks/useLinkedSort'
import { PageHeader } from '../components/layout/PageHeader'
import { SectionNav } from '../components/layout/SectionNav'
import { Card } from '../components/ui/Card'
import { DataTable, type Column } from '../components/ui/DataTable'
import { StatCards } from '../components/ui/StatCards'
import { PlayerPeek, usePeekNarrow, usePlayerPeek } from '../components/ui/PlayerPeek'
import { StatGroup, StatTile } from '../components/ui/StatTile'
import { DemoBanner } from '../components/ui/DemoBanner'
import { useUiStore } from '../store/ui'
import { NoGames } from '../components/ui/NoGames'
import { compactColumns, Inferred, tagNameColumn, useTableView, withJerseyColumn, withLinked } from '../components/ui/jerseyColumn'
import { withNumbers } from '../data/rosterSort'
import { LeaderStrip, leaderOf, type Leader } from '../components/ui/Leaders'
import { PositionFieldCard } from '../components/charts/PositionFieldCard'
import { ErrorsByGameCard } from '../components/charts/ErrorsByGameCard'
import { FindingTiles } from '../components/ui/FindingTiles'
import { fieldingFindings } from '../data/findings'
import { gameErrors, positionStats } from '../data/fieldingView'
import { doublePlayOn } from '../data/normalize'
import { teamPitching } from '../data/stats'
import { useOpenGame } from '../hooks/useOpenGame'
import { shortDate } from '../lib/fmt'
import { useStats } from '../hooks/useStats'
import { ipDisplay, type FieldingStat } from '../data/stats'
import { f2, f3, pct } from '../lib/fmt'


export function FieldingPage() {
  const s = useStats()
  const linked = useLinkedSort(['all'] as const, 'all')
  const openGame = useOpenGame()
  // a row (or a name on a chart) opens 球員快看 beside the page; its 「看完整球員頁」 goes to the player
  const peek = usePlayerPeek('fielding')
  const pageFilters = usePageFilters()
  const [order, setOrder] = useState<string[]>([])
  const peeked = useRef(false)
  if (peek.name) peeked.current = true
  const openPlayer = (d: { name: string }) => peek.open(d.name)
  const totals = useMemo(() => s.fielders.reduce((a, f) => ({ po: a.po + f.po, as: a.as + f.a, e: a.e + f.e, dp: a.dp + f.dp, pb: a.pb + f.pb, sb: a.sb + f.sb, cs: a.cs + f.cs }), { po: 0, as: 0, e: 0, dp: 0, pb: 0, sb: 0, cs: 0 }), [s.fielders])
  // the team's own totals (2026-12-22): a double play is one, though every fielder who touched the ball is credited with it,
  // and the errors are the games' E, as on 總覽 — one nobody could be charged with is in no player's row. (Of every game
  // the table counts, a 隊內賽 too when the filter counts them: s.summaries never holds one, 2026-12-23.) (Under a 守位
  // filter: what those positions made.)
  const onePos = pageFilters.position.length > 0
  const teamDp = useMemo(() => (onePos ? totals.dp : s.pitching.filter(doublePlayOn).length), [onePos, totals.dp, s.pitching])
  const teamE = useMemo(() => (onePos ? totals.e : s.allSummaries.reduce((a, g) => a + g.errorsUs, 0)), [onePos, totals.e, s.allSummaries])
  const tc = totals.po + totals.as + teamE
  // 重點 / 球場圖 / 每場失誤 (數據呈現改版 A＋B, 2026-12-02)
  const posStats = useMemo(() => positionStats(s.fielding, s.summaries.map((g) => g.game.id)), [s.fielding, s.summaries])
  const findings = useMemo(() => fieldingFindings({ posStats, fielders: s.fielders, sb: totals.sb, cs: totals.cs, dp: teamDp }), [posStats, s.fielders, totals.sb, totals.cs, teamDp])
  const gameLabelOf = useMemo(() => new Map(s.summaries.map((g) => [g.game.id, `${shortDate(g.game.date)} 對 ${g.game.opponent}`])), [s.summaries])
  const unearned = useMemo(() => {
    const rows = new Map<string, typeof s.pitching>()
    for (const p of s.pitching) { const a = rows.get(p.gameId); if (a) a.push(p); else rows.set(p.gameId, [p]) }
    return new Map([...rows].map(([id, list]) => { const t = teamPitching(list, s.params); return [id, Math.max(0, t.r - t.er)] as const }))
  }, [s.pitching, s.params])
  const setFilters = useDataStore((st) => st.setFilters)
  const perGame = useMemo(() => gameErrors(s.summaries, unearned), [s.summaries, unearned])
  const catchers = s.fielders.filter((f) => f.positions.includes('C'))
  const numbers = useMemo(() => new Map(s.dataset.roster.map((p) => [p.name, p.number])), [s.dataset.roster])
  // 守備率 needs a few chances to mean anything: at least as many as games played (and 3)
  const minTC = Math.max(3, s.summary.games)
  const leaders = useMemo(() => {
    const to = (n: string) => `/players?player=${encodeURIComponent(n)}`
    const line = (n: string) => s.fielders.find((f) => f.name === n)
    const out: Leader[] = []
    const add = (label: string, l: { value: number; names: string[] } | null, fmt: (v: number) => string, note?: (n: string) => string | undefined) => {
      if (l) out.push({ label, value: fmt(l.value), names: l.names, to: to(l.names[0]), note: note?.(l.names[0]) })
    }
    add('守備率', leaderOf(s.fielders, (f) => f.fpct, { qualifies: (f) => f.tc >= minTC }), f3, (n) => `${line(n)?.tc} 次機會・${line(n)?.positions.join(' / ')}`)
    add('刺殺', leaderOf(s.fielders, (f) => f.po), String, (n) => line(n)?.positions.join(' / '))
    add('助殺', leaderOf(s.fielders, (f) => f.a), String, (n) => line(n)?.positions.join(' / '))
    add('雙殺', leaderOf(s.fielders, (f) => f.dp), String, (n) => line(n)?.positions.join(' / '))
    add('阻殺', leaderOf(s.fielders, (f) => f.cs), String, (n) => `被盜 ${line(n)?.sb ?? 0}`)
    return out.slice(0, 5)
  }, [s.fielders, minTC])

  const columns: Column<FieldingStat>[] = [
    { key: 'name', header: '球員', className: 'font-medium', sortable: true },
    { key: 'positions', header: '守位', className: 'text-ink-2', format: (v) => (v as string[]).join(' / ') },
    { key: 'g', header: 'G', align: 'right', sortable: true },
    // innings the baseball way (8.1 = 8⅓), as on every other page
    { key: 'innings', header: 'Inn', align: 'right', sortable: true, format: (v) => ipDisplay(Math.round((v as number) * 3)), text: (v) => ipDisplay(Math.round((v as number) * 3)) },
    { key: 'po', header: 'PO', align: 'right', sortable: true }, { key: 'a', header: 'A', align: 'right', sortable: true }, { key: 'e', header: 'E', align: 'right', sortable: true }, { key: 'dp', header: 'DP', align: 'right', sortable: true }, { key: 'tc', header: 'TC', align: 'right', sortable: true },
    { key: 'fpct', header: 'FPCT', align: 'right', sortable: true, format: (v) => f3(v as number | null) },
    { key: 'rfg', header: 'RF/G', align: 'right', sortable: true, format: (v) => f2(v as number | null) },
    { key: 'pb', header: 'PB', align: 'right', sortable: true }, { key: 'sb', header: '被盜', align: 'right', sortable: true }, { key: 'cs', header: '阻殺', align: 'right', sortable: true },
    { key: 'csPct', header: 'CS%', align: 'right', sortable: true, format: (v) => pct(v as number | null) },
  ]

  // (the page makes room at the click, the address follows a moment later)
  const opening = useUiStore((st) => st.peek?.name ?? null)
  const narrow = usePeekNarrow(peek.name ?? opening)
  const tableView = useTableView({ cards: true, held: narrow, fit: `${linked.tableKey}|${s.fielders.length}|${totals.po}|${totals.as}` })
  const short = tableView.short || narrow
  const inferredTag = (r: FieldingStat) => (r.inferred ? <Inferred /> : null)
  const full = withJerseyColumn(columns)
  // where the full table is wider than its box, and beside an open, docked 球員快看: the columns people look up
  const tableColumns = tableView.compact ? compactColumns(full, ['tc', 'e', 'fpct'], inferredTag) : short ? compactColumns(full, ['g', 'innings', 'tc', 'po', 'a', 'e', 'dp', 'fpct'], inferredTag) : tagNameColumn(full, inferredTag)
  // 匯出 CSV: the full table of this tab (every column), with what it covers on top
  const csvFilters = pageFilters
  const csvButton = <Button size="sm" variant="ghost" icon={<Download />} title="把目前的表格（全部欄位）下載成 CSV，可用 Excel 開" onClick={() => downloadCsv(`守備成績.csv`, full, withNumbers(s.fielders, s.dataset.roster), [`${TEAM_NAME} 守備成績`, scopeText(csvFilters, s.games), `標「推定」者有比賽未填守備紀錄，數字由打席紀錄推算`, `來源：${window.location.href}`])}>CSV</Button>
  if (!s.summary.games && !s.fielding.length) return <NoGames title="守備"><PlayerPeek tab="fielding" name={peek.name} order={order} onPick={peek.open} /></NoGames>
  return (
    <>
      <PageHeader scoped title="守備" description="沒填 PO／A 的比賽由投球紀錄推定（三振歸捕手、滾地歸守位助殺與一壘刺殺、飛球歸守位刺殺）；被盜壘、阻殺、捕逸歸給當時的捕手。" />
      <SectionNav items={[{ id: 'highlights', label: '重點' }, { id: 'leaders', label: '領先者' }, { id: 'stats', label: '成績表' }, { id: 'errors', label: '失誤' }, { id: 'catchers', label: '捕手' }]} />
      <DemoBanner />
      <FindingTiles id="highlights" title="守備重點" items={findings} />
      <LeaderStrip id="leaders" leaders={leaders} numbers={numbers} caption={`・依上方篩選；守備率需 ≥ ${minTC} 次守備機會`} />
      <StatGroup>
        <StatTile label="團隊守備率" to="?sort=fpct&dir=asc#stats" value={tc ? (totals.po + totals.as) / tc : 0} format="decimal3" note={`${tc} 次守備機會`} />
        <StatTile label="失誤" to="?sort=e#stats" value={teamE} />
        <StatTile label="雙殺" to="?sort=dp#stats" value={teamDp} />
        <StatTile label="捕手阻殺率" to={catchers.length ? '#catchers' : '?sort=csPct#stats'} value={totals.sb + totals.cs ? (totals.cs / (totals.sb + totals.cs)) * 100 : 0} format="pct" note={`${totals.cs} 阻殺 / ${totals.sb} 被盜`} />
      </StatGroup>
      <Card id="stats" title="守備成績" subtitle="「推定」：有比賽沒填守備紀錄，刺殺／助殺／阻殺等由打席紀錄推算" flush action={<span className="flex items-center gap-3 flex-wrap justify-end">{tableView.toggle}{csvButton}</span>}>
        {tableView.cards
          ? <StatCards columns={withLinked(tableColumns, full, linked.sortKey)} lowFirst={['e', 'pb', 'sb']} key={`cards-${linked.tableKey}`} rows={withNumbers(s.fielders, s.dataset.roster)} rowKey={(r) => r.name} team={{ name: '球隊合計', tc, e: teamE, fpct: tc ? (totals.po + totals.as) / tc : null }} defaultSort={linked.sortKey && columns.some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as keyof FieldingStat, dir: linked.dir } : { key: 'tc', dir: 'desc' }} highlightKey={peek.name ?? undefined} onRowClick={openPlayer} onOrder={setOrder} emptyTitle="還沒有守備紀錄" />
          : <div ref={tableView.box}><DataTable columns={tableColumns} all={full} tight={tableView.compact || short} snug={tableView.snug || narrow} rows={withNumbers(s.fielders, s.dataset.roster)} rowKey={(r) => r.name} key={linked.tableKey} revealSort={!!linked.sortKey} defaultSort={linked.sortKey && columns.some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as keyof FieldingStat, dir: linked.dir } : { key: 'tc', dir: 'desc' }} highlightKey={peek.name ?? undefined} scrollToHighlight="nearest" onRowClick={openPlayer} onOrder={setOrder} dense maxHeight={480} emptyTitle="還沒有守備紀錄" /></div>}
      </Card>
      <div id="errors" className="scroll-mt-28 grid grid-cols-1 gap-4 md:gap-5">
        <PositionFieldCard stats={posStats} onPlayer={(name) => openPlayer({ name })} onGame={(id) => openGame({ id })} gameLabel={(id) => gameLabelOf.get(id) ?? id} />
        <ErrorsByGameCard games={perGame} usName={TEAM_NAME} onPick={(id) => openGame({ id })} onMonth={(from, to) => setFilters({ from, to })} />
      </div>
      {catchers.length > 0 && (
        <Card id="catchers" title="捕手" subtitle="被盜壘、阻殺與捕逸" flush>
          <StatGroup flush columns="grid-cols-1 sm:grid-cols-2 md:grid-cols-4">
            {catchers.map((c) => (
              <StatTile key={c.name} label={c.name} to={`/players?player=${encodeURIComponent(c.name)}`} value={(c.csPct ?? 0) * 100} format="pct" display={pct(c.csPct)} note={`阻殺率・被盜 ${c.sb}・阻殺 ${c.cs}・捕逸 ${c.pb}${c.inferred ? '・含推定' : ''}`} />
            ))}
          </StatGroup>
        </Card>
      )}
      <PlayerPeek tab="fielding" name={peek.name} order={order} onPick={peek.open} />
    </>
  )
}
