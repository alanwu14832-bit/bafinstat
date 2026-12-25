import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { useStats } from '../../hooks/useStats'
import { useMediaQuery, usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { useSwipeStep } from '../../hooks/useSwipeStep'
import { useSaid } from '../../hooks/useSaid'
import { useUiStore } from '../../store/ui'
import { peekData, type PeekData, type PeekTab } from '../../data/peek'
import { pctTitle, type PctRow } from '../../data/playerMetrics'
import { photoFor, type PlayerPhoto } from '../../data/playerPhotos'
import { playerSub } from '../../data/playerLead'
import { usePlayerPhotos } from '../../hooks/usePlayerPhotos'
import { useHistory } from '../../hooks/useHistory'
import { FieldSlices } from '../charts/FieldSlices'
import { PlayerStage } from './PlayerArt'
import { paSummary, type PaCell } from '../../data/playerView'
import { cx } from '../../lib/format'
import { BASE, EASE, FAST, SPRING } from '../../lib/motion'
import { POSITION_LABEL, prInk, prMix, shortDate } from '../../lib/fmt'
import { withViewTransition } from '../../lib/viewTransition'
import { FILTER_PARAMS } from '../layout/FilterChips'

/** From this width the panel sits beside the page (the shell makes room: AppShell `xl:pr`). */
export const PEEK_DOCKED = '(min-width: 1280px)'
/** From this width (and below PEEK_DOCKED) the panel lies over the page's right side, not modal: the table stays in reach
 *  (the user's list, item 9; it used to be a dialog in the middle). Below it, a phone: a sheet from the bottom. */
export const PEEK_SIDE = '(min-width: 640px)'
/** his row: the one just picked where several tables have him (投球: the wall, 投手, 最近四場…), else the first on the screen, else the first */
const rowOf = (name: string): HTMLElement | null => {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-row-key="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(name) : name.replace(/"/g, '\\"')}"]`)]
  const seen = all.filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight })
  return all.find((el) => el.contains(document.activeElement) || el.matches(':hover')) ?? seen[0] ?? all[0] ?? null
}

/** The row the summary was opened from, and its table: 投球 has a pitcher in several, and closing comes back to this one (the first on
 *  the screen threw the page 530 px away, 2026-12-24). Stepping to another player looks in the same table first. */
let from: { row: HTMLElement; table: Element | null } | null = null
const rowFor = (name: string): HTMLElement | null => {
  if (from?.row.isConnected && from.row.dataset.rowKey === name) return from.row
  const near = from?.table?.isConnected ? [...from.table.querySelectorAll<HTMLElement>('[data-row-key]')].find((x) => x.dataset.rowKey === name) : undefined
  const row = near ?? rowOf(name)
  if (row) from = { row, table: row.closest('table, ul, ol') }
  return row
}
/** what of a row takes the keyboard: the row itself, else the name in it */
const keyStop = (row: HTMLElement | null): HTMLElement | null => (row?.matches('[tabindex], button, a[href]') ? row : row?.querySelector<HTMLElement>('button, a[href]') ?? null)

/** the address carries the open summary (?peek=名字): a link opens it, the back button closes it */
export const PEEK_PARAM = 'peek'
/** an address's parameters without the summary and the filters: the page's own (its 分頁, its order…) */
const ownParams = (p: URLSearchParams) => { const n = new URLSearchParams(p); n.delete(PEEK_PARAM); for (const k of FILTER_PARAMS) n.delete(k); n.sort(); return n.toString() }

/**
 * 球員快看 (2026-12-17, design A): a row picked on 打擊／投球／守備 opens that player's summary without leaving the page.
 * `name` is the player open for this page's `tab` (null: closed); `open(name)` opens, steps or closes (null).
 * The open player is in the address (?peek=): opening adds a history entry (so the phone's back button and the browser's
 * close it — the user's list, item 2), stepping to another player replaces it, closing goes back over the entry this page
 * added (or takes the parameter off when the summary came with the link). On a wide screen the page narrows to make room,
 * so the picked row is kept where it was on the screen. Closing it with ✕ or Esc leaves the reader where he is now, with
 * the table he has now (2026-12-22): the entry gone back to remembers the place and the 分頁 of when the summary opened.
 */
export function usePlayerPeek(tab: PeekTab): { name: string | null; open: (name: string | null) => void } {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const name = params.get(PEEK_PARAM) || null
  const now = useRef(name)
  const at = useRef(params)
  useEffect(() => { at.current = params }, [params])
  // this page put the open summary on the history stack: closing it goes back
  const pushed = useRef(false)
  useEffect(() => { now.current = name; if (!name) pushed.current = false }, [name])
  // the page's own parameters as they stood when it was closed (the filters are the store's: useFilterUrlSync)
  const left = useRef<string | null>(null)
  useEffect(() => {
    if (name || left.current === null) return
    const own = ownParams(params)
    if (own === left.current) { left.current = null; return }
    const keep = new URLSearchParams(left.current)
    setParams((p) => { const n = new URLSearchParams(keep); for (const k of FILTER_PARAMS) for (const v of p.getAll(k)) n.append(k, v); return n }, { replace: true })
  }, [name, params, setParams])
  const open = useCallback((next: string | null) => {
    const was = now.current
    const { setPeek } = useUiStore.getState()
    const value = next ? { name: next, tab } : null
    const back = !next && !!was && pushed.current
    // the page's width only changes when the panel comes or goes on a wide screen
    const reflows = !was !== !value && typeof window !== 'undefined' && !!window.matchMedia?.(PEEK_DOCKED).matches
    const picked = next ?? was ?? ''
    if (next && !was) from = null
    const row = picked ? rowFor(picked) : null
    let anchor = reflows ? row : null
    const top = anchor?.getBoundingClientRect().top
    const y = back ? window.scrollY : null
    setPeek(value)
    now.current = next
    const put = (v: string | null) => (p: URLSearchParams) => { const n = new URLSearchParams(p); if (v) n.set(PEEK_PARAM, v); else n.delete(PEEK_PARAM); return n }
    if (next && was) setParams(put(next), { replace: true })
    else if (next) { left.current = null; pushed.current = true; setParams(put(next)) }
    else if (back) { left.current = ownParams(at.current); pushed.current = false; navigate(-1) }
    else if (was) setParams(put(null), { replace: true })
    if (top === undefined && y === null) return
    // how far to scroll to be where the reader was: by the picked row where the page changes its width, else by the scroll
    // position (going back, the browser returns to the one it had when the summary was opened)
    const off = () => {
      if (top !== undefined) { if (!anchor?.isConnected) anchor = rowFor(picked); if (anchor) return anchor.getBoundingClientRect().top - top }
      return y === null ? 0 : y - window.scrollY
    }
    // the page narrows (or widens) and the cards above the table change height, some a frame or two later (charts
    // measure themselves): hold the place until the page has settled, or the reader scrolls
    let frames = 0, stop = false
    const t0 = performance.now()
    // (the key or click that asked for this is still on its way up to the window: only a later one counts)
    const quit = (e: Event) => { if (e.timeStamp > t0) stop = true }
    const hold = () => {
      if (stop) return done()
      const by = off()
      if (Math.abs(by) > 1) window.scrollBy(0, by)
      if (++frames < 36) requestAnimationFrame(hold); else done()
    }
    const done = () => { window.removeEventListener('wheel', quit); window.removeEventListener('touchstart', quit); window.removeEventListener('keydown', quit) }
    window.addEventListener('wheel', quit, { passive: true }); window.addEventListener('touchstart', quit, { passive: true }); window.addEventListener('keydown', quit)
    requestAnimationFrame(hold)
  }, [tab, setParams, navigate])
  // leaving the page closes it
  useEffect(() => () => { const s = useUiStore.getState(); if (s.peek?.tab === tab) s.setPeek(null) }, [tab])
  return { name, open }
}

/** the table beside an open, docked summary is narrower: it shows fewer columns (the user's list, item 7) — while one is
 *  really drawn (`peek` in store/ui), not because a name stands in the address */
export function usePeekNarrow(name: string | null): boolean {
  const docked = useMediaQuery(PEEK_DOCKED)
  const drawn = useUiStore((s) => !!s.peek)
  return !!name && drawn && docked
}

// (the squares of 球員 → 每一場的每一個打席, components/charts/PaGridCard)
const sq = (c: PaCell) => c.kind === 'hit' ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : c.kind === 'reach' ? { background: 'var(--surface)', boxShadow: 'inset 0 0 0 2px var(--accent)', color: 'var(--accent-text)' } : { background: 'var(--surface-3)', color: 'var(--ink-2)' }

const Head = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-2">
    <h3 className="text-[13px] font-semibold text-ink">{children}</h3>
    {note && <span className="text-[11px] text-muted">{note}</span>}
  </div>
)

/** A part whose pieces say what they are at its head (hooks/useSaid). */
function Said({ title, note, gap, children }: { title: ReactNode; note?: ReactNode; gap: string; children: ReactNode }) {
  const [said, over] = useSaid()
  return <section className={cx('flex flex-col', gap)} {...over}><Head note={said || note}>{title}</Head>{children}</section>
}

/** 隊內百分位, the short form: the name, a track filled to the PR with the PR in a circle, the value (球員 has the full card). */
function PctBar({ r }: { r: PctRow }) {
  const at = r.pr === null ? 0 : Math.max(0, Math.min(100, r.pr))
  const fill = r.small || r.pr === null ? 'var(--pr-mid)' : prMix(r.pr)
  return (
    <li className="grid grid-cols-[52px_minmax(0,1fr)_46px] items-center gap-2 min-h-7" data-say={pctTitle(r)}>
      {/* (a long name gives way to its code: 每局被上壘 → WHIP) */}
      <span className="text-[12px] text-ink-2 truncate">{r.name.length > 4 ? r.label : r.name}</span>
      <span className="relative h-5 flex items-center">
        <span aria-hidden className="absolute inset-x-0 h-1.5 rounded-full bg-surface-3" />
        {r.pr !== null && !r.small && <>
          <span aria-hidden className={cx('absolute left-0 h-1.5 rounded-full', r.small && 'opacity-60')} style={{ width: `${at}%`, background: fill }} />
          <span aria-label={`PR ${r.pr}，${pctTitle(r)}`} className={cx('absolute -translate-x-1/2 grid place-items-center size-5 rounded-full text-[10px] font-bold figure tnum', r.small && 'opacity-60')}
            style={{ left: `clamp(10px, ${at}%, calc(100% - 10px))`, background: fill, color: r.small ? 'var(--ink)' : prInk(r.pr) }}>{r.pr}</span>
        </>}
      </span>
      <span className="text-right leading-[13px] min-w-0">
        <span className={cx('block text-[13px] figure tnum', r.small ? 'text-muted' : 'text-ink font-semibold')}>{r.display}</span>
        {r.small && <span className="block text-[10px] text-muted whitespace-nowrap">樣本少</span>}
      </span>
    </li>
  )
}

/** The head: his opening on the 球員 page, small (2026-12-24) — his photos as that page shows them (components/ui/PlayerArt), else his
 *  number, huge and faint; dark in either theme. The name and the number travel to the page's own (lib/viewTransition). */
function PeekHead({ name, number, sub, photo, headline = [], onClose }: { name: string; number?: string | null; sub?: string; photo?: PlayerPhoto; headline?: PeekData['headline']; onClose: () => void }) {
  return (
    <header data-board data-photo={photo ? '' : undefined} className={cx('relative overflow-hidden flex flex-col justify-between gap-4 px-5 pt-3.5 pb-4 bg-[var(--board)] text-[var(--board-ink)]', headline.length ? 'min-h-[244px]' : 'min-h-[164px]')}>
      <PlayerStage photo={photo} number={number ?? undefined} playKey={name} wide={false} still />
      {/* (in a box of its own: .tap-44 makes the button position: relative on a touch screen) */}
      <div className="absolute top-3 right-3 z-[1]">
        <button type="button" onClick={onClose} aria-label="關閉球員摘要"
          className="tap-44 size-9 inline-flex items-center justify-center rounded-full cursor-pointer bg-[color-mix(in_srgb,var(--board)_62%,transparent)] text-[var(--board-ink)] hover:bg-[var(--board)]"><X className="size-4" /></button>
      </div>
      <div className="relative min-w-0 pr-11">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="m-0 min-w-0 truncate font-display font-black text-[28px] leading-[1.3]" style={{ viewTransitionName: 'player-name' }}>{name}</h2>
          {number && <span className="shrink-0 figure font-bold text-[28px] leading-none text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]" style={{ viewTransitionName: 'player-number' }}>{number}</span>}
        </div>
        {sub && <div className="text-[14px] leading-[1.5] truncate text-[color-mix(in_srgb,var(--board-ink)_90%,transparent)]">{sub}</div>}
      </div>
      {headline.length > 0 && (
        <dl className="relative m-0 flex gap-x-7">
          {headline.map((h) => (
            <div key={h.label} className="flex flex-col-reverse">
              <dt className="text-[14px] leading-[1.5] whitespace-nowrap text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]">{h.label}</dt>
              <dd className="figure m-0 text-[28px] font-bold leading-none">{h.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  )
}

function PeekBody({ data, sub, photo, order, onPick, onClose, docked }: { data: PeekData; sub?: string; photo?: PlayerPhoto; order: string[]; onPick: (name: string) => void; onClose: () => void; docked: boolean }) {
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
  const hasField = data.balls > 0
  return (
    <div className="relative flex flex-col">
      <PeekHead name={data.name} number={data.number} sub={sub || data.sub} photo={photo} headline={data.headline} onClose={onClose} />

      <div className="flex flex-col gap-5 px-5 pt-4 pb-5">
        {data.stories.length > 0 && (
          <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${data.stories.length}, minmax(0, 1fr))` }} aria-label={`${data.name} 的看點`}>
            {data.stories.map((st) => (
              <li key={st.id} className="min-w-0 rounded-[12px] bg-accent-soft px-3 py-2.5">
                <div className="text-[11px] font-semibold text-accent-text truncate">{st.kicker}</div>
                {st.figure && <div className="figure text-[22px] font-bold text-ink leading-tight">{st.figure}</div>}
                <div className="text-[11px] text-ink-2 leading-4 line-clamp-2">{st.text}</div>
              </li>
            ))}
          </ul>
        )}
        {data.recent.length > 0 && (
          <Said gap="gap-2" title={<>近 {data.recent.length} 場</>}>
            {data.tab === 'batting' ? (
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${data.recent.length}, minmax(0, 1fr))` }}>
                {data.recent.map((g) => {
                  const cells = g.cells ?? [], h = cells.filter((c) => c.kind === 'hit').length
                  return (
                    <Link key={g.id} to={`/games/${encodeURIComponent(g.id)}`} aria-label={`${shortDate(g.date)} 對 ${g.opponent}：${paSummary(cells)}`} data-say={`對 ${g.opponent}：${paSummary(cells)}`}
                      className="flex flex-col items-center gap-1 py-1.5 rounded-[10px] hover:bg-surface-2 h-full">
                      {cells.slice(0, 6).map((c, k) => <span key={k} aria-hidden className="w-8 h-[18px] rounded-[4px] grid place-items-center text-[11px] font-semibold leading-none" style={sq(c)}>{c.label}</span>)}
                      <span className="mt-auto pt-1 flex flex-col items-center leading-tight">
                        <span className={cx('figure text-[12px] font-semibold', h ? 'text-ink' : 'text-muted')}>{h} 安</span>
                        <span className="figure text-[11px] text-muted">{shortDate(g.date)}</span>
                      </span>
                    </Link>
                  )
                })}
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
          </Said>
        )}
        {data.pct.length > 0 ? (
          <Said gap="gap-1.5" title="隊內百分位" note={`和 ${data.pctAmong} 人比・100 最佳`}>
            <ul className="flex flex-col">{data.pct.map((r) => <PctBar key={r.key} r={r} />)}</ul>
          </Said>
        ) : data.pctNote ? (
          <section className="flex flex-col gap-1.5">
            <Head>隊內百分位</Head>
            <p className="text-[12px] text-muted">{data.pctNote}</p>
          </section>
        ) : null}
        {(hasField || data.splits.length > 0) && (
          <section className="flex flex-col gap-2">
            <Head note={hasField ? `${data.balls} 球` : undefined}>{data.tab === 'pitching' ? '被擊球落點' : '落點'}</Head>
            <div className="flex items-center gap-4">
              {hasField && <div className={cx('shrink-0', data.splits.length ? 'w-[168px]' : 'w-[240px] mx-auto')}><FieldSlices small={data.splits.length > 0} zones={data.zones} label={`${data.name} 的${data.tab === 'pitching' ? '被擊球' : '擊球'}落點`} /></div>}
              {data.splits.length > 0 && (
                <dl className="min-w-0 flex-1 flex flex-col gap-3">
                  {data.splits.map((x) => (
                    <div key={x.label} className="min-w-0">
                      <dt className="text-[11px] text-muted truncate">{x.label}</dt>
                      <dd className="figure text-[22px] font-bold text-ink leading-tight">{x.value}</dd>
                      <dd className="text-[11px] text-muted">{x.note}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </section>
        )}
        {data.positions.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <Head>各守位</Head>
            <ul className="flex flex-col">
              {data.positions.map((x) => (
                <li key={x.pos} className="flex items-center gap-2 min-h-8 text-[13px] border-b border-border last:border-b-0">
                  <span className="figure font-semibold text-ink w-9 shrink-0">{x.pos}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">{POSITION_LABEL[x.pos] ?? ''}</span>
                  {[[x.games, '場'], [x.chances, '次機會'], [x.errors, '失誤']].map(([n, unit]) => <span key={String(unit)} className="shrink-0 text-[12px] text-muted"><span className="figure text-[14px] font-semibold text-ink">{n}</span> {unit}</span>)}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <Head>累計</Head>
          <dl className="grid grid-cols-4 gap-x-2 gap-y-3 rounded-[14px] bg-surface-2 px-2 py-3">
            {data.facts.map((f) => (
              <div key={f.label} className="min-w-0 text-center">
                <dd className="figure text-[20px] font-bold text-ink leading-none">{f.value}</dd>
                <dt className="text-[11px] text-muted mt-1 truncate">{f.label}</dt>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* the way on stays in reach however long the summary is */}
      <div className="sticky bottom-0 z-[1] flex flex-col gap-1.5 px-5 pt-3 pb-4 bg-surface border-t border-border">
        <div className="flex items-center gap-2">
          <Button variant="outline" data-step="-1" aria-label={prev ? `上一位：${prev}` : '上一位'} disabled={!prev} onClick={() => prev && onPick(prev)} icon={<ChevronLeft />} className="size-11 px-0 shrink-0" />
          <Button variant="primary" to={to} onClick={go} className="flex-1 min-w-0 h-11">看完整球員頁</Button>
          <Button variant="outline" data-step="1" aria-label={next ? `下一位：${next}` : '下一位'} disabled={!next} onClick={() => next && onPick(next)} icon={<ChevronRight />} className="size-11 px-0 shrink-0" />
        </div>
        {docked && <div className="hidden pointer-fine:block text-[11px] text-muted text-center">↑ ↓ 換球員・Esc 關閉</div>}
      </div>
    </div>
  )
}

const TAB_WORD: Record<PeekTab, string> = { batting: '打擊', pitching: '投球', fielding: '守備' }

/** The player is known but has no numbers under the filter in force (a link from another season, a filter changed while the
 *  summary was open): it says so and leads to his page, instead of showing nothing (2026-12-22). */
function PeekNone({ name, number, sub, photo, tab, onClose }: { name: string; number: string | null; sub?: string; photo?: PlayerPhoto; tab: PeekTab; onClose: () => void }) {
  return (
    <div className="relative flex flex-col" data-testid="peek-none">
      <PeekHead name={name} number={number} sub={sub} photo={photo} onClose={onClose} />
      <div className="flex flex-col gap-3 px-5 py-5">
        <p className="m-0 text-[14px] text-ink-2">這個篩選範圍沒有{TAB_WORD[tab]}數據</p>
        <Button variant="primary" to={`/players?player=${encodeURIComponent(name)}${tab === 'fielding' ? '' : `&tab=${tab}`}`} className="h-11">看完整球員頁</Button>
      </div>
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
  // a panel at the right (docked beside the page, or over it below 1280) or, on a phone, a sheet
  const side = useMediaQuery(PEEK_SIDE) || docked
  const reduced = usePrefersReducedMotion()
  const history = useHistory()
  const data = useMemo(() => (name ? peekData({ ...s, history }, name, tab) : null), [s, history, name, tab])
  // 球員卡照片: where he has any, they are the summary's head
  const photo = photoFor(usePlayerPhotos().photos.get(name ?? ''), tab)
  // what his page says under his name (on 守備: the positions these games have him at, from the summary itself)
  const sub = useMemo(() => (tab === 'fielding' ? '' : playerSub(s.full.roster.find((p) => p.name === name))), [s.full.roster, name, tab])
  const box = useRef<HTMLDivElement | null>(null)
  // a player with no numbers under this filter; a name nobody here has (or data not in yet) draws nothing
  const none = useMemo(() => {
    if (!name || data) return null
    const d = s.full
    const player = d.roster.find((p) => p.name === name)
    if (!player && !d.batting.some((p) => p.batter === name) && !d.pitching.some((p) => p.pitcher === name) && !d.fielding.some((f) => f.player === name)) return null
    return { name, number: player?.number ?? null }
  }, [name, data, s.full])
  const shown = data?.name ?? none?.name ?? null
  // the shell leaves room for the panel while it shows
  useEffect(() => { useUiStore.getState().setPeek(shown ? { name: shown, tab } : null) }, [shown, tab])
  // a phone: the summary swipes sideways to the next / previous player (the user's list, item 11)
  const [sheetBox, setSheetBox] = useState<HTMLDivElement | null>(null)
  const swipeRef = useMemo(() => ({ current: sheetBox as HTMLElement | null }), [sheetBox])
  const stepBy = (d: 1 | -1) => { const i = order.indexOf(name ?? ''); const n = i >= 0 ? order[i + d] : undefined; if (n) onPick(n) }
  useSwipeStep(swipeRef, stepBy, !side && !!data && order.length > 1)

  // the next player's summary is drawn anew: the keyboard's focus goes back to the arrow it was on, or (at the end of the
  // list, or from another control) to the summary itself, so ↑ ↓ and Tab go on from there (2026-12-22: it fell to the page)
  const held = useRef<string | null>(null)
  const step = (next: string | null) => {
    const at = document.activeElement as HTMLElement | null
    held.current = next && at && box.current?.contains(at) && at !== box.current ? at.dataset.step ?? '' : null
    onPick(next)
  }
  useLayoutEffect(() => {
    if (held.current === null || !box.current) return
    const was = held.current
    held.current = null
    if (!shown) return
    const arrow = was ? box.current.querySelector<HTMLButtonElement>(`[data-step="${was}"]`) : null
    ;(arrow && !arrow.disabled ? arrow : box.current.closest<HTMLElement>('[tabindex="-1"]'))?.focus({ preventScroll: true })
  }, [shown])
  // the last player shown: his row gets the focus back when the summary closes
  const lastShown = useRef(shown)
  useEffect(() => { if (shown) lastShown.current = shown }, [shown])

  // ↑ ↓ step through the table, Esc closes — while the focus is on the panel or on a row of the table
  const live = useRef({ order, name, onPick: step })
  useEffect(() => { live.current = { order, name, onPick: step } })
  const open = !!shown
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      // (a dialog over the page — 篩選, the menu — has the keys)
      if (document.querySelector('[aria-modal="true"]')) return
      const at = document.activeElement as HTMLElement | null
      if (!at || at.matches('input, textarea, select, [contenteditable="true"]')) return
      const mine = !!box.current && at !== document.body && at !== document.documentElement && (box.current.contains(at) || at.contains(box.current) || !!at.closest('[data-row-key]'))
      const { order, name, onPick } = live.current
      if (e.key === 'Escape' && side) { e.preventDefault(); const row = name ? rowFor(name) : null; onPick(null); keyStop(row)?.focus({ preventScroll: true }); return }
      if (!mine || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
      const i = order.indexOf(name ?? '')
      const next = order[i + (e.key === 'ArrowDown' ? 1 : -1)]
      if (i < 0 || !next) return
      e.preventDefault()
      onPick(next)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, side])
  // a panel takes the focus when it opens (Tab then reaches its buttons); a sheet handles its own
  useEffect(() => { if (open && side) box.current?.focus({ preventScroll: true }) }, [open, side])
  // his page's file is fetched while the summary is read, so 看完整球員頁 has it at hand
  useEffect(() => { if (open) void import('../../pages/Players').catch(() => undefined) }, [open])

  // motion that says where things come from: the panel leaves from the height of the picked row, and the next
  // player's numbers come in from the side of the list he is on (below → from below)
  const startY = useMemo(() => {
    const r = open && name && typeof document !== 'undefined' ? rowFor(name)?.getBoundingClientRect() : null
    return r ? Math.max(-24, Math.min(180, (r.top - 72) * 0.45)) : 0
    // (only when it opens: stepping keeps the panel where it is)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const at = name ? order.indexOf(name) : -1
  const last = useRef(at)
  const dir = at >= 0 && last.current >= 0 && at !== last.current ? (at > last.current ? 1 : -1) : 0
  useEffect(() => { last.current = at }, [at])

  if (typeof document === 'undefined') return null
  // (from ✕ too, not only Esc; the row is taken before the page moves on)
  const close = () => { held.current = null; const row = side && name ? rowFor(name) : null; onPick(null); keyStop(row)?.focus({ preventScroll: true }) }
  const body = data ? (
    <motion.div key={data.name} initial={reduced || !dir ? false : { opacity: 0.3, y: dir * 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: BASE, ease: EASE }}>
      <PeekBody data={data} sub={sub} photo={photo} order={order} onPick={step} onClose={close} docked={side} />
    </motion.div>
  ) : none ? <PeekNone name={none.name} number={none.number} sub={sub} photo={photo} tab={tab} onClose={close} /> : null

  if (!side) {
    return (
      <Sheet open={open} onClose={close} ariaLabel={shown ? `${shown} 的摘要` : '球員摘要'} side="bottom" desktopFrom="never" returnTo={() => (lastShown.current ? keyStop(rowFor(lastShown.current)) : null)}>
        <div ref={(el) => { box.current = el; setSheetBox(el) }}>{body}</div>
      </Sheet>
    )
  }
  return createPortal(
    <AnimatePresence>
      {shown && (
        <motion.aside key="peek" ref={box} tabIndex={-1} aria-label={`${shown} 的摘要`} data-testid="player-peek"
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 28, y: startY, scale: 0.97 }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
          transition={reduced ? { duration: FAST } : SPRING}
          className={cx('print:hidden fixed z-20 right-4 top-[72px] w-[min(380px,calc(100vw-32px))] max-h-[calc(100vh-88px-var(--bottom-nav))] overflow-y-auto rounded-[var(--radius)] bg-surface outline-none [overscroll-behavior:contain]', docked ? 'shadow-[var(--shadow-hover)]' : 'shadow-[var(--shadow-modal)] ring-1 ring-[var(--border)]')}>
          {body}
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body,
  )
}
