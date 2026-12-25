/**
 * 上下兩排不跟著跑 (2026-12-25, the user's screenshot of 即時比分 on an iPhone: the tabs stood in the middle of the page and moved as it
 * was scrolled, the top bar was gone). The tabs were 334 points too high, the height of the iPhone's keyboard: after the keyboard
 * closes iOS can go on believing it is up (WebKit 297779, 300523). The page is then moved about inside a window it takes for shorter,
 * and everything pinned to the window goes along. `visualViewport` tells: it stays shorter than the window with nobody typing, and
 * `offsetTop` is how far the pinned things are out of place.
 *
 * - `--shift` on <html> (with `data-shifted`) is that distance; index.css puts the bars, sheets and toasts back by it. 0 otherwise.
 * - as a field is left the page is moved by a point and back, which made iOS look again for whoever reported it;
 * - a link pressed while a field has the focus takes the focus off it first: the field going away with its page while the keyboard is
 *   still up is one way into this.
 */
const TYPED = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]):not([type=file]):not([type=color]), textarea, [contenteditable="true"]'
const typing = () => { const e = document.activeElement; return e instanceof HTMLElement && e.matches(TYPED) }

/** How far the pinned things are out of place: 0 while somebody types, with the page zoomed in, and wherever the window is whole. */
export function shiftOf(vv: { height: number; offsetTop: number; scale: number }, windowHeight: number, busy: boolean): number {
  if (busy || Math.abs(vv.scale - 1) > 0.01 || windowHeight - vv.height < 8 || vv.offsetTop < 1) return 0
  return Math.round(vv.offsetTop)
}

export function keepBarsSteady(): () => void {
  const vv = window.visualViewport
  if (!vv || !window.matchMedia?.('(pointer: coarse)').matches) return () => undefined
  const root = document.documentElement, off: Array<() => void> = []
  const on = (t: EventTarget, name: string, f: (e: Event) => void, o?: AddEventListenerOptions) => { t.addEventListener(name, f, o); off.push(() => t.removeEventListener(name, f, o)) }
  let frame = 0, now = 0, later = 0
  const read = () => {
    frame = 0
    const next = shiftOf(vv, window.innerHeight, typing())
    if (next === now) return
    now = next
    if (next) { root.style.setProperty('--shift', `${next}px`); root.dataset.shifted = '' } else { root.style.removeProperty('--shift'); delete root.dataset.shifted }
  }
  const look = () => { if (!frame) frame = requestAnimationFrame(read) }
  for (const name of ['scroll', 'resize']) on(vv, name, look)
  on(window, 'scroll', look, { passive: true })
  on(document, 'visibilitychange', look)
  on(document, 'focusin', look)
  on(document, 'focusout', () => {
    look()
    // (the keyboard takes about a quarter of a second to go)
    window.clearTimeout(later)
    later = window.setTimeout(() => {
      if (!typing() && Math.abs(vv.scale - 1) < 0.01 && window.innerHeight - vv.height >= 8) { for (const top of [1, -1]) window.scrollBy({ top, behavior: 'instant' }) }
      look()
    }, 400)
  })
  on(document, 'click', (e) => {
    if (typing() && e.target instanceof Element && e.target.closest('a[href]') && !e.target.closest(TYPED)) (document.activeElement as HTMLElement).blur()
  }, { capture: true })
  look()
  return () => { off.forEach((f) => f()); cancelAnimationFrame(frame); window.clearTimeout(later); root.style.removeProperty('--shift'); delete root.dataset.shifted }
}
