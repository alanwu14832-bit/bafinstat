import { describe, expect, it } from 'vitest'
import { boxHeight } from './boxHeight'

const rows = (n: number, h = 34) => Array.from({ length: n }, () => h)

describe('the box a long table scrolls in', () => {
  it('shows the whole table when it needs only a little more room', () => {
    expect(boxHeight(520, 36, 34, rows(13))).toBeUndefined()      // 512
    expect(boxHeight(520, 36, 34, rows(17))).toBeUndefined()      // 648, a quarter more than asked at the most
  })
  it('else ends in the middle of a row', () => {
    const h = boxHeight(520, 36, 34, rows(30))!
    expect(h).toBeLessThanOrEqual(520)
    expect((h - 70) % 34).toBe(17)
    expect(h).toBe(70 + 12 * 34 + 17)                             // 495: one more half row would be over
  })
  it('also when the rows are not of one height, and with nothing measured', () => {
    expect(boxHeight(100, 20, 20, [46, 34, 46, 34, 46])).toBe(63)    // the first one's middle; the second one's is at 103
    expect(boxHeight(520, 0, 0, rows(40, 0))).toBeUndefined()
  })
})
