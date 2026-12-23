import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { Column } from './DataTable'
import { EmptyState } from './EmptyState'
import { Select } from './Select'
import { cx } from '../../lib/format'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'

export interface StatCardsProps<Row> {
  /** the 精簡 columns (jerseyColumn compactColumns): the name, then the sample (PA, IP, TC), then the numbers shown large */
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row, index: number) => string
  defaultSort?: { key: string; dir: 'asc' | 'desc' }
  onRowClick?: (row: Row) => void
  highlightKey?: string
  /** the team's own numbers by column key: the dashed mark on each card's bar */
  team?: object
  onOrder?: (keys: string[]) => void
  /** the columns where less is better (ERA, E …): picking one puts the lowest first, as the places are numbered */
  lowFirst?: readonly string[]
  /** a card the address points at (?hl=, 「看全隊排行」 on a player's tile): brought to the middle of the screen */
  scrollTo?: string
  emptyTitle?: string
}

/** up to this many cards travel to their new places when the order changes */
const MOVING_CARDS = 40
const blank = (v: unknown) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * 卡片 view of a stats table on a phone (2026-12-17, design C): one card a player — his place in the order, the name,
 * the sample, the numbers large, and a bar of the sorted number with the team's own as a dashed mark. The order is
 * picked from a dropdown (the columns shown); blanks stay last, like the table.
 */
export function StatCards<Row extends object>({ columns, rows, rowKey, defaultSort, onRowClick, highlightKey, team, onOrder, lowFirst = [], scrollTo, emptyTitle = '沒有資料' }: StatCardsProps<Row>) {
  const reduced = usePrefersReducedMotion()
  const list = useRef<HTMLOListElement | null>(null)
  const [name, sample, ...figures] = columns
  const sortable = columns.slice(1)
  const first = sortable.some((c) => c.key === defaultSort?.key) ? defaultSort!.key : (figures[figures.length - 1] ?? sample)?.key
  const [key, setKey] = useState<string>(first ?? '')
  const dirOf = (k: string): 'asc' | 'desc' => (lowFirst.includes(k) ? 'asc' : 'desc')
  const [dir, setDir] = useState<'asc' | 'desc'>(sortable.some((c) => c.key === defaultSort?.key) ? defaultSort!.dir : dirOf(first ?? ''))
  // another column set (基本 → 進階) may not have the sorted column
  const sortKey = sortable.some((c) => c.key === key) ? key : first ?? ''
  const get = (r: Row, k: string) => (r as Record<string, unknown>)[k]

  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const x = get(a, sortKey), y = get(b, sortKey)
    if (blank(x) || blank(y)) return blank(x) === blank(y) ? 0 : blank(x) ? 1 : -1
    return (Number(x) - Number(y)) * (dir === 'asc' ? 1 : -1)
  }), [rows, sortKey, dir])

  const orderRef = useRef(onOrder)
  useEffect(() => { orderRef.current = onOrder })
  const orderKey = sorted.map((r, i) => rowKey(r, i)).join('\u0000')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { orderRef.current?.(orderKey ? orderKey.split('\u0000') : []) }, [orderKey])

  const sortCol = sortable.find((c) => c.key === sortKey)
  const teamLine = team as Record<string, unknown> | undefined
  const teamValue = num(teamLine?.[sortKey])
  const best = Math.max(0, ...sorted.map((r) => num(get(r, sortKey)) ?? 0))
  // the team's number is a mark on the bars only where it is a rate (it then lies among the players'); a count's team
  // line is the sum of them all and would flatten every bar
  const teamMark = teamValue !== null && teamValue >= 0 && teamValue <= best + 1e-9 ? teamValue : null
  const top = best * 1.08
  const show = (c: Column<Row>, r: Row) => (c.format ? c.format(get(r, c.key) as Row[keyof Row], r) : String(get(r, c.key) ?? ''))
  // (the team line may not have every column: a blank, not a broken card)
  const showTeam = (c: Column<Row>) => (get(team as Row, c.key) === undefined ? '—' : show(c, team as Row))

  // the card a link points at, once
  useEffect(() => {
    if (!scrollTo) return
    const card = [...(list.current?.querySelectorAll<HTMLElement>('[data-row-key]') ?? [])].find((c) => c.dataset.rowKey === scrollTo)
    if (card) requestAnimationFrame(() => card.scrollIntoView({ block: 'center', behavior: 'auto' }))
  }, [scrollTo])

  // four numbers on a card (a tile's own column beside the short set): no room for the small 21/36 beside a rate
  const crowded = figures.length > 3 ? '[&_[data-frac]]:hidden' : ''
  // (a long list stays still: forty cards all moving is noise, and work for a phone)
  const moves = !reduced && sorted.length <= MOVING_CARDS
  if (!name) return null
  return (
    <div className="flex flex-col gap-2.5 px-3 pt-3 pb-4 bg-surface-2/60">
      <div className="flex items-center gap-2">
        <Select size="sm" label="排序" aria-label="卡片排序" value={sortKey} onChange={(e) => { setKey(e.target.value); setDir(dirOf(e.target.value)) }} options={sortable.map((c) => ({ value: c.key, label: String(c.header) }))} className="flex-1 min-w-0" />
        <button type="button" onClick={() => setDir((d) => (d === 'desc' ? 'asc' : 'desc'))} aria-label={dir === 'desc' ? '現在由大到小，改成由小到大' : '現在由小到大，改成由大到小'}
          className="size-10 shrink-0 inline-flex items-center justify-center rounded-[var(--radius-sm)] bg-surface text-ink-2 ring-1 ring-[var(--border)] cursor-pointer active:bg-surface-3">
          {dir === 'desc' ? <ArrowDown className="size-4" /> : <ArrowUp className="size-4" />}
        </button>
      </div>
      {sorted.length === 0 ? <EmptyState title={emptyTitle} compact /> : (
        <ol ref={list} className="flex flex-col gap-2.5" role="list">
          {sorted.map((r, i) => {
            const k = rowKey(r, i)
            const v = num(get(r, sortKey))
            const on = highlightKey !== undefined && k === highlightKey
            const inner = (
              <>
                <span className="flex items-start gap-2.5">
                  <span className={cx('figure text-[13px] font-bold w-5 shrink-0 pt-0.5', blank(get(r, sortKey)) ? 'text-muted' : i < 3 ? 'text-accent-text' : 'text-muted')}>{blank(get(r, sortKey)) ? '–' : i + 1}</span>
                  <span className="min-w-0 flex-1 text-[15px] font-semibold text-ink">{show(name, r)}</span>
                  {sample && <span className="shrink-0 text-[12px] text-muted pt-0.5"><span className="figure text-ink-2">{show(sample, r)}</span> {String(sample.header)}</span>}
                </span>
                <span className={cx('grid gap-1.5 pl-[30px]', crowded)} style={{ gridTemplateColumns: `repeat(${Math.max(1, figures.length)}, minmax(0, 1fr))` }}>
                  {figures.map((c) => (
                    <span key={c.key} className="min-w-0 flex flex-col">
                      <span className="text-[11px] text-muted truncate">{String(c.header)}</span>
                      <span className={cx('figure text-[22px] font-bold leading-tight', c.key === sortKey ? 'text-accent-text' : 'text-ink')}>{show(c, r)}</span>
                    </span>
                  ))}
                </span>
                {v !== null && v >= 0 && top > 0 && (
                  <span aria-hidden className="relative block h-1.5 ml-[30px] rounded-full bg-surface-3">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${Math.min(100, (v / top) * 100)}%` }} />
                    {teamMark !== null && <span className="absolute -top-[3px] h-3 border-l-2 border-dashed border-ink-2" style={{ left: `${Math.min(100, (teamMark / top) * 100)}%` }} />}
                  </span>
                )}
              </>
            )
            const cls = cx('w-full text-left flex flex-col gap-2 rounded-[16px] px-3.5 py-3 shadow-[var(--shadow-sm)]', on ? 'bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface))]' : 'bg-surface')
            return (
              // a new order: each card travels to its new place, so the eye can follow who went up and who went down
              <motion.li key={k} layout={moves ? 'position' : false} transition={{ type: 'spring', visualDuration: 0.38, bounce: 0.1 }}>
                {onRowClick
                  ? <button type="button" data-row-key={k} data-highlight={on ? '' : undefined} onClick={() => onRowClick(r)} className={cx(cls, 'cursor-pointer active:bg-surface-3')}>{inner}</button>
                  : <div data-highlight={on ? '' : undefined} className={cls}>{inner}</div>}
              </motion.li>
            )
          })}
        </ol>
      )}
      {/* 球隊合計, as the table's last row (the user's list, item 10): the same numbers, and the dashed mark explained */}
      {team && sorted.length > 0 && (
        <div data-testid="team-card" className="flex flex-col gap-2 rounded-[16px] px-3.5 py-3 bg-surface-3/60 ring-1 ring-[var(--border)]">
          <span className="flex items-start gap-2.5">
            <span aria-hidden className="w-5 shrink-0" />
            <span className="min-w-0 flex-1 text-[15px] font-semibold text-ink">球隊合計</span>
            {sample && <span className="shrink-0 text-[12px] text-muted pt-0.5"><span className="figure text-ink-2">{showTeam(sample)}</span> {String(sample.header)}</span>}
          </span>
          <span className="grid gap-1.5 pl-[30px]" style={{ gridTemplateColumns: `repeat(${Math.max(1, figures.length)}, minmax(0, 1fr))` }}>
            {figures.map((c) => (
              <span key={c.key} className="min-w-0 flex flex-col">
                <span className="text-[11px] text-muted truncate">{String(c.header)}</span>
                <span className={cx('figure text-[22px] font-bold leading-tight', c.key === sortKey ? 'text-accent-text' : 'text-ink')}>{showTeam(c)}</span>
              </span>
            ))}
          </span>
          {teamMark !== null && sortCol && (
            <span className="flex items-center gap-1.5 pl-[30px] text-[12px] text-muted">
              <span aria-hidden className="h-3 border-l-2 border-dashed border-ink-2" />虛線是全隊 {String(sortCol.header)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
