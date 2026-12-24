/**
 * A player's photo at about the size it is shown (2026-12-24: 總覽 shows four at once, and the files are 0.6–1.2 MB each). On Vercel
 * its own resizer makes and keeps the small copy (web/vercel.json `images`; the build says which widths it may ask for); anywhere
 * else — the Cloudflare sites, a saved version, a development server — the photo as it was saved. A refused copy (the month's free
 * share used up) falls back to the photo itself: the <img>'s onError in components/ui/Portrait.
 */
const WIDTHS = String(import.meta.env.VITE_PHOTO_WIDTHS ?? '').split(',').map(Number).filter((n) => n > 0).sort((a, b) => a - b)

export function photoSrc(url: string, width: number, widths: number[] = WIDTHS): string {
  if (!widths.length || !/^https:\/\//.test(url)) return url
  const w = widths.find((n) => n >= width) ?? widths[widths.length - 1]
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${w}&q=74`
}
/** Phones and computers with dense screens need more pixels than the box is wide; twice is as far as a photo gains. */
export const pixels = (cssWidth: number): number => Math.round(cssWidth * Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1))
