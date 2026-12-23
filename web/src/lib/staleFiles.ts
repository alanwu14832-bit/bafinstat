/**
 * After the site is updated, the old version's page files are gone: a page opened from a tab left open fails to
 * download, and one reload brings the new version (main.tsx, vite:preloadError). Only for a page the person opened, and
 * only with a connection (2026-12-22): the pages fetched ahead of time in the background failed at a field without
 * signal, and the reload took the recording page away with nothing to load in its place.
 */
let ahead = 0
/** Fetch a page's file ahead of time; a failure is nobody's business until the page is opened. */
export function fetchAhead(load: () => Promise<unknown>): void {
  ahead++
  void load().catch(() => undefined).finally(() => { ahead-- })
}
/** A page being left gives up the files it was still loading, and Safari calls those failed: the reload then took the reader
 *  back to the page he had just left (2026-12-23). For a while only: he may have stayed. */
let left = -Infinity
if (typeof window !== 'undefined') for (const k of ['beforeunload', 'pagehide'] as const) window.addEventListener(k, () => { left = Date.now() })
export const mayReload = (): boolean => ahead === 0 && navigator.onLine !== false && Date.now() - left > 15_000
