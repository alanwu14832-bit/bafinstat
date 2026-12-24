/** 2026-12-22: a stats table wider than its own box opens on the shorter columns (never without the one it is sorted by), a
 *  filter with no game says so once, small numbers on pictures and tables. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { BattingPage } from '../pages/Batting'
import { PitchingPage } from '../pages/Pitching'
import { FieldingPage } from '../pages/Fielding'
import { ComparePicker } from '../components/ui/ComparePicker'
import { PlayersPage } from '../pages/Players'
import { StrikeRatioCard } from '../components/charts/StrikeRatioCard'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'
import { battingLines, pitchingLines } from '../data/stats'
import { savePicture } from '../lib/savePicture'
import type { ReactElement } from 'react'

const COL = 60
let room = 0
const width = (get: (el: HTMLElement) => number) => ({ configurable: true, get(this: HTMLElement) { return get(this) } })
const old: Array<[string, PropertyDescriptor | undefined]> = []
const isBox = (el: HTMLElement) => !!el.querySelector(':scope > table')
beforeEach(() => {
  localStorage.clear()
  useDataStore.setState({ base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS })
  // jsdom draws nothing: a table is 60 px a column (52 with narrower cells) inside a box of `room`
  for (const [k, get] of [['clientWidth', (el) => (isBox(el) ? room : 0)], ['offsetWidth', (el) => (isBox(el) ? room : 0)], ['scrollWidth', (el) => (isBox(el) ? Math.max(room, el.querySelectorAll('thead th').length * (el.querySelector('th.px-2') ? COL - 8 : COL)) : 0)]] as Array<[string, (el: HTMLElement) => number]>) {
    old.push([k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]); Object.defineProperty(HTMLElement.prototype, k, width(get))
  }
})
afterEach(() => {
  cleanup()
  for (const [k, d] of old.splice(0)) { if (d) Object.defineProperty(HTMLElement.prototype, k, d); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k] }
  vi.unstubAllGlobals()
})
const at = (url: string, page: ReactElement) => render(<MemoryRouter initialEntries={[url]}><Routes><Route path="*" element={page} /></Routes></MemoryRouter>)
const card = () => document.getElementById('stats')!
const heads = () => [...card().querySelectorAll('thead th')].map((t) => t.textContent)
const choice = () => within(card()).queryByRole('tablist', { name: '表格欄位' })

describe('a stats table and the room it has', () => {
  it('that fits shows every column and no switch', () => {
    room = 1400
    at('/batting', <BattingPage />)
    expect(heads()).toContain('跑壘失誤')
    expect(choice()).toBeNull()
  })

  it('a little short of room keeps every column, in narrower cells, and no switch', () => {
    room = 1200
    at('/batting', <BattingPage />)
    expect(heads()).toContain('跑壘失誤')
    expect(card().querySelector('td')?.className.split(' ')).toContain('px-2')
    expect(choice()).toBeNull()
  })

  it('that does not fit opens on the shorter columns with the sorted one in it; 完整 is remembered apart from the phone', () => {
    room = 740
    localStorage.setItem('bafin.tableView', 'cards')
    const { unmount } = at('/batting', <BattingPage />)
    expect(heads()).not.toContain('跑壘失誤')
    expect(card().querySelector('th[aria-sort]')?.textContent).toBe('OPS')
    fireEvent.click(within(choice()!).getByRole('tab', { name: '完整' }))
    expect(heads()).toContain('跑壘失誤')
    // sorted by a column the short set leaves out, then back: it comes along
    fireEvent.click(within(card()).getByText('SB').closest('th')!)
    fireEvent.click(within(choice()!).getByRole('tab', { name: '精簡' }))
    expect(heads()).not.toContain('跑壘失誤')
    expect(card().querySelector('th[aria-sort]')?.textContent).toBe('SB')
    fireEvent.click(within(choice()!).getByRole('tab', { name: '完整' }))
    expect(localStorage.getItem('bafin.tableView')).toBe('cards')
    unmount()
    at('/pitching', <PitchingPage />)
    expect(heads()).toContain('HLD')
    expect(choice()).not.toBeNull()
  })

  it('a tile that sorts the table has it measured anew: every column stays where they all fit, and goes where they do not', () => {
    // (the browser says so when an element it watches changes size; one taken off the page reads 0 wide)
    const watched = new Set<{ els: Set<Element>; run: () => void }>()
    vi.stubGlobal('ResizeObserver', class {
      own = { els: new Set<Element>(), run: () => {} }
      constructor(cb: (e: unknown[], o: unknown) => void) { this.own.run = () => cb([], this); watched.add(this.own) }
      observe(el: Element) { this.own.els.add(el) }
      unobserve(el: Element) { this.own.els.delete(el) }
      disconnect() { this.own.els.clear(); watched.delete(this.own) }
    })
    const resized = () => act(() => { for (const w of [...watched]) if (w.els.size) w.run() })
    const tables = () => [...watched].flatMap((w) => [...w.els]).filter((el) => el.tagName === 'TABLE' && !document.body.contains(el))
    room = 1400
    at('/batting', <BattingPage />)
    fireEvent.click(document.querySelector('a[href*="sort=obp"]')!)
    resized()
    expect(tables()).toHaveLength(0)
    expect(heads()).toContain('跑壘失誤')
    // the iPad is turned upright
    room = 740
    resized()
    expect(heads()).not.toContain('跑壘失誤')
    expect(choice()).not.toBeNull()
  })

  it('a link that sorts by a column outside the short set shows that column', () => {
    room = 740
    at('/pitching?view=basic&sort=sv', <PitchingPage />)
    expect(heads()).not.toContain('HLD')
    expect(card().querySelector('th[aria-sort]')?.textContent).toBe('SV')
  })
})

describe('no game passes the filters', () => {
  it.each([['打擊', <BattingPage />], ['投球', <PitchingPage />], ['守備', <FieldingPage />]] as Array<[string, ReactElement]>)('%s says so once, with the way back', (title, page) => {
    useDataStore.setState({ filters: { ...DEFAULT_FILTERS, opponent: ['沒打過的隊'] } })
    at(title === '打擊' ? '/batting' : title === '投球' ? '/pitching' : '/fielding', page)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
    expect(screen.getByText('這個篩選沒有比賽')).toBeInTheDocument()
    expect(screen.queryByText('.000')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '重設篩選' }))
    expect(screen.queryByText('這個篩選沒有比賽')).toBeNull()
    expect(document.getElementById('stats')).not.toBeNull()
  })
})

describe('the numbers themselves', () => {
  it('投球 gives runs and earned runs, not the team FIP that always equals its ERA', () => {
    at('/pitching', <PitchingPage />)
    // (2026-12-24: the tile 失分／自責分 is gone with the four tiles; 投手's last row has the runs, 投手成績's totals both)
    const runs = SEED_DATASET.pitching.filter((p) => p.code === 'R' || p.code === 'ER').length
    const team = within(document.getElementById('pitchers')!).getAllByRole('row').pop()!
    expect(within(team).getAllByRole('cell').pop()).toHaveTextContent(String(runs))
    const stats = document.getElementById('stats')!, heads = [...stats.querySelectorAll('thead th')].map((h) => h.textContent)
    const foot = [...stats.querySelectorAll('tfoot td, tfoot th')].map((c) => c.textContent)
    expect(foot[heads.indexOf('R')]).toBe(String(runs))
    expect(Number(foot[heads.indexOf('ER')])).toBeLessThanOrEqual(runs)
    expect(screen.queryByText('團隊 FIP')).toBeNull()
  })
  it('a LOB% out of range is no number', () => {
    const rows = SEED_DATASET.pitching.map((p) => ({ ...p }))
    const lines = pitchingLines(rows, SEED_DATASET.games)
    for (const l of lines) expect(l.lobPct === null || (l.lobPct >= 0 && l.lobPct <= 1)).toBe(true)
    // five runs in, one runner on record: −400% before
    const who = [...lines].sort((a, b) => b.bf - a.bf)[0].name
    const [bad] = pitchingLines(rows.filter((p) => p.pitcher === who).slice(0, 5).map((p, i) => ({ ...p, result: i ? '三振' : '保送', code: 'R' })), SEED_DATASET.games)
    expect(bad.r).toBe(5)
    expect(bad.bb).toBe(1)
    expect(bad.lobPct).toBeNull()
  })
  it('a small sample fades the bar, not its figure', () => {
    render(<StrikeRatioCard rows={[{ name: '甲', strikes: 12, balls: 8 }]} />)
    // (2026-12-24: the dashed line of the whole staff says its share over the bars as well; one pitcher alone is the whole staff)
    const [team, his] = screen.getAllByText('60%')
    expect(team.closest('li')).toBeNull()
    expect(his.closest('li')).not.toBeNull()
    expect(his.closest('[class*="opacity-"]')).toBeNull()
  })
})

describe('比較 and the pictures', () => {
  const rosterNames = new Set(SEED_DATASET.roster.map((p) => p.name))
  const [A, B] = battingLines(SEED_DATASET, SEED_DATASET.batting).filter((l) => l.pa >= 1 && rosterNames.has(l.name)).sort((a, b) => b.pa - a.pa).map((l) => l.name)
  it('完成 brings the comparison onto the screen', async () => {
    const seen: string[] = []
    const was = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.id) }
    try {
      at(`/players?player=${encodeURIComponent(A)}`, <PlayersPage />)
      expect(document.getElementById('p-compare')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: '比較' }))
      const sheet = screen.getByRole('dialog', { name: '選擇比較的球員' })
      fireEvent.click(within(sheet).getByRole('button', { name: B }))
      fireEvent.click(within(sheet).getByRole('button', { name: '完成' }))
      await waitFor(() => expect(seen).toContain('p-compare'))
      expect(screen.getByRole('button', { name: '比較' })).toBeInTheDocument() // the chip in 區塊快捷鈕
    } finally { Element.prototype.scrollIntoView = was }
  })
  it('two quick picks both stay, and reach the page when the sheet closes', () => {
    // (a page that has not drawn the first pick yet when the second one comes: its `selected` is still the old list)
    const onChange = vi.fn()
    render(<ComparePicker names={['甲', '乙', '丙']} selected={[]} main="丁" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: '比較' }))
    const sheet = screen.getByRole('dialog', { name: '選擇比較的球員' })
    fireEvent.click(within(sheet).getByRole('button', { name: '甲' }))
    fireEvent.click(within(sheet).getByRole('button', { name: '乙' }))
    expect(within(sheet).getAllByRole('button', { pressed: true }).map((x) => x.textContent)).toEqual(['甲', '乙'])
    fireEvent.click(within(sheet).getByRole('button', { name: '完成' }))
    expect(onChange.mock.calls).toEqual([[['甲', '乙']]])
  })
  const canvas = () => ({ toDataURL: () => 'data:image/png;base64,AAAA', toBlob: vi.fn() }) as unknown as HTMLCanvasElement
  const device = (touch: boolean, share?: (d: { files: File[] }) => Promise<void>) => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: touch && q.includes('coarse'), addEventListener() {}, removeEventListener() {} }))
    vi.stubGlobal('navigator', { ...(share ? { share, canShare: () => true } : {}) })
  }
  it('open the share sheet on a phone at once, and download elsewhere', async () => {
    const share = vi.fn(() => Promise.reject(Object.assign(new Error('closed'), { name: 'AbortError' })))
    device(true, share)
    const c = canvas()
    savePicture(c, '成績卡_甲.png')
    expect(share).toHaveBeenCalledTimes(1) // inside the tap: nothing waited for
    expect((share.mock.calls[0] as unknown as [{ files: File[] }])[0].files[0].name).toBe('成績卡_甲.png')
    device(false, share)
    savePicture(c, '成績卡_甲.png')
    expect(share).toHaveBeenCalledTimes(1)
    expect(c.toBlob).toHaveBeenCalledTimes(1)
  })
})
