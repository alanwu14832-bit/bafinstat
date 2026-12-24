import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ClipboardList } from 'lucide-react'
import type { PregameReport } from '../../data/pregame'
import { whenLabel } from '../../data/schedule'
import { resultText, type GameSummary } from '../../data/stats'
import type { Game } from '../../data/types'
import { cx } from '../../lib/format'
import { DayFigure, Lead, LeadButton, Seams } from '../ui/Lead'
import { nameEms } from '../ui/FigureTable'
import { LiveDot } from '../ui/ResultBadge'
import { SeasonBoard } from '../ui/SeasonBoard'
import { MeetingsBoard } from './MeetingsBoard'

/**
 * What the game is to whoever opens the page: the next one, a later one on the schedule, one whose day is over without a record, being
 * played (or put on hold), played already — or no game at all: today stands in for it.
 */
export type GameState = 'next' | 'later' | 'late' | 'live' | 'held' | 'played' | 'none'

function State({ state, game, result }: { state: GameState; game: Game; result?: GameSummary }) {
  const line = 'm-0 min-h-6 flex items-center gap-x-3 font-display font-bold text-[17px] @2xl/lead:text-[20px] leading-6', soft = 'text-[var(--board-soft)]'
  const link = 'tap-44 inline-flex items-center gap-x-2.5 hover:underline underline-offset-4 decoration-1'
  if (state === 'live') return <p className={line}><Link to="/live" className={link}><LiveDot />正在比賽</Link></p>
  if (state === 'played') return (
    <p className={line}>
      <span className={soft}>已打完</span>
      {result && <Link to={`/games?game=${encodeURIComponent(game.id)}`} className={link}><span className="figure">{result.runsUs}:{result.runsOpp}</span>{resultText(result.result)}</Link>}
    </p>
  )
  const word = state === 'next' ? '下一場' : state === 'late' ? '還沒紀錄' : state === 'held' ? '保留比賽' : ''
  return <p className={line}>{word && <span className={state === 'held' ? undefined : soft}>{word}</span>}{state !== 'held' && <span>{whenLabel(game.date)}</span>}</p>
}

/** The seams where nothing else stands: at the right of the day, as in 投球's opening without a photo. */
const Bare = () => (
  <>
    <Seams h={380} half={230} className="top-0 left-[72%]! hidden @5xl/lead:block" />
    <Seams w={820} h={300} half={150} r={620} gap={18} className="top-0 left-[76%]! hidden @2xl/lead:block @5xl/lead:hidden" />
    <Seams w={390} h={300} half={74} r={480} gap={17} opacity={0.2} className="top-0 left-[410px]! @2xl/lead:hidden" />
  </>
)

/**
 * 賽前近況的開場 (2026-12-24): the game as a poster — its day is the page's one large figure —, and beside it (under it on a phone) what
 * happened the last times against this team, hung on plates. A team we never met has none of that: our own last five games stand there.
 */
export function PregameLead({ report, state, result, onLineup, onEarlier }: {
  report: PregameReport; state: GameState; /** the game itself, once it was played */ result?: GameSummary
  /** 排先發陣容, for whoever may write it */ onLineup?: () => void
  /** every meeting there was, where the opening names only some */ onEarlier: () => void
}) {
  const { game, meetings } = report
  const none = state === 'none', met = meetings.games.length > 0
  const facts = none ? [] : [game.tournament, game.homeAway === '客' ? '客場' : '主場', game.venue, !met && '還沒交手過'].filter(Boolean)
  // (a long name beside the meetings on an iPad: on one line in the smaller size, not broken in the middle)
  const long = nameEms([game.opponent]) > 5.6
  const action: ReactNode = onLineup ? <LeadButton icon={<ClipboardList />} onClick={onLineup}>排先發陣容</LeadButton>
    : none ? <LeadButton quiet icon={<CalendarDays />} to="/games?view=schedule">看賽程</LeadButton> : null
  return (
    <>
      <Lead title="賽前近況" art={!met && <Bare />}
        bodyClassName={cx('pt-4 pb-5 @2xl/lead:pt-[26px] @2xl/lead:pb-[26px]', met && '@2xl/lead:grid @2xl/lead:grid-cols-[minmax(290px,1fr)_minmax(0,1.32fr)] @5xl/lead:grid-cols-[minmax(0,1fr)_minmax(0,1.16fr)] @2xl/lead:gap-x-8 @5xl/lead:gap-x-16')}>
        <section aria-label={none ? '今天的狀況' : '這場比賽'} className="min-w-0 flex flex-col items-start">
          <State state={state} game={game} result={result} />
          <DayFigure date={game.date} time={none ? undefined : game.time} className="mt-3 @2xl/lead:mt-4" />
          <div className="mt-3.5 @5xl/lead:mt-[18px] flex flex-wrap items-end gap-x-8 @5xl/lead:gap-x-10 gap-y-4">
            <div className="min-w-0">
              <h2 className={cx('font-display font-bold text-[28px] leading-[1.25] [word-break:keep-all] [overflow-wrap:anywhere]', met && long ? '@2xl/lead:leading-[1.4] @5xl/lead:text-[40px] @5xl/lead:leading-[1.25]' : '@2xl/lead:text-[40px]')}>{none ? '下一場還沒排定' : `vs ${game.opponent}`}</h2>
              {facts.length > 0 && <p className="m-0 mt-1 @5xl/lead:mt-1.5 flex flex-wrap gap-x-3.5 text-[14px] @5xl/lead:text-[17px] leading-[1.5] text-[var(--board-soft)]">{facts.map((f) => <span key={String(f)}>{f}</span>)}</p>}
            </div>
            {/* (a line of its own on a phone) */}
            {action && <div className="w-full @2xl/lead:w-auto print:hidden">{action}</div>}
          </div>
        </section>
        {met && (
          <div className="mt-5 pt-4 border-t border-[var(--board-line)] @2xl/lead:-mt-1 @5xl/lead:-mt-2.5 @2xl/lead:p-0 @2xl/lead:border-t-0">
            <MeetingsBoard meetings={meetings} opponent={game.opponent} year={game.date.slice(0, 4)} onEarlier={onEarlier} />
          </div>
        )}
      </Lead>
      {!met && report.lastGames.length > 0 && (
        <section data-board aria-label={`我隊最近 ${report.lastGames.length} 場`} className="lead @container/lead border-t border-[var(--board-line)] mt-[calc(-1*var(--page-gap))]">
          <SeasonBoard summaries={report.lastGames} />
        </section>
      )}
    </>
  )
}
