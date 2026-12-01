import { Badge } from './Badge'
import { Card } from './Card'
import type { Insight } from '../../data/insights'

/** 重點: the few sentences the numbers below carry, each under a tag; the part worth reading first in bold. Nothing to say → nothing drawn. */
export function InsightCard({ title = '重點', subtitle = '依下面的數字自動寫的幾句話；數字撐不起的就不寫。', items, id }: { title?: string; subtitle?: string; items: Insight[]; id?: string }) {
  if (items.length === 0) return null
  return (
    <Card id={id} title={title} subtitle={subtitle}>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3">
        {items.map((p) => (
          <li key={p.tag} className="flex gap-3 items-start">
            <Badge variant="accent" className="mt-0.5 shrink-0">{p.tag}</Badge>
            <p className="m-0 text-[15px] leading-relaxed text-ink flex flex-col gap-0.5">{p.lines.map((line, k) => <span key={k}>{line.map((x, i) => (x.b ? <b key={i}>{x.t}</b> : <span key={i}>{x.t}</span>))}</span>)}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}
