/**
 * 連續變形 (2026-12-17, the user: 「做玻璃統一和動態」): a page change through the browser's View Transitions, so an
 * element with the same `view-transition-name` on both pages (球員快看's name and number → the 球員 card's) moves and
 * resizes into its new place instead of blinking. Browsers without it, and readers who asked for less motion, get the
 * plain change. While one runs the arriving page skips its own entrances (`viewTransitionActive`: PageTransition and the photo
 * card): an ancestor still fading in when the browser hands the element back would make it dim and return.
 */
import { flushSync } from 'react-dom'

let active = false
/** read by a component as it mounts: is it arriving inside a view transition? */
export const viewTransitionActive = () => active

type Starter = (update: () => void | Promise<void>) => { finished: Promise<void>; ready?: Promise<void>; updateCallbackDone?: Promise<void> }

/**
 * Runs `update` (a navigation) inside a view transition. `ready`: when the new page is really on the screen (a lazy
 * page shows its placeholder first) — waited for up to `wait` ms before the browser takes the new picture.
 */
export function withViewTransition(update: () => void, ready?: () => boolean, { wait = 700, from }: { wait?: number; /** what the reader leaves by: a tile that grows into the next page's opening (index.css [data-from='tile']) */ from?: 'tile' } = {}): void {
  const start = typeof document === 'undefined' ? undefined : (document as unknown as { startViewTransition?: Starter }).startViewTransition
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!start || reduced) { update(); return }
  active = true
  const root = document.documentElement
  if (from) root.dataset.from = from
  const end = () => { active = false; delete root.dataset.from }
  try {
    const t = start.call(document, async () => {
      flushSync(update)
      if (!ready) return
      const until = performance.now() + wait
      // (a timer, not an animation frame: the browser holds its frames back until this returns)
      while (!ready() && performance.now() < until) await new Promise((r) => setTimeout(r, 16))
    })
    t.finished.then(end, end)
    // a transition the browser gives up on (the tab went to the background…) is not an error of the page's
    t.ready?.catch(() => undefined); t.updateCallbackDone?.catch(() => undefined)
  } catch { end(); update() }
}
