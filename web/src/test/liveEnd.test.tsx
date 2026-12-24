/**
 * 即時比分 at the edges (2026-12-24, found by the review of the new board): a game won in the middle of a half, one put off to another day,
 * another game taking the list over in the middle of a play, 大螢幕 on a low screen, 大螢幕 while the list goes on to the next game.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LivePage } from '../pages/Live'
import { DRAFT_KEY, writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, type PAPlan, type RecordState } from '../record/model'
import { useDataStore } from '../store/data'
import { EMPTY_DATASET, type Game } from '../data/types'
import { atBatEl, boardEl, noMotion, readAtBat, readBoard } from './boardRead'

const GAME: Game = { id: 'G20261128-01', date: '2026-11-28', tournament: '系際盃', opponent: '對手', homeAway: '主', innings: 7 }
const start = (names = '甲乙丙丁戊己庚辛壬', g = GAME) => newGame(g, [...names].map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), [...names][8])
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan) => void) => { s = ps.reduce((a, p) => addPitch(a, p), s); const plan = defaultPlan(s, result); edit?.(plan); return commitPA(s, plan) }
/** the bottom of the last inning, nobody has scored: any run wins it */
const last = (outs: number): RecordState => ({ ...start(), inning: 7, half: 'bottom', outs })
const show = (s: RecordState) => { writeDraft(s); useDataStore.setState({ base: EMPTY_DATASET }); return render(<MemoryRouter><LivePage /></MemoryRouter>) }
let n = 0
/** the recorder's device saved again */
const saved = async (s: RecordState | null) => {
  act(() => { writeDraft(s && { ...s, updatedAt: new Date(Date.now() + ++n).toISOString() }); window.dispatchEvent(new StorageEvent('storage', { key: DRAFT_KEY })) })
  await act(() => new Promise((r) => setTimeout(r, 30)))
}
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))

let undo = () => {}
/** what stands on the board, not how it gets there */
const still = () => { undo = noMotion() }
beforeAll(() => { Element.prototype.scrollIntoView ??= () => {} })
afterEach(() => { cleanup(); undo(); undo = () => {}; writeDraft(null); vi.restoreAllMocks() })

describe('won in the middle of a half', () => {
  it('on an error: 終場 on the board, and nobody at bat, nobody on the mound under it', async () => {
    still()
    let s = pa(last(1), ['IP'], '三安')
    s = pa(s, ['IP'], '失誤', (p) => { for (const k of Object.keys(p.runners)) p.runners[Number(k)] = 'home' })
    show(s)
    const strip = await atBatEl()
    await waitFor(() => expect(readBoard()).toMatchObject({ scores: ['0', '1'], inning: '終場', batting: 0 }))
    expect(strip).toHaveTextContent('比賽結束，等待紀錄員確認')
    expect(document.body).not.toHaveTextContent('投球中')
  })
})

describe('保留比賽', () => {
  it('stays on the board as it stood, with nobody at bat and nobody on the mound', async () => {
    still()
    const s = pa(start(), ['S', 'S', 'SS'], '三振')
    show({ ...s, suspended: '2026-11-28' })
    await screen.findByText('保留中')
    expect(readBoard()).toMatchObject({ batting: 0, count: '0 好 0 壞 1 出局' })
    expect(document.body).not.toHaveTextContent('投球中')
    // the day it goes on
    await saved(s)
    expect(readBoard().batting).toBe(1); expect(document.body).toHaveTextContent('投球中')
  })
})

describe('another game takes the list over', () => {
  const other = () => pa(start('子丑寅卯辰巳午未申', { ...GAME, id: 'G20261128-02', opponent: '別隊', homeAway: '客' }), ['IP'], '全壘打')
  it('in the middle of a play: its own board at once, none of the old game on it', async () => {
    const s = pa({ ...start(), half: 'bottom' }, ['IP'], '一安')
    show({ ...start(), half: 'bottom' })
    await atBatEl()
    await saved(s); await wait(150)
    expect(readAtBat(await atBatEl()).who).toBe('甲')
    await saved(other())
    const b = readBoard()
    expect(b.rows.map((r) => r.name)).toContain('別隊'); expect(b.scores).toEqual(['1', '0'])
    expect(readAtBat(await atBatEl()).who).toBe('丑')
  })
  it('in 大螢幕: it stays open, and closes once nothing is being played', async () => {
    still()
    show({ ...start(), half: 'bottom' })
    fireEvent.click(await screen.findByRole('button', { name: '大螢幕' }))
    const wall = () => screen.queryByRole('dialog', { name: '即時比分大螢幕' })
    expect(wall()).not.toBeNull()
    await saved(other())
    expect(within(wall()!).getByRole('button', { name: '離開大螢幕' })).toBeInTheDocument()
    expect(readBoard(wall()!).rows.map((r) => r.name)).toContain('別隊')
    await saved(null)
    expect(wall()).toBeNull()
    // (and the next game opens as the page it is)
    await saved(other())
    expect(wall()).toBeNull()
  })
})

describe('大螢幕 on a low screen', () => {
  it('goes by the screen\'s height, not by its own box, which its answer changes', async () => {
    still()
    // a 1280 × 720 projector; the board's own box is as high as what is drawn in it
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1280)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return this.hasAttribute('data-board-wall') ? 720 : 1118 })
    show(pa(start(), ['S', 'S', 'SS'], '三振'))
    fireEvent.click(await screen.findByRole('button', { name: '大螢幕' }))
    const wall = screen.getByRole('dialog', { name: '即時比分大螢幕' })
    // one screen: 72 px of the 1600 × 900 drawing at 0.8, and no strip under the board
    await waitFor(() => expect(wall.style.getPropertyValue('--wall-in')).toBe('58px'))
    expect(boardEl(wall)).toBeInTheDocument()
    expect(within(wall).queryByRole('region', { name: '本打席' })).toBeNull()
  })
})
