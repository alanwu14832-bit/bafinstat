import { useEffect, useState, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, Ellipsis, Lock, PenLine, Radio } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { IconJersey, IconScoreboard } from '../icons/baseball'
import { findNavItem, type NavIcon } from './nav'
import { useAccess } from '../../hooks/useAccess'
import { useLiveIds } from '../../hooks/useLiveGames'
import { anyPlaying } from '../../data/liveGames'
import { useUiStore } from '../../store/ui'
import { cx } from '../../lib/format'
import { openGameId } from '../../lib/pageViews'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { useGameWaits } from './WaitingLine'

/** 數據: the four stats pages behind one tab; the top bar's 總覽｜打擊｜投球｜守備 switch moves between them (DataSwitch). */
export const DATA_PAGES = [
  { to: '/', label: '總覽' },
  { to: '/batting', label: '打擊' },
  { to: '/pitching', label: '投球' },
  { to: '/fielding', label: '守備' },
] as const
/** which stats page this address is (投手休息表 is its own page, under 更多) */
export const dataPageOf = (pathname: string): string | null => (pathname === '/' ? '/' : DATA_PAGES.find((p) => p.to !== '/' && pathname === p.to)?.to ?? null)

type TabKey = 'live' | 'games' | 'players' | 'data' | 'record' | 'more'
// (the order is the user's, 2026-12-17: the numbers first, then the people, then the games; 紀錄 for 紀錄員 and up, the
// user's ask the same day, just before 更多)
const TABS: Array<{ key: TabKey; label: string; to?: string; icon: NavIcon }> = [
  { key: 'data', label: '數據', to: '/', icon: BarChart3 },
  { key: 'players', label: '球員', to: '/players', icon: IconJersey },
  { key: 'live', label: '即時', to: '/live', icon: Radio },
  { key: 'games', label: '比賽', to: '/games', icon: IconScoreboard },
  { key: 'record', label: '紀錄', to: '/record', icon: PenLine },
  { key: 'more', label: '更多', icon: Ellipsis },
]
/** 數據 opens the stats page this device was reading last (the user's list, item 6) */
export const LAST_DATA_KEY = 'bafin.data.last.v1'
const readLastData = () => { try { const v = localStorage.getItem(LAST_DATA_KEY); return v && dataPageOf(v) ? v : '/' } catch { return '/' } }
export function tabOf(pathname: string): TabKey {
  if (pathname.startsWith('/live')) return 'live'
  if (pathname.startsWith('/games')) return 'games'
  if (pathname.startsWith('/players')) return 'players'
  return dataPageOf(pathname) ? 'data' : 'more'
}

/** The pages that keep the whole screen on a phone: 紀錄比賽 (the recording pad) has no bottom tabs. */
export const hasBottomNav = (pathname: string) => !/^\/(record|print)(\/|$)/.test(pathname)   // (/recordbook is not the pad)

/**
 * 手機底部分頁 (2026-12-17, design C): 數據・球員・即時・比賽・(紀錄)・更多, under the thumb in the app shell (index.css `app:` — a phone, and since the user's 「Ipad也要有APP版」 a touch tablet either way up). 更多 opens the
 * full menu (the drawer the ☰ button used to open, which the top bar no longer shows at this width). The bar is the same
 * glass as the top bar (index.css `.glass`) and its lit pill slides from tab to tab; `data-bottom-nav` tells index.css to keep the page's end and the toasts clear of it (--bottom-nav).
 */
export function BottomNav() {
  const { pathname, search } = useLocation()
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen)
  const drawerOpen = useUiStore((s) => s.mobileNavOpen)
  const reduced = usePrefersReducedMotion()
  const access = useAccess()
  // a game being recorded right now: a red dot on 即時 (the user's list, item 3)
  const live = anyPlaying(useLiveIds())   // (保留比賽 may wait for days: no dot)
  const waits = useGameWaits()
  const [lastData, setLastData] = useState(readLastData)
  useEffect(() => {
    const page = dataPageOf(pathname)
    if (!page) return
    setLastData(page)
    try { localStorage.setItem(LAST_DATA_KEY, page) } catch { /* storage unavailable */ }
  }, [pathname])
  if (!hasBottomNav(pathname)) return null
  const active = tabOf(pathname)
  // what a tab opens and the level it needs (球員 and the stats pages but 總覽 ask for an account where the site keeps them
  // to its players: the 校隊's and 霸龍's sites; the user's list, item 5)
  const target = (key: TabKey, to?: string) => (key === 'data' ? (access.level >= 1 ? lastData : '/') : to)
  const locked = (to?: string) => !access.pending && !!to && (findNavItem(to.split('?')[0])?.level ?? 0) > access.level
  const tabs = TABS.filter((t) => t.key !== 'record' || access.level >= 2)
  const item = (on: boolean) => cx('tap-44 relative flex-1 min-w-0 h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer select-none transition-colors motion-reduce:transition-none',
    // (the open tab's word is ink, its icon keeps the team's colour: gold over a dark page read 2.8:1 through the glass)
    on ? 'text-ink font-semibold' : 'text-ink-2 font-medium')
  // the lit pill is one element that moves to the tab now open (framer's shared layout), not five that switch on and off
  const mark = (on: boolean, Icon: NavIcon, extra?: 'live' | 'waits' | 'lock') => (
    <span className="relative inline-flex items-center justify-center h-7 w-[52px]">
      {on && <motion.span layoutId="bottom-tab-pill" className="absolute inset-0 rounded-full bg-accent-soft" transition={reduced ? { duration: 0 } : { type: 'spring', visualDuration: 0.28, bounce: 0.15 }} />}
      <Icon className={cx('relative size-[22px]', on && 'text-accent-text')} strokeWidth={on ? 2.1 : 1.8} />
      {extra === 'live' && <span aria-hidden data-live-dot className="absolute top-0.5 right-3 size-2.5 rounded-full bg-[var(--critical)] ring-2 ring-[var(--bg)] motion-safe:animate-pulse" />}
      {extra === 'waits' && <span aria-hidden data-waits-dot className="absolute top-0.5 right-3 size-2.5 rounded-full bg-[var(--warning)] ring-2 ring-[var(--bg)]" />}
      {extra === 'lock' && <Lock aria-hidden className="absolute -top-0.5 right-2.5 size-3 text-muted" strokeWidth={2.2} />}
    </span>
  )
  // the tab already open: a tap takes the page back to its top (as in a phone's own apps; the user's list, item 13). A page
  // below the tab's own (a game, opened from its link or over the list) goes back to the tab's page instead
  const isOwn = (href: string) => pathname === href.split('?')[0] && !openGameId(pathname, search)
  const toTop = (e: MouseEvent) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }) }
  return (
    <nav aria-label="主要分頁" data-bottom-nav className="glass hidden app:block print:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border pb-[env(safe-area-inset-bottom)]">
      {/* (on a tablet the tabs keep together in the middle instead of spreading over the whole width) */}
      <div className="flex items-stretch px-1.5 pt-1 pb-1 max-w-[640px] mx-auto">
        {tabs.map(({ key, label, to, icon }) => {
          const on = key === active
          if (!to) return (
            <button key={key} type="button" aria-haspopup="dialog" aria-expanded={drawerOpen} aria-current={on ? 'page' : undefined} onClick={() => setMobileNavOpen(true)} className={cx(item(on), 'bg-transparent border-0')}>
              {mark(on, icon)}{label}
            </button>
          )
          const href = target(key, to)!
          const lock = locked(href), dot = key === 'live' && live ? 'live' : key === 'record' && waits ? 'waits' : undefined
          const name = `${label}${dot === 'live' ? '（比賽進行中）' : dot ? '（有比賽還沒上傳）' : ''}${lock ? '（登入後才能看）' : ''}`
          return <Link key={key} to={href} aria-label={name !== label ? name : undefined} aria-current={on ? 'page' : undefined} onClick={on && isOwn(href) ? toTop : undefined} className={item(on)}>{mark(on, icon, dot ?? (lock ? 'lock' : undefined))}{label}</Link>
        })}
      </div>
    </nav>
  )
}

/** 總覽｜打擊｜投球｜守備 in the top bar on a phone (in place of the page's name), on those four pages. */
export function DataSwitch({ className }: { className?: string }) {
  const { pathname } = useLocation()
  const access = useAccess()
  if (!dataPageOf(pathname)) return null
  return (
    <nav aria-label="數據頁面" className={cx('inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-surface-2 min-w-0', className)}>
      {DATA_PAGES.map((p) => (
        <NavLink key={p.to} to={p.to} end className={({ isActive }) => cx('tap-44 h-9 px-2.5 min-[380px]:px-3 inline-flex items-center rounded-[6px] text-[13px] font-medium whitespace-nowrap transition-colors motion-reduce:transition-none',
          isActive ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_var(--border)]' : 'text-ink-2')}>
          {p.label}
          {/* (a page that asks for an account where this one has none) */}
          {!access.pending && (findNavItem(p.to)?.level ?? 0) > access.level && <Lock aria-label="登入後才能看" className="ml-1 size-3 text-muted" strokeWidth={2.2} />}
        </NavLink>
      ))}
    </nav>
  )
}
