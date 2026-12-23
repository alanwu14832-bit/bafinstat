import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import type { Column } from './DataTable'
import { Tabs } from './Tabs'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import type { WithNumber } from '../../data/rosterSort'

/** The stats tables' 背號 column, right after the pinned name (click it to sort by number; 球員 sorts by surname). */
export function withJerseyColumn<T>(cols: Column<T>[]): Column<WithNumber<T>>[] {
  const number: Column<WithNumber<T>> = { key: 'number' as keyof WithNumber<T> & string, header: '背號', align: 'right', sortable: true, className: 'text-ink-2', format: (v) => (v === null || v === undefined ? '—' : String(v)) }
  const all = cols as unknown as Column<WithNumber<T>>[]
  return [all[0], number, ...all.slice(1)]
}

/**
 * 精簡 view of a stats table for phones: the name (with the jersey number and any tag under it) and the few columns
 * people look up, in that order, so nothing needs a sideways scroll. The sort is the table's own and carries over.
 */
export function compactColumns<T>(cols: Column<WithNumber<T>>[], keys: string[], tag?: (row: WithNumber<T>) => ReactNode): Column<WithNumber<T>>[] {
  const [name] = cols
  const named: Column<WithNumber<T>> = {
    ...name,
    text: (v) => String(v ?? ''),
    format: (v, row) => (
      <span className="flex flex-col leading-tight">
        <span>{name.format ? name.format(v, row) : String(v ?? '')}</span>
        <span className="text-[11px] font-normal text-muted">{row.number === null ? '' : `#${row.number}`}{tag && <> {tag(row)}</>}</span>
      </span>
    ),
  }
  const byKey = new Map(cols.map((c) => [c.key as string, c]))
  return [named, ...keys.map((k) => byKey.get(k)).filter((c): c is Column<WithNumber<T>> => !!c)]
}

/** The 卡片 view's columns: the short set, with the column a link sorts by when it is not one of them. */
export function withLinked<T>(short: Column<WithNumber<T>>[], all: Column<WithNumber<T>>[], sortKey: string | null): Column<WithNumber<T>>[] {
  const linked = sortKey && !short.some((c) => c.key === sortKey) ? all.find((c) => c.key === sortKey) : undefined
  return linked ? [...short, linked] : short
}

const KEY = 'bafin.tableView'
export type TableView = 'compact' | 'full' | 'cards'
const read = (): TableView => { try { const v = localStorage.getItem(KEY); return v === 'full' || v === 'cards' ? v : 'compact' } catch { return 'compact' } }

// wider screens keep a choice of their own (a phone's 卡片 or 精簡 says nothing about an iPad)
const WIDE_KEY = 'bafin.tableView.wide'
type WideView = 'compact' | 'full'
const readWide = (): WideView => { try { return localStorage.getItem(WIDE_KEY) === 'full' ? 'full' : 'compact' } catch { return 'compact' } }

/**
 * Whether the full set of columns is wider than the table's own box (2026-12-22: an iPad showed 打擊成績 ranked by an OPS that
 * was off its right edge). The full set is drawn once and measured before the browser paints, then its width is remembered
 * for `key` (the tab, and what can change its width), so a box that changes size — a window, the menu folding, 球員快看 — is
 * only compared with it. Widths include a scroll bar, so one coming or going cannot switch the sets back and forth.
 * `snug`: a little short of room, every column still fits once the cells are 8 px narrower each (DataTable `snug`).
 */
function useOverflow(ref: RefObject<HTMLDivElement | null>, key: string | undefined, held: boolean, wantShort: boolean): { over: boolean; short: boolean; snug: boolean } {
  const [m, setM] = useState<{ key: string; need: number; slim: number; box: number } | null>(null)
  const wide = !held && !!m && m.key === key && m.need > m.box
  const snug = wide && m.slim <= m.box
  const over = wide && !snug
  const short = over && wantShort
  // what is on the page: only the full set at its usual spacing says how much room it needs
  const full = !short && !snug && !held
  useLayoutEffect(() => {
    const box = ref.current?.querySelector('table')?.parentElement
    if (key === undefined || !box) return
    const read = () => setM((was) => {
      const known = was?.key === key ? was : null
      const width = box.offsetWidth
      const need = !full ? known?.need ?? 0 : box.scrollWidth > box.clientWidth + 1 ? box.scrollWidth + width - box.clientWidth : 0
      const slim = !full ? known?.slim ?? 0 : need - 8 * (box.querySelectorAll('thead th').length - 1)
      return known && known.need === need && known.box === width ? was : { key, need, slim, box: width }
    })
    read()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null
    ro?.observe(box)
    ro?.observe(box.querySelector('table')!) // (the fonts arriving change it too)
    return () => ro?.disconnect()
  }, [ref, key, full])
  return { over, short, snug }
}

/** Phones open the stats tables in 精簡 (remembered on the device); a wider screen shows the full table wherever it fits.
 *  `cards`: this table can also be shown as 卡片 (one card a player: components/ui/StatCards) — a table that cannot
 *  shows 精簡 while the device's choice is 卡片.
 *  `fit`: names what is in the table (its `key`, so a table drawn anew is measured anew; its tab, its rows): where the full set is wider than the table's box, a wide screen draws
 *  it with narrower cells when that is enough (`snug`), else opens on the page's shorter set (`short`) with 精簡｜完整 over it; put `box` on an element round the table. `held`: the page draws
 *  the shorter set anyway (beside an open 球員快看). */
export function useTableView({ cards = false, fit, held = false }: { cards?: boolean; fit?: string; held?: boolean } = {}): { compact: boolean; cards: boolean; short: boolean; snug: boolean; box: RefObject<HTMLDivElement | null>; toggle: ReactNode } {
  const phone = useMediaQuery('(max-width: 767px)')
  const [stored, setView] = useState<TableView>(read)
  const view: TableView = stored === 'cards' && !cards ? 'compact' : stored
  const set = (v: TableView) => { setView(v); try { localStorage.setItem(KEY, v) } catch { /* storage unavailable */ } }
  const [wide, setWideView] = useState<WideView>(readWide)
  const setWide = (v: WideView) => { setWideView(v); try { localStorage.setItem(WIDE_KEY, v) } catch { /* storage unavailable */ } }
  const box = useRef<HTMLDivElement>(null)
  const { over, short, snug } = useOverflow(box, phone ? undefined : fit, held, wide === 'compact')
  return {
    compact: phone && view !== 'full',
    cards: phone && view === 'cards',
    short, snug, box,
    toggle: over ? <Tabs size="sm" aria-label="表格欄位" value={wide} onChange={setWide} items={[{ value: 'compact', label: '精簡' }, { value: 'full', label: '完整' }]} /> : phone ? <Tabs size="sm" aria-label="表格欄位" value={view} onChange={set} items={[{ value: 'compact', label: '精簡' }, { value: 'full', label: '完整' }, ...(cards ? [{ value: 'cards' as const, label: '卡片' }] : [])]} /> : null,
  }
}

/** A tag after the name in the full table (e.g. 未達門檻), the same one the 精簡 view puts under it. */
export function tagNameColumn<T>(cols: Column<WithNumber<T>>[], tag: (row: WithNumber<T>) => ReactNode): Column<WithNumber<T>>[] {
  const [name, ...rest] = cols
  return [{ ...name, text: (v) => String(v ?? ''), format: (v, row) => { const t = tag(row); return <span className="inline-flex items-center gap-1.5">{name.format ? name.format(v, row) : String(v ?? '')}{t}</span> } }, ...rest]
}

/** A rate with what it is made of (".333  2/6"), so a small sample reads as one. */
export function withFraction(text: string, num: number, den: number): ReactNode {
  return <span className="inline-flex items-baseline gap-1.5 justify-end">{text}{den > 0 && <span data-frac className="text-[11px] text-muted font-normal max-[374px]:hidden">{num}/{den}</span>}</span>
}

/** The small grey tag for a player below a ranking's minimum (his numbers are shown, but he is not ranked); with `gap`, how far
 *  below (「差 3 打席」). */
export const BelowMinimum = ({ gap }: { gap?: string } = {}) => <span title="未達門檻" className="text-[10px] font-medium text-muted border border-border rounded px-1 leading-4 whitespace-nowrap">{gap ? `差 ${gap}` : '未達門檻'}</span>

/** Marks numbers the site worked out itself (守備 lines inferred from the plate appearances). */
export const Inferred = () => <span className="text-[10px] font-medium text-[color-mix(in_srgb,var(--warning)_55%,var(--ink))] bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] rounded px-1 leading-4" title="這場沒有填守備紀錄，數字由打席紀錄推算">推定</span>
