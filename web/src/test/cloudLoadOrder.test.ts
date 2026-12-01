/**
 * loadCloud when reads overlap (a live-update event, a write's read-back, a phone coming back all start one): an answer
 * that is older than one already shown must not put old data back on the screen or in the cache, and a late failure of
 * an older read must not turn the connection into an error. The fake fetch is held and released by the test, so the
 * order of the answers is the test's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DATASET, type Dataset } from '../data/types'

type Answer = { dataset: Dataset; missing: string[] }
const ctl = vi.hoisted(() => ({ calls: [] as Array<{ resolve: (a: unknown) => void; reject: (e: Error) => void }>, onChange: null as null | (() => void) }))

vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  cloudConfigured: true,
  fetchCloudDataset: () => new Promise((resolve, reject) => { ctl.calls.push({ resolve, reject }) }),
  currentUser: async () => null,
  onAuthChange: () => () => undefined,
  subscribeCloudChanges: (cb: () => void) => { ctl.onChange = cb; return () => undefined },
  subscribeRegistrationChanges: () => () => undefined,
  fetchAlbums: async () => null,
  fetchRegistrations: async () => null,
}))

const ds = (id: string): Dataset => ({ ...EMPTY_DATASET, games: [{ id, date: '2026-11-28', tournament: '系際盃', opponent: id, homeAway: '主', innings: 7 }] })
const answer = (id: string): Answer => ({ dataset: ds(id), missing: [] })
const flush = () => new Promise((r) => setTimeout(r, 0))
const cached = () => { try { return (JSON.parse(localStorage.getItem('bafin.dataset.v1') ?? 'null') as { base: Dataset } | null)?.base.games[0]?.id } catch { return undefined } }

async function boot() {
  vi.resetModules()
  ctl.calls.length = 0
  ctl.onChange = null
  const { useDataStore } = await import('../store/data')
  // (the boot's own first read is the first call: let it answer so every test starts from a settled store)
  expect(ctl.calls).toHaveLength(1)
  ctl.calls[0].resolve(answer('boot'))
  await flush()
  expect(useDataStore.getState().base.games[0].id).toBe('boot')
  ctl.calls.length = 0
  return useDataStore
}

beforeEach(() => { localStorage.clear() })
afterEach(() => { localStorage.clear() })

describe('loadCloud: overlapping reads', () => {
  it('the newer read answers first, the older one late: the newer data stays on screen and in the cache', async () => {
    const store = await boot()
    const a = store.getState().loadCloud()   // A starts first
    const b = store.getState().loadCloud()   // B starts second
    expect(ctl.calls).toHaveLength(2)
    ctl.calls[1].resolve(answer('B-new'))
    await b
    expect(store.getState().base.games[0].id).toBe('B-new')
    expect(cached()).toBe('B-new')
    ctl.calls[0].resolve(answer('A-old'))
    await a
    expect(store.getState().base.games[0].id).toBe('B-new')
    expect(cached()).toBe('B-new')
    expect(store.getState().cloud.status).toBe('ready')
  })

  it('the older read answers first and the newer one after: both show, the newer one last', async () => {
    const store = await boot()
    const a = store.getState().loadCloud()
    const b = store.getState().loadCloud()
    ctl.calls[0].resolve(answer('A-old'))
    await a
    expect(store.getState().base.games[0].id).toBe('A-old')
    ctl.calls[1].resolve(answer('B-new'))
    await b
    expect(store.getState().base.games[0].id).toBe('B-new')
    expect(cached()).toBe('B-new')
  })

  it('an older read that fails late does not turn a good connection into an error', async () => {
    const store = await boot()
    const a = store.getState().loadCloud()
    const b = store.getState().loadCloud()
    ctl.calls[1].resolve(answer('B-new'))
    await b
    ctl.calls[0].reject(new Error('timeout'))
    await a
    expect(store.getState().cloud.status).toBe('ready')
    expect(store.getState().cloud.error).toBeNull()
    expect(store.getState().base.games[0].id).toBe('B-new')
    expect(cached()).toBe('B-new')
  })

  it('an older read that fails while the newer one is still on its way says nothing; the newer answer settles it', async () => {
    const store = await boot()
    const a = store.getState().loadCloud()
    const b = store.getState().loadCloud()
    ctl.calls[0].reject(new Error('timeout'))
    await a
    expect(store.getState().cloud.status).not.toBe('error')
    ctl.calls[1].resolve(answer('B-new'))
    await b
    expect(store.getState().cloud.status).toBe('ready')
    expect(store.getState().cloud.error).toBeNull()
    expect(store.getState().base.games[0].id).toBe('B-new')
  })

  it('the newest read failing still shows the error, and the next good read clears it', async () => {
    const store = await boot()
    const a = store.getState().loadCloud()
    ctl.calls[0].reject(new Error('離線'))
    await a
    expect(store.getState().cloud.status).toBe('error')
    expect(store.getState().cloud.error).toBe('離線')
    // (what was on screen stays)
    expect(store.getState().base.games[0].id).toBe('boot')
    const b = store.getState().loadCloud()
    ctl.calls[1].resolve(answer('B-new'))
    await b
    expect(store.getState().cloud.status).toBe('ready')
    expect(store.getState().cloud.error).toBeNull()
  })

  it('an update event while a read is on its way starts another read (never skipped) and its answer is the one that stays', async () => {
    const store = await boot()
    const a = store.getState().loadCloud()   // a read is on its way …
    expect(ctl.calls).toHaveLength(1)
    ctl.onChange?.()                          // … when the database says something changed (the real hook debounces, then calls this)
    expect(ctl.calls).toHaveLength(2)         // the event started its own read
    ctl.calls[1].resolve(answer('after-event'))
    await flush()
    ctl.calls[0].resolve(answer('before-event'))
    await a
    await flush()
    expect(store.getState().base.games[0].id).toBe('after-event')
    expect(cached()).toBe('after-event')
  })
})
