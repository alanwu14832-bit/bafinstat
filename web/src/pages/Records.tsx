import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Tabs } from '../components/ui/Tabs'
import { Checkbox } from '../components/ui/Input'
import { NoGames } from '../components/ui/NoGames'
import { DemoBanner } from '../components/ui/DemoBanner'
import { RecordLead } from '../components/ui/RecordLead'
import { RecordsCard } from '../components/ui/RecordCard'
import { TeamSeasonsTable } from '../components/ui/TeamSeasonsTable'
import { useNavigateWithFilters } from '../components/layout/FilterChips'
import { findNavItem } from '../components/layout/nav'
import { useAccess } from '../hooks/useAccess'
import { useHistory } from '../hooks/useHistory'
import { usePlayerPhotos } from '../hooks/usePlayerPhotos'
import { careerRecords, gameRecords, headline, recordsCsv, rulesText, saidOnce, seasonRecords, teamRecords, type RecordCsvRow, type RecordList } from '../data/records'
import { photoFor } from '../data/playerPhotos'
import { teamSeasons } from '../data/history'
import { seasonHeader, seasonNote, seasonSpan } from '../data/seasons'
import { teamBatting, teamPitching } from '../data/stats'
import { TEAM_NAME } from '../data/seed'
import { effectiveDataset, useDataStore } from '../store/data'
import { downloadCsv } from '../lib/csv'
import { monthDay, slashDate } from '../lib/dates'
import type { Column } from '../components/ui/DataTable'

type View = 'game' | 'season' | 'career' | 'team'
type Side = 'bat' | 'pit'
const VIEWS: Array<{ value: View; label: string }> = [{ value: 'game', label: '單場' }, { value: 'season', label: '單季' }, { value: 'career', label: '生涯' }, { value: 'team', label: '球隊' }]
const SIDES: Array<{ value: Side; label: string }> = [{ value: 'bat', label: '打擊' }, { value: 'pit', label: '投球' }]

const csvColumns = (): Column<RecordCsvRow>[] => [
  { key: 'cat', header: '類別' }, { key: 'item', header: '項目' }, { key: 'rank', header: '名次' }, { key: 'player', header: '球員' },
  { key: 'value', header: '數值' }, { key: 'when', header: `${seasonHeader()}／日期` }, { key: 'opponent', header: '對手' }, { key: 'sample', header: '樣本' },
]

/** 紀錄簿: the best single games, seasons and careers over every recorded game, not the filter bar's slice. */
export function RecordsPage() {
  const h = useHistory()
  const [params, setParams] = useSearchParams()
  const goWithFilters = useNavigateWithFilters()
  const base = useDataStore((s) => s.base)
  const demo = useDataStore((s) => s.demo)
  const configured = useDataStore((s) => s.cloud.configured)
  const { photos, settled } = usePlayerPhotos()
  // (where 球員 asks for an account a visitor's names are plain text, as on the game page; the game's own link stays)
  const mayRead = useAccess().level >= (findNavItem('/players')?.level ?? 0)
  const view: View = (['game', 'season', 'career', 'team'] as const).find((v) => v === params.get('view')) ?? 'game'
  const side: Side = params.get('side') === 'pit' ? 'pit' : 'bat'
  const mayNarrow = view === 'season' || view === 'career'
  const activeOnly = mayNarrow && params.get('active') === '1'
  const set = (k: string, v: string | null) => setParams((prev) => { const n = new URLSearchParams(prev); if (v === null) n.delete(k); else n.set(k, v); return n }, { replace: true })

  const { lists, lead } = useMemo((): { lists: RecordList[]; lead: ReturnType<typeof headline> } => {
    if (!h.games.length) return { lists: [], lead: null }
    // (a team's record that opens the page is a game; its seasons are the last card's)
    if (view === 'team') { const t = teamRecords(h); return { lists: [...t.game, ...t.season, ...t.streak], lead: headline(t.game) } }
    const r = view === 'game' ? gameRecords(h) : view === 'season' ? seasonRecords(h, { activeOnly }) : careerRecords(h, { activeOnly })
    const own = side === 'pit' ? r.pit : r.bat
    return { lists: own, lead: headline(own) }
  }, [h, view, side, activeOnly])
  const { seasons, total } = useMemo(() => {
    if (view !== 'team') return { seasons: [], total: undefined }
    const ds = effectiveDataset(base, demo), ids = new Set(h.games.map((g) => g.id))
    const batting = ds.batting.filter((p) => ids.has(p.gameId)), pitching = ds.pitching.filter((p) => ids.has(p.gameId))
    const bat = teamBatting(ds, batting, h.params)
    return { seasons: teamSeasons(h.summaries, batting, pitching, ds, h.params, { start: h.start }), total: { avg: bat.avg, ops: bat.ops, era: teamPitching(pitching, h.params).era } }
  }, [view, base, demo, h])

  const first = h.games[0]
  if (!first) return <NoGames title="紀錄簿" />
  const note = seasonNote(h.start)
  const covers = `自 ${slashDate(first.date)} 起 ${h.games.length} 場有逐打席紀錄的比賽，不受篩選影響；更早的比賽沒有紀錄，不在這裡。${note ? `${note}。` : ''}`
  const viewLabel = VIEWS.find((v) => v.value === view)!.label
  const sideLabel = view === 'team' ? '' : SIDES.find((x) => x.value === side)!.label
  const exportCsv = () => downloadCsv(`紀錄簿_${viewLabel}${sideLabel ? `_${sideLabel}` : ''}.csv`, csvColumns(), recordsCsv(lists), [`${TEAM_NAME} 紀錄簿・${viewLabel}${sideLabel ? `・${sideLabel}` : ''}${activeOnly ? '・只看現役' : ''}`, covers, `來源：${window.location.href}`])
  // what every row has in common is said once, on the line over the lists that says what they cover
  const said = saidOnce(h, lists)
  const covered = [`${seasonSpan(h.seasons, h.start)}${view === 'season' && said.ongoing ? '，進行中' : ''}`, `${h.games.length} 場`, `資料截至 ${monthDay(h.games[h.games.length - 1].date)}`, view === 'career' && said.active && !activeOnly && '都是現役球員'].filter(Boolean).join('・')
  const holder = lead?.entries[0]?.name

  return (
    <>
      <RecordLead title="紀錄簿" name={lead ? `${view === 'team' ? '單場' : viewLabel}${lead.list.title}` : `${viewLabel}${sideLabel}`} lead={lead} said={said} mayRead={mayRead}
        photo={holder ? photoFor(photos.get(holder), side === 'pit' ? 'pitching' : 'batting') : undefined} number={holder ? h.roster.find((p) => p.name === holder)?.number : undefined} ready={settled || !configured} />
      {/* (six chips in one row on a small phone too: a little narrower there) */}
      <div className="glass print:hidden sticky [@media(max-height:480px)]:static section-row top-14 z-20 border-b border-border">
        <div className="flex items-center gap-x-1.5 md:gap-x-3 px-[var(--row-x)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-md:[&_[role=tablist]]:gap-1 max-md:[&_[role=tab]]:px-2.5 max-md:min-[380px]:[&_[role=tab]]:px-3">
          <Tabs look="chips" aria-label="紀錄類別" value={view} onChange={(v) => set('view', v === 'game' ? null : v)} items={VIEWS} className="shrink-0" />
          {view !== 'team' && <><span aria-hidden className="shrink-0 w-px h-5 bg-border-strong" /><Tabs look="chips" aria-label="打擊或投球" value={side} onChange={(v) => set('side', v === 'bat' ? null : v)} items={SIDES} className="shrink-0" /></>}
        </div>
      </div>
      <p className="scope-line text-[14px] text-ink-2">{covered}</p>
      <DemoBanner />
      <RecordsCard title={view === 'team' ? '球隊紀錄' : `${viewLabel}${sideLabel}`} subtitle={covers + rulesText(lists)} said={said} lists={lists} mayRead={mayRead}
        corner={<>
          {mayNarrow && <Checkbox label="只看現役" checked={activeOnly} onChange={(v) => set('active', v ? '1' : null)} className="min-h-9 pointer-coarse:min-h-11" />}
          <Button size="sm" variant="ghost" className="print:hidden" icon={<Download />} title="把畫面上的紀錄下載成 CSV，可用 Excel 開" onClick={exportCsv}>CSV</Button>
        </>} />
      {view === 'team' && (
        <TeamSeasonsTable title="逐季戰績" subtitle={`所有比賽；勝率 = 勝 ÷（勝＋敗）${note ? `；${note}` : ''}`} rows={seasons} total={total}
          onPick={(r) => { if (r.from) goWithFilters('/', { from: r.from, to: r.to }) }}
          csvMeta={[`${TEAM_NAME} 逐季戰績（所有比賽）`, `來源：${window.location.href}`]} />
      )}
    </>
  )
}
