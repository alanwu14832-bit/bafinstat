/**
 * 即時比分, 2026-12-22: the narrow line score opens on the inning in play and follows it, 球速 only where it is
 * measured, the rest warning for 教練以上, and the one line read aloud when a run scores or the sides change.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LivePage } from '../pages/Live'
import { LineScore, type BoardTeam } from '../components/live/ScoreBoard'
import { boardSize } from '../components/live/boardSize'
import type { BoardSide, BoardState } from '../data/boardPlay'
import { rest } from '../lib/scoreMotion'
import { DRAFT_KEY, writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, setSpeedOn, type PAPlan, type RecordState } from '../record/model'
import { useDataStore } from '../store/data'
import { TEAM } from '../config/team'
import { EMPTY_DATASET, type Dataset, type Game, type PitchingPA } from '../data/types'
import { atBatEl, noMotion, readAtBat } from './boardRead'

const teams: [BoardTeam, BoardTeam] = [{ name: '客隊', mark: () => null }, { name: '主隊', mark: () => null }]
const side: BoardSide = { runs: 0, line: Array(12).fill(0), h: 0, e: 0 }
/** the line score of a game gone to twelve innings, on a phone; no inning: it is over */
const board = (inning?: number) => {
  const b: BoardState = { half: 0, inning: inning ?? 12, innings: 12, sides: [side, side], us: 0, outs: 0, balls: 0, strikes: 0, runners: [], last: { who: '', what: '', back: '' }, ks: [], over: !inning }
  return <LineScore s={boardSize(390)} f={rest(b)} teams={teams} />
}

describe('the narrow line score in extra innings', () => {
  // twelve cells of 18 + 3 px do not fit beside R H E on a phone
  const lay = () => { vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(460); vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390) }
  const strip = (c: HTMLElement) => c.querySelector('[role="table"]') as HTMLElement
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('opens with the inning in play in view, at the start for the first innings, at the end when it is over', () => {
    lay()
    // two innings before the 9th stay in view
    expect(strip(render(board(9)).container).scrollLeft).toBe(6 * 21)
    expect(strip(render(board(2)).container).scrollLeft).toBe(0)
    expect(strip(render(board()).container).scrollLeft).toBe(460)
  })
  it('follows a new inning, and leaves a strip the reader has scrolled alone within the same one', () => {
    lay()
    const into = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const { container, rerender } = render(board(9))
    const el = strip(container)
    el.scrollLeft = 5
    rerender(board(9))
    expect(el.scrollLeft).toBe(5)
    rerender(board(10))
    expect(el.scrollLeft).toBe(7 * 21)
    // the page itself is left where it is
    expect(into).not.toHaveBeenCalled()
  })
  it('R H E and the marks stay while the innings go by', () => {
    const { container } = render(board(9))
    const rows = within(container).getAllByRole('row')
    for (const r of rows) { expect(r.querySelector('[data-pinned]')?.className).toContain('sticky right-0'); expect((r.firstElementChild as HTMLElement).className).toContain('sticky left-0') }
  })
  it('an inning that fits is not scrolled at all', () => {
    expect(strip(render(board(9)).container).scrollLeft).toBe(0)
  })
})

const GAME: Game = { id: 'G20261128-01', date: '2026-11-28', tournament: '系際盃', opponent: '對手', homeAway: '主', innings: 7 }
const start = () => newGame(GAME, ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), '壬')
const pitch = (s: RecordState, ps: string[]) => ps.reduce((a, p) => addPitch(a, p), s)
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan) => void) => { s = pitch(s, ps); const plan = defaultPlan(s, result); edit?.(plan); return commitPA(s, plan) }
const show = (s: RecordState, base: Dataset = EMPTY_DATASET) => { writeDraft(s); useDataStore.setState({ base }); return render(<MemoryRouter><LivePage /></MemoryRouter>) }
const card = atBatEl
/** the recorder's device saved again */
const saved = (s: RecordState) => act(() => { writeDraft(s); window.dispatchEvent(new StorageEvent('storage', { key: DRAFT_KEY })) })

describe('本打席', () => {
  const cloud0 = useDataStore.getState().cloud
  const open0 = TEAM.openPregame
  let undo = () => {}
  beforeAll(() => { undo = noMotion() })
  afterAll(() => undo())
  afterEach(() => { cleanup(); writeDraft(null); useDataStore.setState({ cloud: cloud0 }); TEAM.openPregame = open0 })

  it('球速 (and 未測) only while speeds are taken for the pitcher on the mound', async () => {
    show(pitch(start(), ['B', 'S']))
    expect(within(await card()).queryByText('未測')).toBeNull()
    cleanup()
    show(pitch(setSpeedOn(start(), 'us', true), ['B', 'S']))
    expect(within(await card()).getAllByText('未測')).toHaveLength(2)
  })

  it('near the next rest tier our pitcher has the warning, with the pitches of his other game that day', async () => {
    const tier = TEAM.pitchRest.tiers[0][0]
    const other = { gameId: 'G20261128-09', inning: 1, pitcher: '壬', pitches: Array(tier - 3).fill('S'), result: '三振', run: 0 } as unknown as PitchingPA
    const base = { ...EMPTY_DATASET, games: [{ ...GAME, id: 'G20261128-09' }], pitching: [other] }
    show(pitch(start(), ['B', 'S']))
    expect(within(await card()).queryByText(/多休|上限/)).toBeNull()
    cleanup()
    show(pitch(start(), ['B', 'S']), base)
    expect(within(await card()).getByText(new RegExp(`再投 2 球就要.*今天共 ${tier - 1} 球`))).toBeTruthy()
    // not on the board (大螢幕)
    fireEvent.click(screen.getByRole('button', { name: '大螢幕' }))
    expect(screen.queryByText(/再投 2 球/)).toBeNull()
    cleanup()
    // a 球員 account, where 賽前近況 is not open to everyone
    TEAM.openPregame = false
    useDataStore.setState({ cloud: { ...cloud0, configured: true, authReady: true, user: { id: 'u' } as never, role: 'player' } })
    show(pitch(start(), ['B', 'S']), base)
    expect(within(await card()).queryByText(/再投/)).toBeNull()
  })

  it('reads the score aloud when a run scores or the sides change: not at the start, not on a pitch', async () => {
    let s = pitch(start(), ['B'])
    const { container } = show(s)
    await card()
    const line = () => container.querySelector('[aria-live="polite"]')!.textContent
    expect(line()).toBe('')
    saved(s = pitch(s, ['S']))
    await waitFor(async () => expect(readAtBat(await card()).marks).toHaveLength(2))
    expect(line()).toBe('')
    saved(s = pa(s, ['IP'], '全壘打', (p) => { p.loc = 7; p.traj = 'F' }))
    await waitFor(() => expect(line()).toMatch(/^1局上，對手 1 比 .+ 0$/))
    for (let i = 0; i < 3; i++) s = pa(s, ['IP'], '外飛', (p) => { p.loc = 8; p.traj = 'F' })
    saved(s)
    await waitFor(() => expect(line()).toMatch(/^1局下，對手 1 比 .+ 0$/))
  })
})
