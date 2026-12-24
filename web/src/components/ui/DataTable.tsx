import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { cx } from '../../lib/format'
import { EmptyState } from './EmptyState'
import { StatHint } from './StatHint'
import { hintFor } from '../../data/glossary'
import { EdgeFade, useMoreRight } from './ScrollFade'
import { boxHeight } from '../../lib/boxHeight'

export type Align = 'left' | 'center' | 'right'

export interface Column<Row> {
  key: keyof Row & string
  header: ReactNode
  align?: Align
  /** Format the cell value. Receives the raw value and the row. */
  format?: (value: Row[keyof Row], row: Row) => ReactNode
  /** Every column sorts by default; pass false to opt out. */
  sortable?: boolean
  width?: number | string
  /** Extra class on cells (e.g. font-medium for a name column). */
  className?: string
  /** Plain text of the cell for 匯出 CSV, when `format` draws more than text (a rate with its fraction). */
  text?: (value: Row[keyof Row], row: Row) => string
  /** glossary entry (data/glossary) of the header's explanation, when the header's own is the other side's (投手的 R is 失分: 'pR') */
  hint?: string
}

export interface DataTableProps<Row> {
  columns: Column<Row>[]
  /** every column there is, when `columns` is a short set of them: the one the table is sorted by is then always drawn, at
   *  the end when the short set leaves it out (a link to 盜壘, a sort picked in 完整) */
  all?: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row, index: number) => string
  onRowClick?: (row: Row) => void
  footer?: Partial<Record<keyof Row & string, ReactNode>>
  emptyTitle?: string
  emptyDescription?: string
  /** Max height; header stays sticky inside the scroll container. A number is where the box ends about (lib/boxHeight): all of a
   *  table that is only a little taller, else the middle of a row. */
  maxHeight?: number | string
  defaultSort?: { key: keyof Row & string; dir: 'asc' | 'desc' }
  dense?: boolean
  /** the short column sets (精簡): narrower cells on a phone, so the last column is on the screen too */
  tight?: boolean
  /** narrower cells at every width: every column, where that is all it takes to fit them (useTableView `snug`) */
  snug?: boolean
  /** Scroll the sorted column into view on open (the table was reached from a link that picked it). */
  revealSort?: boolean
  /** rowKey of a row to mark and scroll to (a player's tile linked here: 「看全隊排行」 shows where he stands) */
  highlightKey?: string
  /** false: mark the highlighted row without scrolling to it (a live table that changes under the reader: 即時比分);
   *  'nearest': scroll only as far as it takes to show it, each time it changes (球員快看 stepping with ↑ ↓) */
  scrollToHighlight?: boolean | 'nearest'
  /** told the row keys in the order shown, whenever the sort changes (球員快看's 上一位／下一位 follow the table) */
  onOrder?: (keys: string[]) => void
  className?: string
}

const alignCls: Record<Align, string> = { left: 'text-left', center: 'text-center', right: 'text-right' }

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : -1
  if (b === null || b === undefined) return 1
  if (typeof a === 'number' || typeof b === 'number') return Number(a) - Number(b)
  return String(a ?? '').localeCompare(String(b ?? ''), 'zh-Hant')
}

/**
 * Sortable table: click any header to sort (desc → asc → off). Hairline rows, no zebra, sticky header; numbers are tabular so columns line up.
 * The first column is pinned so names stay visible while wide stat tables scroll sideways.
 */
export function DataTable<Row extends object>({
  columns: given, all, rows, rowKey, onRowClick, footer, emptyTitle = '沒有資料', emptyDescription, maxHeight, defaultSort, dense, tight, snug, revealSort, highlightKey, scrollToHighlight = true, onOrder, className,
}: DataTableProps<Row>) {
  const [sort, setSort] = useState(defaultSort ?? null)
  const extra = sort && all && !given.some((c) => c.key === sort.key) ? all.find((c) => c.key === sort.key) : undefined
  const columns = extra ? [...given, extra] : given
  const scroller = useRef<HTMLDivElement>(null)
  const moreRight = useMoreRight(scroller)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const { key, dir } = sort
    // Blanks ("—", e.g. ERA with no innings) stay at the bottom whichever way the column is sorted.
    const blank = (v: unknown) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))
    return [...rows].sort((a, b) => {
      const x = a[key], y = b[key]
      if (blank(x) || blank(y)) return blank(x) === blank(y) ? 0 : blank(x) ? 1 : -1
      return compare(x, y) * (dir === 'asc' ? 1 : -1)
    })
  }, [rows, sort])

  // The box ends in the middle of a row, or holds the whole table (written on the element, before the row below is brought into view:
  // that one goes by the box's height).
  useLayoutEffect(() => {
    const box = scroller.current, table = box?.querySelector('table')
    if (!box || !table || typeof maxHeight !== 'number') return
    const read = () => {
      const h = boxHeight(maxHeight, table.tHead?.offsetHeight ?? 0, table.tFoot?.offsetHeight ?? 0, [...(table.tBodies[0]?.rows ?? [])].map((r) => r.offsetHeight))
      box.style.maxHeight = h === undefined ? 'none' : `${h + box.offsetHeight - box.clientHeight}px`
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(table)
    return () => ro.disconnect()
  }, [maxHeight, sorted])

  // On a narrow screen a column such as ERA sits far to the right; bring it next to the pinned name column.
  useLayoutEffect(() => {
    const box = scroller.current
    const th = box?.querySelector<HTMLElement>('th[aria-sort]')
    if (!revealSort || !box || !th) return
    const pinned = box.querySelector<HTMLElement>('th')?.offsetWidth ?? 0
    if (th.offsetLeft + th.offsetWidth <= box.clientWidth) return
    box.scrollLeft = Math.max(0, th.offsetLeft - pinned - 24)
  }, [revealSort])

  // bring the highlighted row into view inside the table (and the table into view on the page)
  useLayoutEffect(() => {
    if (!highlightKey || !scrollToHighlight) return
    const box = scroller.current
    const row = box?.querySelector<HTMLElement>('tr[data-highlight]')
    if (!box || !row) return
    if (scrollToHighlight === 'nearest') {
      // inside the table only (the page stays where it is: the row may have been picked from a chart far above)
      const head = box.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0, foot = box.querySelector<HTMLElement>('tfoot')?.offsetHeight ?? 0
      const top = row.offsetTop - head, bottom = row.offsetTop + row.offsetHeight + foot
      if (top < box.scrollTop) box.scrollTop = top
      else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
      return
    }
    requestAnimationFrame(() => row.scrollIntoView({ block: 'center', behavior: 'auto' }))
  }, [highlightKey, scrollToHighlight])

  const orderRef = useRef(onOrder)
  useEffect(() => { orderRef.current = onOrder })
  const orderKey = sorted.map((r, i) => rowKey(r, i)).join('\u0000')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { orderRef.current?.(orderKey ? orderKey.split('\u0000') : []) }, [orderKey])

  const toggleSort = (key: keyof Row & string) =>
    setSort((s) => (s && s.key === key ? (s.dir === 'desc' ? { key, dir: 'asc' } : null) : { key, dir: 'desc' }))

  // (on paper narrower: a box score's last column was cut off at the edge of an A4 sheet, 2026-12-24)
  const cellPad = cx(snug ? 'px-2' : 'px-3', dense ? 'py-1.5' : 'py-2.5', tight && 'max-md:px-1.5', 'print:px-1.5')
  const first = cx('pl-[var(--table-x)] print:pl-[var(--table-x)]', tight && 'max-md:pl-3'), last = cx('pr-[var(--table-x)] print:pr-[var(--table-x)]', tight && 'max-md:pr-3')
  const pin = (i: number) => (i === 0 ? 'sticky left-0 z-[1] bg-inherit' : '')

  return (
    <div className="relative min-w-0">
    <div ref={scroller} className={cx('overflow-x-auto overflow-y-auto scroll-x', className)} style={{ maxHeight }}>
      <span role="status" aria-live="polite" className="sr-only">{sort ? `依 ${String(columns.find((c) => c.key === sort.key)?.header ?? sort.key)} ${sort.dir === 'asc' ? '升冪' : '降冪'}排序` : ''}</span>
      <table className="w-full border-collapse text-[13px] tnum whitespace-nowrap">
        <thead className="sticky top-0 z-[2] bg-surface">
          <tr className="border-b border-border">
            {columns.map((col, i) => {
              const active = sort?.key === col.key
              const sortable = col.sortable !== false
              const align = col.align ?? 'left'
              return (
                <th
                  key={col.key}
                  scope="col"
                  style={{ width: col.width }}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={cx('text-[12px] font-medium h-9', active ? 'text-ink' : 'text-muted', cellPad, 'py-0', alignCls[align], i === 0 && 'sticky left-0 z-[1] bg-surface', i === 0 && first, i === columns.length - 1 && last,
                    sortable && 'cursor-pointer select-none hover:text-ink active:opacity-60')}
                  onClick={sortable ? () => toggleSort(col.key) : undefined}
                  // keyboard: Enter / Space on the focused header name (the stat hint) sorts too; a header without a
                  // hint is focusable itself
                  onKeyDown={sortable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSort(col.key) } } : undefined}
                  tabIndex={sortable && !hintFor(col.hint ?? col.header) ? 0 : undefined}
                  title={sortable ? '點一下（或按 Enter）排序' : undefined}
                >
                  <span className={cx('inline-flex items-center gap-1', align === 'right' && 'flex-row-reverse')}>
                    <StatHint label={col.hint ?? col.header}>{col.header}</StatHint>
                    {sortable && active && (sort.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                  </span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody key={sort ? `${String(sort.key)}-${sort.dir}` : 'unsorted'}>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                <EmptyState title={emptyTitle} description={emptyDescription} compact />
              </td>
            </tr>
          ) : (
            sorted.map((row, i) => (
              <tr
                key={rowKey(row, i)}
                data-row-key={onRowClick ? rowKey(row, i) : undefined}
                data-highlight={highlightKey !== undefined && rowKey(row, i) === highlightKey ? '' : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(row) } : undefined}
                // (the marked row gets its tint instead of bg-surface: two background utilities on one row, and the
                // stylesheet's order would decide which one shows)
                className={cx('border-b border-border last:border-b-0 transition-colors duration-[var(--dur-fast)] motion-reduce:transition-none', onRowClick && 'cursor-pointer active:bg-surface-3/70',
                  highlightKey !== undefined && rowKey(row, i) === highlightKey ? 'bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface))] hover:bg-[color-mix(in_srgb,var(--accent)_20%,var(--surface))] [&>td]:font-semibold' : 'bg-surface hover:bg-surface-2')}
              >
                {columns.map((col, ci) => (
                  <td key={col.key} className={cx(cellPad, alignCls[col.align ?? 'left'], 'text-ink', pin(ci), ci === 0 && first, ci === columns.length - 1 && last, col.className)}>
                    {col.format ? col.format(row[col.key], row) : String(row[col.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {footer && (
          <tfoot className="sticky bottom-0 z-[2]">
            <tr className="bg-surface-2 border-t border-border font-medium">
              {columns.map((col, ci) => (
                <td key={col.key} className={cx(cellPad, alignCls[col.align ?? 'left'], 'text-ink text-[12px]', pin(ci), ci === 0 && first, ci === columns.length - 1 && last)}>
                  {footer[col.key] ?? ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
    {/* more columns to the right: the edge fades until the last one is in view */}
    <EdgeFade show={moreRight} />
    </div>
  )
}
