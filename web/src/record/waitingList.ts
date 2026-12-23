/**
 * 先存在這台 (2026-12-23): a game finished without a network waits on this device, and the page is free for the next one of
 * the day (紀錄比賽 holds one game at a time: the first of two could only be thrown away). hooks/useSendWaiting sends it by
 * itself once there is a network, whatever page is open.
 *
 * Only the list is here, nothing that knows the rules of the game: the shell reads it on every page, and a device that has
 * one loads the rest (record/sendWaiting).
 */
import { useSyncExternalStore } from 'react'
import type { CloudRows } from './oneDevice'
import type { RecordState } from './model'

/** what 結束比賽 asks: 勝投, 敗投, 救援, 中繼 and the times (`live`: worked out from a game recorded as it was played) */
export interface FinishForm { w: string; l: string; sv: string; holds: string[]; start: string; end: string; live: boolean }

export interface WaitingGame {
  /** when it was put aside; also what tells it from the others (its number may still change) */
  at: string
  state: RecordState
  finish: FinishForm
  /** what this device knows of the cloud's copy (record/oneDevice), kept with the game: the next one takes its place there */
  seen: string | null
  rows: CloudRows | null
  /** the recorder said this device's progress goes over the cloud's */
  overrule?: boolean
  /** it does not go by itself: the cloud has the game from another device too, and the recorder is asked */
  asks?: boolean
  /** why it did not go through, unless that was the network */
  error?: string
}
/** sent since the page was opened */
export interface SentGame { id: string; label: string; notes: string[] }

const KEY = 'bafin.record.waiting.v1'
const read = (): WaitingGame[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as WaitingGame[]; return Array.isArray(v) ? v.filter((w) => w?.state?.game?.id && w.finish) : [] } catch { return [] } }

interface Snap { games: WaitingGame[]; sent: SentGame[]; /** the one on its way (its `at`) */ busy: string | null }
let snap: Snap = { games: read(), sent: [], busy: null }
const subs = new Set<() => void>()
const show = (next: Partial<Snap>) => { snap = { ...snap, ...next }; for (const fn of [...subs]) fn() }
const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === KEY) show({ games: read() }) }
const subscribe = (fn: () => void) => {
  if (!subs.size) window.addEventListener('storage', onStorage)
  subs.add(fn)
  return () => { subs.delete(fn); if (!subs.size) window.removeEventListener('storage', onStorage) }
}
/** The list as it is on the device now (another tab may have sent one), changed. false: the device had no room for it, and
 *  the list is as it was. */
function change(fn: (games: WaitingGame[]) => WaitingGame[]): boolean {
  const games = fn(read())
  try { if (games.length) localStorage.setItem(KEY, JSON.stringify(games)); else localStorage.removeItem(KEY) } catch { return false }
  show({ games })
  return true
}

export const waiting = (): Snap => snap
export const useWaiting = (): Snap => useSyncExternalStore(subscribe, waiting)
export const putWaiting = (w: WaitingGame): boolean => change((games) => [...games.filter((x) => x.at !== w.at), w])
export const patchWaiting = (at: string, patch: Partial<WaitingGame>): boolean => change((games) => games.map((x) => (x.at === at ? { ...x, ...patch } : x)))
export const dropWaiting = (at: string): boolean => change((games) => games.filter((x) => x.at !== at))
export const setBusy = (busy: string | null): void => show({ busy })
export const addSent = (g: SentGame): void => show({ sent: [...snap.sent, g] })
export const clearSent = (): void => { if (snap.sent.length) show({ sent: [] }) }
/** read again from the device (tests start from an empty one) */
export const rereadWaiting = (): void => show({ games: read(), sent: [], busy: null })
