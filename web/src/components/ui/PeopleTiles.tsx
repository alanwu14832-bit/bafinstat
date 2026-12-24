import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/format'
import type { PersonFact } from '../../data/people'
import { usePlayerPhotos } from '../../hooks/usePlayerPhotos'
import { useDataStore } from '../../store/data'
import { Portrait } from './Portrait'

/** How the tiles share the row: the first as wide as three on a phone; from an iPad up all of them in one row, the first the widest. */
const ROW: Record<number, string> = {
  1: '',
  2: '@2xl:grid-cols-2',
  3: '@min-[46.25rem]:grid-cols-[minmax(0,1fr)_repeat(2,minmax(0,220px))] @5xl:grid-cols-[566fr_285fr_285fr]',
  4: '@min-[46.25rem]:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,158px))] @5xl:grid-cols-[566fr_186fr_186fr_186fr]',
}
const TILE = 'relative block size-full overflow-hidden rounded-[var(--radius)] bg-[var(--board)] text-[var(--board-ink)] shadow-[var(--shadow-card)]'

function Tile({ f, number, wide, link, children }: { f: PersonFact; number?: string; wide: boolean; link: boolean; children: ReactNode }) {
  const long = f.player.length >= 5
  const body = (
    <>
      {children}
      <span aria-hidden className={cx('absolute left-3 right-1.5 flex flex-col items-start', wide ? 'bottom-[18px] @2xl:left-6 @2xl:bottom-7' : 'bottom-3 @min-[46.25rem]:left-4 @min-[46.25rem]:bottom-5 @5xl:left-6')}>
        <span className={cx('flex items-baseline whitespace-nowrap', wide ? 'gap-1.5 @2xl:gap-2' : 'gap-1 @5xl:gap-[5px]')}>
          <span className={cx('figure font-bold leading-[0.96]', wide ? 'text-[60px] @2xl:text-[88px]' : 'text-[40px] @2xl:text-[60px]')}>{f.figure}</span>
          {f.unit && <span className={cx('font-bold leading-none', wide ? 'text-[20px] @2xl:text-[28px]' : 'text-[14px] @2xl:text-[17px]')}>{f.unit}</span>}
        </span>
        <span className={cx('font-medium leading-[1.45]', wide ? 'text-[17px] @2xl:text-[20px]' : 'text-[14px]')}>
          {f.what}{f.note && <span className={cx(!wide && 'hidden @2xl:inline')}>，{f.note}</span>}
        </span>
        <span className={cx('flex flex-wrap items-baseline gap-x-2 min-w-0 max-w-full', wide && '@2xl:mt-1.5')}>
          <span className={cx('font-display font-bold leading-[1.35]', wide ? 'text-[28px] @2xl:text-[40px]' : long ? 'text-[17px] @2xl:text-[20px]' : 'text-[20px]')}>{f.player}</span>
          {number && <span className={cx('figure font-bold leading-none text-[var(--board-soft)]', wide ? 'text-[20px] @2xl:text-[28px]' : 'hidden @2xl:inline text-[17px]')}>{number}</span>}
        </span>
      </span>
    </>
  )
  const name = `${f.player}：${f.what} ${f.figure}${f.unit && ` ${f.unit}`}${f.note && `，${f.note}`}`
  return link
    ? <Link to={`/players?player=${encodeURIComponent(f.player)}&tab=${f.side === 'pitch' ? 'pitching' : 'batting'}`} aria-label={name} className={cx(TILE, 'lift')}>{body}</Link>
    : <div role="img" aria-label={name} className={TILE}>{body}</div>
}

/**
 * 總覽的四個人 (2026-12-24): one figure, what it counts, and the player lit on a dark ground (his number where he has no photo). The
 * first is the news and stands widest. Each leads to his page; `links` off for a reader the player pages are closed to.
 */
export function PeopleTiles({ people, numberOf, links = true }: { people: PersonFact[]; numberOf: (name: string) => string | undefined; links?: boolean }) {
  const { photos, loaded } = usePlayerPhotos()
  // his number stands in for a photo he does not have; while that is not known the ground stays bare, so no number comes and goes
  const known = useDataStore((s) => !s.cloud.configured) || loaded
  if (!people.length) return null
  const n = people.length
  return (
    <section aria-labelledby="people-title" className="@container print:break-inside-avoid">
      <h2 id="people-title" className="sr-only">本季看點</h2>
      <ul className={cx('m-0 p-0 list-none grid grid-cols-6 gap-[var(--page-gap)]', ROW[n] ?? ROW[4])}>
        {people.map((f, i) => {
          const wide = i === 0 || n === 2, number = numberOf(f.player)
          return (
            <li key={f.id} className={cx('min-w-0', wide ? 'col-span-6 h-[280px] @2xl:h-[380px]' : cx(n === 3 ? 'col-span-3' : 'col-span-2', 'h-[224px] @2xl:h-[300px] @min-[46.25rem]:h-[380px]'),
              n === 1 ? '' : n === 2 ? '@2xl:col-span-1' : '@min-[46.25rem]:col-span-1')}>
              <Tile f={f} number={number} wide={wide} link={links}>
                {wide ? <Portrait photo={photos.get(f.player)} number={known ? number : undefined} at={0.7} tall={1.36} top={0.08} wash="both" width={700} numberSize={number && number.length > 1 ? 0.64 : 1} eager />
                  : <Portrait photo={photos.get(f.player)} number={known ? number : undefined} at={0.52} tall={1.18} top={0.04} width={320}>
                      {/* on a phone the words start higher up on him: a little more dark for them */}
                      {photos.has(f.player) && <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent_36%,color-mix(in_srgb,var(--board)_48%,transparent)_60%)] @min-[46.25rem]:hidden" />}
                    </Portrait>}
              </Tile>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
