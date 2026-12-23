/**
 * 2026-12-22 (a check of the site at a game): an iPad left open at an early inning, touched once after another device had
 * gone on with the game, wrote its old progress and its fewer plate appearances over the newer ones. And at a field
 * without signal, a save that failed waited for the next tap, while 結束比賽 failed behind its own sheet without a word.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import type { GameEdit } from '../data/edit'
import type { BattingPA, PitchingPA } from '../data/types'
import type { RecordState } from '../record/model'

// ---- a stand-in for the cloud: one game's progress (record_drafts) and its rows
const net = { down: false, loseAnswer: false }
let draft: { at: string; by: string; state: RecordState } | null = null
let rows: { batting: BattingPA[]; pitching: PitchingPA[] } = { batting: [], pitching: [] }
const wire = () => { if (net.down) throw new Error('TypeError: Failed to fetch') }
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchDraftHead: async () => { wire(); return draft && { at: draft.at, by: draft.by, stateAt: draft.state.updatedAt ?? null, device: draft.state.device ?? null } },
  saveCloudDraft: async (_id: string, state: RecordState, _email: string, copy: { at: string; seen?: string | null }) => {
    wire()
    if (copy.seen && draft?.at !== copy.seen) return 'moved'
    draft = { at: copy.at, by: '小明', state }
    if (net.loseAnswer) { net.loseAnswer = false; throw new Error('TypeError: Load failed') }
    return true
  },
  fetchCloudGame: async () => { wire(); return { batting: rows.batting, pitching: rows.pitching } },
  listCloudDrafts: async () => { wire(); return draft ? [{ game_id: draft.state.game.id, state: draft.state, updated_at: draft.at, updated_by: draft.by }] : [] },
  deleteCloudDraft: async () => { wire(); draft = null },
}))

import { RecordPage } from '../pages/Record'
import { useDataStore } from '../store/data'
import { readDraft, writeDraft } from '../record/draft'
import { setSeen } from '../record/oneDevice'
import { commitPA, defaultPlan, newGame } from '../record/model'
import { answered } from './answered'

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = { id: 'G20261222-01', date: '2026-12-22', tournament: '聯賽', opponent: '政大', homeAway: '主' as const }
/** their batters retired one after another: `n` plate appearances in */
const played = (n: number, at: string): RecordState => {
  let s = newGame(game, lineup, '甲')
  for (let i = 0; i < n; i++) s = commitPA({ ...s, pitches: ['S', 'IP'] }, defaultPlan({ ...s, pitches: ['S', 'IP'] }, '一安'))
  return { ...answered(s), updatedAt: at }
}
const saveGame = vi.fn(async (edit: GameEdit) => { wire(); rows = { batting: edit.batting, pitching: edit.pitching }; return [] })
const open = (s: RecordState) => {
  writeDraft(s)
  render(<MemoryRouter initialEntries={['/record']}><Routes><Route path="/record" element={<RecordPage />} /><Route path="/games" element={<p>比賽頁</p>} /></Routes></MemoryRouter>)
}
const ball = () => fireEvent.click(screen.getByRole('button', { name: /^壞球/ }))
const before = useDataStore.getState().cloud
beforeEach(() => {
  net.down = false; net.loseAnswer = false; draft = null; rows = { batting: [], pitching: [] }
  setSeen(null); saveGame.mockClear()
  useDataStore.setState({ saveGame, cloud: { ...before, configured: true, status: 'ready', user: { id: 'u1', email: 'a@b.c' } as User, isEditor: true, role: 'recorder' } })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => { cleanup(); writeDraft(null); setSeen(null); useDataStore.setState({ cloud: before }); vi.restoreAllMocks() })

describe('one game, two devices', { timeout: 20_000 }, () => {
  it('stops as soon as another device has gone on, writes nothing over it, and can go on from there', async () => {
    open(played(1, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    expect(rows.pitching).toHaveLength(1)
    expect(draft?.state.pitching).toHaveLength(1)

    // the other device: 接續, and three more batters
    const theirs = { ...played(4, '2026-12-22T05:20:00.000Z'), device: 'the-other-one' }
    draft = { at: '2026-12-22T05:20:01.000Z', by: '小華', state: theirs }
    rows = { batting: [], pitching: theirs.pitching }
    saveGame.mockClear()

    ball()
    await wait(1200)
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(screen.getByText(/小華/)).toBeInTheDocument()
    expect(draft).toMatchObject({ by: '小華' })
    expect(rows.pitching).toHaveLength(4)
    expect(saveGame).not.toHaveBeenCalled()

    // going on from the other one's: loaded, and only looking writes nothing
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '接續另一台的紀錄' })) })
    await wait(1200)
    expect(readDraft()?.pitching).toHaveLength(4)
    expect(draft).toMatchObject({ by: '小華' })
    expect(saveGame).not.toHaveBeenCalled()
    // the first tap takes the game over
    ball()
    await wait(1200)
    expect(draft).toMatchObject({ by: '小明', state: { pitches: ['B'] } })
    expect(draft?.state.pitching).toHaveLength(4)
  })

  it('a plate appearance sent from the old device does not reach the rows either', async () => {
    open(played(1, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    // (the other device's copy of the progress has not arrived, but its plate appearances have)
    rows = { batting: [], pitching: played(4, '').pitching }
    saveGame.mockClear()
    ball(); ball(); ball(); ball()   // ball four: the result opens by itself
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^送出/ })) })
    await wait(4400)   // (it looks again a moment later: a device taking the game over writes its progress last)
    expect(screen.getByText('雲端比這台多 2 個打席')).toBeInTheDocument()
    expect(rows.pitching).toHaveLength(4)
    expect(saveGame).not.toHaveBeenCalled()
  })

  it('a game finished on another device does not go back to 進行中, unless the recorder says so', async () => {
    open(played(2, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    expect(draft).not.toBeNull()
    draft = null
    ball()
    await wait(1200)
    expect(screen.getByText('這場已經在另一台裝置結束')).toBeInTheDocument()
    expect(draft).toBeNull()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '用這台繼續記' })) })
    await wait(300)
    expect(draft).toMatchObject({ state: { pitches: ['B'] } })
    expect(screen.queryByText('這場已經在另一台裝置結束')).toBeNull()
  })

  it('taking a play back on this device is no other device', async () => {
    open(played(2, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    ball(); ball(); ball(); ball()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^送出/ })) })
    await wait(1200)
    expect(rows.pitching).toHaveLength(3)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '復原上一步' })) })
    await wait(1200)
    expect(rows.pitching).toHaveLength(2)
    expect(screen.queryByText('這份紀錄進度比雲端舊')).toBeNull()
  })
})

describe('no signal at the field', { timeout: 20_000 }, () => {
  it('says so, and goes by itself once the connection is back', async () => {
    open(played(1, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    net.down = true
    ball()
    await wait(1200)
    expect(screen.getByText('沒有網路：紀錄存在這台裝置，連上後會自動同步')).toBeInTheDocument()
    expect(draft?.state.pitches).toEqual([])
    net.down = false
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await wait(50)
    expect(draft?.state.pitches).toEqual(['B'])
    expect(screen.getByText(/已同步到雲端/)).toBeInTheDocument()
  })

  it('a save that went in while its answer got lost is still this device\'s own', async () => {
    open(played(1, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    net.loseAnswer = true
    ball()
    await wait(1200)
    expect(screen.getByText(/^沒有網路：/)).toBeInTheDocument()
    ball()
    await wait(1200)
    expect(draft?.state.pitches).toEqual(['B', 'B'])
    expect(screen.queryByText('另一台裝置接著記了這場')).toBeNull()
  })

  it('結束比賽 without a connection says so in its own sheet; the next try saves', async () => {
    open(played(1, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    const sheet = screen.getByRole('dialog', { name: '結束比賽' })
    net.down = true
    await act(async () => { fireEvent.click(within(sheet).getByRole('button', { name: '儲存並結束' })) })
    expect(within(sheet).getByRole('alert')).toHaveTextContent('沒有網路，還沒存到雲端')
    expect(readDraft()).not.toBeNull()
    net.down = false
    await act(async () => { fireEvent.click(within(sheet).getByRole('button', { name: '再試一次' })) })
    await wait(50)
    expect(screen.getByText('比賽頁')).toBeInTheDocument()
    expect(readDraft()).toBeNull()
    expect(draft).toBeNull()
  })

  it('結束比賽 says when a decided game has no 勝投 or 敗投 yet, and saves either way', async () => {
    // four hits off our pitcher: one run in, we are behind
    open(played(4, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    const sheet = screen.getByRole('dialog', { name: '結束比賽' })
    expect(within(sheet).getByText('敗投還沒選')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: '儲存並結束' })).toBeEnabled()
    fireEvent.change(within(sheet).getAllByRole('combobox')[1], { target: { value: '甲' } })
    expect(within(sheet).queryByText(/還沒選/)).toBeNull()
  })

  it('結束比賽 on the old device does not finish the game with its own few plate appearances', async () => {
    open(played(1, '2026-12-22T05:00:00.000Z'))
    await wait(1200)
    const theirs = { ...played(4, '2026-12-22T05:20:00.000Z'), device: 'the-other-one' }
    draft = { at: '2026-12-22T05:20:01.000Z', by: '小華', state: theirs }
    rows = { batting: [], pitching: theirs.pitching }
    saveGame.mockClear()
    fireEvent.click(screen.getByRole('button', { name: '結束比賽' }))
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog', { name: '結束比賽' })).getByRole('button', { name: '儲存並結束' })) })
    expect(screen.getByText('另一台裝置接著記了這場')).toBeInTheDocument()
    expect(saveGame).not.toHaveBeenCalled()
    expect(rows.pitching).toHaveLength(4)
  })
})
