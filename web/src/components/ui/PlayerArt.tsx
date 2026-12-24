import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Portrait } from './Portrait'
import { viewTransitionActive } from '../../lib/viewTransition'
import { photoSrc, pixels } from '../../lib/photoSrc'
import { useDepthScroll } from '../../hooks/useDepthScroll'
import { useMediaQuery, usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { DEFAULT_LIT, type PhotoWho, type PlayerPhoto } from '../../data/playerPhotos'
import { cx } from '../../lib/format'

/** The four ways a player stands in his opening: his cut-out in front of the background, him lit in the background he is in, the
 *  background as it was placed (nobody found in it), or, without a photo, his number. */
export type StageKind = 'front' | 'lit' | 'plain' | 'number'
export const stageKind = (photo?: PlayerPhoto): StageKind => (photo?.fg ? 'front' : photo?.bg ? (photo.look.who ? 'lit' : 'plain') : 'number')

/** How far down his head starts when he is `size` of the opening tall: his feet stay at the foot of it, his head clear of the top. */
export const litTop = (size: number): number => Math.max(0.05, 0.98 - size)
/** as wide as the photo is drawn, at most (lib/photoSrc asks for a copy of about that size) */
const DRAWN = 900

/**
 * The picture of the 球員 page's opening (2026-12-24): fills the nearest `relative` box and stands behind the words, which have the
 * left. A front photo keeps the place it was given (照片 dialog), the background behind it a shadow; a background alone is dark but
 * for the player himself, who stands where `look.lit` says; without a photo his number, huge and faint. As the page scrolls the far
 * plane and the near one travel at their own rates (`--hp`). When the player (or a photo) changes it waits for the pictures (at
 * most 1.5 s): the ground settles, the player comes up — a light on him, or the cut-out rising — and, for a new player, `words`
 * slides in last. With motion reduced, or `still` (球員快看, the dialog's preview), it is a still picture.
 * `wide`: a computer's opening or a phone's (each has a place of its own for him); left out, the window says.
 */
export function PlayerStage({ photo, number, playKey, words, wide: asked, still, onSlack }: { photo?: PlayerPhoto; number?: string; playKey: string; words?: RefObject<HTMLElement | null>; wide?: boolean; still?: boolean; onSlack?: (s: Slack) => void }) {
  const ref = useRef<HTMLDivElement>(null), nobody = useRef<HTMLDivElement>(null)
  const far = useRef<HTMLDivElement>(null), near = useRef<HTMLImageElement>(null)
  useDepthScroll(still ? nobody : ref)
  const reduced = usePrefersReducedMotion()
  // (@2xl of the opening, which is as wide as the window at these sizes: the sidebar comes at 1024)
  const roomy = useMediaQuery('(min-width: 672px)')
  const wide = asked ?? roomy
  // a photo that will not load (replaced since this page read the list, a line that dropped) is as if he had none: his number shows
  const [gone, setGone] = useState<readonly string[]>([])
  const miss = (src: string) => setGone((g) => (g.includes(src) ? g : [...g, src]))
  const bg = photo?.bg && !gone.includes(photo.bg) ? photo.bg : undefined, fg = photo?.fg && !gone.includes(photo.fg) ? photo.fg : undefined, look = photo?.look
  const kind = stageKind(photo && { ...photo, bg, fg })

  // the words come in with a new player, not with another photo of the same one (the list of photos arriving, 打擊 → 投球)
  const whose = useRef<string | null>(null)

  useEffect(() => {
    const root = ref.current, text = whose.current === playKey ? null : words?.current
    whose.current = playKey
    if (!root || (!bg && !fg)) return
    const show = () => { root.style.opacity = ''; if (text) text.style.opacity = '' }
    // (arriving inside a view transition, lib/viewTransition: the opening is carried in whole, no entrance of its own)
    if (still || reduced || viewTransitionActive() || typeof root.animate !== 'function') { show(); return }
    root.style.opacity = '0'; if (text) text.style.opacity = '0'
    let live = true
    const loaded = (src?: string) => (src ? new Promise<void>((done) => { const i = new Image(); i.onload = i.onerror = () => done(); i.src = src }) : Promise.resolve())
    void Promise.race([Promise.all([loaded(bg && photoSrc(bg, pixels(DRAWN))), loaded(fg)]), new Promise((done) => setTimeout(done, 1500))]).then(() => {
      if (!live) return
      show()
      const settle = 'cubic-bezier(.2,.75,.2,1)'
      far.current?.animate([{ transform: 'scale(1.08)', opacity: 0, filter: 'blur(8px)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 1200, easing: settle, fill: 'backwards' })
      // the light comes up on him (the second picture of a Portrait is the lit one)
      if (!fg) far.current?.querySelector('[data-portrait="photo"] > div > img')?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 350, easing: 'ease-out', fill: 'backwards' })
      near.current?.animate([{ transform: 'translateY(60px) scale(0.97)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: 300, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' })
      text?.animate([{ transform: 'translateX(-20px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: 550, easing: 'ease-out', fill: 'backwards' })
    })
    return () => { live = false; show() }
  }, [playKey, bg, fg, still, reduced, words])

  const lit = look?.lit ?? DEFAULT_LIT
  return (
    <div ref={ref} aria-hidden data-stage={kind} className="pointer-events-none absolute inset-0 overflow-hidden bg-[var(--board)]">
      {/* far: the ground (with him in it), or his number */}
      <div ref={far} className="absolute inset-0">
        <div key={kind === 'number' ? number : 'photo'} className={cx('absolute inset-0', kind === 'number' && !still && 'hero-settle')} style={{ translate: `0 calc(var(--hp, 0) * ${kind === 'number' ? -30 : 24}px)` }}>
          {/* (on a phone the number starts under his name, as wide as the opening) */}
          {kind === 'number' ? <div className={cx('absolute inset-x-0 bottom-0', wide ? 'top-0' : 'top-[54px]')}><Portrait number={number} /></div>
            : kind === 'lit' ? <Portrait photo={photo} number={number} at={(wide ? lit.x : lit.px) / 100} tall={lit.size} top={litTop(lit.size)} width={DRAWN} wash="none" eager />
              : bg && look && (
                <>
                  <div className={cx('absolute inset-0', kind === 'front' && '[filter:brightness(0.42)_saturate(0.7)]')}><BgPhoto src={bg} x={look.bg.x} y={look.bg.y} zoom={look.bg.zoom} who={kind === 'front' ? look.who : undefined} wide={wide} onSlack={onSlack} onGone={() => miss(bg)} /></div>
                  <div className="absolute inset-0 bg-black" style={{ opacity: look.bg.dim }} />
                </>
              )}
        </div>
      </div>
      {/* near: his cut-out, where the maintainer put it. The file keeps a little of its own photo round him; where he is known in it
          (`bat`) only he is drawn, so what stood behind him there (a sign, a fence) does not light up here */}
      {fg && look && (
        <img ref={near} src={fg} alt="" decoding="async" onError={() => miss(fg)} className={cx('absolute bottom-0 max-w-none w-auto', !photo.bat && 'pcard-fg')}
          style={{ left: `${wide ? look.fg.x : look.fg.px}%`, height: `${Math.round(look.fg.size * 100)}%`, translate: '-50% calc(var(--hp, 0) * -16px)', filter: look.fg.bright !== 1 ? `brightness(${look.fg.bright})` : undefined, ...(photo.bat && onlyHim(photo.bat)) }} />
      )}
      {kind !== 'number' && <div className="pcard-wash absolute inset-0" />}
    </div>
  )
}

/** the soft mask of him over the whole of his photo */
const onlyHim = (who: PhotoWho): CSSProperties => ({ maskImage: `url("${who.m}")`, WebkitMaskImage: `url("${who.m}")`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' })

/** Which ways a background photo can move in its box: none when it fits that way exactly. */
export interface Slack { x: boolean; y: boolean }

/**
 * The background photo laid out by hand instead of `object-fit: cover` + `object-position`: cover scaled by `zoom`, then
 * placed so `x` / `y` (0–100) pick which part of the overflow shows. With cover alone a wide photo on the wide card
 * filled the width exactly, so 左右 did nothing, and zooming round `transform-origin` moved it unevenly. Until the
 * box and the picture are measured (and where there is no ResizeObserver) it falls back to cover.
 *
 * `who`: the player in it, a shadow behind his own cut-out. The opening is lower than the card the photos were placed on, so the
 * picture stops where his head would leave it. A phone's is narrow: there `x` moves him between the words and the cut-out
 * (BESIDE, across the opening) instead of behind it.
 */
const HEAD = 0.05, BESIDE = [0.4, 0.2] as const
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
function BgPhoto({ src, x, y, zoom, who, wide, onSlack, onGone }: { src: string; x: number; y: number; zoom: number; who?: PhotoWho; wide?: boolean; onSlack?: (s: Slack) => void; /** neither the smaller copy nor the photo itself loads */ onGone?: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null)
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null)
  // the smaller copy may be refused (lib/photoSrc): then the photo itself
  const [plain, setPlain] = useState<string | null>(null)
  const asked = plain === src ? src : photoSrc(src, pixels(DRAWN))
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
    let left = -(w - box.w) * x / 100, top = -(h - box.h) * y / 100
    if (who) {
      top = clamp(Math.max(top, HEAD * box.h - (who.y / 100) * h), box.h - h, 0)
      if (!wide) left = clamp((BESIDE[0] + (BESIDE[1] - BESIDE[0]) * x / 100) * box.w - (who.c / 100) * w, box.w - w, 0)
    }
    return { w, h, left, top, slack: { x: w - box.w > 1, y: h - box.h > 1 } }
  })() : null
  const sx = fit?.slack.x, sy = fit?.slack.y
  useEffect(() => { if (sx !== undefined && sy !== undefined) onSlack?.({ x: sx, y: sy }) }, [sx, sy, onSlack])
  return (
    <div ref={boxRef} className="absolute inset-0 overflow-hidden">
      <img src={asked} alt="" decoding="async"
        onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) setNat({ w: i.naturalWidth, h: i.naturalHeight }) }}
        onError={() => { if (asked !== src) setPlain(src); else onGone?.() }}
        className={fit ? 'absolute max-w-none' : 'size-full object-cover'}
        style={fit
          ? { width: fit.w, height: fit.h, left: fit.left, top: fit.top }
          : { objectPosition: `${x}% ${y}%`, transform: zoom > 1 ? `scale(${zoom})` : undefined, transformOrigin: `${x}% ${y}%` }} />
    </div>
  )
}
