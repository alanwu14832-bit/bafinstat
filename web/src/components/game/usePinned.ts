import { useLayoutEffect, type RefObject } from 'react'

/**
 * `--game-pin` on `scope`: where the game page's pinned header ends (2026-12-22), so a jump to an inning or to the photo
 * card stops under it instead of behind it. Its height changes with the width, the 待核對 button and 修改資料; on a
 * screen too short to pin it, only the top bar counts. PlayByPlay, Broadcast and Card read it as their scroll margin; on
 * the full page the page's own scroll padding (index.css --bars-top) is already part of the way.
 */
export function usePinned(bar: RefObject<HTMLElement | null>, scope: RefObject<HTMLElement | null>, page: boolean, layout: unknown) {
  useLayoutEffect(() => {
    const el = bar.current, to = scope.current
    if (!to) return
    const measure = () => {
      // (修改資料 has no chips: the bar over the page is all there is)
      const css = el && getComputedStyle(el)
      const end = (css ? parseFloat(css.top) || 0 : 56) + (el && css?.position === 'sticky' ? el.offsetHeight : 0) + 8
      const given = page ? parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0 : 0
      to.style.setProperty('--game-pin', `${Math.round(end - given)}px`)
    }
    measure()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    if (el) ro?.observe(el)
    window.addEventListener('resize', measure)
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure) }
  }, [bar, scope, page, layout])
}
