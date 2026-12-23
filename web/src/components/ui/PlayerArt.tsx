import { viewTransitionActive } from '../../lib/viewTransition'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { SeamMark } from './HeroGlow'
import { useDepthScroll } from '../../hooks/useDepthScroll'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import type { PlayerPhoto } from '../../data/playerPhotos'
import { cx } from '../../lib/format'

/**
 * The 球員卡's backdrop, in planes (back to front): the team colour glowing from the top-right corner, the player's
 * jersey number drawn huge and faint, and the ball's seams nearest. As the page scrolls each travels at its own
 * rate (`--hp`, hooks/useDepthScroll), so the card has a little depth; with motion reduced it is a still picture.
 * Put it first inside a `relative overflow-hidden` card; the content after it needs `relative`.
 */
export function PlayerBackdrop({ number }: { number?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useDepthScroll(ref)
  const digits = (number ?? '').trim()
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* far */}
      <div className="absolute -inset-[10%]" style={{ background: 'radial-gradient(110% 90% at 100% 0%, color-mix(in srgb, var(--accent) 15%, transparent), transparent 60%)', translate: '0 calc(var(--hp, 0) * 14px)' }} />
      {/* middle: the number on his back (re-keyed per player so it settles in again when the player changes) */}
      {digits && (
        // (the faintness sits on this wrapper: the settle animation on the number itself ends at full opacity)
        <div className="absolute right-3 md:right-10 -top-5 md:-top-10 opacity-[0.13]" style={{ translate: '0 calc(var(--hp, 0) * -34px)' }}>
          <span key={digits} className="hero-settle block figure font-bold leading-none tracking-[-0.03em] text-accent text-[170px] md:text-[290px] select-none">{digits}</span>
        </div>
      )}
      {/* near */}
      <SeamMark className="absolute text-accent -right-24 -bottom-40 w-[300px] md:w-[420px]" style={{ opacity: 0.12, translate: '0 calc(var(--hp, 0) * -64px)', rotate: 'calc(var(--hp, 0) * 10deg)' }} />
    </div>
  )
}

/**
 * 球員卡照片 (2026-12-05, the 景深海報 layout): in planes, back to front — the background photo over the whole card,
 * the dark it is given, a dark wash for the words (from the left and the bottom; on a phone below the photo band — the
 * words over it are set light, `.on-photo`), the jersey number, and the player with a soft halo of his own photo.
 * Fills the nearest `relative` box. When the player (or a photo)
 * changes, it waits for the pictures (at most 1.5 s), then the background settles out of a blur, the number rises
 * and the player steps up, and `text` slides in last; scrolling moves the number and the player at their own rates
 * (`--hp`). With motion reduced it is a still picture. `phone` forces the phone layout (the dialog's preview); `onSlack`
 * says which ways the background has room to move in this box (the dialog's hint).
 */
export function PlayerPhotoPlanes({ photo, number, playKey, text, phone, onSlack }: { photo: PlayerPhoto; number?: string; playKey: string; text?: RefObject<HTMLElement | null>; phone?: boolean; onSlack?: (s: Slack) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const bgRef = useRef<HTMLDivElement>(null), numRef = useRef<HTMLDivElement>(null), fgRef = useRef<HTMLImageElement>(null)
  useDepthScroll(ref)
  const reduced = usePrefersReducedMotion()
  const digits = (number ?? '').trim()
  const { bg, fg } = photo.look

  useEffect(() => {
    const root = ref.current, words = text?.current
    if (!root) return
    const show = () => { root.style.opacity = ''; if (words) words.style.opacity = '' }
    // (arriving inside a view transition, lib/viewTransition: the card is carried in whole, no entrance of its own)
    if (reduced || viewTransitionActive() || typeof root.animate !== 'function') { show(); return }
    root.style.opacity = '0'; if (words) words.style.opacity = '0'
    let live = true
    const loaded = (src?: string) => (src ? new Promise<void>((done) => { const i = new Image(); i.onload = i.onerror = () => done(); i.src = src }) : Promise.resolve())
    void Promise.race([Promise.all([loaded(photo.bg), loaded(photo.fg)]), new Promise((done) => setTimeout(done, 1500))]).then(() => {
      if (!live) return
      show()
      const settle = 'cubic-bezier(.2,.75,.2,1)'
      bgRef.current?.animate([{ transform: 'scale(1.15)', opacity: 0, filter: 'blur(8px)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 1400, easing: settle, fill: 'backwards' })
      numRef.current?.animate([{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1000, delay: 150, easing: settle, fill: 'backwards' })
      fgRef.current?.animate([{ transform: 'translateY(80px) scale(0.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 950, delay: 350, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' })
      words?.animate([{ transform: 'translateX(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 650, delay: 700, easing: 'ease-out', fill: 'backwards' })
    })
    return () => { live = false; show() }
  }, [playKey, photo.bg, photo.fg, reduced, text])

  // the stage (the number and the player): the whole box from sm up, a band on top on a phone; the background and
  // its dark always fill the whole box (滿版, the user's ask)
  const stage = phone ? 'h-[300px]' : 'h-[300px] sm:h-auto sm:bottom-0'
  return (
    <div ref={ref} aria-hidden className={cx('pointer-events-none absolute inset-0 overflow-hidden', !photo.bg && 'bg-[#141416]')} data-photo-planes="">
      {/* far: the background photo, then its dark */}
      {photo.bg && (
        <div ref={bgRef} className="absolute inset-0">
          {/* the whole card: sharp from sm up; on a phone (a tall, narrow card that would show only a thin strip of a
              wide photo) the same photo blurred and darker, with the sharp photo in the band on top */}
          <div className={cx('pcard-bg-full absolute inset-0', phone && 'is-phone')}><BgPhoto src={photo.bg} x={bg.x} y={bg.y} zoom={bg.zoom} onSlack={phone ? undefined : onSlack} /></div>
          <div className={cx('pcard-bg-band absolute inset-x-0 top-0', phone && 'is-phone')}><BgPhoto src={photo.bg} x={bg.x} y={bg.y} zoom={bg.zoom} onSlack={phone ? onSlack : undefined} /></div>
          <div className="absolute inset-0 bg-black" style={{ opacity: bg.dim }} />
        </div>
      )}
      {/* the wash the words sit on: from the left and the bottom (on a phone from the band's foot down) */}
      <div className={cx('absolute inset-0', phone ? 'pcard-scrim-phone' : 'pcard-scrim')} />
      <div className={cx('absolute inset-x-0 top-0 overflow-hidden', stage)}>
        {/* middle: the number on his back — wholly inside the card at rest (the stage reaches 20px past the card's edges,
            so the offsets clear that and the glyph's own top space; the user saw it cut at the card's top, 2026-12-05).
            Only with a cut-out in front of it: on a background photo alone it lay across the player himself (2026-12-22) */}
        {digits && photo.fg && (
          <div className={cx('absolute opacity-20', phone ? 'right-9 top-6' : 'right-9 top-6 sm:right-11 sm:top-7 md:right-14 md:top-7')} style={{ translate: '0 calc(var(--hp, 0) * -30px)' }}>
            <div ref={numRef} className={cx('figure font-extrabold leading-none tracking-[-0.04em] text-accent select-none', phone ? 'text-[150px]' : 'text-[150px] sm:text-[230px] md:text-[300px]')}>{digits}</div>
          </div>
        )}
        {/* near: the player (and a little of what was round him, fading out) */}
        {photo.fg && (
          <img ref={fgRef} src={photo.fg} alt="" decoding="async" className={cx('pcard-fg absolute bottom-0 max-w-none w-auto', phone ? 'pcard-fg-phone' : '')}
            style={{ '--fg-x': `${fg.x}%`, '--fg-px': `${fg.px}%`, '--fg-h': `${Math.round(fg.size * 100)}%`, translate: '-50% calc(var(--hp, 0) * -18px)', filter: fg.bright !== 1 ? `brightness(${fg.bright})` : undefined } as CSSProperties} />
        )}
      </div>
    </div>
  )
}

/** Which ways a background photo can move in its box: none when it fits that way exactly. */
export interface Slack { x: boolean; y: boolean }

/**
 * The background photo laid out by hand instead of `object-fit: cover` + `object-position`: cover scaled by `zoom`, then
 * placed so `x` / `y` (0–100) pick which part of the overflow shows. With cover alone a wide photo on the wide card
 * filled the width exactly, so 左右 did nothing, and zooming round `transform-origin` moved it unevenly. Until the
 * box and the picture are measured (and where there is no ResizeObserver) it falls back to cover.
 */
function BgPhoto({ src, x, y, zoom, onSlack }: { src: string; x: number; y: number; zoom: number; onSlack?: (s: Slack) => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null)
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // layout size, not the drawn one: a dialog opening with a scale would otherwise be measured mid-animation
    const read = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setBox((b) => (b && b.w === w && b.h === h ? b : { w, h })) }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => { setNat(null) }, [src])
  const fit = box && nat ? (() => {
    const s = Math.max(box.w / nat.w, box.h / nat.h) * zoom
    const w = nat.w * s, h = nat.h * s
    return { w, h, left: -(w - box.w) * x / 100, top: -(h - box.h) * y / 100, slack: { x: w - box.w > 1, y: h - box.h > 1 } }
  })() : null
  const sx = fit?.slack.x, sy = fit?.slack.y
  useEffect(() => { if (sx !== undefined && sy !== undefined) onSlack?.({ x: sx, y: sy }) }, [sx, sy, onSlack])
  return (
    <div ref={boxRef} className="absolute inset-0 overflow-hidden">
      <img src={src} alt="" decoding="async"
        onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) setNat({ w: i.naturalWidth, h: i.naturalHeight }) }}
        className={fit ? 'absolute max-w-none' : 'size-full object-cover'}
        style={fit
          ? { width: fit.w, height: fit.h, left: fit.left, top: fit.top }
          : { objectPosition: `${x}% ${y}%`, transform: zoom > 1 ? `scale(${zoom})` : undefined, transformOrigin: `${x}% ${y}%` }} />
    </div>
  )
}
