import { useCallback, useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { useStats } from '../../hooks/useStats'
import { useMediaQuery, usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { useUiStore } from '../../store/ui'
import { peekData, type PeekData, type PeekTab } from '../../data/peek'
import { paSummary, type PaCell } from '../../data/playerView'
import { cx } from '../../lib/format'
import { shortDate } from '../../lib/fmt'
import { withViewTransition } from '../../lib/viewTransition'

/** From this width the panel sits beside the page (the shell makes room: AppShell `xl:pr`); below it is a sheet. */
export const PEEK_DOCKED = '(min-width: 1280px)'
const rowOf = (name: string) => document.querySelector<HTMLElement>(`[data-row-key="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(name) : name.replace(/"/g, '\\"')}"]`)

/**
 * 球員快看 (2026-12-17, design A): a row picked on 打擊／投球／守備 opens that player's summary without leaving the page.
 * `name` is the player open for this page's `tab` (null: closed); `open(name)` opens, steps or closes (null).
 * On a wide screen the page narrows to make room, so the picked row is kept where it was on the screen.
 */
export function usePlayerPeek(tab: PeekTab): { name: string | null; open: (name: string | null) => void } {
  const peek = useUiStore((s) => s.peek)
  const name = peek && peek.tab === tab ? peek.name : null
  const open = useCallback((next: string | null) => {
    const { peek: now, setPeek } = useUiStore.getState()
    const value = next ? { name: next, tab } : null
    // the page's width only changes when the panel comes or goes on a wide screen
    const reflows = !now !== !value && typeof window !== 'undefined' && !!window.matchMedia?.(PEEK_DOCKED).matches
    const anchor = reflows ? rowOf(next ?? now?.name ?? '') : null
    const top = anchor?.getBoundingClientRect().top
    setPeek(value)
    if (!anchor || top === undefined) return
    // the page narrows (or widens) and the cards above the table change height, some a frame or two later (charts
    // measure themselves): hold the picked row where it was until the page has settled, or the reader scrolls
    let frames = 0, stop = false
    const t0 = performance.now()
    // (the key or click that asked for this is still on its way up to the window: only a later one counts)
    const quit = (e: Event) => { if (e.timeStamp > t0) stop = true }
    const hold = () => {
      if (stop || !anchor.isConnected) return done()
      const moved = anchor.getBoundingClientRect().top - top
      if (Math.abs(moved) > 1) window.scrollBy(0, moved)
      if (++frames < 36) requestAnimationFrame(hold); else done()
    }
    const done = () => { window.removeEventListener('wheel', quit); window.removeEventListener('touchstart', quit); window.removeEventListener('keydown', quit) }
    window.addEventListener('wheel', quit, { passive: true }); window.addEventListener('touchstart', quit, { passive: true }); window.addEventListener('keydown', quit)
    requestAnimationFrame(hold)
  }, [tab])
  // leaving the page closes it
  useEffect(() => () => { const s = useUiStore.getState(); if (s.peek?.tab === tab) s.setPeek(null) }, [tab])
  return { name, open }
}

// (the squares of 球員 → 每一場的每一個打席, components/charts/PaGridCard)
const sq = (c: PaCell) => c.kind === 'hit' ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : c.kind === 'reach' ? { background: 'var(--surface)', boxShadow: 'inset 0 0 0 2px var(--accent)', color: 'var(--accent-text)' } : { background: 'var(--surface-3)', color: 'var(--ink-2)' }

function PeekBody({ data, order, onPick, onClose, docked }: { data: PeekData; order: string[]; onPick: (name: string) => void; onClose: () => void; docked: boolean }) {
  const i = order.indexOf(data.name)
  const prev = i > 0 ? order[i - 1] : undefined, next = i >= 0 && i < order.length - 1 ? order[i + 1] : undefined
  const to = `/players?player=${encodeURIComponent(data.name)}${data.tab === 'fielding' ? '' : `&tab=${data.tab}`}`
  // to his page: the name and the number travel there (the same view-transition names on the 球員 card), where the
  // browser can; a new tab or window is the plain link
  const navigate = useNavigate()
  const go = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    withViewTransition(() => navigate(to), () => !!document.getElementById('p-card'))
  }
  return (
    <div className="relative flex flex-col gap-5 p-5 overflow-hidden">
      {data.number && <span aria-hidden className="pointer-events-none absolute -top-7 right-10 figure font-bold leading-none text-accent opacity-[0.13] text-[150px] select-none" style={{ viewTransitionName: 'player-number' }}>{data.number}</span>}
      <div className="relative flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-muted truncate min-h-4">{data.sub}</div>
          <h2 className="font-display text-[26px] font-bold text-ink leading-tight truncate w-fit max-w-full" style={{ viewTransitionName: 'player-name' }}>{data.name}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="關閉球員摘要" className="tap-44 size-9 shrink-0 inline-flex items-center justify-center rounded-full bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink cursor-pointer"><X className="size-4" /></button>
      </div>
      <dl className="relative grid grid-cols-3 gap-2">
        {data.headline.map((h, k) => (
          <div key={h.label} className="min-w-0">
            <dt className="text-[12px] text-muted">{h.label}</dt>
            <dd className={cx('figure text-[30px] font-bold leading-none mt-1', k === data.headline.length - 1 && data.tab === 'batting' ? 'text-accent-text' : 'text-ink')}>{h.value}</dd>
          </div>
        ))}
      </dl>
      {data.recent.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-ink">近 {data.recent.length} 場</h3>
          {data.tab === 'batting' ? (
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${data.recent.length}, minmax(0, 1fr))` }}>
              {data.recent.map((g) => (
                <Link key={g.id} to={`/games/${encodeURIComponent(g.id)}`} aria-label={`${shortDate(g.date)} 對 ${g.opponent}：${paSummary(g.cells ?? [])}`} title={`對 ${g.opponent}：${paSummary(g.cells ?? [])}`}
                  className="flex flex-col items-center gap-1 py-1.5 rounded-[10px] hover:bg-surface-2 h-full">
                  {(g.cells ?? []).slice(0, 6).map((c, k) => <span key={k} aria-hidden className="w-7 h-[18px] rounded-[4px] grid place-items-center text-[11px] font-semibold leading-none" style={sq(c)}>{c.label}</span>)}
                  <span className="figure text-[11px] text-muted mt-auto pt-0.5">{shortDate(g.date)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <ul className="flex flex-col">
              {[...data.recent].reverse().map((g) => (
                <li key={g.id}>
                  <Link to={`/games/${encodeURIComponent(g.id)}`} className="flex items-center gap-2 min-h-9 px-2 -mx-2 rounded-[8px] hover:bg-surface-2 text-[13px] text-ink">
                    <span className="figure text-muted w-10 shrink-0">{shortDate(g.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{g.opponent}</span>
                    {(g.line ?? []).map((x) => <span key={x.label} className="shrink-0 text-[12px] text-muted"><span className="figure text-[14px] font-semibold text-ink">{x.value}</span> {x.label}</span>)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <dl className="grid grid-cols-4 gap-2 rounded-[14px] bg-surface-2 px-2 py-3">
        {data.facts.map((f) => (
          <div key={f.label} className="min-w-0 text-center">
            <dd className="figure text-[20px] font-bold text-ink leading-none">{f.value}</dd>
            <dt className="text-[11px] text-muted mt-1 truncate">{f.label}</dt>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-2">
        <Button variant="outline" aria-label={prev ? `上一位：${prev}` : '上一位'} disabled={!prev} onClick={() => prev && onPick(prev)} icon={<ChevronLeft />} className="size-11 px-0 shrink-0" />
        <Button variant="primary" to={to} onClick={go} className="flex-1 min-w-0 h-11">看完整球員頁</Button>
        <Button variant="outline" aria-label={next ? `下一位：${next}` : '下一位'} disabled={!next} onClick={() => next && onPick(next)} icon={<ChevronRight />} className="size-11 px-0 shrink-0" />
      </div>
      {docked && <div className="hidden pointer-fine:block text-[11px] text-muted text-center -mt-2">↑ ↓ 換球員・Esc 關閉</div>}
    </div>
  )
}

export interface PlayerPeekProps {
  tab: PeekTab
  name: string | null
  /** the players in the order the table shows them (上一位／下一位, ↑ ↓) */
  order: string[]
  onPick: (name: string | null) => void
}

export function PlayerPeek({ tab, name, order, onPick }: PlayerPeekProps) {
  const s = useStats()
  const docked = useMediaQuery(PEEK_DOCKED)
  const reduced = usePrefersReducedMotion()
  const data = useMemo(() => (name ? peekData(s, name, tab) : null), [s, name, tab])
  const box = useRef<HTMLDivElement>(null)
  // a player the filter no longer has: close
  useEffect(() => { if (name && !data) onPick(null) }, [name, data, onPick])

  // ↑ ↓ step through the table, Esc closes — while the focus is on the panel or on a row of the table
  const live = useRef({ order, name, onPick })
  useEffect(() => { live.current = { order, name, onPick } })
  const open = !!data
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement as HTMLElement | null
      if (!at || at.matches('input, textarea, select, [contenteditable="true"]')) return
      const mine = !!box.current && at !== document.body && at !== document.documentElement && (box.current.contains(at) || at.contains(box.current) || !!at.closest('[data-row-key]'))
      const { order, name, onPick } = live.current
      if (e.key === 'Escape' && docked) { e.preventDefault(); const row = name ? rowOf(name) : null; onPick(null); row?.focus?.({ preventScroll: true }); return }
      if (!mine || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
      const i = order.indexOf(name ?? '')
      const next = order[i + (e.key === 'ArrowDown' ? 1 : -1)]
      if (i < 0 || !next) return
      e.preventDefault()
      onPick(next)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, docked])
  // docked: the panel takes the focus when it opens (Tab then reaches its buttons); a sheet handles its own
  useEffect(() => { if (open && docked) box.current?.focus({ preventScroll: true }) }, [open, docked])
  // his page's file is fetched while the summary is read, so 看完整球員頁 has it at hand
  useEffect(() => { if (open) void import('../../pages/Players').catch(() => undefined) }, [open])

  // motion that says where things come from: the panel leaves from the height of the picked row, and the next
  // player's numbers come in from the side of the list he is on (below → from below)
  const startY = useMemo(() => {
    const r = open && name && typeof document !== 'undefined' ? rowOf(name)?.getBoundingClientRect() : null
    return r ? Math.max(-24, Math.min(180, (r.top - 72) * 0.45)) : 0
    // (only when it opens: stepping keeps the panel where it is)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const at = name ? order.indexOf(name) : -1
  const last = useRef(at)
  const dir = at >= 0 && last.current >= 0 && at !== last.current ? (at > last.current ? 1 : -1) : 0
  useEffect(() => { last.current = at }, [at])

  if (typeof document === 'undefined') return null
  const close = () => onPick(null)
  const body = data ? (
    <motion.div key={data.name} initial={reduced || !dir ? false : { opacity: 0.3, y: dir * 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}>
      <PeekBody data={data} order={order} onPick={onPick} onClose={close} docked={docked} />
    </motion.div>
  ) : null

  if (!docked) {
    return (
      <Sheet open={open} onClose={close} ariaLabel={data ? `${data.name} 的摘要` : '球員摘要'} side="bottom" desktopFrom="sm" panelClassName="sm:max-w-[420px]">
        <div ref={box}>{body}</div>
      </Sheet>
    )
  }
  return createPortal(
    <AnimatePresence>
      {data && (
        <motion.aside key="peek" ref={box} tabIndex={-1} aria-label={`${data.name} 的摘要`} data-testid="player-peek"
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 28, y: startY, scale: 0.97 }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
          transition={reduced ? { duration: 0.12 } : { type: 'spring', visualDuration: 0.28, bounce: 0.12 }}
          className="print:hidden fixed z-20 right-4 top-[72px] w-[344px] max-h-[calc(100vh-88px)] overflow-y-auto rounded-[var(--radius)] bg-surface shadow-[var(--shadow-hover)] outline-none [overscroll-behavior:contain]">
          {body}
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body,
  )
}
