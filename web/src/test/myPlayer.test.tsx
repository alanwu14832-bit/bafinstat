/** 帳號對應球員 (2026-12-04): a signed-in player opens the 球員 page on himself; 帳號管理 picks who each account is. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { accountPlayer } from '../data/myPlayer'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'

let account: { player: string | null; note: string | null } | null = null
let list = [
  { email: 'me@team.tw', note: '管理員', created_at: '2026-01-01', user_id: 'u1', bound_at: '2026-01-02', invite_expires: null, role: 'admin', player: null as string | null },
  { email: 'p@team.tw', note: '王小明 #18', created_at: '2026-02-01', user_id: 'u2', bound_at: '2026-02-02', invite_expires: null, role: 'player', player: null as string | null },
]
const setMemberPlayer = vi.fn(async (email: string, player: string) => { list = list.map((e) => (e.email === email ? { ...e, player: player || null } : e)) })
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchMyAccount: vi.fn(async () => account),
  listEditors: vi.fn(async () => list),
  setMemberPlayer: (email: string, player: string) => setMemberPlayer(email, player),
}))
const { PlayersPage } = await import('../pages/Players')
const { EditorsPanel } = await import('../components/ui/EditorsPanel')
const { useDataStore } = await import('../store/data')

const roster = [{ name: '王小明', number: '18' }, { name: '王小', number: '7' }, { name: '李大華', number: '18' }, { name: '陳一', number: '5' }]

describe('which player an account is', () => {
  it('the admin\'s pick wins; else a roster name in the 備註 (the longest), else a 背號 one player wears', () => {
    expect(accountPlayer({ player: '陳一', note: '王小明' }, roster)).toBe('陳一')
    expect(accountPlayer({ player: null, note: '投手 王小明' }, roster)).toBe('王小明')
    expect(accountPlayer({ player: null, note: '#5' }, roster)).toBe('陳一')
    // two players wear 18, and a name not on the roster names nobody
    expect(accountPlayer({ player: null, note: '#18' }, roster)).toBeNull()
    expect(accountPlayer({ player: '別人', note: '紀錄組' }, roster)).toBeNull()
    expect(accountPlayer(null, roster)).toBeNull()
  })
})

const signIn = (role: 'player' | 'admin', id = 'u2', email = 'p@team.tw') => useDataStore.setState({
  base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS,
  cloud: { ...useDataStore.getState().cloud, configured: true, authReady: true, user: { id, email } as User, isEditor: role === 'admin', role },
})
afterEach(() => { cleanup(); try { localStorage.clear() } catch { /* none */ } })

describe('球員 opens on the signed-in player', () => {
  const names = SEED_DATASET.roster.map((p) => p.name)
  const shown = () => (screen.getByRole('button', { name: /換球員/ }).textContent ?? '')
  const page = (url: string) => render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/players" element={<PlayersPage />} /></Routes></MemoryRouter>)

  it('his own page over the one this device looked at last; a link still wins', async () => {
    localStorage.setItem('bafin.players.last.v1', names[3])
    account = { player: names[5], note: null }
    signIn('player')
    page('/players')
    await waitFor(() => expect(shown()).toContain(names[5]))
    cleanup()
    page(`/players?player=${encodeURIComponent(names[2])}`)
    await act(async () => {})
    expect(shown()).toContain(names[2])
  })
})

describe('帳號管理: 對應球員', () => {
  it('each account has a picker; 自動 names who the 備註 points to', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    signIn('admin', 'u1', 'me@team.tw')
    useDataStore.setState({ base: { ...SEED_DATASET, roster: roster.map((p) => ({ ...p })) } })
    render(<EditorsPanel />)
    const pick = await screen.findByLabelText('p@team.tw 的對應球員') as HTMLSelectElement
    expect(pick.value).toBe('')
    expect(pick.options[0].textContent).toBe('自動：王小明')
    await act(async () => { fireEvent.change(pick, { target: { value: '陳一' } }) })
    expect(setMemberPlayer).toHaveBeenCalledWith('p@team.tw', '陳一')
    expect(await screen.findByText('p@team.tw 對應到 陳一')).toBeTruthy()
  })
})
