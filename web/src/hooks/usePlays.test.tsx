/** 即時比分 plays what has just happened, one play after the other, and only then goes on (hooks/usePlays). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useFrame, useMoment, usePlays } from './usePlays'
import { viewOf, type BoardView } from '../data/boardPlay'
import { buildFeed, liveSourceOf } from '../data/broadcast'
import { STILL_LIT } from '../lib/scoreMotion'
import { addPitch, commitPA, defaultPlan, newGame, type PAPlan, type RecordState } from '../record/model'
import type { Game } from '../data/types'

const NAMES = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬']
const GAME: Game = { id: 'G20261224-01', date: '2026-12-24', tournament: '系際盃', opponent: '對手', homeAway: '客', innings: 7 }
const start = () => newGame(GAME, NAMES.map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), '壬')
const pitch = (s: RecordState, ps: string[]) => ps.reduce((a, p) => addPitch(a, p), s)
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan) => void) => { s = pitch(s, ps); const plan = defaultPlan(s, result); edit?.(plan); return commitPA(s, plan) }
const view = (s: RecordState): BoardView => viewOf(s, buildFeed({ homeAway: '客', opponent: '對手', batting: s.batting, pitching: s.pitching, live: liveSourceOf(s) }), { num: () => undefined, regulation: 7 })

// 甲 singles, 乙 homers, then 丙 丁 戊 are out
const s0 = start(), s1 = pa(s0, ['IP'], '一安', (p) => { p.loc = 8; p.traj = 'L' }), s2 = pa(s1, ['IP'], '全壘打', (p) => { p.loc = 7; p.traj = 'F' })
const s3 = pa(s2, ['IP'], '外飛', (p) => { p.loc = 9; p.traj = 'F' }), s4 = pa(s3, ['IP'], '外飛', (p) => { p.loc = 9; p.traj = 'F' })
const score = (v: BoardView) => v.board.sides[0].runs
const setHidden = (on: boolean) => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') })

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] }) })
afterEach(() => { cleanup(); vi.useRealTimers(); setHidden(false) })

/** the hook the way the page uses it: the board asks for its frame while a play is on */
const mount = (v: BoardView, still = false, away = false) => renderHook((p: { v: BoardView; still: boolean; away: boolean }) => { const plays = usePlays(p.v, p.still, p.away); return { ...plays, frame: useFrame(plays, false), card: useMoment(plays.playing, plays.playing?.plan.card ?? null) } }, { initialProps: { v, still, away } })

describe('a play that has just been recorded', () => {
  it('the page stays where it was while it is shown, then goes on', () => {
    const v1 = view(s1), v2 = view(s2), h = mount(v1)
    expect(h.result.current.playing).toBeNull()
    h.rerender({ v: v2, still: false, away: false })
    const on = h.result.current.playing!
    expect(on.scene).toMatchObject({ hr: true }); expect(score(h.result.current.shown)).toBe(0)
    // the runs go up on the board as the runners touch the plate, before the page's own list says so
    act(() => { vi.advanceTimersByTime(on.plan.end - 40) })
    expect(h.result.current.frame.score[0].now).toBe('2'); expect(score(h.result.current.shown)).toBe(0)
    act(() => { vi.advanceTimersByTime(80) })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown).toBe(v2); expect(h.result.current.frame.score[0].now).toBe('2')
  })
  it('the photo card rises at its moment, not before', () => {
    const h = mount(view(s1)); h.rerender({ v: view(s2), still: false, away: false })
    const at = h.result.current.playing!.plan.card!
    expect(at).toBeGreaterThan(0)
    act(() => { vi.advanceTimersByTime(at - 30) }); expect(h.result.current.card).toBe(false)
    act(() => { vi.advanceTimersByTime(60) }); expect(h.result.current.card).toBe(true)
  })
  it('two plays in one save are shown one after the other', () => {
    const h = mount(view(s1)); h.rerender({ v: view(s3), still: false, away: false })
    const first = h.result.current.playing!
    act(() => { vi.advanceTimersByTime(first.plan.end + 40) })
    const second = h.result.current.playing!
    expect(second).not.toBe(first); expect(second.scene.key).not.toBe(first.scene.key)
    act(() => { vi.advanceTimersByTime(second.plan.end + 40) })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown.s).toBe(s3)
  })
  it('a browser that hands out no frames still gets to the end', () => {
    vi.stubGlobal('requestAnimationFrame', () => 0)
    const h = mount(view(s1)); h.rerender({ v: view(s2), still: false, away: false })
    act(() => { vi.advanceTimersByTime(h.result.current.playing!.plan.end + 1600) })
    expect(h.result.current.playing).toBeNull(); expect(score(h.result.current.shown)).toBe(2)
    vi.unstubAllGlobals()
  })
})

describe('減少動態 turned on in the middle of a play', () => {
  it('shows how it ended at once, and none of the ones waiting', () => {
    const h = mount(view(s1)), v = view(s3)
    h.rerender({ v, still: false, away: false })
    act(() => { vi.advanceTimersByTime(200) }); expect(h.result.current.playing).not.toBeNull()
    h.rerender({ v, still: true, away: false })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown).toBe(v)
  })
})

describe('nothing is played', () => {
  it('for another pitch: it is on the board at once', () => {
    const h = mount(view(s1)), v = view(pitch(s1, ['B']))
    h.rerender({ v, still: false, away: false })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown).toBe(v)
  })
  it('when a play is taken back', () => {
    const h = mount(view(s2)), v = view(s1)
    h.rerender({ v, still: false, away: false })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown).toBe(v)
  })
  it('for more than three at once (a phone that was asleep)', () => {
    const h = mount(view(s0)), v = view(s4)
    h.rerender({ v, still: false, away: false })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown).toBe(v)
  })
  it('in a tab in the background, and the one that was on ends when the tab is left', () => {
    const h = mount(view(s1)); h.rerender({ v: view(s2), still: false, away: false })
    expect(h.result.current.playing).not.toBeNull()
    act(() => { setHidden(true); document.dispatchEvent(new Event('visibilitychange')) })
    expect(h.result.current.playing).toBeNull(); expect(score(h.result.current.shown)).toBe(2)
    h.rerender({ v: view(s3), still: false, away: false })
    expect(h.result.current.playing).toBeNull(); expect(h.result.current.shown.s).toBe(s3)
  })
  it('once the board has scrolled away', () => {
    const v2 = view(s2), h = mount(view(s1)); h.rerender({ v: v2, still: false, away: false })
    h.rerender({ v: v2, still: false, away: true })
    expect(h.result.current.playing).toBeNull(); expect(score(h.result.current.shown)).toBe(2)
  })
  it('with reduced motion: the result at once, the new score in the light colour for three seconds', () => {
    const h = mount(view(s1), true); h.rerender({ v: view(s2), still: true, away: false })
    expect(h.result.current.playing).toBeNull()
    expect([h.result.current.lit, h.result.current.frame.score[0].now, h.result.current.frame.score[0].lit]).toEqual([0, '2', 1])
    act(() => { vi.advanceTimersByTime(STILL_LIT + 10) })
    expect([h.result.current.lit, h.result.current.frame.score[0].lit]).toEqual([null, 0])
  })
})
