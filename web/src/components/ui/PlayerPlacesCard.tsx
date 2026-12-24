import { Link } from 'react-router-dom'
import { Card } from './Card'
import { cx } from '../../lib/format'
import type { Place, Running } from '../../data/playerPlaces'

/** 「並列」, 「第 2」, 「並列第 2」; a first place of his own needs no word under this title */
const said = (p: Place) => (p.place === 1 ? (p.shared ? '並列' : '') : `${p.shared ? '並列' : ''}第 ${p.place}`)

/** beside 數據 on a computer the figures stand on that card's lines: as many across as fill its rows */
const BESIDE = ['', '@min-[1100px]/pair:grid-cols-1', '@min-[1100px]/pair:grid-cols-2', '@min-[1100px]/pair:grid-cols-3', '@min-[1100px]/pair:grid-cols-4']

/**
 * 全隊第一 (or 全隊前三): where he leads the team in the games shown, four across on a phone and up to eight in all, each the way to
 * that ranking with him marked; the runs he is on under them. With neither a place nor a run there is no card.
 */
export function PlayerPlacesCard({ id, card, runs, rows, href }: { id?: string; card: { title: string; items: Place[] } | null; runs: Running[]; /** how many rows 數據 has beside it */ rows: 2 | 3; href: (to: string) => string }) {
  if (!card && !runs.length) return null
  const items = card?.items ?? []
  return (
    <Card id={id} title={card?.title ?? '連續紀錄'} bodyClassName="@container flex flex-col gap-5">
      {items.length > 0 && (
        <ul className={cx('grid grid-cols-4 @2xl:grid-cols-8 gap-y-4 @min-[1100px]/pair:gap-x-5 @min-[1100px]/pair:gap-y-0', BESIDE[Math.ceil(items.length / rows)])} aria-label={card!.title}>
          {items.map((p, i) => {
            const word = said(p), cell = 'block h-full rounded-[4px] pr-1'
            const inner = (
              <>
                <span className="figure block font-bold text-[28px] leading-[1.15]">{p.value}</span>
                <span className="block text-[14px] leading-[1.5]">{p.label}</span>
                {/* (beside 數據 the line stays without a word too: its rules then run on into that card's) */}
                <span className={cx('text-[14px] leading-[1.45] text-ink-2', word ? 'block' : 'hidden @min-[1100px]/pair:block')}>{word || '\u00a0'}</span>
              </>
            )
            return (
              <li key={p.key} className={cx('min-w-0 border-border-strong @min-[1100px]/pair:border-l-0 @min-[1100px]/pair:border-t @min-[1100px]/pair:pl-0 @min-[1100px]/pair:pt-2.5 @min-[1100px]/pair:pb-3.5', i % 4 > 0 && 'border-l pl-3', i % 4 === 0 && i % 8 > 0 && '@2xl:border-l @2xl:pl-3')}>
                {p.to ? <Link to={href(p.to)} aria-label={`${p.label} ${p.value}，${p.place === 1 ? `${p.shared ? '並列' : ''}全隊第一` : `全隊${word}`}`} className={cx(cell, 'hover:bg-surface-2')}>{inner}</Link> : <div className={cell}>{inner}</div>}
              </li>
            )
          })}
        </ul>
      )}
      {runs.length > 0 && (
        <ul className={cx('flex flex-wrap gap-x-7 gap-y-2', items.length > 0 && 'border-t border-border-strong pt-3.5')} aria-label="連續紀錄">
          {runs.map((r) => <li key={r.key} className="flex items-baseline gap-2 text-[14px] text-ink-2"><span>{r.label}</span><span className="text-ink"><b className="figure text-[28px] leading-none">{r.n}</b><span className="ml-1">{r.unit}</span></span></li>)}
        </ul>
      )}
    </Card>
  )
}
