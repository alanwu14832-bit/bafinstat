/** 本打席 (data/atBat): the man at the plate in words and figures, his pitches with what the runners did between them, and the strip
 *  staying on the man whose play the board is showing. */
import { describe, expect, it } from 'vitest'
import { atBatOf, marksOf, stateAt, theirPitcher, todayText } from './atBat'
import { liveContext } from './liveFacts'
import { addPitch, commitPA, defaultPlan, newGame, setSpeedOn, wildPitch, type PAPlan, type RecordState } from '../record/model'
import { DEFAULT_PARAMS, EMPTY_DATASET, type BattingPA, type Dataset, type Game } from './types'

const NAMES = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬']
const GAME: Game = { id: 'G20261224-01', date: '2026-12-24', tournament: '系際盃', opponent: '對手', homeAway: '客', innings: 7 }
const start = (g: Partial<Game> = {}) => newGame({ ...GAME, ...g }, NAMES.map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), '壬')
const pitch = (s: RecordState, ps: string[]) => ps.reduce((a, p) => addPitch(a, p), s)
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan) => void) => { s = pitch(s, ps); const plan = defaultPlan(s, result); edit?.(plan); return commitPA(s, plan) }
const row = (batter: string, result: string, x: Partial<BattingPA> = {}): BattingPA => ({ gameId: 'G0', inning: 1, batter, order: 1, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...x })
const ctxOf = (s: RecordState, ds: Dataset = EMPTY_DATASET) => liveContext(ds, s.game, DEFAULT_PARAMS)

describe('our batter', () => {
  const s0 = pa(start(), ['B', 'IP'], '一安', (p) => { p.loc = 8; p.traj = 'L' })
  const before: Dataset = { ...EMPTY_DATASET, games: [{ ...GAME, id: 'G0', date: '2026-12-01' }], batting: [row('乙', '全壘打', { rbi: 2, run: 1 }), row('乙', '三振'), row('乙', '保送'), row('乙', '內滾')] }
  it('his season so far, today counted in, the pitcher he faces and who is next', () => {
    const s = pitch(s0, ['S', 'F'])
    const a = atBatOf(s, ctxOf(s, before))
    expect(a).toMatchObject({ side: 'us', name: '乙', pitching: false, role: '2 棒 DH', today: '今天第 1 個打席', results: [], bases: '一壘 甲' })
    // 1 for 3 before today
    expect(a.figures).toEqual([{ value: '.333', label: '打擊率' }, { value: '1', label: '全壘打' }, { value: '2', label: '打點' }])
    expect(a.other).toEqual({ label: '投手', who: '對方投手', facts: '4 球', fastest: null })
    expect(a.next.map((b) => b.name)).toEqual(['丙', '丁'])
    expect(a.marks.map((m) => [m.word, m.foot, m.tone])).toEqual([['好球', '0-1', 'strike'], ['界外', '0-2', 'strike']])
  })
  it('the season\'s first plate appearance says so, with no figures of nothing', () => {
    const a = atBatOf(s0, ctxOf(s0))
    expect(a.figures).toEqual([]); expect(a.first).toBe('本季第 1 個打席')
  })
  it('only walks so far: 上壘率 stands where 打擊率 has nothing to divide by', () => {
    const ds = { ...before, batting: [row('乙', '保送'), row('乙', '觸身')] }
    expect(atBatOf(s0, ctxOf(s0, ds)).figures[0]).toEqual({ value: '1.000', label: '上壘率' })
  })
})

describe('today in words', () => {
  it('hits in at bats, then what does not count as one', () => {
    expect(todayText([])).toBe('今天第 1 個打席')
    expect(todayText([row('甲', '一安'), row('甲', '三振')])).toBe('今天 2 打數 1 安')
    expect(todayText([row('甲', '保送'), row('甲', '故四')])).toBe('今天 2 次保送')
    expect(todayText([row('甲', '內滾'), row('甲', '保送'), row('甲', '觸身'), row('甲', '犧飛')])).toBe('今天 1 打數 0 安 1 保送 1 觸身 1 犧牲打')
    expect(todayText([row('甲', '觸身')])).toBe('今天 1 觸身')
    expect(todayText([row('甲', '妨礙')])).toBe('今天 1 個打席')
  })
})

describe('while they bat: our pitcher', () => {
  // three outs, then their first two
  let s = start()
  for (let i = 0; i < 3; i++) s = pa(s, ['S', 'S', 'SS'], '三振')
  s = pa(s, ['S', 'S', 'CS'], '三振')
  it('his day in three figures, the batter by his place in the order', () => {
    const a = atBatOf(pitch(s, ['B']), ctxOf(s))
    expect(a).toMatchObject({ side: 'opp', name: '壬', pitching: true, role: '投手', today: '今天先發', results: [] })
    expect(a.figures).toEqual([{ value: '0.1', label: '局數' }, { value: '1', label: '三振' }, { value: '4', label: '用球數' }])
    expect(a.other).toMatchObject({ label: '打者', who: '2 棒', facts: '今天第 1 個打席' })
  })
  it('one who came in later is the second pitcher of the day', () => {
    const t = { ...s, pitcher: '辛' }
    expect(atBatOf(t, ctxOf(t))).toMatchObject({ name: '辛', today: '今天第 2 任投手', figures: [{ value: '0.0' }, { value: '0' }, { value: '0' }] })
  })
  it('his fastest today, and the pitches nobody measured say so', () => {
    const t = pitch(setSpeedOn(s, 'us', true), ['B', 'S'])
    const a = atBatOf({ ...t, speeds: [128, null] }, ctxOf(t))
    expect([a.speeds, a.fastest]).toEqual([true, 128])
    expect(a.marks.map((m) => m.kmh)).toEqual([128, undefined])
    expect(a.marks[0].title).toBe('第 1 球 壞球 1-0，128 公里')
  })
  it('their pitcher by name and hand once they are known', () => {
    expect(theirPitcher(s)).toBe('對方投手')
    expect(theirPitcher({ ...s, oppPitcher: { name: '陳某', hand: 'L' } } as RecordState)).toBe('陳某 左投')
  })
})

describe('the pitches with the runner plays between them', () => {
  it('a wild pitch stands after its pitch, with where the runner got to', () => {
    let s = pa(start(), ['IP'], '二安', (p) => { p.loc = 7; p.traj = 'L' })
    s = pitch(s, ['S']); s = wildPitch(s, 'wp'); s = pitch(s, ['B'])
    const m = atBatOf(s, ctxOf(s)).marks
    const i = m.findIndex((x) => x.word === '暴投')
    expect(i).toBeGreaterThan(0)
    expect(m[i]).toMatchObject({ foot: '上三壘', tone: 'play' })
    // the pitches keep their own numbers round it
    expect(m.filter((x) => x.key.startsWith('p')).map((x) => x.foot)).toEqual(s.pitches.map((_, k) => m.filter((x) => x.key.startsWith('p'))[k].foot))
    expect(new Set(m.map((x) => x.key)).size).toBe(m.length)
  })
  it('how it ended stands under the last pitch; a walk\'s last ball is not said twice', () => {
    expect(marksOf(['S', 'S', 'SS'], undefined, [], [], '三振').at(-1)).toMatchObject({ word: '揮空', foot: '三振', end: true, title: '第 3 球 揮棒落空，三振' })
    expect(marksOf(['HP'], undefined, [], [], '觸身球').at(-1)).toMatchObject({ word: '觸身球', foot: '上一壘', end: true })
    // written down without its pitches
    expect(marksOf([], undefined, [], [], '安打')).toEqual([{ key: 'end', tone: 'play', word: '打席結束', foot: '安打', end: true, title: '安打' }])
  })
})

describe('the board is still showing his play', () => {
  it('the strip goes back to the state as that plate appearance ended', () => {
    let s = pa(start(), ['B', 'IP'], '一安', (p) => { p.loc = 8; p.traj = 'L' })
    s = pa(s, ['S', 'IP'], '全壘打', (p) => { p.loc = 7; p.traj = 'F' })
    const then = stateAt(s, 'us:1')!
    // his own row is not in his line yet, his pitches are
    const a = atBatOf(then, ctxOf(then), { end: '全壘打' })
    expect(a).toMatchObject({ name: '乙', today: '今天第 1 個打席', first: '本季第 1 個打席' })
    expect(a.marks.map((m) => m.foot)).toEqual(['0-1', '全壘打'])
    expect(atBatOf(s, ctxOf(s)).name).toBe('丙')
  })
  it('a row that is not there any more (undone meanwhile) is nobody', () => {
    const s = start()
    expect(stateAt(s, 'us:4')).toBeNull(); expect(stateAt(s, 'opp:0')).toBeNull(); expect(stateAt(s, 'us:x')).toBeNull()
  })
})
