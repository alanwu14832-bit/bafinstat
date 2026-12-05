import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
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
 * 球員卡照片 (2026-12-05, the 景深海報 layout): in planes, back to front — the background photo, the dark it is given,
 * the fade into the card (from the left, where the name and the numbers are; on a phone from the bottom of the photo
 * band), the jersey number, and the cut-out player. Fills the nearest `relative` box. When the player (or a photo)
 * changes, it waits for the pictures (at most 1.5 s), then the background settles out of a blur, the number rises
 * and the player steps up, and `text` slides in last; scrolling moves the number and the player at their own rates
 * (`--hp`). With motion reduced it is a still picture. `phone` forces the phone layout (the dialog's preview).
 */
export function PlayerPhotoPlanes({ photo, number, playKey, text, phone }: { photo: PlayerPhoto; number?: string; playKey: string; text?: RefObject<HTMLElement | null>; phone?: boolean }) {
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
    if (reduced || typeof root.animate !== 'function') { show(); return }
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

  // the photo band: the whole box from sm up, a band on top on a phone
  const band = phone ? 'h-[300px]' : 'h-[300px] sm:h-auto sm:bottom-0'
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" data-photo-planes="">
      <div className={cx('absolute inset-x-0 top-0 overflow-hidden', band)}>
        {/* far: the background photo, then its dark */}
        {photo.bg && (
          <div ref={bgRef} className="absolute inset-0">
            <img src={photo.bg} alt="" decoding="async" className="size-full object-cover" style={{ objectPosition: `${bg.x}% ${bg.y}%`, transform: bg.zoom > 1 ? `scale(${bg.zoom})` : undefined, transformOrigin: `${bg.x}% ${bg.y}%` }} />
            <div className="absolute inset-0 bg-black" style={{ opacity: bg.dim }} />
          </div>
        )}
        <div className={cx('absolute inset-0', phone ? 'pcard-fade-phone' : 'pcard-fade')} />
        {/* middle: the number on his back */}
        {digits && (
          <div className={cx('absolute opacity-20', phone ? 'right-3 -top-4' : 'right-3 -top-4 sm:right-8 sm:-top-8 md:right-12 md:-top-12')} style={{ translate: '0 calc(var(--hp, 0) * -30px)' }}>
            <div ref={numRef} className={cx('figure font-extrabold leading-none tracking-[-0.04em] text-accent select-none', phone ? 'text-[150px]' : 'text-[150px] sm:text-[230px] md:text-[300px]')}>{digits}</div>
          </div>
        )}
        {/* near: the player */}
        {photo.fg && (
          <img ref={fgRef} src={photo.fg} alt="" decoding="async" className={cx('pcard-fg absolute bottom-0 max-w-none w-auto', phone ? 'pcard-fg-phone' : '')}
            style={{ '--fg-x': `${fg.x}%`, '--fg-h': `${Math.round(fg.size * 100)}%`, translate: '-50% calc(var(--hp, 0) * -18px)' } as CSSProperties} />
        )}
      </div>
    </div>
  )
}
