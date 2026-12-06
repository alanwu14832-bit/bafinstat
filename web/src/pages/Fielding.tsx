import { useDataStore } from '../store/data'
import { useMemo } from 'react'
import { usePageFilters } from '../hooks/usePageFilters'
import { Download } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { downloadCsv } from '../lib/csv'
import { scopeText } from '../components/layout/FilterChips'
import { TEAM_NAME } from '../data/seed'
import { useNavigate } from 'react-router-dom'
import { useLinkedSort } from '../hooks/useLinkedSort'
import { PageHeader } from '../components/layout/PageHeader'
import { SectionNav } from '../components/layout/SectionNav'
import { Card } from '../components/ui/Card'
import { DataTable, type Column } from '../components/ui/DataTable'
import { StatGroup, StatTile } from '../components/ui/StatTile'
import { DemoBanner } from '../components/ui/DemoBanner'
import { compactColumns, Inferred, tagNameColumn, useTableView, withJerseyColumn } from '../components/ui/jerseyColumn'
import { withNumbers } from '../data/rosterSort'
import { LeaderStrip, leaderOf, type Leader } from '../components/ui/Leaders'
import { PositionFieldCard } from '../components/charts/PositionFieldCard'
import { ErrorsByGameCard } from '../components/charts/ErrorsByGameCard'
import { FindingTiles } from '../components/ui/FindingTiles'
import { fieldingFindings } from '../data/findings'
import { gameErrors, positionStats } from '../data/fieldingView'
import { teamPitching } from '../data/stats'
import { useOpenGame } from '../hooks/useOpenGame'
import { shortDate } from '../lib/fmt'
import { useStats } from '../hooks/useStats'
import { ipDisplay, type FieldingStat } from '../data/stats'
import { f2, f3, pct } from '../lib/fmt'


export function FieldingPage() {
  const s = useStats()
  const navigate = useNavigate()
  const linked = useLinkedSort(['all'] as const, 'all')
  const openGame = useOpenGame()
  const openPlayer = (d: { name: string }) => navigate(`/players?player=${encodeURIComponent(d.name)}`)
  const totals = useMemo(() => s.fielders.reduce((a, f) => ({ po: a.po + f.po, as: a.as + f.a, e: a.e + f.e, dp: a.dp + f.dp, pb: a.pb + f.pb, sb: a.sb + f.sb, cs: a.cs + f.cs }), { po: 0, as: 0, e: 0, dp: 0, pb: 0, sb: 0, cs: 0 }), [s.fielders])
  const tc = totals.po + totals.as + totals.e
  // 重點 / 球場圖 / 每場失誤 (數據呈現改版 A＋B, 2026-12-02)
  const posStats = useMemo(() => positionStats(s.fielding, s.summaries.map((g) => g.game.id)), [s.fielding, s.summaries])
  const findings = useMemo(() => fieldingFindings({ posStats, fielders: s.fielders, sb: totals.sb, cs: totals.cs, dp: totals.dp }), [posStats, s.fielders, totals.sb, totals.cs, totals.dp])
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

  const tableView = useTableView()
  const inferredTag = (r: FieldingStat) => (r.inferred ? <Inferred /> : null)
  const full = withJerseyColumn(columns)
  const tableColumns = tableView.compact ? compactColumns(full, ['tc', 'e', 'fpct'], inferredTag) : tagNameColumn(full, inferredTag)
  // 匯出 CSV: the full table of this tab (every column), with what it covers on top
  const csvFilters = usePageFilters()
  const csvButton = <Button size="sm" variant="ghost" icon={<Download />} title="把目前的表格（全部欄位）下載成 CSV，可用 Excel 開" onClick={() => downloadCsv(`守備成績.csv`, full, withNumbers(s.fielders, s.dataset.roster), [`${TEAM_NAME} 守備成績`, scopeText(csvFilters, s.games), `標「推定」者有比賽未填守備紀錄，數字由打席紀錄推算`, `來源：${window.location.href}`])}>CSV</Button>
  return (
    <>
      <PageHeader scoped title="守備" description="守備紀錄以每場每位球員一列；上方的守位篩選會直接套用在此頁。沒填 PO／A 的比賽會由投球紀錄推定（三振歸捕手、滾地歸守位助殺與一壘刺殺、飛球歸守位刺殺）；被盜壘、阻殺、捕逸也由投球紀錄歸給當時的捕手（看當日登錄名單的換人）。" />
      <SectionNav items={[{ id: 'highlights', label: '重點' }, { id: 'leaders', label: '領先者' }, { id: 'stats', label: '成績表' }, { id: 'errors', label: '失誤' }, { id: 'catchers', label: '捕手' }]} />
      <DemoBanner />
      <FindingTiles id="highlights" title="守備重點" items={findings} />
      <LeaderStrip id="leaders" leaders={leaders} numbers={numbers} caption={`・依上方篩選；守備率需 ≥ ${minTC} 次守備機會`} />
      <StatGroup>
        <StatTile label="團隊守備率" to="?sort=fpct&dir=asc#stats" value={tc ? (totals.po + totals.as) / tc : 0} format="decimal3" note={`${tc} 次守備機會`} />
        <StatTile label="失誤" to="?sort=e#stats" value={totals.e} />
        <StatTile label="雙殺" to="?sort=dp#stats" value={totals.dp} />
        <StatTile label="捕手阻殺率" to={catchers.length ? '#catchers' : '?sort=csPct#stats'} value={totals.sb + totals.cs ? (totals.cs / (totals.sb + totals.cs)) * 100 : 0} format="pct" note={`${totals.cs} 阻殺 / ${totals.sb} 被盜`} />
      </StatGroup>
      <Card id="stats" title="守備成績" subtitle="點球員開啟個人檔案；標「推定」的球員，有比賽沒填守備紀錄，刺殺／助殺／阻殺等由打席紀錄推算" flush action={<span className="flex items-center gap-3 flex-wrap justify-end">{tableView.toggle}{csvButton}</span>}>
        <DataTable columns={tableColumns} rows={withNumbers(s.fielders, s.dataset.roster)} rowKey={(r) => r.name} key={linked.tableKey} revealSort={!!linked.sortKey} defaultSort={linked.sortKey && columns.some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as keyof FieldingStat, dir: linked.dir } : { key: 'tc', dir: 'desc' }} onRowClick={openPlayer} dense maxHeight={480} emptyTitle="還沒有守備紀錄" emptyDescription="在總表的『守備紀錄』填入每場守備數據後匯入。" />
      </Card>
      <div id="errors" className="scroll-mt-28 grid grid-cols-1 gap-4 md:gap-5">
        <PositionFieldCard stats={posStats} onPlayer={(name) => openPlayer({ name })} onGame={(id) => openGame({ id })} gameLabel={(id) => gameLabelOf.get(id) ?? id} />
        <ErrorsByGameCard games={perGame} usName={TEAM_NAME} onPick={(id) => openGame({ id })} onMonth={(from, to) => setFilters({ from, to })} />
      </div>
      {catchers.length > 0 && (
        <Card id="catchers" title="捕手" subtitle="被盜壘、阻殺與捕逸；點捕手看個人檔案" flush>
          <StatGroup flush columns="grid-cols-1 sm:grid-cols-2 md:grid-cols-4">
            {catchers.map((c) => (
              <StatTile key={c.name} label={c.name} to={`/players?player=${encodeURIComponent(c.name)}`} value={(c.csPct ?? 0) * 100} format="pct" display={pct(c.csPct)} note={`阻殺率・被盜 ${c.sb}・阻殺 ${c.cs}・捕逸 ${c.pb}${c.inferred ? '・含推定' : ''}`} />
            ))}
          </StatGroup>
        </Card>
      )}
    </>
  )
}
