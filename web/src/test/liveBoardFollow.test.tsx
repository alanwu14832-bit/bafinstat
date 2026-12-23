/**
 * 即時比分, 2026-12-22: the narrow line score opens on the inning in play and follows it, 球速 only where it is
 * measured, the rest warning for 教練以上, and the one line read aloud when a run scores or the sides change.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LivePage } from '../pages/Live'
import { OutfieldLineScore, type BoardTeam } from '../components/ui/Scoreboard'
import { DRAFT_KEY, writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, setSpeedOn, type PAPlan, type RecordState } from '../record/model'
import { useDataStore } from '../store/data'
import { TEAM } from '../config/team'
import { EMPTY_DATASET, type Dataset, type Game, type PitchingPA } from '../data/types'

const team = (name: string): BoardTeam => ({ name, line: Array(9).fill(0), r: 0, h: 0 })
const board = (inning?: number) => <OutfieldLineScore top={team('客隊')} bottom={team('主隊')} innings={9} accent="#fff" current={inning ? { inning, half: 'top' } : undefined} />

describe('the narrow line score', () => {
  // a 358 px strip: innings of 44 px from 30 on, R H E pinned from 240 on
  const lay = () => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const strip = this.closest('.scroll-x')
    const i = this.getAttribute('data-inning')
    const right = i ? 30 + 44 * Number(i) - (strip?.scrollLeft ?? 0) : 0
    return { left: this.hasAttribute('data-pinned') ? 240 : 0, right } as DOMRect
  })
  const strip = (c: HTMLElement) => c.querySelector('.scroll-x') as HTMLElement
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('opens with the inning in play in view, at the start for the first innings, at the end when it is over', () => {
    lay()
    // the 6th ends at 294: 54 past R, and the fade's 24
    expect(strip(render(board(6)).container).scrollLeft).toBe(78)
    expect(strip(render(board(3)).container).scrollLeft).toBe(0)
    expect(strip(render(board()).container).scrollLeft).toBe(30 + 44 * 9 - 240)
  })
  it('follows a new inning, and leaves a strip the reader has scrolled alone within the same one', () => {
    lay()
    const into = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const { container, rerender } = render(board(6))
    const el = strip(container)
    el.scrollTo = vi.fn()
    fireEvent.pointerDown(el); el.scrollLeft = 5
    rerender(board(6))
    expect(el.scrollLeft).toBe(5)
    expect(el.scrollTo).not.toHaveBeenCalled()
    rerender(board(7))
    expect(el.scrollTo).toHaveBeenCalledWith({ left: 122, behavior: 'smooth' })
    expect(into).not.toHaveBeenCalled()
  })
  it('without motion it jumps', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: q.includes('reduced-motion'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
    lay()
    const { container, rerender } = render(board(6))
    rerender(board(7))
    expect(strip(container).scrollLeft).toBe(122)
  })
})

const GAME: Game = { id: 'G20261128-01', date: '2026-11-28', tournament: '系際盃', opponent: '對手', homeAway: '主', innings: 7 }
const start = () => newGame(GAME, ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), '壬')
const pitch = (s: RecordState, ps: string[]) => ps.reduce((a, p) => addPitch(a, p), s)
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan) => void) => { s = pitch(s, ps); const plan = defaultPlan(s, result); edit?.(plan); return commitPA(s, plan) }
const show = (s: RecordState, base: Dataset = EMPTY_DATASET) => { writeDraft(s); useDataStore.setState({ base }); return render(<MemoryRouter><LivePage /></MemoryRouter>) }
const card = async () => (await screen.findByText('本打席', { selector: 'h2' })).closest('section')!
/** the recorder's device saved again */
const saved = (s: RecordState) => act(() => { writeDraft(s); window.dispatchEvent(new StorageEvent('storage', { key: DRAFT_KEY })) })

describe('本打席', () => {
  const cloud0 = useDataStore.getState().cloud
  const open0 = TEAM.openPregame
  afterEach(() => { cleanup(); writeDraft(null); useDataStore.setState({ cloud: cloud0 }); TEAM.openPregame = open0 })

  it('球速 (and 未測) only while speeds are taken for the pitcher on the mound', async () => {
    show(pitch(start(), ['B', 'S']))
    expect(within(await card()).queryByText('球速')).toBeNull()
    expect(within(await card()).queryByText('未測')).toBeNull()
    cleanup()
    show(pitch(setSpeedOn(start(), 'us', true), ['B', 'S']))
    expect(within(await card()).getByText('球速')).toBeTruthy()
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
    await waitFor(() => expect(within(screen.getByRole('table', { name: '本打席 2 球' })).getAllByRole('row')).toHaveLength(3))
    expect(line()).toBe('')
    saved(s = pa(s, ['IP'], '全壘打', (p) => { p.loc = 7; p.traj = 'F' }))
    await waitFor(() => expect(line()).toMatch(/^1局上，對手 1 比 .+ 0$/))
    for (let i = 0; i < 3; i++) s = pa(s, ['IP'], '外飛', (p) => { p.loc = 8; p.traj = 'F' })
    saved(s)
    await waitFor(() => expect(line()).toMatch(/^1局下，對手 1 比 .+ 0$/))
  })
})
