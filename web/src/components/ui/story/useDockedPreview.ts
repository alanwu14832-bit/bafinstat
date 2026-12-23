import { useEffect, type RefObject } from 'react'

/** how much of the sheet the small preview may take, at most (px, and as a share of the sheet) */
const DOCK_PX = 216
const DOCK_SHARE = 0.32

const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p
  return null
}

/**
 * The 限動 editor on a phone (2026-12-22): the panels are longer than the screen, so a slider was moved with the picture
 * two screens away. The preview now stays: `box` (the preview's own block) sticks to the top of the sheet, and as the
 * panel is scrolled the picture shrinks toward the block's lower edge until only the small one is left — the block keeps
 * its height, so nothing under it jumps. Touches are read from the picture's own box, so it can be dragged at any size.
 * `foot`: the row of buttons that stays at the bottom.
 */
export function useDockedPreview(box: RefObject<HTMLElement | null>, picture: HTMLElement | null, on: boolean, key: unknown, foot?: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = box.current, scroller = el && scrollerOf(el)
    if (!on || !el || !picture || !scroller) return
    const phone = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 639px)') : null
    const clear = () => { el.style.top = ''; picture.style.transform = ''; delete el.dataset.docked; scroller.style.scrollPaddingTop = ''; scroller.style.scrollPaddingBottom = '' }
    const fit = () => {
      if (!phone?.matches) { clear(); return }
      const full = el.offsetHeight, own = picture.offsetHeight
      const small = Math.min(DOCK_PX, scroller.clientHeight * DOCK_SHARE, full)
      el.style.top = `${Math.round(small - full)}px`
      // a control reached with the keyboard is brought to the open part, between the small picture and the row of buttons
      scroller.style.scrollPaddingTop = `${Math.round(small) + 8}px`
      scroller.style.scrollPaddingBottom = `${foot?.current?.offsetHeight ? foot.current.offsetHeight + 8 : 8}px`
      // how far the block has been pushed over the top edge (its natural place is the top of the block it sits in)
      const over = Math.min(Math.max(0, scroller.getBoundingClientRect().top - (el.parentElement ?? el).getBoundingClientRect().top), full - small)
      const below = full - (picture.offsetTop + own)   // what stands under the picture inside the block
      picture.style.transform = over > 0 ? `scale(${Math.min(1, Math.max(0.2, (full - over - below - 8) / own))})` : ''
      if (over > 24) el.dataset.docked = ''; else delete el.dataset.docked
    }
    fit()
    scroller.addEventListener('scroll', fit, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(el); ro?.observe(scroller)
    phone?.addEventListener?.('change', fit)
    return () => { scroller.removeEventListener('scroll', fit); ro?.disconnect(); phone?.removeEventListener?.('change', fit); clear() }
  }, [box, picture, on, key, foot])
}
