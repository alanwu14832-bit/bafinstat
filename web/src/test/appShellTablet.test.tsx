/**
 * 2026-12-17, the user: 「Ipad也要有APP版，像是手機」 — a touch tablet, either way up, wears the phone's shell: bottom tabs, the
 * full menu behind 更多, no sidebar. The shell is one of three states (index.css `app:` / `mid:` / `side:`,
 * components/layout/shell.ts for the code).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AppShell } from '../components/layout/AppShell'
import { APP_SHELL, NO_SIDEBAR, noSidebar } from '../components/layout/shell'
import { useUiStore } from '../store/ui'

const realMatchMedia = window.matchMedia
/** a device: its width and whether its main pointer is a finger */
const device = (width: number, touch: boolean) => {
  const one = (q: string) => q.split(' and ').every((part) => {
    const max = /max-width:\s*([\d.]+)px/.exec(part), min = /min-width:\s*([\d.]+)px/.exec(part)
    if (max) return width <= Number(max[1])
    if (min) return width >= Number(min[1])
    if (part.includes('pointer: coarse')) return touch
    if (part.includes('pointer: fine')) return !touch
    return false
  })
  window.matchMedia = ((query: string) => ({ matches: query.split(',').some((q) => one(q.trim())), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
}
const shell = (path = '/') => render(<MemoryRouter initialEntries={[path]}><AppShell><div>content</div></AppShell></MemoryRouter>)
beforeEach(() => useUiStore.setState({ sidebarCollapsed: false, sidebarAuto: false, mobileNavOpen: false, peek: null }))
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

describe('which shell a screen wears', () => {
  it('a phone and a touch tablet either way up wear the app shell; a mouse screen of the same width does not', () => {
    const app = (w: number, touch: boolean) => { device(w, touch); return window.matchMedia(APP_SHELL).matches }
    expect([[390, true], [744, true], [820, true], [1180, true], [1376, true]].map(([w, t]) => app(w as number, t as boolean))).toEqual([true, true, true, true, true])
    // a narrow window with a mouse is still a phone-sized page; from 768 px it is not, and a big touch screen is a desktop
    expect([[600, false], [900, false], [1180, false], [1440, false], [1600, true]].map(([w, t]) => app(w as number, t as boolean))).toEqual([true, false, false, false, false])
    device(900, false); expect(noSidebar()).toBe(true)
    device(1180, false); expect(noSidebar()).toBe(false)
    device(1180, true); expect(noSidebar()).toBe(true)
  })
  it('the stylesheet and the code read the same query', () => {
    const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
    expect(css).toContain(`@custom-variant app {\n  @media ${APP_SHELL} { @slot; }`)
    expect(css).toContain(`@media ${APP_SHELL} {\n  :root:has([data-bottom-nav]) { --bottom-nav: 61px; }`)
    expect(NO_SIDEBAR).toContain(APP_SHELL)
    for (const v of ['mid', 'side']) expect(css).toContain(`@custom-variant ${v} {`)
  })
})

describe('the shell on the page', () => {
  it('the sidebar, the tabs, the switch and the ☰ each follow their state', () => {
    shell('/batting')
    expect(screen.getByTestId('sidebar').className).toMatch(/\bhidden side:flex\b/)
    expect(screen.getByRole('navigation', { name: '主要分頁' }).className).toMatch(/\bhidden app:block\b/)
    expect(screen.getByRole('navigation', { name: '數據頁面' }).parentElement!.className).toMatch(/\bhidden app:block\b/)
    // with tabs on the page the ☰ is only for the narrow mouse window; the grid makes room for the sidebar only where it shows
    expect(screen.getByRole('button', { name: '開啟選單' }).className).toMatch(/\bhidden mid:inline-flex\b/)
    expect(document.querySelector('.side\\:grid-cols-\\[auto_minmax\\(0\\,1fr\\)\\]')).not.toBeNull()
    cleanup()
    // 紀錄比賽 has no tabs: the ☰ is there wherever the sidebar is not (an iPad on its side included)
    shell('/record')
    expect(screen.queryByRole('navigation', { name: '主要分頁' })).toBeNull()
    expect(screen.getByRole('button', { name: '開啟選單' }).className).toMatch(/\binline-flex side:hidden\b/)
  })
  it('on an iPad on its side Ctrl+B opens the menu drawer (there is no sidebar to fold)', () => {
    device(1180, true)
    shell('/')
    act(() => { fireEvent.keyDown(window, { key: 'b', ctrlKey: true }) })
    expect(useUiStore.getState().mobileNavOpen).toBe(true)
    expect(useUiStore.getState().sidebarCollapsed).toBe(false)
  })
})
