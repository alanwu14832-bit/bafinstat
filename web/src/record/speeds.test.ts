import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { addPitch, commitPA, defaultPlan, newGame, setSpeed, setSpeedOn, speedAsked, undoPitch } from './model'
import { alignSpeeds, parseSpeedsText, speedsText } from '../data/speeds'
import { rowsToDataset, toBattingRow, toPitchingRow } from '../data/supabase'
import { datasetToWorkbook, parseWorkbook } from '../data/xlsx'
import { EMPTY_DATASET, type BattingPA, type Dataset } from '../data/types'

const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = { id: 'G20261123-01', date: '2026-11-23', tournament: '練習', opponent: '練習對手', homeAway: '主' as const }

describe('球速', () => {
  it('asked for our pitcher while we field, theirs while we bat — each switch on its own', () => {
    let s = newGame(game, lineup, '甲')
    expect(speedAsked(s)).toBe(false)
    s = setSpeedOn(s, 'opp', true)
    expect(speedAsked(s)).toBe(false)   // we field (主: they bat first): our pitcher's switch is off
    s = setSpeedOn(s, 'us', true)
    expect(speedAsked(s)).toBe(true)
  })
  it('one per pitch, null when not measured; an undone pitch takes its speed; the row gets them lined up', () => {
    let s = setSpeedOn(newGame(game, lineup, '甲'), 'us', true)
    s = setSpeed(addPitch(s, 'S'), 0, 132)
    s = addPitch(s, 'B')                       // skipped
    s = setSpeed(addPitch(s, 'S'), 2, 135)
    expect(s.speeds).toEqual([132, null, 135])
    s = undoPitch(s)
    expect(s.speeds).toEqual([132, null])
    s = setSpeed(addPitch(s, 'SS'), 2, 999)    // out of range: not kept
    s = setSpeed(addPitch(s, 'SS'), 3, 138)
    s = commitPA(s, defaultPlan(s, '三振'))
    expect(s.pitching[0].speeds).toEqual([132, null, null, 138])
    expect(s.speeds).toBeUndefined()
    // a plate appearance with none measured carries none
    s = commitPA(addPitch(addPitch(addPitch(s, 'S'), 'S'), 'S'), defaultPlan(s, '三振'))
    expect(s.pitching[1].speeds).toBeUndefined()
  })
  it('the cloud row: pitch_speeds only when one was measured, and read back lined up', () => {
    const pit = { gameId: 'G', inning: 1, pitcher: '甲', pitches: ['S', 'B', 'IP'], result: '一安', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, speeds: [132, null, 130] }
    expect(toPitchingRow(pit, 1).pitch_speeds).toEqual([132, null, 130])
    expect('pitch_speeds' in toPitchingRow({ ...pit, speeds: undefined }, 1)).toBe(false)
    const bat = { gameId: 'G', inning: 1, batter: '乙', pitches: ['B'], result: '保送', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, speeds: [121] }
    const ds = rowsToDataset({ players: [], games: [], fielding: [], batting: [{ ...toBattingRow(bat, 1) }], pitching: [{ ...toPitchingRow(pit, 1), pitch_speeds: [132, null] } as never] })
    expect(ds.batting[0].speeds).toEqual([121])
    expect(ds.pitching[0].speeds).toEqual([132, null, null])
  })
  it('修改資料 text: 「132,,128」 both ways', () => {
    expect(parseSpeedsText('132,,128', 3)).toEqual([132, null, 128])
    expect(parseSpeedsText(' ', 3)).toBeUndefined()
    expect(speedsText([132, null, 128])).toBe('132,,128')
    expect(alignSpeeds([132], 3)).toEqual([132, null, null])
  })
  it('修改資料 text: a space after the comma is not a pitch of its own (regression: 「132, 128, 125」 read 132, —, 128)', () => {
    expect(parseSpeedsText('132, 128, 125', 3)).toEqual([132, 128, 125])
    expect(parseSpeedsText('  132 ,128 ,  125  ', 3)).toEqual([132, 128, 125])
    expect(parseSpeedsText('132,128,125', 3)).toEqual([132, 128, 125])
    // numbers only apart by spaces are still one each
    expect(parseSpeedsText('132 128 125', 3)).toEqual([132, 128, 125])
    expect(parseSpeedsText('132 128, 125', 3)).toEqual([132, 128, 125])
  })
  it('修改資料 text: 中文 separators, blanks kept in place, runs of empty fields, trailing and leading ones', () => {
    expect(parseSpeedsText('132，128、125', 3)).toEqual([132, 128, 125])
    expect(parseSpeedsText('132， 128，，125', 4)).toEqual([132, 128, null, 125])
    expect(parseSpeedsText('132,,,128', 4)).toEqual([132, null, null, 128])
    expect(parseSpeedsText('132, ,128', 3)).toEqual([132, null, 128])
    expect(parseSpeedsText(',132', 2)).toEqual([null, 132])
    expect(parseSpeedsText('132,', 3)).toEqual([132, null, null])
    // nothing measured → nothing stored
    expect(parseSpeedsText('', 3)).toBeUndefined()
    expect(parseSpeedsText(' , ,, ', 3)).toBeUndefined()
  })
  it('修改資料 text: a value that is not a speed counts as not measured and does not move the others', () => {
    expect(parseSpeedsText('132, abc, 125', 3)).toEqual([132, null, 125])
    expect(parseSpeedsText('132, 13x, 125', 3)).toEqual([132, null, 125])
    expect(parseSpeedsText('132, 20, 125', 3)).toEqual([132, null, 125])     // below 40
    expect(parseSpeedsText('132, 999, 125', 3)).toEqual([132, null, 125])    // above 170
    expect(parseSpeedsText('132, -5, 125', 3)).toEqual([132, null, 125])
    expect(parseSpeedsText('abc', 2)).toBeUndefined()
    expect(parseSpeedsText('132.4, 128.6', 2)).toEqual([132, 129])
  })
  it('more speeds than pitches are cut to the pitches; fewer are padded', () => {
    expect(parseSpeedsText('132, 128, 125, 120', 3)).toEqual([132, 128, 125])
    expect(parseSpeedsText('132, 128', 4)).toEqual([132, 128, null, null])
  })
  it('Excel import reads the 球速 cell by the same rule as the editor', () => {
    const pa = (batter: string, pitches: string[]): BattingPA => ({ gameId: 'G20261123-01', inning: 1, batter, pitches, result: '三振', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, speeds: [100, 100, 100] })
    const ds: Dataset = { ...EMPTY_DATASET, games: [{ id: 'G20261123-01', date: '2026-11-23', tournament: '練習', opponent: '對手', homeAway: '主', innings: 7 }], batting: [pa('甲', ['S', 'B', 'SS']), pa('乙', ['S', 'B', 'SS'])] }
    const wb = datasetToWorkbook(ds)
    const ws = wb.Sheets['打席紀錄']
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })
    rows[0]['球速'] = '132, 128, 125'
    rows[1]['球速'] = '132,,128'
    wb.Sheets['打席紀錄'] = XLSX.utils.json_to_sheet(rows)
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    const back = parseWorkbook(buf).dataset
    expect(back.batting.map((b) => b.speeds)).toEqual([[132, 128, 125], [132, null, 128]])
  })
})
