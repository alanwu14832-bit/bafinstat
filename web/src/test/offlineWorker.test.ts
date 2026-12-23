// @vitest-environment node
/**
 * 離線版 (2026-12-23, 「沒網路也打得開紀錄比賽」): the worker a recorder's device keeps (offline/worker.js) and the build step
 * that writes it (offline/build.ts). The worker's own code runs here with a stand-in for the browser's caches and network;
 * tools/gamesim/offline.mjs opens the built site in a real browser with the network cut.
 */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writeCopy, WORKER } from '../../offline/build'
// @ts-expect-error -- a build script, no types
import { leaveWorkers } from '../../scripts/leave-workers.mjs'

const ORIGIN = 'https://site.test'
const page = (version: string, need: string[] = ['assets/app.js']) => `<!doctype html><head><meta name="bafin-copy" content="${[version, ...need].join(' ')}" /></head>`
const html = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
const js = (body: string) => new Response(body, { headers: { 'content-type': 'text/javascript' } })

/** the browser's caches, as far as the worker uses them */
class Box {
  all = new Map<string, Map<string, Response>>()
  open = async (name: string) => {
    if (!this.all.has(name)) this.all.set(name, new Map())
    const m = this.all.get(name)!
    return { match: async (u: string) => m.get(u)?.clone(), put: async (u: string, r: Response) => { m.set(u, r) }, keys: async () => [...m.keys()].map((url) => ({ url })) }
  }
  match = async (u: string) => { for (const m of this.all.values()) if (m.has(u)) return m.get(u)!.clone(); return undefined }
  keys = async () => [...this.all.keys()]
  delete = async (name: string) => this.all.delete(name)
  names = () => [...this.all.keys()]
  paths = (name: string) => [...(this.all.get(name)?.keys() ?? [])].map((u) => u.slice(ORIGIN.length))
}
const COPY = { version: 'v1', files: [['assets/app.js'], ['assets/Record.js']] }
const code = readFileSync(join(process.cwd(), 'offline/worker.js'), 'utf8')
type Handler = (e: Record<string, unknown>) => void
let box: Box
let server: (path: string) => Response | Promise<Response>
let asked: string[]
let nav: { onLine: boolean }
function worker(copy: unknown = COPY) {
  const on: Record<string, Handler> = {}
  const self = { location: new URL(`${ORIGIN}/sw-offline.js`), addEventListener: (k: string, f: Handler) => { on[k] = f } }
  const fetch = async (r: string | { url: string }) => { const path = (typeof r === 'string' ? r : r.url).slice(ORIGIN.length); asked.push(path); return server(path) }
  new Function('self', 'caches', 'fetch', 'navigator', code.replace('__COPY__', () => JSON.stringify(copy)))(self, box, fetch, nav)
  const run = async (kind: string, more: object = {}) => { const work: Array<Promise<unknown>> = []; on[kind]({ ...more, waitUntil: (p: Promise<unknown>) => work.push(p) }); await Promise.all(work) }
  /** the answer to a request; undefined: left to the browser */
  const get = (path: string, r: object = {}) => {
    let out: Promise<Response> | undefined
    on.fetch({ request: { url: ORIGIN + path, method: 'GET', mode: 'navigate', headers: new Headers(), ...r }, respondWith: (p: Promise<Response>) => { out = p }, waitUntil: () => undefined })
    return out
  }
  return { install: () => run('install'), activate: () => run('activate'), message: (data: unknown) => run('message', { data }), get, text: async (path: string, r?: object) => (await get(path, r))!.text() }
}
const good = (path: string) => (path === '/' ? html(page('v1')) : js(path))
beforeEach(() => { box = new Box(); server = good; asked = []; nav = { onLine: true } })
afterEach(() => { vi.useRealTimers() })

describe('making the copy', () => {
  it('keeps every file, and the page last', async () => {
    await worker().install()
    expect(box.paths('offline-v1').sort()).toEqual(['/', '/assets/Record.js', '/assets/app.js'])
    expect(asked[asked.length - 1]).toBe('/')
  })

  it('stopped half-way, it is no copy; the next try fetches only the rest', async () => {
    server = (p) => { if (p === '/assets/Record.js') throw new TypeError('Failed to fetch'); return good(p) }
    await expect(worker().install()).rejects.toThrow()
    expect(box.paths('offline-v1')).toEqual(['/assets/app.js'])
    server = good; asked = []
    await worker().install()
    expect(asked).toEqual(['/assets/Record.js', '/'])
  })

  it('takes no page for a script, and no page of another version for its own', async () => {
    server = (p) => (p === '/' ? html(page('v1')) : html('<p>not found</p>'))
    await expect(worker().install()).rejects.toThrow('text/html')
    box = new Box(); server = (p) => (p === '/' ? html(page('v2')) : js(p))
    await expect(worker().install()).rejects.toThrow('another version')
    expect(box.paths('offline-v1')).not.toContain('/')
  })

  it('makes it again when the browser has cleared it (the only thing a page asks of it)', async () => {
    const w = worker()
    await w.install(); box.all.clear()
    await w.message('something else'); expect(box.names()).toEqual([])
    await w.message('keep-copy')
    expect(box.paths('offline-v1')).toContain('/')
  })

  it('a new version keeps the three before it, and drops half-made ones and other caches\' none', async () => {
    for (const v of ['a', 'b', 'c', 'd']) await (await box.open(`offline-${v}`)).put(`${ORIGIN}/`, html(page(v)))
    await (await box.open('offline-half')).put(`${ORIGIN}/assets/app.js`, js(''))
    await box.open('bafin-cutout-v1')
    const w = worker()
    await w.install(); await w.activate()
    expect(box.names().sort()).toEqual(['bafin-cutout-v1', 'offline-b', 'offline-c', 'offline-d', 'offline-v1'])
  })
})

describe('opening a page', () => {
  const ready = async () => { const w = worker(); await w.install(); asked = []; return w }

  it('without a network: the kept one, at once, for every address of the site', async () => {
    const w = await ready()
    nav.onLine = false; server = () => { throw new TypeError('Failed to fetch') }
    for (const path of ['/record', '/', '/games?game=G1', '/record?practice=1']) expect(await w.text(path)).toBe(page('v1'))
    expect(asked).toEqual([])
    expect(await w.text('/assets/Record.js', { mode: 'cors' })).toBe('/assets/Record.js')
  })

  it('a network that does not answer: the kept one after 2.5 s, and at once from then on', async () => {
    const w = await ready()
    vi.useFakeTimers()
    server = () => new Promise<Response>(() => undefined)
    let first = ''; void w.text('/record').then((t) => { first = t })
    await vi.advanceTimersByTimeAsync(2400); expect(first).toBe('')
    await vi.advanceTimersByTimeAsync(200); expect(first).toBe(page('v1'))
    let next = ''; void w.text('/record').then((t) => { next = t })
    await vi.advanceTimersByTimeAsync(10); expect(next).toBe(page('v1'))
  })

  it('a server in trouble, a check for robots, a hotel\'s sign-in page: the kept one', async () => {
    const w = await ready()
    for (const answer of [() => html('down', 503), () => html('Failed to verify your browser', 403), () => html('<form>Wi-Fi</form>'), () => js('{}')]) {
      server = answer
      expect(await w.text('/record')).toBe(page('v1'))
    }
  })

  it('a newer version only with everything 紀錄比賽 needs in hand', async () => {
    const w = await ready()
    const v2 = page('v2', ['assets/app2.js', 'assets/Record.js'])
    server = (p) => { if (p === '/') return html(v2); throw new TypeError('Failed to fetch') }
    expect(await w.text('/record')).toBe(page('v1'))
    server = (p) => (p === '/' ? html(v2) : js(p))
    expect(await w.text('/record')).toBe(v2)
    expect(box.paths('offline-v2').sort()).toEqual(['/assets/Record.js', '/assets/app2.js'])
    // (its files answer from there, also for the page of the version before)
    server = () => { throw new TypeError('Failed to fetch') }
    expect(await w.text('/assets/app2.js', { mode: 'cors' })).toBe('/assets/app2.js')
  })

  it('back to a version of the site that keeps no copy: it is shown', async () => {
    const w = await ready()
    const old = '<!doctype html><script type="module" src="/assets/old.js"></script>'
    server = (p) => (p === '/' ? html(old) : js(p))
    expect(await w.text('/')).toBe(old)
  })

  it('the copy cleared by the browser: as if there were no worker', async () => {
    const w = await ready()
    box.all.clear(); server = (p) => html(`from the server ${p}`)
    expect(await w.text('/record')).toBe('from the server /record')
  })

  it('the browser\'s storage in error: every page and file from the server, as if there were no worker', async () => {
    const w = await ready()
    const broken = async () => { throw new TypeError('Failed reading data from the file system') }
    box.open = broken; box.match = broken
    server = (p) => (p.startsWith('/assets/') ? js(`from the server ${p}`) : html(`from the server ${p}`))
    expect(await w.text('/record')).toBe('from the server /record')
    expect(await w.text('/assets/app.js', { mode: 'cors' })).toBe('from the server /assets/app.js')
  })

  it('no room left on the device: a newer version is shown all the same', async () => {
    const w = await ready()
    const v2 = page('v2', ['assets/app2.js', 'assets/Record2.js'])
    const open = box.open
    server = (p) => (p === '/' ? html(v2) : js(p))
    // (the cache opens and takes nothing; or it does not even open)
    box.open = async (name) => ({ ...(await open(name)), put: async () => { throw new DOMException('Quota exceeded.', 'QuotaExceededError') } })
    expect(await w.text('/record')).toBe(v2)
    box.open = async (name) => { if (name !== 'offline-v1') throw new TypeError('no room'); return open(name) }
    expect(await w.text('/record')).toBe(v2)
    // (one that did not come at all still counts)
    server = (p) => { if (p === '/') return html(v2); throw new TypeError('Failed to fetch') }
    expect(await w.text('/record')).toBe(page('v1'))
  })

  it('the site at another address now: the browser is sent there', async () => {
    const w = await ready()
    const moved = { type: 'opaqueredirect', ok: false, status: 0, headers: new Headers(), text: async () => 'on its way' } as unknown as Response
    server = () => moved
    expect(await w.get('/record')).toBe(moved)
    expect(asked).toEqual(['/', '/record'])
  })

  it('leaves alone what is not the site\'s own page or file', async () => {
    const w = await ready()
    const other: Array<[string, object?]> = [['/v/abc/record'], ['/api/share'], ['/version.json'], ['/template.xlsx'], ['/record', { method: 'POST' }], ['/assets/app.js', { mode: 'cors', headers: new Headers({ range: 'bytes=0-' }) }], ['/hero.jpg', { mode: 'no-cors' }]]
    for (const [path, r] of other) expect(w.get(path, r), path).toBeUndefined()
    expect(w.get('/x', { url: 'https://db.test/rest/v1/games', mode: 'cors' })).toBeUndefined()
  })
})

describe('網站版本 from before the copy', () => {
  it('no longer takes the worker off this address', () => {
    const dir = mkdtempSync(join(tmpdir(), 'archive-'))
    const put = (id: string, file: string, body: string) => { mkdirSync(join(dir, id, 'assets'), { recursive: true }); writeFileSync(join(dir, id, 'assets', file), body) }
    put('old', 'index-A1.js', 'navigator.serviceWorker.getRegistrations().then(e=>e.forEach(t=>t.unregister()))')
    put('old', 'Record-B2.js', 'x.unregister()')
    put('new', 'index-C3.js', 'nothing()')
    mkdirSync(join(dir, 'empty'))
    expect(leaveWorkers(dir)).toBe(1)
    expect(readFileSync(join(dir, 'old/assets/index-A1.js'), 'utf8')).toBe('navigator.serviceWorker.getRegistrations().then(e=>e.forEach(t=>t.scope))')
    expect(readFileSync(join(dir, 'new/assets/index-C3.js'), 'utf8')).toBe('nothing()')
  })
})

describe('the build step', () => {
  const site = () => {
    const dir = mkdtempSync(join(tmpdir(), 'offline-')); mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'assets/app-1.js'), 'app'); writeFileSync(join(dir, 'boot.js'), 'boot'); writeFileSync(join(dir, 'hero.jpg'), 'a large photo')
    writeFileSync(join(dir, 'index.html'), '<head><title>x</title></head>')
    return dir
  }
  const source = { push: '// push\n', worker: 'const COPY = __COPY__\n' }

  it('lists the files, tells the page its version, and gives the same files the same version', () => {
    const [a, b] = [site(), site()].map((d) => ({ d, copy: writeCopy(d, source, ['assets/app-1.js'])! }))
    expect(a.copy.version).toBe(b.copy.version)
    expect(a.copy.files.map(([f]) => f)).toEqual(['assets/app-1.js', 'boot.js'])   // (no photo)
    expect(readFileSync(join(a.d, 'index.html'), 'utf8')).toContain(`<meta name="bafin-copy" content="${a.copy.version} assets/app-1.js" />`)
    expect(readFileSync(join(a.d, WORKER), 'utf8')).toMatch(/^\/\/ push\n/)
  })

  it('stops when the site could not open from the copy', () => {
    expect(() => writeCopy(site(), source, ['assets/gone.js'])).toThrow('assets/gone.js')
    expect(() => writeCopy(site(), source, [])).toThrow()
  })

  it('switched off, the file is still there: it takes the copies away and answers nothing', async () => {
    const d = site()
    expect(writeCopy(d, source, ['assets/app-1.js'], false)).toBeNull()
    const off = readFileSync(join(d, WORKER), 'utf8')
    expect(off).not.toContain("'fetch'")
    expect(readFileSync(join(d, 'index.html'), 'utf8')).not.toContain('bafin-copy')
    await box.open('offline-v1'); await box.open('bafin-cutout-v1')
    let done: Promise<unknown> = Promise.resolve()
    new Function('self', 'caches', off)({ addEventListener: (_: string, f: (e: object) => void) => f({ waitUntil: (p: Promise<unknown>) => { done = p } }) }, box)
    await done
    expect(box.names()).toEqual(['bafin-cutout-v1'])
  })
})
