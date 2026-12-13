/**
 * 先點擊球、網站判斷結果 (2026-12-13, the user's ask): after 擊進場內 the recorder may pick 落點／軌跡 and where the batter
 * ended up instead of a result; the result is worked out (record/infer), picked again as the runners are set, and asked
 * for when it cannot be told. Picking a result by hand still works and keeps the ball already picked.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { RecordPage } from '../pages/Record'
import { PRACTICE_KEY, readDraft, writeDraft } from '../record/draft'
import { addPitch, commitPA, defaultPlan, newGame, type RecordState } from '../record/model'
import { answered } from './answered'

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = { id: 'PRACTICE-20261213', date: '2026-12-13', tournament: '練習', opponent: '練習對手', homeAway: '客' as const }
const start = (s: RecordState) => { writeDraft({ ...answered(s), practice: true }, PRACTICE_KEY); render(<MemoryRouter initialEntries={['/record?practice=1']}><RecordPage /></MemoryRouter>) }
Element.prototype.scrollIntoView ??= () => {}
afterEach(() => { cleanup(); writeDraft(null, PRACTICE_KEY) })

const ip = () => fireEvent.click(screen.getAllByRole('button', { name: /^擊進場內/ })[0])
const loc = (re: RegExp) => fireEvent.click(within(screen.getByRole('group', { name: '落點' })).getAllByRole('button', { name: re })[0])
const traj = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: '軌跡' })).getByRole('button', { name }))
const to = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: '打者到哪' })).getByRole('button', { name }))
const send = () => screen.getByRole('button', { name: /^送出/ }) as HTMLButtonElement
const onFirst = () => { const s = newGame(game, lineup, '甲'); return commitPA(addPitch(s, 'IP'), { ...defaultPlan(s, '一安'), loc: 8, traj: 'L' }) }

describe('紀錄比賽: 先點擊球、網站判斷結果', () => {
  it('落點 + 軌跡 + 打者上一壘: 一安, saved with the ball', async () => {
    start(newGame(game, lineup, '甲'))
    ip()
    expect(screen.getByRole('group', { name: '打者到哪' })).toBeTruthy()
    loc(/^8 CF/); traj('平飛 L'); to('1B')
    expect(screen.getByText(/自動判斷：外野安打/)).toBeTruthy()
    fireEvent.click(send())
    await wait(50)
    expect(readDraft(PRACTICE_KEY)!.batting[0]).toMatchObject({ result: '一安', loc: 8, traj: 'L', quality: '中' })
  })
  it('a grounder, the batter out, then the runner out too: 內滾 becomes 雙殺; the runner safe again: 內滾', () => {
    start(onFirst())
    ip(); loc(/^6 SS/); traj('滾地 G'); to('出局')
    expect(screen.getByText(/自動判斷：滾地球、打者出局/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '壘死' }))
    expect(screen.getByText(/自動判斷：打者和一位跑者出局/)).toBeTruthy()
    expect(send().disabled).toBe(false)
    fireEvent.click(screen.getAllByRole('button', { name: '2B' })[0])
    expect(screen.getByText(/自動判斷：滾地球、打者出局/)).toBeTruthy()
  })
  it('an infield grounder, the batter on first, the runner out: 野選', () => {
    start(onFirst())
    ip(); loc(/^4 2B/); traj('滾地 G'); to('1B')
    expect(screen.getByText(/自動判斷：內野安打/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '壘死' }))
    expect(screen.getByText(/自動判斷：內野滾地、跑者出局、打者上一壘/)).toBeTruthy()
  })
  it('失誤上壘 is the recorder’s call; what cannot be told is asked for', () => {
    start(newGame(game, lineup, '甲'))
    ip(); traj('飛球 F'); to('出局')
    expect(screen.getByRole('alert').textContent).toContain('先點落點')
    loc(/^8 CF/)
    expect(screen.getByText(/自動判斷：外野飛球被接殺/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /改結果/ }))
    fireEvent.click(screen.getByRole('button', { name: '失誤上壘' }))
    to('1B')
    expect(screen.getByText(/自動判斷：有點「失誤」/)).toBeTruthy()
  })
  it('a result picked by hand keeps the ball already picked, and is not picked again', () => {
    start(onFirst())
    ip(); loc(/^6 SS/); traj('滾地 G')
    fireEvent.click(screen.getByRole('button', { name: '內滾' }))
    expect(screen.queryByText(/自動判斷/)).toBeNull()
    expect(within(screen.getByRole('group', { name: '落點' })).getAllByRole('button', { name: /^6 SS/ })[0]).toHaveAttribute('aria-pressed', 'true')
    // (by hand the old rule stands: 內滾 with a runner put out is a 野選)
    fireEvent.click(screen.getByRole('button', { name: '壘死' }))
    expect(screen.getByText('野選')).toBeTruthy()
  })
})
