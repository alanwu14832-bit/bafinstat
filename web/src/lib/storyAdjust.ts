/**
 * 限時動態: a photo's colour (亮度、對比、飽和度、色溫、褪色) and its quarter turns and mirror, worked out on the pixels
 * (canvas filters are missing on older Safari) into a copy the card draws instead. The copy is kept per photo and look,
 * so dragging or retyping on the card does not redo it.
 */

/** 0 everywhere = the photo as it is. bright / contrast / sat / warm: −1 … 1; fade: 0 … 1. */
export interface Adjust { bright: number; contrast: number; sat: number; warm: number; fade: number }
export const NO_ADJUST: Adjust = { bright: 0, contrast: 0, sat: 0, warm: 0, fade: 0 }
export const ADJUST_LABEL: Record<keyof Adjust, string> = { bright: '亮度', contrast: '對比', sat: '飽和', warm: '色溫', fade: '褪色' }
/** One-tap looks: each sets the sliders (the reader can go on from there). */
export const FILTERS: Array<{ id: string; label: string; adj: Adjust }> = [
  { id: 'none', label: '原圖', adj: NO_ADJUST },
  { id: 'bw', label: '黑白', adj: { bright: 0, contrast: 0.15, sat: -1, warm: 0, fade: 0 } },
  { id: 'punch', label: '高對比', adj: { bright: 0, contrast: 0.35, sat: 0.2, warm: 0, fade: 0 } },
  { id: 'vintage', label: '復古', adj: { bright: 0.03, contrast: -0.05, sat: -0.3, warm: 0.4, fade: 0.3 } },
  { id: 'warm', label: '暖色', adj: { bright: 0.02, contrast: 0.05, sat: 0.1, warm: 0.35, fade: 0 } },
  { id: 'cool', label: '冷色', adj: { bright: 0, contrast: 0.05, sat: 0, warm: -0.35, fade: 0 } },
  { id: 'soft', label: '淡雅', adj: { bright: 0.06, contrast: -0.15, sat: -0.2, warm: 0.05, fade: 0.3 } },
  { id: 'night', label: '夜賽', adj: { bright: -0.12, contrast: 0.3, sat: 0.05, warm: -0.2, fade: 0 } },
]
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : 0)
/** An adjustment read back from storage (anything missing = 0). */
export function readAdjust(raw: unknown): Adjust {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Adjust, unknown>>
  return { bright: num(r.bright, -1, 1), contrast: num(r.contrast, -1, 1), sat: num(r.sat, -1, 1), warm: num(r.warm, -1, 1), fade: num(r.fade, 0, 1) }
}
export const isPlain = (a: Adjust) => !a.bright && !a.contrast && !a.sat && !a.warm && !a.fade
/** The filter whose values these are ('' when the sliders were moved since). */
export const filterOf = (a: Adjust) => FILTERS.find((f) => (Object.keys(NO_ADJUST) as Array<keyof Adjust>).every((k) => Math.abs(f.adj[k] - a[k]) < 1e-6))?.id ?? ''

/** Changes RGBA pixels in place. */
export function adjustPixels(px: Uint8ClampedArray, a: Adjust): void {
  if (isPlain(a)) return
  const add = a.bright * 110, con = 1 + a.contrast, sat = 1 + a.sat, warm = a.warm * 38
  const keep = 1 - a.fade * 0.3, lift = a.fade * 46
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i], g = px[i + 1], b = px[i + 2]
    r += add + warm; g += add + warm * 0.2; b += add - warm
    r = (r - 128) * con + 128; g = (g - 128) * con + 128; b = (b - 128) * con + 128
    const l = 0.299 * r + 0.587 * g + 0.114 * b
    r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat
    px[i] = r * keep + lift; px[i + 1] = g * keep + lift; px[i + 2] = b * keep + lift
  }
}

type Img = CanvasImageSource & { width: number; height: number }
/** A quarter turn (0 / 90 / 180 / 270) and a mirror. */
export interface Turn { rot: number; flip: boolean }
const quarter = (r: number) => (((Math.round(r / 90) * 90) % 360) + 360) % 360
/** The size after a quarter turn. */
export const turnedSize = (w: number, h: number, rot: number) => (quarter(rot) % 180 ? { w: h, h: w } : { w, h })

const cache = new WeakMap<object, { key: string; out: Img }>()
/** The photo with its look, turn and mirror (`maxSide` keeps big phone photos quick); the photo itself when nothing changes. */
export function prepared(img: Img, a: Adjust, turn: Turn = { rot: 0, flip: false }, maxSide = 2400): Img {
  const rot = quarter(turn.rot)
  if (isPlain(a) && !rot && !turn.flip) return img
  const key = `${JSON.stringify(a)}|${rot}|${turn.flip}|${maxSide}`
  const hit = cache.get(img)
  if (hit?.key === key) return hit.out
  if (typeof document === 'undefined') return img
  const s = Math.min(1, maxSide / Math.max(img.width, img.height, 1))
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s))
  const size = turnedSize(w, h, rot)
  const c = document.createElement('canvas'); c.width = size.w; c.height = size.h
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return img
  g.translate(size.w / 2, size.h / 2); g.rotate((rot * Math.PI) / 180); if (turn.flip) g.scale(-1, 1)
  g.drawImage(img, -w / 2, -h / 2, w, h)
  g.setTransform(1, 0, 0, 1, 0, 0)
  if (!isPlain(a)) {
    try { const d = g.getImageData(0, 0, size.w, size.h); adjustPixels(d.data, a); g.putImageData(d, 0, 0) } catch { /* a tainted image keeps its colours */ }
  }
  cache.set(img, { key, out: c })
  return c
}
