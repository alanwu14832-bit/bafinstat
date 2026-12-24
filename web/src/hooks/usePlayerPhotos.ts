import { useEffect, useSyncExternalStore } from 'react'
import { useDataStore } from '../store/data'
import { cleanLook, cleanWho, type PlayerPhoto } from '../data/playerPhotos'
import { fetchPlayerPhotos, playerPhotoUrl, type PlayerPhotoRow } from '../data/supabase'

/**
 * 球員卡照片, read once per visit and kept for every page that asks (refreshPlayerPhotos after a save).
 * `rows` keeps the stored paths (the dialog replaces and removes files by them); `missing` = the migration has not run.
 */
interface PhotoState { rows: Map<string, PlayerPhotoRow>; photos: Map<string, PlayerPhoto>; missing: boolean; loaded: boolean }
let state: PhotoState = { rows: new Map(), photos: new Map(), missing: false, loaded: false }
let loading: Promise<void> | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

function toPhoto(r: PlayerPhotoRow, whos: Record<string, unknown>): PlayerPhoto {
  const look = cleanLook(r.look), who = r.bg ? look.who ?? cleanWho(whos[r.bg]) : undefined, bat = r.fg ? cleanWho(whos[r.fg]) : undefined
  return { bg: r.bg ? playerPhotoUrl(r.bg) : undefined, fg: r.fg ? playerPhotoUrl(r.fg) : undefined, look: { ...look, who }, ...(bat ? { bat } : {}) }
}
/** Where the players stand in the photos saved before that was worked out on saving (data/photoWho.json; a front photo is in it only when
 *  it shows him at bat); fetched with the rows. */
const oldWhos = () => import('../data/photoWho.json').then((m) => m.default as Record<string, unknown>, () => ({} as Record<string, unknown>))

export function refreshPlayerPhotos(): Promise<void> {
  loading = (async () => {
    try {
      const [rows, whos] = await Promise.all([fetchPlayerPhotos(), oldWhos()])
      const map = new Map((rows ?? []).filter((r) => r.bg || r.fg).map((r) => [r.player, r] as const))
      state = { rows: map, photos: new Map([...map].map(([k, r]) => [k, toPhoto(r, whos)])), missing: rows === null, loaded: true }
    } catch {
      state = { ...state, loaded: true }
    }
    emit()
  })()
  return loading
}

/** For tests: forget what was read. */
export function resetPlayerPhotos() { state = { rows: new Map(), photos: new Map(), missing: false, loaded: false }; loading = null }

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const snapshot = () => state

/** Every player's photos (empty without the cloud, before they are read, or before the migration). */
export function usePlayerPhotos(): PhotoState {
  const configured = useDataStore((s) => s.cloud.configured)
  const s = useSyncExternalStore(subscribe, snapshot, snapshot)
  useEffect(() => { if (configured && !loading) void refreshPlayerPhotos() }, [configured])
  return s
}
