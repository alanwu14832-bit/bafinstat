/**
 * 修改資料 left open on a second iPad (2026-12-23): it used to save the whole game as it was when the editor opened. The
 * real game page and editor against a stand-in cloud: what was recorded meanwhile stays, and a game still being recorded
 * asks before plate appearances are put in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import type { Dataset } from '../data/types'
import type { GameEdit } from '../data/edit'

const net = vi.hoisted(() => ({ down: false }))
const cloud = vi.hoisted(() => ({ game: null as unknown }))
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchCloudEdit: async () => { if (net.down) throw new Error('TypeError: Failed to fetch'); return cloud.game && copy(cloud.game) },
  pushCloudDataset: async (ds: Dataset) => { if (net.down) throw new Error('TypeError: Failed to fetch'); cloud.game = copy({ game: ds.games[0], batting: ds.batting, pitching: ds.pitching, fielding: ds.fielding }); return { games: 1, skippedRegistrations: false, dropped: [] } },
}))

import { GamePage } from '../pages/GamePage'
import { useDataStore } from '../store/data'
import { normalizeGameEdit } from '../data/edit'
import { setLiveGameIds } from '../data/liveGames'
import { commitPA, defaultPlan, newGame, toGameEdit } from '../record/model'
import { answered } from './answered'

const ID = 'G20261222-01'
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const at = (n: number, extra: object = {}): GameEdit => {
  let s = newGame({ id: ID, date: '2026-12-22', tournament: '聯賽', opponent: '政大', homeAway: '主' }, lineup, '甲')
  for (let i = 0; i < n; i++) s = commitPA({ ...s, pitches: ['S', 'IP'] }, defaultPlan({ ...s, pitches: ['S', 'IP'] }, '一安'))
  const { games, batting, pitching, fielding } = normalizeGameEdit([], toGameEdit(answered(s), extra)).fragment
  return copy({ game: games[0], batting, pitching, fielding })
}
const now = () => cloud.game as GameEdit
const site = (e: GameEdit): Dataset => ({ roster: lineup.map((l) => ({ name: l.name })), games: [e.game], batting: e.batting, pitching: e.pitching, fielding: e.fielding })
const before = useDataStore.getState()
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
let asked: string[] = [], answer = true
const open = async () => {
  render(<MemoryRouter initialEntries={[`/games/${ID}`]}><Routes><Route path="/games/:id" element={<GamePage />} /></Routes></MemoryRouter>)
  await wait(50)
  await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /修改資料/ })[0]) })
  // (the editor's file is fetched when it is first opened)
  await screen.findByRole('button', { name: /^儲存修改/ }, { timeout: 10_000 })
}
const save = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^儲存修改/ })) }); await wait(50) }
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
beforeEach(() => {
  asked = []; answer = true; net.down = false
  const e = at(4); cloud.game = e
  useDataStore.setState({
    base: site(copy(e)), loadCloud: async () => { useDataStore.setState({ base: site(copy(now())) }) },
    cloud: { ...before.cloud, configured: true, status: 'ready', user: { id: 'u1', email: 'a@b.c' } as User, isEditor: true, role: 'recorder' },
  })
  vi.spyOn(window, 'confirm').mockImplementation((t) => { asked.push(String(t)); return answer })
  Element.prototype.scrollIntoView ??= () => {}
})
afterEach(() => { cleanup(); setLiveGameIds([]); localStorage.removeItem(`bafin.gameEdit.v1.${ID}`); useDataStore.setState({ base: before.base, cloud: before.cloud, loadCloud: before.loadCloud }); vi.restoreAllMocks() })

describe('修改資料 on a second device', () => {
  it('keeps the plate appearances and the finish recorded since it was opened', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /比賽資訊/ }))
    type('備註', '球速已補')
    cloud.game = at(9, { winningPitcher: '甲', endTime: '11:20' })
    await save()
    expect(now().pitching).toHaveLength(9)
    expect(now().game).toMatchObject({ winningPitcher: '甲', endTime: '11:20', note: '球速已補' })
    expect(screen.getByText('已儲存。這場在你修改的時候又記了 5 個打席，都一起留著。')).toBeInTheDocument()
    expect(asked).toEqual([])
  })

  it('says it is not saved without a connection, and keeps the changes', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /比賽資訊/ }))
    type('備註', '球速已補')
    net.down = true
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('沒有網路，還沒儲存')
    expect(now().game.note).toBeUndefined()
    net.down = false
    await save()
    expect(now().game.note).toBe('球速已補')
  })

  it('asks when the game was taken away meanwhile', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /比賽資訊/ }))
    type('備註', '球速已補')
    cloud.game = null; answer = false
    await save()
    expect(asked.at(-1)).toContain('這場在你修改的時候被刪除了')
    expect(cloud.game).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent('還沒儲存')
  })

  it('asks once before a plate appearance is put into a game still being recorded', async () => {
    await open()
    act(() => setLiveGameIds([ID]))
    fireEvent.click(screen.getByRole('tab', { name: /我隊投球/ }))
    answer = false
    fireEvent.click(screen.getByRole('button', { name: '在最後新增一個打席' }))
    expect(asked.at(-1)).toContain('這場還在紀錄中')
    expect(screen.getByRole('tab', { name: /我隊投球/ })).toHaveTextContent('4')
    answer = true
    fireEvent.click(screen.getByRole('button', { name: '在最後新增一個打席' }))
    expect(screen.getByRole('tab', { name: /我隊投球/ })).toHaveTextContent('5')
  })
})
