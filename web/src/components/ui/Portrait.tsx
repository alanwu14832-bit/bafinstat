import { viewTransitionActive } from '../../lib/viewTransition'
import { useState, type CSSProperties, type ReactNode } from 'react'
import type { PhotoWho, PlayerPhoto } from '../../data/playerPhotos'
import { photoSrc, pixels } from '../../lib/photoSrc'
import { cx } from '../../lib/format'

/**
 * 球員照片 for the 2026-12-24 pages (投球's opening, 總覽's four, the winning pitcher, the home run on the board): the player lit, the
 * ground behind him dark, placed where the layout has room for him. Fills the nearest `relative` box; the words come after it.
 *
 * `at`: the middle of his body across the box (0–1); `tall`: his height against the box's (1 = all of him, 1.5 = down to the thighs);
 * `top`: how far down his head starts (0–1). `wash`: the dark the words sit on. Without a photo his number stands there, huge and
 * faint (no wash: the words read on it); without a number, the bare ground. The photo is his 背景照片 with the place he stands in it (`look.who`); one saved without
 * that fills the box as it is, a little darker, and a player who only has a cut-out gets that.
 * `wide`: his height is never more than this share of the box's width (a tall narrow box would cut him at the side); his feet stay put.
 * `ground`: 'board' = the dark of the scoreboard; 'card' = the pale ground of a white card, all of it coming in from the left, so the
 * words beside it stay clear. `batting`: the photo of him at bat, when his front photo is that one (`photo.bat`). `alone`: only him,
 * nothing of his photo behind him (a front photo keeps a little of what stood there: a sign, a fence). `far`: his ground darker and out
 * of focus, where he is drawn so large that the fence and the signs behind him would be as well.
 */
export function Portrait({ photo, number, at = 0.74, tall = 1, top = 0.05, opens, wide, wash = 'bottom', ground = 'board', numberSize = 1, numberWide = 1, width = 600, eager, batting, alone, far, className, children }: {
  photo?: PlayerPhoto; number?: string; at?: number; tall?: number; top?: number; /** the box opens (`--open` 0 → 1, index.css .opens): where he stands once it has */ opens?: Stand; wide?: number; wash?: 'left' | 'bottom' | 'both' | 'none'; ground?: 'board' | 'card'
  /** the number's height against the box's, where there is no photo (a narrow box: as large as its digits fit across) */
  numberSize?: number
  /** …and how far across it may come (1 = all it can), where a figure stands beside it */
  numberWide?: number
  /** how wide the photo is drawn, in CSS px (lib/photoSrc asks for a copy of about that size) */
  width?: number; eager?: boolean; batting?: boolean; alone?: boolean; far?: boolean; className?: string; children?: ReactNode
}) {
  const [gone, setGone] = useState<string | null>(null)
  const bat = batting && photo?.fg ? photo.bat : undefined, src = bat ? photo!.fg : photo?.bg ?? photo?.fg, shown = !!src && gone !== src
  const pale = ground === 'card'
  return (
    <div aria-hidden data-portrait={shown ? 'photo' : number ? 'number' : 'none'} className={cx('pointer-events-none absolute inset-0 overflow-hidden [container-type:size]', pale ? cx('bg-[linear-gradient(90deg,transparent,var(--photo-pale)_58%)]', shown && '[mask-image:linear-gradient(90deg,transparent_4%,#000_44%)]') : 'bg-[var(--board)]', className)}>
      {shown ? <Picture key={src} photo={photo!} who={bat ?? (photo!.bg ? photo!.look.who : undefined)} full={src!} at={at} tall={tall} top={top} opens={opens} wide={wide} width={width} eager={eager} pale={pale} alone={alone} far={far} onGone={() => setGone(src!)} />
        : number ? <span className={cx('figure absolute right-[calc(3cqw+0.05em)] top-[6cqh] font-bold leading-[0.72] tracking-[-0.05em]', pale ? 'text-[var(--photo-number)]' : 'text-[var(--board-number)]')} style={{ fontSize: `min(${Math.round(numberSize * 121)}cqh, ${Math.round((184 * numberWide) / Math.max(2, number.length))}cqw)` }}>{number}</span> : null}
      {shown && !pale && wash !== 'none' && <div className={cx('absolute inset-0', WASH[wash])} />}
      {/* (the dark at the side comes with the words that grow into it) */}
      {shown && !pale && opens && <div className={cx('absolute inset-0 opacity-[var(--open)]', WASH.side)} />}
      {children}
    </div>
  )
}
const WASH = {
  side: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--board)_94%,transparent)_0%,color-mix(in_srgb,var(--board)_78%,transparent)_30%,transparent_60%)]',
  bottom: 'bg-[linear-gradient(180deg,transparent_42%,color-mix(in_srgb,var(--board)_72%,transparent)_74%,var(--board)_100%)]',
  left: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--board)_88%,transparent)_0%,color-mix(in_srgb,var(--board)_55%,transparent)_38%,transparent_66%)]',
  both: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--board)_94%,transparent)_0%,color-mix(in_srgb,var(--board)_78%,transparent)_30%,transparent_60%),linear-gradient(180deg,transparent_48%,color-mix(in_srgb,var(--board)_78%,transparent)_82%,var(--board)_100%)]',
}

/** Where the whole photo goes in the box (its own width and height, cqw / cqh) so that he comes out `tall`, stands at `at` and his head
 *  starts at `top`. */
export function placeWho(who: PhotoWho, at: number, tall: number, top: number, wide?: number): { height: string; width: string; top: string; left: string } {
  const h = (tall / who.h) * 1e4, w = h * who.r
  if (!wide) return { height: `${h.toFixed(2)}cqh`, width: `${w.toFixed(2)}cqh`, top: `${(top * 100 - (who.y / 100) * h).toFixed(2)}cqh`, left: `calc(${(at * 100).toFixed(2)}cqw - ${((who.c / 100) * w).toFixed(2)}cqh)` }
  // (one step of the photo's scale: a hundredth of the box's height, or less of it where the width decides)
  const u = (n: number) => `min(${n.toFixed(2)}cqh, ${((n * wide) / tall).toFixed(2)}cqw)`
  return { height: u(h), width: u(w), top: `calc(${((top + tall) * 100).toFixed(2)}cqh - ${u(tall * 100 + (who.y / 100) * h)})`, left: `calc(${(at * 100).toFixed(2)}cqw - ${u((who.c / 100) * w)})` }
}

/** Where he stands in a box: the middle of his body across it, his height against it, how far down his head starts (0–1). */
export interface Stand { at: number; tall: number; top: number }
/** As placeWho for a box that opens while its height stays: he is laid out once, at the size he has in the open box, and then only moved
 *  and scaled about the top of his head (`--open` 0 → 1). */
export function travelWho(who: PhotoWho, from: Stand, to: Stand): CSSProperties {
  const h = (to.tall / who.h) * 1e4, w = h * who.r, n = (v: number) => Number(v.toFixed(4))
  const mix = (a: number, b: number) => `${n(a)} + ${n(b - a)} * var(--open)`
  return {
    height: `${n(h)}cqh`, width: `${n(w)}cqh`, left: `${n((-who.c / 100) * w)}cqh`, top: `${n((-who.y / 100) * h)}cqh`, transformOrigin: `${who.c}% ${who.y}%`,
    transform: `translate(calc((${mix(from.at * 100, to.at * 100)}) * 1cqw), calc((${mix(from.top * 100, to.top * 100)}) * 1cqh)) scale(calc(${mix(from.tall / to.tall, 1)}))`,
  }
}

/** The photo's own sides, fading into the board: a standing photo is narrow in a wide box, so its sides need more room to go. */
const edge = (r: number) => { const e = r >= 1.2 ? 14 : r >= 0.9 ? 22 : 30; return `linear-gradient(to right, transparent, rgb(0 0 0 / 0.55) ${e / 2}%, #000 ${e}%, #000 ${100 - e}%, rgb(0 0 0 / 0.55) ${100 - e / 2}%, transparent)` }

function Picture({ photo, who, full, at, tall, top, opens, wide, width, eager, pale, alone, far, onGone }: { photo: PlayerPhoto; who?: PhotoWho; full: string; at: number; tall: number; top: number; opens?: Stand; wide?: number; width: number; eager?: boolean; pale: boolean; alone?: boolean; far?: boolean; onGone: () => void }) {
  // (carried in by a view transition, lib/viewTransition: it is on the screen already, a fade of its own would blink)
  const [here, setHere] = useState(viewTransitionActive), [plain, setPlain] = useState(false)
  const { bg } = photo.look
  const src = plain ? full : photoSrc(full, pixels(width))
  const on = {
    src, alt: '', decoding: 'async' as const, loading: eager ? 'eager' as const : 'lazy' as const, draggable: false,
    onLoad: () => setHere(true),
    // the smaller copy may be refused (lib/photoSrc): then the photo itself, then no photo
    onError: () => (src !== full ? setPlain(true) : onGone()),
  }
  const fade = cx('transition-opacity duration-[var(--dur-slow)] motion-reduce:transition-none', here ? 'opacity-100' : 'opacity-0')
  if (who) {
    const place: CSSProperties = opens ? travelWho(who, { at, tall, top }, opens) : placeWho(who, at, tall, top, wide)
    const mask = `url("${who.m}")`
    return (
      <div className={cx('absolute', opens && 'will-change-transform', fade)} style={place}>
        {/* the ground: the same photo, dark (on a card: bleached), its own edges fading into the board */}
        {!alone && <div className={cx('absolute inset-0', !pale && '[mask-image:linear-gradient(to_bottom,transparent,#000_7%,#000_93%,transparent)]')}>
          <img {...on} className={cx('absolute inset-0 size-full max-w-none', pale ? 'photo-pale' : far ? '[filter:brightness(0.24)_saturate(0.6)_blur(5px)]' : '[filter:brightness(0.36)_saturate(0.7)]')} style={{ maskImage: edge(who.r), WebkitMaskImage: edge(who.r) }} />
        </div>}
        <img {...on} className="absolute inset-0 size-full max-w-none" style={{ maskImage: mask, WebkitMaskImage: mask, maskSize: '100% 100%', WebkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }} />
      </div>
    )
  }
  if (photo.bg) return <img {...on} className={cx('absolute inset-0 size-full object-cover', pale ? '[mask-image:linear-gradient(to_right,transparent,#000_46%)]' : '[filter:brightness(0.66)]', fade)} style={{ objectPosition: `${bg.x}% ${bg.y}%` }} />
  return <img {...on} className={cx('absolute max-w-none w-auto -translate-x-1/2 [mask-image:linear-gradient(to_top,transparent,#000_18%)]', fade)} style={{ height: `${tall * 100}cqh`, top: `${top * 100}cqh`, left: `${at * 100}%`, filter: photo.look.fg.bright !== 1 ? `brightness(${photo.look.fg.bright})` : undefined }} />
}
