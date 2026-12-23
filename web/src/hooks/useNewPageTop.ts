import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/**
 * A link or a tab to another page opens it at its top (2026-12-22: from the second visit on, when the page's file is
 * already here, it opened as far down as the page before it — a player's page in the middle of his charts, no name in
 * sight). Back and forward keep the place the browser remembers, and a change of the address within a page (?peek=, a
 * filter, the next player) moves nothing. A link to a #section starts from the top too; the page then goes to it.
 */
export function useNewPageTop(): void {
  const { pathname } = useLocation()
  const type = useNavigationType()
  const last = useRef(pathname)
  useLayoutEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    if (type !== 'POP' && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, type])
}
