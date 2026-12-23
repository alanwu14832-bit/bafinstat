/**
 * 紀錄比賽 on the device in the recorder's hands (2026-12-22, from a check of the site at a game): the play being filled
 * in survives the page being dropped, the second tap of a double tap on 左打／右打 is not a pitch, a stray tap on 打線 is
 * said and can be taken back, the screen stays on, 送出 sits in its own bar, and the live board says how old it is.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { RecordPage } from '../pages/Record'
import { LivePage } from '../pages/Live'
import { DRAFT_KEY, PRACTICE_KEY, readDraft, readOpenPlay, writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, type RecordState } from '../record/model'
import { answered } from './answered'
import { fetchAhead, mayReload } from '../lib/staleFiles'
import { agoText } from '../hooks/useMinutesSince'

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = (homeAway: '主' | '客') => ({ id: 'PRACTICE-20261222', date: '2026-12-22', tournament: '練習', opponent: '練習對手', homeAway })
const open = (s: RecordState) => { writeDraft({ ...s, practice: true, updatedAt: s.updatedAt ?? '2026-12-22T05:00:00.000Z' }, PRACTICE_KEY); return render(<MemoryRouter initialEntries={['/record?practice=1']}><RecordPage /></MemoryRouter>) }
Element.prototype.scrollIntoView ??= () => {}
beforeEach(() => { vi.useRealTimers() })
afterEach(() => { cleanup(); writeDraft(null, PRACTICE_KEY); writeDraft(null, DRAFT_KEY); vi.restoreAllMocks() })

const tap = (el: HTMLElement, detail = 1) => fireEvent.click(el, { detail })
const pick = (group: string, name: string | RegExp) => fireEvent.click(within(screen.getByRole('group', { name: group })).getAllByRole('button', { name })[0])

describe('the play being filled in', () => {
  it('is still there when the page is opened again on this device; another progress does not get it', async () => {
    const s = answered(newGame(game('客'), lineup, '甲'))
    open(s)
    fireEvent.click(screen.getAllByRole('button', { name: /^擊進場內/ })[0])
    pick('落點', /^8 CF/); pick('軌跡', '平飛 L'); pick('打者到哪', '1B')
    expect(screen.getByText(/自動判斷：外野安打/)).toBeInTheDocument()
    await wait(50)
    const kept = readDraft(PRACTICE_KEY)!
    expect(readOpenPlay(kept, PRACTICE_KEY)).toMatchObject({ plan: { result: '一安', loc: 8, traj: 'L' } })
    // iOS drops the page; the recorder opens it again
    cleanup()
    render(<MemoryRouter initialEntries={['/record?practice=1']}><RecordPage /></MemoryRouter>)
    expect(screen.getByText(/自動判斷：外野安打/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^送出/ }))
    await wait(50)
    expect(readDraft(PRACTICE_KEY)!.batting[0]).toMatchObject({ result: '一安', loc: 8, traj: 'L' })
    expect(readOpenPlay(readDraft(PRACTICE_KEY)!, PRACTICE_KEY)).toBeNull()
    // (a progress with another last change is another moment of the game)
    expect(readOpenPlay({ ...kept, updatedAt: '2026-12-22T06:00:00.000Z' }, PRACTICE_KEY)).toBeNull()
  })
})

describe('taps that were not meant', () => {
  it('a double tap on 右打 does not put a pitch in; a tap a moment later does', async () => {
    const s = newGame(game('主'), lineup, '甲')
    open({ ...s, oppPitcher: { handUnknown: true } })
    tap(screen.getByRole('button', { name: /^右打/ }))
    const pitchButton = () => screen.getByRole('button', { name: /^壞球/ })
    tap(pitchButton(), 2)
    expect(readDraft(PRACTICE_KEY)!.pitches).toEqual([])
    // (the keyboard is never a double tap)
    tap(pitchButton(), 0)
    await wait(20)
    expect(readDraft(PRACTICE_KEY)!.pitches).toEqual(['B'])
    await wait(460)
    tap(pitchButton())
    await wait(20)
    expect(readDraft(PRACTICE_KEY)!.pitches).toEqual(['B', 'B'])
  })
  it('a tap on another batter of the 打線 list says so, and 復原 brings the batter back', async () => {
    open(answered(newGame(game('客'), lineup, '甲')))
    const row = screen.getAllByRole('button', { name: /丁/ }).find((b) => b.className.includes('w-full'))!
    fireEvent.click(row)
    await wait(20)
    expect(readDraft(PRACTICE_KEY)!.slot).toBe(3)
    const said = screen.getByText('現在打擊改成第 4 棒 丁')
    fireEvent.click(within(said.closest('[role="status"], div')!.parentElement!).getByRole('button', { name: '復原' }))
    await wait(20)
    expect(readDraft(PRACTICE_KEY)!.slot).toBe(0)
  })
})

describe('at the field', () => {
  it('the screen is asked to stay on while a game is being recorded, and let go when the page closes', async () => {
    const release = vi.fn(async () => undefined)
    const request = vi.fn(async () => ({ release, released: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
    try {
      const view = open(answered(newGame(game('客'), lineup, '甲')))
      await wait(20)
      expect(request).toHaveBeenCalledWith('screen')
      view.unmount()
      await wait(20)
      expect(release).toHaveBeenCalled()
    } finally { Reflect.deleteProperty(navigator, 'wakeLock') }
  })
  it('送出 is in a bar of its own at the end of the result panel, not inside the row of buttons', () => {
    open(answered(newGame(game('客'), lineup, '甲')))
    fireEvent.click(screen.getAllByRole('button', { name: /^擊進場內/ })[0])
    const bar = screen.queryByRole('button', { name: /^送出/ })?.parentElement ?? null
    if (!bar) { pick('落點', /^8 CF/); pick('軌跡', '平飛 L'); pick('打者到哪', '1B') }
    const own = screen.getByRole('button', { name: /^送出/ }).parentElement!
    expect(own.className).toMatch(/\bsticky\b/)
    expect(own.parentElement!.lastElementChild).toBe(own)
  })
  it('the live board: LIVE and the time while it moves; past five minutes how old it is, and no blinking light', async () => {
    const s = answered(newGame({ ...game('客'), id: 'G20261222-01' }, lineup, '甲'))
    const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
    writeDraft({ ...commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '一安'), loc: 8, traj: 'L' }), updatedAt: at(1) })
    const { container, unmount } = render(<MemoryRouter><LivePage /></MemoryRouter>)
    await wait(30)
    expect(screen.getByText(/^\d\d:\d\d 更新$/)).toBeInTheDocument()
    expect(container.querySelector('.animate-ping')).not.toBeNull()
    unmount()
    writeDraft({ ...readDraft()!, updatedAt: at(11) })
    const again = render(<MemoryRouter><LivePage /></MemoryRouter>)
    await wait(30)
    expect(screen.getByText('11 分鐘前更新')).toBeInTheDocument()
    expect(again.container.querySelector('.animate-ping')).toBeNull()
  })
  it('says it in minutes, hours, days', () => {
    expect([5, 59, 60, 150, 1440, 4000].map(agoText)).toEqual(['5 分鐘前', '59 分鐘前', '1 小時前', '2 小時前', '1 天前', '2 天前'])
  })
  it('a page file that fails in the background, or without a connection, never reloads the page', async () => {
    expect(mayReload()).toBe(true)
    let fail: (e: Error) => void = () => undefined
    fetchAhead(() => new Promise((_, no) => { fail = no }))
    expect(mayReload()).toBe(false)
    fail(new Error('Failed to fetch dynamically imported module'))
    await wait(5)
    expect(mayReload()).toBe(true)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(mayReload()).toBe(false)
  })
  it('nor do the files of a page that is being left (Safari calls them failed): it took the reader back to that page', () => {
    vi.useFakeTimers()
    window.dispatchEvent(new Event('beforeunload'))
    expect(mayReload()).toBe(false)
    vi.advanceTimersByTime(20_000)   // (he stayed after all)
    expect(mayReload()).toBe(true)
  })
})
