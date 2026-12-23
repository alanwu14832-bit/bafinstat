/**
 * Hands a finished picture to the reader (2026-12-22): on a touch device whose share sheet takes image files the sheet opens
 * (LINE, Instagram, 儲存影像 are in it), anywhere else the PNG downloads. On its own because lib/storyImage draws with
 * lib/shareImage's helpers: this file imports neither.
 */
export function canSharePicture(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false
    if (!window.matchMedia?.('(pointer: coarse)').matches) return false
    return navigator.canShare({ files: [new File([new Uint8Array([0])], 'x.png', { type: 'image/png' })] })
  } catch { return false }
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/** The canvas as a PNG at once: Safari opens the share sheet only while it still counts as the reader's tap, so nothing is
 *  waited for in between (toBlob answers later). */
function pngNow(c: HTMLCanvasElement): Blob {
  const bin = atob(c.toDataURL('image/png').split(',')[1] ?? ''), bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: 'image/png' })
}

/** Shares or downloads the picture; call it straight from the tap, with the canvas already drawn. */
export function savePicture(c: HTMLCanvasElement, name: string): void {
  if (!canSharePicture()) { c.toBlob((b) => { if (b) download(b, name) }, 'image/png'); return }
  const blob = pngNow(c)
  // a sheet the reader closed is no error; one that would not open leaves him the file
  navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }).catch((e: { name?: string }) => { if (e?.name !== 'AbortError') download(blob, name) })
}
