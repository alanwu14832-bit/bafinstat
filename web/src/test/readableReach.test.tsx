/**
 * 2026-12-22, readable and reachable: the keyboard's focus in 球員快看, sheets and 換球員, charts that say their name and
 * their points, the batting order's arrows, the bars and the focus ring (index.css).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { BattingPage } from '../pages/Batting'
import { LineupPage } from '../pages/Lineup'
import { AppShell } from '../components/layout/AppShell'
import { PlayerPicker, type PickerRow } from '../components/ui/PlayerPicker'
import { Sheet } from '../components/ui/Sheet'
import { ChartFrame, chartName, ChartTooltip } from '../components/charts/common'
import { useDataStore } from '../store/data'
import { useUiStore } from '../store/ui'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'

const realMatchMedia = window.matchMedia
const media = (on: (q: string) => boolean) => {
  window.matchMedia = ((query: string) => ({ matches: on(query), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
}
beforeEach(() => {
  useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS })
  useUiStore.setState({ peek: null, mobileNavOpen: false })
  localStorage.clear()
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks() })

describe('球員快看 keeps the focus', () => {
  it('stays on the arrow while stepping, and goes back to the row of the player shown when ✕ closes it', async () => {
    media((q) => /min-width: (1280|640)px/.test(q))
    render(<MemoryRouter initialEntries={['/batting']}><Routes><Route path="*" element={<AppShell><BattingPage /></AppShell>} /></Routes></MemoryRouter>)
    const rows = () => [...document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')]
    const names = rows().map((r) => r.dataset.rowKey!)
    fireEvent.click(rows()[0])
    const panel = () => screen.getByTestId('player-peek')
    const next = () => panel().querySelector<HTMLButtonElement>('[data-step="1"]')!
    next().focus()
    fireEvent.click(next())
    await waitFor(() => expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(names[1]))
    expect(document.activeElement).toBe(next())
    // ↑ goes on from there, and the arrow at the top of the list hands the focus to the panel
    const prev = () => panel().querySelector<HTMLButtonElement>('[data-step="-1"]')!
    prev().focus()
    fireEvent.click(prev())
    await waitFor(() => expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(names[0]))
    expect(document.activeElement).toBe(panel())
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    await waitFor(() => expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(names[1]))
    const x = within(panel()).getByRole('button', { name: '關閉球員摘要' })
    x.focus()
    fireEvent.click(x)
    expect((document.activeElement as HTMLElement).dataset.rowKey).toBe(names[1])
  })
})

describe('an open sheet keeps Tab inside', () => {
  const Host = () => {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>opener</button><button id="other">other</button>
      <Sheet open={open} onClose={() => setOpen(false)} ariaLabel="x" desktopFrom="never" returnTo={() => document.getElementById('other')}><button>first</button><button>last</button><button tabIndex={-1}>not a stop</button></Sheet></>
  }
  it('from the panel that holds the focus on opening, both ways round, past what Tab cannot reach', async () => {
    render(<Host />)
    screen.getByText('opener').focus()
    fireEvent.click(screen.getByText('opener'))
    const panel = await waitFor(() => { const p = screen.getByText('first').closest<HTMLElement>('[tabindex="-1"]')!; expect(document.activeElement).toBe(p); return p })
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByText('last'))
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByText('first'))
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByText('last'))
    panel.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByText('first'))
  })
})

describe('換球員', () => {
  const rows: PickerRow[] = [{ name: '王投手', number: '1', sub: 'P', pos: ['P'], stats: [] }]
  const Host = () => {
    const a = useRef<HTMLButtonElement>(null)
    const [open, setOpen] = useState(false)
    return <><button ref={a} onClick={() => setOpen(true)}>name</button><PlayerPicker open={open} onClose={() => setOpen(false)} anchor={a} rows={rows} onChoose={() => {}} total={1} /></>
  }
  it('has the focus in the search the first time it opens on a computer', () => {
    media((q) => /min-width: 640px/.test(q))
    render(<Host />)
    fireEvent.click(screen.getByText('name'))
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: '搜尋球員' }))
  })
  it('not on a phone', async () => {
    media(() => false)
    render(<Host />)
    fireEvent.click(screen.getByText('name'))
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    expect(document.activeElement).not.toBe(screen.getByRole('combobox', { name: '搜尋球員' }))
  })
})

describe('charts aloud', () => {
  it('a chart is called what its card is called, and its tooltip is written to the card\'s live line', () => {
    expect(chartName('OPS 走勢')).toEqual({ 'aria-label': 'OPS 走勢' })
    expect(chartName(<>OPS <b>走勢</b></>)).toEqual({ 'aria-label': 'OPS 走勢' })
    expect(chartName(undefined)).toEqual({ 'aria-label': '圖表' })
    const tip = (active: boolean) => <ChartFrame title="OPS 走勢"><ChartTooltip active={active} label="12/13" payload={[{ name: 'OPS', value: 0.812, dataKey: 'ops', graphicalItemId: 'x' }]} formatValue={(v) => v.toFixed(3)} /></ChartFrame>
    const { container, rerender } = render(tip(true))
    const line = container.querySelector('[aria-live="polite"]')!
    expect(line).toHaveTextContent('12/13，OPS 0.812')
    rerender(tip(false))
    expect(line).toBeEmptyDOMElement()
  })
  it('no stop of the keyboard in a chart that is hidden from screen readers', () => {
    for (const f of ['WinProbChart', 'Sparkline']) {
      const src = readFileSync(resolve(__dirname, `../components/charts/${f}.tsx`), 'utf8')
      expect(src.match(/<(Area|Line|Composed)Chart (?!accessibilityLayer=\{false\})/g)).toBeNull()
    }
  })
})

describe('先發陣容', () => {
  it('brings in the last game, moves a batter with the arrows, and says so when the order has a hole', () => {
    render(<MemoryRouter><LineupPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '帶入上一場' }))
    const order = () => Array.from({ length: 9 }, (_, i) => screen.getByLabelText<HTMLSelectElement>(`第 ${i + 1} 棒`).value)
    const [a, b, c] = order()
    expect(a && b && c).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: `第 1 棒 ${a} 下移` }))
    expect(order().slice(0, 3)).toEqual([b, a, c])
    // at the end of the order the arrow does nothing, and stays there for the keyboard
    const up = screen.getByRole('button', { name: `第 1 棒 ${b} 上移` })
    expect(up).toHaveAttribute('aria-disabled', 'true'); expect(up).toBeEnabled()
    fireEvent.click(up)
    expect(order().slice(0, 3)).toEqual([b, a, c])
    // picking the third batter in the first slot: the two change places
    fireEvent.change(screen.getByLabelText('第 1 棒'), { target: { value: c } })
    expect(order().slice(0, 3)).toEqual([c, a, b])
    fireEvent.change(screen.getByLabelText('第 2 棒'), { target: { value: '' } })
    expect(screen.getByText('打序還沒排：第 2 棒')).toBeInTheDocument()
    expect(screen.queryByText('陣容完整')).toBeNull()
  })
})

describe('index.css', () => {
  const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
  it('scrolls a focused control clear of the bars, and a section jump lands where it did', () => {
    expect(css).toMatch(/html \{ scroll-padding-top: var\(--bars-top\); scroll-padding-bottom: calc\(12px \+ var\(--bottom-nav\)/)
    // every scroll margin used on the page has its line here, or it would add to the padding
    const used = new Set<string>()
    for (const f of ['components/ui/Card', 'components/ui/Broadcast', 'components/ui/PlayByPlay', 'pages/Live', 'pages/Record', 'components/layout/SectionNav'])
      for (const m of readFileSync(resolve(__dirname, `../${f}.tsx`), 'utf8').matchAll(/scroll-mt-(?:\[\d+px\]|\d+)/g)) used.add(m[0])
    expect(used.size).toBeGreaterThan(3)
    for (const c of used) expect(css).toContain(c.replace(/[[\]]/g, '\\$&') + ' {')
  })
  it('rings a control on the dark scoreboard in light', () => expect(css).toMatch(/\[data-board\]\) :focus-visible \{ outline-color: rgb\(255 255 255/))
})
