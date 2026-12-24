import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, ClipboardList, Printer } from 'lucide-react'
import { BarActions, BarButton } from '../components/layout/BarActions'
import { Cols } from '../components/layout/Cols'
import { useNavigateWithFilters } from '../components/layout/FilterChips'
import { PageHeader } from '../components/layout/PageHeader'
import { SectionNav } from '../components/layout/SectionNav'
import { ArmsCard } from '../components/pregame/ArmsCard'
import { FormCard } from '../components/pregame/FormCard'
import { OppFieldCard } from '../components/pregame/OppFieldCard'
import { OppLineupCard } from '../components/pregame/OppLineupCard'
import { OppPitchersCard } from '../components/pregame/OppPitchersCard'
import { PointsCard } from '../components/pregame/PointsCard'
import { PregameLead, type GameState } from '../components/pregame/PregameLead'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Select } from '../components/ui/Select'
import { isSuspendedGame } from '../data/liveGames'
import { defaultPregameGame, pitchTimeline, pregameChoices, pregamePoints, pregameReport, RECENT_CHOICES, RECENT_GAMES, todayGame } from '../data/pregame'
import { resultText, summarizeGame } from '../data/stats'
import type { Game } from '../data/types'
import { useAccess } from '../hooks/useAccess'
import { useLiveIds } from '../hooks/useLiveGames'
import { localDate, mdw, monthDay, needsYear, readerDate } from '../lib/dates'
import { cx } from '../lib/format'
import { emptyLineup, readLineup, writeLineup } from '../record/lineup'
import { useDataStore } from '../store/data'

/** the count of games 近況 is over, kept on this device */
const RECENT_KEY = 'bafin.pregame.recent.v1'
const readRecent = () => { try { return localStorage.getItem(RECENT_KEY) } catch { return null } }
const writeRecent = (n: number) => { try { localStorage.setItem(RECENT_KEY, String(n)) } catch { /* none */ } }

const FORM = { id: 'pre-form', label: '我隊' }, ARMS = { id: 'pre-arms', label: '投手' }
/** on paper one card under the other, each on one sheet where it fits (a grid's rows do not grow when a table is broken over two) */
const PAPER = 'print:block! print:[&>*+*]:mt-[var(--page-gap)]'

/**
 * 賽前近況 (/pregame; 2026-12-01, in the art direction since 2026-12-24): one game, by default the next on the schedule, as a coach reads
 * it the evening before — its day and what the meetings brought (never met: our last five games), 賽前重點, our batters lately against
 * their season, which arms are back, then the other side: their batting order and where each of them hits the ball, and their pitchers.
 * data/pregame.ts works it out, from the games before that one only; 系隊 opens it to everyone (teamDefaults.openPregame), the other
 * sites keep it for 教練以上. It is printed as well: components/pregame/* and index.css's print rules.
 */
export function PregamePage() {
  const base = useDataStore((s) => s.base)
  const regs = useDataStore((s) => s.registrations)
  const today = localDate()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate(), goTo = useNavigateWithFilters()
  const { level } = useAccess()
  const live = useLiveIds()
  const choices = useMemo(() => pregameChoices(base), [base])
  // nothing on the schedule: today's stand-in, not the last game as it stood before it (2026-12-22)
  const fallback = useMemo(() => defaultPregameGame(base, today) ?? (choices.length ? todayGame(today) : undefined), [base, today, choices])
  const [picked, setPicked] = useState<string>(params.get('game') ?? '')
  const game: Game | undefined = choices.find((g) => g.id === picked) ?? fallback
  const [recent, setRecent] = useState<number>(() => { const n = Number(readRecent()); return (RECENT_CHOICES as readonly number[]).includes(n) ? n : RECENT_GAMES })
  const [batter, setBatter] = useState<{ game: string; name: string | null }>({ game: '', name: null })
  const report = useMemo(() => (game ? pregameReport(base, game, recent, regs, live) : null), [base, game, recent, regs, live])
  const points = useMemo(() => (report ? pregamePoints(report) : []), [report])
  const timeline = useMemo(() => (report ? pitchTimeline(report.rest, report.game.date) : []), [report])
  // everyone else who may pitch: those whose last outing is older than the 14 days drawn (the rest table looks back 30),
  // then those with none at all — on the card either way
  const rested = useMemo(() => (report ? [...report.rest.available.map((r) => r.name).filter((n) => !timeline.some((r) => r.name === n)), ...report.rest.idle] : []), [report, timeline])

  if (!game || !report) return (
    <>
      <PageHeader title="賽前近況" />
      <Card><EmptyState icon={<ClipboardList />} title="還沒有排定的比賽" action={<Button icon={<CalendarDays />} to="/games?view=schedule">看賽程</Button>} /></Card>
    </>
  )
  const pick = (id: string) => { setPicked(id); setParams((p) => { if (id) p.set('game', id); else p.delete('game'); return p }, { replace: true }) }
  const pickRecent = (n: number) => { setRecent(n); writeRecent(n) }
  const chosen = batter.game === game.id ? batter.name : null
  const pickBatter = (name: string | null) => setBatter({ game: game.id, name })
  const scheduled = game.status === 'scheduled', standIn = !game.id
  const state: GameState = standIn ? 'none' : live.has(game.id) ? (isSuspendedGame(game.id) ? 'held' : 'live') : !scheduled ? 'played' : game.date < today ? 'late' : game.id === fallback?.id ? 'next' : 'later'
  const toLineup = () => { const l = readLineup() ?? emptyLineup(); writeLineup({ ...l, gameId: game.id, regKey: '', updatedAt: new Date().toISOString() }); navigate('/lineup') }
  // the opponent's half: only once there is a game against them to tell of
  const meetings = report.meetings.games.length, few = report.oppPitchers.length <= 2
  const options = [...(fallback && !fallback.id ? [{ value: '', label: '今天的狀況' }] : []), ...choices.map((g) => ({ value: g.id, label: `${needsYear(g.date) ? readerDate(g.date) : mdw(g.date)}vs ${g.opponent}・${g.tournament}${g.status === 'scheduled' ? '' : `・${live.has(g.id) ? resultText('live', g.id) : '已打完'}`}` }))]
  // few arms threw lately: their chart comes before our batters, beside 賽前重點 where there is room (never a strip across the page)
  const short = points.length > 0 && points.length <= 2 && timeline.length <= 4
  const form = <FormCard key="form" id={FORM.id} className={cx(short && '@4xl:col-span-2')} report={report} recent={recent} onRecent={pickRecent} />
  const arms = <ArmsCard key="arms" id={ARMS.id} rows={timeline} idle={rested} today={standIn} />

  return (
    <>
      <PregameLead report={report} state={state} result={state === 'played' ? summarizeGame(base, game, live) : undefined}
        onLineup={(state === 'next' || state === 'later') && level >= 2 ? toLineup : undefined}
        onEarlier={() => goTo('/games', { opponent: [game.opponent], from: '' /* every season: the board counts them all */ }, { keep: { view: 'results' } })} />
      <SectionNav items={[{ id: 'pre-points', label: '重點' }, ...(short ? [ARMS, FORM] : [FORM, ARMS]), { id: 'pre-them', label: '對手' }]} />
      <div className="scope-line flex items-center gap-x-4 gap-y-2 flex-wrap text-[14px] text-muted" aria-label="資料範圍">
        <Select aria-label="哪一場" value={game.id} onChange={(e) => pick(e.target.value)} options={options} className="w-full sm:w-[400px] max-w-full print:hidden" />
        {report.counted.games > 0 && <span>{[!standIn && '這場之前', `${report.seasonWord} ${report.counted.games} 場`, report.counted.last && `資料截至 ${monthDay(report.counted.last)}`].filter(Boolean).join('・')}</span>}
      </div>
      <BarActions><BarButton icon={<Printer />} label="列印" onClick={() => window.print()} /></BarActions>

      <Cols className={cx(PAPER, short && '@4xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]')}>
        <PointsCard id="pre-points" points={points} />
        {short ? [arms, form] : [form, arms]}
      </Cols>

      {meetings > 0 && (
        <section id="pre-them" aria-label={`對手：${game.opponent}`} className="scroll-mt-28 min-w-0 flex flex-col gap-[var(--page-gap)] print:break-before-page">
          <div className="flex items-baseline justify-between gap-x-4 px-[var(--card-x)] pt-4 @2xl:pt-5">
            <h2 className="card-title text-ink min-w-0 [overflow-wrap:anywhere]">{game.opponent}</h2>
            <span className="shrink-0 text-[14px] text-ink-2">{meetings} 場交手的紀錄</span>
          </div>
          {/* the field beside the batters it is picked in; where only two cards of a phone's width fit (an iPad upright, paper: the
              other team is one sheet), beside the pitchers, unless they are many: then one under the other */}
          <Cols className={cx('@4xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]', few ? '@2xl:grid-cols-2 print:grid-cols-2!' : PAPER)}>
            <OppLineupCard list={report.oppBatters} pick={chosen} onPick={pickBatter} className={cx(few && '@2xl:col-span-2 @4xl:col-span-1 print:col-span-2!')} />
            <OppFieldCard report={report} pick={chosen} onPick={pickBatter} />
            <OppPitchersCard list={report.oppPitchers} className={cx('@4xl:col-span-2', few && 'print:col-span-1!')} />
          </Cols>
        </section>
      )}
    </>
  )
}
