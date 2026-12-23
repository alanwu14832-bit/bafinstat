/**
 * The sign-in at a field without a signal (2026-12-23, with 「沒網路也打得開紀錄比賽」). A session is good for an hour and
 * renewing it takes a network: without one the client answered "nobody is signed in", the recorder was locked out of
 * 紀錄比賽, and the first saves after the signal came back went out as a reader's. The sign-in client is the real one; the
 * server is a stand-in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dataset } from '../data/types'
import { EMPTY_DATASET } from '../data/types'

const HOST = 'https://x.supabase.co', KEY = 'sb-x-auth-token'
const b64 = (v: object) => btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwt = (n: string, exp: number) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', role: 'authenticated', exp, n })}.${b64({ s: n })}`
const now = () => Math.floor(Date.now() / 1000)
const USER = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'a@b.c', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = (n: string, exp: number, more: object = {}) => ({ access_token: jwt(n, exp), refresh_token: `r-${n}`, token_type: 'bearer', expires_in: exp - now(), expires_at: exp, user: { ...USER, ...more } })
/** signed in two hours ago */
const expired = (more: object = {}) => localStorage.setItem(KEY, JSON.stringify(session('old', now() - 3600, more)))
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })

interface Asked { path: string; method: string; as: string; body: string }
let asked: Asked[]
let net: 'up' | 'down' | 'dead'
let renew: () => Response
let rest: (a: Asked) => Response
const tokenOf = (as: string) => { try { return JSON.parse(atob(as.split('.')[1])).n as string } catch { return as.replace('Bearer ', '') } }
const online = (v: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(v)
async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const a: Asked = { path: url.pathname + url.search, method: (init.method ?? 'GET').toUpperCase(), as: tokenOf(new Headers(init.headers).get('Authorization') ?? ''), body: String(init.body ?? '') }
  if (net === 'down') throw new TypeError('Failed to fetch')
  if (net === 'dead') return new Promise((_, no) => { init.signal?.addEventListener('abort', () => no(new DOMException('timed out', 'TimeoutError')), { once: true }) })
  asked.push(a)
  if (a.path.startsWith('/auth/v1/token')) return renew()
  if (a.path.startsWith('/auth/v1/logout')) return new Response(null, { status: 204 })
  return rest(a)
}
const load = async () => { vi.resetModules(); return import('../data/supabase') }
const loadStore = async () => { vi.resetModules(); return (await import('../store/data')).useDataStore }
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** what a promise came to, while the clock is moved on */
async function after<T>(p: Promise<T>, ms: number): Promise<{ ok?: T; error?: string } | 'waiting'> {
  let out: { ok?: T; error?: string } | 'waiting' = 'waiting'
  p.then((ok) => { out = { ok } }, (e: Error) => { out = { error: `${e.name}: ${e.message}` } })
  for (let i = 0; i < ms && out === 'waiting'; i += 500) await wait(500)
  return out
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', HOST); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
  vi.useFakeTimers({ now: new Date('2026-12-22T05:00:00Z') })
  vi.stubGlobal('fetch', vi.fn(fakeFetch))
  // (the browser's own clock: these follow the test's)
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { const c = new AbortController(); setTimeout(() => c.abort(new DOMException('timed out', 'TimeoutError')), ms); return c.signal })
  localStorage.clear()
  asked = []; net = 'up'; online(true)
  renew = () => json(session('new', now() + 3600))
  rest = () => json([])
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear() })
const writes = () => asked.filter((a) => a.path.startsWith('/rest/') && a.method !== 'GET')

describe('who is signed in, without a network', () => {
  it('is the account on this device, though its session cannot be renewed', async () => {
    expired(); net = 'down'; online(false)
    const api = await load()
    expect(api.storedUser()?.email).toBe('a@b.c')
    expect(await after(api.currentUser(), 40_000)).toMatchObject({ ok: { id: 'u1' } })
    const heard: Array<string | null> = []
    api.onAuthChange((u) => heard.push(u?.id ?? null))
    await wait(120_000)
    expect(heard.length).toBeGreaterThan(0)
    expect(heard).not.toContain(null)
  })

  it('nobody, once the server says the session is over', async () => {
    expired(); renew = () => json({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }, 400)
    const api = await load()
    expect(await after(api.currentUser(), 40_000)).toEqual({ ok: null })
    expect(api.storedUser()).toBeNull()
  })

  it('nothing on the device, or something that is no session: nobody', async () => {
    const api = await load()
    expect(api.storedUser()).toBeNull()
    for (const v of ['{', '[]', '"x"', '{"user":{"id":"u1"}}', '{"refresh_token":"r"}']) { localStorage.setItem(KEY, v); expect(api.storedUser(), v).toBeNull() }
  })

  it('signing out works without a network, and stays', async () => {
    expired(); net = 'down'; online(false)
    const api = await load()
    const heard: Array<string | null> = []
    api.onAuthChange((u) => heard.push(u?.id ?? null))
    await after(api.signOut(), 5000)
    expect(heard[heard.length - 1]).toBeNull()
    expect(api.storedUser()).toBeNull()
    net = 'up'; online(true); await wait(60_000)
    expect(api.storedUser()).toBeNull()
  })

  it('signing out here leaves the other devices signed in', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('good', now() + 3600)))
    const api = await load()
    await after(api.signOut(), 5000)
    expect(asked.map((a) => a.path)).toContain('/auth/v1/logout?scope=local')
    expect(api.storedUser()).toBeNull()
  })
})

describe('a save with a session that has run out', () => {
  const save = (api: Awaited<ReturnType<typeof load>>) => api.saveCloudDraft('G20261222-01', { a: 1 }, null, { at: '2026-12-22T05:00:00.000Z' })

  it('is never sent as nobody: without a network it fails as every save does then', async () => {
    expired(); net = 'down'; online(false)
    const api = await load()
    expect(await after(save(api), 40_000)).toMatchObject({ error: expect.stringMatching(/Failed to fetch/) })
    expect(asked).toEqual([])
  })

  it('the signal is back: the session is renewed first, and the save goes out with it', async () => {
    expired(); net = 'down'; online(false)
    const api = await load()
    await after(save(api), 40_000)
    net = 'up'; online(true)
    expect(await after(save(api), 10_000)).toEqual({ ok: true })
    expect(writes().map((a) => a.as)).toEqual(['new'])
    expect(asked.filter((a) => a.path.startsWith('/auth/v1/token')).length).toBeGreaterThan(0)
  })

  it.each([['an address with a capital letter', 'https://X.supabase.co', 'anon'], ['a slash and a space after the address', 'https://x.supabase.co/ ', 'anon'], ['a line break after the key', 'https://x.supabase.co', 'anon\n']])('however the host\'s settings have it: %s', async (_, address, key) => {
    vi.stubEnv('VITE_SUPABASE_URL', address); vi.stubEnv('VITE_SUPABASE_ANON_KEY', key)
    expired(); net = 'down'; online(false)
    const api = await load()
    await after(save(api), 40_000)
    expect(asked).toEqual([])
    net = 'up'; online(true)
    expect(await after(save(api), 10_000)).toEqual({ ok: true })
    expect(writes().map((a) => a.as)).toEqual(['new'])
  })

  it('goes out too when only the browser thinks there is no network', async () => {
    expired(); online(false)
    const api = await load()
    expect(await after(save(api), 10_000)).toEqual({ ok: true })
    expect(writes().map((a) => a.as)).toEqual(['new'])
  })

  it('a network that does not answer: given up, not left hanging', async () => {
    expired(); net = 'dead'
    const api = await load()
    expect(await after(save(api), 60_000)).toMatchObject({ error: expect.any(String) })
    expect(asked).toEqual([])
  })

  it('a reader who never signed in is asked nothing', async () => {
    const api = await load()
    expect(await after(save(api), 5000)).toEqual({ ok: true })
    expect(writes().map((a) => a.as)).toEqual(['anon'])
    expect(asked.some((a) => a.path.startsWith('/auth/'))).toBe(false)
  })
})

describe('a refusal is not "the table is not there yet"', () => {
  const no = (what: string) => () => json({ code: '42501', message: `permission denied for table ${what}` }, 403)
  beforeEach(() => { localStorage.setItem(KEY, JSON.stringify(session('good', now() + 3600))) })

  it('a refused look at the list makes nobody 管理者', async () => {
    rest = no('editors')
    const api = await load()
    expect(await after(api.fetchIsEditor('a@b.c'), 5000)).toMatchObject({ error: expect.stringMatching(/permission denied/) })
    rest = () => json({ code: '42P01', message: 'relation "public.editors" does not exist' }, 404)
    expect(await after(api.fetchIsEditor('a@b.c'), 5000)).toEqual({ ok: true })
  })

  it('a refused save of the progress does not count as saved', async () => {
    rest = no('record_drafts')
    const api = await load()
    expect(await after(api.saveCloudDraft('G20261222-01', {}, null, {}), 5000)).toMatchObject({ error: expect.stringMatching(/permission denied/) })
  })
})

describe('the store of a page opened without a network', () => {
  const role = (id = 'u1', r = 'recorder') => localStorage.setItem('bafin.role.v1', JSON.stringify({ id, role: r }))
  const cloud = (s: Awaited<ReturnType<typeof loadStore>>) => s.getState().cloud

  it('starts with the recorder this device knows, at once', async () => {
    expired(); role(); net = 'down'; online(false)
    const store = await loadStore()
    expect(cloud(store)).toMatchObject({ isEditor: true, role: 'recorder', authReady: true })
    expect(cloud(store).user?.id).toBe('u1')
  })

  it('knows nobody without the database\'s earlier word, or with one about another account', async () => {
    expired(); net = 'down'; online(false)
    expect(cloud(await loadStore())).toMatchObject({ user: null, isEditor: false, authReady: false })
    role('someone-else', 'admin')
    expect(cloud(await loadStore())).toMatchObject({ user: null, isEditor: false, authReady: false })
  })

  it('a 快速登入 that has run out is no 紀錄員 any more once the database answers', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('good', now() + 3600, { is_anonymous: true, email: '' }))); role()
    rest = (a) => json(a.path.includes('/rpc/claim_editor') ? 'not_listed' : [])
    const store = await loadStore()
    expect(cloud(store).role).toBe('recorder')
    const { storedUser } = await import('../data/supabase')
    store.getState().setCloudUser(storedUser())
    await wait(2000)
    expect(cloud(store)).toMatchObject({ user: null, isEditor: false, role: null })
    expect(localStorage.getItem('bafin.role.v1')).toBeNull()
  })

  it('the lists of 報名名單 read last are there', async () => {
    expired(); role(); net = 'down'; online(false)
    localStorage.setItem('bafin.registrations.cloud.v1', JSON.stringify([{ season: 2026, tournament: '大專盃', players: ['甲', '乙'] }]))
    expect((await loadStore()).getState().registrations).toMatchObject([{ season: 2026, tournament: '大專盃', players: ['甲', '乙'] }])
  })
})

describe('signing in on a slow line', () => {
  it('may take longer than one try at renewing the session', async () => {
    renew = () => json(session('new', now() + 3600))
    const real = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (String(input).includes('grant_type=password')) await new Promise((ok, no) => { setTimeout(ok, 20_000); init?.signal?.addEventListener('abort', () => no(init.signal!.reason), { once: true }) })
      return real(input, init)
    })
    const api = await load()
    expect(await after(api.signInWithPassword('a@b.c', 'pw'), 40_000)).not.toHaveProperty('error')
    expect(api.storedUser()?.id).toBe('u1')
  })

  it.each(['/', ' ', '//'])('a database address typed with %j after it works the same', async (tail) => {
    vi.stubEnv('VITE_SUPABASE_URL', `${HOST}${tail}`)
    expired()
    const api = await load()
    expect(await after(api.saveCloudDraft('G20261222-01', { a: 1 }, null, { at: '2026-12-22T05:00:00.000Z' }), 40_000)).toEqual({ ok: true })
    // (a store of a test before this one may still ask who is signed in)
    expect(asked.map((a) => a.path.split('?')[0]).filter((x) => !x.includes('/rpc/'))).toEqual(['/auth/v1/token', '/rest/v1/record_drafts'])
    expect(writes().every((a) => a.as === 'new')).toBe(true)
  })
})

describe('the 報名名單, while they are only this device\'s old copy', () => {
  const LISTS = 'bafin.registrations.cloud.v1'
  const old = () => localStorage.setItem(LISTS, JSON.stringify([{ season: 2026, tournament: '秋季聯賽', players: ['甲'] }]))
  const cloudLists = () => { rest = (a) => (a.path.startsWith('/rest/v1/registrations') && a.method === 'GET' ? json([{ season: 2026, tournament: '秋季聯賽', players: ['甲', '乙', '丙'], updated_at: null }]) : a.path.includes('/rpc/') ? json(1) : json([])) }
  const listed = { id: 'G20261222-01', date: '2026-12-22', tournament: '秋季聯賽', opponent: '政大', homeAway: '主' as const }

  it('are to read, not to change, until the cloud has answered', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('good', now() + 3600))); old(); net = 'down'; online(false)
    const store = await loadStore()
    await wait(60_000)
    expect(store.getState()).toMatchObject({ registrationsRead: false, registrations: [{ players: ['甲'] }] })
    net = 'up'; online(true); cloudLists()
    await store.getState().loadRegistrations()
    expect(store.getState()).toMatchObject({ registrationsRead: true, registrations: [{ players: ['甲', '乙', '丙'] }] })
  })

  it.each([['an old copy', [{ season: 2026, tournament: '秋季聯賽', players: ['甲'] }]], ['none at all', []]])('a renamed 杯賽 takes the list with it as the cloud has it, not as this device remembers it: %s', async (_, kept) => {
    localStorage.setItem(KEY, JSON.stringify(session('good', now() + 3600)))
    const store = await loadStore()
    await wait(100)   // (its own first look at them is over)
    cloudLists(); asked = []
    store.setState({ registrationsRead: false, registrations: kept, base: { ...EMPTY_DATASET, games: [listed] },
      cloud: { ...store.getState().cloud, user: session('good', now() + 3600).user as never, isEditor: true, status: 'ready' } })
    await after(store.getState().saveGame({ game: { ...listed, tournament: '2026秋季聯賽' }, batting: [], pitching: [], fielding: [] }), 20_000)
    const put = asked.filter((a) => a.path.startsWith('/rest/v1/registrations') && a.method === 'POST')
    expect(put).toHaveLength(1)
    expect(JSON.stringify(JSON.parse(put[0].body))).toContain('"players":["甲","乙","丙"]')
  })
})

describe('the players a game\'s save writes', () => {
  const player = (name: string, jersey: number) => ({ name, jersey, active: true })
  const game = { id: 'G20261222-01', date: '2026-12-22', tournament: '聯賽', opponent: '政大', homeAway: '主' as const }
  const ds = { ...EMPTY_DATASET, roster: [player('甲', 1), player('乙', 2), player('丙', 3)], games: [game],
    batting: [{ gameId: game.id, seq: 1, inning: 1, order: 1, batter: '甲', pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0 }] } as unknown as Dataset
  beforeEach(() => { localStorage.setItem(KEY, JSON.stringify(session('good', now() + 3600))) })

  it('only that game\'s, and only when the cloud has none by that name: this device\'s list may be days old', async () => {
    rest = (a) => (a.path.startsWith('/rest/v1/rpc/') ? json(1) : json([]))
    const api = await load()
    await after(api.pushCloudDataset(ds, 'upsert'), 10_000)
    const put = asked.filter((a) => a.path.startsWith('/rest/v1/players') && a.method === 'POST')
    expect(put).toHaveLength(1)
    expect(JSON.parse(put[0].body).map((p: { name: string }) => p.name)).toEqual(['甲'])
    const prefer = vi.mocked(fetch).mock.calls.find(([u, i]) => String(u).includes('/rest/v1/players') && i?.method === 'POST')![1]!
    expect(new Headers(prefer.headers).get('Prefer')).toContain('resolution=ignore-duplicates')
  })
})

// (Safari throws where the page may not open the connection; it was asked for while the site's own file was read, so the
// page stayed blank: found on a test build, 2026-12-23)
it('live updates that cannot be had do not keep the page from opening', async () => {
  vi.stubGlobal('WebSocket', class { constructor() { throw new DOMException('The operation is insecure.', 'SecurityError') } })
  const cloud = await load()
  const stop = cloud.subscribeCloudChanges(() => undefined), stop2 = cloud.subscribeRegistrationChanges(() => undefined)
  expect(() => { stop(); stop2() }).not.toThrow()
  const store = await loadStore()
  await wait(1000)
  expect(asked.some((a) => a.path.startsWith('/rest/v1/games'))).toBe(true)
  expect(store.getState().cloud.status).not.toBe('error')
})
