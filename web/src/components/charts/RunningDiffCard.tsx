import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { motion, useInView } from 'framer-motion'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { across, halfOf, leans, namedSeasons, nameWidth, runningDiff, saidPoints, type DiffGame } from '../../data/runningDiff'
import { mdw, monthDay } from '../../lib/dates'
import { signed } from '../../lib/fmt'
import { cx } from '../../lib/format'
import { EASE, OPEN } from '../../lib/motion'
import { Card } from '../ui/Card'

const pct = (v: number) => `${(v * 100).toFixed(3)}%`

/**
 * 累計得失分差 (2026-12-24, the art direction): one ink line from 0, a point a game, where the team stands today larger and in our
 * colour. Every game can be reached: a click on its part of the card opens it; the keyboard stops here once and walks the games
 * with ← →. With many games the figures thin out (data/runningDiff `saidPoints`); a point under the pointer always says its own.
 */
export function RunningDiffCard({ games, onPick, title = '累計得失分差', id, className }: { games: DiffGame[]; onPick: (g: DiffGame) => void; title?: string; id?: string; className?: string }) {
  const pts = useMemo(() => runningDiff(games), [games])
  const n = pts.length, list = useRef<HTMLUListElement>(null)
  const [at, setAt] = useState<number | null>(null)
  const plot = useRef<HTMLDivElement>(null), reduced = usePrefersReducedMotion()
  const [over, setOver] = useState<number | null>(null)
  const seen = useInView(plot, { once: true, amount: 0.35 })
  // one game is a point, not a line: its margin stands on the board above
  if (n < 2) return null
  const hi = Math.max(0, ...pts.map((p) => p.v)), lo = Math.min(0, ...pts.map((p) => p.v)), range = Math.max(1, hi - lo)
  const y = (v: number) => (hi - v) / range, x = (i: number) => across(i, n)
  const texts = pts.map((p) => signed(p.v, 0)), lean = leans(pts, texts), said = saidPoints(pts, texts, lean), named = namedSeasons(pts)
  // a dot a game while they stand apart; over a long run only the ones that say something
  const dots = n <= 30
  const step = 1 / (n - 1 + 0.85)
  const path = pts.map((p, i) => `${p.first ? `M${((x(i) - 0.27 * step) * 100).toFixed(3)} ${(y(0) * 100).toFixed(3)}` : ''}L${(x(i) * 100).toFixed(3)} ${(y(p.v) * 100).toFixed(3)}`).join('')
  // where a word stands in its game's part of the card: over (or under) its point, `off` px to the side, never past the plot's own edges
  const inside = (i: number, half: number, off = 0) => {
    const at = x(i) / step
    return { left: `clamp(${((0.5 - at) * 100).toFixed(2)}% + ${half.toFixed(1)}px, 50% + ${off.toFixed(1)}px, ${((0.5 - at + 1 / step) * 100).toFixed(2)}% - ${half.toFixed(1)}px)` }
  }
  const stop = at !== null && at < n ? at : n - 1
  const walk = (e: KeyboardEvent) => {
    const to = { ArrowLeft: stop - 1, ArrowRight: stop + 1, Home: 0, End: n - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const i = Math.max(0, Math.min(n - 1, to))
    setAt(i); list.current?.querySelectorAll('button')[i]?.focus()
  }
  // the plot's own room: the last figure over the highest point, the dates under the line (and under a figure that hangs below it)
  // (across seasons their names stand over everything)
  const names = named.size > 0, room = { '--t': names ? '58px' : '40px', '--b': lo < 0 ? '48px' : '30px' } as CSSProperties
  const level = (v: number) => `calc(var(--t) + ${y(v).toFixed(5)} * (100% - var(--t) - var(--b)))`
  const read = pts[Math.min(over ?? n - 1, n - 1)], g = read.game
  return (
    <Card id={id} title={title} className={className} bodyClassName="@container" action={
      <span aria-hidden className="flex items-baseline gap-x-2 whitespace-nowrap text-[14px] leading-[28px] text-ink-2">
        <span className="figure font-semibold">{mdw(g.date)}</span><span className="font-display font-bold text-[17px] text-ink">{g.opponent}</span>
        <span className={cx('figure font-bold text-[20px]', g.us > g.opp ? 'text-ink' : 'text-ink-2')}>{g.us}<span className="px-0.5 font-medium">:</span>{g.opp}</span>
      </span>}>
      {/* the box that is watched is not the one that is wiped in: a box clipped away counts as out of view, and would stay so */}
      <div ref={plot} className={cx('relative figure', lo < 0 ? 'h-[196px] @md:h-[216px]' : 'h-[164px] @md:h-[180px]', names && 'mt-1 h-[214px]! @md:h-[234px]!')} style={room}>
      <motion.div data-wipe={reduced ? undefined : seen ? 'in' : 'out'} initial={false} animate={reduced ? undefined : { clipPath: seen ? 'inset(-8px -8px -8px -8px)' : 'inset(-8px 100% -8px -8px)' }} transition={{ duration: OPEN, ease: EASE }} className="absolute inset-0 print:[clip-path:none]!">
        <span aria-hidden className="absolute inset-x-0 border-t border-border-strong" style={{ top: level(0) }} />
        {lo < 0 && <span aria-hidden className={cx('absolute left-0 text-[14px] font-medium leading-none text-ink-2', pts[0].v < 0 ? '-translate-y-full pb-1' : 'pt-1')} style={{ top: level(0) }}>0</span>}
        {pts.map((p, i) => p.season && (
          <span key={p.season} aria-hidden>
            {i > 0 && <span data-divider className="absolute top-0 bottom-[18px] border-l border-dashed border-[var(--axis)]" style={{ left: pct(x(i) - 0.5 * step) }} />}
            {named.has(i) && <span data-season className="absolute top-0 pb-1 bg-surface text-[14px] font-medium leading-none text-ink-2 whitespace-nowrap" style={{ left: i ? `min(${pct(x(i) - 0.5 * step)} + 6px, 100% - ${nameWidth(p.season)}px)` : 0 }}>{p.season}</span>}
          </span>
        ))}
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 w-full overflow-visible" style={{ top: 'var(--t)', height: 'calc(100% - var(--t) - var(--b))' }}>
          <path d={path} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {over !== null && <span aria-hidden className="absolute top-0 bottom-[22px] w-px bg-[var(--axis)] transition-[left] duration-[var(--dur-fast)] motion-reduce:transition-none" style={{ left: pct(x(over)) }} />}
        <ul ref={list} aria-label={`${title}，一點一場`} onKeyDown={walk} onPointerLeave={() => setOver(null)} className="absolute inset-0 m-0 p-0 list-none">
          {pts.map((p, i) => {
            const now = i === n - 1, figure = said.has(i), dot = dots || figure
            const name = `${names ? `${p.game.date.slice(0, 4)}/` : ''}${mdw(p.game.date)}對${p.game.opponent} ${p.game.us} 比 ${p.game.opp}，累計 ${texts[i]}`
            // a low point's figure hangs under it, clear of the line on both sides
            const under = p.v < (i ? pts[i - 1].v : 0) && (now || p.last || pts[i + 1].v >= p.v)
            return (
              <li key={p.game.id}>
                <button type="button" aria-label={name} tabIndex={i === stop ? 0 : -1} onClick={() => onPick(p.game)} onPointerEnter={() => setOver(i)} onFocus={() => { setAt(i); setOver(i) }} onBlur={() => setOver(null)} data-press="none"
                  className="group absolute inset-y-0 -translate-x-1/2 p-0 bg-transparent rounded-[6px] cursor-pointer hover:z-[1] focus-visible:z-[1]" style={{ left: pct(x(i)), width: pct(step) }}>
                  <span aria-hidden data-dot={now ? 'now' : undefined} className={cx('absolute left-1/2 -translate-1/2 rounded-full transition-[scale] motion-reduce:transition-none', now ? 'size-3.5 bg-[var(--ours)]' : 'size-[9px] bg-ink group-hover:scale-125', !dot && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')} style={{ top: level(p.v) }} />
                  <span aria-hidden data-figure={figure ? 'said' : 'asked'} className={cx('absolute -translate-x-1/2 whitespace-nowrap font-bold leading-none text-ink [text-shadow:0_0_3px_var(--surface),0_0_3px_var(--surface),0_0_3px_var(--surface)]',
                    now ? cx('text-[28px]', names && 'bg-surface') : 'text-[17px]', !figure && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')}
                    style={{ top: under ? `calc(${level(p.v)} + 9px)` : `calc(${level(p.v)} - ${now ? 39 : 26}px)`, ...inside(i, halfOf(texts[i], now), under && !p.last ? 0 : lean[i]) }}>{texts[i]}</span>
                  <span aria-hidden className={cx('absolute -translate-x-1/2 bottom-0 whitespace-nowrap font-semibold text-[14px] leading-none text-ink-2', !figure && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')} style={inside(i, monthDay(p.game.date).length * 3.4)}>{monthDay(p.game.date)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </motion.div>
      </div>
    </Card>
  )
}
