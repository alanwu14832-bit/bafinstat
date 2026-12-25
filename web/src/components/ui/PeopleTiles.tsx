import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { cx } from '../../lib/format'
import type { PersonFact } from '../../data/people'
import type { PersonMore } from '../../data/personMore'
import { usePlayerPhotos } from '../../hooks/usePlayerPhotos'
import { withViewTransition } from '../../lib/viewTransition'
import { useDataStore } from '../../store/data'
import { SeamMark } from './HeroGlow'
import { Portrait, type Stand } from './Portrait'

/** How the tiles share the row where they stand side by side: the open one's share against a shut one's. */
const OPEN_SHARE = 3.043
/** a mouse on its way somewhere else opens nothing: it has to rest this long */
const REST_MS = 70
/** from this width of the row the tiles stand side by side (46.25rem) */
const ROW_FROM = 740
const TILE = 'relative block size-full overflow-hidden rounded-[var(--radius)] bg-[var(--board)] text-[var(--board-ink)] shadow-[var(--shadow-card)]'
const SHUT: Stand = { at: 0.52, tall: 1.18, top: 0.04 }, OPEN: Stand = { at: 0.7, tall: 1.36, top: 0.08 }

/** The name in a shut tile: a long one a step smaller, one with a long word in Latin letters (Christopher) smaller still on a phone,
 *  so that it is never cut inside the word. */
const nameSize = (name: string) => (/[!-~]{10,}/.test(name) ? '[--name:14px] @2xl:[--name:17px] @min-[46.25rem]:[--name-k:0.425]!' : [...name].length >= 5 ? '[--name:17px] @2xl:[--name:20px]' : '[--name:20px]')

/** His page is on the screen, his photo with it — or it takes longer than a moment (the screen stands still meanwhile). */
const PHOTO_MS = 200
function arrives() {
  let since = 0
  return () => {
    const card = document.getElementById('p-card')
    if (!card) return false
    since ||= performance.now()
    return performance.now() - since > PHOTO_MS || [...card.querySelectorAll('img')].every((i) => i.complete)
  }
}

function Tile({ f, number, more, link, children }: { f: PersonFact; number?: string; more?: PersonMore[]; link: boolean; children: ReactNode }) {
  const navigate = useNavigate()
  const [travels, setTravels] = useState(false)
  const to = `/players?player=${encodeURIComponent(f.player)}&tab=${f.side === 'pitch' ? 'pitching' : 'batting'}`
  // the tile grows into his page's opening, where the browser can; a new tab or window is the plain link
  const go = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    flushSync(() => setTravels(true))
    withViewTransition(() => navigate(to), arrives(), { from: 'tile' })
  }
  const as = (name: string) => (travels ? { viewTransitionName: name } : undefined)
  const body = (
    <>
      {children}
      <span aria-hidden style={as('player-figures')} className={cx('person-words absolute left-3 @min-[46.25rem]:left-4 @5xl:left-6 right-1.5 @min-[46.25rem]:right-auto flex flex-col items-start', nameSize(f.player))}>
        <span className="person-top flex items-baseline whitespace-nowrap gap-1 @5xl:gap-1.5">
          <span className="person-figure figure font-bold leading-[0.96]">{f.figure}</span>
          {f.unit && <span className="person-unit font-bold leading-none">{f.unit}</span>}
        </span>
        <span className="person-what font-medium leading-[1.45] whitespace-nowrap">{f.what}{f.note && <span className="person-note hidden @2xl:inline">，{f.note}</span>}</span>
        <span className="person-who flex flex-wrap items-baseline gap-x-2 @min-[46.25rem]:gap-x-3 min-w-0 max-w-full">
          <span className="person-name min-w-0 font-display font-bold leading-[1.35] text-balance [overflow-wrap:anywhere]" style={as('player-name')}>{f.player}</span>
          {number && <span className="person-number hidden @2xl:inline figure font-bold leading-none text-[var(--board-soft)]" style={as('player-number')}>{number}</span>}
        </span>
        {!!more?.length && (
          <span className="person-more hidden @min-[46.25rem]:flex items-end gap-x-7 overflow-hidden whitespace-nowrap">
            {more.map((m) => (
              <span key={m.label} className="flex flex-col">
                <span className="figure font-bold text-[28px] leading-none">{m.value}</span>
                <span className="font-medium text-[14px] leading-[1.5] text-[var(--board-soft)]">{m.label}</span>
              </span>
            ))}
          </span>
        )}
      </span>
    </>
  )
  const name = `${f.player}：${f.what} ${f.figure}${f.unit && ` ${f.unit}`}${f.note && `，${f.note}`}`
  return link
    ? <Link to={to} onClick={go} aria-label={name} style={as('player-stage')} className={TILE}>{body}</Link>
    : <div role="img" aria-label={name} className={TILE}>{body}</div>
}

/**
 * 總覽的四個人: one figure, what it counts, and the player lit on a dark ground (his number where he has no photo). The tile under the
 * mouse opens and the one that was open gives its room back (2026-12-25, the user: 「滑鼠到哪該頁面就會放大 原本的會縮小」); the row keeps its
 * height and its width, and the tile left last stays open. Without a mouse the first is the open one. A click takes him along to his page.
 */
export function PeopleTiles({ people, numberOf, links = true, moreOf }: {
  people: PersonFact[]; numberOf: (name: string) => string | undefined; links?: boolean
  moreOf?: (f: PersonFact) => PersonMore[]
}) {
  const { photos, settled } = usePlayerPhotos()
  // his number stands in for a photo he does not have; while that is not known the ground stays bare, so no number comes and goes
  const known = useDataStore((s) => !s.cloud.configured) || settled
  const row = useRef<HTMLUListElement>(null), rest = useRef(0)
  const [open, setOpen] = useState(0)
  useEffect(() => () => window.clearTimeout(rest.current), [])
  if (!people.length) return null
  const n = people.length, now = Math.min(open, n - 1)
  const sideBySide = () => (row.current?.clientWidth ?? 0) >= ROW_FROM
  const later = (i: number, ms: number) => { window.clearTimeout(rest.current); rest.current = window.setTimeout(() => setOpen(i), ms) }
  const over = (i: number) => (e: PointerEvent) => { if (e.pointerType === 'mouse' && sideBySide()) later(i, REST_MS) }
  const out = (e: PointerEvent) => { if (e.pointerType === 'mouse') window.clearTimeout(rest.current) }
  return (
    <section aria-labelledby="people-title" className="@container print:break-inside-avoid">
      <h2 id="people-title" className="sr-only">本季看點</h2>
      <ul ref={row} onPointerLeave={out} style={{ '--cols': people.map((_, i) => `${i === now ? OPEN_SHARE : 1}fr`).join(' ') } as CSSProperties}
        className="people m-0 p-0 list-none grid grid-cols-6 @min-[46.25rem]:grid-cols-[var(--cols)] gap-[var(--page-gap)]">
        {people.map((f, i) => {
          const number = numberOf(f.player), lead = i === 0
          // neither a photo nor a number: the ball's seams, so the ground is not a hole in the row
          const seams = known && !number && !photos.has(f.player) && <SeamMark className="absolute text-[var(--board-lit)] opacity-[0.22] -right-12 -top-8 w-[210px]" />
          return (
            <li key={f.id} data-open={i === now ? '' : undefined} onPointerEnter={over(i)} onFocus={() => { if (sideBySide()) setOpen(i) }}
              className={cx('opens min-w-0 @min-[46.25rem]:col-span-1 @min-[46.25rem]:h-[380px]', lead ? 'col-span-6 h-[280px] @2xl:h-[380px]' : cx(n === 3 ? 'col-span-3' : 'col-span-2', 'h-[224px] @2xl:h-[300px]'))}>
              <Tile f={f} number={number} more={moreOf?.(f)} link={links}>
                <Portrait photo={photos.get(f.player)} number={known ? number : undefined} {...SHUT} opens={OPEN} width={700} className="[&>.figure]:text-[min(62cqh,calc((92-26*var(--open))*1cqw))]!" eager={lead}>{seams}</Portrait>
              </Tile>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
