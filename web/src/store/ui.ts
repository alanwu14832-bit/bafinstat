import { create } from 'zustand'
import type { RosterSort } from '../data/rosterSort'

export type ThemeMode = 'system' | 'light' | 'dark'
export type FontMode = 'serif' | 'sans'

const THEME_KEY = 'bafin.theme'
const SIDEBAR_KEY = 'bafin.sidebar'
const FONT_KEY = 'bafin.font'
const ROSTER_SORT_KEY = 'bafin.rosterSort'
const SPRAY_PCT_KEY = 'bafin.spray.pct.v1'

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* storage unavailable (private mode, SSR) */
  }
}

function initialTheme(): ThemeMode {
  const v = readStorage(THEME_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

let themeTimer: number | undefined
export function applyTheme(mode: ThemeMode, animate = false) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    window.clearTimeout(themeTimer)
    themeTimer = window.setTimeout(() => root.classList.remove('theme-transition'), 320)
  }
  if (mode === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', mode)
  syncThemeColor()
}

/** The phone's status bar takes the page background, so the top of the screen reads as one surface. */
function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]')
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  if (meta && bg) meta.setAttribute('content', bg)
}
if (typeof window !== 'undefined') window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', syncThemeColor)

export function applyFont(mode: FontMode) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (mode === 'sans') root.removeAttribute('data-font')
  else root.setAttribute('data-font', mode)
}

interface UiState {
  sidebarCollapsed: boolean
  /** 紀錄比賽 on a touch screen folds the sidebar for that visit only (not saved; a toggle opens it again) */
  sidebarAuto: boolean
  setSidebarAuto: (auto: boolean) => void
  mobileNavOpen: boolean
  /** 球員快看 (components/ui/PlayerPeek): the player whose summary is open beside a stats table, and which table's;
   *  the shell makes room for the panel on a wide screen and closes it when the page changes */
  peek: { name: string; tab: 'batting' | 'pitching' | 'fielding' } | null
  setPeek: (peek: UiState['peek']) => void
  theme: ThemeMode
  /** sans (system face, default) or serif (宋體) */
  font: FontMode
  setFont: (mode: FontMode) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebar: () => void
  setMobileNavOpen: (open: boolean) => void
  setTheme: (mode: ThemeMode) => void
  /** 球員排序 everywhere players are listed: by jersey number (default) or surname; remembered on this device */
  rosterSort: RosterSort
  setRosterSort: (mode: RosterSort) => void
  /** 落點圖 shows each slice as a share of the balls (%) instead of the count; one switch for every 落點 chart, remembered on this device */
  sprayPct: boolean
  setSprayPct: (on: boolean) => void
}

export const useUiStore = create<UiState>((set, get) => ({
  sidebarCollapsed: readStorage(SIDEBAR_KEY) === 'collapsed',
  sidebarAuto: false,
  setSidebarAuto: (auto) => set({ sidebarAuto: auto }),
  mobileNavOpen: false,
  peek: null,
  setPeek: (peek) => set({ peek }),
  theme: initialTheme(),
  font: readStorage(FONT_KEY) === 'serif' ? 'serif' : 'sans',
  setFont: (mode) => {
    writeStorage(FONT_KEY, mode === 'sans' ? null : mode)
    applyFont(mode)
    set({ font: mode })
  },
  setSidebarCollapsed: (collapsed) => {
    writeStorage(SIDEBAR_KEY, collapsed ? 'collapsed' : 'expanded')
    set({ sidebarCollapsed: collapsed })
  },
  toggleSidebar: () => {
    const shown = get().sidebarCollapsed || get().sidebarAuto
    set({ sidebarAuto: false })
    get().setSidebarCollapsed(!shown)
  },
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setTheme: (mode) => {
    writeStorage(THEME_KEY, mode === 'system' ? null : mode)
    applyTheme(mode, true)
    set({ theme: mode })
  },
  rosterSort: readStorage(ROSTER_SORT_KEY) === 'surname' ? 'surname' : 'number',
  setRosterSort: (mode) => {
    writeStorage(ROSTER_SORT_KEY, mode === 'number' ? null : mode)
    set({ rosterSort: mode })
  },
  sprayPct: readStorage(SPRAY_PCT_KEY) === '1',
  setSprayPct: (on) => {
    writeStorage(SPRAY_PCT_KEY, on ? '1' : null)
    set({ sprayPct: on })
  },
}))

// Sync the DOM attribute with the persisted preference on load.
applyTheme(useUiStore.getState().theme)
applyFont(useUiStore.getState().font)
