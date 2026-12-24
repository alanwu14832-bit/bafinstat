import type { ReactNode } from 'react'
import { cx } from '../../lib/format'

/** Ballpark scoreboard surface: always dark, light figures, whatever the site theme. */
export const BOARD = {
  bg: '#141517', ink: '#f3efe7', muted: 'rgba(243,239,231,0.55)', line: 'rgba(243,239,231,0.14)', on: '#f3efe7', off: 'rgba(243,239,231,0.16)',
  ball: '#4cc47a', strike: '#e5a53a', out: '#e0554a',
}

/** The classic B / S / O lights: three balls, two strikes, two outs (紀錄比賽's top row; 即時比分 draws its own lamps). */
export function CountLights({ balls, strikes, outs, size = 'md', onBoard, className }: { balls: number; strikes: number; outs: number; size?: 'sm' | 'md' | 'lg'; onBoard?: boolean; className?: string }) {
  const dot = size === 'lg' ? 'size-3.5' : size === 'sm' ? 'size-2' : 'size-2.5'
  const text = size === 'lg' ? 'text-[13px]' : 'text-[11px]'
  const off = onBoard ? BOARD.off : 'var(--surface-3)'
  const row = (label: string, n: number, max: number, color: string) => (
    <div key={label} className="flex items-center gap-1.5" aria-label={`${label} ${n}`}>
      <span className={cx('figure w-3 font-semibold tabular-nums', text)} style={{ color: onBoard ? BOARD.muted : 'var(--muted)' }}>{label}</span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cx('rounded-full transition-colors duration-[var(--dur-fast)]', dot)} style={{ background: i < n ? color : off, boxShadow: i < n ? `0 0 6px ${color}66` : undefined }} />
      ))}
    </div>
  )
  return (
    <div className={cx('inline-flex flex-col gap-1', className)} role="group" aria-label="球數">
      {row('B', Math.min(balls, 3), 3, BOARD.ball)}
      {row('S', Math.min(strikes, 2), 2, BOARD.strike)}
      {row('O', Math.min(outs, 2), 2, BOARD.out)}
    </div>
  )
}

/** Home-plate shaped number badge for batting slots and jersey numbers. */
export function PlateBadge({ children, active = true, size = 28, className }: { children: ReactNode; active?: boolean; size?: number; className?: string }) {
  return (
    <span aria-hidden className={cx('inline-grid place-items-center shrink-0 font-semibold tnum leading-none', active ? 'bg-ink text-bg' : 'bg-surface-3 text-ink-2', className)}
      style={{ width: size, height: size * 1.08, fontSize: Math.max(12, Math.round(size * 0.44)), clipPath: 'polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%)', paddingBottom: size * 0.2 }}>
      {children}
    </span>
  )
}

/** A short run of baseball seam stitching (V-shaped threads across a faint seam), the accent on page-title rules. */
export function Stitches({ width = 56, className }: { width?: number; className?: string }) {
  const h = 9
  const n = Math.max(3, Math.round(width / 9))
  const step = (width - 8) / (n - 1)
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} aria-hidden className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M1 ${h / 2}H${width - 1}`} stroke="currentColor" strokeWidth="1" opacity="0.28" />
      {Array.from({ length: n }, (_, i) => { const x = 4 + i * step; return <path key={i} d={`M${x - 2.4} 1.2 L${x} ${h - 1.4} L${x + 2.4} 1.2`} stroke="var(--accent)" strokeWidth="1.3" /> })}
    </svg>
  )
}
