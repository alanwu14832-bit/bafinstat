import { CalendarPlus, ClipboardList, List, PenLine } from 'lucide-react'
import { Button } from '../ui/Button'
import { OppMark } from '../ui/GameCard'
import { Seams } from '../ui/Lead'
import { TeamLogo } from '../ui/TeamLogo'
import { BarTitle } from '../layout/BarActions'
import { GameMediaCard } from './GameMediaCard'
import { QuickView } from './GameBar'
import { canCoach, useAccess } from '../../hooks/useAccess'
import { useIsMobile } from '../../hooks/useMediaQuery'
import { usePageTitle } from '../../lib/pageTitle'
import { monthDay } from '../../lib/dates'
import { cx } from '../../lib/format'
import { calendarUrl, dayOf, daysUntil, whenLabel } from '../../data/schedule'
import { TEAM_NAME } from '../../data/seed'
import type { Dataset, Game } from '../../data/types'

/** On the schedule or called off, with nothing recorded and nobody recording it now; or a game that was started and left without a single
 *  plate appearance (it read as a 0:0 that was over) — a recorder (`editor`) gets that one's own page, where it can be typed in or deleted. */
export const notPlayed = (ds: Pick<Dataset, 'batting' | 'pitching'>, game: Game, live: ReadonlySet<string>, editor = false): boolean =>
  (!!game.status || !editor) && !live.has(game.id) && !ds.batting.some((r) => r.gameId === game.id) && !ds.pitching.some((r) => r.gameId === game.id)

/**
 * The page of a game that has not been played, or was called off (2026-12-23): when and where, or that it is off. The
 * link people share of it (LINE shows 「12/26（六）14:00 … vs …」) used to open on 「0:0 和」 and an empty box score. Its day is
 * the page's one large figure (2026-12-24).
 */
export function NotPlayed({ game: g, mode, onClose }: { game: Game; mode: 'sheet' | 'page'; onClose: () => void }) {
  const access = useAccess()
  const phone = useIsMobile()
  const page = mode === 'page'
  const off = g.status === 'cancelled'
  const n = daysUntil(g.date)
  const Title = page ? 'h1' : 'h2'
  const day = `${Number(g.date.slice(5, 7))}/${Number(g.date.slice(8, 10))}`
  const heading = <span className="min-w-0 truncate text-[17px] font-bold">{monthDay(g.date)} {g.opponent}</span>
  usePageTitle(`${TEAM_NAME} vs ${g.opponent}`)
  // the visitors on the left, as on the board
  const us = { name: TEAM_NAME, mark: <TeamLogo size={36} /> }, them = { name: g.opponent, mark: <OppMark name={g.opponent} size={36} /> }
  const sides = g.homeAway === '客' ? [us, them] : [them, us]
  const body = (
    <>
      <section data-bleed aria-label="比賽時間與地點">
        <div data-board className="lead @container/lead">
          {/* (from under the names down, round the day: a team's name of any length stands clear of them) */}
          <Seams half={330} className="top-0 hidden @5xl/lead:block [mask-image:linear-gradient(transparent_112px,#000_148px)]" />
          <Seams w={820} h={300} half={218} r={560} gap={18} className="top-0 hidden @2xl/lead:block @5xl/lead:hidden [mask-image:linear-gradient(transparent_112px,#000_148px)]" />
          <Title className="sr-only">{TEAM_NAME} vs {g.opponent}</Title>
          <div className="lead-in py-[18px] @2xl/lead:py-[26px]">
            <p className="flex items-baseline justify-between gap-4 text-[14px] text-[var(--board-soft)]"><span className="min-w-0">{[g.tournament, g.venue || '場地未定'].filter(Boolean).join('　')}</span><span className={cx('shrink-0 font-bold', off ? 'text-[#ff8d80]' : 'text-[var(--board-ink)]')}>{off ? '已取消' : n < 0 ? '還沒紀錄' : '還沒開打'}</span></p>
            <p aria-hidden className="mt-4 @2xl/lead:mt-6 flex items-center justify-between gap-3">
              {sides.map((t, i) => <span key={i} className={cx('min-w-0 @2xl/lead:flex-1 flex items-center gap-2.5 @2xl/lead:gap-3 font-display text-[20px] @2xl/lead:text-[28px] font-bold leading-[1.25]', i ? 'order-3 flex-row-reverse text-right' : 'order-1')}>{t.mark}<span className="min-w-0 break-words">{t.name}</span></span>)}
              <span className="order-2 shrink-0 figure text-[17px] text-[var(--board-soft)]">vs</span>
            </p>
            <p className={cx('mt-4 @2xl/lead:mt-5 flex flex-wrap items-end justify-center gap-x-5 gap-y-2 figure font-bold leading-[0.9]', off && 'line-through decoration-2 text-[var(--board-dim)]')}>
              <span className="text-[88px] @5xl/lead:text-[136px]">{day}</span>
              <span className="pb-1.5 @5xl/lead:pb-3 flex flex-col gap-1.5"><span className="text-[17px] font-medium" style={{ fontFamily: 'var(--font-body)' }}>（{dayOf(g.date)}）{!off && whenLabel(g.date)}</span>{g.time && <span className="text-[40px] @5xl/lead:text-[60px]">{g.time}</span>}</span>
            </p>
            {g.note && <p className="mt-4 text-center text-[14px] text-[var(--board-soft)]">{g.note}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap px-[var(--row-x)] pt-3">
          <Button variant="outline" icon={<List />} to="/games?view=schedule">看賽程</Button>
          {!off && n >= 0 && <Button variant="outline" icon={<CalendarPlus />} href={calendarUrl(g)}>加到 Google 日曆</Button>}
          {!off && n >= 0 && canCoach(access) && <Button variant="outline" icon={<ClipboardList />} to={`/pregame?game=${encodeURIComponent(g.id)}`}>賽前近況</Button>}
          {!off && n < 0 && access.level >= 2 && <Button variant="outline" icon={<PenLine />} to={`/record?game=${encodeURIComponent(g.id)}`}>去紀錄</Button>}
        </div>
      </section>
      <GameMediaCard gameId={g.id} canEdit={false} />
    </>
  )
  return page ? <><BarTitle onBack={onClose} backLabel="回比賽列表">{heading}</BarTitle>{body}</> : <QuickView heading={heading} acts={[]} phone={phone} onClose={onClose}>{body}</QuickView>
}
