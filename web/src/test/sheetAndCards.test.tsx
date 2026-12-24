/** 2026-12-23, the review of the round: a drag on the 限動 editor's picture is not the sheet's, 逐場得失分 opens on the newest
 *  game, four numbers on a card, the open part of the editor for a keyboard, 守備 with 隊內賽 counted. */
import { useRef, useState } from 'react'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from '../components/ui/Sheet'
import { StatCards } from '../components/ui/StatCards'
import { withFraction } from '../components/ui/jerseyColumn'
import { GameDiffCard } from '../components/charts/GameDiffCard'
import { useDockedPreview } from '../components/ui/story/useDockedPreview'
import { FieldingPage } from '../pages/Fielding'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'
import { intraView, withMirrors } from '../data/intrasquad'
import { summarizeGame } from '../data/stats'

const realMatchMedia = window.matchMedia
const media = (on: (q: string) => boolean) => {
  window.matchMedia = ((query: string) => ({ matches: on(query), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as never
}
beforeEach(() => { localStorage.clear(); useDataStore.setState({ base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS }) })
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks() })

const touch = (el: Element, type: string, y: number) => {
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(e, 'touches', { value: [{ clientX: 100, clientY: y }] })
  act(() => { el.dispatchEvent(e) })
  return e
}

describe('a sheet pulled down by its content', () => {
  it('follows the finger, but not one that drags the picture', async () => {
    media(() => false)
    render(<Sheet open onClose={() => {}} ariaLabel="編輯"><canvas data-testid="art" /><p data-testid="words">字</p></Sheet>)
    const art = await screen.findByTestId('art'), words = screen.getByTestId('words')
    touch(words, 'touchstart', 100)
    expect(touch(words, 'touchmove', 140).defaultPrevented).toBe(true)
    touch(words, 'touchend', 140)
    touch(art, 'touchstart', 100)
    expect(touch(art, 'touchmove', 140).defaultPrevented).toBe(false)
  })
})

describe('a sheet opened again while it is still closing', () => {
  // (結束比賽 → 再想想 → 結束比賽 within a quarter of a second: the end of the closing took it away, and since it counted as
  // open no further tap brought it back)
  const wait = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms) }))
  it.each([['a dialog', false, true], ['a sheet from the bottom', false, false], ['less motion', true, false]])('stays: %s', async (_, still, wide) => {
    media((q) => (/reduced-motion/.test(q) ? still : /min-width/.test(q) ? wide : false))
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(500)
    const sheet = (open: boolean) => <Sheet open={open} onClose={() => {}} ariaLabel="結束比賽"><p>時間</p></Sheet>
    const { rerender } = render(sheet(true))
    await wait(400)
    rerender(sheet(false)); await wait(40)
    rerender(sheet(true)); await wait(700)
    const dialog = screen.getByRole('dialog', { name: '結束比賽' }), panel = dialog.querySelector<HTMLElement>('div')!
    expect(panel.style.opacity === '' || Number(panel.style.opacity) > 0.99).toBe(true)
    expect(panel.style.transform).toMatch(/^(none|)$/)
    // (and it still closes)
    rerender(sheet(false)); await wait(700)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the editor beside its small picture', () => {
  function Desk() {
    const box = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null)
    const [pic, setPic] = useState<HTMLElement | null>(null)
    useDockedPreview(box, pic, true, 'x', foot)
    return <div data-testid="scroller" style={{ overflowY: 'auto' }}><div><div ref={box}><div ref={setPic} /></div></div><div ref={foot} data-testid="foot" /></div>
  }
  it('keeps a focused control clear of the picture and of the row of buttons', () => {
    media((q) => /max-width: 639px/.test(q))
    for (const [k, get] of [['offsetHeight', (el: HTMLElement) => (el.dataset.testid === 'foot' ? 90 : 500)], ['clientHeight', () => 800]] as const) vi.spyOn(HTMLElement.prototype, k as 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return get(this) })
    render(<Desk />)
    const s = screen.getByTestId('scroller').style
    expect(s.scrollPaddingTop).toBe('224px')
    expect(s.scrollPaddingBottom).toBe('98px')
    cleanup()
    media(() => false)
    render(<Desk />)
    expect(screen.getByTestId('scroller').style.scrollPaddingTop).toBe('')
  })
})

describe('逐場得失分', () => {
  it('opens on the newest games where they do not all fit', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    render(<MemoryRouter><GameDiffCard games={Array.from({ length: 15 }, (_, i) => ({ id: `G${i}`, date: `2026-11-${String(i + 1).padStart(2, '0')}`, opponent: '甲', us: i, opp: 3, result: i > 3 ? 'W' : i < 3 ? 'L' : 'T' }))} /></MemoryRouter>)
    await waitFor(() => expect((document.querySelector('.overflow-x-auto') as HTMLElement).scrollLeft).toBe(900))
  })
})

describe('卡片 with a fourth number', () => {
  const col = (key: string) => ({ key, header: key.toUpperCase(), align: 'right' as const, sortable: true, format: (v: unknown) => (key === 'avg' ? withFraction(String(v), 21, 36) : String(v)) })
  const row = { name: '甲', pa: 40, avg: 0.583, obp: 0.596, ops: 1.2, slg: 0.7 }
  const cards = (keys: string[]) => render(<StatCards columns={[{ key: 'name', header: '球員' }, ...keys.map(col)] as never} rows={[row]} rowKey={() => '甲'} />)
  it('leaves the small 21/36 out, so it does not run into the next number', () => {
    cards(['pa', 'avg', 'obp', 'ops'])
    const grid = () => document.querySelector('[data-frac]')!.closest('.grid')!
    expect(grid().className).not.toContain('data-frac')
    cleanup()
    cards(['pa', 'avg', 'obp', 'ops', 'slg'])
    expect(grid().className).toContain('[&_[data-frac]]:hidden')
  })
})

describe('守備 with 隊內賽 counted', () => {
  it('the 失誤 of the opening is the errors of every game the table counts', async () => {
    const played = SEED_DATASET.games.filter((g) => !g.status)
    const intra = played[0]
    const base = { ...SEED_DATASET, games: SEED_DATASET.games.map((g) => (g.id === intra.id ? { ...g, dayRoster: { ...(g.dayRoster ?? { starters: [], bench: [], reentry: false }), intra: { team: '紅隊', opp: { starters: [], bench: [], reentry: false } } } } : g)) } as never
    // (2026-12-24: the tiles are gone, the figure stands in the page's opening and leads to 每個守位)
    const tile = () => Number(screen.getByRole('link', { name: /^\d+\s*失誤$/ }).textContent!.replace(/\D/g, ''))
    const errors = (mode: 'exclude' | 'include' | 'only') => { const v = intraView(withMirrors(base), mode); return v.games.filter((g) => !g.status).reduce((a, g) => a + summarizeGame(v, g).errorsUs, 0) }
    expect(errors('only')).toBeGreaterThan(0)
    for (const mode of ['exclude', 'include', 'only'] as const) {
      useDataStore.setState({ base, filters: { ...DEFAULT_FILTERS, intra: mode } })
      render(<MemoryRouter initialEntries={['/fielding']}><FieldingPage /></MemoryRouter>)
      expect(tile(), mode).toBe(errors(mode))
      cleanup()
    }
  })
})
