import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import type { HeroCard } from '../../data/boardPlay'
import type { PlayerPhoto } from '../../data/playerPhotos'
import { cx } from '../../lib/format'
import { Portrait } from '../ui/Portrait'

/**
 * 全壘打、再見安打 (2026-12-24): the one card kept for the two plays everybody talks about afterwards. It comes up over 本打席 — never over
 * the two scores — and stands until the next batter sees his first pitch. The slam alone has a light behind him.
 *
 * `seen`: on a phone the tab bar covers the end of it, so he and the words stand in what is clear of that (boardSize cardRoom).
 * `wall`: 大螢幕, over the line score and the last line, everything in it as large as the board's own scale `k` says.
 */
const vertical = (word: string, sizes: [string, string, string]) => sizes[Math.min(2, Math.max(0, [...word].length - 2))]
export function PhotoCard({ hero, photo, number, still, wall, seen, back }: { hero: HeroCard; photo?: PlayerPhoto; number?: string; still?: boolean; wall?: { k: number; h: number }; seen?: number; /** who came home, where the card covers the board's last line */ back?: string }) {
  const px = (v: number) => (wall ? `${Math.round(v * wall.k)}px` : undefined)
  // (hardly any room, a small phone with the browser's own bars on it: the words a size smaller)
  const low = !wall && !!seen && seen < 200
  return (
    <motion.div data-photo-card={hero.big} className={cx('absolute inset-0 overflow-hidden text-[var(--board-ink)]', wall ? 'z-[1]' : 'pointer-events-auto')} style={{ background: 'color-mix(in srgb, var(--board) 82%, #000)', borderTop: wall ? '1px solid color-mix(in srgb, var(--board-ink) 12%, transparent)' : undefined }}
      initial={still ? false : { y: '102%' }} animate={{ y: 0 }} exit={still ? undefined : { y: '102%' }} transition={{ duration: 0.44, ease: [0.33, 1, 0.68, 1] }}
      role="img" aria-label={`${hero.name} ${hero.big}${hero.small}，${hero.facts.join('，')}`}>
      <div aria-hidden className="absolute inset-x-0 top-0" style={{ height: seen && !wall ? `min(100%, ${seen}px)` : '100%' }}>
      <div aria-hidden className={cx('absolute inset-y-0 right-0', wall ? 'w-[52%]' : 'w-[64%] @min-[600px]/ab:w-[62%]')}>
        {hero.slam && <span className="absolute right-[4%] top-1/2 aspect-square h-[190%] -translate-y-1/2" style={{ background: 'radial-gradient(closest-side, color-mix(in srgb, var(--board-lit) 62%, transparent), color-mix(in srgb, var(--board-lit) 18%, transparent) 62%, transparent)' }} />}
        <div className="absolute inset-0 [mask-image:linear-gradient(90deg,transparent_2%,#000_42%)]"><Portrait batting photo={photo} number={number} at={wall ? 0.6 : 0.65} tall={wall ? 2.4 : 1.42} top={wall ? 0.07 : 0.04} wash="none" width={wall ? 1200 : 640} eager alone={!!wall && hero.slam} far={!!wall} className="!bg-transparent" /></div>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[46%]" style={{ background: 'linear-gradient(0deg, color-mix(in srgb, var(--board) 88%, #000) 24%, transparent)', opacity: wall ? 0.5 : 1 }} />
      <div aria-hidden className={cx('absolute whitespace-nowrap', wall ? 'inset-y-0 flex items-center' : cx('left-[var(--row-in)] flex flex-col', low ? 'bottom-1.5 gap-1' : 'bottom-5 @min-[600px]/ab:bottom-6 gap-2.5'))} style={wall ? { left: px(72), gap: px(48) } : undefined}>
        <span className="flex items-stretch gap-2" style={wall ? { gap: px(18) } : undefined}>
          <span className={cx('font-display font-black tracking-[-0.02em] leading-none', !wall && (low ? 'text-[60px]' : 'text-[88px] @min-[600px]/ab:text-[136px]'))} style={{ fontSize: px(204) }}>{hero.big}</span>
          <span className={cx('font-display font-black leading-[1.1] text-[var(--board-lit)] flex items-center justify-between [writing-mode:vertical-rl]', !wall && vertical(hero.small, low ? ['text-[28px]', 'text-[20px]', 'text-[14px]'] : ['text-[40px] @min-[600px]/ab:text-[60px]', 'text-[28px] @min-[600px]/ab:text-[40px]', 'text-[20px] @min-[600px]/ab:text-[28px]']))} style={{ fontSize: wall ? vertical(hero.small, [px(88)!, px(60)!, px(46)!]) : undefined }}>{hero.small}</span>
        </span>
        <span className="flex flex-col gap-1" style={wall ? { gap: px(8) } : undefined}>
          <span className="flex items-baseline gap-2.5" style={wall ? { gap: px(22) } : undefined}><span className={cx('font-display font-bold leading-[1.22]', !wall && (low ? 'text-[28px]' : 'text-[28px] @min-[600px]/ab:text-[40px]'))} style={{ fontSize: px(60) }}>{hero.name}</span>{number && <span className={cx('figure font-bold leading-none opacity-80', !wall && (low ? 'text-[28px]' : 'text-[28px] @min-[600px]/ab:text-[40px]'))} style={{ fontSize: px(60) }}>{number}</span>}</span>
          <Facts wall={!!wall} low={low} size={px(28)} max={wall ? px(620) : undefined}>{hero.facts.join('　')}</Facts>
          {back && !low && <Facts wall={!!wall} size={px(28)} max={px(620)}>{back}</Facts>}
        </span>
      </div>
      </div>
    </motion.div>
  )
}
const Facts = ({ wall, low, size, max, children }: { wall: boolean; low?: boolean; size?: string; max?: string; children: ReactNode }) => (
  <span className={cx('font-medium leading-[1.4] opacity-90', wall ? 'line-clamp-2 whitespace-normal' : low ? 'text-[14px]' : 'text-[14px] @min-[600px]/ab:text-[17px]')} style={{ fontSize: size, maxWidth: max }}>{children}</span>
)
