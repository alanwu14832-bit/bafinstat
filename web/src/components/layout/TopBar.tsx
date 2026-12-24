import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Menu, SlidersHorizontal, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { AppearanceMenu } from './AppearanceMenu'
import { BAR_SLOT, BAR_TITLE } from './BarActions'
import { findNavItem } from './nav'
import { activeFilterCount, FilterBar } from './FilterBar'
import { useUiStore } from '../../store/ui'
import { useDataStore } from '../../store/data'
import { cx } from '../../lib/format'
import { filterKeysFor, usePageFilters, type FilterKey } from '../../hooks/usePageFilters'
import { Sheet } from '../ui/Sheet'
import { IconBaseball } from '../icons/baseball'
import { DataSwitch, dataPageOf, hasBottomNav } from './BottomNav'

export interface TopBarProps {
  /** Desktop filter row (defaults to the global FilterBar). */
  children?: ReactNode
}

/** Cloud connection state as a dot + word; details on hover. */
function CloudStatus() {
  const cloud = useDataStore((s) => s.cloud)
  if (!cloud.configured) return null
  const ok = cloud.status === 'ready'
  const err = cloud.status === 'error'
  const title = ok ? (cloud.user ? `雲端已連線・${cloud.user.is_anonymous ? '快速登入' : cloud.user.email}` : '雲端已連線（唯讀）') : err ? `雲端連線失敗：${cloud.error ?? ''}` : '雲端載入中'
  return (
    <span title={title} className="hidden md:inline-flex items-center gap-1.5 h-8 px-2 text-xs text-ink-2 whitespace-nowrap">
      {ok || err ? <span className={cx('size-1.5 rounded-full', ok ? 'bg-good' : 'bg-critical')} /> : <IconBaseball className="size-3.5 text-muted animate-spin [animation-duration:1.6s]" />}
      {ok ? (cloud.user ? '雲端・已登入' : '雲端') : err ? '雲端失敗' : '連線中'}
    </span>
  )
}

/** Phone (or a desktop too narrow for the filter row): a "篩選" button that opens the filters in a bottom sheet, with a count of active filters. */
function MobileFilters({ always = false, keys }: { always?: boolean; keys: FilterKey[] }) {
  const [open, setOpen] = useState(false)
  const seasonFrom = useDataStore((s) => s.seasonFrom)
  const count = activeFilterCount(usePageFilters(), keys.includes('period') ? seasonFrom : '')
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false) }, [pathname])
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
        className={cx(!always && 'xl:hidden', 'inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-[13px] font-medium cursor-pointer transition-colors motion-reduce:transition-none',
          count ? 'border-ink bg-ink text-bg' : 'border-border bg-surface text-ink hover:bg-surface-2')}>
        <SlidersHorizontal className="size-3.5" />
        篩選{count > 0 && <span className="tnum">・{count}</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} ariaLabel="篩選" side="bottom" desktopFrom="never" className={always ? undefined : 'xl:hidden'} panelClassName="max-h-[88vh]"
        header={<div className="px-4 h-11 flex items-center justify-between">
          <span className="text-sm font-semibold text-ink">篩選{count > 0 && <span className="text-muted font-normal ml-1.5 tnum">{count} 項生效</span>}</span>
          <button type="button" onClick={() => setOpen(false)} aria-label="關閉篩選" className="tap-44 size-9 -mr-2 inline-flex items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 active:bg-surface-3 cursor-pointer"><X className="size-5" /></button>
        </div>}>
        <div className="px-4 pt-2 pb-4">
          <FilterBar layout="stack" keys={keys} />
          <button type="button" onClick={() => setOpen(false)} className="mt-3 w-full h-11 rounded-full bg-ink text-bg text-sm font-medium cursor-pointer active:scale-[0.98]">完成</button>
        </div>
      </Sheet>
    </>
  )
}

/**
 * One 56px toolbar. Desktop: the global filters in a single row. Phone: page name + a 篩選 button that opens
 * the same filters as a bottom sheet, so nothing has to be scrolled sideways.
 */
export function TopBar({ children: given }: TopBarProps) {
  const { pathname } = useLocation()
  // each page's own filters (hooks/usePageFilters); a page without any shows no filter row and no 篩選 button
  const keys = filterKeysFor(pathname)
  const children = given ?? (keys.length ? <FilterBar keys={keys} /> : null)
  const item = findNavItem(pathname)
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen)
  const tabs = hasBottomNav(pathname), dataPage = !!dataPageOf(pathname)
  // The one-row filter bar needs about 1,300px. On a 1366 or 1440 laptop (and with Windows' space-taking scrollbars) it
  // would be cut off and scroll sideways, so measure it: when it does not fit, show the 篩選 button instead.
  const barRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const [cramped, setCramped] = useState(false)
  useLayoutEffect(() => {
    const el = barRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // the page name only shows while cramped and then takes room from the row: count it back in, or the decision would
    // stick in whichever state it started
    const check = () => {
      if (!el.clientWidth) return
      const label = labelRef.current && getComputedStyle(labelRef.current).display !== 'none' ? labelRef.current.getBoundingClientRect().width + 12 : 0
      setCramped(el.scrollWidth > el.clientWidth + label + 1)
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    void document.fonts?.ready.then(check)
    return () => ro.disconnect()
  }, [])

  return (
    <header className="glass print:hidden sticky top-0 z-30 border-b border-border">
      {/* a little wider than the page content: the one-row filters need ~1,100px next to the toggles */}
      <div className="max-w-[calc(var(--content-max)+240px)] mx-auto px-5 md:px-[34px] lg:px-10 h-14 flex items-center gap-3">
        {/* the app shell (a phone, a touch tablet) has the menu under 更多 in the bottom tabs (BottomNav); the ☰ stays where there are none */}
        <button type="button" aria-label="開啟選單" onClick={() => setMobileNavOpen(true)}
          className={cx('tap-44 size-9 -ml-2 items-center justify-center rounded-[var(--radius-sm)] text-ink-2 hover:bg-surface-2 cursor-pointer shrink-0', tabs ? 'hidden mid:inline-flex' : 'inline-flex side:hidden')}>
          <Menu className="size-5" />
        </button>
        {/* a page one step into the menu says what it is itself (layout/BarActions BarTitle), and then the menu's name gives way */}
        <div id={BAR_TITLE} className="peer/title empty:hidden min-w-0" />
        {/* in the app shell the four stats pages show their switch here instead of the page's name */}
        {tabs && dataPage && <div className="hidden app:block self-stretch min-w-0"><DataSwitch /></div>}
        <div ref={labelRef} className={cx(!cramped && !!children && 'xl:hidden', tabs && dataPage && 'app:hidden', 'peer-[:not(:empty)]/title:hidden text-[17px] font-bold text-ink whitespace-nowrap truncate min-w-0')}>{item?.label ?? '頁面'}</div>
        {/* stays mounted (invisible) while cramped so a wider window or a collapsed sidebar brings the row back */}
        {children && <div ref={barRef} aria-hidden={cramped || undefined} className={cx('hidden xl:block min-w-0 flex-1 scroll-x -my-2 py-2', cramped && 'invisible')}>{children}</div>}
        <div className="flex items-center gap-2 ml-auto shrink-0">
          {/* a page's own buttons (layout/BarActions) */}
          <div id={BAR_SLOT} className="flex items-center gap-1 empty:hidden max-md:-mr-3" />
          {keys.length > 0 && <MobileFilters always={cramped} keys={keys} />}
          <CloudStatus />
          <div className="hidden side:flex items-center"><AppearanceMenu /></div>
        </div>
      </div>
    </header>
  )
}
