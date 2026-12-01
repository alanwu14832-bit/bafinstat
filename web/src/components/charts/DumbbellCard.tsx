import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'

export interface DumbbellRow { name: string; a: number; b: number; n?: string }

/**
 * 防禦率和 FIP (數據呈現改版 A): one row a pitcher, ERA a filled dot and FIP a hollow one on the same scale, a line between;
 * the longer the line, the more of his runs came from the defence, the order of events or a small sample.
 */
export function DumbbellCard({ title, subtitle, rows, aLabel, bLabel, lo, hi, ticks, format, onPick, emptyText = '還沒有資料', id, className, foot }: {
  title: string; subtitle?: string; rows: DumbbellRow[]; aLabel: string; bLabel: string; lo: number; hi: number; ticks: number[]; format: (v: number) => string
  onPick?: (name: string) => void; emptyText?: string; id?: string; className?: string; foot?: string
}) {
  const at = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`
  return (
    <Card id={id} title={title} subtitle={subtitle} className={className}
      action={<span className="text-[12px] text-ink-2 inline-flex gap-3"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full inline-block" style={{ background: 'var(--accent)' }} />{aLabel}</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full inline-block" style={{ background: 'var(--surface)', boxShadow: 'inset 0 0 0 2px var(--series-7)' }} />{bLabel}</span></span>}>
      {rows.length === 0 ? <EmptyState title={emptyText} /> : (
        <div className="figure" role="group" aria-label={title}>
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_6.5rem] gap-x-3 text-[11px] text-muted pb-1" aria-hidden>
            <span /><span className="relative h-4">{ticks.map((v) => <span key={v} className="absolute -translate-x-1/2" style={{ left: at(v) }}>{format(v)}</span>)}</span><span />
          </div>
          {rows.map((r) => {
            const Tag = onPick ? 'button' : 'div'
            const lo2 = Math.min(r.a, r.b), hi2 = Math.max(r.a, r.b)
            return (
              <Tag key={r.name} role={onPick ? undefined : 'img'} {...(onPick ? { type: 'button' as const, onClick: () => onPick(r.name) } : {})} aria-label={`${r.name}：${aLabel} ${format(r.a)}，${bLabel} ${format(r.b)}${r.n ? `，${r.n}` : ''}`}
                className={cx('w-full grid grid-cols-[4.5rem_minmax(0,1fr)_6.5rem] gap-x-3 items-center h-10 border-t border-border text-[14px] text-left bg-transparent', onPick && 'cursor-pointer hover:bg-surface-2')}>
                <span className="truncate text-ink" style={{ fontFamily: 'var(--font-sans)' }}>{r.name}</span>
                <span className="relative h-10" aria-hidden>
                  <i className="absolute top-[19px] h-[2px] rounded-full" style={{ left: at(lo2), width: `calc(${at(hi2)} - ${at(lo2)})`, background: 'var(--series-2)' }} />
                  <b className="absolute top-[13px] size-[14px] rounded-full -translate-x-1/2" style={{ left: at(r.b), background: 'var(--surface)', boxShadow: '0 0 0 2px var(--series-7)' }} />
                  <b className="absolute top-[13px] size-[14px] rounded-full -translate-x-1/2" style={{ left: at(r.a), background: 'var(--accent)', boxShadow: '0 0 0 2px var(--surface)' }} />
                </span>
                <span className="text-right"><b>{format(r.a)}</b> <span className="text-muted">／{format(r.b)}</span></span>
              </Tag>
            )
          })}
          {foot && <p className="text-[13px] text-ink-2 mt-3 mb-0">{foot}</p>}
        </div>
      )}
    </Card>
  )
}
