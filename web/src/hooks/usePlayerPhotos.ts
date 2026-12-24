import { useEffect, useSyncExternalStore } from 'react'
import { useDataStore } from '../store/data'
import { cleanLook, cleanWho, type PlayerPhoto } from '../data/playerPhotos'
import { fetchPlayerPhotos, playerPhotoUrl, type PlayerPhotoRow } from '../data/supabase'

/**
 * 球員卡照片, read once per visit and kept for every page that asks (refreshPlayerPhotos after a save).
 * `rows` keeps the stored paths (the dialog replaces and removes files by them); `missing` = the migration has not run. `loaded`: the
 * cloud has answered at least once; `settled`: it has, or the last try got nothing (a number may stand in for a photo then, but the
 * dialog may not start from it: it saved an empty look over the stored one, 2026-12-24).
 */
interface PhotoState { rows: Map<string, PlayerPhotoRow>; photos: Map<string, PlayerPhoto>; missing: boolean; loaded: boolean; settled: boolean }
const NONE: PhotoState = { rows: new Map(), photos: new Map(), missing: false, loaded: false, settled: false }
let state: PhotoState = NONE
let loading: Promise<boolean> | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

function toPhoto(r: PlayerPhotoRow, whos: Record<string, unknown>): PlayerPhoto {
  const look = cleanLook(r.look), who = r.bg ? look.who ?? cleanWho(whos[r.bg]) : undefined, bat = r.fg ? cleanWho(whos[r.fg]) : undefined
  return { bg: r.bg ? playerPhotoUrl(r.bg) : undefined, fg: r.fg ? playerPhotoUrl(r.fg) : undefined, look: { ...look, who }, ...(bat ? { bat } : {}) }
}
/** Where the players stand in the photos saved before that was worked out on saving (data/photoWho.json; a front photo is in it only when
 *  it shows him at bat); fetched with the rows. */
const oldWhos = () => import('../data/photoWho.json').then((m) => m.default as Record<string, unknown>, () => ({} as Record<string, unknown>))

/** Read the list again; whether the cloud answered. */
export function refreshPlayerPhotos(): Promise<boolean> {
  const mine: Promise<boolean> = (async () => {
    let ok = true
    try {
      const [rows, whos] = await Promise.all([fetchPlayerPhotos(), oldWhos()])
      const map = new Map((rows ?? []).filter((r) => r.bg || r.fg).map((r) => [r.player, r] as const))
      state = { rows: map, photos: new Map([...map].map(([k, r]) => [k, toPhoto(r, whos)])), missing: rows === null, loaded: true, settled: true }
    } catch {
      ok = false
      state = { ...state, settled: true }
    }
    emit()
    return ok
  })()
  loading = mine
  // (no answer: the next page that asks tries again)
  void mine.then((ok) => { if (!ok && loading === mine) loading = null })
  return mine
}

/** For tests: forget what was read. */
export function resetPlayerPhotos() { state = NONE; loading = null }

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const snapshot = () => state

/** Every player's photos (empty without the cloud, before they are read, or before the migration). */
export function usePlayerPhotos(): PhotoState {
  const configured = useDataStore((s) => s.cloud.configured)
  const s = useSyncExternalStore(subscribe, snapshot, snapshot)
  useEffect(() => { if (configured && !loading) void refreshPlayerPhotos() }, [configured])
  return s
}
