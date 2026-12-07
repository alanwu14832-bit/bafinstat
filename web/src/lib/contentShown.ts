/**
 * "The first page has something to show": its file has arrived and its data is in (or there is none to wait for).
 * Things that are not needed to show it wait for this, so they do not take the line from it on a slow phone
 * (measured 2026-12-07: the web fonts' list, the background fetch of the other pages and the tab icon were all
 * downloading beside the app itself): public/boot.js listens for the `bafin:content` event to ask for the fonts.
 */
let shown = false
const waiting = new Set<() => void>()

export function markContentShown() {
  if (shown) return
  shown = true
  try { window.dispatchEvent(new Event('bafin:content')) } catch { /* no window (tests of a module on its own) */ }
  for (const cb of waiting) cb()
  waiting.clear()
}

/** Run `cb` once the first page has shown its content (at once if it already has); returns a way to cancel. */
export function whenContentShown(cb: () => void): () => void {
  if (shown) { cb(); return () => undefined }
  waiting.add(cb)
  return () => { waiting.delete(cb) }
}
