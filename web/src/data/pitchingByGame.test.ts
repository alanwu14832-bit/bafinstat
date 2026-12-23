/** A pitcher's games add up to his line (2026-12-22): 逐場投球 and 球員快看 used to count his own rows only, and an out made
 *  on the bases, or a change in the middle of a count, went missing or to the wrong man. */
import { describe, expect, it } from 'vitest'
import { playGame } from '../test/simGame'
import { SEED_DATASET } from './seed'
import { addPitchingLines, pitchingByGame, pitchingLines, type PitchingLine } from './stats'
import type { PitchingPA } from './types'

const KEYS = ['outs', 'bf', 'ab', 'pc', 'strikes', 'h', 'r', 'er', 'bb', 'ibb', 'hbp', 'k', 'wp', 'pk', 'cs', 'sba', 'era', 'whip', 'g', 'gs', 'strikePct'] as const
const pick = (l: PitchingLine) => Object.fromEntries(KEYS.map((k) => [k, typeof l[k] === 'number' ? Number((l[k] as number).toFixed(9)) : l[k]]))

function addsUp(pas: PitchingPA[]) {
  const by = pitchingByGame(pas)
  for (const whole of pitchingLines(pas, [])) {
    const parts = [...by.values()].flatMap((m) => m.get(whole.name) ?? [])
    expect(pick(addPitchingLines(parts)), whole.name).toEqual(pick(whole))
  }
  return by
}

describe('pitchingByGame', () => {
  it('adds up to the season line on the built-in games', () => { addsUp(SEED_DATASET.pitching) })

  it('adds up over 24 random games', () => {
    addsUp(Array.from({ length: 24 }, (_, i) => playGame(i + 1)).flatMap((g, i) => g.pitching.map((p) => ({ ...p, gameId: `G${i}` }))))
  })

  it('an out on the bases is the man on the mound\'s, not the one who let the runner on', () => {
    const row = (seq: number, pitcher: string, x: Partial<PitchingPA>) => ({ gameId: 'G', seq, inning: 1, pitcher, pitches: ['IP'], wp: 0, sba: 0, cs: 0, pk: 0, ...x }) as PitchingPA
    // 甲 gives up a single and leaves; the runner is caught stealing while 乙 pitches to the next batter
    const pas = [
      row(1, '甲', { result: '一安', outsBefore: 0, code: 'I' }),
      row(2, '乙', { result: '三振', pitches: ['CS', 'CS', 'CS'], outsBefore: 1, code: 'II', cs: 1, events: [{ kind: 'cs', from: 1, to: 'out', at: 1 }] as PitchingPA['events'] }),
      row(3, '乙', { result: '內滾', outsBefore: 2, code: 'III' }),
    ]
    const outs = (name: string) => pitchingByGame(pas).get('G')!.get(name)!.outs
    expect([outs('甲'), outs('乙')]).toEqual([0, 3])
    // what his own rows alone say (the old 逐場投球)
    expect(pitchingLines(pas.filter((p) => p.pitcher === '甲'), [])[0].outs).toBe(1)
    addsUp(pas)
  })
})
