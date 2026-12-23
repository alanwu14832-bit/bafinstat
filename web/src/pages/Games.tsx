import { slashDate } from '../lib/dates'
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePageFilters } from '../hooks/usePageFilters'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { Sheet } from '../components/ui/Sheet'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Tabs } from '../components/ui/Tabs'
import { DataTable, type Column } from '../components/ui/DataTable'
import { DemoBanner } from '../components/ui/DemoBanner'
import { GameCard, gameStar } from '../components/ui/GameCard'
import { ScheduleSection, daysToNextGame } from './Schedule'
import { GameView, resultBadge } from './GameView'
import { NotPlayed, notPlayed } from '../components/game/NotPlayed'
import { useLiveIds } from '../hooks/useLiveGames'
import { useDataStore } from '../store/data'
import { auditGame } from '../data/audit'
import { useAccess } from '../hooks/useAccess'
import { useStats } from '../hooks/useStats'
import { filterGames } from '../data/filters'
import { intraView, isIntra, isMirror, sideNames, storedId } from '../data/intrasquad'
import { summarizeGame, type GameSummary, type SummaryResult } from '../data/stats'
import { TEAM_NAME } from '../data/seed'
import { confirmLeave } from '../lib/unsaved'

interface GameRow { id: string; date: string; tournament: string; opponent: string; homeAway: string; venue: string; result: SummaryResult; score: string; hitsUs: number; hitsOpp: number; errorsUs: number; lob: number; pitches: number; isDemo: boolean; intra: boolean }

export function GamesPage() {
  const s = useStats()
  const liveIds = useLiveIds()
  const [params, setParams] = useSearchParams()
  // the open game is in the address (?game=), like 球員快看: the back button closes it instead of leaving the page
  // (2026-12-22), and coming back from a player's page finds it open again
  const open = params.get('game')
  const navigate = useNavigate()
  const pushed = useRef(false)
  useEffect(() => { if (!open) pushed.current = false }, [open])
  const setOpen = (id: string) => { pushed.current = !open; const next = new URLSearchParams(params); next.set('game', id); setParams(next, { replace: !!open }) }
  const [view, setViewState] = useState<'schedule' | 'results'>('results')
  const base = useDataStore((st) => st.base)
  // Open on whichever half is live: the schedule when a game is within a week, the results table otherwise.
  const [viewDecided, setViewDecided] = useState(false)
  useEffect(() => {
    if (viewDecided) return
    const q = params.get('view')
    if (q === 'schedule' || q === 'results') { setViewState(q); setViewDecided(true); return }
    if (params.get('game')) { setViewState('results'); setViewDecided(true); return }
    if (!base.games.length) return
    const n = daysToNextGame(base.games)
    setViewState(n !== null && n <= 7 ? 'schedule' : 'results')
    setViewDecided(true)
  }, [base.games, params, viewDecided])
  const setView = (v: 'schedule' | 'results') => {
    setViewState(v); setViewDecided(true)
    const next = new URLSearchParams(params); next.set('view', v); next.delete('game'); setParams(next, { replace: true })
  }
  const close = () => {
    if (pushed.current) { pushed.current = false; navigate(-1); return }
    if (open) { const next = new URLSearchParams(params); next.delete('game'); setParams(next, { replace: true }) }
  }

  // the team's games and every 隊內賽 (once, from its stored side), whatever the 隊內賽 filter says — only them when it
  // says so; the other filters (杯賽, 期間…) apply to both
  const filters = usePageFilters()
  const listed = useMemo(() => {
    const intra = filterGames(intraView(s.full, 'only'), { ...filters, opponent: [], result: [] }).summaries.filter((x) => !isMirror(x.game))
    return [...(filters.intra === 'only' ? [] : s.summaries), ...intra].sort((a, b) => a.game.date.localeCompare(b.game.date) || a.game.id.localeCompare(b.game.id))
  }, [s.full, s.summaries, filters])
  const rows: GameRow[] = useMemo(() => [...listed].reverse().map((g) => ({
    id: g.game.id, date: g.game.date, tournament: g.game.tournament, opponent: isIntra(g.game) ? `${sideNames(g.game, TEAM_NAME).us} vs ${g.game.opponent}` : g.game.opponent, homeAway: g.game.homeAway, venue: g.game.venue ?? '', result: g.result, score: `${g.runsUs}–${g.runsOpp}`,
    hitsUs: g.hitsUs, hitsOpp: g.hitsOpp, errorsUs: g.errorsUs, lob: g.lobUs, pitches: g.pitchesUs, isDemo: !!g.game.isDemo, intra: isIntra(g.game),
  })), [listed])
  const columns: Column<GameRow>[] = [
    { key: 'date', header: '日期', sortable: true, format: (v) => slashDate(String(v)) },
    { key: 'tournament', header: '杯賽', sortable: true, className: 'text-ink-2' },
    { key: 'opponent', header: '對手', className: 'font-medium', format: (v, r) => <span className="inline-flex items-center gap-1.5">{String(v)}{r.intra && <Badge>隊內賽</Badge>}{r.isDemo && <Badge variant="outline">示範</Badge>}</span> },
    { key: 'homeAway', header: '主客', align: 'center', className: 'text-ink-2' }, { key: 'venue', header: '場地', className: 'text-ink-2' },
    { key: 'result', header: '結果', align: 'center', format: (v, r) => (r.intra && v !== 'live' ? <span className="text-ink-2">—</span> : resultBadge(v as GameRow['result'], r.id)) },
    { key: 'score', header: '比分', align: 'right', className: 'font-medium' }, { key: 'hitsUs', header: '安打', align: 'right', sortable: true }, { key: 'hitsOpp', header: '被安打', align: 'right', sortable: true }, { key: 'errorsUs', header: '失誤', align: 'right', sortable: true }, { key: 'lob', header: '殘壘', align: 'right', sortable: true }, { key: 'pitches', header: '投手用球', align: 'right', sortable: true },
  ]
  // 卡片 (scoreboard cards, the default) or 表格 (the sortable table), kept in the address as ?layout=table
  const layout = params.get('layout') === 'table' ? 'table' : 'cards'
  const setLayout = (v: 'cards' | 'table') => { const next = new URLSearchParams(params); if (v === 'table') next.set('layout', 'table'); else next.delete('layout'); setParams(next, { replace: true }) }
  // each game's 本場焦點
  const stars = useMemo(() => new Map(listed.map((g) => [g.game.id, gameStar(s.full, g.game.id)])), [listed, s.full])
  // 待核對 per game (the same check as inside the game), so the games that need correcting stand out in the list
  // (only for 紀錄員／管理者: it is their to-do, not something to show a visitor)
  const canCheck = useAccess().level >= 2
  const issueCounts = useMemo(() => new Map(canCheck ? listed.map((g) => [g.game.id, auditGame(s.full.batting.filter((p) => p.gameId === g.game.id), s.full.pitching.filter((p) => p.gameId === g.game.id)).length]) : []), [canCheck, listed, s.full])
  // a game outside the filter can still be opened from a link (a 隊內賽 side's id opens the game it was made from)
  const current = useMemo(() => { const id = open && storedId(open); const g = s.full.games.find((x) => x.id === id); return g ? listed.find((x) => x.game.id === g.id) ?? summarizeGame(s.full, g) : null }, [open, s.full, listed])
  const card = (g: GameSummary) => <GameCard key={g.game.id} s={g} teamName={TEAM_NAME} star={stars.get(g.game.id)} issues={issueCounts.get(g.game.id)} onOpen={() => setOpen(g.game.id)} />
  return (
    <>
      <PageHeader scoped title="比賽"
        description={view === 'schedule' ? '接下來的比賽、還沒補記的場次與已取消的場次。' : `${listed.length} 場比賽${listed.some((x) => isIntra(x.game)) && filters.intra !== 'only' ? `（含 ${listed.filter((x) => isIntra(x.game)).length} 場隊內賽，不算進戰績）` : ''}符合篩選。點任一場查看逐局比分、Box Score 與逐打席的逐球紀錄。`}
        actions={<Tabs size="sm" aria-label="比賽頁分頁" value={view} onChange={setView} items={[{ value: 'schedule', label: '賽程' }, { value: 'results', label: '成績' }]} />} />
      {view === 'schedule' ? (
        <ScheduleSection>
          {/* the week before a game the page was one row and an empty screen: the newest results stand under it (2026-12-22) */}
          {listed.length > 0 && (
            <section aria-label="近期比賽" className="flex flex-col gap-3 min-w-0">
              <div className="flex items-end justify-between gap-3 px-1">
                <h2 className="text-[16px] text-ink leading-6">近期比賽</h2>
                <Button variant="ghost" size="sm" onClick={() => { setView('results'); window.scrollTo({ top: 0 }) }}>看全部成績 →</Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 roomy:grid-cols-3 gap-4 md:gap-5">{listed.slice(-3).reverse().map(card)}</div>
            </section>
          )}
        </ScheduleSection>
      ) : (<>
        <DemoBanner />
        {rows.length > 0 && (
          <div className="flex items-center justify-between gap-3 -mb-1">
            <Tabs size="sm" aria-label="比賽排列方式" value={layout} onChange={setLayout} items={[{ value: 'cards', label: '卡片' }, { value: 'table', label: '表格' }]} />
          </div>
        )}
        {layout === 'cards' && rows.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 roomy:grid-cols-3 gap-4 md:gap-5">
            {[...listed].reverse().map(card)}
          </div>
        ) : (
          <Card flush>
            <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => setOpen(r.id)} dense emptyTitle="沒有比賽" emptyDescription="調整篩選條件或匯入資料。" />
          </Card>
        )}
      </>)}
      <Sheet open={!!current} onClose={close} confirmClose={confirmLeave} ariaLabel="逐場成績" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-5xl">
        {current && (notPlayed(s.full, current.game, liveIds)
          ? <NotPlayed key={current.game.id} game={current.game} mode="sheet" onClose={close} />
          : <GameView key={current.game.id} summary={current} mode="sheet" onClose={close} />)}
      </Sheet>
    </>
  )
}
