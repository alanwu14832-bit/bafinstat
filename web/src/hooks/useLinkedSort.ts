import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'

/** how long after a link the page may still change height under it (its filters arriving): the #section is found again */
const SETTLE_MS = 1500

/**
 * Reads ?view=&sort=&dir= so a link such as /batting?view=advanced&sort=rispAvg opens that tab already sorted
 * by that column (stat tiles link here). The tab lives in the URL, so a tile on the same page can switch it
 * too. A #hash scrolls that section into view. Unknown views fall back; the caller checks the sort key.
 */
export function useLinkedSort<V extends string>(views: readonly V[], fallback: V) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const type = useNavigationType()
  const q = params.get('view') as V | null
  const view = q && views.includes(q) ? q : fallback
  const sortKey = params.get('sort')
  const dir: 'asc' | 'desc' = params.get('dir') === 'asc' ? 'asc' : 'desc'

  // Picking a tab drops the linked sort: that tab opens on its own default column.
  const setView = (v: V) => setParams((p) => {
    const next = new URLSearchParams(p)
    next.delete('sort'); next.delete('dir')
    if (v === fallback) next.delete('view'); else next.set('view', v)
    return next
  }, { replace: true })

  // Which link the page answers to. Every click on a tile is a new navigation, so the table re-sorts and the section is
  // found again even when the address is unchanged. The page's own changes to its address are not a link — 球員快看 opening,
  // stepping or closing (?peek=, an entry of its own, the back button included), a filter written in —: the table keeps the
  // order the reader gave it and the page stays where it is (2026-12-22).
  const peek = params.get('peek')
  const link = useRef({ key: location.key, search: location.search, peek, link: location.key, at: performance.now(), peeked: false })
  if (link.current.key !== location.key) {
    // (a tile tapped beside an open summary has no ?peek= either: a new entry is a link, closing the summary never makes one)
    const was = link.current, peeked = was.peek !== peek && !(type === 'PUSH' && !peek)
    const asked = !peeked && (type === 'PUSH' || location.search === was.search)
    link.current = { key: location.key, search: location.search, peek, link: asked ? location.key : was.link, at: asked ? performance.now() : was.at, peeked }
  }

  useEffect(() => {
    if (!location.hash || link.current.peeked || performance.now() - link.current.at > SETTLE_MS) return
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }))
  }, [location.key, location.hash])

  const tableKey = `${view}-${sortKey ? `${sortKey}-${dir}-${link.current.link}` : ''}`
  return { view, setView, sortKey, dir, tableKey }
}
