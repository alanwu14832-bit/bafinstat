import type { CSSProperties, ReactNode } from 'react'
import { cx } from '../../lib/format'

/**
 * 計分牌: one number on its own plate, as it hangs on a scoreboard (index.css .plate). Its tone says what it means on every board
 * of the site: `ink` a score, `dim` the side that lost or the other team's figure, `lit` what has just been scored or the side at
 * bat, `slot` an empty place still to come.
 */
export type PlateTone = 'ink' | 'dim' | 'lit' | 'slot'
export function Plate({ tone = 'ink', className, style, children, ...rest }: { tone?: PlateTone; className?: string; style?: CSSProperties; children?: ReactNode; 'data-plate'?: string; 'aria-hidden'?: boolean }) {
  return <span {...rest} className={cx('plate', tone !== 'ink' && `is-${tone}`, className)} style={style}>{children}</span>
}

/** 三振牌: the K card hung on the outfield wall; turned round for a batter who took the third strike (沒揮棒). */
export function KCard({ called = false, size = 'm', className, style }: { called?: boolean; size?: 's' | 'm' | 'l'; className?: string; style?: CSSProperties }) {
  return (
    <span aria-hidden data-k={called ? 'called' : 'swinging'} className={cx('plate shrink-0 text-[20px]', { s: 'w-[18px] h-6 rounded-[3px]', m: 'w-6 h-8 rounded-[3px]', l: 'w-[30px] h-10 rounded-[4px] text-[28px]' }[size], className)} style={style}>
      <span className={cx('block', called && '-scale-x-100')}>K</span>
    </span>
  )
}
