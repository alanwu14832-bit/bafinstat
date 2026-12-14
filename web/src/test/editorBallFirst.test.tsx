/**
 * 修改資料 先點擊球 (2026-12-14, the user's ask: 「修改資料也加上先點擊球的新流程」): a plate appearance whose last pitch is
 * 擊進場內 and has no result yet shows the ball first — 落點, 軌跡, 特殊狀況, 打者到哪 — and the site works the result out
 * (record/infer); while it stands a runner's move works it out again, and a result chip picked by hand ends it.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { GameEditor } from '../components/ui/GameEditor'
import type { GameEdit } from '../data/edit'
import type { BattingPA, PitchingPA } from '../data/types'

const game = { id: 'G20261014-01', date: '2026-10-14', tournament: '友誼賽', opponent: '測試隊', homeAway: '主' as const, innings: 7 }
const bat = (p: Partial<BattingPA>): BattingPA => ({ gameId: game.id, inning: 1, outsBefore: 0, basesBefore: '無', order: 1, batter: '甲', pitches: ['IP'], result: '一安', loc: 8, traj: 'L', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...p })
const pit = (p: Partial<PitchingPA>): PitchingPA => ({ gameId: game.id, inning: 1, outsBefore: 0, basesBefore: '無', oppOrder: 1, pitcher: '壬', pitches: ['IP'], result: '內滾', loc: 6, traj: 'G', code: 'I', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...p })
const open = () => bat({ batter: '乙', order: 2, basesBefore: '1', result: '', loc: undefined, traj: undefined })
const start = (batting: BattingPA[], pitching: PitchingPA[] = [pit({})]) => {
  const onSave = vi.fn(async () => undefined)
  const initial: GameEdit = { game, batting, pitching, fielding: [] }
  render(<GameEditor initial={initial} roster={['甲', '乙', '壬']} onSave={onSave} onCancel={() => {}} onDelete={() => {}} />)
  return async () => {
    fireEvent.click(screen.getByRole('button', { name: '儲存修改' }))
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled())
    return (onSave.mock.calls[0] as unknown as [GameEdit])[0]
  }
}
const loc = (re: RegExp) => fireEvent.click(within(screen.getByRole('group', { name: '落點' })).getAllByRole('button', { name: re })[0])
const traj = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: '軌跡' })).getByRole('button', { name: new RegExp(` ${name}$`) }))
const to = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: '打者到哪' })).getByRole('button', { name }))
const runner = (who: string, name: string) => fireEvent.click(within(screen.getByRole('group', { name: `${who} 這打席結束時` })).getByRole('button', { name }))

describe('修改資料: 先點擊球、網站判斷結果', () => {
  it('落點 + 軌跡 + 打者出局: 內滾; the runner put out too makes it 雙殺', async () => {
    const save = start([bat({}), open()])
    fireEvent.click(screen.getByRole('button', { name: /^修改第 2 個打席/ }))
    expect(await screen.findByRole('group', { name: '打者到哪' })).toBeTruthy()
    loc(/^6/); traj('G'); to('出局')
    expect(screen.getByText(/自動判斷：滾地球、打者出局/)).toBeTruthy()
    runner('甲', '壘死')
    expect(screen.getByText(/自動判斷：打者和一位跑者出局/)).toBeTruthy()
    const row = (await save()).batting[1]
    expect(row).toMatchObject({ result: '雙殺', loc: 6, traj: 'G' })
  })
  it('the batter on first and the runner put out on an infield grounder: 野選', async () => {
    const save = start([bat({}), open()])
    fireEvent.click(screen.getByRole('button', { name: /^修改第 2 個打席/ }))
    await screen.findByRole('group', { name: '打者到哪' })
    loc(/^6/); traj('G'); to('1B')
    expect(screen.getByText(/自動判斷：內野安打/)).toBeTruthy()
    runner('甲', '壘死')
    expect((await save()).batting[1]).toMatchObject({ result: '野選', loc: 6, traj: 'G' })
  })
  it('asks for what is missing, and a chip picked by hand ends the automatic result', async () => {
    const save = start([bat({}), open()])
    fireEvent.click(screen.getByRole('button', { name: /^修改第 2 個打席/ }))
    await screen.findByRole('group', { name: '打者到哪' })
    traj('L'); to('1B')
    expect(screen.getByText(/判斷不出結果：先點落點/)).toBeTruthy()
    loc(/^8/)
    expect(screen.getByText(/自動判斷：外野安打/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '二安' }))
    expect(screen.queryByText(/自動判斷/)).toBeNull()
    expect(screen.queryByRole('group', { name: '打者到哪' })).toBeNull()
    expect((await save()).batting[1]).toMatchObject({ result: '二安', loc: 8, traj: 'L' })
  })
  it('a plate appearance that already has a result is as before: no 打者到哪', async () => {
    start([bat({}), bat({ batter: '乙', order: 2, basesBefore: '1', result: '內滾', loc: 6, traj: 'G', code: 'I' })])
    fireEvent.click(screen.getByRole('button', { name: /^修改第 2 個打席/ }))
    await screen.findByText('壘上跑者')
    expect(screen.queryByRole('group', { name: '打者到哪' })).toBeNull()
  })
})

describe('修改資料: 先點擊球 on a half without a timeline', () => {
  it('works the result out from the row alone', async () => {
    // (the second row says a runner on third whom nobody put there: this half has no timeline)
    const save = start([bat({ result: '內滾', loc: 6, traj: 'G', code: 'I' }), bat({ batter: '乙', order: 2, outsBefore: 1, basesBefore: '3', result: '', loc: undefined, traj: undefined })])
    fireEvent.click(screen.getByRole('button', { name: /^修改第 2 個打席/ }))
    await screen.findByRole('group', { name: '打者到哪' })
    expect(screen.queryByText('壘上跑者')).toBeNull()
    loc(/^8/); traj('F'); to('出局')
    expect(screen.getByText(/自動判斷：外野飛球被接殺/)).toBeTruthy()
    expect((await save()).batting[1]).toMatchObject({ result: '外飛', loc: 8, traj: 'F' })
  })
})
