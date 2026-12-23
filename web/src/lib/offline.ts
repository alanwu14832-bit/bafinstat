/**
 * 離線版 (2026-12-23, the user: 「沒網路也打得開紀錄比賽」): the devices of 紀錄員 and 管理者 keep a whole copy of the site
 * (offline/worker.js; offline/build.ts lists its files), so 紀錄比賽 opens at a field without a signal. Readers get none.
 * Safari and the home-screen app are two places to a browser: each keeps its own copy, sign-in and data.
 */
import { useEffect, useState } from 'react'
import { whenContentShown } from './contentShown'

const SW = 'sw-offline.js'
const BASE = import.meta.env.BASE_URL

/** This build's version, written into the page by offline/build.ts. None in the dev server, in a saved 網站版本, or with
 *  the feature switched off: then nothing is kept and nothing is said about it. */
export const copyVersion = (): string | null => document.querySelector<HTMLMetaElement>('meta[name="bafin-copy"]')?.content.split(' ')[0] || null
const able = () => 'serviceWorker' in navigator && 'caches' in window

/** off: nothing to say · unable: this browser cannot keep one · getting: on its way · ready · missing: it did not work */
export type CopyState = 'off' | 'unable' | 'getting' | 'ready' | 'missing'

const keeps = (w: ServiceWorker | null) => !!w && w.scriptURL.endsWith(`/${SW}`)
async function current(): Promise<ServiceWorkerRegistration | null> {
  const r = await navigator.serviceWorker.getRegistration(BASE)
  return r && (keeps(r.active) || keeps(r.waiting) || keeps(r.installing)) ? r : null
}

/** null: no answer in time (a damaged store can hang, not only fail) */
const within = <T,>(ms: number, p: Promise<T>): Promise<T | null> => Promise.race([p, new Promise<null>((r) => { window.setTimeout(r, ms, null) })])
/** Whether one version's copy is whole: the worker stores its page last (offline/worker.js), so a copy that has it has
 *  everything. null: the browser cannot read it (a full device, a power cut). */
const isWhole = (name: string): Promise<boolean | null> => within(4000, caches.open(name).then((c) => c.match(BASE)).then((r) => !!r)).catch(() => null)
/** Whether there is a whole one on this device, of any version: the worker shows what it has. Looked up every time — the
 *  browser may clear it — and in the caches, never by asking the worker. */
async function hasCopy(): Promise<boolean> {
  for (const name of await within(4000, caches.keys()) ?? []) if (name.startsWith('offline-') && await isWhole(name)) return true
  return false
}

export async function copyState(): Promise<CopyState> {
  if (!copyVersion()) return 'off'
  if (!able()) return 'unable'
  const r = await current()
  if (r && keeps(r.active) && await hasCopy()) return 'ready'
  return r?.installing || r?.waiting ? 'getting' : 'missing'
}

/** Make the copy, or look for a newer version of it (register() with the address it already has asks nothing). */
export async function keepCopy(): Promise<void> {
  if (!copyVersion() || !able()) return
  const r = await current()
  if (!r) { await navigator.serviceWorker.register(BASE + SW, { scope: BASE, updateViaCache: 'none' }); return }
  if (r.installing || r.waiting) return
  // (the files cleared or damaged, the worker still there: nothing new for the browser to install, so it is told to fetch
  // them again)
  if (keeps(r.active) && (!await hasCopy() || await isWhole(`offline-${copyVersion()}`) === null)) r.active!.postMessage('keep-copy')
  await r.update()
}

const EVERY = 10 * 60_000
/** In the shell, for whoever may record: once the page has its content, and again whenever the site comes back to the
 *  front — a home-screen app can stay open for days, and an iPad locked half-way through leaves the copy half made. */
export function useKeepCopy(staff: boolean) {
  useEffect(() => {
    if (!staff || !copyVersion() || !able()) return
    let live = true, last = 0, busy = false, retry = 0
    const go = async () => {
      if (!live || busy || document.visibilityState !== 'visible') return
      busy = true
      let ready = false
      try {
        const s = await copyState()
        ready = s === 'ready'
        if (s === 'getting' || (ready && Date.now() - last < EVERY)) return
        last = Date.now()
        await keepCopy()
      } catch { last = 0 } finally {
        busy = false
        window.clearTimeout(retry)
        // (a poor signal — the worker's own file may not have come —: once more in a minute, without the recorder having
        // to do anything)
        if (live && !ready) retry = window.setTimeout(again, 60_000)
      }
    }
    const again = () => void go()
    const stop = whenContentShown(again)
    document.addEventListener('visibilitychange', again)
    window.addEventListener('online', again)
    window.addEventListener('pageshow', again)
    // (kept for as long as the browser can: Safari gives this to home-screen apps, and asks nobody)
    void navigator.storage?.persisted?.().then((kept) => { if (!kept && matchMedia('(display-mode: standalone)').matches) void navigator.storage.persist() }).catch(() => undefined)
    return () => { live = false; stop(); window.clearTimeout(retry); document.removeEventListener('visibilitychange', again); window.removeEventListener('online', again); window.removeEventListener('pageshow', again) }
  }, [staff])
}

/** For the recording page: where the copy stands, looked at again every few seconds until it is ready. */
export function useCopyState(on: boolean): { state: CopyState | null; again: () => void } {
  const [state, setState] = useState<CopyState | null>(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!on) return
    let live = true, timer = 0, looks = 0
    const look = async () => {
      const s = await copyState().catch((): CopyState => 'missing')
      if (!live) return
      // (it starts once the page has its content: not "missing" in the first seconds)
      setState(s === 'missing' && ++looks < 4 ? 'getting' : s)
      if (s !== 'off' && s !== 'unable') timer = window.setTimeout(() => void look(), s === 'ready' ? 30_000 : 2500)
    }
    void look()
    return () => { live = false; window.clearTimeout(timer) }
  }, [on, tries])
  return { state, again: () => { setState('getting'); void keepCopy().catch(() => undefined).finally(() => setTries((n) => n + 1)) } }
}
