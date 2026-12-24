import { memo, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { monthDay, needsYear, weekday } from '../../lib/dates'
import { cx } from '../../lib/format'

/** One seam as a path: the thread is a circle far larger than the band, its stitches in pairs across it. */
function stitches(w: number, h: number, cx0: number, cy: number, r: number, gap: number): string {
  const out: string[] = [], f = (v: number) => v.toFixed(1)
  for (let i = 0; i < (2 * Math.PI * r) / gap; i++) {
    const a = (i * gap) / r, c = Math.cos(a), s = Math.sin(a), x = cx0 + r * c, y = cy + r * s
    if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue
    for (const k of [1, -1]) out.push(`M${f(x + k * c * 3)} ${f(y + k * s * 3)}L${f(x + k * c * 15 + s * 9)} ${f(y + k * s * 15 - c * 9)}`)
  }
  return out.join('')
}

/**
 * A ball's two seams, very large and very faint, behind a dark opening that has no photo of its own: they curve round the column
 * in its middle. `w` × `h` is the drawing's size in px (it is centred, never scaled), `half` how far each seam is from the centre.
 */
export const Seams = memo(function Seams({ w = 1192, h = 300, half = 185, r = 760, gap = 19, opacity = 0.24, className }: { w?: number; h?: number; half?: number; r?: number; gap?: number; opacity?: number; className?: string }) {
  const at = [w / 2 - half - r, w / 2 + half + r]
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} width={w} height={h} fill="none" stroke={`color-mix(in srgb, var(--board-ink) ${Math.round(opacity * 100)}%, transparent)`} strokeLinecap="round" className={cx('pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-none', className)}>
      {at.map((x) => <g key={x}><circle cx={x} cy={h / 2} r={r} strokeWidth="1.4" /><path d={stitches(w, h, x, h / 2, r, gap)} strokeWidth="1.8" /></g>)}
    </svg>
  )
})

/**
 * The opening of a page (2026-12-24, the art direction: 每頁只有一個最大的數字): a dark band from edge to edge under the top bar, with
 * the page's leading figure in it. The page's name is in the top bar; here it is the h1 a screen reader hears. The container is
 * named `lead`, so what stands in it is laid out by the band's own width (@2xl/lead: an iPad, @5xl/lead: a desktop).
 */
export function Lead({ title, art, className, bodyClassName, children }: { title: string; art?: ReactNode; className?: string; bodyClassName?: string; children: ReactNode }) {
  return (
    <header data-board className={cx('lead @container/lead', className)}>
      {art}
      <h1 className="sr-only">{title}</h1>
      <div className={cx('lead-in', bodyClassName)}>{children}</div>
    </header>
  )
}

export type LeadBand = 'phone' | 'pad' | 'desk'
/** Which of its three layouts the opening wears, for what takes numbers and not classes (Portrait): the widths are those of
 *  @2xl/lead and @5xl/lead. `ref` is a box as wide as the opening; `again` changes when a box that was not drawn has come. */
export function useLeadBand(ref: RefObject<HTMLElement | null>, again?: unknown): LeadBand {
  const [band, setBand] = useState<LeadBand>('phone')
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setBand(el.clientWidth >= 1024 ? 'desk' : el.clientWidth >= 672 ? 'pad' : 'phone')
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, again])
  return band
}

/** A day as the page's one large figure (賽前近況's game, 相簿's newest album): 「12/25」, the weekday and the time at its side (and the year
 *  of one that is not the nearest day of that name). */
export function DayFigure({ date, time, className }: { date: string; time?: string; className?: string }) {
  return (
    <time dateTime={time ? `${date.slice(0, 10)}T${time}` : date.slice(0, 10)} className={cx('flex items-end gap-x-2.5 @5xl/lead:gap-x-4', className)}>
      {/* (a figure's own side bearing taken back, so it stands under the words) */}
      <span className="figure proportional-nums font-bold text-[88px] @5xl/lead:text-[136px] leading-[0.86] tracking-[-0.02em]" style={{ marginLeft: monthDay(date).startsWith('1') ? '-0.05em' : '-0.03em' }}>{monthDay(date)}</span>
      <span className="flex flex-col leading-none pb-[2px] @5xl/lead:pb-[5px]">
        {needsYear(date) && <span className="figure proportional-nums font-semibold text-[17px] @5xl/lead:text-[20px] leading-[1.3] text-[var(--board-soft)]">{date.slice(0, 4)}</span>}
        <span className="font-display font-bold text-[20px] @5xl/lead:text-[28px] leading-[1.3]"><span className="sr-only">星期</span>{weekday(date)}</span>
        {time && <span className="figure proportional-nums font-bold text-[28px] @5xl/lead:text-[40px] leading-none">{time}</span>}
      </span>
    </time>
  )
}

/** What there is to press on the dark ground: `quiet` the second one beside it. `to`: a page of the site; `href`: one outside it. */
export function LeadButton({ to, href, onClick, icon, quiet, title, className, children }: { to?: string; href?: string; onClick?: () => void; icon?: ReactNode; quiet?: boolean; title?: string; className?: string; children: ReactNode }) {
  const cls = cx('h-11 px-4 inline-flex items-center justify-center gap-1.5 rounded-[6px] text-[14px] font-bold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none [&_svg]:size-4 [&_svg]:shrink-0',
    quiet ? 'bg-[color-mix(in_srgb,var(--board-ink)_14%,var(--board))] text-[var(--board-ink)] hover:bg-[color-mix(in_srgb,var(--board-ink)_22%,var(--board))]' : 'bg-[var(--board-ink)] text-[var(--board)] hover:bg-[color-mix(in_srgb,var(--board-ink)_88%,var(--board))]', className)
  if (to) return <Link to={to} title={title} className={cls}>{icon}{children}</Link>
  if (href) return <a href={href} target="_blank" rel="noreferrer" title={title} className={cls}>{icon}{children}</a>
  return <button type="button" onClick={onClick} title={title} className={cls}>{icon}{children}</button>
}
