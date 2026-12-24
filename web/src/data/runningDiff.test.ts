/** 2026-12-24, 累計得失分差 (data/runningDiff): the sum game by game, a new start each season, and which points say their figure. */
import { describe, expect, it } from 'vitest'
import { across, halfOf, leans, namedSeasons, nameWidth, runningDiff, saidPoints, type DiffGame } from './runningDiff'
import { signed } from '../lib/fmt'

const g = (id: string, date: string, us: number, opp: number): DiffGame => ({ id, date, opponent: '資管', us, opp })
/** `n` games of one season, a day apart; `step` says each margin */
const season = (n: number, step: (i: number) => number, year = 2026): DiffGame[] => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.UTC(year, 1, 1 + i * 2)).toISOString().slice(0, 10), m = step(i)
  return g(`${year}-${i}`, d, Math.max(m, 0), Math.max(-m, 0))
})
const say = (games: DiffGame[]) => { const pts = runningDiff(games), texts = pts.map((p) => signed(p.v, 0)), lean = leans(pts, texts); return { pts, texts, lean, said: saidPoints(pts, texts, lean) } }
const WIDTH = 326 // the plot on a phone

describe('the running sum', () => {
  it('adds each margin to the last: a win up, a loss down, a tie level', () => {
    const pts = runningDiff([g('a', '2026-09-27', 13, 3), g('b', '2026-09-28', 2, 7), g('c', '2026-11-22', 3, 3)])
    expect(pts.map((p) => p.v)).toEqual([10, 5, 5])
    expect(pts.map((p) => p.season)).toEqual(['', '', ''])
    expect([pts[0].first, pts[2].last]).toEqual([true, true])
    expect(runningDiff([])).toEqual([])
  })
  it('across seasons it starts again from 0 with each, and says its name', () => {
    const pts = runningDiff([g('a', '2025-10-01', 5, 1), g('b', '2025-11-01', 0, 6), g('c', '2026-03-01', 2, 1), g('d', '2026-04-01', 4, 0)])
    expect(pts.map((p) => p.v)).toEqual([4, -2, 1, 5])
    expect(pts.map((p) => p.first)).toEqual([true, false, true, false])
    expect(pts.map((p) => p.last)).toEqual([false, true, false, true])
    expect(pts.map((p) => p.season)).toEqual(['2025 年', '', '2026 年', ''])
  })
})

describe('the figures on the line', () => {
  it('seven games: every one says its figure, as drawn', () => {
    const { said, texts } = say([13 - 3, 9 - 4, 5 - 4, 12 - 11, 22, 0, 10 - 4].map((m, i) => g(String(i), `2026-1${i < 3 ? 0 : 1}-${String(10 + i).padStart(2, '0')}`, Math.max(m, 0), 0)))
    expect(texts).toEqual(['+10', '+15', '+16', '+17', '+39', '+39', '+45'])
    expect(said.size).toBe(7)
  })
  it('with more games they thin out: the last always, and no two of them (nor their dates) on each other', () => {
    for (const step of [() => 4, () => -3, (i: number) => [7, -9, 2, -1, 0, 12][i % 6], (i: number) => (i % 9 === 0 ? 25 : -2)]) for (let n = 2; n <= 90; n++) {
      const { said, texts, lean } = say(season(n, step))
      expect(said.has(n - 1)).toBe(true)
      const box = (i: number) => {
        const half = halfOf(texts[i], i === n - 1), room = Math.max(17, half), x = Math.max(room, Math.min(across(i, n) * WIDTH, WIDTH - room))
        return [Math.min(x - 17, x + lean[i] - half), Math.max(x + 17, x + lean[i] + half)]
      }
      const at = [...said].sort((a, b) => a - b)
      at.slice(1).forEach((i, k) => expect(box(at[k])[1], `${n} games: ${at[k]} and ${i}`).toBeLessThan(box(i)[0]))
    }
  })
  it('across seasons only where each ended says one', () => {
    const { pts, said, lean, texts } = say([...season(15, () => 3, 2024), ...season(15, () => -2, 2025), ...season(15, () => 4, 2026)])
    expect([...said].sort((a, b) => a - b)).toEqual([14, 29, 44])
    // it stands left of its point: the next season's divider is right behind it
    expect(lean[14]).toBe(-halfOf(texts[14]))
    expect(lean[44]).toBe(0)
    // a season of one game has no room beside the one before it: the newest speaks
    const two = say([...season(30, () => 1, 2025), ...season(1, () => 5, 2026)])
    expect([...two.said]).toEqual([30])
    expect(two.pts[30].v).toBe(5)
    expect(pts[15].v).toBe(-2)
  })
})

describe('the seasons’ names', () => {
  it('the newest is always named, at the card’s edge when it has just begun; an older one only where it has room', () => {
    const three = runningDiff([...season(15, () => 1, 2024), ...season(15, () => 1, 2025), ...season(15, () => 1, 2026)])
    expect([...namedSeasons(three)].sort((a, b) => a - b)).toEqual([0, 15, 30])
    const begun = runningDiff([...season(30, () => 1, 2025), ...season(1, () => 1, 2026)])
    expect(namedSeasons(begun).has(30)).toBe(true)
    // eight seasons of a few games each: they thin out, no two names on each other
    const many = runningDiff([2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].flatMap((y) => season(4, () => 1, y))), named = [...namedSeasons(many)].sort((a, b) => a - b)
    expect(named.at(-1)).toBe(28)
    expect(named.length).toBeLessThan(8)
    const from = (i: number) => Math.min(across(i - 0.5, many.length) * WIDTH + 6, WIDTH - nameWidth(many[i].season))
    named.slice(1).forEach((i, k) => expect(from(named[k]) + nameWidth(many[named[k]].season)).toBeLessThanOrEqual(from(i)))
    expect(namedSeasons(runningDiff(season(5, () => 1))).size).toBe(0)
  })
})
