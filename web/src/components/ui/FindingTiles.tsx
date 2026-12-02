import type { Finding, Rail } from '../../data/findings'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { Badge } from './Badge'
import { cx } from '../../lib/format'

const at = (r: Rail, v: number) => `${Math.max(0, Math.min(100, ((v - r.lo) / (r.hi - r.lo)) * 100))}%`

/** the small ruler: the value a dot (the cool colour when it is the one to look at), the team's number a dashed tick, a second value a hollow dot */
function Ruler({ rail }: { rail: Rail }) {
  return (
    <span className="relative block h-[18px]" aria-hidden>
      <i className="absolute left-0 right-0 top-[8px] h-[3px] rounded-full bg-surface-2" />
      {rail.avg !== undefined && <u className="absolute top-[1px] h-[17px] border-l-2 border-dashed no-underline" style={{ left: at(rail, rail.avg), borderColor: 'color-mix(in srgb, var(--accent) 55%, var(--surface))' }} />}
      {rail.value2 !== undefined && <b className="absolute top-[4px] size-[10px] rounded-full -translate-x-1/2" style={{ left: at(rail, rail.value2), background: 'var(--surface)', boxShadow: '0 0 0 2px var(--series-7)' }} />}
      <b className="absolute top-[4px] size-[10px] rounded-full -translate-x-1/2" style={{ left: at(rail, rail.value), background: rail.cool ? 'var(--series-7)' : 'var(--accent)', boxShadow: '0 0 0 2px var(--surface)' }} />
    </span>
  )
}

const label = (f: Finding) => `${f.tag}：${f.name ? `${f.name} ` : ''}${f.figure}${f.unit ?? ''}，${f.facts.map((x) => x.t).join('')}`

/**
 * 重點數字: a row of cards, each the figure first (big), who or what it is, a ruler against the team's own number and one line of
 * facts — no sentences. A card with `to` jumps to the section below that shows it. Nothing to show → nothing drawn.
 */
export function FindingTiles({ title = '重點', items, id }: { title?: string; items: Finding[]; id?: string }) {
  const reduced = usePrefersReducedMotion()
  if (items.length === 0) return null
  const go = (to: string) => { const el = document.getElementById(to); if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }) }
  const linked = items.some((f) => f.to)
  return (
    <section id={id} aria-label={title} className={cx('flex flex-col gap-2.5 min-w-0', id && 'scroll-mt-28')}>
      <h2 className="text-[16px] text-ink leading-6 px-1 m-0">{title}{linked && <span className="text-[12px] text-muted font-normal ml-2">點一張卡，跳到下面那一區</span>}</h2>
      <div className="grid gap-3 md:gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(14.5rem, 1fr))' }}>
        {items.map((f) => {
          const body = (
            <>
              <span className="flex items-center justify-between gap-2"><Badge variant="accent">{f.tag}</Badge>{f.to && <span className="text-[12px] text-muted">看圖 ↓</span>}</span>
              {f.name && <span className="font-display text-[20px] text-ink leading-tight font-bold">{f.name}</span>}
              <span className="figure text-[32px] font-bold text-ink leading-none">{f.figure}{f.unit && <span className="text-[14px] font-medium text-ink-2 ml-1.5" style={{ fontFamily: 'var(--font-sans)' }}>{f.unit}</span>}</span>
              {f.rail && <Ruler rail={f.rail} />}
              <span className="text-[13px] text-ink-2 leading-snug">{f.facts.map((x, i) => (x.b ? <b key={i} className="figure text-ink">{x.t}</b> : <span key={i}>{x.t}</span>))}</span>
            </>
          )
          const cls = 'bg-surface rounded-[var(--radius)] shadow-[var(--shadow-card)] p-4 md:p-5 flex flex-col gap-2.5 text-left min-w-0 border-0'
          return f.to
            ? <button key={f.tag + (f.name ?? '')} type="button" onClick={() => go(f.to!)} aria-label={label(f)} className={cx(cls, 'cursor-pointer hover:bg-surface-2')}>{body}</button>
            : <div key={f.tag + (f.name ?? '')} role="group" aria-label={label(f)} className={cls}>{body}</div>
        })}
      </div>
    </section>
  )
}
