import { describe, expect, it } from 'vitest'
import { errorText, isOffline } from './errorText'

describe('what went wrong, in the reader\'s words', () => {
  it.each(['TypeError: Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'AbortError: The user aborted a request.', 'signal timed out', 'The operation timed out.'])('%s is no network', (m) => {
    expect(errorText(new Error(m))).toBe('沒有網路')
  })
  it('a database that took too long, or said no, is not', () => {
    for (const m of ['canceling statement due to statement timeout', '儲存比賽: 你的帳號不在紀錄員名單', 'Invalid login credentials']) { expect(isOffline(new Error(m)), m).toBe(false); expect(errorText(new Error(m))).toBe(m) }
  })
})
