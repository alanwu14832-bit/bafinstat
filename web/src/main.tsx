import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { TEAM, teamAsset } from './config/team'
import App from './App'
import { whenContentShown } from './lib/contentShown'
import { HERO } from './config/hero'

// 總覽's opening photo is the largest thing on its first screen, and the page only asked for it once it had been
// drawn (measured on a slow phone, 2026-12-07: the photo arrived 2.5 s after the words). On the front page it starts
// with the app instead; SeasonHero's <picture> then finds it already here (kept in `heroAhead` so it stays in memory).
const heroAhead = HERO.photo && location.pathname === import.meta.env.BASE_URL ? new Image() : null
if (heroAhead) heroAhead.src = HERO.mobile && window.matchMedia?.('(max-width: 639px)').matches ? HERO.mobile : HERO.photo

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

// The practice reminders are gone; remove the service worker they needed from anyone who already has it.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister())).catch(() => undefined)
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
