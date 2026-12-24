import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search, X } from 'lucide-react'
import { Sheet } from './Sheet'
import { PlateBadge } from './Scoreboard'
import { Badge } from './Badge'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'

/** One player in the picker: what the row shows. `pos` are his positions (primary first) for the position chips. */
export interface PickerRow {
  name: string
  number?: string
  sub: string
  pos: (string | undefined)[]
  stats: string[]
  /** no plate appearance or inning yet (the stats read 無打席) */
  idle?: boolean
  registered?: boolean
}

type Group = 'all' | 'P' | 'C' | 'IF' | 'OF'
const GROUPS: { value: Group; label: string }[] = [{ value: 'all', label: '全部' }, { value: 'P', label: '投手' }, { value: 'C', label: '捕手' }, { value: 'IF', label: '內野' }, { value: 'OF', label: '外野' }]
const GROUP_OF: Record<string, Exclude<Group, 'all'>> = { P: 'P', C: 'C', '1B': 'IF', '2B': 'IF', '3B': 'IF', SS: 'IF', IF: 'IF', LF: 'OF', CF: 'OF', RF: 'OF', OF: 'OF' }
/** Whether a player plays in a group of positions (his primary or his second position). */
export const inGroup = (pos: (string | undefined)[], g: Group) => g === 'all' || pos.some((p) => !!p && GROUP_OF[p] === g)
/** Search by name (any part) or jersey number (from its start: 「1」 finds 1, 10–19, not 21). */
export const matches = (r: Pick<PickerRow, 'name' | 'number'>, q: string) => {
  const t = q.trim()
  return !t || r.name.includes(t) || (r.number ?? '').startsWith(t)
}

/**
 * 換球員 (2026-12-05, the user: the old list opened at the bottom of the card, far from the name, and was hard to use):
 * a picker that opens where the name is — a dropdown under it on a computer, a sheet from the bottom on a phone. The
 * search field takes the focus on a computer (not on a phone, where it would bring the keyboard up over the list), the
 * position chips narrow the list, ↑ ↓ move and Enter picks, Escape closes. `toolbar` sits under the chips (the sort
 * toggle, the 報名名單 view), `footer` at the bottom (報名名單, 編輯名單).
 */
export function PlayerPicker({ open, onClose, anchor, rows, selected, onChoose, toolbar, footer, emptyText = '沒有符合的球員', total }: {
  open: boolean
  onClose: () => void
  anchor: RefObject<HTMLElement | null>
  rows: PickerRow[]
  selected?: string
  onChoose: (name: string) => void
  toolbar?: ReactNode
  footer?: ReactNode
  emptyText?: string
  /** the whole roster's size, for 「12 / 17 人」 */
  total: number
}) {
  const wide = useMediaQuery('(min-width: 640px)')
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<Group>('all')
  const [at, setAt] = useState(-1)
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number } | null>(null)

  const shown = useMemo(() => rows.filter((r) => matches(r, q) && inGroup(r.pos, group)), [rows, q, group])
  const counts = useMemo(() => Object.fromEntries(GROUPS.map((g) => [g.value, rows.filter((r) => inGroup(r.pos, g.value)).length])), [rows])

  // each opening starts clean, on the player shown now
  useEffect(() => {
    if (!open) return
    setQ(''); setGroup('all')
    setAt(Math.max(0, rows.findIndex((r) => r.name === selected)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => { if (open) setAt(q || group !== 'all' ? 0 : Math.max(0, shown.findIndex((r) => r.name === selected))) }, [q, group]) // eslint-disable-line react-hooks/exhaustive-deps
  // the row in hand stays in view
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.scrollIntoView?.({ block: 'nearest' }) }, [at, open, wide])

  // the computer's dropdown: under the name, kept there while the page scrolls
  const place = () => {
    const r = anchor.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(480, window.innerWidth - 16)
    const top = r.bottom + 8
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top, width, maxH: Math.max(260, window.innerHeight - top - 16) })
  }
  useLayoutEffect(() => {
    if (!open || !wide) return
    // too little room under the name: bring it up first
    const r = anchor.current?.getBoundingClientRect()
    if (r && window.innerHeight - r.bottom < 420) window.scrollBy({ top: r.top - 96 })
    place()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wide])
  // the search takes the focus once there is a box to focus: the first time, the panel is only drawn when its place is known
  const drawn = open && wide && !!pos
  useLayoutEffect(() => { if (drawn) input.current?.focus({ preventScroll: true }) }, [drawn])
  useEffect(() => {
    if (!open || !wide) return
    const away = (e: Event) => { const t = e.target as Node; if (!panel.current?.contains(t) && !anchor.current?.contains(t)) onClose() }
    const move = () => place()
    document.addEventListener('pointerdown', away)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, true)
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('resize', move); window.removeEventListener('scroll', move, true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wide, onClose])

  const pick = (name: string) => { onChoose(name); if (wide) anchor.current?.focus({ preventScroll: true }) }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(shown.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); const r = shown[at]; if (r) pick(r.name) }
    else if (e.key === 'Escape' && wide) { e.preventDefault(); onClose(); anchor.current?.focus({ preventScroll: true }) }
  }

  const chip = (on: boolean) => cx('inline-flex items-center gap-1 h-8 px-3 rounded-full text-[13px] font-medium cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none tap-44',
    on ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink')
  const head = (
    <div className={cx('flex flex-col gap-2.5', wide ? 'p-3 pb-2 border-b border-border' : 'sticky top-0 z-10 bg-surface px-4 pt-1 pb-3 border-b border-border')}>
      <div className="relative">
        <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" />
        <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="搜尋姓名或背號" aria-label="搜尋球員"
          role="combobox" aria-expanded aria-controls={listId} aria-activedescendant={shown[at] ? `${listId}-${at}` : undefined} autoComplete="off" enterKeyHint="go"
          className="w-full h-11 pointer-fine:h-10 pl-9 pr-9 rounded-[10px] bg-surface-2 text-[15px] pointer-fine:text-[14px] text-ink placeholder:text-muted outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] [&::-webkit-search-cancel-button]:hidden" />
        {q && <button type="button" aria-label="清除搜尋" onClick={() => { setQ(''); input.current?.focus() }} className="absolute right-1.5 top-1/2 -translate-y-1/2 size-8 inline-flex items-center justify-center rounded-full text-muted hover:text-ink cursor-pointer"><X className="size-4" /></button>}
      </div>
      <div role="group" aria-label="守位" className="-mx-1 px-1 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {GROUPS.filter((g) => g.value === 'all' || counts[g.value] > 0).map((g) => (
          <button key={g.value} type="button" aria-pressed={group === g.value} onClick={() => setGroup(g.value)} className={chip(group === g.value)}>
            {g.label}<span className={cx('tnum text-[11px]', group === g.value ? 'opacity-70' : 'text-muted')}>{counts[g.value]}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap">
        <span className="text-xs text-muted tnum whitespace-nowrap">{shown.length} / {total} 人</span>
        {toolbar}
      </div>
    </div>
  )
  const body = (
    <ul ref={list} id={listId} role="listbox" aria-label="球員名單" className={cx('flex flex-col', wide ? 'p-1.5 overflow-y-auto min-h-0 flex-1' : 'px-2 py-1.5')}>
      {shown.map((r, i) => {
        const on = r.name === selected
        return (
          <li key={r.name} role="none">
            <button type="button" role="option" id={`${listId}-${i}`} data-i={i} aria-selected={on} onClick={() => pick(r.name)} onPointerMove={() => wide && setAt(i)} tabIndex={-1}
              className={cx('w-full text-left flex items-center gap-3 px-2.5 py-2 min-h-[52px] rounded-[10px] cursor-pointer', i === at ? 'bg-surface-2' : 'hover:bg-surface-2', /* clear of the search above and the row of buttons below */ !wide && 'scroll-mt-44 scroll-mb-28')}>
              <PlateBadge size={30} active={on}>{r.number ?? r.name.slice(0, 1)}</PlateBadge>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className={cx('text-[14px] truncate', on ? 'font-semibold text-ink' : 'font-medium text-ink')}>{r.name}</span>
                  {r.registered && <Badge variant="accent" className="shrink-0">已報名</Badge>}
                </span>
                <span className="block text-[12px] text-muted truncate">{r.sub}</span>
              </span>
              <span className={cx('text-right tnum text-[12px] shrink-0 leading-4', r.idle ? 'text-muted' : 'text-ink-2')}>
                {r.stats.map((t, k) => <span key={k} className={cx('block', k > 0 && 'text-muted')}>{t}</span>)}
              </span>
              <Check aria-hidden className={cx('size-4 shrink-0 text-accent-text', !on && 'invisible')} strokeWidth={2.5} />
            </button>
          </li>
        )
      })}
      {shown.length === 0 && <li className="text-[13px] text-muted text-center py-8">{q || group !== 'all' ? '沒有符合的球員' : emptyText}</li>}
    </ul>
  )
  const foot = footer && <div className={cx('flex items-center justify-end gap-1.5 flex-wrap border-t border-border', wide ? 'px-3 py-2' : 'px-4 py-3')}>{footer}</div>

  if (wide) {
    return open && pos ? createPortal(
      <div ref={panel} id="roster-panel" role="dialog" aria-label="換球員"
        style={{ position: 'fixed', left: pos.left, top: pos.top, width: pos.width, maxHeight: Math.min(pos.maxH, 620) }}
        className="z-[70] flex flex-col rounded-[14px] border border-border bg-surface shadow-[0_18px_48px_rgba(0,0,0,0.22)] overflow-hidden">
        {head}{body}{foot}
      </div>,
      document.body,
    ) : null
  }
  return (
    <Sheet open={open} onClose={onClose} ariaLabel="換球員" desktopFrom="never" panelClassName="h-[85vh]" contentClassName="flex flex-col">
      {/* (shrink-0: as tall as its list, so the search stays pinned however far down the open player is) */}
      <div id="roster-panel" className="flex flex-col min-h-full shrink-0">
        {head}
        <div className="flex-1">{body}</div>
        {foot && <div className="sticky bottom-0 bg-surface">{foot}</div>}
      </div>
    </Sheet>
  )
}
