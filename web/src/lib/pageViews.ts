/**
 * 每一頁的瀏覽次數 (2026-12-12, the maintainer's ask 「細到每一頁，走各站自己記」): each page opened adds one to that
 * page's count for the day in this site's own Supabase (`track_view`, supabase/migrations/2026-12-12_page_views.sql).
 * Only the page's address pattern is sent (`/games/:id`, never the game, the player or the query), never who opened it.
 * The maintainer's private console reads the totals with its own key.
 * Not recorded: a saved 網站版本 copy, the single-file build, tests, an automated browser, and a site without Supabase.
 * Before the migration has run the first call answers "no such function" and this tab stops trying.
 */
import { useEffect } from 'react'
import { ARCHIVE } from '../config/archive'
import { cloudConfigured, supabase } from '../data/supabase'
import { whenContentShown } from './contentShown'

/** The page's name as it is counted: the address without its query, lower case, an id segment as `:id`. */
export function viewKey(pathname: string): string | null {
  let p = (pathname || '/').split(/[?#]/)[0].toLowerCase()
  if (p.length > 1) p = p.replace(/\/+$/, '')
  const parts = p.split('/').filter(Boolean).map((seg, i, all) => {
    // a game, or any segment that looks like an id (a long one, or one carrying four digits in a row)
    if (i === 1 && all[0] === 'games') return ':id'
    if (seg.length > 24 || /\d{4}/.test(seg)) return ':id'
    return seg
  })
  const key = '/' + parts.join('/')
  return /^\/[a-z0-9/:_-]{0,48}$/.test(key) ? key : null
}

let off = false
let last = { key: '', at: 0 }

/** Whether this page may record anything at all (views, errors): not a saved copy, a test, the single-file build, an
 *  automated browser, or a site without Supabase. */
export function canRecord(): boolean {
  if (!cloudConfigured || ARCHIVE) return false
  if (import.meta.env.MODE === 'test' || import.meta.env.VITE_ROUTER === 'hash') return false
  if (typeof navigator !== 'undefined' && navigator.webdriver) return false
  return true
}
const enabled = () => !off && canRecord()

/** Count one view of this page (the same page again within 2 s — a redirect, a double effect — counts once). */
export function trackView(pathname: string, now = Date.now()) {
  if (!enabled()) return
  const key = viewKey(pathname)
  if (!key || (key === last.key && now - last.at < 2000)) return
  last = { key, at: now }
  void supabase().rpc('track_view', { p_path: key }).then(({ error }) => {
    // the migration has not run here (or the function was removed): stop for this tab
    if (error && (error.code === 'PGRST202' || error.code === '42883')) off = true
  }, () => undefined)
}

/** In the shell: count each page as it is opened; the first one only once it has shown its content. */
export function usePageViews(pathname: string) {
  useEffect(() => whenContentShown(() => trackView(pathname)), [pathname])
}
