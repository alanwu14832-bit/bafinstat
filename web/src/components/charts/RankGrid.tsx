import { Card } from '../ui/Card'
import { Fig, RefBar } from '../ui/FigureTable'
import { cx } from '../../lib/format'

export interface RankMetric {
  key: string; title: string; /** lower is better (三振率, 被打擊率…); the rows come sorted already */ low?: boolean
  avg: number | null; /** the full width of a bar */ max: number; format: (v: number) => string
  rows: Array<{ name: string; value: number }>
  /** how many more read the same as the last of the four */ more?: number
}

/**
 * 小排行: a few numbers, each with its best four as bars on one scale and the team's own number a dashed line (數據呈現改版 B). One card
 * holds them all since 2026-12-24; a bar is in our colour where he beats the team, pale where he does not.
 */
export function RankGrid({ title = '排行', subtitle, metrics, onPick, id, className }: { title?: string; subtitle?: string; metrics: RankMetric[]; onPick?: (name: string) => void; id?: string; className?: string }) {
  const shown = metrics.filter((m) => m.rows.length > 0)
  if (shown.length === 0) return null
  return (
    <Card id={id} title={title} subtitle={subtitle} className={className} bodyClassName="@container">
      <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-3 gap-x-10 gap-y-8">
        {shown.map((m) => (
          <section key={m.key} aria-label={m.title} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 pb-2"><h3 className="text-[20px] leading-tight text-ink">{m.title}</h3>
              {m.avg !== null && <span className="text-[14px] text-ink-2 whitespace-nowrap">全隊 <span className="figure">{m.format(m.avg)}</span></span>}</div>
            {m.rows.map((r, i) => {
              const Tag = onPick ? 'button' : 'div'
              return (
                <Tag key={r.name} role={onPick ? undefined : 'img'} {...(onPick ? { type: 'button' as const, onClick: () => onPick(r.name) } : {})} aria-label={`${r.name}：${m.format(r.value)}`}
                  className={cx('w-full grid grid-cols-[4.5rem_minmax(0,1fr)_3.25rem] gap-x-2.5 items-center text-left bg-transparent border-t border-border-strong', onPick && 'cursor-pointer hover:bg-surface-2')}>
                  <span className={cx('truncate font-display text-[17px]', i === 0 ? 'font-bold' : 'font-medium')}>{r.name}</span>
                  <RefBar value={Math.max(r.value, m.max * 0.015)} max={m.max} line={m.avg} low={m.low} />
                  <span className="text-right"><Fig lead={i === 0}>{m.format(r.value)}</Fig></span>
                </Tag>
              )
            })}
            {!!m.more && <p className="m-0 pt-1.5 text-[14px] leading-[1.45] text-ink-2 text-right">還有 {m.more} 人 <span className="figure">{m.format(m.rows[m.rows.length - 1].value)}</span></p>}
          </section>
        ))}
      </div>
    </Card>
  )
}
