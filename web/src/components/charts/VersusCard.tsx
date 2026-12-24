import { Card } from '../ui/Card'

export interface VersusRow { label: string; us: number | null; opp: number | null; format: (v: number) => string }

const FIGURE = 'figure font-bold text-[28px] leading-none'
const BAR = 'flex min-w-0 [&>i]:block [&>i]:h-2.5 @lg:[&>i]:h-[18px]'

/**
 * 我隊和對手 (2026-12-24, the art direction): the same number for both sides, ours on the left in our colour, theirs on the right in the
 * opponents' grey; the two bars run out from the middle on one scale, the longer one being the larger number. A narrow card (a phone,
 * two cards side by side on an iPad) puts the figures over the bars.
 */
export function VersusCard({ title = '我隊和對手', subtitle, rows, usName = '我隊', oppName = '對手', id, className }: { title?: string; subtitle?: string; rows: VersusRow[]; usName?: string; oppName?: string; id?: string; className?: string }) {
  const shown = rows.filter((r) => r.us !== null && r.opp !== null)
  if (shown.length === 0) return null
  return (
    <Card id={id} title={title} subtitle={subtitle} className={className} bodyClassName="@container">
      <div aria-hidden className="flex justify-between gap-4 font-bold text-[14px] leading-[1.4] mb-1.5"><span>{usName}</span><span className="text-ink-2 truncate">{oppName}</span></div>
      <div role="list" aria-label={title}>
        {shown.map((r) => {
          const us = r.us as number, opp = r.opp as number, max = Math.max(us, opp, 1e-9)
          return (
            <div key={r.label} role="listitem" aria-label={`${r.label}：${usName} ${r.format(us)}，${oppName} ${r.format(opp)}`}
              className="grid items-center border-t border-border-strong gap-x-1 gap-y-[5px] pt-2 pb-[11px] grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,1fr)] [grid-template-areas:'a_l_l_b'_'c_c_d_d'] @lg:h-14 @lg:py-0 @lg:gap-x-2 @lg:grid-cols-[70px_minmax(0,1fr)_62px_minmax(0,1fr)_70px] @lg:[grid-template-areas:'a_c_l_d_b']">
              <span className={`[grid-area:a] ${FIGURE}`}>{r.format(us)}</span>
              <span className="[grid-area:l] text-center font-medium text-[14px] leading-[1.4] whitespace-nowrap">{r.label}</span>
              <span className={`[grid-area:b] text-right text-ink-2 ${FIGURE}`}>{r.format(opp)}</span>
              <span className={`[grid-area:c] justify-end ${BAR}`}><i data-bar="us" style={{ width: `${((us / max) * 100).toFixed(1)}%`, background: 'var(--ours)' }} /></span>
              <span className={`[grid-area:d] ${BAR}`}><i data-bar="opp" style={{ width: `${((opp / max) * 100).toFixed(1)}%`, background: 'var(--theirs-soft)' }} /></span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
