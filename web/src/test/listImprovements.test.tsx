/**
 * 2026-12-17, the user's picks from the improvement list (「1,2,3,5,6,7,8,9,10,11,13 可以照你說的改」) and 「APP版下面的應該要有
 * 「紀錄」給記錄員點」: the summary in the address and the back button, small samples, the panel over the page below 1280,
 * fewer columns beside a docked summary, the team card, the 即時 dot, lock marks, 數據 to the last stats page, a tap on the
 * open tab to the top, the phone summary's swipe, and the 紀錄 tab.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { BattingPage } from '../pages/Batting'
import { AppShell } from '../components/layout/AppShell'
import { BottomNav, DataSwitch, LAST_DATA_KEY } from '../components/layout/BottomNav'
import { StatCards } from '../components/ui/StatCards'
import type { Column } from '../components/ui/DataTable'
import { peekData } from '../data/peek'
import { applyFilters } from '../data/filters'
import { battingLines, fieldingLines, pitchingLines, resolveParams } from '../data/stats'
import { setLiveGameIds } from '../data/liveGames'
import { useDataStore } from '../store/data'
import { useUiStore } from '../store/ui'
import { SEED_DATASET } from '../data/seed'
import { generateDemo, mergeDatasets } from '../data/demo'
import { DEFAULT_FILTERS } from '../data/types'

const realMatchMedia = window.matchMedia
const media = (on: (q: string) => boolean) => {
  window.matchMedia = ((query: string) => ({ matches: on(query), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
}
const cloud0 = useDataStore.getState().cloud
beforeEach(() => {
  useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS, cloud: cloud0 })
  useUiStore.setState({ peek: null, mobileNavOpen: false })
  setLiveGameIds([])
  try { localStorage.clear() } catch { /* none */ }
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; setLiveGameIds([]) })
/** signed out on a site whose stats ask for an account (the tests keep the gate on, as the 校隊's and 霸龍's sites do) */
const signedOut = () => useDataStore.setState({ cloud: { ...cloud0, configured: true, status: 'ready', authReady: true, user: null, role: null } })

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div> }
function Back() { const nav = useNavigate(); return <button type="button" onClick={() => nav(-1)}>瀏覽器上一頁</button> }
const batting = (url = '/batting') => render(
  <MemoryRouter initialEntries={['/', url]} initialIndex={1}><Routes>
    <Route path="/batting" element={<><BattingPage /><Where /><Back /></>} />
    <Route path="/" element={<Where />} />
  </Routes></MemoryRouter>,
)
const rows = () => [...document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')]

describe('item 2: the summary is in the address', () => {
  it('the back button closes it and stays on the page; ✕ goes back over the entry it added', () => {
    batting()
    const name = rows()[0].dataset.rowKey!
    fireEvent.click(rows()[0])
    expect(screen.getByTestId('where').textContent).toBe(`/batting?peek=${encodeURIComponent(name)}`)
    fireEvent.click(screen.getByRole('button', { name: '瀏覽器上一頁' }))
    expect(screen.getByTestId('where').textContent).toBe('/batting')
    // (the sheet plays its way out; what counts is that nothing is open any more)
    expect(useUiStore.getState().peek).toBeNull()
    // open, step to the next (the same entry), close with ✕: back on /batting, not on the page before it
    fireEvent.click(rows()[0])
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^下一位：/ }))
    expect(screen.getByTestId('where').textContent).toContain('/batting?peek=')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '關閉球員摘要' }))
    expect(screen.getByTestId('where').textContent).toBe('/batting')
  })
  it('a link with ?peek= opens the summary, and closing it only takes the parameter off', () => {
    batting()
    const name = rows()[2].dataset.rowKey!
    cleanup()
    batting(`/batting?peek=${encodeURIComponent(name)}`)
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name })).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '關閉球員摘要' }))
    expect(screen.getByTestId('where').textContent).toBe('/batting')
  })
})

const source = () => {
  const dataset = mergeDatasets(SEED_DATASET, generateDemo(SEED_DATASET.roster))
  const fd = applyFilters(dataset, DEFAULT_FILTERS)
  const params = resolveParams(useDataStore.getState().params, dataset.pitching)
  return { dataset, batters: battingLines(dataset, fd.batting, params), pitchers: pitchingLines(fd.pitching, fd.games, params), fielders: fieldingLines(fd.fielding), batting: fd.batting, pitching: fd.pitching, fielding: fd.fielding, summaries: fd.summaries, allSummaries: fd.allSummaries, params }
}
describe('item 1: a small sample gets no percentile', () => {
  it('under 10 plate appearances: a note in place of the bars', () => {
    const s = source()
    const few = s.batters.find((b) => b.pa > 0 && b.pa < 10)
    const many = s.batters.find((b) => b.pa >= 10)!
    if (few) {
      const d = peekData(s, few.name, 'batting')!
      expect(d.pct).toEqual([])
      expect(d.pctNote).toBe(`樣本還小：${few.pa} 打席，滿 10 打席才排`)
    }
    const d = peekData(s, many.name, 'batting')!
    expect(d.pct.length).toBe(5)
    expect(d.pctNote).toBeUndefined()
  })
})

describe('item 9: below 1280 px the summary lies over the page, not as a dialog in the middle', () => {
  it('a panel at the right, the page not narrowed, ↑ ↓ and Esc work', () => {
    media((q) => q.includes('min-width: 640px'))
    render(<MemoryRouter initialEntries={['/batting']}><AppShell><BattingPage /></AppShell></MemoryRouter>)
    fireEvent.click(rows()[0])
    const panel = screen.getByTestId('player-peek')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.getElementById('main')!.className).toContain('xl:pr-[396px]')
    panel.focus()
    fireEvent.keyDown(document, { key: 'ArrowDown' })
    expect(useUiStore.getState().peek?.name).toBe(rows()[1].dataset.rowKey)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(useUiStore.getState().peek).toBeNull()
  })
})

describe('item 7: beside a docked summary the table shows fewer columns', () => {
  it('from 22 columns to the name and nine', () => {
    media((q) => q.includes('min-width: 1280px') || q.includes('min-width: 640px'))
    render(<MemoryRouter initialEntries={['/batting']}><BattingPage /></MemoryRouter>)
    const heads = () => document.querySelectorAll('#stats thead th').length
    const before = heads()
    fireEvent.click(rows()[0])
    expect(heads()).toBe(10)
    // in the narrower cells: at 1280 px the ten were 51 px too wide, and OPS, the sorted one, was the one cut off
    expect(document.querySelector('#stats tbody td')?.className.split(' ')).toContain('px-2')
    expect(before).toBeGreaterThan(15)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(heads()).toBe(before)
  })
})

describe('item 10: the card view has the team', () => {
  it('a 球隊合計 card after the players, in the same columns', () => {
    interface L { name: string; pa: number; avg: number | null }
    const cols: Column<L>[] = [{ key: 'name', header: '球員' }, { key: 'pa', header: 'PA' }, { key: 'avg', header: 'AVG', format: (v) => (v === null ? '—' : (v as number).toFixed(3).replace(/^0/, '')) }]
    render(<StatCards columns={cols} rows={[{ name: '甲', pa: 20, avg: 0.3 }, { name: '乙', pa: 10, avg: 0.2 }]} rowKey={(r) => r.name} defaultSort={{ key: 'avg', dir: 'desc' }} team={{ name: '球隊合計', pa: 30, avg: 0.267 }} />)
    const card = screen.getByTestId('team-card')
    expect(card).toHaveTextContent('球隊合計')
    expect(card).toHaveTextContent('30 PA')
    expect(card).toHaveTextContent('.267')
    expect(card).toHaveTextContent('虛線是全隊 AVG')
  })
})

describe('the bottom tabs', () => {
  it('紀錄 for a 紀錄員 and up, not for a reader', () => {
    render(<MemoryRouter initialEntries={['/']}><BottomNav /></MemoryRouter>)
    expect(within(screen.getByRole('navigation', { name: '主要分頁' })).getByRole('link', { name: '紀錄' })).toHaveAttribute('href', '/record')
    cleanup()
    signedOut()
    render(<MemoryRouter initialEntries={['/']}><BottomNav /></MemoryRouter>)
    expect(within(screen.getByRole('navigation', { name: '主要分頁' })).queryByRole('link', { name: /紀錄/ })).toBeNull()
  })
  it('item 3: a red dot on 即時 while a game is recorded', () => {
    render(<MemoryRouter initialEntries={['/']}><BottomNav /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: '主要分頁' })
    expect(nav.querySelector('[data-live-dot]')).toBeNull()
    act(() => setLiveGameIds(['g1']))
    expect(within(nav).getByRole('link', { name: '即時（比賽進行中）' }).querySelector('[data-live-dot]')).not.toBeNull()
  })
  it('item 5: signed out where the stats ask for an account, 球員 and the stats pages carry a lock and 數據 opens 總覽', () => {
    localStorage.setItem(LAST_DATA_KEY, '/pitching')
    signedOut()
    render(<MemoryRouter initialEntries={['/']}><BottomNav /><DataSwitch /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: '主要分頁' })
    expect(within(nav).getByRole('link', { name: '球員（登入後才能看）' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: '即時' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: '數據' })).toHaveAttribute('href', '/')
    const sw = screen.getByRole('navigation', { name: '數據頁面' })
    expect(within(sw).getAllByLabelText('登入後才能看')).toHaveLength(3)
  })
  it('item 6: 數據 opens the stats page this device read last', () => {
    const r = render(<MemoryRouter initialEntries={['/pitching']}><BottomNav /></MemoryRouter>)
    expect(localStorage.getItem(LAST_DATA_KEY)).toBe('/pitching')
    r.unmount()
    render(<MemoryRouter initialEntries={['/games']}><BottomNav /></MemoryRouter>)
    expect(within(screen.getByRole('navigation', { name: '主要分頁' })).getByRole('link', { name: '數據' })).toHaveAttribute('href', '/pitching')
  })
  it('item 13: a tap on the open tab goes to the top of the page instead', () => {
    const to = vi.fn()
    window.scrollTo = to as unknown as typeof window.scrollTo
    render(<MemoryRouter initialEntries={['/games']}><BottomNav /><Where /></MemoryRouter>)
    fireEvent.click(within(screen.getByRole('navigation', { name: '主要分頁' })).getByRole('link', { name: '比賽' }))
    expect(to).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
    expect(screen.getByTestId('where').textContent).toBe('/games')
  })
})

describe('item 11: the phone summary swipes to the next player', () => {
  it('a swipe to the left on the sheet is the next one in the table', () => {
    batting()
    fireEvent.click(rows()[0])
    const next = rows()[1].dataset.rowKey!
    const body = within(screen.getByRole('dialog')).getByRole('heading', { level: 2 }).closest('header')!
    const touch = (type: string, x: number, y: number) => {
      const e = new Event(type, { bubbles: true }) as Event & { touches: Array<{ clientX: number; clientY: number }> }
      e.touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }]
      act(() => { body.dispatchEvent(e) })
    }
    touch('touchstart', 300, 200); touch('touchmove', 200, 204); touch('touchend', 0, 0)
    expect(useUiStore.getState().peek?.name).toBe(next)
  })
})
