import { useRef, type ReactNode } from 'react'
import { useRowsMove } from '../../hooks/useRowsMove'
import { cx } from '../../lib/format'

/**
 * 有長條的表 (2026-12-24): a short table to be read, not to be worked in (that is DataTable): names in the serif, one leading figure
 * in bold, and a bar on a common scale with the team's own number as a dashed line. `width` is a share of the table (the shown
 * columns fill it), a CSS length (`em` = the names' size, `nameWidth`) or nothing (what the others leave), `hide` a class that takes
 * a column out where there is no room (`max-md:hidden`, `@max-xl/card:hidden`).
 */
export interface FigureColumn<T> { key: string; head?: ReactNode; width?: number | string; align?: 'left' | 'right'; hide?: string; cell: (row: T, i: number) => ReactNode }

export function FigureTable<T>({ label, columns, rows, rowKey, onRow, rowLabel, pressed, foot, className }: {
  label: string; columns: Array<FigureColumn<T>>; rows: T[]; rowKey: (row: T) => string
  /** a click anywhere on the row; the first cell then holds the button the keyboard reaches */
  onRow?: (row: T) => void; rowLabel?: (row: T) => string
  /** the rows are a choice (賽前近況: whose balls the field shows): whether this one is picked */
  pressed?: (row: T) => boolean
  /** the last row, under a dark line (全隊…): one cell a column */
  foot?: ReactNode[]; className?: string
}) {
  const table = useRef<HTMLTableElement>(null)
  useRowsMove(table)
  const side = (c: FigureColumn<T>) => (c.align === 'left' ? 'text-left' : 'text-right')
  return (
    <table ref={table} aria-label={label} className={cx('w-full table-fixed border-separate border-spacing-0 text-ink', className)}>
      <colgroup>{columns.map((c) => <col key={c.key} className={cx('text-[17px] md:text-[20px]', c.hide)} style={{ width: typeof c.width === 'number' ? `${c.width}%` : c.width }} />)}</colgroup>
      <thead>
        <tr>{columns.map((c) => <th key={c.key} scope="col" className={cx('h-7 p-0 pb-1.5 align-bottom text-[14px] font-medium text-ink-2 whitespace-nowrap', side(c), c.hide)}>{c.head}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={rowKey(r)} data-row-key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined} className={onRow ? 'cursor-pointer hover:bg-surface-2' : undefined}>
            {columns.map((c, k) => {
              const inner = c.cell(r, i), cls = cx('h-[42px] p-0 align-middle border-t border-border-strong font-normal', side(c), c.hide)
              return k === 0
                ? <th key={c.key} scope="row" className={cls}>{onRow ? <button type="button" aria-label={rowLabel?.(r)} aria-pressed={pressed?.(r)} onClick={(e) => { e.stopPropagation(); onRow(r) }} className={cx('block w-full h-[41px] p-0 bg-transparent text-left cursor-pointer truncate', typeof c.width === 'string' && 'pr-1.5')}>{inner}</button> : inner}</th>
                : <td key={c.key} className={cls}>{inner}</td>
            })}
          </tr>
        ))}
      </tbody>
      {foot && <tfoot><tr>{foot.map((f, k) => <td key={columns[k].key} className={cx('h-[42px] p-0 align-middle border-t border-ink', side(columns[k]), columns[k].hide)}>{f}</td>)}</tr></tfoot>}
    </table>
  )
}

/** The room the longest of these names takes, in em with the space after it: six characters at most (a longer one ends in 「…」). */
export const nameEms = (names: string[]): number =>
  // (a letter of the Latin alphabet is about half a character wide)
  Number((Math.min(6, Math.max(3, ...names.map((n) => [...n].reduce((a, c) => a + (c.charCodeAt(0) < 0x2e80 ? 0.6 : 1), 0)))) + 0.6).toFixed(1))
/** The names' column where names can be long (five characters and more): its share of the table, or the room the longest of them takes when that is
 *  more. The table stands in a `@container` of its own. */
export const nameWidth = (names: string[], share: number): string => `max(${share}cqw, ${nameEms(names)}em)`

/** A name in the serif; `num`: his number before it. */
export const NameCell = ({ name, num, className }: { name: string; num?: string; className?: string }) => (
  <span className={cx('font-display font-bold text-[17px] md:text-[20px] leading-none whitespace-nowrap', className)}>
    {num !== undefined && <span className="inline-block w-8 figure text-[17px] font-semibold text-ink-2">{num}</span>}{name}
  </span>
)
/** A figure of the table; `lead`: the one the table is about (larger: a pixel up, so its foot stands on the line of the others); `soft`: a
 *  sample still small, or a count beside it. */
export const Fig = ({ children, lead, soft, className }: { children: ReactNode; lead?: boolean; soft?: boolean; className?: string }) => (
  <span className={cx('figure leading-none', lead ? 'relative -top-px text-[20px] font-bold' : 'text-[17px] font-semibold', soft && 'text-ink-2 font-medium', className)}>{children}</span>
)
const at = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / Math.max(max, 1e-9)) * 100)).toFixed(2)}%`
/** A dashed line drawn a row at a time: the dashes come a whole number to a row (`round`), so down the table it is one line. */
export const ROW_DASH = 'w-0.5 bg-[linear-gradient(var(--ink)_60%,transparent_0)] bg-[length:2px_7px] [background-repeat:no-repeat_round]'
/** The bar of one row: in the team's colour from the team's own number up, pale under it (`low`: the other way round). */
export function RefBar({ value, max, line, low, className }: { value: number; max: number; line?: number | null; low?: boolean; className?: string }) {
  const good = line === undefined || line === null || (low ? value <= line : value >= line)
  return (
    <span aria-hidden className={cx('relative block h-[42px]', className)}>
      <span data-bar={good ? 'ours' : 'pale'} className="absolute left-0 top-3 h-[18px]" style={{ width: at(value, max), background: good ? 'var(--ours)' : 'var(--ours-pale)' }} />
      {line !== undefined && line !== null && <span data-line="row" className={cx('absolute -top-px bottom-0', ROW_DASH)} style={{ left: at(line, max) }} />}
    </span>
  )
}
/** The bar column's head: what the dashed line is, over the line. */
export const RefHead = ({ line, max, children }: { line: number; max: number; children: ReactNode }) => (
  <span className="relative block h-[1.5em]"><span className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left: at(line, max) }}>{children}</span></span>
)
