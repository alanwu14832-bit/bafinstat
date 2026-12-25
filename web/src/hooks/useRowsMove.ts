import { useLayoutEffect, useRef, type RefObject } from 'react'
import { EASE_CSS, OPEN, SLOW } from '../lib/motion'

const MOVE = { duration: OPEN * 1000, easing: EASE_CSS }

/**
 * Rows that change places slide to the new ones, and their bars run to the new length (2026-12-24): after a filter or another order the
 * eye can follow who went up. What was not in the table before appears where it stands; nothing moves on the first draw or for a reader
 * who asked for less motion. What moves is each cell's content, not the row: Safari draws no moved table rows.
 */
export function useRowsMove(box: RefObject<HTMLElement | null>): void {
  const was = useRef<Map<string, Spot> | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const rows = rowsOf(el), now = spots(rows), before = was.current
    was.current = now
    if (!before?.size || typeof el.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const r of rows) {
      const a = before.get(r.dataset.rowKey!), b = now.get(r.dataset.rowKey!)!, parts = [...r.children].map((c) => (c.firstElementChild ?? c) as HTMLElement)
      if (!a) { for (const c of parts) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SLOW * 1000, easing: EASE_CSS }); continue }
      if (a.top !== b.top) for (const c of parts) {
        // (a word in a line cannot be moved: it is a box of its own while it travels)
        const inline = getComputedStyle(c).display === 'inline'
        if (inline) c.style.display = 'inline-block'
        const go = c.animate([{ transform: `translateY(${a.top - b.top}px)` }, { transform: 'none' }], MOVE)
        if (inline) go.onfinish = go.oncancel = () => { c.style.display = '' }
      }
      const bar = barOf(r)
      if (bar && a.bar !== b.bar) bar.animate([{ width: `${a.bar}px` }, { width: `${b.bar}px` }], MOVE)
    }
  })
  // the table in another width: the places to start from are the ones on the screen
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { if (was.current) was.current = spots(rowsOf(el)) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [box])
}

interface Spot { top: number; bar: number }
const rowsOf = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('tbody [data-row-key]')]
const barOf = (r: HTMLElement) => r.querySelector<HTMLElement>('[data-bar]')
/** where each row stands and how long its bar is to be (not how long it is just now: it may be running) */
const spots = (rows: HTMLElement[]) => new Map<string, Spot>(rows.map((r) => {
  const bar = barOf(r)
  return [r.dataset.rowKey!, { top: r.offsetTop, bar: bar ? ((bar.parentElement?.offsetWidth ?? 0) * (parseFloat(bar.style.width) || 0)) / 100 : 0 }]
}))
