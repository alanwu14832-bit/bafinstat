import { motion } from 'framer-motion'
import { Lock, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { canCoach, useAccess } from '../../hooks/useAccess'
import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { NAV_GROUPS } from './nav'
import { TeamLogo } from '../ui/TeamLogo'
import { useUiStore } from '../../store/ui'
import { SidebarAccount } from './SidebarAccount'
import { useMediaQuery, usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { Sheet } from '../ui/Sheet'
import { FontToggle, ThemeToggle } from './ThemeToggle'
import { useGameWaits } from './WaitingLine'

// the collapse shortcut is Ctrl+B on Windows / Linux and ⌘B on Apple devices (AppShell accepts both)
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)
const SHORTCUT = IS_MAC ? '⌘B' : 'Ctrl B'
import { TEAM } from '../../config/team'

export const SIDEBAR_WIDTH = 248
export const SIDEBAR_WIDTH_COLLAPSED = 72

const EASE = [0.22, 1, 0.36, 1] as const
const WIDTH_TRANSITION = { type: 'tween', duration: 0.24, ease: EASE } as const

interface NavListProps {
  collapsed: boolean
  reduced: boolean
}

/** Grouped nav list. Icons keep a fixed x-position; labels fade and are clipped by the link. */
function NavList({ collapsed, reduced }: NavListProps) {
  const access = useAccess(), { level } = access
  // 球員 pages show to everyone (with a lock until signed in); 紀錄員 and 管理者 pages only to those who may open them, and
  // so do the 教練以上 ones (賽前近況)
  const coach = canCoach(access)
  const waits = useGameWaits()
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => (i.level ?? 0) <= Math.max(level, 1) && (!i.coach || coach)) })).filter((g) => g.items.length)
  return (
    <div className="flex flex-col gap-5 px-3">
      {groups.map((group, gi) => (
        <div key={gi}>
          {group.label && (
            <div className={cx('h-5 px-2.5 mb-1 text-[11px] font-medium text-muted whitespace-nowrap overflow-hidden transition-opacity', collapsed ? 'opacity-0' : 'opacity-100')} aria-hidden={collapsed}>
              {group.label}
            </div>
          )}
          <ul className="flex flex-col gap-0.5" role="list">
            {group.items.map(({ to, label, icon: Icon, level: need = 0 }) => (
              <li key={to} className="relative group">
                <NavLink
                  to={to}
                  end={to === '/'}
                  title={collapsed ? label : undefined}
                  aria-label={to === '/record' && waits ? `${label}（有比賽還沒上傳）` : label}
                  className={({ isActive }) =>
                    cx(
                      'press relative flex items-center h-9 rounded-[var(--radius-sm)] pl-[13px] pr-3 overflow-hidden whitespace-nowrap',
                      'text-[13px] transition-colors motion-reduce:transition-none',
                      isActive ? 'text-ink font-medium' : 'text-ink-2 hover:text-ink hover:bg-surface-2 active:bg-surface-3',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-0 rounded-[10px] bg-surface-3/80"
                          transition={reduced ? { duration: 0 } : { type: 'spring', visualDuration: 0.25, bounce: 0.05 }}
                        />
                      )}
                      <Icon className="relative size-[18px] shrink-0" strokeWidth={isActive ? 2.1 : 1.8} />
                      {to === '/record' && waits && <span aria-hidden data-waits-dot className="absolute left-[25px] top-[7px] size-2.5 rounded-full bg-[var(--warning)] ring-2 ring-[var(--bg)]" />}
                      <motion.span
                        className="relative ml-3"
                        initial={false}
                        animate={{ opacity: collapsed ? 0 : 1 }}
                        transition={reduced ? { duration: 0 } : { duration: 0.16, ease: EASE, delay: collapsed ? 0 : 0.06 }}
                        aria-hidden={collapsed}
                      >
                        {label}
                      </motion.span>
                      {need > level && !collapsed && <Lock aria-label="登入後才能看" className="relative ml-auto size-3.5 text-muted shrink-0" />}
                    </>
                  )}
                </NavLink>
                {collapsed && (
                  <span
                    role="tooltip"
                    className={cx(
                      'pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 z-50 whitespace-nowrap',
                      'rounded-[6px] bg-ink text-bg text-xs font-medium px-2 py-1 shadow-[var(--shadow-hover)]',
                      'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-100 motion-reduce:transition-none',
                    )}
                  >
                    {label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Brand({ collapsed, reduced }: { collapsed: boolean; reduced: boolean }) {
  return (
    <div className="flex items-center h-14 shrink-0 pl-[15px] pr-3 mx-3 overflow-hidden whitespace-nowrap">
      <span className="-ml-1 inline-flex"><TeamLogo size={30} /></span>
      <motion.div
        className="ml-2.5 leading-none min-w-0"
        initial={false}
        animate={{ opacity: collapsed ? 0 : 1 }}
        transition={reduced ? { duration: 0 } : { duration: 0.16, ease: EASE, delay: collapsed ? 0 : 0.06 }}
        aria-hidden={collapsed}
      >
        <div className="text-[13.5px] font-semibold text-ink leading-4 tracking-[-0.01em]">{TEAM.org}</div>
        <div className="text-[11px] text-muted leading-4 mt-px">{TEAM.short}・數據平台</div>
      </motion.div>
    </div>
  )
}

/** 紀錄比賽 on a touch screen (an iPad, either way up) folds the sidebar while the page is open, so the
 *  recording pad gets the width; the saved choice is left alone and the toggle / Ctrl+B open it again. */
function useRecordAutoCollapse() {
  const { pathname } = useLocation()
  const touch = useMediaQuery('(pointer: coarse)')
  const setAuto = useUiStore((s) => s.setSidebarAuto)
  const fold = pathname === '/record' && touch
  useEffect(() => { setAuto(fold) }, [fold, setAuto])
}

/** Desktop sidebar: animated width, persisted collapsed state, Ctrl/Cmd+B toggle. */
export function Sidebar() {
  useRecordAutoCollapse()
  const collapsed = useUiStore((s) => s.sidebarCollapsed || s.sidebarAuto)
  const toggle = useUiStore((s) => s.toggleSidebar)
  const reduced = usePrefersReducedMotion()
  const width = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH

  return (
    <motion.aside
      data-testid="sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      initial={false}
      animate={{ width }}
      transition={reduced ? { duration: 0 } : WIDTH_TRANSITION}
      className="hidden side:flex print:hidden! flex-col sticky top-0 h-screen shrink-0 bg-bg z-40"
      style={{ width }}
    >
      <Brand collapsed={collapsed} reduced={reduced} />
      {/* a long menu (紀錄員／管理者) on a short screen scrolls here; it used to squash the brand and run off the bottom */}
      <nav aria-label="主選單" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pt-2 pb-4">
        <NavList collapsed={collapsed} reduced={reduced} />
      </nav>
      <SidebarAccount collapsed={collapsed} reduced={reduced} />
      <div className="px-3 py-3 border-t border-border">
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? '展開側邊欄' : '收合側邊欄'}
          aria-expanded={!collapsed}
          title={`${collapsed ? '展開' : '收合'} (${SHORTCUT})`}
          className="flex items-center h-9 w-full rounded-[var(--radius-sm)] pl-[13px] pr-3 text-ink-2 hover:text-ink hover:bg-surface-2 overflow-hidden whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none"
        >
          {collapsed ? <PanelLeftOpen className="size-[18px] shrink-0" strokeWidth={1.8} /> : <PanelLeftClose className="size-[18px] shrink-0" strokeWidth={1.8} />}
          <motion.span className="ml-3 text-[12px]" initial={false} animate={{ opacity: collapsed ? 0 : 1 }} transition={reduced ? { duration: 0 } : { duration: 0.16, ease: EASE }} aria-hidden={collapsed}>
            收合側邊欄 <kbd className="ml-1.5 text-muted font-body text-[11px]">{SHORTCUT}</kbd>
          </motion.span>
        </button>
      </div>
    </motion.aside>
  )
}

/** Mobile off-canvas drawer: a left sheet that can be dragged shut; closes on route change, Esc, scrim. */
export function MobileDrawer() {
  const open = useUiStore((s) => s.mobileNavOpen)
  const setOpen = useUiStore((s) => s.setMobileNavOpen)
  const reduced = usePrefersReducedMotion()
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false) }, [pathname, setOpen])
  return (
    <Sheet open={open} onClose={() => setOpen(false)} ariaLabel="主選單" side="left" desktopFrom="never" className="side:hidden print:hidden">
      <div className="flex items-center justify-between pr-3">
        <Brand collapsed={false} reduced={reduced} />
        <button type="button" onClick={() => setOpen(false)} aria-label="關閉選單" className="size-9 inline-flex items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 active:bg-surface-3 cursor-pointer">
          <X className="size-5" />
        </button>
      </div>
      <nav aria-label="主選單" className="pt-2 pb-4">
        <NavList collapsed={false} reduced={reduced} />
      </nav>
      <div className="px-3 pt-3 border-t border-border flex flex-col gap-2">
        <span className="text-[11px] font-medium text-muted">外觀</span>
        <ThemeToggle size="md" />
        <FontToggle size="md" />
      </div>
      <div className="pb-3"><SidebarAccount collapsed={false} reduced={reduced} /></div>
    </Sheet>
  )
}
