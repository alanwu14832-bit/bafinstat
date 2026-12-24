/**
 * 球員卡照片 (2026-12-05): per player a background photo and a cut-out front photo, shown in the 球員 page's opening
 * (components/ui/PlayerArt). With a front photo he stands in front of the background as each was placed; with a background
 * alone he is lit where the photo has him (`who`), the rest of it dark, and `lit` says where he stands in the opening.
 * Stored in Supabase: the `player_photos` row says where each sits (`look`), the files are in the public `player-photos`
 * bucket (supabase/migrations/2026-12-05_player_photos.sql). Only 管理者 add or change them.
 */

export interface PhotoLook {
  /** the background: where its focus is (object-position, %), how far it is zoomed and how dark it is made */
  bg: { x: number; y: number; zoom: number; dim: number }
  /** the front photo: the middle of the player across the card (%), his height against the photo area (1 = all of it),
   *  how bright he is drawn (1 = as taken) and how wide the soft halo round him was cut (0 = a hard cut-out; kept so
   *  the dialog shows it again — the halo itself is in the saved file) */
  fg: { x: number; size: number; bright: number; soft: number; /** across a phone's opening (computers use `x`) */ px: number }
  who?: PhotoWho
  /** a background alone, with `who`: where he stands in the opening. Not stored until the maintainer moves him (DEFAULT_LIT) */
  lit?: PhotoLit
}

/** The middle of his body across a computer's opening and across a phone's (%), and his height against the opening's (1 = all of it). */
export interface PhotoLit { x: number; px: number; size: number }

/**
 * Where the player stands in the background photo (2026-12-24): the photo's width over its height, his box and the middle of his
 * body in % of the photo, and a small soft mask of him (a picture with transparency, ~1 KB). With it a page can light him, darken
 * the rest and put him where its own layout has room (components/ui/Portrait). Worked out when the photo is saved; the photos
 * already there have theirs in data/photoWho.json, by the photo's place in the bucket.
 */
export interface PhotoWho { r: number; x: number; y: number; w: number; h: number; c: number; m: string }

export interface PlayerPhoto {
  bg?: string; fg?: string; look: PhotoLook
  /** his front photo is the one that shows him at bat, and where he stands in it: a page about his batting takes it (Portrait `batting`) */
  bat?: PhotoWho
}

/** The photos for a page about his pitching: a front photo known to show him at bat steps back, and he is lit in the background. */
export const photoFor = (photo: PlayerPhoto | undefined, about: 'batting' | 'pitching' | 'career' | 'fielding'): PlayerPhoto | undefined =>
  (about === 'pitching' && photo?.bat && photo.bg && photo.look.who ? { bg: photo.bg, look: photo.look } : photo)

export const DEFAULT_LOOK: PhotoLook = { bg: { x: 50, y: 40, zoom: 1, dim: 0.15 }, fg: { x: 72, size: 1, bright: 1, soft: 0.5, px: 64 } }
export const DEFAULT_LIT: PhotoLit = { x: 72, px: 70, size: 0.9 }
export const LOOK_LIMITS = {
  bgX: [0, 100], bgY: [0, 100], zoom: [1, 2.5], dim: [0, 0.75],
  fgX: [30, 92], fgPx: [10, 90], size: [0.6, 1.6], bright: [0.5, 1.6], soft: [0, 1],
  litX: [30, 92], litPx: [30, 90], litSize: [0.6, 1.6],
} as const
/** What a save writes beside the look (`v`). Rows without it are from the card of 2026-12-05, where the front photo's size was measured
 *  against a card about 674 px high on a computer; the opening is 480, so the same player is OLD_CARD times as much of it. And its
 *  phone had the words under the photo, with him at 50 (the middle) unless he was moved; the words stand on the left now, so an old
 *  row still at 50 takes the new default. */
export const LOOK_VERSION = 2
const OLD_CARD = 1.4

const num = (v: unknown, [lo, hi]: readonly [number, number], fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback

/** A stored `who` that can be drawn, else nothing: every number in range and a mask that is a small picture. */
export function cleanWho(raw: unknown): PhotoWho | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const w = raw as Record<string, unknown>, ok = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
  if (!ok(w.r, 0.2, 5) || !ok(w.x, 0, 100) || !ok(w.y, 0, 100) || !ok(w.w, 1, 100) || !ok(w.h, 1, 100) || !ok(w.c, 0, 100)) return undefined
  if (typeof w.m !== 'string' || w.m.length > 40_000 || !/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(w.m)) return undefined
  return { r: w.r, x: w.x, y: w.y, w: w.w, h: w.h, c: w.c, m: w.m }
}

/** A stored `lit` made safe; nothing stored stays nothing (the defaults then follow the site, not the row). */
export function cleanLit(raw: unknown): PhotoLit | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const l = raw as Record<string, unknown>, d = DEFAULT_LIT, L = LOOK_LIMITS
  return { x: num(l.x, L.litX, d.x), px: num(l.px, L.litPx, d.px), size: num(l.size, L.litSize, d.size) }
}

/** A stored look made safe: anything missing or out of range falls back to the default. */
export function cleanLook(raw: unknown): PhotoLook {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { bg?: Record<string, unknown>; fg?: Record<string, unknown>; who?: unknown; lit?: unknown; v?: unknown }
  const bg = r.bg ?? {}, fg = r.fg ?? {}, d = DEFAULT_LOOK, L = LOOK_LIMITS, who = cleanWho(r.who), lit = cleanLit(r.lit)
  const old = r.v === undefined
  const size = num(fg.size, L.size, d.fg.size)
  return {
    bg: { x: num(bg.x, L.bgX, d.bg.x), y: num(bg.y, L.bgY, d.bg.y), zoom: num(bg.zoom, L.zoom, d.bg.zoom), dim: num(bg.dim, L.dim, d.bg.dim) },
    fg: { x: num(fg.x, L.fgX, d.fg.x), size: old && typeof fg.size === 'number' ? Math.min(L.size[1], Math.round(size * OLD_CARD * 100) / 100) : size, bright: num(fg.bright, L.bright, d.fg.bright), soft: num(fg.soft, L.soft, d.fg.soft), px: old && fg.px === 50 ? d.fg.px : num(fg.px, L.fgPx, d.fg.px) },
    ...(who ? { who } : {}),
    ...(lit ? { lit } : {}),
  }
}

/** A new file's place in the bucket: a fresh random name each time (so browsers never show an old copy). */
export function photoPath(kind: 'bg' | 'fg', type: string): string {
  const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : 'webp'
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  return `${kind}/${id}.${ext}`
}

/** The photo drawn within `max` px on its longer side, as WebP (or `fallback` where WebP cannot be written). */
export async function encodePhoto(img: CanvasImageSource & { width: number; height: number }, max: number, fallback: 'image/jpeg' | 'image/png', quality = 0.85): Promise<Blob> {
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('這台裝置畫不出圖片')
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, w, h)
  const blob = (type: string) => new Promise<Blob | null>((done) => c.toBlob(done, type, quality))
  const webp = await blob('image/webp')
  if (webp && webp.type === 'image/webp') return webp
  const other = await blob(fallback)
  if (!other) throw new Error('這台裝置做不出圖片檔')
  return other
}

/** Whether a picture already has a transparent background (a cut-out PNG): then it is used as it is, not cut again. */
export function hasTransparency(img: CanvasImageSource & { width: number; height: number }): boolean {
  const s = 64
  const c = document.createElement('canvas'); c.width = s; c.height = s
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return false
  g.drawImage(img, 0, 0, s, s)
  let clear = 0
  try { const d = g.getImageData(0, 0, s, s).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) clear++ } catch { return false }
  return clear > s * s * 0.05
}
