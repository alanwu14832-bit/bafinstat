/**
 * A finished game that waits on this device (record/waitingList) shows outside 紀錄比賽 too (2026-12-23): a dot on 紀錄 in the
 * menus, and one line where it will not go up by itself.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { WaitingLine } from '../components/layout/WaitingLine'
import { BottomNav } from '../components/layout/BottomNav'
import { Sidebar } from '../components/layout/Sidebar'
import { patchWaiting, putWaiting, rereadWaiting, type WaitingGame } from '../record/waitingList'
import { newGame } from '../record/model'
import { useDataStore } from '../store/data'

const before = useDataStore.getState()
const setCloud = (c: object) => act(() => { useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, ...c } }) })
const recorder = { configured: true, user: { id: 'u1', email: 'a@b.c' } as User, isEditor: true, role: 'recorder' as const, authReady: true }
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name) => ({ name, pos: '' }))
const w: WaitingGame = { at: '2026-12-23T03:00:00.000Z', state: newGame({ id: 'G20261223-01', date: '2026-12-23', tournament: '聯賽', opponent: '政大', homeAway: '主' }, lineup, '甲'),
  finish: { w: '', l: '', sv: '', holds: [], start: '', end: '', live: false }, seen: null, rows: null }
const mount = (path = '/') => render(<MemoryRouter initialEntries={[path]}><WaitingLine /><BottomNav /><Sidebar /></MemoryRouter>)
const line = () => screen.queryByText(/12\/23 vs 政大 還沒上傳/)
beforeEach(() => { localStorage.clear(); rereadWaiting(); setCloud(recorder) })
afterEach(() => { cleanup(); localStorage.clear(); rereadWaiting(); setCloud(before.cloud) })

describe('a game that waits on this device', () => {
  it('nothing waits: no dot, no line', () => {
    mount()
    expect(document.querySelectorAll('[data-waits-dot]')).toHaveLength(0)
    expect(line()).toBeNull()
  })

  it('it goes by itself: a dot on 紀錄 in both menus, no line', () => {
    putWaiting(w); mount()
    expect(document.querySelectorAll('[data-waits-dot]')).toHaveLength(2)
    expect(screen.getByRole('link', { name: '紀錄（有比賽還沒上傳）' })).toHaveAttribute('href', '/record')
    expect(screen.getByRole('link', { name: '紀錄比賽（有比賽還沒上傳）' })).toHaveAttribute('href', '/record')
    expect(line()).toBeNull()
  })

  it.each([[{ asks: true }, '另一台裝置也有這場的紀錄'], [{ error: '儲存比賽: 出錯' }, '沒有存成功']])('it needs the recorder (%j): a line says so, with the way there', (patch, why) => {
    putWaiting(w); patchWaiting(w.at, patch); mount('/batting')
    expect(line()).toHaveTextContent(why)
    expect(screen.getByRole('link', { name: '去處理' })).toHaveAttribute('href', '/record')
  })

  it('nobody who may save is signed in: a line, and 去登入', () => {
    putWaiting(w); setCloud({ user: null, isEditor: false, role: null }); mount('/games')
    expect(line()).toHaveTextContent('要用紀錄員帳號登入')
    expect(screen.getByRole('link', { name: '去登入' })).toHaveAttribute('href', '/record')
  })

  it('not while it is still being found out who is signed in, and not on 紀錄比賽 itself', () => {
    putWaiting(w); patchWaiting(w.at, { asks: true })
    setCloud({ user: null, isEditor: false, role: null, authReady: false }); mount(); expect(line()).toBeNull(); cleanup()
    setCloud({ ...recorder, isEditor: false, role: undefined }); mount(); expect(line()).toBeNull(); cleanup()
    setCloud(recorder); mount('/record'); expect(line()).toBeNull()
  })
})
