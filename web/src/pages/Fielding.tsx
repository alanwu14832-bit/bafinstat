import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Download } from 'lucide-react'
import { useDataStore } from '../store/data'
import { useUiStore } from '../store/ui'
import { usePageFilters } from '../hooks/usePageFilters'
import { useLinkedSort } from '../hooks/useLinkedSort'
import { useOpenGame } from '../hooks/useOpenGame'
import { useStats } from '../hooks/useStats'
import { FilterChips, scopeText } from '../components/layout/FilterChips'
import { SectionNav } from '../components/layout/SectionNav'
import { Cols } from '../components/layout/Cols'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { CatchersCard } from '../components/ui/CatchersCard'
import { DataTable, type Column } from '../components/ui/DataTable'
import { DemoBanner } from '../components/ui/DemoBanner'
import { FieldingLead } from '../components/ui/FieldingLead'
import { compactColumns, Inferred, tagNameColumn, useTableView, withJerseyColumn, withLinked } from '../components/ui/jerseyColumn'
import { LeaderStrip, leaderOf, type Leader } from '../components/ui/Leaders'
import { NoGames } from '../components/ui/NoGames'
import { PlayerPeek, usePeekNarrow, usePlayerPeek } from '../components/ui/PlayerPeek'
import { StatCards } from '../components/ui/StatCards'
import { ErrorsByGameCard } from '../components/charts/ErrorsByGameCard'
import { PositionFieldCard } from '../components/charts/PositionFieldCard'
import { TEAM_NAME } from '../data/seed'
import { catcherLines, FIELD_POS, gameErrors, mostAt, positionStats, unearnedRuns } from '../data/fieldingView'
import { spansSeasons } from '../data/timeScale'
import { opponentLabel, storedId } from '../data/intrasquad'
import { doublePlayOn } from '../data/normalize'
import { withNumbers } from '../data/rosterSort'
import { ipDisplay, type FieldingStat } from '../data/stats'
import { downloadCsv } from '../lib/csv'
import { f2, f3, pct } from '../lib/fmt'

/** on paper a card is not cut between two sheets, and the table is all there (its head said again on the next sheet stood over the card after it) */
const WHOLE = 'print:break-inside-avoid'
const ALL_ROWS = 'print:[&_.scroll-x]:max-h-none! print:[&_.scroll-x]:overflow-visible! print:[&_:is(thead,tfoot)]:table-row-group!'
/** from this many catchers on they stand beside 每場失誤; fewer would leave that card half empty, so then each takes the whole width */
const BESIDE = 4

const COLUMNS: Column<FieldingStat>[] = [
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

export function FieldingPage() {
  const s = useStats()
  const linked = useLinkedSort(['all'] as const, 'all')
  const openGame = useOpenGame()
  // a player's figure linked here (球員頁): mark his row
  const { search } = useLocation()
  const hl = new URLSearchParams(search).get('hl') ?? undefined
  // a row (a name on the field, on a chart) opens 球員快看 beside the page; its 「看完整球員頁」 goes to the player
  const peek = usePlayerPeek('fielding')
  const pageFilters = usePageFilters()
  const [order, setOrder] = useState<string[]>([])
  const peeked = useRef(false)
  if (peek.name) peeked.current = true
  const openPlayer = (d: { name: string }) => peek.open(d.name)
  const pick = (name: string) => peek.open(name)
  const setFilters = useDataStore((st) => st.setFilters)
  const totals = useMemo(() => s.fielders.reduce((a, f) => ({ po: a.po + f.po, as: a.as + f.a, e: a.e + f.e, dp: a.dp + f.dp, pb: a.pb + f.pb, sb: a.sb + f.sb, cs: a.cs + f.cs }), { po: 0, as: 0, e: 0, dp: 0, pb: 0, sb: 0, cs: 0 }), [s.fielders])
  // the team's own totals (2026-12-22): a double play is one, though every fielder who touched the ball is credited with it,
  // and the errors are the games' E, as on 總覽 — one nobody could be charged with is in no player's row. (Of every game
  // the table counts, a 隊內賽 too when the filter counts them: s.summaries never holds one, 2026-12-23.) (Under a 守位
  // filter: what those positions made.)
  const onePos = pageFilters.position.length > 0
  const teamDp = useMemo(() => (onePos ? totals.dp : s.pitching.filter(doublePlayOn).length), [onePos, totals.dp, s.pitching])
  const teamE = useMemo(() => (onePos ? totals.e : s.allSummaries.reduce((a, g) => a + g.errorsUs, 0)), [onePos, totals.e, s.allSummaries])
  const tc = totals.po + totals.as + teamE
  const team: Partial<FieldingStat> = {
    name: '球隊合計', g: s.teamPitch.g, innings: s.teamPitch.outs / 3, po: totals.po, a: totals.as, e: teamE, dp: teamDp, tc, pb: totals.pb, sb: totals.sb, cs: totals.cs,
    fpct: tc ? (totals.po + totals.as) / tc : null, rfg: s.teamPitch.g ? (totals.po + totals.as) / s.teamPitch.g : null, csPct: totals.sb + totals.cs ? totals.cs / (totals.sb + totals.cs) : null,
  }
  // the nine on the field, 每個守位, 捕手 and 每場失誤 (data/fieldingView)
  const posStats = useMemo(() => positionStats(s.fielding, s.allSummaries.map((g) => g.game.id)), [s.fielding, s.allSummaries])
  const nine = useMemo(() => mostAt(posStats), [posStats])
  const stood = FIELD_POS.some((p) => nine[p])
  const uncharged = onePos ? 0 : Math.max(0, teamE - FIELD_POS.reduce((a, p) => a + posStats[p].e, 0))
  const catchers = useMemo(() => catcherLines(s.fielding), [s.fielding])
  const gameOf = useMemo(() => new Map(s.allSummaries.map((g) => [g.game.id, { date: g.game.date, opponent: opponentLabel(g.game) }])), [s.allSummaries])
  const perGame = useMemo(() => {
    // (a game typed in with the batting only has no fielder: a column of 0 would say nobody erred)
    const ids = new Set(s.fielding.map((f) => f.gameId))
    return gameErrors(s.allSummaries.filter((g) => ids.has(g.game.id)), onePos ? null : unearnedRuns(s.pitching, s.params), onePos ? s.fielding : undefined)
  }, [s.allSummaries, s.fielding, s.pitching, s.params, onePos])
  const numbers = useMemo(() => new Map(s.dataset.roster.map((p) => [p.name, p.number])), [s.dataset.roster])
  // 守備率 needs a few chances to mean anything: at least as many as games played (and 3)
  const minTC = Math.max(3, s.summary.games)
  const leaders = useMemo(() => {
    const to = (n: string) => `/players?player=${encodeURIComponent(n)}`
    const line = (n: string) => s.fielders.find((f) => f.name === n)
    // (somebody who has played everywhere: his first four; kept on one line)
    const spots = (n: string) => { const p = line(n)?.positions ?? []; return p.slice(0, 4).join('\u00a0/\u00a0') + (p.length > 4 ? '…' : '') }
    const out: Leader[] = []
    const add = (label: string, l: { value: number; names: string[] } | null, fmt: (v: number) => string, note?: (n: string) => string | undefined) => {
      if (l) out.push({ label, value: fmt(l.value), names: l.names, to: to(l.names[0]), note: note?.(l.names[0]) })
    }
    add('守備率', leaderOf(s.fielders, (f) => f.fpct, { qualifies: (f) => f.tc >= minTC }), f3, (n) => `${line(n)?.tc} 次機會，${spots(n)}`)
    add('刺殺', leaderOf(s.fielders, (f) => f.po), String, spots)
    add('助殺', leaderOf(s.fielders, (f) => f.a), String, spots)
    add('雙殺', leaderOf(s.fielders, (f) => f.dp), String, spots)
    add('阻殺', leaderOf(s.fielders, (f) => f.cs), String, (n) => `被盜 ${line(n)?.sb ?? 0}`)
    return out.slice(0, 5)
  }, [s.fielders, minTC])

  // (the page makes room at the click, the address follows a moment later)
  const opening = useUiStore((st) => st.peek?.name ?? null)
  const narrow = usePeekNarrow(peek.name ?? opening)
  const tableView = useTableView({ cards: true, held: narrow, fit: `${linked.tableKey}|${s.fielders.length}|${totals.po}|${totals.as}` })
  const short = tableView.short || narrow
  // 推定 on every row says the same thing on every row: then it is said once, beside the title (2026-12-24)
  const inferredAll = s.fielders.length > 0 && s.fielders.every((f) => f.inferred), inferredSome = s.fielders.some((f) => f.inferred)
  const inferredTag = (r: FieldingStat) => (r.inferred && !inferredAll ? <Inferred /> : null)
  const full = withJerseyColumn(COLUMNS)
  // where the full table is wider than its box, and beside an open, docked 球員快看: the columns people look up
  const tableColumns = tableView.compact ? compactColumns(full, ['tc', 'e', 'fpct'], inferredTag) : short ? compactColumns(full, ['g', 'innings', 'tc', 'po', 'a', 'e', 'dp', 'fpct'], inferredTag) : tagNameColumn(full, inferredTag)
  const footer: Partial<Record<keyof FieldingStat, ReactNode>> = Object.fromEntries(COLUMNS.filter((c) => c.key !== 'positions').map((c) => { const v = team[c.key]; return [c.key, c.format ? c.format(v ?? null, team as FieldingStat) : String(v ?? '')] }))
  const rows = withNumbers(s.fielders, s.dataset.roster)
  const sort = linked.sortKey && COLUMNS.some((c) => c.key === linked.sortKey) ? { key: linked.sortKey as keyof FieldingStat, dir: linked.dir } : { key: 'tc' as const, dir: 'desc' as const }
  // 匯出 CSV: the full table of this tab (every column), with what it covers on top
  const csvButton = <Button size="sm" variant="ghost" className="print:hidden" icon={<Download />} title="把目前的表格（全部欄位）下載成 CSV，可用 Excel 開" onClick={() => downloadCsv(`守備成績.csv`, full, rows, [`${TEAM_NAME} 守備成績`, scopeText(pageFilters, s.games), `標「推定」者有比賽未填守備紀錄，數字由打席紀錄推算`, `來源：${window.location.href}`])}>CSV</Button>
  const peekPanel = <PlayerPeek tab="fielding" name={peek.name} order={order} onPick={peek.open} />
  if (!s.summary.games && !s.fielding.length) return <NoGames title="守備">{peekPanel}</NoGames>
  const lead = <FieldingLead title="守備" games={new Set(s.allSummaries.map((g) => storedId(g.game.id))).size} only={pageFilters.position} nine={stood ? nine : null} numbers={numbers} tc={tc} fpct={team.fpct ?? null} errors={teamE} dp={teamDp} sb={totals.sb} cs={totals.cs} catchers={catchers.length > 0} onPick={pick} />
  // games without a fielding row (only the batting was typed in), a 守位 nobody has played: said once, instead of a page of zeros
  if (!stood) return <>{lead}<FilterChips /><DemoBanner />{peekPanel}</>
  const perGameCard = perGame.length > 1 && <ErrorsByGameCard id="by-game" className={WHOLE} games={perGame} onPick={(id) => openGame({ id })} onMonth={(from, to) => setFilters({ from, to })} />
  return (
    <>
      {lead}
      <SectionNav items={[{ id: 'errors', label: '守位' }, { id: 'stats', label: '成績表' }, { id: 'by-game', label: '每場' }, { id: 'catchers', label: '捕手' }, { id: 'leaders', label: '領先者' }]} />
      <FilterChips />
      <DemoBanner />
      <PositionFieldCard id="errors" className={WHOLE} stats={posStats} only={pageFilters.position} uncharged={uncharged} multi={spansSeasons(s.allSummaries.map((g) => g.game.date))} onPlayer={pick} onGame={(id) => openGame({ id })} gameOf={(id) => gameOf.get(id)} />
      <Card id="stats" flush className={WHOLE} title={<>守備成績{inferredAll && <span className="relative -top-[0.25em] ml-2 font-[family-name:var(--font-sans)] text-[12px] leading-none"><Inferred /></span>}</>}
        subtitle={`${inferredSome ? '「推定」：有比賽沒填守備紀錄，刺殺、助殺、阻殺等由投球紀錄推算（三振歸捕手；滾地歸守位助殺、一壘刺殺；飛球歸守位刺殺）。' : ''}被盜、阻殺、捕逸算給當時的捕手；球隊合計的雙殺一次只算一個${uncharged ? `，失誤多 ${uncharged} 次沒記是誰的` : ''}`}
        action={<span className="flex items-center gap-3 flex-wrap justify-end">{tableView.toggle}{csvButton}</span>}>
        {tableView.cards
          ? <StatCards columns={withLinked(tableColumns, full, linked.sortKey)} lowFirst={['e', 'pb', 'sb']} scrollTo={hl} key={`cards-${linked.tableKey}`} rows={rows} rowKey={(r) => r.name} team={team} defaultSort={sort} highlightKey={peek.name ?? hl} onRowClick={openPlayer} onOrder={setOrder} emptyTitle="還沒有守備紀錄" />
          : <div ref={tableView.box} className={ALL_ROWS}><DataTable columns={tableColumns} all={full} tight={tableView.compact || short} snug={tableView.snug || narrow} rows={rows} rowKey={(r) => r.name} footer={footer} key={linked.tableKey} revealSort={!!linked.sortKey} defaultSort={sort} highlightKey={peek.name ?? hl} scrollToHighlight={peeked.current ? 'nearest' : true} onRowClick={openPlayer} onOrder={setOrder} dense maxHeight={480} emptyTitle="還沒有守備紀錄" /></div>}
      </Card>
      {(perGameCard || catchers.length > 0) && (
        <Cols className={perGameCard && catchers.length >= BESIDE ? '@4xl:grid-cols-[7fr_5fr]' : undefined}>
          {perGameCard}
          <CatchersCard id="catchers" className={WHOLE} rows={catchers} onPick={pick} />
        </Cols>
      )}
      <LeaderStrip id="leaders" whole leaders={leaders} numbers={numbers} rule={`守備率：守備機會 ≥ ${minTC} 次`} />
      {peekPanel}
    </>
  )
}
