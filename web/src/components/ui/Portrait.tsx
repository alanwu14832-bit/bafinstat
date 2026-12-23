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
 */
export function Portrait({ photo, number, at = 0.74, tall = 1, top = 0.05, wash = 'bottom', numberSize = 1, width = 600, eager, className, children }: {
  photo?: PlayerPhoto; number?: string; at?: number; tall?: number; top?: number; wash?: 'left' | 'bottom' | 'both' | 'none'
  /** the number's height against the box's, where there is no photo (a narrow box: as large as its digits fit across) */
  numberSize?: number
  /** how wide the photo is drawn, in CSS px (lib/photoSrc asks for a copy of about that size) */
  width?: number; eager?: boolean; className?: string; children?: ReactNode
}) {
  const [gone, setGone] = useState<string | null>(null)
  const src = photo?.bg ?? photo?.fg, shown = !!src && gone !== src
  return (
    <div aria-hidden data-portrait={shown ? 'photo' : number ? 'number' : 'none'} className={cx('pointer-events-none absolute inset-0 overflow-hidden bg-[var(--board)] [container-type:size]', className)}>
      {shown ? <Picture key={src} photo={photo!} at={at} tall={tall} top={top} width={width} eager={eager} onGone={() => setGone(src!)} />
        : number ? <span className="figure absolute right-[3cqw] top-[6cqh] font-bold leading-[0.72] tracking-[-0.05em] text-[color-mix(in_srgb,var(--board-lit)_24%,var(--board))]" style={{ fontSize: `min(${Math.round(numberSize * 121)}cqh, ${Math.round(184 / Math.max(2, number.length))}cqw)` }}>{number}</span> : null}
      {shown && wash !== 'none' && <div className={cx('absolute inset-0', WASH[wash])} />}
      {children}
    </div>
  )
}
const WASH = {
  bottom: 'bg-[linear-gradient(180deg,transparent_42%,color-mix(in_srgb,var(--board)_72%,transparent)_74%,var(--board)_100%)]',
  left: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--board)_88%,transparent)_0%,color-mix(in_srgb,var(--board)_55%,transparent)_38%,transparent_66%)]',
  both: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--board)_80%,transparent)_0%,transparent_58%),linear-gradient(180deg,transparent_48%,color-mix(in_srgb,var(--board)_78%,transparent)_82%,var(--board)_100%)]',
}

/** Where the whole photo goes in the box (its own width and height, cqw / cqh) so that he comes out `tall`, stands at `at` and his head
 *  starts at `top`. */
export function placeWho(who: PhotoWho, at: number, tall: number, top: number): { height: string; width: string; top: string; left: string } {
  const h = (tall / who.h) * 1e4, w = h * who.r
  return { height: `${h.toFixed(2)}cqh`, width: `${w.toFixed(2)}cqh`, top: `${(top * 100 - (who.y / 100) * h).toFixed(2)}cqh`, left: `calc(${(at * 100).toFixed(2)}cqw - ${((who.c / 100) * w).toFixed(2)}cqh)` }
}

/** The photo's own sides, fading into the board: a standing photo is narrow in a wide box, so its sides need more room to go. */
const edge = (r: number) => { const e = r >= 1.2 ? 14 : r >= 0.9 ? 22 : 30; return `linear-gradient(to right, transparent, rgb(0 0 0 / 0.55) ${e / 2}%, #000 ${e}%, #000 ${100 - e}%, rgb(0 0 0 / 0.55) ${100 - e / 2}%, transparent)` }

function Picture({ photo, at, tall, top, width, eager, onGone }: { photo: PlayerPhoto; at: number; tall: number; top: number; width: number; eager?: boolean; onGone: () => void }) {
  const [here, setHere] = useState(false), [plain, setPlain] = useState(false)
  const { who, bg } = photo.look, full = photo.bg ?? photo.fg!
  const src = plain ? full : photoSrc(full, pixels(width))
  const on = {
    src, alt: '', decoding: 'async' as const, loading: eager ? 'eager' as const : 'lazy' as const, draggable: false,
    onLoad: () => setHere(true),
    // the smaller copy may be refused (lib/photoSrc): then the photo itself, then no photo
    onError: () => (src !== full ? setPlain(true) : onGone()),
  }
  const fade = cx('transition-opacity duration-500 motion-reduce:transition-none', here ? 'opacity-100' : 'opacity-0')
  if (photo.bg && who) {
    const place: CSSProperties = placeWho(who, at, tall, top)
    const mask = `url("${who.m}")`
    return (
      <div className={cx('absolute', fade)} style={place}>
        {/* the ground: the same photo, dark, its own edges fading into the board */}
        <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,#000_7%,#000_93%,transparent)]">
          <img {...on} className="absolute inset-0 size-full max-w-none [filter:brightness(0.36)_saturate(0.7)]" style={{ maskImage: edge(who.r), WebkitMaskImage: edge(who.r) }} />
        </div>
        <img {...on} className="absolute inset-0 size-full max-w-none" style={{ maskImage: mask, WebkitMaskImage: mask, maskSize: '100% 100%', WebkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }} />
      </div>
    )
  }
  if (photo.bg) return <img {...on} className={cx('absolute inset-0 size-full object-cover [filter:brightness(0.66)]', fade)} style={{ objectPosition: `${bg.x}% ${bg.y}%` }} />
  return <img {...on} className={cx('absolute max-w-none w-auto -translate-x-1/2 [mask-image:linear-gradient(to_top,transparent,#000_18%)]', fade)} style={{ height: `${tall * 100}cqh`, top: `${top * 100}cqh`, left: `${at * 100}%`, filter: photo.look.fg.bright !== 1 ? `brightness(${photo.look.fg.bright})` : undefined }} />
}
