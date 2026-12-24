/**
 * 球員照片 on the 2026-12-24 pages: the player lit where the layout has room for him, his number where there is no photo, and what
 * happens when a small copy or the photo itself does not come.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { placeWho, Portrait } from '../components/ui/Portrait'
import { cleanLook, cleanWho, DEFAULT_LOOK, type PhotoWho } from '../data/playerPhotos'
import { photoSrc } from '../lib/photoSrc'
import { standing } from '../lib/cutoutMath'
import whos from '../data/photoWho.json'

afterEach(() => cleanup())

/** only a site on Vercel has this file, and with it a resizer for the photos */
interface VercelJson { images: { sizes: number[]; qualities: number[]; remotePatterns: Array<{ hostname: string; pathname: string }> }; rewrites: Array<{ source: string; destination: string }> }
const vercel = Object.values(import.meta.glob<VercelJson>('../../vercel.json', { eager: true, import: 'default' }))[0]
const M = 'data:image/webp;base64,UklGRg=='
const who: PhotoWho = { r: 1.5, x: 60, y: 10, w: 20, h: 80, c: 70, m: M }
const imgs = (el: HTMLElement) => [...el.querySelectorAll('img')]

describe('Portrait', () => {
  it('a photo with his place in it: the ground dark, him lit by the mask, his head at `top` and as tall as asked', () => {
    const { container } = render(<Portrait photo={{ bg: 'https://x/a.jpg', look: { ...DEFAULT_LOOK, who } }} at={0.7} tall={1} top={0.05} number="18" />)
    const [ground, lit] = imgs(container)
    expect(ground.className).toContain('brightness(0.36)')
    expect(lit.style.maskImage || (lit.style as unknown as Record<string, string>).webkitMaskImage).toContain('data:image/webp')
    // 80 % of the photo's height is him, so the photo is 125 % of the box; his head (10 % down the photo) lands 5 % down the box
    expect(placeWho(who, 0.7, 1, 0.05)).toEqual({ height: '125.00cqh', width: '187.50cqh', top: '-7.50cqh', left: 'calc(70.00cqw - 131.25cqh)' })
    expect(container.querySelector('[data-portrait]')).toHaveAttribute('data-portrait', 'photo')
  })
  it('a photo saved without his place fills the box; a cut-out alone stands in it', () => {
    const { container, rerender } = render(<Portrait photo={{ bg: 'https://x/a.jpg', look: DEFAULT_LOOK }} />)
    expect(imgs(container)).toHaveLength(1)
    expect(imgs(container)[0]).toHaveStyle({ objectPosition: '50% 40%' })
    rerender(<Portrait photo={{ fg: 'https://x/b.png', look: DEFAULT_LOOK }} tall={1.2} />)
    expect(imgs(container)[0]).toHaveAttribute('src', 'https://x/b.png')
  })
  it('no photo: his number; no number: the bare ground; a photo that does not come: his number', () => {
    const { container, rerender } = render(<Portrait number="24" />)
    expect(container).toHaveTextContent('24')
    rerender(<Portrait />)
    expect(container.querySelector('[data-portrait]')).toHaveAttribute('data-portrait', 'none')
    rerender(<Portrait number="24" photo={{ bg: 'https://x/a.jpg', look: DEFAULT_LOOK }} />)
    fireEvent.error(imgs(container)[0])
    expect(imgs(container)).toHaveLength(0)
    expect(container).toHaveTextContent('24')
  })
})

describe('the small copies', () => {
  it('the next width up, only for a photo on the web, and the photo itself where there is no resizer', () => {
    const u = 'https://abc.supabase.co/storage/v1/object/public/player-photos/bg/1.jpg', W = [400, 800, 1200]
    expect(photoSrc(u, 500, W)).toBe(`/_vercel/image?url=${encodeURIComponent(u)}&w=800&q=74`)
    expect(photoSrc(u, 5000, W)).toContain(`w=${W[W.length - 1]}`)
    expect(photoSrc('blob:x', 500, W)).toBe('blob:x')
    expect(photoSrc(u, 500)).toBe(u) // (this build has no widths: a test, a Cloudflare site, a saved version)
  })
  it.runIf(vercel)("Vercel's list lets exactly that through: the quality, the bucket, and the app's own fallback leaves the resizer's address alone", () => {
    expect(vercel.images.qualities).toContain(74)
    expect(vercel.images.sizes).toContain(800)
    const p = vercel.images.remotePatterns[0], u = new URL('https://abc.supabase.co/storage/v1/object/public/player-photos/bg/1.jpg')
    expect(new RegExp(p.hostname).test(u.hostname) && new RegExp(p.pathname).test(u.pathname)).toBe(true)
    expect(new RegExp(p.hostname).test('abc.supabase.co.evil.com')).toBe(false)
    expect(new RegExp(p.pathname).test('/storage/v1/object/public/other/1.jpg')).toBe(false)
    const page = vercel.rewrites.find((r) => r.destination === '/index.html')!
    expect(new RegExp(`^${page.source}$`).test('/_vercel/image')).toBe(false)
    expect(new RegExp(`^${page.source}$`).test('/batting')).toBe(true)
  })
})

describe('where he stands in a photo', () => {
  it('only a place that can be drawn is kept, and a stored look carries it', () => {
    expect(cleanWho(who)).toEqual(who)
    for (const bad of [null, {}, { ...who, h: 0 }, { ...who, r: 'x' }, { ...who, m: 'https://evil/x.png' }, { ...who, m: 'data:image/svg+xml;base64,AAAA' }, { ...who, m: `data:image/png;base64,${'A'.repeat(50_000)}` }]) expect(cleanWho(bad)).toBeUndefined()
    expect(cleanLook({ who }).who).toEqual(who)
    expect('who' in cleanLook({})).toBe(false)
  })
  it('the photos already there all have one (a front photo only where it is him at bat)', () => {
    for (const [path, w] of Object.entries(whos as Record<string, unknown>)) { expect(path).toMatch(/^(u\/[\w-]+\/)?(bg|fg)\//); expect(cleanWho(w)).toBeDefined() }
  })
  it('the largest one, his box, and the middle of his upper half', () => {
    // a 10 × 10 picture: him 2–4 across and 1–8 down with an arm out to 7 at the top, and someone small at the edge
    const w = 10, h = 10, a = new Uint8ClampedArray(100)
    for (let y = 1; y <= 8; y++) for (let x = 2; x <= 4; x++) a[y * w + x] = 255
    for (let x = 5; x <= 7; x++) a[1 * w + x] = 255
    a[9 * w + 9] = 255
    const s = standing(a, w, h)!
    expect([s.x, s.y, s.w, s.h]).toEqual([2, 1, 6, 8])
    expect(s.alpha[9 * w + 9]).toBe(0)
    expect(s.c).toBeCloseTo((4 * 3 * 3.5 + 5.5 + 6.5 + 7.5) / 15, 5)
    expect(standing(new Uint8ClampedArray(100), w, h)).toBeNull()
  })
})
