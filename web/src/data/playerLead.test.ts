/**
 * What the 球員 page's opening says of a player (2026-12-24): one figure for the tab, five more, and who he is.
 */
import { describe, expect, it } from 'vitest'
import { battingLead, careerLead, pitchingLead, playerSub, type PlayerLeadData } from './playerLead'
import type { BattingLine, PitchingLine } from './stats'

const bat = { g: 6, pa: 13, h: 6, hr: 2, r: 10, rbi: 6, avg: 0.5, obp: 7 / 13, slg: 13 / 12, ops: 7 / 13 + 13 / 12 } as BattingLine
const pit = { g: 2, ipDisplay: '4.0', k: 6, bb: 1, era: 1.75, whip: 0.75, w: 1, l: 0, sv: 0 } as PitchingLine
const said = (d: PlayerLeadData) => [d.figure && `${d.figure.label} ${d.figure.value}｜${d.figure.note}`, ...d.facts.map((f) => `${f.label} ${f.value}`)]

describe('球員頁的開場', () => {
  it('打擊: OPS, and the five behind it', () => {
    expect(said(battingLead(bat))).toEqual(['OPS 1.622｜6 場・13 打席', '打擊率 .500', '上壘率 .538', '長打率 1.083', '全壘打 2', '得分 10'])
  })
  it('投球: 防禦率; his saves are said where he has any', () => {
    expect(said(pitchingLead(pit))).toEqual(['防禦率 1.75｜2 場', '局 4.0', '三振 6', '保送 1', 'WHIP 0.75', '勝敗 1–0'])
    expect(said(pitchingLead({ ...pit, sv: 2 })).at(-1)).toBe('勝敗，2 救援 1–0')
  })
  it('nothing to divide by is a dash, never 0 or NaN', () => {
    expect(said(battingLead({ ...bat, g: 1, pa: 1, h: 0, hr: 0, r: 0, avg: null, obp: 1, slg: null, ops: null }))).toEqual(['OPS —｜1 場・1 打席', '打擊率 —', '上壘率 1.000', '長打率 —', '全壘打 0', '得分 0'])
    expect(said(pitchingLead({ ...pit, ipDisplay: '0.0', era: null, whip: null }))[0]).toBe('防禦率 —｜2 場')
  })
  it('no numbers: no figure, no facts', () => {
    expect(battingLead(undefined)).toEqual({ facts: [] })
    expect(pitchingLead(undefined)).toEqual({ facts: [] })
    expect(careerLead(undefined, undefined, undefined, '1 年')).toEqual({ facts: [] })
  })
  it('生涯: a pitcher by his 主守位 (or who never batted) leads with his pitching, anyone else with the bat', () => {
    expect(said(careerLead(bat, pit, { primaryPos: 'P' }, '2 年'))).toEqual(['生涯防禦率 1.75｜2 年', '局 4.0', '三振 6', '勝敗 1–0', 'WHIP 0.75', '出賽 2'])
    expect(said(careerLead(bat, pit, { primaryPos: 'SS' }, '2 年'))).toEqual(['生涯 OPS 1.622｜2 年・13 打席', '出賽 6', '安打 6', '全壘打 2', '打點 6', '打擊率 .500'])
    expect(careerLead({ ...bat, pa: 0 }, pit, { primaryPos: 'SS' }, '1 年').figure!.label).toBe('生涯防禦率')
  })
})

describe('名字下面那一行', () => {
  it('his positions, how he throws and bats, and a status worth saying', () => {
    expect(playerSub({ name: '甲', primaryPos: 'SS', secondaryPos: 'P', throws: 'R', bats: 'R' })).toBe('游擊手、投手・右投右打')
    expect(playerSub({ name: '甲', primaryPos: 'P', secondaryPos: 'P', throws: 'L', bats: 'S', status: '休賽' })).toBe('投手・左投、左右開弓・休賽')
    expect(playerSub({ name: '甲', primaryPos: 'C', status: '現役' })).toBe('捕手')
    expect(playerSub({ name: '甲' })).toBe('')
    expect(playerSub(undefined)).toBe('')
  })
})
