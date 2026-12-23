import { describe, expect, it } from 'vitest'
import { extractGame, normalizeGameEdit, type GameEdit } from './edit'
import { mergeNewer, newerText } from './editMerge'
import { SEED_DATASET } from './seed'
import { commitPA, defaultPlan, newGame, toGameEdit, type RecordState } from '../record/model'
import { answered } from '../test/answered'

const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const played = (n: number): RecordState => {
  let s = newGame({ id: 'G20261223-01', date: '2026-12-23', tournament: '聯賽', opponent: '政大', homeAway: '主' }, lineup, '甲')
  for (let i = 0; i < n; i++) {
    const pitches = [...'BBB'.slice(i % 4).split(''), ...'SS'.slice(i % 3).split(''), 'IP'] as RecordState['pitches']
    s = commitPA({ ...s, pitches }, { ...defaultPlan({ ...s, pitches }, '一安'), loc: 6 as never, traj: 'G' })
  }
  return answered(s)
}
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
/** a game as the cloud holds it after `n` plate appearances */
const at = (n: number, extra: object = {}): GameEdit => {
  const { games, batting, pitching, fielding } = normalizeGameEdit([], toGameEdit(played(n), extra)).fragment
  return copy({ game: games[0], batting, pitching, fielding })
}
/** what a save would leave in the cloud */
const saved = (e: GameEdit) => { const f = normalizeGameEdit([], e).fragment; return { game: f.games[0], batting: f.batting, pitching: f.pitching, fielding: f.fielding } }

describe('修改資料 saved over a game that went on', () => {
  it('nothing changed there: the edit as it is', () => {
    const opened = at(4), edit = copy(opened)
    edit.pitching[0].speeds = [128, 131]
    const m = mergeNewer(edit, opened, at(4))!
    expect(m.edit).toBe(edit)
    expect([m.added, m.taken, newerText(m)]).toEqual([0, 0, ''])
  })

  it('the plate appearances recorded since, the 勝投 and the end time stay; so does what was typed here', () => {
    const opened = at(4), edit = copy(opened)
    edit.pitching[0].speeds = [128, 131]
    edit.game.venue = '新生球場'
    const now = at(9, { winningPitcher: '甲', endTime: '11:20' })
    const m = mergeNewer(edit, opened, now)!
    expect(m.edit.pitching).toHaveLength(9)
    expect(m.edit.pitching[0].speeds).toEqual([128, 131])
    expect(m.edit.pitching.slice(4)).toEqual(now.pitching.slice(4))
    expect(m.edit.game).toMatchObject({ winningPitcher: '甲', endTime: '11:20', venue: '新生球場' })
    expect(saved(m.edit).fielding).toEqual(saved({ ...now }).fielding)
    expect(newerText(m)).toBe('這場在你修改的時候又記了 5 個打席，都一起留著。')
  })

  it('a plate appearance put in here goes in front of those recorded since', () => {
    const opened = at(4), edit = copy(opened)
    edit.pitching.splice(2, 0, { ...copy(opened.pitching[1]), note: '補的' })
    const m = mergeNewer(edit, opened, at(6))!
    expect(m.edit.pitching.map((p) => p.note ?? '')).toEqual(['', '', '補的', '', '', '', ''])
    expect(m.added).toBe(2)
  })

  it('one put in here with the order moved along, more recorded there with the old order: the recorder is asked', () => {
    const opened = at(4), edit = copy(opened)
    edit.pitching.splice(2, 0, { ...copy(opened.pitching[1]), oppOrder: 3, note: '補的' })
    edit.pitching.slice(3).forEach((p) => { p.oppOrder = p.oppOrder! + 1 })
    expect(mergeNewer(edit, opened, at(6))).toBeNull()
    // (nothing recorded there since: only the note typed there)
    const now = copy(opened); now.pitching[3].note = '那邊寫的'
    expect(mergeNewer(edit, opened, now)!.edit.pitching.map((p) => [p.oppOrder, p.note ?? ''])).toEqual([[1, ''], [2, ''], [3, '補的'], [4, ''], [5, '那邊寫的']])
  })

  it('one plate appearance\'s 棒次 put right here does not get in the way of those recorded there', () => {
    const opened = at(4), edit = copy(opened)
    edit.pitching[3].oppOrder = 5
    const m = mergeNewer(edit, opened, at(6))!
    expect(m.edit.pitching.map((p) => p.oppOrder)).toEqual([1, 2, 3, 5, 5, 6])
  })

  it('one deleted here: gone, with the others recorded there kept; one deleted here and changed there: asked', () => {
    const opened = at(4), edit = copy(opened), now = copy(at(4))
    edit.pitching.splice(3, 1)
    now.game.note = '那邊寫的'
    expect(mergeNewer(edit, opened, now)!.edit.pitching).toHaveLength(3)
    now.pitching[3].note = '那邊也看過'
    expect(mergeNewer(edit, opened, now)).toBeNull()
  })

  it('put in on both sides at the same place: they do not fit together', () => {
    const opened = at(4), edit = copy(opened), now = copy(opened)
    edit.pitching.splice(2, 0, { ...copy(opened.pitching[1]), note: '這邊補的' })
    now.pitching.splice(2, 0, { ...copy(opened.pitching[1]), result: '保送', note: '那邊補的' })
    expect(mergeNewer(edit, opened, now)).toBeNull()
    // (at two places: both stay)
    const elsewhere = copy(opened)
    elsewhere.pitching.splice(4, 0, { ...copy(opened.pitching[3]), result: '保送', note: '那邊補的' })
    expect(mergeNewer(edit, opened, elsewhere)!.edit.pitching.map((p) => p.note ?? '')).toEqual(['', '', '這邊補的', '', '', '那邊補的'])
  })

  it('put in there, nothing touched in that list here: theirs', () => {
    const opened = at(4), edit = copy(opened), now = copy(opened)
    now.pitching.splice(1, 0, { ...copy(opened.pitching[0]), result: '保送', note: '那邊補的' })
    edit.game.note = '備註'
    const m = mergeNewer(edit, opened, now)!
    expect(m.edit.pitching).toHaveLength(5)
    expect(m.edit.game.note).toBe('備註')
  })

  it('a plate appearance taken back there is gone, unless it was worked on here', () => {
    const opened = at(4), edit = copy(opened)
    edit.pitching[0].note = '改過'
    const m = mergeNewer(edit, opened, at(3))!
    expect(m.edit.pitching).toHaveLength(3)
    expect(m.edit.pitching[0].note).toBe('改過')
    edit.pitching[3].note = '這個也改過'
    expect(mergeNewer(edit, opened, at(3))).toBeNull()
  })

  it('the 登錄名單 is told apart: a 換投 there, a 板凳 here', () => {
    const opened = at(4), edit = copy(opened), now = copy(opened)
    now.game.dayRoster = { ...now.game.dayRoster!, subs: [{ kind: 'P', in: '癸', out: '甲', inning: 2 } as never] }
    edit.game.dayRoster = { ...edit.game.dayRoster!, bench: ['子'] }
    const m = mergeNewer(edit, opened, now)!
    expect(m.edit.game.dayRoster).toMatchObject({ bench: ['子'], subs: [{ kind: 'P', in: '癸' }] })
    expect(m.edit.game.dayRoster?.starters).toEqual(opened.game.dayRoster?.starters)
  })

  it('a number typed into the 守備 table here stays, on top of the newer lines', () => {
    const opened = at(4), edit = copy(opened)
    const ss = edit.fielding.find((l) => l.pos === 'SS')!
    ss.a += 3; ss.note = '看影片補的'
    const now = at(9)
    const m = mergeNewer(edit, opened, now)!
    expect(m.edit.fielding.find((l) => l.pos === 'SS')).toMatchObject({ a: ss.a, note: '看影片補的' })
    expect(m.edit.fielding.filter((l) => l.pos === 'SS')).toHaveLength(1)
    const others = (e: { fielding: GameEdit['fielding'] }) => e.fielding.filter((l) => l.pos !== 'SS')
    expect(others(m.edit)).toEqual(others(now))
  })

  it('every real game against itself: nothing to take, whatever its columns hold', () => {
    for (const g of SEED_DATASET.games) {
      const e = extractGame(SEED_DATASET, g.id)!
      expect(mergeNewer(e, e, copy(e))).toMatchObject({ added: 0, taken: 0 })
    }
  })
})
