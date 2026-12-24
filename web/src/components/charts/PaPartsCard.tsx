import { Card } from '../ui/Card'
import type { ReachSummary } from '../../data/reach'

/**
 * 「209 個打席」 (打擊, 2026-12-24): what every plate appearance of ours came to, as one bar — our own hits in our colour, the walks in
 * the page's ink, what the other side's errors gave us in their grey, the outs left white. The lengths are what it says, so only a
 * part's figure may hold it open, never its words (2026-12-24: nine errors were drawn longer than 62 hits on a phone): those stand in
 * a row of their own, on a phone each with a square of its colour.
 */
export function PaPartsCard({ data, id, className }: { data: ReachSummary; id?: string; className?: string }) {
  const parts = [
    { key: 'hits', label: '安打', n: data.hits, style: { background: 'var(--ours)', color: 'var(--ours-ink)' } },
    { key: 'walks', label: '保送、觸身', n: data.walks, style: { background: 'var(--ink)', color: 'var(--surface)' } },
    { key: 'roe', label: '對手失誤', n: data.roe, style: { background: 'var(--theirs-soft)', color: 'var(--ink)' } },
    { key: 'outs', label: '出局、野選', n: Math.max(0, data.pa - data.times), style: { background: 'var(--surface)', color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px var(--series-2)' } },
  ].filter((p) => p.n > 0)
  if (!data.pa) return null
  return (
    <Card id={id} title={<><span className="figure mr-[0.18em]">{data.pa}</span>個打席</>} className={className}>
      <div role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join('、')}>
        <div className="flex gap-0.5 md:gap-[3px]">
          {/* (the room beside a figure is the figure's: on the piece itself it lengthened every one by as much) */}
          {parts.map((p) => <div key={p.key} data-part={p.key} className="min-w-max figure h-12 md:h-16 flex items-center font-bold text-[20px] md:text-[40px]" style={{ flex: `${p.n} 1 0`, ...p.style }}><span className="px-[3px] md:px-3">{p.n}</span></div>)}
        </div>
        <div className="mt-2 flex max-md:flex-wrap gap-x-3.5 gap-y-1 md:gap-x-[3px] text-[14px] leading-snug">
          {parts.map((p) => (
            <span key={p.key} className="flex items-center gap-1.5 min-w-max whitespace-nowrap max-md:flex-none!" style={{ flex: `${p.n} 1 0` }}>
              <span aria-hidden className="md:hidden size-2.5 shrink-0" style={p.style} /><span className="md:pr-2">{p.label}</span>
            </span>
          ))}
        </div>
      </div>
    </Card>
  )
}
