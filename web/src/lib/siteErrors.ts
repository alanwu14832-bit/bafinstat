/**
 * 網站錯誤次數 (2026-12-12, the maintainer's 「先做系統維護者跟數據分析師」): a program error on a page adds one to that
 * error's count for the day in this site's own Supabase (`track_error`, supabase/migrations/2026-12-12_insights.sql), so the
 * maintainer's console can show which page breaks and how often. Sent: the page's address pattern (`viewKey`), the kind
 * (error / promise / render) and the message trimmed (`cleanMessage`: no links, no long numbers, no emails). Never who.
 * The same rules as the page views (`canRecord`); at most 20 a tab, the same error once a minute; noise a reader cannot
 * fix and that says nothing about the site (a lost connection, a browser extension) is left out.
 */
import { supabase } from '../data/supabase'
import { canRecord, viewKey } from './pageViews'

export type ErrorKind = 'error' | 'promise' | 'render'

/** The message as it is kept: its first line, links / emails / long numbers taken out, at most 160 characters. */
export function cleanMessage(raw: unknown): string {
  const text = raw instanceof Error ? `${raw.name}: ${raw.message}` : typeof raw === 'string' ? raw : (() => { try { return String(raw) } catch { return '' } })()
  return text.split('\n')[0]
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '<email>')
    .replace(/(?:https?|blob|chrome-extension|moz-extension):\/\/\S+/g, '<url>')
    .replace(/\d{4,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
}

/** errors that say nothing about the site: a connection that dropped, a browser extension, the ResizeObserver notice */
export function isNoise(message: string, source?: string): boolean {
  if (source && /^(chrome|moz|safari(-web)?)-extension:/.test(source)) return true
  return /^(Script error\.?|ResizeObserver loop)|Failed to fetch$|^TypeError: (Load failed|NetworkError when attempting to fetch resource\.|Failed to fetch)$|AbortError/.test(message)
}

let sent = 0
const recent = new Map<string, number>()
let off = false

/** Count one error on the page being shown. */
export function reportError(kind: ErrorKind, raw: unknown, source?: string, pathname = typeof location === 'undefined' ? '/' : location.pathname, now = Date.now()) {
  if (off || !canRecord() || sent >= 20) return
  const message = cleanMessage(raw)
  const path = viewKey(pathname)
  if (!message || !path || isNoise(message, source)) return
  const key = `${kind}|${path}|${message}`
  if (now - (recent.get(key) ?? -Infinity) < 60_000) return
  recent.set(key, now)
  sent++
  void supabase().rpc('track_error', { p_path: path, p_kind: kind, p_message: message }).then(({ error }) => {
    if (error && (error.code === 'PGRST202' || error.code === '42883')) off = true
  }, () => undefined)
}

let installed = false
/** Listen for the errors nothing else caught (main.tsx calls this once). */
export function watchErrors() {
  if (installed || typeof window === 'undefined' || !canRecord()) return
  installed = true
  window.addEventListener('error', (e) => { if (e.error || e.message) reportError('error', e.error ?? e.message, e.filename) })
  window.addEventListener('unhandledrejection', (e) => reportError('promise', e.reason))
}
