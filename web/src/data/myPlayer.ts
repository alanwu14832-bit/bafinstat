/**
 * 帳號對應球員 (2026-12-04, the user's ask: 「哪個球員登入就是直接顯示誰的頁面」): which roster player a signed-in account is.
 * The 對應球員 an admin picked in 帳號管理 wins; without one (or before that migration) the account's 備註 is read — a roster
 * name written in it (the longest, so 王小明 beats 王小), else a 背號 「#18」 that one player wears. Anything unclear: nobody.
 */
import type { Player } from './types'

export interface AccountInfo { player: string | null; note: string | null }

export function accountPlayer(account: AccountInfo | null | undefined, roster: Array<Pick<Player, 'name' | 'number'>>): string | null {
  if (!account) return null
  const names = roster.map((p) => p.name).filter(Boolean)
  const picked = account.player?.trim()
  if (picked && names.includes(picked)) return picked
  const note = account.note?.trim()
  if (!note) return null
  const inNote = names.filter((n) => n.length >= 2 && note.includes(n))
  if (inNote.length) {
    const longest = Math.max(...inNote.map((n) => n.length))
    const best = [...new Set(inNote.filter((n) => n.length === longest))]
    return best.length === 1 ? best[0] : null
  }
  const num = note.match(/#\s*(\d{1,3})(?!\d)/)?.[1]
  if (num) {
    const wearing = roster.filter((p) => String(p.number ?? '').trim() === num)
    if (wearing.length === 1) return wearing[0].name
  }
  return null
}
