import { useEffect, useRef, type RefObject } from 'react'
import { EASE_CSS, SLOW } from '../lib/motion'

/** a touch that starts this close to the left edge opens the menu (AppShell), not this */
const EDGE = 28
const CLAIM = 12, STEP = 64

/** is `el` (or something between it and `stop`) a row that scrolls sideways? Then the swipe is its own. */
function inSidewaysScroller(el: Element | null, stop: Element): boolean {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) { const o = getComputedStyle(n).overflowX; if (o === 'auto' || o === 'scroll') return true }
  }
  return false
}

/**
 * 左右滑換一個 (2026-12-17, design C: the 球員 card on a phone). A sideways swipe on `ref` calls `onStep(1)` (to the
 * left: the next one) or `onStep(-1)`; the box follows the finger a little, then the new content comes in from that
 * side. A swipe that starts on a row that scrolls sideways, on a control that slides (range) or at the screen's left
 * edge is left alone; up-and-down stays the page's scroll. With motion reduced nothing moves, the step still happens.
 */
export function useSwipeStep(ref: RefObject<HTMLElement | null>, onStep: (dir: 1 | -1) => void, enabled = true) {
  const step = useRef(onStep)
  useEffect(() => { step.current = onStep })
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let start: { x: number; y: number } | null = null, claimed = false, dx = 0
    const reset = (animate: boolean) => {
      if (animate && !reduced()) { el.style.transition = 'transform var(--dur-base) var(--ease-out)'; window.setTimeout(() => { el.style.transition = '' }, 220) }
      el.style.transform = ''
    }
    const ts = (e: TouchEvent) => {
      const t = e.touches[0]
      claimed = false; dx = 0
      const target = e.target as Element | null
      start = e.touches.length === 1 && t.clientX > EDGE && !target?.closest('input, select, textarea, [role="slider"]') && !inSidewaysScroller(target, el) ? { x: t.clientX, y: t.clientY } : null
    }
    const tm = (e: TouchEvent) => {
      if (!start) return
      const t = e.touches[0]
      dx = t.clientX - start.x
      const dy = Math.abs(t.clientY - start.y)
      if (!claimed) {
        if (Math.abs(dx) < CLAIM && dy < CLAIM) return
        if (Math.abs(dx) > dy * 1.5) claimed = true
        else { start = null; return }
      }
      if (!reduced()) el.style.transform = `translateX(${dx * 0.35}px)`
    }
    const te = () => {
      if (!start || !claimed) { start = null; return }
      start = null
      if (Math.abs(dx) < STEP) { reset(true); return }
      const dir: 1 | -1 = dx < 0 ? 1 : -1
      reset(false)
      step.current(dir)
      if (!reduced()) el.animate?.([{ transform: `translateX(${dir * 36}px)`, opacity: 0.55 }, { transform: 'translateX(0)', opacity: 1 }], { duration: SLOW * 1000, easing: EASE_CSS })
    }
    const tc = () => { start = null; reset(true) }
    el.addEventListener('touchstart', ts, { passive: true }); el.addEventListener('touchmove', tm, { passive: true })
    el.addEventListener('touchend', te); el.addEventListener('touchcancel', tc)
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); el.removeEventListener('touchcancel', tc); el.style.transform = '' }
  }, [ref, enabled])
}
