import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Card } from './Card'
import { cx } from '../../lib/format'
import type { Place, Running } from '../../data/playerPlaces'

/** 「並列」, 「第 2」, 「並列第 2」; a first place of his own needs no word under this title */
const said = (p: Place) => (p.place === 1 ? (p.shared ? '並列' : '') : `${p.shared ? '並列' : ''}第 ${p.place}`)

/** A long name breaks between its words, not inside one: 得點圈｜打擊率, 被打擊率｜最低. */
function Name({ text }: { text: string }) {
  const m = /^(.+)(打擊率|最低)$/.exec(text)
  return m ? <><span className="inline-block">{m[1]}</span><wbr /><span className="inline-block">{m[2]}</span></> : <>{text}</>
}

/** how many stand in a row beside the title: on an iPad, on a computer (by how many there are) */
const IPAD = [1, 1, 2, 3, 4, 3, 3, 4, 4], DESK = [1, 1, 2, 3, 4, 5, 6, 4, 4]

/** the runs as the last part of the row, behind a line of their own: from an iPad's width on, or a computer's */
const LAST = {
  ipad: '@2xl:flex-[1_0_0] @2xl:min-w-fit @2xl:flex-col @2xl:flex-nowrap @2xl:border-t-0 @2xl:border-l @2xl:pt-[9px] @2xl:pl-5',
  desk: '@5xl:flex-[1_0_0] @5xl:min-w-fit @5xl:flex-col @5xl:flex-nowrap @5xl:border-t-0 @5xl:border-l @5xl:pt-[9px] @5xl:pl-5',
}

/**
 * 全隊第一 (or 全隊前三): where he leads the team in the games shown, up to eight, each the way to that ranking with him marked; and the
 * runs he is on, which are his own and no ranking: under a line on a phone, at the end of the row on a wide screen, the name
 * first. A phone has the title on top and four across (up to three in larger type); wider, the card is one low strip, the title beside
 * the figures, however few they are. With neither a place nor a run there is no card.
 */
export function PlayerPlacesCard({ id, card, runs, href }: { id?: string; card: { title: string; items: Place[] } | null; runs: Running[]; href: (to: string) => string }) {
  if (!card && !runs.length) return null
  const items = card?.items ?? [], n = items.length, few = n <= 3
  // (four figures and more fill an iPad's row by themselves: there the runs stay under them)
  const under = n > 3 && runs.length > 0
  return (
    <Card id={id} bodyClassName="@container">
      <div className={cx('flex flex-col gap-y-[var(--card-hb)]', under ? '@2xl:grid @2xl:grid-cols-[auto_minmax(0,1fr)] @2xl:gap-x-7 @2xl:gap-y-4 @5xl:flex @5xl:flex-row' : '@2xl:flex-row @2xl:gap-x-7')}>
        <h2 className={cx('card-title text-ink whitespace-nowrap @2xl:pt-2', under && 'row-span-2')}>{card?.title ?? '連續紀錄'}</h2>
        {n > 0 && (
          <ul aria-label={card!.title} style={{ '--ipad': IPAD[n], '--desk': DESK[n] } as CSSProperties}
            className={cx('gap-y-4 @2xl:grid @2xl:flex-[var(--ipad)_1_0] @2xl:grid-cols-[repeat(var(--ipad),minmax(0,1fr))] @5xl:flex-[var(--desk)_1_0] @5xl:grid-cols-[repeat(var(--desk),minmax(0,1fr))]', few ? 'flex' : 'grid grid-cols-4')}>
            {items.map((p, i) => {
              // (a little wider than its words, for the hover and the focus ring)
              const word = said(p), cell = 'block h-full rounded-[4px] -ml-2 pl-2 pr-1'
              const inner = (
                <>
                  <span className={cx('figure block font-bold leading-[1.15] @2xl:text-[40px]', few ? 'text-[40px]' : 'text-[28px]')}>{p.value}</span>
                  <span className="block text-[14px] leading-[1.5]"><Name text={p.label} /></span>
                  {word && <span className="block text-[14px] leading-[1.45] text-ink-2">{word}</span>}
                </>
              )
              return (
                <li key={p.key} className={cx('min-w-0 border-border-strong @2xl:border-l @2xl:pl-5', few && 'flex-auto', i % 4 > 0 && 'border-l pl-3')}>
                  {p.to ? <Link to={href(p.to)} aria-label={`${p.label} ${p.value}，${p.place === 1 ? `${p.shared ? '並列' : ''}全隊第一` : `全隊${word}`}`} className={cx(cell, 'hover:bg-surface-2')}>{inner}</Link> : <div className={cell}>{inner}</div>}
                </li>
              )
            })}
          </ul>
        )}
        {runs.length > 0 && (
          <ul aria-label="連續紀錄" className={cx('flex flex-wrap gap-x-7 border-border-strong', n > 0 && 'border-t pt-3', LAST[under ? 'desk' : 'ipad'])}>
            {runs.map((r) => (
              <li key={r.key} className="flex items-baseline gap-2 text-[14px] leading-9 text-ink-2 whitespace-nowrap">
                <span>{r.label}</span><span className="text-ink"><b className="figure text-[28px]">{r.n}</b><span className="ml-1">{r.unit}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}
