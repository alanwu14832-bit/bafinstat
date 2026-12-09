import { describe, expect, it } from 'vitest'
import { readEditorSort, sortEditors, type Editor } from './editors'

const now = new Date('2026-12-09T00:00:00Z')
const list: Editor[] = [
  { email: 'c@x.tw', note: '投手 #18 王小明', created_at: '2026-10-01', role: 'player', user_id: 'u1' },
  { email: 'a@x.tw', note: '', created_at: '2026-12-01', role: 'admin', user_id: 'u2' },
  { email: 'b@x.tw', note: '紀錄組', created_at: '2026-11-01', role: 'recorder', user_id: null, invite_expires: '2026-12-20' },
  { email: 'd@x.tw', note: '捕手 #2 陳大同', created_at: '2026-11-15', role: 'player', user_id: null, invite_expires: '2026-11-20' },
]
const emails = (l: Editor[]) => l.map((e) => e.email)

describe('帳號管理的排序 (2026-12-09)', () => {
  it('新增時間 both ways, 身分 with 管理者 first, email', () => {
    expect(emails(sortEditors(list, 'old'))).toEqual(['c@x.tw', 'b@x.tw', 'd@x.tw', 'a@x.tw'])
    expect(emails(sortEditors(list, 'new'))).toEqual(['a@x.tw', 'd@x.tw', 'b@x.tw', 'c@x.tw'])
    expect(emails(sortEditors(list, 'role')).slice(0, 2)).toEqual(['a@x.tw', 'b@x.tw'])
    expect(emails(sortEditors(list, 'email'))).toEqual(['a@x.tw', 'b@x.tw', 'c@x.tw', 'd@x.tw'])
  })
  it('備註 with an empty one last; 狀態 puts the expired code first, then the waiting one', () => {
    expect(emails(sortEditors(list, 'note')).at(-1)).toBe('a@x.tw')
    expect(emails(sortEditors(list, 'state', { now }))).toEqual(['d@x.tw', 'b@x.tw', 'a@x.tw', 'c@x.tw'])
  })
  it('對應球員 by the name given, the unmatched last; the list itself is left alone', () => {
    const playerOf = (e: Editor) => ({ 'c@x.tw': '王小明', 'd@x.tw': '陳大同' } as Record<string, string>)[e.email] ?? ''
    expect(emails(sortEditors(list, 'player', { playerOf })).slice(2)).toEqual(['a@x.tw', 'b@x.tw'])
    expect(emails(list)).toEqual(['c@x.tw', 'a@x.tw', 'b@x.tw', 'd@x.tw'])
  })
  it('a stored order that is not one reads as 舊到新', () => {
    expect(readEditorSort('role')).toBe('role')
    expect(readEditorSort('x')).toBe('old')
    expect(readEditorSort(null)).toBe('old')
  })
})
