/** 即時比分: who is up next, the batter's season, the half-inning's fact (its last redesign 2026-12-24). */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LivePage } from '../pages/Live'
import { writeDraft } from '../record/draft'
import { newGame, type RecordState } from '../record/model'
import { useDataStore } from '../store/data'
import { atBatEl, noMotion, readAtBat, readBoard } from './boardRead'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'

const NAMES = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬']
const LIVE: Game = { id: 'G20261020-01', date: '2026-10-20', tournament: '系際盃', opponent: '對手', homeAway: '客', innings: 7 }
const bat = (gameId: string, batter: string, result: string, extra: Partial<BattingPA> = {}): BattingPA => ({
  gameId, inning: 1, batter, order: NAMES.indexOf(batter) + 1, pitches: result === '三振' ? ['S', 'S', 'SS'] : ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...extra,
})
// two earlier games this season: 丙 is 2 for 5 with runners in scoring position, 丁 has at bats too
const G1: Game = { id: 'G20260920-01', date: '2026-09-20', tournament: '系際盃', opponent: '別隊', homeAway: '主', innings: 7 }
const G2: Game = { ...G1, id: 'G20261004-01', date: '2026-10-04' }
const BASE: Dataset = {
  ...EMPTY_DATASET,
  games: [G1, G2],
  batting: [
    ...['一安', '外飛', '內滾'].map((r) => bat(G1.id, '丙', r, { basesBefore: '2' })),
    ...['二安', '三振'].map((r) => bat(G2.id, '丙', r, { basesBefore: '23' })),
    ...['一安', '外飛', '內滾'].map((r) => bat(G1.id, '丁', r)),
  ],
}

const show = (s: RecordState, base: Dataset = BASE) => {
  writeDraft(s)
  useDataStore.setState({ base })
  render(<MemoryRouter><LivePage /></MemoryRouter>)
}
let undo = () => {}
beforeAll(() => { undo = noMotion() })
afterAll(() => undo())
afterEach(() => { writeDraft(null) })

describe('即時比分: who is up next, 本季, 本半局看點', () => {
  it('our batter at the plate: his season in three figures, the next two, the half-inning card', async () => {
    show({ ...newGame(LIVE, NAMES.map((name) => ({ name, pos: 'DH' })), '壬'), slot: 2, outs: 2 })
    const strip = await atBatEl()
    await waitFor(() => expect(readAtBat(strip).who).toBe('丙'))
    const a = readAtBat(strip)
    expect(a.next).toBe('丁、戊')
    // 2 for 5 before today (the three figures of the approved drawing; 2026-12-24)
    expect(a.figures).toEqual([['打擊率', '.400'], ['全壘打', '0'], ['打點', '0']])
    expect(within(strip).getByRole('button', { name: /得點圈/ }).textContent).toContain('3 棒 丙 本季得點圈 5 打數 2 安')
    // (while we bat, the other side is up next; shown at two outs)
    expect(a.due).toBe('對方第 1、2、3 棒')
    // 大螢幕 (here as wide as a phone): the same strip under the board
    fireEvent.click(screen.getByRole('button', { name: '大螢幕' }))
    const big = screen.getByRole('dialog', { name: '即時比分大螢幕' })
    expect(readBoard(big).inning).toBe('▲1 局上')
    expect(readAtBat(within(big).getByRole('region', { name: '本打席' }))).toMatchObject({ who: '丙', next: '丁、戊', due: '對方第 1、2、3 棒' })
  })

  it('the opponent at bat: by batting order, and our first three after the side is retired', async () => {
    show({ ...newGame({ ...LIVE, homeAway: '主' }, NAMES.map((name) => ({ name, pos: 'DH' })), '壬'), oppOrder: 5, outs: 2 })
    const strip = await atBatEl()
    await waitFor(() => expect(readAtBat(strip).who).toBe('壬'))
    const a = readAtBat(strip)
    expect([a.batter, a.next, a.due]).toEqual(['5 棒今天第 1 個打席', '6 棒、7 棒', '1 甲・2 乙・3 丙'])
    // (our pitcher's day, no season line of a batter)
    expect(a.figures.map((x) => x[0])).toEqual(['局數', '三振', '用球數'])
  })

  it('隊內賽: each side has its own mark (the team\'s would stand for either), and no 里程碑 or 連續安打 of a game the season does not count', async () => {
    const day = Array.from({ length: 4 }, (_, i): Game => ({ ...G1, id: `G2026092${i}-01`, date: `2026-09-2${i}` }))
    // 丙 has a hit in every game: on an ordinary day the half-inning's fact is his 連續安打
    const base = { ...BASE, games: day, batting: day.flatMap((g) => ['二安', '一安', '內滾'].map((r) => bat(g.id, '丙', r))) }
    const lineup = NAMES.map((name) => ({ name, pos: 'DH' }))
    show({ ...newGame(LIVE, lineup, '壬'), slot: 2 }, base)
    expect((await atBatEl()).textContent).toContain('連續安打')
    cleanup(); writeDraft(null)
    show({ ...newGame({ ...LIVE, opponent: '白隊' }, lineup, '壬', { intra: { team: '藍隊', lineup: NAMES.map((n) => ({ name: `${n}二`, pos: 'DH' })), pitcher: '壬二' } }), slot: 2 }, base)
    const strip = await atBatEl()
    await waitFor(() => expect(readAtBat(strip).who).toBe('丙'))
    expect(strip.textContent).not.toContain('連續安打')
    const board = document.querySelector('[data-board-layout]')!
    expect(board.querySelector('img')).toBeNull()
    expect([...board.querySelectorAll('[data-hung]')].length).toBeGreaterThan(0)
    expect(board.textContent).toContain('藍'); expect(board.textContent).toContain('白')
  })

  it('after the game is over (the draft already on 8▲ until 結束比賽): nobody up next, no card', async () => {
    // we are 主 and lost 3–5: the third out of 7▼ moved the draft on to 8▲
    const home = { ...LIVE, homeAway: '主' as const }
    const er = (i: number): PitchingPA => ({ gameId: LIVE.id, inning: 1, pitcher: '壬', oppOrder: i + 1, pitches: ['IP'], result: '全壘打', code: 'ER', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0 })
    const s: RecordState = {
      ...newGame(home, NAMES.map((name) => ({ name, pos: 'DH' })), '壬'), inning: 8, half: 'top', oppOrder: 6, outs: 2,
      batting: ['甲', '乙', '丙'].map((b) => bat(LIVE.id, b, '全壘打', { run: 1, rbi: 1, code: 'R' })),
      pitching: [0, 1, 2, 3, 4].map(er),
    }
    // (two earlier games against 對手 would give a 歷年對對手 card)
    show(s, { ...BASE, games: [G1, G2].map((g) => ({ ...g, opponent: '對手' })) })
    await screen.findByText('比賽結束，等待紀錄員確認')
    expect(screen.queryByText('下一棒')).toBeNull()
    expect(screen.queryByText('攻守交換後')).toBeNull()
    expect(screen.queryByText(/歷年對/)).toBeNull()
  })

  it('E: their errors count 妨礙, 對方失誤 and the one pressed during the plate appearance in progress (batch 11)', async () => {
    const s: RecordState = {
      ...newGame(LIVE, NAMES.map((name) => ({ name, pos: 'DH' })), '壬'), slot: 2,
      batting: [bat(LIVE.id, '甲', '妨礙'), bat(LIVE.id, '乙', '一安', { errors: ['SS'] })],
      runners: [], extras: { sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, pka: 0, oppErrors: ['C'] },
    }
    show(s)
    await atBatEl()
    await waitFor(() => expect(readBoard().rows[1]).toMatchObject({ name: '對手', e: '3' }))
  })
})
