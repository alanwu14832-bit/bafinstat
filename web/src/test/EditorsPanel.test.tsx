import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import type { User } from '@supabase/supabase-js'

const future = new Date(Date.now() + 5 * 864e5).toISOString()
let list = [
  { email: 'me@team.tw', note: '管理員', created_at: '2026-01-01', user_id: 'u1', bound_at: '2026-01-02', invite_expires: null, role: 'admin' },
  { email: 'wait@team.tw', note: null, created_at: '2026-02-01', user_id: null, bound_at: null, invite_expires: future, role: 'player' },
]
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  listEditors: vi.fn(async () => list),
  addMember: vi.fn(async (email: string, role: string) => { list = [...list, { email, note: null, created_at: '2026-03-01', user_id: null, bound_at: null, invite_expires: future, role }]; return 'K7Q2M9XAPD' }),
  setMemberRole: vi.fn(async (email: string, role: string) => { list = list.map((e) => (e.email === email ? { ...e, role } : e)) }),
  resetEditor: vi.fn(async () => 'ZZZZZYYYYY'),
  setMemberAlbums: vi.fn(async (email: string, on: boolean) => { list = list.map((e) => (e.email === email ? { ...e, albums: on } : e)) }),
  mailInvites: vi.fn(async (invites: Array<{ email: string }>) => mailReply(invites)),
}))
// what the send-invite function answers (each test may set its own)
let mailReply: (invites: Array<{ email: string }>) => unknown = (invites) => ({ results: invites.map((x) => ({ email: x.email, ok: true })) })
const { EditorsPanel } = await import('../components/ui/EditorsPanel')
const { useDataStore } = await import('../store/data')

describe('帳號管理 with 邀請碼 and roles', () => {
  beforeEach(() => useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, configured: true, authReady: true, user: { id: 'u1', email: 'me@team.tw' } as User, isEditor: true, role: 'admin' } }))

  it('shows who is activated and who is still waiting for their code', async () => {
    render(<EditorsPanel />)
    expect(await screen.findByText('已啟用')).toBeTruthy()
    expect(screen.getByText(/等待啟用/)).toBeTruthy()
    // no 重發 for yourself
    expect(screen.queryByRole('button', { name: '重發 me@team.tw 的邀請碼' })).toBeNull()
    expect(screen.getByRole('button', { name: '重發 wait@team.tw 的邀請碼' })).toBeTruthy()
  })

  it('adding someone shows their one-time 邀請碼, and copies the whole message for them', async () => {
    const write = vi.fn(async (_text: string) => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    fireEvent.change(screen.getAllByLabelText('新帳號 email').at(-1)!, { target: { value: 'new@team.tw' } })
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: '新增' }).at(-1)!) })
    expect(await screen.findByText('K7Q2M-9XAPD')).toBeTruthy()
    expect(screen.getByText(/new@team.tw 的邀請碼/)).toBeTruthy()
    // (2026-12-22: it copied the bare code, with nothing on where to use it)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '複製要傳給 new@team.tw 的訊息' })) })
    expect(write.mock.calls[0][0]).toContain('email：new@team.tw、邀請碼：K7Q2M-9XAPD')
    expect(write.mock.calls[0][0]).toContain('最下面「更多」→「登入」')
  })

  it("shows each account's role; an admin changes someone else's, never their own", async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    expect(screen.queryByLabelText('me@team.tw 的身分')).toBeNull()
    const pick = screen.getAllByLabelText('wait@team.tw 的身分').at(-1)! as HTMLSelectElement
    expect(pick.value).toBe('player')
    await act(async () => { fireEvent.change(pick, { target: { value: 'recorder' } }) })
    expect(await screen.findByText('wait@team.tw 改成紀錄員了')).toBeTruthy()
  })

  it('可編輯相簿: shown for players and coaches once the column exists; ticking it saves', async () => {
    const before = list
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    expect(screen.queryByRole('checkbox', { name: /可編輯相簿/ })).toBeNull()   // (before the migration: no column, no box)
    document.body.innerHTML = ''
    list = [{ ...before[0], albums: false }, { ...before[1], role: 'player', albums: false }] as unknown as typeof list
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    const boxes = screen.getAllByRole('checkbox', { name: /可編輯相簿/ })
    expect(boxes).toHaveLength(1)   // the player, not the admin (who can already)
    expect(boxes[0]).toHaveAccessibleName(/可編輯相簿 ?（wait@team.tw）/)
    await act(async () => { fireEvent.click(boxes[0]) })
    expect(await screen.findByText('wait@team.tw 現在可以編輯相簿')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: /可編輯相簿/ }) as HTMLInputElement).checked).toBe(true)
    list = before
  })

  it('整批新增: a pasted list becomes one account and one 邀請碼 each, ready to copy', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const write = vi.fn(async (_text: string) => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    fireEvent.click(screen.getByRole('tab', { name: '整批新增' }))
    const area = screen.getByLabelText('要新增的 email（一行一個）') as HTMLTextAreaElement
    fireEvent.change(area, { target: { value: 'p1@team.tw 王小明 #18\nme@team.tw\n沒有信箱\nP2@team.tw' } })
    expect(screen.getByText(/1 個已經在名單裡/)).toBeTruthy()
    expect(screen.getByText(/1 行找不到 email/)).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '新增 2 個帳號' })) })
    const { addMember } = await import('../data/supabase')
    expect(addMember).toHaveBeenCalledWith('p1@team.tw', 'player', '王小明 #18')
    expect(addMember).toHaveBeenCalledWith('p2@team.tw', 'player', '')
    expect(area.value).toBe('')
    const box = screen.getByRole('region', { name: '整批新增的邀請碼' })
    expect(within(box).getAllByText('K7Q2M-9XAPD')).toHaveLength(2)
    // the message for one person, and the whole table for a spreadsheet
    const one = within(box).getByRole('button', { name: '複製要傳給 p1@team.tw 的訊息' })
    await act(async () => { fireEvent.click(one) })
    expect(write.mock.calls.at(-1)![0]).toContain('email：p1@team.tw、邀請碼：K7Q2M-9XAPD')
    expect(one.textContent).toBe('已複製')
    await act(async () => { fireEvent.click(within(box).getByRole('button', { name: '複製全部' })) })
    expect(write.mock.calls.at(-1)![0]).toBe('email\t備註\t身分\t邀請碼\np1@team.tw\t王小明 #18\t球員\tK7Q2M-9XAPD\np2@team.tw\t\t球員\tK7Q2M-9XAPD')
  })

  it('整批新增: the codes stay when the page is left and opened again; one that fails says why and stays in the box', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { addMember } = await import('../data/supabase')
    vi.mocked(addMember).mockRejectedValueOnce(new Error('這個 email 已經在名單裡'))
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    // (a fresh mount: the two codes of the last batch are still there)
    const box = screen.getByRole('region', { name: '整批新增的邀請碼' })
    expect(within(box).getAllByText('K7Q2M-9XAPD')).toHaveLength(2)
    fireEvent.click(screen.getByRole('tab', { name: '整批新增' }))
    const area = screen.getByLabelText('要新增的 email（一行一個）') as HTMLTextAreaElement
    fireEvent.change(area, { target: { value: 'x1@team.tw 甲\nx2@team.tw 乙' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '新增 2 個帳號' })) })
    expect(within(box).getByText('這個 email 已經在名單裡')).toBeTruthy()
    expect(within(box).getAllByText('K7Q2M-9XAPD')).toHaveLength(3)
    expect(area.value).toBe('x1@team.tw 甲')
    expect(screen.getByText(/新增了 1 個，1 個沒有成功/)).toBeTruthy()
    // 清除 asks first, then the codes are gone
    await act(async () => { fireEvent.click(within(box).getByRole('button', { name: '清除' })) })
    expect(screen.queryByRole('region', { name: '整批新增的邀請碼' })).toBeNull()
  })

  it('排序: the list reorders and the order is kept on this device', async () => {
    localStorage.removeItem('bafin.accounts.sort.v1')
    const { unmount } = render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    const rows = () => screen.getAllByRole('listitem').map((li) => li.textContent ?? '').filter((t) => t.includes('@team.tw'))
    expect(rows()[0]).toContain('me@team.tw')
    fireEvent.change(screen.getByLabelText('帳號排序'), { target: { value: 'new' } })
    expect(rows().at(-1)).toContain('me@team.tw')
    expect(localStorage.getItem('bafin.accounts.sort.v1')).toBe('new')
    unmount()
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    expect((screen.getByLabelText('帳號排序') as HTMLSelectElement).value).toBe('new')
    localStorage.removeItem('bafin.accounts.sort.v1')
  })

  it('邀請碼自動寄信: a new account gets its letter, a missing setup says so, and the box can be unticked (2026-12-09)', async () => {
    localStorage.removeItem('bafin.accounts.mail.v1')
    const { mailInvites } = await import('../data/supabase')
    render(<EditorsPanel />)
    await screen.findAllByText('已啟用')
    fireEvent.change(screen.getAllByLabelText('新帳號 email').at(-1)!, { target: { value: 'mail1@team.tw' } })
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: '新增' }).at(-1)!) })
    expect(await screen.findByText('已寄出')).toBeTruthy()
    expect(vi.mocked(mailInvites)).toHaveBeenLastCalledWith([{ email: 'mail1@team.tw', code: 'K7Q2M9XAPD', role: '球員' }], expect.objectContaining({ url: expect.stringMatching(/^https:/) }))
    expect(screen.getByText(/已寄到 mail1@team.tw/)).toBeTruthy()
    // the function not set up yet: the hint, and the code to copy as before
    mailReply = () => ({ off: 'missing' })
    fireEvent.change(screen.getAllByLabelText('新帳號 email').at(-1)!, { target: { value: 'mail2@team.tw' } })
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: '新增' }).at(-1)!) })
    expect(await screen.findByText(/自動寄信還沒設定/)).toBeTruthy()
    expect(screen.getByRole('button', { name: '寄邀請信給 mail2@team.tw' })).toBeTruthy()
    // unticked: nothing is mailed, the choice is kept
    const calls = vi.mocked(mailInvites).mock.calls.length
    fireEvent.click(screen.getByLabelText('新增後自動寄邀請信'))
    expect(localStorage.getItem('bafin.accounts.mail.v1')).toBe('0')
    fireEvent.change(screen.getAllByLabelText('新帳號 email').at(-1)!, { target: { value: 'mail3@team.tw' } })
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: '新增' }).at(-1)!) })
    expect(vi.mocked(mailInvites).mock.calls.length).toBe(calls)
    localStorage.removeItem('bafin.accounts.mail.v1')
    mailReply = (invites) => ({ results: invites.map((x) => ({ email: x.email, ok: true })) })
  })

  it('a recorder (not an admin) does not see the account list', () => {
    useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, role: 'recorder' } })
    const { container } = render(<EditorsPanel />)
    expect(container.textContent).toBe('')
  })
})
