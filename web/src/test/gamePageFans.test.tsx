/**
 * The page of one game for families on a phone (2026-12-22): what stays pinned, where 分享 opens, what a visitor's taps
 * lead to, the 相簿 button, and what the shared address carries.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDataStore } from '../store/data'
import { GameView } from '../pages/GameView'
import { GamePage } from '../pages/GamePage'
import { PhotosPage } from '../pages/Photos'
import { Tabs } from '../components/ui/Tabs'
import { resultBadge } from '../components/ui/ResultBadge'
import { lineShareUrl } from '../components/game/SharePanel'
import { summarizeGame } from '../data/stats'
import { fielderErrors, unearnedNote, withDefenseDetail } from '../data/gameNotesDefense'
import { EMPTY_DATASET, type BattingPA, type Dataset, type FieldingLine, type Game, type PitchingPA } from '../data/types'
import type { AlbumLink } from '../data/albums'

const game: Game = { id: 'G1', date: '2026-10-03', tournament: '友誼賽', opponent: '測試隊', homeAway: '主', innings: 7, winningPitcher: '甲', dayRoster: { starters: [{ order: 1, name: '子', pos: 'SS' }], bench: ['壬'] } as unknown as Game['dayRoster'] }
const b = (inning: number, order: number, batter: string, result: string, p: Partial<BattingPA> = {}): BattingPA => ({ gameId: 'G1', inning, order, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...p })
const p = (inning: number, result: string, code: string): PitchingPA => ({ gameId: 'G1', inning, pitcher: '甲', oppOrder: 1, pitches: ['IP'], result, code, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0 })
const f = (player: string, pos: string, e: number): FieldingLine => ({ gameId: 'G1', player, pos, po: 0, a: 0, e, dp: 0, pb: 0, sb: 0, cs: 0 })
const ds: Dataset = {
  ...EMPTY_DATASET, games: [game], fielding: [f('張三', '2B', 4), f('李四', '3B', 1), f('李四', 'SS', 1)],
  batting: [b(1, 1, '子', '全壘打', { run: 1, rbi: 1 }), b(1, 2, '丑', '全壘打', { run: 1, rbi: 1 }), b(1, 3, '寅', '內滾', { code: 'I' })],
  pitching: [p(1, '失誤', 'R'), p(1, '內滾', 'I')],
}
const albums: AlbumLink[] = ['a', 'b'].map((id) => ({ id, gameId: 'G1', url: `https://drive.google.com/${id}`, updatedAt: '2026-10-03T12:00:00Z' }))
const before = useDataStore.getState()
const real = window.matchMedia
const screens = (...on: string[]) => { window.matchMedia = ((q: string) => ({ ...real(q), matches: on.some((x) => q.includes(x)) })) as typeof window.matchMedia }
const cloud = (role: 'player' | null) => ({ ...before.cloud, configured: true, authReady: true, user: role ? { email: 'x' } : null, role, isEditor: false }) as unknown as typeof before.cloud
const show = (mode: 'page' | 'sheet' = 'page', onClose = () => undefined as void) => render(<MemoryRouter><GameView summary={summarizeGame(ds, game)} mode={mode} onClose={onClose} /></MemoryRouter>)
const names = (name = '檢視') => within(screen.getByRole('tablist', { name })).getAllByRole('tab').map((t) => t.textContent)

beforeEach(() => { localStorage.clear(); useDataStore.setState({ base: ds, demo: false, albums: [], albumsSupported: true, albumsRead: true }) })
afterEach(() => { cleanup(); window.matchMedia = real; useDataStore.setState({ cloud: before.cloud, canEditAlbums: before.canEditAlbums }); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('the header', () => {
  it('文字轉播 is the second tab', () => { show(); expect(names().slice(0, 2)).toEqual(['摘要', '文字轉播']) })
  // (the board itself scrolls away; its score then stands in the bar over the page, 2026-12-24)
  const scrolledPastBoard = () => {
    vi.stubGlobal('IntersectionObserver', class { cb: (e: unknown[]) => void; constructor(cb: (e: unknown[]) => void) { this.cb = cb } observe(el: Element) { if (el.querySelector('[data-board-layout]')) act(() => this.cb([{ isIntersecting: false, boundingClientRect: { top: -400 } }])) } unobserve() {} disconnect() {} takeRecords() { return [] } })
  }
  it('a phone pins the tabs, and in the bar the ×, 分享, 限動 and ⋯; none of it on a screen too short', () => {
    screens('max-width: 639px', 'max-width: 767px', 'max-width: 1023px'); show('sheet')
    const tabs = screen.getByRole('tablist', { name: '檢視' }).closest('.sticky')!, bar = screen.getByRole('button', { name: '關閉' }).closest('.sticky')!
    expect(tabs).toHaveClass('[@media(max-height:480px)]:static')
    expect(tabs).not.toContainElement(screen.getByRole('button', { name: '分享' }))
    for (const x of ['分享', '限動', '更多動作']) expect(bar).toContainElement(screen.getByRole('button', { name: x }))
    expect(screen.queryByRole('button', { name: '列印' })).toBeNull()
    expect(bar).toHaveTextContent('10/3 測試隊')
    fireEvent.click(screen.getByRole('button', { name: '更多動作' }))
    expect(within(screen.getByRole('dialog', { name: '這場比賽' })).getByText('列印')).toBeInTheDocument()
  })
  it('once the board has scrolled away its score stands in that bar, and a tap goes back to the board', () => {
    scrolledPastBoard(); show('sheet')
    const back = screen.getByRole('button', { name: /回到計分板/ })
    expect(back.closest('.sticky')).toContainElement(screen.getByRole('button', { name: '關閉' }))
    expect(back).toHaveTextContent('1:2')   // (we are at home: the visitors first, as on the board)
  })
  it('wider, everything that can be done with the game stands in the bar', () => {
    show()
    for (const x of ['分享', '限動', '列印']) expect(screen.getByRole(x === '列印' ? 'link' : 'button', { name: x })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '更多動作' })).toBeNull()
  })
  it('a win is the team colour, a loss plain', () => {
    const { container } = render(<>{resultBadge('W')}{resultBadge('L')}</>)
    expect(container.children[0]).toHaveClass('bg-accent-soft')
    expect(container.children[1]).toHaveClass('bg-surface-2')
  })
})

describe('分享', () => {
  it('opens over the page; Esc closes it and not the game under it', async () => {
    const close = vi.fn(); show('sheet', close)
    fireEvent.click(screen.getByRole('button', { name: '分享' }))
    expect(within(screen.getByRole('dialog')).getByLabelText('要分享的文字')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(close).not.toHaveBeenCalled()
  })
  it('傳到 LINE on a touch screen only, after 複製文字', () => {
    show(); fireEvent.click(screen.getByRole('button', { name: '分享' }))
    expect(screen.queryByRole('link', { name: '傳到 LINE' })).toBeNull()
    cleanup(); screens('pointer: coarse'); show(); fireEvent.click(screen.getByRole('button', { name: '分享' }))
    const link = screen.getByRole('link', { name: '傳到 LINE' })
    expect(link).toHaveAttribute('href', lineShareUrl((screen.getByLabelText('要分享的文字') as HTMLTextAreaElement).value))
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('button', { name: '複製文字' }).compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('the score at the end of a shared address goes once the page is open', async () => {
    let at = ''
    const Where = () => { const l = useLocation(); at = l.pathname + l.search; return null }
    render(<MemoryRouter initialEntries={['/games/G1?tab=box&s=2-1']}><Where /><Routes><Route path="/games/:id" element={<GamePage />} /></Routes></MemoryRouter>)
    await waitFor(() => expect(at).toBe('/games/G1?tab=box'))
    expect(screen.getByRole('tab', { name: '攻守成績' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('a reader the 球員 pages are closed to', () => {
  const taps = () => [...document.querySelectorAll('tbody tr[tabindex="0"]')].length
  const links = () => [...document.querySelectorAll('a')].filter((a) => a.getAttribute('href')?.startsWith('/players')).length
  it('names and rows lead nowhere; for a 球員 account they still do', () => {
    useDataStore.setState({ cloud: cloud(null) }); show()
    expect([taps(), links()]).toEqual([0, 0])
    fireEvent.click(screen.getByRole('tab', { name: '登錄名單' }))
    expect(screen.queryByRole('button', { name: '子' })).toBeNull()
    expect(screen.getByText('子')).toBeInTheDocument()
    cleanup(); useDataStore.setState({ cloud: cloud('player') }); show()
    expect(taps()).toBeGreaterThan(0); expect(links()).toBeGreaterThan(0)
  })
})

describe('相簿', () => {
  it('two albums: the button goes to this game\'s own card, not to the 相簿 page', async () => {
    const seen: string[] = []
    Element.prototype.scrollIntoView = function () { seen.push(this.id) }
    useDataStore.setState({ albums }); show()
    fireEvent.click(screen.getByRole('tab', { name: '攻守成績' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '相簿 2' })) })
    expect(screen.getByRole('tab', { name: '摘要' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(seen).toContain('game-media'))
  })
  it('games without photos show only to those who may add them; a date is said once', () => {
    const other = { ...game, id: 'G2', date: '2026-10-09', opponent: '另一隊', dayRoster: undefined }
    useDataStore.setState({ base: { ...ds, games: [game, other], batting: [...ds.batting, { ...ds.batting[0], gameId: 'G2' }] }, albums: albums.slice(0, 1), canEditAlbums: () => true })
    const view = () => render(<MemoryRouter><PhotosPage /></MemoryRouter>)
    view(); expect(screen.getByText(/還沒有相簿/)).toBeInTheDocument(); cleanup()
    useDataStore.setState({ canEditAlbums: () => false })
    view(); expect(screen.queryByText(/還沒有/)).toBeNull()
    // (2026-12-24: the page names a day 10/3, once in the game's own row; the opening has the newest one as its large figure)
    expect(within(document.getElementById('album-g|G1')!).getAllByText(/10\/3/)).toHaveLength(1)
    expect(document.body).not.toHaveTextContent('2026/10/03')
  })
})

describe('比賽附註: the defence', () => {
  it('errors with the position, and the runs that were not earned', () => {
    expect(fielderErrors(ds.fielding)).toBe('張三（2B）4、李四（3B／SS）2')
    expect(fielderErrors([f('王五', 'CF', 1), f('趙六', '', 2)])).toBe('趙六 2、王五（CF）')
    expect(unearnedNote([{ code: 'R' }, { code: 'R' }, { code: 'ER' }, { code: 'I' }])).toEqual({ label: '非自責分', text: '2（失分 3、自責分 1）' })
    expect(unearnedNote([{ code: 'ER' }])).toBeNull()
  })
  it('keeps the other lines, and makes the section when there was none', () => {
    const pit = { title: '投球' as const, lines: [{ label: '暴投', text: '甲' }] }
    expect(withDefenseDetail([{ title: '守備', lines: [{ label: '失誤', text: '張三 4' }, { label: '阻殺', text: '1 次' }] }, pit], [f('張三', '2B', 4)], [])[0].lines).toEqual([{ label: '失誤', text: '張三（2B）4' }, { label: '阻殺', text: '1 次' }])
    expect(withDefenseDetail([pit], [], [p(1, '失誤', 'R')]).map((s) => s.title)).toEqual(['守備', '投球'])
    expect(withDefenseDetail([pit], [], [])).toEqual([pit])
  })
})

describe('Tabs', () => {
  it('scrolls its own strip to the picked tab, never the page', () => {
    const into = vi.fn(); Element.prototype.scrollIntoView = into
    const to = vi.fn()
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(500)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return (this.getAttribute('role') === 'tab' ? { left: 400, right: 480 } : { left: 0, right: 300 }) as DOMRect })
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { value: to, configurable: true })
    render(<Tabs aria-label="x" value="b" onChange={() => undefined} items={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />)
    expect(to).toHaveBeenCalledWith({ left: 220, behavior: 'auto' })
    expect(into).not.toHaveBeenCalled()
    expect(document.querySelector('[data-edge-fade="on"]')).not.toBeNull()
    delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo
  })
})
