/**
 * 2026-12-17, designs A＋C (the user's pick from a canvas of three): 球員快看 (a row on 打擊／投球／守備 opens the player's
 * summary without leaving the page), the phone's bottom tabs with the 總覽｜打擊｜投球｜守備 switch, the 卡片 view of the
 * stats tables and the sideways swipe on the 球員 card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { useRef } from 'react'
import { BattingPage } from '../pages/Batting'
import { AppShell } from '../components/layout/AppShell'
import { BottomNav, DataSwitch, dataPageOf, hasBottomNav, tabOf } from '../components/layout/BottomNav'
import { StatCards } from '../components/ui/StatCards'
import { useTableView } from '../components/ui/jerseyColumn'
import type { Column } from '../components/ui/DataTable'
import { useSwipeStep } from '../hooks/useSwipeStep'
import { peekData, PEEK_GAMES } from '../data/peek'
import { applyFilters } from '../data/filters'
import { battingLines, fieldingLines, pitchingLines, resolveParams } from '../data/stats'
import { useDataStore } from '../store/data'
import { useUiStore } from '../store/ui'
import { SEED_DATASET } from '../data/seed'
import { generateDemo, mergeDatasets } from '../data/demo'
import { DEFAULT_FILTERS } from '../data/types'

const realMatchMedia = window.matchMedia
const fakeMedia = (on: (query: string) => boolean) => {
  window.matchMedia = ((query: string) => ({ matches: on(query), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
}
beforeEach(() => {
  useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS })
  useUiStore.setState({ peek: null, mobileNavOpen: false })
  try { localStorage.clear() } catch { /* none */ }
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

const source = () => {
  const dataset = mergeDatasets(SEED_DATASET, generateDemo(SEED_DATASET.roster))
  const fd = applyFilters(dataset, DEFAULT_FILTERS)
  const params = resolveParams(useDataStore.getState().params, dataset.pitching)
  return { dataset, batters: battingLines(dataset, fd.batting, params), pitchers: pitchingLines(fd.pitching, fd.games, params), fielders: fieldingLines(fd.fielding), batting: fd.batting, pitching: fd.pitching, fielding: fd.fielding, summaries: fd.summaries, allSummaries: fd.allSummaries, params }
}

describe('球員快看: what the panel says', () => {
  it('a batter: the three rates, four counts and his last games, newest last', () => {
    const s = source()
    const b = [...s.batters].sort((x, y) => y.pa - x.pa)[0]
    const d = peekData(s, b.name, 'batting')!
    expect(d.headline.map((h) => h.label)).toEqual(['打擊率', '上壘率', 'OPS'])
    expect(d.facts.find((f) => f.label === '打席')?.value).toBe(String(b.pa))
    // the fuller summary (the user: 「資訊太少、太陽春」): eight counts, 隊內百分位 of five rates, where his balls went
    expect(d.facts.map((f) => f.label)).toEqual(['打席', '安打', '全壘打', '打點', '得分', '保送', '三振', '盜壘'])
    expect(d.pct.map((r) => r.name)).toEqual(['打擊率', '上壘率', '長打率', '三振率', '保送率'])
    expect(d.pctAmong).toBeGreaterThan(0)
    expect(Object.values(d.zones).reduce((a, n) => a + n, 0)).toBe(d.balls)
    expect(d.balls).toBeGreaterThan(0)
    expect(d.stories.length).toBeLessThanOrEqual(2)
    expect(d.recent.length).toBeGreaterThan(0)
    expect(d.recent.length).toBeLessThanOrEqual(PEEK_GAMES)
    expect([...d.recent].map((g) => g.date)).toEqual([...d.recent].map((g) => g.date).sort())
    // every square is one of his plate appearances in that game
    const g = d.recent[d.recent.length - 1]
    expect(g.cells!.length).toBe(s.batting.filter((p) => p.gameId === g.id && p.batter === b.name && p.result).length)
  })
  it('a pitcher: 防禦率／WHIP／三振 and a line a game; a fielder: 守備率 and no games', () => {
    const s = source()
    const p = [...s.pitchers].sort((x, y) => y.outs - x.outs)[0]
    const d = peekData(s, p.name, 'pitching')!
    expect(d.headline.map((h) => h.label)).toEqual(['防禦率', 'WHIP', '三振'])
    expect(d.recent[0].line!.map((x) => x.label)).toEqual(['局', '失分', '三振'])
    const f = s.fielders[0]
    const fd = peekData(s, f.name, 'fielding')!
    expect(fd.headline[0].label).toBe('守備率')
    expect(fd.recent).toEqual([])
    // a line a position he played, their chances adding up to his
    expect(fd.positions.length).toBeGreaterThan(0)
    expect(fd.positions.reduce((a, x) => a + x.chances, 0)).toBe(f.tc)
    expect(d.facts).toHaveLength(8)
    expect(d.pct.map((r) => r.label)).toEqual(['ERA', 'WHIP', '被打擊率', 'K%', 'BB%'])
    expect(peekData(s, '沒有這個人', 'batting')).toBeNull()
  })
})

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div> }
const batting = () => render(
  <MemoryRouter initialEntries={['/batting']}><Routes>
    <Route path="/batting" element={<><BattingPage /><Where /></>} />
    <Route path="/players" element={<Where />} />
  </Routes></MemoryRouter>,
)

describe('球員快看 on the 打擊 page', () => {
  it('a row opens the summary (a sheet below 1280 px) instead of leaving the page; its button goes to the player', () => {
    batting()
    const rows = document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')
    expect(rows.length).toBeGreaterThan(2)
    const name = rows[1].dataset.rowKey!
    fireEvent.click(rows[1])
    // the page stays; the open summary is in the address (?peek=)
    expect(screen.getByTestId('where').textContent).toBe(`/batting?peek=${encodeURIComponent(name)}`)
    const dialog = screen.getByRole('dialog', { name: `${name} 的摘要` })
    expect(within(dialog).getByRole('heading', { name })).toBeInTheDocument()
    expect(document.querySelector('#stats tr[data-highlight]')?.getAttribute('data-row-key')).toBe(name)
    // 下一位 follows the table's order
    const next = rows[2].dataset.rowKey!
    fireEvent.click(within(dialog).getByRole('button', { name: `下一位：${next}` }))
    expect(useUiStore.getState().peek).toEqual({ name: next, tab: 'batting' })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: '看完整球員頁' }))
    expect(screen.getByTestId('where').textContent).toContain(`/players?player=${encodeURIComponent(next)}&tab=batting`)
    // leaving the page closed it
    expect(useUiStore.getState().peek).toBeNull()
  })
  it('on a wide screen it is a panel beside the page: ↑ ↓ step, Esc closes, and the shell leaves it room', () => {
    fakeMedia((q) => q.includes('min-width: 1280px'))
    render(<MemoryRouter initialEntries={['/batting']}><AppShell><BattingPage /></AppShell></MemoryRouter>)
    const rows = document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')
    fireEvent.click(rows[0])
    const panel = screen.getByTestId('player-peek')
    expect(panel).toHaveAttribute('aria-label', `${rows[0].dataset.rowKey} 的摘要`)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.getElementById('main')!.className).toContain('xl:pr-[396px]')
    panel.focus()
    fireEvent.keyDown(document, { key: 'ArrowDown' })
    expect(useUiStore.getState().peek?.name).toBe(rows[1].dataset.rowKey)
    fireEvent.keyDown(document, { key: 'ArrowUp' })
    expect(useUiStore.getState().peek?.name).toBe(rows[0].dataset.rowKey)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(useUiStore.getState().peek).toBeNull()
    expect(document.getElementById('main')!.className).not.toContain('xl:pr-[396px]')
  })
})

describe('手機底部分頁', () => {
  it('knows which tab an address belongs to, and which pages have no tabs', () => {
    expect(['/', '/batting', '/pitching', '/fielding'].map(tabOf)).toEqual(['data', 'data', 'data', 'data'])
    expect(['/live', '/games', '/games/g1', '/players'].map(tabOf)).toEqual(['live', 'games', 'games', 'players'])
    expect(['/recordbook', '/pitching/rest', '/photos', '/guide'].map(tabOf)).toEqual(['more', 'more', 'more', 'more'])
    expect(dataPageOf('/pitching/rest')).toBeNull()
    expect(hasBottomNav('/record')).toBe(false)
    expect(hasBottomNav('/print/stats')).toBe(false)
    expect(hasBottomNav('/live')).toBe(true)
  })
  it('five tabs, the current one marked; 更多 opens the menu', () => {
    render(<MemoryRouter initialEntries={['/pitching']}><BottomNav /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: '主要分頁' })
    // the user's order (2026-12-17): the numbers, the people, then the games; 紀錄 for a 紀錄員 (this site with no cloud is one)
    expect([...nav.querySelectorAll('a, button')].map((a) => a.textContent)).toEqual(['數據', '球員', '即時', '比賽', '紀錄', '更多'])
    expect(within(nav).getByRole('link', { name: '數據' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: '球員' })).not.toHaveAttribute('aria-current')
    fireEvent.click(within(nav).getByRole('button', { name: '更多' }))
    expect(useUiStore.getState().mobileNavOpen).toBe(true)
  })
  it('紀錄比賽 keeps the whole screen; the stats pages get their switch', () => {
    render(<MemoryRouter initialEntries={['/record']}><BottomNav /><DataSwitch /></MemoryRouter>)
    expect(screen.queryByRole('navigation', { name: '主要分頁' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: '數據頁面' })).toBeNull()
    cleanup()
    render(<MemoryRouter initialEntries={['/batting']}><DataSwitch /></MemoryRouter>)
    const sw = screen.getByRole('navigation', { name: '數據頁面' })
    expect(within(sw).getAllByRole('link').map((a) => a.textContent)).toEqual(['總覽', '打擊', '投球', '守備'])
    expect(within(sw).getByRole('link', { name: '打擊' })).toHaveAttribute('aria-current', 'page')
  })
  it('the shell shows the tabs and still has the full menu', () => {
    render(<MemoryRouter initialEntries={['/']}><AppShell><div>content</div></AppShell></MemoryRouter>)
    expect(screen.getByRole('navigation', { name: '主要分頁' })).toHaveAttribute('data-bottom-nav')
    expect(screen.getAllByRole('navigation', { name: '主選單' }).length).toBeGreaterThan(0)
  })
})

interface Line { name: string; pa: number; avg: number | null; ops: number | null }
const COLS: Column<Line>[] = [
  { key: 'name', header: '球員' }, { key: 'pa', header: 'PA' },
  { key: 'avg', header: 'AVG', format: (v) => (v === null ? '—' : (v as number).toFixed(3).replace(/^0/, '')) },
  { key: 'ops', header: 'OPS', format: (v) => (v === null ? '—' : (v as number).toFixed(3).replace(/^0/, '')) },
]
const LINES: Line[] = [{ name: '甲', pa: 20, avg: 0.3, ops: 0.8 }, { name: '乙', pa: 5, avg: 0.4, ops: 0.95 }, { name: '丙', pa: 0, avg: null, ops: null }]

describe('卡片 view of a stats table', () => {
  it('one card a player in the sorted order, blanks last; the order can be changed and is reported', () => {
    const onOrder = vi.fn(), onRow = vi.fn()
    render(<StatCards columns={COLS} rows={LINES} rowKey={(r) => r.name} defaultSort={{ key: 'ops', dir: 'desc' }} team={{ ops: 0.7, pa: 25 }} onRowClick={onRow} onOrder={onOrder} />)
    const cards = () => [...document.querySelectorAll<HTMLElement>('[data-row-key]')].map((c) => c.dataset.rowKey)
    expect(cards()).toEqual(['乙', '甲', '丙'])
    expect(onOrder).toHaveBeenLastCalledWith(['乙', '甲', '丙'])
    // the team's line is the 球隊合計 card at the end (since the user's list, item 10), the dashed mark named on it
    expect(screen.getByTestId('team-card')).toHaveTextContent('.700')
    expect(screen.getByTestId('team-card')).toHaveTextContent('虛線是全隊 OPS')
    // a rate's team number is marked on every bar that is drawn; a count's (the sum of them all) is not
    const marks = () => document.querySelectorAll('ol .border-dashed').length
    expect(marks()).toBe(2)
    fireEvent.change(screen.getByRole('combobox', { name: '卡片排序' }), { target: { value: 'pa' } })
    expect(cards()).toEqual(['甲', '乙', '丙'])
    expect(marks()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: /改成由小到大/ }))
    expect(cards()).toEqual(['丙', '乙', '甲'])
    // another column starts from its best again (as a table's header does; 2026-12-22), and a rate he does not have yet
    // stays last whichever way the order runs
    fireEvent.change(screen.getByRole('combobox', { name: '卡片排序' }), { target: { value: 'avg' } })
    expect(cards()).toEqual(['乙', '甲', '丙'])
    fireEvent.click(screen.getByRole('button', { name: /改成由小到大/ }))
    expect(cards()).toEqual(['甲', '乙', '丙'])
    fireEvent.click(document.querySelector<HTMLElement>('[data-row-key="甲"]')!)
    expect(onRow).toHaveBeenCalledWith(LINES[0])
  })
  it('only a table that can be cards offers 卡片, and the others read the choice as 精簡', () => {
    fakeMedia((q) => q.includes('max-width: 767px'))
    localStorage.setItem('bafin.tableView', 'cards')
    function Probe({ cards }: { cards?: boolean }) { const v = useTableView({ cards }); return <div data-testid="v" data-compact={String(v.compact)} data-cards={String(v.cards)}>{v.toggle}</div> }
    render(<Probe cards />)
    expect(screen.getByTestId('v')).toHaveAttribute('data-cards', 'true')
    expect(screen.getByRole('tab', { name: '卡片' })).toHaveAttribute('aria-selected', 'true')
    cleanup()
    render(<Probe />)
    expect(screen.getByTestId('v')).toHaveAttribute('data-cards', 'false')
    expect(screen.getByTestId('v')).toHaveAttribute('data-compact', 'true')
    expect(screen.queryByRole('tab', { name: '卡片' })).toBeNull()
    expect(screen.getByRole('tab', { name: '精簡' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('左右滑換球員', () => {
  const touch = (el: Element, type: string, x: number, y: number) => {
    const e = new Event(type, { bubbles: true }) as Event & { touches: Array<{ clientX: number; clientY: number }> }
    e.touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }]
    act(() => { el.dispatchEvent(e) })
  }
  function Box({ onStep }: { onStep: (d: 1 | -1) => void }) { const ref = useRef<HTMLDivElement>(null); useSwipeStep(ref, onStep); return <div ref={ref} data-testid="box"><span>card</span><input aria-label="field" /></div> }
  it('a swipe to the left is the next one, to the right the previous; a short or up-and-down move is nothing', () => {
    const onStep = vi.fn()
    render(<Box onStep={onStep} />)
    const box = screen.getByTestId('box'), inner = box.firstElementChild!
    touch(inner, 'touchstart', 300, 200); touch(inner, 'touchmove', 200, 205); touch(inner, 'touchend', 0, 0)
    expect(onStep).toHaveBeenLastCalledWith(1)
    touch(inner, 'touchstart', 100, 200); touch(inner, 'touchmove', 220, 195); touch(inner, 'touchend', 0, 0)
    expect(onStep).toHaveBeenLastCalledWith(-1)
    expect(onStep).toHaveBeenCalledTimes(2)
    touch(inner, 'touchstart', 300, 200); touch(inner, 'touchmove', 270, 202); touch(inner, 'touchend', 0, 0)
    touch(inner, 'touchstart', 300, 200); touch(inner, 'touchmove', 280, 320); touch(inner, 'touchmove', 180, 400); touch(inner, 'touchend', 0, 0)
    expect(onStep).toHaveBeenCalledTimes(2)
  })
  it('a swipe from the left edge (the menu) or on a field is left alone', () => {
    const onStep = vi.fn()
    render(<Box onStep={onStep} />)
    const box = screen.getByTestId('box')
    touch(box.firstElementChild!, 'touchstart', 10, 200); touch(box.firstElementChild!, 'touchmove', 160, 200); touch(box.firstElementChild!, 'touchend', 0, 0)
    const field = screen.getByLabelText('field')
    touch(field, 'touchstart', 300, 200); touch(field, 'touchmove', 150, 200); touch(field, 'touchend', 0, 0)
    expect(onStep).not.toHaveBeenCalled()
  })
})
