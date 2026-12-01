import { Card } from '../ui/Card'
import { cx } from '../../lib/format'

export interface RankMetric {
  key: string; title: string; /** lower is better (三振率, 被打擊率…): said on the card; the rows come sorted already */ low?: boolean
  avg: number | null; /** the full width of a bar */ max: number; format: (v: number) => string
  rows: Array<{ name: string; value: number }>
}

/** 小排行: one small card per number, its top rows as bars on one scale, the team's number a dashed line (數據呈現改版 B). */
export function RankGrid({ metrics, onPick, className }: { metrics: RankMetric[]; onPick?: (name: string) => void; className?: string }) {
  const shown = metrics.filter((m) => m.rows.length > 0)
  if (shown.length === 0) return null
  return (
    <div className={cx('grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-5', className)}>
      {shown.map((m) => (
        <Card key={m.key} title={m.title} subtitle={`${m.low ? '越低越好；' : ''}第一名上色，虛線是全隊${m.avg === null ? '' : ` ${m.format(m.avg)}`}`}>
          <div className="figure relative" role="group" aria-label={m.title}>
            {m.avg !== null && <i aria-hidden className="absolute top-0 bottom-0 border-l-2 border-dashed pointer-events-none" style={{ left: `calc(4rem + 0.625rem + (100% - 4rem - 3.25rem - 1.25rem) * ${Math.min(1, m.avg / m.max)})`, borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--surface))' }} />}
            {m.rows.map((r, i) => {
              const Tag = onPick ? 'button' : 'div'
              return (
                <Tag key={r.name} role={onPick ? undefined : 'img'} {...(onPick ? { type: 'button' as const, onClick: () => onPick(r.name) } : {})} aria-label={`${r.name}：${m.format(r.value)}`}
                  className={cx('w-full grid grid-cols-[4rem_minmax(0,1fr)_3.25rem] gap-x-2.5 items-center h-8 text-[13px] text-left bg-transparent rounded-md', onPick && 'cursor-pointer hover:bg-surface-2')}>
                  <span className={cx('truncate', i === 0 ? 'text-ink font-semibold' : 'text-ink-2')} style={{ fontFamily: 'var(--font-sans)' }}>{r.name}</span>
                  <span className="relative h-3.5" aria-hidden><span className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${Math.max(2, Math.min(100, (r.value / m.max) * 100))}%`, background: i === 0 ? 'var(--accent)' : 'var(--series-2)' }} /></span>
                  <span className={cx('text-right', i === 0 && 'font-bold')}>{m.format(r.value)}</span>
                </Tag>
              )
            })}
          </div>
        </Card>
      ))}
    </div>
  )
}
