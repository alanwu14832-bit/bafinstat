import { ARCHIVE, LIVE_BASE } from '../../config/archive'
import { useEffect, type ReactNode } from 'react'
import { MobileDrawer, Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { BottomNav } from './BottomNav'
import { noSidebar } from './shell'
import { useFilterUrlSync } from './FilterChips'
import { useSeasonDefault } from '../../hooks/useSeasonDefault'
import { useNewPageTop } from '../../hooks/useNewPageTop'
import { openGameId, usePageViews } from '../../lib/pageViews'
import { useRouteTitle } from '../../lib/pageTitle'
import { useKeepCopy } from '../../lib/offline'
import { useSendWaiting } from '../../hooks/useSendWaiting'
import { WaitingLine } from './WaitingLine'
import { pageName } from './nav'
import { wearsNine } from './nine'
import { useUiStore } from '../../store/ui'
import { useLocation } from 'react-router-dom'
import { PageTransition } from '../motion/PageTransition'
import { useDataStore } from '../../store/data'
import { CloudOff, History } from 'lucide-react'
import { useLiveGames } from '../../hooks/useLiveGames'
import { cx } from '../../lib/format'

export interface AppShellProps {
  children: ReactNode
  /** Override the TopBar filter slot (defaults to the global FilterBar). */
  filters?: ReactNode
}

/** Keeps the site-wide list of games being recorded fresh (every 30 s, on focus): their result shows 比賽進行中. */
function LiveGamesPoller() { useLiveGames(); return null }

export function AppShell({ children, filters }: AppShellProps) {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen)
  const { pathname, search } = useLocation()
  const nine = wearsNine(pathname)
  useNewPageTop()
  useFilterUrlSync()
  useSeasonDefault()
  usePageViews(pathname, openGameId(pathname, search))
  useRouteTitle(pageName(pathname))
  const cloud = useDataStore((s) => s.cloud)
  // 離線版: whoever may record has the site on this device too
  useKeepCopy(cloud.configured && !!cloud.user && cloud.isEditor)
  useSendWaiting()
  const hasCache = useDataStore((s) => s.base.games.length > 0)
  const stale = cloud.configured && cloud.status === 'error' && hasCache
  // 球員快看 open: a wide screen leaves the right edge to its panel (components/ui/PlayerPeek)
  const peekOpen = useUiStore((s) => !!s.peek)

  // Phone: a swipe that starts on the left edge opens the drawer (10 px hysteresis, horizontal wins) — not over an open sheet,
  // whose own swipe to the right may start there (球員快看: the previous player)
  useEffect(() => {
    let start: { x: number; y: number } | null = null
    const ts = (e: TouchEvent) => { const t = e.touches[0]; start = t.clientX <= 24 && noSidebar() && !document.querySelector('[aria-modal="true"]') ? { x: t.clientX, y: t.clientY } : null }
    const tm = (e: TouchEvent) => {
      if (!start) return
      const t = e.touches[0]; const dx = t.clientX - start.x, dy = Math.abs(t.clientY - start.y)
      if (dx > 24 && dx > dy * 1.5) { start = null; useUiStore.getState().setMobileNavOpen(true) }
      else if (dy > 12 && dy > dx) start = null
    }
    const te = () => { start = null }
    document.addEventListener('touchstart', ts, { passive: true }); document.addEventListener('touchmove', tm, { passive: true }); document.addEventListener('touchend', te)
    return () => { document.removeEventListener('touchstart', ts); document.removeEventListener('touchmove', tm); document.removeEventListener('touchend', te) }
  }, [])

  // Ctrl/Cmd+B toggles the sidebar (drawer on mobile).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        const isMobile = noSidebar()
        if (isMobile) setMobileNavOpen(!useUiStore.getState().mobileNavOpen)
        else toggleSidebar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleSidebar, setMobileNavOpen])

  return (
    <div className="min-h-screen grid grid-cols-1 side:grid-cols-[auto_minmax(0,1fr)] print:block bg-bg text-ink">
      <a href="#main" className="skip-link print:hidden">跳到主要內容</a>
      <LiveGamesPoller />
      <Sidebar />
      <MobileDrawer />
      <BottomNav />
      <div className="min-w-0 flex flex-col">
        {filters === undefined ? <TopBar /> : <TopBar>{filters}</TopBar>}
        <main id="main" tabIndex={-1} className={cx('flex-1 min-w-0 focus:outline-none max-md:overflow-x-clip', peekOpen && 'xl:pr-[396px]')}>
          {ARCHIVE && (
            <div role="status" className="print:hidden max-w-[var(--content-max)] mx-auto px-4 md:px-10 pt-4 -mb-2">
              <div className="flex items-center gap-2 flex-wrap rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_14%,var(--surface))] px-3 py-2 text-[13px] text-ink">
                <History className="size-4 shrink-0" />
                <span className="min-w-0 flex-1">你在看<span className="font-medium">舊版網站</span>（{ARCHIVE.date || ARCHIVE.id}）：只能瀏覽，資料是現在的資料。</span>
                <a href={LIVE_BASE} className="text-[13px] font-medium underline underline-offset-2">回到最新版</a>
              </div>
            </div>
          )}
          {stale && (
            <div role="status" className="print:hidden max-w-[var(--content-max)] mx-auto px-4 md:px-10 pt-4 -mb-2">
              <div className="flex items-center gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--critical)_10%,var(--surface))] px-3 py-2 text-[13px] text-ink">
                <CloudOff className="size-4 text-critical-text shrink-0" />
                <span className="min-w-0 flex-1">顯示的是上次同步的資料{cloud.lastSync ? `（${new Date(cloud.lastSync).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}）` : ''}，雲端目前連不上。</span>
                <button type="button" onClick={() => void useDataStore.getState().loadCloud()} className="text-[13px] font-medium underline underline-offset-2 cursor-pointer">重新連線</button>
              </div>
            </div>
          )}
          <WaitingLine />
          {/* (the nine pages: no margins here, each part of the page keeps its own — index.css .nine-page; under a banner some air) */}
          <div data-nine={nine ? '' : undefined}
            className={cx('pb-[calc(24px+var(--bottom-nav)+env(safe-area-inset-bottom))] md:pb-[calc(40px+var(--bottom-nav)+env(safe-area-inset-bottom))] print:max-w-none print:p-0', nine ? 'not-first:pt-4' : 'max-w-[var(--content-max)] mx-auto px-4 pt-6 md:px-10 md:pt-10')}>
            <PageTransition id={pathname} className={nine ? 'nine-page' : undefined}>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  )
}
