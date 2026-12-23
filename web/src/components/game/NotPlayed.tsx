import { CalendarPlus, ClipboardList, MapPin, PenLine, X } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { GameMediaCard } from './GameMediaCard'
import { canCoach, useAccess } from '../../hooks/useAccess'
import { usePageTitle } from '../../lib/pageTitle'
import { cx } from '../../lib/format'
import { calendarUrl, dayOf, daysUntil, whenLabel } from '../../data/schedule'
import { TEAM_NAME } from '../../data/seed'
import type { Dataset, Game } from '../../data/types'

/** On the schedule or called off, with nothing recorded and nobody recording it now. */
export const notPlayed = (ds: Pick<Dataset, 'batting' | 'pitching'>, game: Game, live: ReadonlySet<string>): boolean =>
  !!game.status && !live.has(game.id) && !ds.batting.some((r) => r.gameId === game.id) && !ds.pitching.some((r) => r.gameId === game.id)

/**
 * The page of a game that has not been played, or was called off (2026-12-23): when and where, or that it is off. The
 * link people share of it (LINE shows 「12/26（六）14:00 … vs …」) used to open on 「0:0 和」 and an empty box score.
 */
export function NotPlayed({ game: g, mode, onClose }: { game: Game; mode: 'sheet' | 'page'; onClose: () => void }) {
  const access = useAccess()
  const page = mode === 'page'
  const off = g.status === 'cancelled'
  const n = daysUntil(g.date)
  const Title = page ? 'h1' : 'h2'
  usePageTitle(`${TEAM_NAME} vs ${g.opponent}`)
  return (
    <div className={cx('flex flex-col gap-5', page ? '' : 'px-5 md:px-6 py-5')}>
      <section aria-label="比賽時間與地點" className={cx('flex flex-col gap-3', page && 'bg-surface rounded-[var(--radius)] shadow-[var(--shadow-card)] p-5 md:p-7')}>
        <div className="flex items-start justify-between gap-3">
          <Title className="min-w-0 text-[20px] md:text-[24px] font-semibold tracking-[-0.02em] leading-7 text-ink break-words">{TEAM_NAME} vs {g.opponent}</Title>
          <span className="shrink-0 -mr-2 -mt-1"><Button variant="ghost" size="sm" onClick={onClose} aria-label={page ? '回比賽列表' : '關閉'} icon={<X />} /></span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {off ? <Badge variant="critical">已取消</Badge> : <Badge variant="accent">{n < 0 ? '還沒紀錄' : '還沒開打'}</Badge>}
          <Badge>{g.homeAway === '主' ? '主場' : '客場'}</Badge>
          {g.tournament && <span className="text-[13px] text-muted">{g.tournament}</span>}
        </div>
        <p className={cx('flex items-baseline gap-x-3 gap-y-1 flex-wrap', off && 'line-through decoration-1 text-muted')}>
          <span className={cx('figure text-[34px] font-bold leading-none tnum', !off && 'text-accent-text')}>{Number(g.date.slice(5, 7))}/{Number(g.date.slice(8, 10))}（{dayOf(g.date)}）</span>
          {g.time && <span className={cx('figure text-[26px] font-semibold leading-none tnum', !off && 'text-ink')}>{g.time}</span>}
          {!off && <span className="text-[13px] text-ink-2">{whenLabel(g.date)}</span>}
        </p>
        <p className="text-[14px] text-ink-2 inline-flex items-center gap-1.5"><MapPin aria-hidden className="size-4 text-muted shrink-0" />{g.venue || '場地未定'}</p>
        {g.note && <p className="text-[13px] text-muted">{g.note}</p>}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <Button variant="outline" to="/games?view=schedule">看賽程</Button>
          {!off && n >= 0 && <Button variant="ghost" icon={<CalendarPlus />} href={calendarUrl(g)}>加到 Google 日曆</Button>}
          {!off && n >= 0 && canCoach(access) && <Button variant="ghost" icon={<ClipboardList />} to={`/pregame?game=${encodeURIComponent(g.id)}`}>賽前近況</Button>}
          {!off && n < 0 && access.level >= 2 && <Button variant="ghost" icon={<PenLine />} to={`/record?game=${encodeURIComponent(g.id)}`}>去紀錄</Button>}
        </div>
      </section>
      <GameMediaCard gameId={g.id} canEdit={false} />
    </div>
  )
}
