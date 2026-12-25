import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useInView } from 'framer-motion'
import type { Strikeout } from '../../data/strikeouts'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { KCard, Plate } from './Plate'

export interface KRow { name: string; cards: Strikeout[] }

/** Past this many for one pitcher the whole wall is hung with the smaller card. */
const LARGE_UP_TO = 24
/** The places one pitcher gets: his older strikeouts are summed on a first plate (+N). */
const PLACES = 30
/** How many pitchers the wall takes as it is, and how many it shows once it does not. */
const ROWS = 10, FIRST = 6

/** One pitcher's places on the wall: how many older ones the first plate sums, and the cards after it. */
export function wallCards(cards: Strikeout[]): { older: number; shown: Strikeout[] } {
  if (cards.length <= PLACES) return { older: 0, shown: cards }
  // (the sum takes two cards' room)
  const shown = cards.slice(-(PLACES - 2))
  return { older: cards.length - shown.length, shown }
}

/** the wall has been hung since the site was opened */
let hungBefore = false
/** The cards are hung as the wall comes into view, once: 'waiting' (none up yet), 'hang', or false: they hang there. */
function useHang(wall: { current: HTMLElement | null }): 'waiting' | 'hang' | false {
  const reduced = usePrefersReducedMotion()
  const [wanted] = useState(() => !hungBefore && typeof IntersectionObserver !== 'undefined')
  const seen = useInView(wall, { once: true, amount: 0.15 })
  useEffect(() => { if (seen) hungBefore = true }, [seen])
  return wanted && !reduced && (seen ? 'hang' : 'waiting')
}

/**
 * 三振牌 (2026-12-24): a card a strikeout, hung in the order they came, as fans hang them on the outfield wall — turned round for a
 * batter who took the third strike. A row a pitcher, the most first; a row opens him. A long season stays about a screen: smaller
 * cards, the last 28 of a pitcher with the older ones summed, and the six with the most until the reader asks for the rest.
 */
export function KWall({ rows, onPick, id }: { rows: KRow[]; onPick: (name: string) => void; id?: string }) {
  const wall = useRef<HTMLElement>(null), hang = useHang(wall)
  const [all, setAll] = useState(false)
  const total = rows.reduce((a, r) => a + r.cards.length, 0)
  if (!total) return null
  const small = rows.some((r) => r.cards.length > LARGE_UP_TO)
  const folds = rows.length > (small ? FIRST + 1 : ROWS), shown = folds && !all ? rows.slice(0, FIRST) : rows
  // the names' column fits the longest of them (five characters are not rare), the counts' three figures once somebody has them
  const cols = { '--name': Math.min(6, Math.max(...rows.map((r) => [...r.name].length))), '--n': rows.some((r) => r.cards.length > 99) ? '52px' : '36px' } as CSSProperties
  return (
    <section ref={wall} id={id} data-board aria-label={`${total} 次三振`} className="lead @container/wall border-t border-[var(--board-line)] mt-[calc(-1*var(--page-gap))] scroll-mt-[calc(var(--topbar-h)-var(--bars-top))]">
      <div className="lead-in pt-[22px] pb-6 @5xl/wall:pt-6 @5xl/wall:pb-7">
        <div className="flex items-end justify-between gap-x-4 gap-y-2 flex-wrap mb-4">
          <h2 className="font-display font-bold text-[28px] leading-[1.25]"><span className="figure mr-[.18em]">{total}</span>次三振</h2>
          <span className="flex items-center gap-x-3.5 text-[14px] text-[var(--board-soft)]">
            <span className="inline-flex items-center gap-1.5"><KCard size="s" />揮棒</span>
            <span className="inline-flex items-center gap-1.5"><KCard size="s" called />沒揮棒</span>
          </span>
        </div>
        <ul style={cols} className={cx('grid grid-cols-1', shown.length > 1 && '@2xl/wall:grid-cols-2 @2xl/wall:gap-x-10')}>
          {shown.map((r) => {
            const called = r.cards.filter((c) => c.called).length, { older, shown: cards } = wallCards(r.cards)
            return (
              <li key={r.name} data-row-key={r.name} className="border-t border-[var(--board-line)]">
                <button type="button" onClick={() => onPick(r.name)}
                  className={cx('group/k w-full grid grid-cols-[max(88px,calc(var(--name)*17px+9px))_minmax(0,1fr)_var(--n)] @5xl/wall:grid-cols-[max(100px,calc(var(--name)*20px+14px))_minmax(0,1fr)_var(--n)] items-start py-[9px] bg-transparent text-left cursor-pointer', small && 'min-h-11',
                    // (one pitcher alone has the whole width: his count stays beside his cards)
                    rows.length === 1 && '@2xl/wall:grid-cols-[max(100px,calc(var(--name)*20px+14px))_auto_auto]! justify-start gap-x-0 @2xl/wall:[&>:last-child]:pl-6')}>
                  <span className={cx('font-display font-bold text-[17px] @5xl/wall:text-[20px] truncate group-hover/k:underline underline-offset-4 decoration-1', small ? 'leading-6 @5xl/wall:leading-8' : 'leading-8 @5xl/wall:leading-10')}>{r.name}</span>
                  <span aria-hidden className={cx('flex flex-wrap', small ? 'gap-[3px] @5xl/wall:gap-1' : 'gap-1')}>
                    {older > 0 && <Plate tone="slot" className={cx('figure! text-[14px] text-[var(--board-soft)] rounded-[3px]!', small ? 'w-[39px] h-6 @5xl/wall:w-[52px] @5xl/wall:h-8' : 'w-[52px] h-8')}>+{older}</Plate>}
                    {cards.map((c, i) => <KCard key={i} style={hang ? { '--i': (i * Math.min(1, 16 / cards.length)).toFixed(2) } as CSSProperties : undefined} called={c.called} size={small ? 's' : 'm'} className={cx(hang === 'hang' && 'k-hang', hang === 'waiting' && 'opacity-0 print:opacity-100', small ? '@5xl/wall:w-6 @5xl/wall:h-8' : '@5xl/wall:w-[30px] @5xl/wall:h-10 @5xl/wall:rounded-[4px] @5xl/wall:text-[28px]')} />)}
                  </span>
                  <span className={cx('figure font-bold text-[28px] text-right', small ? 'leading-6 @5xl/wall:leading-8' : 'leading-8 @5xl/wall:leading-10')}>{r.cards.length}<span className="sr-only"> 次三振{called > 0 && `，${called} 次沒揮棒`}</span></span>
                </button>
              </li>
            )
          })}
        </ul>
        {folds && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-3 h-11 px-4 rounded-full bg-[var(--board-plate)] text-[14px] font-medium cursor-pointer">{all ? '收起' : `再看 ${rows.length - FIRST} 位`}</button>}
      </div>
    </section>
  )
}
