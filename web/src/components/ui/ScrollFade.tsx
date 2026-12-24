import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cx } from '../../lib/format'

/** Whether a sideways-scrolling box still has content past its right edge (follows scrolling and resizing). */
export function useMoreRight(ref: RefObject<HTMLElement | null>): boolean {
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
    check()
    el.addEventListener('scroll', check, { passive: true })
    // the table inside changes width with its columns (a tab of other columns, 精簡／完整)
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null
    ro?.observe(el)
    if (el.firstElementChild) ro?.observe(el.firstElementChild)
    return () => { el.removeEventListener('scroll', check); ro?.disconnect() }
  })
  return more
}

/**
 * The hint that a table goes on to the right: the surface colour fading in over its right edge, gone once the last
 * column is in view. Put it after the scrolling box, inside a `relative` parent.
 */
export function EdgeFade({ show, side = 'right', className }: { show: boolean; side?: 'left' | 'right'; className?: string }) {
  return <span aria-hidden data-edge-fade={show ? 'on' : 'off'} className={cx('print:hidden pointer-events-none absolute top-0 bottom-0 z-[3] w-10', side === 'right' ? 'right-0 bg-gradient-to-l' : 'left-0 bg-gradient-to-r', 'from-[var(--surface)] via-[color-mix(in_srgb,var(--surface)_70%,transparent)] to-transparent transition-opacity duration-[var(--dur-base)] motion-reduce:transition-none',
    show ? 'opacity-100' : 'opacity-0', className)} />
}

/** A box that scrolls sideways and says so (the fade on its right edge while there is more). `fromEnd`: a column a game,
 *  oldest first — it opens on the newest (its right end), until the reader scrolls it, and fades on the left as well. `newest` (a
 *  selector): it opens on the last of these instead, where the newest columns can be empty ones. */
export function ScrollX({ className, wrapClassName, fromEnd = false, newest, children }: { className?: string; wrapClassName?: string; fromEnd?: boolean; newest?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const more = useMoreRight(ref)
  const [before, setBefore] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!fromEnd || !el) return
    let touched = false
    const toEnd = () => {
      if (touched) return
      const last = newest ? [...el.querySelectorAll<HTMLElement>(newest)].pop() : undefined
      // (48: clear of the fade)
      el.scrollLeft = last ? last.getBoundingClientRect().right - el.getBoundingClientRect().left + el.scrollLeft - el.clientWidth + 48 : el.scrollWidth
    }
    const mark = () => setBefore(el.scrollLeft > 4)
    const mine = () => { touched = true }
    toEnd(); mark()
    el.addEventListener('scroll', mark, { passive: true })
    for (const e of ['pointerdown', 'wheel', 'touchstart', 'keydown']) el.addEventListener(e, mine, { passive: true })
    // (the box gets its width, or its columns, a moment later: a page still arriving, a filter changed)
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { toEnd(); mark() }) : null
    ro?.observe(el)
    if (el.firstElementChild) ro?.observe(el.firstElementChild)
    return () => { ro?.disconnect(); el.removeEventListener('scroll', mark); for (const e of ['pointerdown', 'wheel', 'touchstart', 'keydown']) el.removeEventListener(e, mine) }
  }, [fromEnd, newest])
  return (
    <div className={cx('relative min-w-0', wrapClassName)}>
      <div ref={ref} className={cx('overflow-x-auto', className)}>{children}</div>
      {fromEnd && <EdgeFade side="left" show={before} />}
      <EdgeFade show={more} />
    </div>
  )
}
