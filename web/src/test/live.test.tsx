/**
 * 即時比分 redesign (batch 12, drawn again 2026-12-24): what stands on the board and in the 本打席 strip under it, and the three bugs
 * the first redesign fixed — the last play when we are the away team (bug 1), our pitcher's count with the ball put in play
 * (bug 2), 攻守交換後 only at two outs (bug 3) —, and the 文字轉播 card's 得分 chip.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LivePage } from '../pages/Live'
import { writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, runnerEvent, type PAPlan, type RecordState } from '../record/model'
import { Broadcast } from '../components/ui/Broadcast'
import { buildFeed, liveSourceOf } from '../data/broadcast'
import type { BattingPA, PitchingPA } from '../data/types'
import { useDataStore } from '../store/data'
import { EMPTY_DATASET, type Game } from '../data/types'
import { atBatEl, noMotion, readAtBat, readBoard } from './boardRead'

const NAMES = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬']
const GAME: Game = { id: 'G20261020-01', date: '2026-10-20', tournament: '系際盃', opponent: '對手', homeAway: '客', innings: 7, venue: '台大棒球場' }
const start = (g: Partial<Game> = {}) => newGame({ ...GAME, ...g }, NAMES.map((name, i) => ({ name, pos: i === 8 ? 'P' : 'DH' })), '壬')
const pitch = (s: RecordState, ps: string[]) => ps.reduce((a, p) => addPitch(a, p), s)
const pa = (s: RecordState, ps: string[], result: string, edit?: (p: PAPlan, s: RecordState) => void) => { s = pitch(s, ps); const plan = defaultPlan(s, result); edit?.(plan, s); return commitPA(s, plan) }
const show = (s: RecordState) => {
  writeDraft(s)
  useDataStore.setState({ base: EMPTY_DATASET })
  render(<MemoryRouter><LivePage /></MemoryRouter>)
}
let undo = () => {}
beforeAll(() => { undo = noMotion() })
afterAll(() => undo())
/** the 文字轉播 card (its title is the switch 文字轉播｜Box Score) */
const feedCard = () => screen.findByRole('region', { name: '文字轉播' })
/** the whole sentence of a play, as a screen reader hears it */
const told = (card: HTMLElement, text: RegExp) => within(card).getAllByText(text, { selector: '.sr-only' })[0]
afterEach(() => { writeDraft(null); try { localStorage.removeItem('bafin.live.feedFilter') } catch { /* none */ } })

// 1▲ (we are away): 甲 singles; 乙 is up, 1-1
const top1 = () => pitch(pa(start(), ['B', 'IP'], '一安', (p) => { p.loc = 8; p.traj = 'L' }), ['B', 'S'])
// then the side is retired and their leadoff man singles in 1▼; their second batter has seen a ball
const bottom1 = (outs = 0) => {
  let s = top1()
  s = pa(s, ['IP'], '雙殺', (p) => { p.loc = 6 })
  s = pa(s, ['S', 'S', 'SS'], '三振')
  s = pa(s, ['B', 'S', 'IP'], '一安', (p) => { p.loc = 7 })
  for (let i = 0; i < outs; i++) s = pa(s, ['IP'], '外飛')
  return pitch(s, ['B'])
}

describe('即時比分 board (batch 12)', () => {
  it('one order: the inning, the lamps S B O, R H E pinned, then who is at bat, his pitches, who throws, who is next, who is on', async () => {
    show(top1())
    const strip = await atBatEl(), b = readBoard(), a = readAtBat(strip)
    expect(b.inning).toBe('▲1 局上')
    // CPBL's order: strikes first (the record page keeps B/S/O); read out in words
    expect(b.lamps).toEqual(['S1', 'B1', 'O0'])
    expect(b.count).toBe('1 好 1 壞 0 出局')
    // R H E are always on screen: pinned to the right edge of the line score
    for (const k of ['R', 'H', 'E']) expect(within(b.el).getByRole('columnheader', { name: k }).closest('[data-pinned]')?.className).toContain('sticky')
    expect(b.rows.map((r) => [r.name, r.innings[0], r.r, r.h, r.e])).toEqual([['喝FIN就好BA', '0', '0', '1', '0'], ['對手', '', '0', '0', '0']])
    // the board ends on the last play: the whole sentence for a screen reader, the short words to look at
    expect([b.last, b.said]).toEqual(['甲 擊出中外野平飛球，一壘安打。', '甲 中外野安打'])
    expect(b.bases).toBe('壘上 一壘 甲')
    // the strip under it
    expect([a.who, a.pitcher, a.next, a.bases]).toEqual(['乙', '對方投手4 球', '丙、丁', '一壘 甲'])
    expect(a.text).toContain('2 棒 DH'); expect(a.text).toContain('今天第 1 個打席'); expect(a.text).toContain('本季第 1 個打席')
    // every pitch with the count after it (好球 called, 揮空 a whiff); no 球速 when nobody measures
    expect(a.marks).toEqual(['第 1 球 壞球 1-0', '第 2 球 好球 1-1'])
    expect(a.text).not.toMatch(/未測|公里/)
    // the game, once, on the board's top line; no 進行中 badge or description above it
    expect(b.el.textContent).toContain('系際盃　10/20　台大棒球場')
    // bug 3: 攻守交換後 only at two outs
    expect(a.due).toBeNull()
  })

  it('bug 1: we are the away team and they bat in the bottom half — the last play is theirs, not our last batter', async () => {
    show(bottom1())
    const a = readAtBat(await atBatEl()), b = readBoard()
    expect(b.last).toBe('對方第 1 棒 擊出左外野方向一壘安打。')
    expect(b.said).toBe('1 棒 左外野安打')
    // while they bat the strip is about our pitcher; their batter stands beside
    expect([a.who, a.batter, a.bases]).toEqual(['壬', '2 棒今天第 1 個打席', '一壘 第 1 棒'])
  })

  it('bug 2: our pitcher\'s count has the ball put in play (the 紀錄比賽 number), and his line today', async () => {
    const s = bottom1()
    show(s)
    const a = readAtBat(await atBatEl())
    // 3 pitches to their leadoff man (B S IP) and 1 to the batter now: 4, not 3
    const record = s.pitching.filter((p) => p.pitcher === s.pitcher).reduce((n, p) => n + p.pitches.length, 0) + s.pitches.length
    expect(record).toBe(4)
    expect(a.who).toBe('壬')
    expect(a.figures).toEqual([['局數', '0.0'], ['三振', '0'], ['用球數', '4']])
  })

  it('bug 3: 攻守交換後 at two outs, with the other side\'s first three', async () => {
    show(bottom1(2))
    await waitFor(async () => expect(readAtBat(await atBatEl()).due).toBe('4 丁・5 戊・6 己'))
  })

  it('文字轉播: both sides newest first, the score chip on the scoring play, 得分 keeps only those (remembered)', async () => {
    let s = top1()
    s = pa(s, ['IP'], '全壘打', (p) => { p.loc = 7; p.traj = 'F' })
    s = pa(s, ['S', 'S', 'SS'], '三振')
    show(s)
    const card = await feedCard()
    expect(within(card).getByText('一局上 我隊進攻')).toBeTruthy()
    // to look at: who, what, who came home, the score after it; to a screen reader the whole sentence
    const hr = told(card, /擊出左外野高飛球，全壘打，2 分打點；甲回本壘得分。/).closest('button')!
    expect(hr.textContent).toContain('乙左外野全壘打'); expect(hr.textContent).toContain('甲、乙回本壘')
    expect(within(hr).getByLabelText('得分後 客 2 比 主 0')).toBeTruthy()
    expect(within(card).getByText('1 出局')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: '得分' }))
    expect(within(card).getByRole('button', { name: '得分' }).getAttribute('aria-pressed')).toBe('true')
    // (the rows that leave slide out first)
    await waitFor(() => expect(within(card).queryByText(/揮棒落空，三振出局/)).toBeNull())
    await waitFor(() => expect(within(card).queryByText(/一壘安打/)).toBeNull())
    expect(told(card, /全壘打，2 分打點/)).toBeTruthy()
    expect(localStorage.getItem('bafin.live.feedFilter')).toBe('runs')
    // a plate appearance opens to its pitches
    fireEvent.click(told(card, /全壘打，2 分打點/).closest('button')!)
    expect(within(card).getByLabelText('3 球：壞球 1-0、好球 1-1、擊出 1-1')).toBeTruthy()
  })
})

describe('文字轉播 card: 得分 and the half header', () => {
  it('得分 shows a run scored during the plate appearance in progress right away', async () => {
    let s = top1()
    const r = () => s.runners[0].row
    s = runnerEvent(s, r(), 'us', 'wp'); s = runnerEvent(s, r(), 'us', 'wp'); s = runnerEvent(s, r(), 'us', 'wp')
    expect(s.runners).toHaveLength(0)
    show(s)
    const card = await feedCard()
    fireEvent.click(within(card).getByRole('button', { name: '得分' }))
    await waitFor(() => expect(within(card).queryByText(/一壘安打/)).toBeNull())
    // (the plate appearance in progress stands in the strip above; what a runner did during it has a row of its own here)
    const run = within(card).getByText(/甲.*暴投回本壘|甲回本壘/, { selector: '.sr-only' }).closest('li')!
    expect(within(run).getByLabelText('得分後 客 1 比 主 0')).toBeTruthy()
    expect((await screen.findByRole('heading', { name: '得分經過' })).closest('section')!.querySelectorAll('li')).toHaveLength(1)
  })
  it('得分 on a half without 壘上(前) (an older import): the RBI hit stays, the walk whose batter scored goes, their scoring half is kept', async () => {
    const B = (x: Partial<BattingPA>): BattingPA => ({ gameId: 'g', inning: 1, batter: '甲', order: 1, pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...x })
    const P = (x: Partial<PitchingPA>): PitchingPA => ({ gameId: 'g', inning: 1, pitcher: '壬', oppOrder: 1, pitches: ['IP'], result: '一安', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...x })
    const halves = buildFeed({ homeAway: '客', opponent: '對手', batting: [B({ result: '保送', run: 1 }), B({ batter: '乙', order: 2, result: '三安', rbi: 1, code: 'L' })], pitching: [P({ result: '失誤', code: 'R' }), P({ oppOrder: 2, result: '三振', code: 'I' })] })
    render(<Broadcast halves={halves} weTop allOpen />)
    fireEvent.click(screen.getByRole('button', { name: '得分' }))
    await waitFor(() => expect(screen.queryByText(/四壞球上壘/)).toBeNull())
    expect(screen.getByText(/三壘安打，1 分打點/)).toBeTruthy()
    expect(screen.getByText('一局下 對方進攻')).toBeTruthy()
    expect(screen.getByText('這個半局沒有壘上紀錄，看不出是哪一棒得分')).toBeTruthy()
  })
  it('between halves: 準備上場 on its own line under the pitcher, nobody 打擊中 yet; an unnamed batter is his place in the order', () => {
    let s = top1()
    s = pa(s, ['IP'], '雙殺', (p) => { p.loc = 6 })
    s = pa(s, ['S', 'S', 'SS'], '三振')
    render(<Broadcast halves={buildFeed({ homeAway: '客', opponent: '對手', batting: s.batting, pitching: s.pitching, live: liveSourceOf(s, '對方第 1、2、3 棒') })} weTop />)
    const half = screen.getByRole('region', { name: '一局下 對方進攻' })
    expect(within(half).getByRole('button').textContent).toContain('投手 壬')
    expect(within(half).getByText('對方第 1、2、3 棒').parentElement?.textContent).toBe('準備上場對方第 1、2、3 棒')
    expect(screen.queryByText('打擊中')).toBeNull()
    s = pa(s, ['IP'], '內滾', (p) => { p.loc = 6 })
    render(<Broadcast halves={buildFeed({ homeAway: '客', opponent: '對手', batting: s.batting, pitching: s.pitching })} weTop allOpen />)
    const row = screen.getByText('對方第 1 棒 擊出游擊方向滾地球，出局。', { selector: '.sr-only' }).closest('li')!
    expect(row.querySelector('[data-order]')?.textContent).toBe('1'); expect(row.textContent).toContain('1 棒游擊滾地球')
  })
  it('隊內賽: a half the other side batted has its name on its runs, not 「對手」', () => {
    const P = (x: Partial<PitchingPA>): PitchingPA => ({ gameId: 'g', inning: 1, pitcher: '壬', oppOrder: 1, pitches: ['IP'], result: '全壘打', loc: 8, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, code: 'ER', ...x })
    const halves = buildFeed({ homeAway: '客', opponent: '白隊', batting: [], pitching: [P({})] })
    const { unmount } = render(<Broadcast halves={halves} weTop theirs="白隊" allOpen />)
    expect(screen.getByRole('button', { name: /一局下/ }).textContent).toContain('白隊 1 分')
    unmount(); render(<Broadcast halves={halves} weTop allOpen />)
    expect(screen.getByRole('button', { name: /一局下/ }).textContent).toContain('對手 1 分')
  })
})
