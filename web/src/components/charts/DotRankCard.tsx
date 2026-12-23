import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'

export interface DotRow { name: string; value: number; /** right-hand small figure (打席, 局數…) */ n?: string; /** drawn in the cool colour (below the line worth worrying about) */ low?: boolean }

/**
 * 每個人一個點，全放在同一把尺上，全隊平均畫成一條虛線 (數據呈現改版 A): one row a player, the dot where his number
 * sits between `lo` and `hi`, the team's own number a dashed line down the rows. A click on a row opens the player.
 */
export function DotRankCard({ title, subtitle, rows, avg, avgLabel, lo, hi, ticks, format, valueHeader, nHeader, onPick, id, className, emptyText = '還沒有資料', lowNote }: {
  title: string; subtitle?: string; rows: DotRow[]; avg: number | null; avgLabel: string; lo: number; hi: number; ticks: number[]; format: (v: number) => string
  valueHeader: string; nHeader: string; onPick?: (name: string) => void; id?: string; className?: string; emptyText?: string; lowNote?: string
}) {
  const at = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`
  // how much of the scale lies between a figure and the team's label (on a phone the whole scale is about 106 px)
  const gap = (v: number) => (avg === null ? 1 : Math.abs(v - avg) / (hi - lo))
  return (
    <Card id={id} title={title} subtitle={subtitle} className={className}>
      {rows.length === 0 ? <EmptyState title={emptyText} /> : (
        <div className="figure-body" role="group" aria-label={title}>
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_3.5rem_3rem] gap-x-3 text-[11px] text-muted pb-1">
            <span aria-hidden />
            <span className="relative h-4" aria-hidden>
              {ticks.filter((v) => gap(v) > 0.12).map((v, i, all) => <span key={v} className={cx('absolute -translate-x-1/2', (gap(v) < 0.4 || (i > 0 && i < all.length - 1)) && 'max-sm:hidden')} style={{ left: at(v) }}>{format(v)}</span>)}
              {avg !== null && <span className="absolute -translate-x-1/2 text-accent-text font-semibold whitespace-nowrap bg-surface px-1" style={{ left: at(avg) }}>{avgLabel}</span>}
            </span>
            <span className="text-right">{valueHeader}</span><span className="text-right">{nHeader}</span>
          </div>
          {rows.map((r) => {
            const Tag = onPick ? 'button' : 'div'
            return (
              <Tag key={r.name} role={onPick ? undefined : 'img'} {...(onPick ? { type: 'button' as const, onClick: () => onPick(r.name) } : {})} aria-label={`${r.name}：${format(r.value)}${r.n ? `，${r.n}` : ''}`}
                className={cx('w-full grid grid-cols-[4.5rem_minmax(0,1fr)_3.5rem_3rem] gap-x-3 items-center h-9 border-t border-border text-[14px] text-left bg-transparent', onPick && 'cursor-pointer hover:bg-surface-2')}>
                <span className="truncate text-ink" >{r.name}</span>
                <span className="relative h-9" aria-hidden>
                  <i className="absolute left-0 right-0 top-[17px] h-[2px] bg-surface-2" />
                  {avg !== null && <i className="absolute inset-y-0 border-l-2 border-dashed" style={{ left: at(avg), borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--surface))' }} />}
                  <b className="absolute top-[11px] size-[14px] rounded-full -translate-x-1/2" style={{ left: at(r.value), background: r.low ? 'var(--series-7)' : 'var(--accent)', boxShadow: '0 0 0 2px var(--surface)' }} />
                </span>
                <span className={cx('text-right', r.low ? 'text-[var(--series-7)] font-semibold' : 'font-semibold')}>{format(r.value)}</span>
                <span className="text-right text-ink-2">{r.n ?? ''}</span>
              </Tag>
            )
          })}
          {lowNote && <p className="text-[12px] text-muted mt-2 mb-0">{lowNote}</p>}
        </div>
      )}
    </Card>
  )
}
