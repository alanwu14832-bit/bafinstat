import { useEffect, useMemo, useState } from 'react'
import { ARCHIVE } from '../config/archive'
import { fetchMyAccount } from '../data/supabase'
import { accountPlayer, type AccountInfo } from '../data/myPlayer'
import type { Player } from '../data/types'
import { useDataStore } from '../store/data'

// one read per account (and role: a 邀請碼 used on this visit binds the row) while the site stays open
let cache: { key: string; account: AccountInfo | null } | null = null

/**
 * The roster player the signed-in account is (data/myPlayer: the admin's 對應球員, else the account's 備註), or null — no
 * account, a 快速登入 session, local mode, a saved version, or nobody it can name. `undefined` while it is being read.
 */
export function useMyPlayer(roster: Array<Pick<Player, 'name' | 'number'>>): string | null | undefined {
  const cloud = useDataStore((s) => s.cloud)
  const uid = cloud.configured && !ARCHIVE && cloud.user && !cloud.user.is_anonymous ? cloud.user.id : ''
  const key = uid && cloud.role ? `${uid}:${cloud.role}` : ''
  const [account, setAccount] = useState<AccountInfo | null | undefined>(() => (key && cache?.key === key ? cache.account : undefined))
  useEffect(() => {
    if (!key) { setAccount(null); return }
    if (cache?.key === key) { setAccount(cache.account); return }
    let live = true
    setAccount(undefined)
    fetchMyAccount(uid).then((a) => { cache = { key, account: a }; if (live) setAccount(a) }, () => { if (live) setAccount(null) })
    return () => { live = false }
  }, [key, uid])
  // (still finding out who is signed in)
  const waiting = cloud.configured && !ARCHIVE && (!cloud.authReady || (!!cloud.user && !cloud.user.is_anonymous && cloud.role === undefined))
  return useMemo(() => {
    if (waiting) return undefined
    if (!key) return null
    return account === undefined ? undefined : accountPlayer(account, roster)
  }, [waiting, key, account, roster])
}
