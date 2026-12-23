import { Card } from '../ui/Card'
import type { ReachSummary } from '../../data/reach'

/**
 * 「209 個打席」 (打擊, 2026-12-24): what every plate appearance of ours came to, as one bar — our own hits in our colour, the walks in
 * the page's ink, what the other side's errors gave us in their grey, the outs left white. A part too thin for its own words is
 * drawn as wide as they are, so the figures never run into each other.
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
      <div role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join('、')} className="flex gap-0.5 md:gap-[3px]">
        {parts.map((p, i) => (
          <div key={p.key} data-part={p.key} className="min-w-max" style={{ flex: `${p.n} 1 0` }}>
            <div className="figure h-12 md:h-16 px-[5px] md:px-3 flex items-center font-bold text-[20px] md:text-[40px]" style={p.style}>{p.n}</div>
            {/* (on a phone the last part's words end where the bar does) */}
            <div className={`mt-1.5 md:mt-2 pr-2 text-[14px] leading-snug whitespace-nowrap ${i === parts.length - 1 && i > 1 ? 'max-md:text-right max-md:pr-0' : ''}`}>{p.label}</div>
          </div>
        ))}
      </div>
    </Card>
  )
}
