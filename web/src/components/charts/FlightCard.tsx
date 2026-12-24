import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'

export interface FlightRow { key: string; label: string; balls: number; hits: number }

/** 擊球型態 (2026-12-24): how the ball left the bat, each kind's balls as a bar with the hits among them filled in; under it what
 *  the hits were worth. */
export function FlightCard({ rows, extra, title = '擊球型態', subtitle, id, className }: { rows: FlightRow[]; extra?: Array<{ label: string; n: number }>; title?: string; subtitle?: string; id?: string; className?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.balls)), any = rows.some((r) => r.balls > 0)
  return (
    <Card id={id} title={title} subtitle={subtitle} className={className} bodyClassName="flex flex-col">
      {!any ? <EmptyState title="還沒有記到擊球軌跡" /> : (
        <ul>
          {rows.map((r) => (
            <li key={r.key} aria-label={`${r.label}：${r.hits} 安打／${r.balls} 球`} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] md:grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-3 h-16 md:h-[92px] border-t border-border-strong">
              <span className="font-display font-bold text-[17px] md:text-[20px]">{r.label}</span>
              <span aria-hidden className="relative block h-5 md:h-7" style={{ width: `${(r.balls / max) * 100}%`, background: 'var(--ours-pale)' }}>
                <span className="absolute inset-y-0 left-0" style={{ width: r.balls ? `${(r.hits / r.balls) * 100}%` : 0, background: 'var(--ours)' }} />
              </span>
              <span aria-hidden className="text-right whitespace-nowrap min-w-[7.25rem] md:min-w-[9.4rem]"><b className="figure text-[28px] md:text-[40px] leading-none">{r.hits}</b><span className="ml-1.5 text-[14px] text-ink-2">安打／{r.balls} 球</span></span>
            </li>
          ))}
        </ul>
      )}
      {extra && (
        <dl className="mt-auto pt-6 flex">
          {extra.map((x) => <div key={x.label} className="flex-1 min-w-0 flex flex-col-reverse justify-end"><dt className="text-[14px] text-ink-2 whitespace-nowrap">{x.label}</dt><dd className="figure m-0 font-bold leading-tight text-[28px] md:text-[40px]">{x.n}</dd></div>)}
        </dl>
      )}
    </Card>
  )
}
