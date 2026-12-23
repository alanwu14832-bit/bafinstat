import { describe, expect, it } from 'vitest'
import { SEED_DATASET } from './seed'
import { pitchingLines } from './stats'
import { strikeoutCards, tookThird } from './strikeouts'

describe('三振牌', () => {
  it('a card is turned round only when the third strike was taken', () => {
    expect(tookThird(['B', 'CS'])).toBe(true)
    expect(tookThird(['F', 'S'])).toBe(true)
    for (const last of ['SS', 'T', 'F']) expect(tookThird(['CS', last])).toBe(false)
    expect(tookThird([])).toBe(false)
    expect(tookThird(undefined)).toBe(false)
  })
  it("as many cards as the pitcher's strikeouts", () => {
    const rows = SEED_DATASET.pitching, cards = strikeoutCards(rows)
    const lines = pitchingLines(rows, SEED_DATASET.games)
    expect(lines.length).toBeGreaterThan(1)
    for (const l of lines) expect(cards.get(l.name)?.length ?? 0).toBe(l.k)
  })
})
