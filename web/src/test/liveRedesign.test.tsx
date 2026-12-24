/**
 * 即時比分, the parts of the 2026-11-28 redesign (after MLB Gameday, CPBL's and NPB's live text) as they stand in the approved art
 * direction of 2026-12-24: the 本打席 strip under the board, the 文字轉播 with half-inning chips, a 安打 filter, every plate
 * appearance's pitches and the ball's path when opened, 得分經過 and 今日投手 beside it, the score bar that stays on top of a phone,
 * and the FINAL board between games.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LivePage } from '../pages/Live'
import { writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, wildPitch, type PAPlan, type RecordState } from '../record/model'
import { useDataStore } from '../store/data'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game } from '../data/types'
import { atBatEl, boardEl, noMotion, readAtBat, readBoard } from './boardRead'

const NAMES = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬']
const GAME: Game = { id: 'G20261128-01', date: '2026-11-28', tournament: '系際盃', opponent: '對手', homeAway: '客', innings: 7, venue: '台大棒球場' }
const start = () => newGame(GAME, NAMES.map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), '壬')
const pitch = (s: RecordState, ps: string[]) => ps.reduce((a, p) => addPitch(a, p), s)
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan) => void) => { s = pitch(s, ps); const plan = defaultPlan(s, result); edit?.(plan); return commitPA(s, plan) }
const show = (s: RecordState, base: Dataset = EMPTY_DATASET) => {
  writeDraft(s)
  useDataStore.setState({ base })
  render(<MemoryRouter><LivePage /></MemoryRouter>)
}
// 1▲: 甲 singles to center, 乙 homers to left (2 runs), 丙 strikes out, 丁 and 戊 fly out; 1▼: their leadoff man flies
// out; 2 balls to the next one
const game = () => {
  let s = start()
  s = pa(s, ['B', 'IP'], '一安', (p) => { p.loc = 8; p.traj = 'L' })
  s = pa(s, ['S', 'IP'], '全壘打', (p) => { p.loc = 7; p.traj = 'F'; p.quality = '強' })
  s = pa(s, ['S', 'S', 'SS'], '三振')
  s = pa(s, ['IP'], '外飛', (p) => { p.loc = 9; p.traj = 'F' })
  s = pa(s, ['IP'], '外飛', (p) => { p.loc = 8; p.traj = 'F' })
  s = pa(s, ['IP'], '外飛', (p) => { p.loc = 7; p.traj = 'F' })
  return pitch(s, ['B', 'B'])
}

let undo = () => {}
afterAll(() => undo())
let observed: Array<(entries: Array<Partial<IntersectionObserverEntry>>) => void> = []
beforeAll(() => {
  undo = noMotion()
  Element.prototype.scrollIntoView ??= () => {}
  // (jsdom has no IntersectionObserver: a stand-in the test can fire)
  class IO { constructor(cb: (e: Array<Partial<IntersectionObserverEntry>>) => void) { observed.push(cb) } observe() {} disconnect() {} unobserve() {} takeRecords() { return [] } }
  vi.stubGlobal('IntersectionObserver', IO)
})
afterEach(() => { writeDraft(null); observed = []; try { localStorage.clear() } catch { /* none */ } })

const feedCard = () => screen.findByRole('region', { name: '文字轉播' })
/** the row of a play, found by its whole sentence (what a screen reader hears) */
const rowOf = (card: HTMLElement, text: RegExp) => within(card).getAllByText(text, { selector: '.sr-only' })[0].closest('li')!

describe('本打席 under the board', () => {
  it('their half: our pitcher with his day, the batter, every pitch with the count after it, who is up next', async () => {
    show(game())
    const strip = await atBatEl()
    await waitFor(() => expect(readAtBat(strip).who).toBe('壬'))
    expect(readBoard()).toMatchObject({ inning: '▼1 局下', count: '0 好 2 壞 1 出局' })
    expect(readAtBat(strip)).toMatchObject({
      figures: [['局數', '0.1'], ['三振', '0'], ['用球數', '3']], batter: '2 棒今天第 1 個打席', next: '3 棒、4 棒',
      marks: ['第 1 球 壞球 1-0', '第 2 球 壞球 2-0'],
    })
  })
})

describe('文字轉播 (D)', () => {
  it('half-inning chips jump to a half; the halves still to come are dashed', async () => {
    show(game())
    const card = await feedCard()
    const nav = within(card).getByRole('navigation', { name: '跳到某一局' })
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['1上', '1下'])
    // 2上 … 7下: twelve halves not reached yet
    expect(nav.querySelectorAll('span[aria-hidden].border-dashed')).toHaveLength(12)
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView')
    // (一局上 starts open as one of the two newest halves: close it, then jump back to it)
    const head = within(within(card).getByRole('region', { name: '一局上 我隊進攻' })).getAllByRole('button')[0]
    fireEvent.click(head)
    expect(head.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(within(nav).getByRole('button', { name: '跳到一局上' }))
    expect(head.getAttribute('aria-expanded')).toBe('true')
    await waitFor(() => expect(spy).toHaveBeenCalled())
    spy.mockRestore()
  })

  it('安打 keeps the hits; a row says who, what, who came home and the score after it in the board\'s short words', async () => {
    show(game())
    const card = await feedCard()
    const hr = rowOf(card, /全壘打，2 分打點/)
    expect(hr.textContent).toContain('乙左外野全壘打'); expect(hr.textContent).toContain('甲、乙回本壘')
    // the batter's place in the order, filled in for a hit
    expect(hr.querySelector('[data-order]')?.textContent).toBe('2')
    expect(hr.querySelector('[data-order]')?.className).toContain('--ours')
    expect(rowOf(card, /三振出局/).querySelector('[data-order]')?.className).not.toContain('--ours')
    fireEvent.click(within(card).getByRole('button', { name: '安打' }))
    await waitFor(() => expect(within(card).queryByText(/揮棒落空，三振出局/)).toBeNull())
    expect(rowOf(card, /一壘安打/)).toBeTruthy()
    expect(rowOf(card, /全壘打/)).toBeTruthy()
    expect(localStorage.getItem('bafin.live.feedFilter')).toBe('hits')
  })

  it('a plate appearance opened: every pitch with the count after it, and where the ball went on the small field', async () => {
    show(game())
    const card = await feedCard()
    const open = (text: RegExp) => { const row = rowOf(card, text); fireEvent.click(within(row).getByRole('button')); return row }
    // (揮空 is the whiff that ended it: 三振 under it, not a count of three strikes)
    const so = open(/三振出局/)
    expect(within(so).getByLabelText('3 球：好球 0-1、好球 0-2、揮棒落空 0-3').textContent).toBe('好球0-1好球0-2揮空三振')
    const hr = open(/全壘打，2 分打點/)
    expect(within(hr).getByRole('img', { name: '擊球，方向 左外野（7），高飛球，強度 強勁' })).toBeTruthy()
    expect(within(hr).getByLabelText('得分後 客 2 比 主 0')).toBeTruthy()
    // the finished half: its score when it ended
    expect(within(card).getByLabelText('一局上結束 客 2 比 主 0')).toBeTruthy()
  })
})

describe('得分經過 and 今日投手 beside the feed', () => {
  it('the scoring play with the score after it; our pitcher on the mound, the opponent pitcher\'s count', async () => {
    show(game())
    const scoring = (await screen.findByText('得分經過', { selector: 'h2' })).closest('section')!
    expect(rowOf(scoring, /乙 擊出左外野高飛球，全壘打/).textContent).toContain('▲1')
    expect(within(scoring).getByLabelText('得分後 客 2 比 主 0')).toBeTruthy()
    const pitchers = screen.getByText('今日投手', { selector: 'h2' }).closest('section')!
    const ours = within(pitchers).getByText('壬').closest('tr')!
    // 0.1 局, 0 失分, 0 三振, 3 球 (the fly out's 1 and the two balls to the batter now)
    expect([...ours.children].map((c) => c.textContent)).toEqual(['壬投球中', '0.1', '0', '0', '3'])
    // theirs, who is not on the mound now: 2 + 2 + 3 + 1 + 1 pitches
    const them = within(pitchers).getByText('對方投手').parentElement!.parentElement!
    expect(them.textContent).toContain('9 球'); expect(them.textContent).not.toContain('投球中')
  })
})

describe('the score bar on top of a phone', () => {
  it('shows once the board has scrolled away, and goes back to it when tapped', async () => {
    show(game())
    await atBatEl()
    expect(screen.queryByRole('button', { name: /回到計分板/ })).toBeNull()
    act(() => { for (const cb of observed) cb([{ isIntersecting: false, boundingClientRect: { top: -300 } as DOMRect }]) })
    const bar = screen.getByRole('button', { name: '比分 1局下，喝FIN就好BA 2 比 對手 0，回到計分板' })
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView')
    fireEvent.click(bar)
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
    act(() => { for (const cb of observed) cb([{ isIntersecting: true, boundingClientRect: { top: 80 } as DOMRect }]) })
    expect(screen.queryByRole('button', { name: /回到計分板/ })).toBeNull()
  })
})

describe('between games: the board keeps the last game', () => {
  it('FINAL, both scores, the line score and the way to the game page', async () => {
    const g: Game = { id: 'G20261122-01', date: '2026-11-22', tournament: '友誼賽', opponent: '工海物治', homeAway: '客', innings: 7, venue: '台大棒球場' }
    const b = (inning: number, batter: string, result: string, run = 0): BattingPA => ({ gameId: g.id, inning, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi: run, code: run ? 'R' : 'I' })
    useDataStore.setState({ base: { ...EMPTY_DATASET, games: [g], batting: [b(1, '甲', '全壘打', 1), b(2, '乙', '外飛')], pitching: [] } })
    writeDraft(null)
    render(<MemoryRouter><LivePage /></MemoryRouter>)
    const box = await screen.findByRole('region', { name: '最近一場 勝 1:0' }), seen = readBoard(box)
    expect(seen).toMatchObject({ inning: '終場', plaque: '勝', scores: ['1', '0'], count: null, batting: 0 })
    // (no row of theirs was recorded: their plates stay empty)
    expect(seen.rows.map((r) => [r.name, r.innings.slice(0, 2).join(), r.r, r.h])).toEqual([['喝FIN就好BA', '1,0', '1', '1'], ['工海物治', ',', '0', '0']])
    // who decided it: no 勝投 on record, so the best batter's day
    expect(seen.said).toBe('甲 1 打數 1 安')
    expect(within(box).getByRole('link', { name: '看這場的成績' }).getAttribute('href')).toBe(`/games?game=${g.id}`)
  })
})

describe('the scoreboard', () => {
  it('the teams face to face with the inning between them, the line score plate by plate, its own fonts, no dot texture', async () => {
    show(game())
    await atBatEl()
    await waitFor(() => expect(readBoard().at).toBe('1bottom'))
    const b = readBoard()
    expect(b).toMatchObject({ scores: ['2', '0'], batting: 1, said: '1 棒 左外野高飛球出局', plaque: null })
    expect(b.rows.map((r) => [r.name, r.innings[0], r.r, r.h, r.e])).toEqual([['喝FIN就好BA', '2', '2', '2', '0'], ['對手', '0', '0', '0', '0']])
    // the figures stay in the board's own face whatever 宋／黑 says; the LED dots stay gone (the user's call, 2026-11-28)
    expect(b.el.querySelector<HTMLElement>('[data-hung] span:not([aria-hidden])')!.style.fontFamily).toBe('var(--font-figure)')
    expect(b.el.innerHTML).not.toMatch(/radial-gradient\((?!closest-side)/)
  })
})

describe('大螢幕', () => {
  it('the board alone with the way out; a wild pitch is the ball it was, and says who moved up', async () => {
    // 1▲: 甲 singles; a wild pitch moves him up, then ball one
    let s = start()
    s = pa(s, ['IP'], '一安', (p) => { p.loc = 8; p.traj = 'L' })
    s = wildPitch(s, 'wp')
    s = pitch(s, ['B'])
    show(s)
    fireEvent.click(await screen.findByRole('button', { name: '大螢幕' }))
    const big = screen.getByRole('dialog', { name: '即時比分大螢幕' })
    await waitFor(() => expect(readBoard(big)).toMatchObject({ count: '0 好 1 壞 0 出局', bases: '壘上 二壘 甲' }))
    fireEvent.click(within(boardEl(big)).getByRole('button', { name: '離開大螢幕' }))
    expect(screen.queryByRole('dialog', { name: '即時比分大螢幕' })).toBeNull()
  })
})
