import { memo, type ReactNode } from 'react'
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
