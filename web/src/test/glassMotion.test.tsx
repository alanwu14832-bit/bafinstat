/**
 * 2026-12-17, 玻璃統一＋有意義的動態 (the user: 「做玻璃統一和動態」): one frosted material for the bars that float over the page,
 * and three motions that say where things go — the bottom tabs' lit pill, the 卡片 list on a new order, and 球員快看's name and
 * number travelling to the 球員 card through the browser's view transition.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AppShell } from '../components/layout/AppShell'
import { SectionNav } from '../components/layout/SectionNav'
import { BottomNav } from '../components/layout/BottomNav'
import { PageTransition, Reveal } from '../components/motion/Reveal'
import { BattingPage } from '../pages/Batting'
import { PlayersPage } from '../pages/Players'
import { viewTransitionActive, withViewTransition } from '../lib/viewTransition'
import { useDataStore } from '../store/data'
import { useUiStore } from '../store/ui'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'

type Doc = { startViewTransition?: unknown }
const realMatchMedia = window.matchMedia
beforeEach(() => {
  useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS })
  useUiStore.setState({ peek: null, mobileNavOpen: false })
  try { localStorage.clear() } catch { /* none */ }
})
afterEach(() => { cleanup(); delete (document as unknown as Doc).startViewTransition; window.matchMedia = realMatchMedia })

describe('玻璃: one material for the floating bars', () => {
  it('the top bar, the section chips and the bottom tabs wear it', () => {
    render(<MemoryRouter initialEntries={['/batting']}><AppShell><section id="a">a</section><section id="b">b</section><SectionNav items={[{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }]} /></AppShell></MemoryRouter>)
    expect(document.querySelector('header')).toHaveClass('glass')
    expect(screen.getByRole('navigation', { name: '主要分頁' })).toHaveClass('glass')
    expect(screen.getByRole('navigation', { name: '本頁區塊' })).toHaveClass('glass')
  })
  it('falls back to a plain bar without blur support and for a device that asked for less see-through', () => {
    const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
    expect(css).toMatch(/\.glass\s*\{[^}]*backdrop-filter: blur\(20px\)/)
    expect(css).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\)/)
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)\s*\{\s*\.glass \{ background: var\(--bg\)/)
    // the pinned score bar keeps the board's own dark under the glass
    expect(readFileSync(resolve(__dirname, '../pages/Live.tsx'), 'utf8')).toContain("'--glass-bg': 'var(--board)'")
  })
})

describe('底部分頁: one lit pill', () => {
  it('only the open tab holds it', () => {
    render(<MemoryRouter initialEntries={['/players']}><BottomNav /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: '主要分頁' })
    expect(nav.querySelectorAll('.bg-accent-soft')).toHaveLength(1)
    expect(within(nav).getByRole('link', { name: '球員' }).querySelector('.bg-accent-soft')).not.toBeNull()
  })
})

describe('連續變形: a page change through the view transition', () => {
  it('without the browser feature, or with motion reduced, the change is plain and at once', () => {
    const update = vi.fn()
    withViewTransition(update)
    expect(update).toHaveBeenCalledTimes(1)
    const start = vi.fn()
    ;(document as unknown as Doc).startViewTransition = start
    window.matchMedia = ((q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    withViewTransition(update)
    expect(update).toHaveBeenCalledTimes(2)
    expect(start).not.toHaveBeenCalled()
  })
  it('with it, the change runs inside the transition, waits for the new page, and the arriving page skips its entrances', async () => {
    let done: () => void = () => {}
    const finished = new Promise<void>((r) => { done = r })
    let ran: Promise<void> | void = undefined
    ;(document as unknown as Doc).startViewTransition = (cb: () => Promise<void> | void) => { ran = cb(); return { finished } }
    let ready = false
    const update = vi.fn(() => { expect(viewTransitionActive()).toBe(true) })
    withViewTransition(update, () => ready, 2000)
    expect(update).toHaveBeenCalledTimes(1)
    // an entrance that mounts now is carried in whole: no fade of its own
    render(<><Reveal data-testid="r">x</Reveal><PageTransition id="/players"><span data-testid="p">y</span></PageTransition></>)
    expect(screen.getByTestId('r').style.opacity).toBe('')
    expect(screen.getByTestId('p').parentElement!.style.opacity).toBe('1')
    let settled = false
    void Promise.resolve(ran).then(() => { settled = true })
    await new Promise((r) => setTimeout(r, 60))
    expect(settled).toBe(false)
    ready = true
    await new Promise((r) => setTimeout(r, 60))
    expect(settled).toBe(true)
    done(); await finished; await Promise.resolve()
    expect(viewTransitionActive()).toBe(false)
    cleanup()
    // afterwards an entrance fades in as before
    render(<Reveal data-testid="r2">x</Reveal>)
    expect(screen.getByTestId('r2').style.opacity).toBe('0')
  })
  it('球員快看 and the 球員 card name the same two things; 看完整球員頁 goes through the transition', async () => {
    function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div> }
    let ran: Promise<void> | void = undefined
    const start = vi.fn((cb: () => Promise<void> | void) => { ran = cb(); return { finished: new Promise<void>(() => {}) } })
    ;(document as unknown as Doc).startViewTransition = start
    render(<MemoryRouter initialEntries={['/batting']}><Routes><Route path="/batting" element={<><BattingPage /><Where /></>} /><Route path="/players" element={<><PlayersPage /><Where /></>} /></Routes></MemoryRouter>)
    const row = document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')[1]
    const name = row.dataset.rowKey!
    fireEvent.click(row)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name }).style.viewTransitionName).toBe('player-name')
    fireEvent.click(within(dialog).getByRole('link', { name: '看完整球員頁' }))
    expect(start).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('where').textContent).toContain(`/players?player=${encodeURIComponent(name)}`)
    const card = document.getElementById('p-card')!
    const named = [...card.querySelectorAll<HTMLElement>('[style*="view-transition-name"]')].map((e) => e.style.viewTransitionName)
    expect(named).toContain('player-name')
    expect(named).toContain('player-number')
    expect(within(card).getAllByText(name).length).toBeGreaterThan(0)
    await ran   // (the wait for the new page ends before the test does: its timer would look for a page that is gone)
  })
})
