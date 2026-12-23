import type { Finding, Rail } from '../../data/findings'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'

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
export function FindingTiles({ title = '重點', items, id, note }: { title?: string; items: Finding[]; id?: string; /** a short line beside the title (the game page's 待核對) */ note?: ReactNode }) {
  const reduced = usePrefersReducedMotion()
  if (items.length === 0) return null
  const go = (to: string) => { const el = document.getElementById(to); if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }) }
  return (
    <section id={id} aria-label={title} className={cx('flex flex-col gap-2.5 min-w-0', id && 'scroll-mt-28')}>
      <div className="flex items-baseline justify-between gap-3 px-1 flex-wrap"><h2 className="text-[16px] text-ink leading-6 m-0">{title}</h2>{note}</div>
      {/* (a phone: two a row, the last of an odd number across both — one a row, a game's four took most of a screen, half of it blank) */}
      <div className="grid gap-2.5 sm:gap-3 md:gap-4 grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(14.5rem,1fr))] max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
        {items.map((f) => {
          const body = (
            <>
              <span className="flex items-center justify-between gap-2"><span className="text-[12px] font-medium text-accent-text">{f.tag}</span>{(f.to || f.onPick || f.href) && <span className="text-[12px] text-muted"><span className="max-sm:hidden">{f.hint ?? '看圖 ↓'}</span><span aria-hidden className="sm:hidden">{f.to && !f.onPick && !f.href ? '↓' : '›'}</span></span>}</span>
              {f.name && <span className="font-display text-[18px] sm:text-[20px] text-ink leading-tight font-bold">{f.name}</span>}
              <span className="figure-body text-[26px] sm:text-[32px] font-bold text-ink leading-none">{f.figure}{f.unit && <span className="text-[14px] font-medium text-ink-2 ml-1.5" >{f.unit}</span>}</span>
              {f.rail && <Ruler rail={f.rail} />}
              <span className="text-[13px] text-ink-2 leading-snug">{f.facts.map((x, i) => (x.b ? <b key={i} className="figure-body text-ink">{x.t}</b> : <span key={i}>{x.t}</span>))}</span>
            </>
          )
          const cls = 'bg-surface rounded-[var(--radius)] shadow-[var(--shadow-card)] p-3.5 sm:p-4 md:p-5 flex flex-col gap-2 sm:gap-2.5 text-left min-w-0 border-0'
          const key = f.tag + (f.name ?? '')
          if (f.href) return <Link key={key} to={f.href} aria-label={`${label(f)}，${f.hint ?? '看詳細'}`} className={cx(cls, 'no-underline hover:bg-surface-2')}>{body}</Link>
          return f.to || f.onPick
            ? <button key={key} type="button" onClick={() => (f.onPick ? f.onPick() : go(f.to!))} aria-label={f.hint ? `${label(f)}，${f.hint}` : label(f)} className={cx(cls, 'cursor-pointer hover:bg-surface-2')}>{body}</button>
            : <div key={key} role="group" aria-label={label(f)} className={cls}>{body}</div>
        })}
      </div>
    </section>
  )
}
