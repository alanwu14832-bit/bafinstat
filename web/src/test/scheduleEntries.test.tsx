/**
 * 賽程 on a device whose list is an old one (2026-12-23, found while 「沒網路也打得開紀錄比賽」 was being checked): the page
 * opens with the games as this device last read them. An entry marked 已取消 or taken out from such a list was written the
 * way a game is, with no plate appearances: a game another device had recorded since would have lost all of them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import type { Dataset, Game } from '../data/types'

const cloud = vi.hoisted(() => ({ games: {} as Record<string, { game: unknown; batting: unknown[]; pitching: unknown[] }>, writes: [] as string[], down: false, lose: false }))
const wire = () => { if (cloud.down) throw new Error('TypeError: Failed to fetch') }
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchCloudGame: async (id: string) => { wire(); return cloud.games[id] ?? { batting: [], pitching: [] } },
  deleteCloudGame: async (id: string) => { wire(); cloud.writes.push(`delete ${id}`); delete cloud.games[id] },
  pushCloudDataset: async (ds: Dataset, mode: string) => {
    wire()
    const g = ds.games[0]
    if (mode === 'append' && cloud.games[g.id]) return { games: 0, skipped: 1, dropped: [] }
    cloud.writes.push(`${mode} ${g.id} ${g.opponent}${g.status === 'cancelled' ? ' cancelled' : ''}`)
    cloud.games[g.id] = { game: g, batting: ds.batting, pitching: ds.pitching }
    if (cloud.lose) { cloud.lose = false; throw new Error('TypeError: Load failed') }
    return { games: 1, skipped: 0, dropped: [] }
  },
}))
import { ScheduleSection } from '../pages/Schedule'
import { useDataStore } from '../store/data'

const ID = 'G20261225-01'
const entry: Game = { id: ID, date: '2026-12-25', time: '14:30', tournament: '聯賽', opponent: '政治', homeAway: '主', status: 'scheduled' }
const recorded = () => ({ game: { ...entry, status: undefined }, batting: [{ gameId: ID }, { gameId: ID }], pitching: [{ gameId: ID }] })
const before = useDataStore.getState()
const loadCloud = async () => { wire(); useDataStore.setState({ base: { ...useDataStore.getState().base, games: Object.values(cloud.games).map((g) => g.game as Game) } }) }
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve() })
const press = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })) }); await settle() }
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T03:00:00.000Z') })
  Object.assign(cloud, { games: {}, writes: [], down: false, lose: false })
  useDataStore.setState({ loadCloud, base: { roster: [], games: [entry], batting: [], pitching: [], fielding: [] },
    cloud: { ...before.cloud, configured: true, status: 'ready', user: { id: 'u1', email: 'a@b.c' } as User, isEditor: true, role: 'recorder', authReady: true } })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => { cleanup(); useDataStore.setState({ cloud: before.cloud, base: before.base, loadCloud: before.loadCloud }); vi.restoreAllMocks(); vi.useRealTimers() })
const mount = async () => { render(<MemoryRouter><ScheduleSection /></MemoryRouter>); await settle() }

describe('an entry that has been recorded since', () => {
  it.each(['標記為取消', '刪除', '儲存'])('%s writes nothing, and says why', async (button) => {
    cloud.games[ID] = recorded()
    await mount()
    await press('編輯'); await press(button)
    expect(cloud.writes).toEqual([])
    expect(cloud.games[ID].batting).toHaveLength(2)
    expect(screen.getByRole('alert')).toHaveTextContent('這場已經有比賽紀錄了，賽程沒有改')
    expect(screen.queryByText('vs 政治')).toBeNull()   // (the list is read again)
  })

  it('without a network nothing is written on a check that never came back', async () => {
    cloud.games[ID] = recorded(); cloud.down = true
    await mount()
    await press('編輯'); await press('標記為取消')
    expect(cloud.writes).toEqual([])
    expect(screen.getByRole('alert')).toHaveTextContent('沒有網路')
  })
})

describe('an entry that is still one', () => {
  it('is changed, called off and taken out as before', async () => {
    cloud.games[ID] = { game: entry, batting: [], pitching: [] }
    await mount()
    await press('編輯'); type('場地', '亞太主'); await press('儲存')
    await press('編輯'); await press('標記為取消')
    await press('編輯'); await press('刪除')
    expect(cloud.writes).toEqual([`upsert ${ID} 政治`, `upsert ${ID} 政治 cancelled`, `delete ${ID}`])
  })
})

describe('a new entry', () => {
  const fill = async (opponent: string) => { await mount(); await press('新增賽程'); type('日期', '2026-12-25'); type('對手', opponent) }

  it('never goes over a game this device had not heard of: it takes the next number', async () => {
    useDataStore.setState({ base: { ...useDataStore.getState().base, games: [] } })
    cloud.games[ID] = recorded()
    await fill('東吳'); await press('儲存')
    expect(cloud.writes).toEqual(['append G20261225-02 東吳'])
    expect(cloud.games[ID].batting).toHaveLength(2)
  })

  it('sent again after its answer got lost, it is there once', async () => {
    useDataStore.setState({ base: { ...useDataStore.getState().base, games: [] } })
    cloud.lose = true
    await fill('東吳'); await press('儲存')
    expect(screen.getByRole('alert')).toHaveTextContent('沒有網路')
    await press('儲存')
    expect(cloud.writes).toEqual([`append ${ID} 東吳`])
    expect(Object.keys(cloud.games)).toEqual([ID])
  })
})
