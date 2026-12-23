/**
 * 2026-12-22 (a check of the site at a game): unlocking the iPad closed 紀錄比賽. The sign-in client speaks up each time
 * the screen comes back and each time it renews the session, and every one of those took the account's role away until
 * the database had answered: the gate closed the page, and the play being filled in was gone. The same account now keeps
 * its pages; only an answer from the database changes what the site knows of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useEffect } from 'react'
import type { User } from '@supabase/supabase-js'

const claim = vi.fn<(code?: string) => Promise<string | null>>()
const role = vi.fn<() => Promise<string | null>>()
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  claimEditor: (code?: string) => claim(code),
  fetchMyRole: () => role(),
  fetchCanEditAlbums: async () => false,
  currentUser: async () => useDataStore.getState().cloud.user,
}))
import { RequireLevel } from '../components/layout/Gate'
import { useDataStore } from '../store/data'

const user = (id = 'u1', at = 1) => ({ id, email: 'a@b.c', last_sign_in_at: String(at) }) as unknown as User
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 0)))
const cloud = () => useDataStore.getState().cloud
const before = cloud()
beforeEach(() => {
  claim.mockReset().mockResolvedValue('ok'); role.mockReset().mockResolvedValue('recorder')
  localStorage.removeItem('bafin.role.v1')
  useDataStore.setState({ cloud: { ...before, configured: true, authReady: true, status: 'ready', user: null, isEditor: false, role: null, access: null } })
})
afterEach(() => { cleanup(); useDataStore.setState({ cloud: before }) })

describe('the screen comes back, the session is renewed', () => {
  it('leaves the page open, without taking the role away while the database is asked', async () => {
    const mounts = vi.fn(), leaves = vi.fn()
    const Page = () => { useEffect(() => { mounts(); return leaves }, []); return <p>紀錄中</p> }
    render(<MemoryRouter><RequireLevel level={2}><Page /></RequireLevel></MemoryRouter>)
    act(() => useDataStore.getState().setCloudUser(user()))
    await settle()
    expect(screen.getByText('紀錄中')).toBeInTheDocument()

    // back from the lock screen: the same account is announced again, and this time the answer takes a while
    let answer: (v: string) => void = () => undefined
    claim.mockImplementationOnce(() => new Promise((r) => { answer = r }))
    act(() => useDataStore.getState().setCloudUser(user('u1', 2)))
    expect(cloud()).toMatchObject({ role: 'recorder', isEditor: true })
    expect(cloud().user?.last_sign_in_at).toBe('2')
    await act(async () => { answer('ok') })
    await settle()
    expect(mounts).toHaveBeenCalledTimes(1)
    expect(leaves).not.toHaveBeenCalled()
  })

  it('a check that gets no answer (no signal, a session not renewed yet) changes nothing', async () => {
    act(() => useDataStore.getState().setCloudUser(user())); await settle()
    claim.mockRejectedValueOnce(new Error('TypeError: Failed to fetch'))
    act(() => useDataStore.getState().setCloudUser(user('u1', 2))); await settle()
    expect(cloud()).toMatchObject({ role: 'recorder', isEditor: true })
    claim.mockResolvedValueOnce('not_signed_in')
    act(() => useDataStore.getState().setCloudUser(user('u1', 3))); await settle()
    expect(cloud()).toMatchObject({ role: 'recorder', isEditor: true })
    // the role's own request failing is no answer either (it used to read as 管理者)
    role.mockRejectedValueOnce(new Error('TypeError: Failed to fetch'))
    act(() => useDataStore.getState().setCloudUser(user('u1', 4))); await settle()
    expect(cloud().role).toBe('recorder')
  })

  it('a clear no takes the access away; a no asked for before a newer yes does not', async () => {
    act(() => useDataStore.getState().setCloudUser(user())); await settle()
    claim.mockResolvedValueOnce('not_listed')
    act(() => useDataStore.getState().setCloudUser(user('u1', 2))); await settle()
    expect(cloud()).toMatchObject({ role: null, isEditor: false, access: 'not_listed' })

    // the check on arrival is slow, the 邀請碼 goes in meanwhile, and only then the slow 「還沒啟用」 arrives
    let late: (v: string) => void = () => undefined
    claim.mockImplementationOnce(() => new Promise((r) => { late = r }))
    act(() => useDataStore.getState().setCloudUser(user('u2')))
    await act(async () => { expect(await useDataStore.getState().claimWithCode('K7Q2M9XAPD')).toBe('ok') })
    expect(cloud()).toMatchObject({ role: 'recorder', isEditor: true })
    await act(async () => { late('need_code') }); await settle()
    expect(cloud()).toMatchObject({ role: 'recorder', isEditor: true })
  })
})

describe('the page opened again with a bad signal', () => {
  it('starts from what this device knew of the account, until signing out', async () => {
    act(() => useDataStore.getState().setCloudUser(user())); await settle()
    // a new page: nothing known in memory, the check never answers
    useDataStore.setState({ cloud: { ...cloud(), user: null, isEditor: false, role: null } })
    claim.mockRejectedValue(new Error('TypeError: Failed to fetch'))
    act(() => useDataStore.getState().setCloudUser(user())); await settle()
    expect(cloud()).toMatchObject({ role: 'recorder', isEditor: true })
    // another account on the same device starts from nothing
    act(() => useDataStore.getState().setCloudUser(user('u9')))
    expect(cloud().role).toBeUndefined()
    await settle()
    expect(cloud()).toMatchObject({ role: null, isEditor: false })
    // signed out: forgotten
    claim.mockResolvedValue('ok')
    act(() => useDataStore.getState().setCloudUser(user())); await settle()
    expect(localStorage.getItem('bafin.role.v1')).toContain('recorder')
    act(() => useDataStore.getState().setCloudUser(null))
    expect(localStorage.getItem('bafin.role.v1')).toBeNull()
    expect(cloud()).toMatchObject({ user: null, role: null, isEditor: false })
  })
})
