/**
 * 自動去背 for the 限時動態 front photo: the photo is drawn at 1024 × 1024, a worker (lib/cutout.worker.ts) works out a
 * mask on this device, and the mask cuts the photo (made at most 2048 px on its longer side), cropped to what is left.
 * Nothing is uploaded. The first run downloads the runtime (~11 MB) and the model (~44 MB); later runs use the cache.
 */
import { alphaBounds, featherAlpha, fitWithin, refineAlpha, standing, toAlpha } from './cutoutMath'
import type { PhotoWho } from '../data/playerPhotos'
import type { CutoutReply } from './cutout.worker'

const SIZE = 1024
type Photo = CanvasImageSource & { width: number; height: number }
export type CutoutProgress = { stage: 'download'; loaded: number; total: number } | { stage: 'prepare' } | { stage: 'run' }

let worker: Worker | null = null
let next = 1
const getWorker = () => (worker ??= new Worker(new URL('./cutout.worker.ts', import.meta.url), { type: 'module' }))

/** Whether this browser can run it at all (a module worker and WebAssembly). */
export function canCutout(): boolean {
  return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined'
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('這台裝置畫不出圖片')
  return { c, g }
}

/** A cut-out: the photo with its background removed, cropped to what is left, and the mask it was cut with (the photo's
 *  size within 2048 px, white where the subject is) — the 手動修邊 brush paints on that mask and cuts again (cutWith). */
export interface Cutout { cut: HTMLCanvasElement; mask: HTMLCanvasElement }

/** The photo cut by a mask (stretched over it), cropped to what is left; null when nothing is left. */
export function cutWith(img: Photo, mask: HTMLCanvasElement): HTMLCanvasElement | null {
  const w = mask.width, h = mask.height
  const cut = canvas(w, h)
  cut.g.drawImage(img, 0, 0, w, h)
  cut.g.globalCompositeOperation = 'destination-in'
  cut.g.drawImage(mask, 0, 0)
  // crop to what is left, so the front photo's frame hugs the subject
  const b = alphaBounds(cut.g.getImageData(0, 0, w, h).data, w, h, 24, 8)
  if (!b) return null
  const out = canvas(b.w, b.h)
  out.g.drawImage(cut.c, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h)
  return out.c
}

/**
 * The photo cut by a mask with a soft halo (`featherAlpha`): the person and a little of what is around him, fading out,
 * cropped to what is left; `amount` 0 is the plain cut-out (cutWith). The halo is worked out at most 480 px wide and
 * stretched back, so it stays quick on a phone; the subject keeps the mask's own edge.
 */
export function featherCut(img: Photo, mask: HTMLCanvasElement, amount: number): HTMLCanvasElement | null {
  if (amount <= 0) return cutWith(img, mask)
  const w = mask.width, h = mask.height
  const k = Math.min(1, 480 / Math.max(w, h))
  const sw = Math.max(1, Math.round(w * k)), sh = Math.max(1, Math.round(h * k))
  const small = canvas(sw, sh)
  small.g.imageSmoothingQuality = 'high'
  small.g.drawImage(mask, 0, 0, sw, sh)
  const sd = small.g.getImageData(0, 0, sw, sh)
  const ma = new Uint8ClampedArray(sw * sh)
  for (let i = 0; i < ma.length; i++) ma[i] = sd.data[i * 4 + 3]
  const halo = featherAlpha(ma, sw, sh, amount)
  for (let i = 0; i < halo.length; i++) { sd.data[i * 4] = sd.data[i * 4 + 1] = sd.data[i * 4 + 2] = 255; sd.data[i * 4 + 3] = Math.round(halo[i] * 255) }
  small.g.putImageData(sd, 0, 0)
  // the halo stretched over the photo, the mask's own sharper edge kept inside it
  const out = canvas(w, h)
  out.g.drawImage(img, 0, 0, w, h)
  const px = out.g.getImageData(0, 0, w, h)
  const big = canvas(w, h)
  big.g.imageSmoothingQuality = 'high'
  big.g.drawImage(small.c, 0, 0, w, h)
  const hd = big.g.getImageData(0, 0, w, h).data
  const md = mask.getContext('2d')?.getImageData(0, 0, w, h).data
  // (the mask's own edge only where the halo is strong: near the picture's edges the halo has faded, and so does he)
  for (let i = 0; i < w * h; i++) px.data[i * 4 + 3] = Math.max(hd[i * 4 + 3], md ? md[i * 4 + 3] * Math.min(1, hd[i * 4 + 3] / 200) : 0)
  out.g.putImageData(px, 0, 0)
  const b = alphaBounds(px.data, w, h, 6, 0)
  if (!b) return null
  const crop = canvas(b.w, b.h)
  crop.g.drawImage(out.c, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h)
  return crop.c
}

/** The photo with its background removed (and its mask), or an error with a reason to show. */
export async function removeBackground(img: Photo, onProgress?: (p: CutoutProgress) => void): Promise<Cutout> {
  const small = canvas(SIZE, SIZE)
  small.g.drawImage(img, 0, 0, SIZE, SIZE)
  const rgba = small.g.getImageData(0, 0, SIZE, SIZE).data
  const id = next++
  const w = getWorker()
  const raw = await new Promise<Float32Array>((done, fail) => {
    const on = (e: MessageEvent<CutoutReply>) => {
      const m = e.data
      if (m.id !== id) return
      if (m.type === 'progress') onProgress?.(m.stage === 'download' ? { stage: 'download', loaded: m.loaded ?? 0, total: m.total ?? 0 } : { stage: m.stage })
      else { w.removeEventListener('message', on); w.removeEventListener('error', err); if (m.type === 'done') done(m.mask); else fail(new Error(m.message)) }
    }
    const err = (e: ErrorEvent) => { w.removeEventListener('message', on); w.removeEventListener('error', err); worker = null; fail(new Error(e.message || '去背工具載入失敗')) }
    w.addEventListener('message', on); w.addEventListener('error', err)
    w.postMessage({ id, rgba }, [rgba.buffer])
  })
  const stretched = toAlpha(raw)
  if (!stretched) throw new Error('這張照片找不到可以留下的主體')
  // the haze, the scraps of background and the small holes cleaned up (cutoutMath refineAlpha)
  const alpha = refineAlpha(stretched, SIZE, SIZE)
  // the mask as a picture, stretched back over the photo
  const m = canvas(SIZE, SIZE), md = m.g.createImageData(SIZE, SIZE)
  for (let i = 0; i < alpha.length; i++) { md.data[i * 4] = 255; md.data[i * 4 + 1] = 255; md.data[i * 4 + 2] = 255; md.data[i * 4 + 3] = alpha[i] }
  m.g.putImageData(md, 0, 0)
  const size = fitWithin(img.width, img.height, 2048)
  const mask = canvas(size.w, size.h)
  mask.g.imageSmoothingQuality = 'high'
  mask.g.drawImage(m.c, 0, 0, size.w, size.h)
  const cut = cutWith(img, mask.c)
  if (!cut) throw new Error('這張照片找不到可以留下的主體')
  return { cut, mask: mask.c }
}

/** Where the player stands in a photo, from the mask it was cut with: his box and a small soft copy of the mask (PhotoWho). When
 *  more people were left in, the largest. */
export function whoOf(mask: HTMLCanvasElement): PhotoWho | undefined {
  const k = Math.min(1, 360 / Math.max(mask.width, mask.height)), w = Math.max(1, Math.round(mask.width * k)), h = Math.max(1, Math.round(mask.height * k))
  const small = canvas(w, h)
  small.g.imageSmoothingQuality = 'high'
  small.g.drawImage(mask, 0, 0, w, h)
  const px = small.g.getImageData(0, 0, w, h), alpha = new Uint8ClampedArray(w * h)
  for (let i = 0; i < alpha.length; i++) alpha[i] = px.data[i * 4 + 3]
  const s = standing(alpha, w, h)
  if (!s) return undefined
  for (let i = 0; i < alpha.length; i++) { px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 0; px.data[i * 4 + 3] = s.alpha[i] }
  small.g.putImageData(px, 0, 0)
  const pct = (v: number, of: number) => Math.round((v / of) * 1000) / 10
  return { r: Math.round((mask.width / mask.height) * 1e4) / 1e4, x: pct(s.x, w), y: pct(s.y, h), w: pct(s.w, w), h: pct(s.h, h), c: pct(s.c, w), m: small.c.toDataURL('image/webp', 0.5) }
}
