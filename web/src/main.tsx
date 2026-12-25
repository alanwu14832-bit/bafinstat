import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { TEAM, teamAsset } from './config/team'
import App from './App'
import { whenContentShown } from './lib/contentShown'
import { mayReload } from './lib/staleFiles'
import { fetchHeroAhead } from './config/hero'
import { ARCHIVE } from './config/archive'
import { watchErrors } from './lib/siteErrors'
import { isOurs } from './lib/serviceWorkers'
import { keepBarsSteady } from './lib/steadyBars'

// 網站錯誤次數: errors nothing else caught are counted for the console (lib/siteErrors; not in a saved copy or tests)
watchErrors()

// iPhone: the bars at the top and the foot stay where they are when iOS goes on counting a closed keyboard (lib/steadyBars)
keepBarsSteady()

// 總覽's opening photo starts with the app on the front page (config/hero.ts), not when the page has been drawn.
if (location.pathname === import.meta.env.BASE_URL) fetchHeroAhead()

// Use the team mark as the tab icon when it exists; otherwise keep the inline SVG baseball. Its small copy
// (public/mark-s.png: the 512 px one is 100 KB), and only once the page has its content (lib/contentShown).
whenContentShown(() => {
  const logo = new Image()
  logo.onload = () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (link) link.href = logo.src
  }
  logo.src = teamAsset(TEAM.mark === 'mark.png' ? 'mark-s.png' : TEAM.mark)
})

// Service workers: the old practice-reminder one (it cached pages) is removed from anyone who still has it; the site's own
// two stay (lib/serviceWorkers: 比賽推播通知, and 離線版 on a recorder's device), and the database hears that this device
// is still here. A saved version under /v/<id>/ leaves them alone: opened once, it used to take the notifications with it.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((rs) => {
    for (const r of rs) if (!isOurs(r)) void r.unregister()
    if (!ARCHIVE) whenContentShown(() => void import('./lib/push').then((m) => m.refreshPush()).catch(() => undefined))
  }).catch(() => undefined)
}

// Pressed states. A mouse gets :active; a finger does not reliably (iOS needs a touch listener, Android
// delays it to rule out a scroll), so touches mark the element with data-pressed from the moment they land.
// A scroll takes the pointer over (pointercancel), which lifts the mark so a swiped-past card never sinks.
document.addEventListener('touchstart', () => undefined, { passive: true })
const PRESSABLE = 'button, [role="button"], [role="tab"], summary, .press, .lift'
let pressed: Element | null = null
const release = () => { pressed?.removeAttribute('data-pressed'); pressed = null }
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return
  release()
  const el = (e.target as Element | null)?.closest?.(PRESSABLE)
  if (!el || el.matches(':disabled')) return
  pressed = el
  el.setAttribute('data-pressed', '')
}, { passive: true })
for (const type of ['pointerup', 'pointercancel', 'dragstart'] as const) document.addEventListener(type, release, { passive: true })

// After the site is updated, the old version's page files are gone: a page opened from a tab left open then fails to
// download. Reload once to get the new version (not again within a minute, so a dead connection cannot loop it).
window.addEventListener('vite:preloadError', (e) => {
  if (!mayReload()) return   // fetched ahead of time, or no connection: the page on the screen stays
  try {
    const at = Number(sessionStorage.getItem('bafin.reloadedAt') || 0)
    if (Date.now() - at < 60_000) return   // the page's own error message takes over
    sessionStorage.setItem('bafin.reloadedAt', String(Date.now()))
  } catch { return }
  e.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
