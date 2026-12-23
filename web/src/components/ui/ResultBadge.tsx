import { cx } from '../../lib/format'
import { LIVE_TEXT, liveText, type SummaryResult } from '../../data/stats'
import { Badge } from './Badge'
import { isSuspendedGame } from '../../data/liveGames'

/** The small pulsing dot of 即時比分 (still when the viewer asked for less motion). */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx('relative inline-flex size-2 shrink-0', className)}>
      <span className="absolute inset-0 rounded-full bg-[var(--critical)] opacity-60 animate-ping motion-reduce:animate-none" />
      <span className="relative size-2 rounded-full bg-[var(--critical)]" />
    </span>
  )
}

/** 「比賽進行中」: a game still being recorded, where its 勝／敗 would be. */
export function LiveBadge({ className, id }: { className?: string; /** the game: 保留中 when it was suspended (保留比賽) */ id?: string }) {
  if (id && isSuspendedGame(id)) return <Badge className={className}>{liveText(id)}</Badge>
  return <Badge variant="accent" icon={<LiveDot />} className={className}>{LIVE_TEXT}</Badge>
}

/** Not known yet whether the game is still being recorded (the list of games in progress is on its way): neither
 *  勝／敗 nor 比賽進行中. */
export function PendingBadge({ className }: { className?: string }) {
  return <span role="status" aria-label="正在確認這場是否還在進行"><Badge className={className}>確認中</Badge></span>
}

/** 勝 / 敗 / 和 as a badge, or 比賽進行中 while the game is being recorded. A win is the team colour here as in the lists, a
 *  loss plain (2026-12-22: green and red said something the amber squares outside did not). */
export const resultBadge = (r: SummaryResult, id?: string) => (r === 'live' ? <LiveBadge id={id} /> : r === 'W' ? <Badge variant="accent">勝</Badge> : r === 'L' ? <Badge>敗</Badge> : <Badge>和</Badge>)
