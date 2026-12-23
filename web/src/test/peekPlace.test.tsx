/**
 * 2026-12-22, bugs of the week's new parts found by using them: closing 球員快看 threw the reader back to where (and to the
 * table) it was opened from, a filter in the address put the table back in the link's order, a filtered-out player opened
 * nothing, two sheets left the page unable to scroll, the lit 比賽 tab did not leave a game, 卡片 numbered the worst ERA 1
 * and did not follow links.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { BattingPage } from '../pages/Batting'
import { PitchingPage } from '../pages/Pitching'
import { AppShell } from '../components/layout/AppShell'
import { BottomNav, hasBottomNav } from '../components/layout/BottomNav'
import { Sheet } from '../components/ui/Sheet'
import { useDataStore } from '../store/data'
import { useUiStore } from '../store/ui'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'

const realMatchMedia = window.matchMedia
const media = (on: (q: string) => boolean) => {
  window.matchMedia = ((query: string) => ({ matches: on(query), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
}
/** a laptop: the summary docks beside the page, the table is the full one */
const laptop = () => media((q) => /min-width: (1280|640)px/.test(q))
/** a phone in the 卡片 view */
const phoneCards = () => { media((q) => /max-width: 767px/.test(q)); localStorage.setItem('bafin.tableView', 'cards') }

beforeEach(() => {
  useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS })
  useUiStore.setState({ peek: null, mobileNavOpen: false })
  localStorage.clear()
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks() })

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}{l.hash}</div> }
const where = () => screen.getByTestId('where').textContent!
const page = (url: string, el = <BattingPage />) => render(
  <MemoryRouter initialEntries={['/', url]} initialIndex={1}><Routes>
    <Route path="/" element={<Where />} />
    <Route path="*" element={<AppShell>{el}<Where /></AppShell>} />
  </Routes></MemoryRouter>,
)
const rows = () => [...document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')]
const names = () => rows().map((r) => r.dataset.rowKey)
const close = () => fireEvent.click(within(screen.getByTestId('player-peek')).getByRole('button', { name: '關閉球員摘要' }))

describe('球員快看: closing leaves the reader where he is', () => {
  it('keeps the table view picked while it was open', async () => {
    laptop()
    page('/batting')
    fireEvent.click(rows()[0])
    fireEvent.click(screen.getByRole('tab', { name: '進階' }))
    expect(where()).toContain('view=advanced')
    close()
    await waitFor(() => { expect(where()).toContain('view=advanced'); expect(where()).not.toContain('peek=') })
    expect(screen.getByRole('tab', { name: '進階' })).toHaveAttribute('aria-selected', 'true')
  })
  it('keeps the filter picked while it was open, and the view with it', async () => {
    laptop()
    page('/batting')
    fireEvent.click(rows()[0])
    fireEvent.click(screen.getByRole('tab', { name: '進階' }))
    act(() => useDataStore.getState().setFilters({ homeAway: '客' }))
    close()
    await waitFor(() => { expect(where()).toContain('view=advanced'); expect(where()).toContain('ha='); expect(where()).not.toContain('peek=') })
  })
  it('with a filter in the address the table keeps the order the reader gave it when a row is opened', async () => {
    laptop()
    page('/batting?sort=avg&dir=desc&ha=%E4%B8%BB')
    const linked = names()
    fireEvent.click(within(document.querySelector<HTMLElement>('#stats')!).getAllByRole('columnheader', { name: /^PA/ })[0])
    const chosen = names()
    expect(chosen).not.toEqual(linked)
    fireEvent.click(rows()[1])
    await waitFor(() => expect(where()).toContain('peek='))
    expect(names()).toEqual(chosen)
  })
  it('does not go to the link\'s section again when a summary opens or closes', async () => {
    laptop()
    const into = vi.fn()
    HTMLElement.prototype.scrollIntoView = into
    page('/batting?sort=avg#stats')
    await waitFor(() => expect(into).toHaveBeenCalled())
    into.mockClear()
    fireEvent.click(rows()[0])
    close()
    await waitFor(() => expect(where()).not.toContain('peek='))
    await new Promise((r) => setTimeout(r, 40))
    expect(into).not.toHaveBeenCalled()
  })
  it('a tile tapped beside an open summary is a link: the summary closes and the page goes to the table', async () => {
    laptop()
    const into = vi.fn()
    HTMLElement.prototype.scrollIntoView = into
    page('/batting')
    fireEvent.click(rows()[0])
    await waitFor(() => expect(where()).toContain('peek='))
    into.mockClear()
    fireEvent.click(document.querySelector('main a[href*="sort=avg"]')!)
    await waitFor(() => expect(where()).toMatch(/sort=avg/))
    expect(where()).not.toContain('peek=')
    await waitFor(() => expect(into).toHaveBeenCalled())
    expect(document.querySelector('#stats th[aria-sort]')?.textContent).toBe('AVG')
  })
  it('a player the filter leaves out: said, with the way to his page; the table is narrow only beside a panel', () => {
    laptop()
    const seasoned = SEED_DATASET.batting[0].batter
    // (nobody has played in 2030)
    useDataStore.setState({ filters: { ...DEFAULT_FILTERS, from: '2030-01-01', to: '2030-12-31' } })
    page(`/batting?peek=${encodeURIComponent(seasoned)}&from=2030-01-01&to=2030-12-31`)
    const box = screen.getByTestId('player-peek')
    expect(box).toHaveTextContent('這個篩選範圍沒有打擊數據')
    expect(within(box).getByRole('link', { name: '看完整球員頁' })).toHaveAttribute('href', expect.stringContaining(encodeURIComponent(seasoned)))
    cleanup()
    useDataStore.setState({ filters: DEFAULT_FILTERS }); useUiStore.setState({ peek: null })
    page('/batting?peek=%E6%B2%92%E6%9C%89%E9%80%99%E5%80%8B%E4%BA%BA')
    expect(screen.queryByTestId('player-peek')).toBeNull()
    // (every column: a name nobody has does not cut the table)
    expect(document.querySelectorAll('#stats thead th').length).toBeGreaterThan(12)
  })
  it('Esc closes the dialog on top, not the summary under it', () => {
    laptop()
    page('/batting')
    fireEvent.click(rows()[0])
    render(<div role="dialog" aria-modal="true" />)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(where()).toContain('peek=')
  })
})

describe('sheets over one another', () => {
  it('the page scrolls again once both are gone, whichever closes first', () => {
    media((q) => /reduced-motion/.test(q))
    const two = (a: boolean, b: boolean) => <><Sheet open={a} onClose={() => {}} ariaLabel="下面">一</Sheet><Sheet open={b} onClose={() => {}} ariaLabel="上面">二</Sheet></>
    const r = render(two(true, false))
    r.rerender(two(true, true))
    expect(document.body.style.overflow).toBe('hidden')
    r.rerender(<Sheet open onClose={() => {}} ariaLabel="上面">二</Sheet>)
    expect(document.body.style.overflow).toBe('hidden')
    r.unmount()
    expect(document.body.style.overflow).toBe('')
  })
  it('Esc closes the one on top only', () => {
    const under = vi.fn(), over = vi.fn()
    render(<><Sheet open onClose={under} ariaLabel="下面">一</Sheet><Sheet open onClose={over} ariaLabel="上面">二</Sheet></>)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect([under.mock.calls.length, over.mock.calls.length]).toEqual([0, 1])
  })
})

describe('the bottom tabs', () => {
  it('stay on 紀錄簿 (its address starts like 紀錄比賽\'s)', () => {
    expect([hasBottomNav('/recordbook'), hasBottomNav('/record'), hasBottomNav('/print/G1'), hasBottomNav('/games')]).toEqual([true, false, false, true])
  })
  it.each(['/games/G1', '/games?game=G1'])('比賽 on a game (%s) goes back to the list; on the list it goes to the top', (url) => {
    const top = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    render(<MemoryRouter initialEntries={[url]}><BottomNav /><Where /></MemoryRouter>)
    fireEvent.click(screen.getByRole('link', { name: '比賽' }))
    expect(where()).toBe('/games')
    expect(top).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: '比賽' }))
    expect(where()).toBe('/games')
    expect(top).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
  })
})

describe('卡片', () => {
  const cards = () => [...document.querySelectorAll<HTMLElement>('#stats [data-row-key]')].map((c) => c.dataset.rowKey)
  it('ERA puts the lowest first; the counts stay high to low', () => {
    phoneCards()
    page('/pitching', <PitchingPage />)
    const pick = screen.getByRole('combobox', { name: '卡片排序' })
    const byOuts = cards()
    fireEvent.change(pick, { target: { value: 'era' } })
    expect(screen.getByRole('button', { name: /現在由小到大/ })).toBeInTheDocument()
    fireEvent.change(pick, { target: { value: 'k' } })
    expect(screen.getByRole('button', { name: /現在由大到小/ })).toBeInTheDocument()
    fireEvent.change(pick, { target: { value: 'outs' } })
    expect(cards()).toEqual(byOuts)
  })
  it('a link\'s order counts, with its column added when the cards do not have it', () => {
    phoneCards()
    page('/batting?sort=slg')
    expect((screen.getByRole('combobox', { name: '卡片排序' }) as HTMLSelectElement).value).toBe('slg')
  })
})
