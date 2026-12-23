/**
 * lib/offline (2026-12-23, 「沒網路也打得開紀錄比賽」): what the recording page says about this device's copy of the site, and
 * when the worker is told to make it anew. The browser's caches and worker are stand-ins; the worker's own side is
 * offlineWorker.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyState, keepCopy } from '../lib/offline'

/** name → its page: there, missing, unreadable, or never answered */
let kept: Record<string, 'whole' | 'half' | 'damaged' | 'stuck'>
let told: unknown[]
const worker = { scriptURL: 'https://site.test/sw-offline.js', postMessage: (m: unknown) => { told.push(m) } }
let reg: Record<string, unknown>
beforeEach(() => {
  kept = {}; told = []; reg = { active: worker, installing: null, waiting: null, update: vi.fn(async () => undefined) }
  document.head.innerHTML = '<meta name="bafin-copy" content="v2 assets/app.js" />'
  vi.stubGlobal('caches', {
    keys: async () => Object.keys(kept),
    open: async (name: string) => ({ match: async () => {
      if (kept[name] === 'stuck') return new Promise(() => undefined)
      if (kept[name] === 'damaged') throw new TypeError('Unexpected internal error.')
      return kept[name] === 'whole' ? new Response('') : undefined
    } }),
  })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => reg, register: vi.fn(async () => reg) } })
  vi.useFakeTimers()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.head.innerHTML = ''; delete (navigator as unknown as Record<string, unknown>).serviceWorker })
const soon = async <T,>(p: Promise<T>) => { let out: T | 'no answer' = 'no answer'; void p.then((r) => { out = r }); await vi.advanceTimersByTimeAsync(15_000); return out }

describe('what this device has', () => {
  it.each([
    [{ 'offline-v2': 'whole' }, 'ready', []],
    [{ 'offline-v1': 'whole', 'offline-v2': 'half' }, 'ready', []],   // (the version before still opens the site)
    [{ 'offline-v2': 'half' }, 'missing', ['keep-copy']],
    [{}, 'missing', ['keep-copy']],
    // (this version's own cannot be read: the others open the site, and it is made anew)
    [{ 'offline-v1': 'whole', 'offline-v2': 'damaged' }, 'ready', ['keep-copy']],
    [{ 'offline-v1': 'whole', 'offline-v2': 'stuck' }, 'ready', ['keep-copy']],
    // (never silence: the line said nothing at all, and nothing was tried again while the page was open)
    [{ 'offline-v2': 'stuck' }, 'missing', ['keep-copy']],
    [{ 'offline-v1': 'stuck', 'offline-v2': 'whole' }, 'ready', []],
  ] as Array<[typeof kept, string, string[]]>)('%o: %s', async (there, state, asks) => {
    kept = there
    expect(await soon(copyState())).toBe(state)
    await soon(keepCopy())
    expect(told).toEqual(asks)
    expect(reg.update).toHaveBeenCalledTimes(1)
  })

  it('on its way: nothing is asked for meanwhile', async () => {
    reg = { ...reg, active: null, installing: worker }
    expect(await soon(copyState())).toBe('getting')
    await soon(keepCopy())
    expect(told).toEqual([]); expect(reg.update).not.toHaveBeenCalled()
  })
})
