/**
 * 動畫整理 (2026-12-25, the user's pick of the motion proposal): one set of lengths and one curve (lib/motion.ts, styles/tokens.css), no card that fades
 * in, a chart that says beside its title what the pointer is on; and the parts that open, go along and are hung.
 */
import { globSync, readFileSync } from 'node:fs'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Card } from '../components/ui/Card'
import { FigureTable } from '../components/ui/FigureTable'
import { PeopleTiles } from '../components/ui/PeopleTiles'
import type { PersonFact } from '../data/people'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

/** 得分動畫, the home run's photo card, the rolling figures and the recording board's flash have clocks of their own */
const OWN_CLOCK = /components\/live\/|lib\/scoreMotion|RollingNumber|story|Story|lib\/motion\.ts|\.test\.|\/test\//
const files = globSync('src/**/*.{ts,tsx}').filter((f) => !OWN_CLOCK.test(f.replaceAll('\\', '/')))
const hits = (re: RegExp, but: RegExp = /<motion\.div key=\{flash\}|animate-spin/) => files.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => re.test(l) && !but.test(l)).map((l) => `${f}: ${l.trim().slice(0, 140)}`))

describe('one set of lengths and one curve', () => {
  it('no component brings its own curve or spring', () => {
    expect(files.length).toBeGreaterThan(200)
    expect(hits(/cubic-bezier|\[0\.\d+, ?\d\.?\d*, ?0?\.?\d+, ?1\]|visualDuration|stiffness|bounce:/)).toEqual([])
  })
  it('…or its own length', () => {
    expect(hits(/\bduration-\d|\bduration-\[\d/)).toEqual([])
    // (0: at once)
    expect(hits(/\bduration: ?(?:0?\.\d|[1-9])/)).toEqual([])
  })
  it('the stylesheet has the same four lengths and the same curve', async () => {
    const { FAST, BASE, SLOW, OPEN, EASE_CSS } = await import('../lib/motion')
    const css = readFileSync('src/styles/tokens.css', 'utf8'), of = (name: string) => css.match(new RegExp(`${name}: ([^;]+);`))?.[1]
    expect([of('--dur-fast'), of('--dur-base'), of('--dur-slow'), of('--dur-open')]).toEqual([FAST, BASE, SLOW, OPEN].map((s) => `${Math.round(s * 1000)}ms`))
    expect(of('--ease-out')).toBe(EASE_CSS)
    expect(css.match(/--ease-[a-z-]+:/g)).toEqual(['--ease-out:'])
    // what the stylesheet moves goes by them (a spinner and the live dot turn for ever: they are no movement from one place to another)
    const own = readFileSync('src/index.css', 'utf8').split('\n').filter((l) => /(animation|transition)[^;]*\b\d+m?s\b/.test(l.replace(/calc\([^;]*\)/g, '')) && !/infinite|1ms|0ms/.test(l))
    expect(own.map((l) => l.trim().slice(0, 120))).toEqual([])
  })
})

describe('滑到哪一塊，標題旁就是哪一塊', () => {
  it('a card says beside its title what the pointer or the keyboard is on, and goes quiet after', () => {
    render(<Card title="逐場用球數"><button type="button" data-say="12/13 對 政治：88 球">一</button><i>空白</i></Card>)
    const card = screen.getByRole('heading', { name: '逐場用球數' }).closest('section')!, said = () => card.querySelector('[data-said]')?.textContent
    expect(said()).toBeUndefined()
    fireEvent.pointerOver(screen.getByRole('button'))
    expect(said()).toBe('12/13 對 政治：88 球')
    // the title is still the title, and nothing is read out twice
    expect(screen.getByRole('heading', { name: '逐場用球數' })).toBeInTheDocument()
    expect(card.querySelector('[data-said]')).toHaveAttribute('aria-hidden')
    fireEvent.pointerOver(screen.getByText('空白'))
    expect(said()).toBeUndefined()
    fireEvent.focus(screen.getByRole('button')); expect(said()).toBe('12/13 對 政治：88 球')
    fireEvent.blur(screen.getByRole('button')); expect(said()).toBeUndefined()
  })
})

describe('the short tables go along', () => {
  const Table = ({ names }: { names: string[] }) => <FigureTable label="打者" rows={names} rowKey={(n) => n} columns={[{ key: 'n', cell: (n) => <span>{n}</span> }]} />
  it('a row that changes places slides, a new one comes up where it stands, an unchanged table is still', () => {
    // (jsdom lays nothing out: a row stands at its place in the list)
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return [...(this.parentElement?.children ?? [])].indexOf(this) * 42 })
    const moves: Array<[string, string]> = []
    HTMLElement.prototype.animate = function (this: HTMLElement, frames: Keyframe[]) { moves.push([this.textContent ?? '', String(frames[0].transform ?? `opacity ${frames[0].opacity}`)]); return {} as Animation } as typeof HTMLElement.prototype.animate
    try {
      const { rerender } = render(<Table names={['甲', '乙', '丙']} />)
      rerender(<Table names={['甲', '乙', '丙']} />)
      expect(moves).toEqual([])
      rerender(<Table names={['丙', '甲', '丁']} />)
      expect(moves).toEqual([['丙', 'translateY(84px)'], ['甲', 'translateY(-42px)'], ['丁', 'opacity 0']])
    } finally { delete (HTMLElement.prototype as Partial<HTMLElement>).animate }
  })
})

const person = (id: string, player: string, side: 'bat' | 'pitch' = 'bat'): PersonFact => ({ id, player, side, figure: '.545', unit: '', what: '近三場打擊率', note: '' }) as PersonFact
const PEOPLE = [person('hot', '甲'), person('k', '乙', 'pitch'), person('ops', '丙')]
describe('總覽的球員卡', () => {
  let width: ReturnType<typeof vi.spyOn>
  const Where = () => { const l = useLocation(); return <div data-testid="where">{l.pathname}{decodeURIComponent(l.search)}</div> }
  const show = (links = true) => render(
    <MemoryRouter><Where /><Routes><Route path="/players" element={<div id="p-card" />} />
      <Route path="*" element={<PeopleTiles people={PEOPLE} numberOf={() => '7'} links={links} moreOf={() => [{ label: 'OPS', value: '1.200' }]} />} /></Routes></MemoryRouter>)
  const opened = () => screen.getAllByRole('listitem').map((li) => li.hasAttribute('data-open'))
  beforeEach(() => { vi.useFakeTimers(); width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1100) as never })
  const over = (i: number, pointerType = 'mouse') => { const e = new MouseEvent('pointerover', { bubbles: true }); Object.defineProperty(e, 'pointerType', { value: pointerType }); fireEvent(screen.getAllByRole('listitem')[i], e); act(() => { vi.advanceTimersByTime(100) }) }

  it('the tile under the mouse opens, the open one gives its room back, and the last one stays', () => {
    show()
    expect(opened()).toEqual([true, false, false])
    over(2); expect(opened()).toEqual([false, false, true])
    fireEvent.pointerLeave(screen.getByRole('list')); act(() => { vi.advanceTimersByTime(1000) })
    expect(opened()).toEqual([false, false, true])
    expect(within(screen.getAllByRole('listitem')[2]).getByText('1.200')).toBeInTheDocument()
  })
  it('a finger opens nothing, nor does a mouse where the tiles stand under each other; the keyboard does', () => {
    show()
    over(1, 'touch'); expect(opened()).toEqual([true, false, false])
    act(() => screen.getAllByRole('link')[1].focus()); expect(opened()).toEqual([false, true, false])
    width.mockReturnValue(390)
    over(2); expect(opened()).toEqual([false, true, false])
  })
  it('a click goes to his page — through the view transition where the browser can, the tile named as the page’s opening', () => {
    type Doc = { startViewTransition?: unknown }
    let named = ''
    ;(document as unknown as Doc).startViewTransition = (cb: () => void) => { named = (screen.getAllByRole('link')[1] as HTMLElement).style.getPropertyValue('view-transition-name') || 'x'; void cb(); return { finished: new Promise(() => {}) } }
    try {
      show()
      const link = screen.getAllByRole('link')[1]
      expect(link).toHaveAttribute('href', `/players?player=${encodeURIComponent('乙')}&tab=pitching`)
      fireEvent.click(link, { ctrlKey: true }); expect(screen.getByTestId('where').textContent).toBe('/')
      fireEvent.click(link)
      expect(screen.getByTestId('where').textContent).toBe('/players?player=乙&tab=pitching')
      expect(named).not.toBe('')
      expect(document.documentElement.dataset.from).toBe('tile')
    } finally { delete (document as unknown as Doc).startViewTransition; delete document.documentElement.dataset.from }
  })
  it('a reader without the 球員 pages gets no links', () => {
    show(false)
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect(screen.getAllByRole('img').length).toBeGreaterThanOrEqual(3)
  })
})
