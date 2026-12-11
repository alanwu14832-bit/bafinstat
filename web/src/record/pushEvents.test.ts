/** 比賽推播通知: what the recording page sends (record/pushEvents). */
import { describe, expect, it } from 'vitest'
import { TEAM } from '../config/team'
import { addPitch, commitPA, defaultPlan, newGame, type RecordState } from './model'
import { endMessage, pushNews, startMessage } from './pushEvents'

const game = { id: 'G20261211-01', date: '2026-12-11', tournament: '大運會', opponent: '測試隊', homeAway: '主' as const, innings: 7, venue: '新生球場' }
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF', 'P'][i] }))
const walk = (s: RecordState) => { for (let i = 0; i < 4; i++) s = addPitch(s, 'B'); return commitPA(s, defaultPlan(s, '保送')) }
const us = TEAM.short || TEAM.name

describe('比賽推播通知', () => {
  it('a new game is 開打, away team first', () => {
    const s = newGame(game, lineup, '壬')
    const r = pushNews(null, s)
    expect(r.messages).toEqual([startMessage(s)])
    expect(r.messages[0]).toMatchObject({ kind: 'start', key: game.id, title: `測試隊 vs ${us} 開打`, body: '大運會・新生球場', url: '/live' })
    // nothing new: nothing sent
    expect(pushNews(r.seen, s).messages).toEqual([])
  })
  it('a page reopened mid-game sends no 開打 and starts watching from there', () => {
    const s = walk(newGame(game, lineup, '壬'))
    expect(pushNews(null, s).messages).toEqual([])
  })
  it('a run is 得分 with the play that brought it in, keyed by the score', () => {
    // we are home: bottom of the 1st, bases loaded, then a walk forces a run in
    let s: RecordState = { ...newGame(game, lineup, '壬'), half: 'bottom' }
    s = walk(walk(walk(s)))
    const seen = pushNews(null, s).seen
    const after = walk(s)
    const r = pushNews(seen, after)
    expect(r.messages).toHaveLength(1)
    expect(r.messages[0]).toMatchObject({ kind: 'score', key: `${game.id}:1-0`, title: `測試隊 0 : 1 ${us}`, url: '/live', tag: `score-${game.id}` })
    expect(r.messages[0].body).toBe('1局下・丁 四壞球上壘，1 分打點。')
    // the same score again (a reload, the next sync) is not news
    expect(pushNews(r.seen, after).messages).toEqual([])
  })
  it('a practice or a suspended game sends nothing', () => {
    const s = newGame(game, lineup, '壬')
    expect(pushNews(null, { ...s, practice: true }).messages).toEqual([])
    expect(pushNews(null, { ...s, suspended: '2026-12-11T10:00:00Z' }).messages).toEqual([])
  })
  it('終場 says who won and opens the game page', () => {
    let s: RecordState = { ...newGame(game, lineup, '壬'), half: 'bottom' }
    s = walk(walk(walk(walk(s))))
    expect(endMessage(s)).toMatchObject({ kind: 'end', key: game.id, title: `終場 測試隊 0 : 1 ${us}`, body: `${us} 獲勝・大運會`, url: `/games?game=${game.id}` })
  })
})
