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

/** the browser's caches, as far as the worker uses them (`damaged`: those the browser cannot read any more; `stuck`: those
 *  that never answer; `ms`: how long it takes to look anything up) */
class Box {
  all = new Map<string, Map<string, Response>>()
  damaged = new Set<string>()
  stuck = new Set<string>()
  ms = 0
  open = async (name: string) => {
    if (this.ms) await new Promise((r) => { setTimeout(r, this.ms) })
    if (!this.all.has(name)) this.all.set(name, new Map())
    const m = this.all.get(name)!
    const read = async () => { if (this.stuck.has(name)) await new Promise(() => undefined); if (this.damaged.has(name)) throw new TypeError('Unexpected internal error.') }
    return { match: async (u: string) => { await read(); return m.get(u)?.clone() }, put: async (u: string, r: Response) => { await read(); m.set(u, r) }, keys: async () => { await read(); return [...m.keys()].map((url) => ({ url })) } }
  }
  keys = async () => [...this.all.keys()]
  delete = async (name: string) => { this.damaged.delete(name); return this.all.delete(name) }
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
/** `active`: another version's worker is in charge */
function worker(copy: unknown = COPY, active: unknown = null) {
  const on: Record<string, Handler> = {}
  const skipWaiting = vi.fn(async () => undefined)
  const self = { location: new URL(`${ORIGIN}/sw-offline.js`), addEventListener: (k: string, f: Handler) => { on[k] = f }, skipWaiting, registration: { active } }
  const fetch = async (r: string | { url: string }) => { const path = (typeof r === 'string' ? r : r.url).slice(ORIGIN.length); asked.push(path); return server(path) }
  new Function('self', 'caches', 'fetch', 'navigator', code.replace('__COPY__', () => JSON.stringify(copy)))(self, box, fetch, nav)
  const run = async (kind: string, more: object = {}) => { const work: Array<Promise<unknown>> = []; on[kind]({ ...more, waitUntil: (p: Promise<unknown>) => work.push(p) }); await Promise.all(work) }
  /** the answer to a request; undefined: left to the browser */
  const get = (path: string, r: object = {}) => {
    let out: Promise<Response> | undefined
    on.fetch({ request: { url: ORIGIN + path, method: 'GET', mode: 'navigate', headers: new Headers(), ...r }, respondWith: (p: Promise<Response>) => { out = p }, waitUntil: () => undefined })
    return out
  }
  return { skipWaiting, install: () => run('install'), activate: () => run('activate'), message: (data: unknown) => run('message', { data }), get, text: async (path: string, r?: object) => (await get(path, r))!.text() }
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

  // (Chromium: a change of workers that was missed, the old one busy with the page just opened, was made up for by the next
  // opening of the site — which then never got its page)
  it('takes over in a quiet moment, and asks for it a second time', async () => {
    vi.useFakeTimers()
    let made = false
    const w = worker(COPY, { state: 'activated' })
    void w.install().then(() => { made = true })
    await vi.advanceTimersByTimeAsync(2900)
    expect(box.paths('offline-v1')).toContain('/'); expect(made).toBe(false)   // (whole, the page just opened still asking the old one)
    await vi.advanceTimersByTimeAsync(200)
    expect(made).toBe(true); expect(w.skipWaiting).not.toHaveBeenCalled()       // (the first time is the notifications' half: public/sw.js)
    await vi.advanceTimersByTimeAsync(3000)
    expect(w.skipWaiting).toHaveBeenCalledTimes(1)
    // the first one on a device has nobody to wait for
    box = new Box(); made = false
    void worker().install().then(() => { made = true })
    await vi.advanceTimersByTimeAsync(0)
    expect(made).toBe(true)
    // one that did not come whole takes nothing over
    box = new Box(); server = () => { throw new TypeError('Failed to fetch') }
    const half = worker()
    await expect(half.install()).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(half.skipWaiting).not.toHaveBeenCalled()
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
    box.open = broken; box.keys = broken
    server = (p) => (p.startsWith('/assets/') ? js(`from the server ${p}`) : html(`from the server ${p}`))
    expect(await w.text('/record')).toBe('from the server /record')
    expect(await w.text('/assets/app.js', { mode: 'cors' })).toBe('from the server /assets/app.js')
  })

  it('one version of it damaged: the others still open the site, and the page has that one made anew', async () => {
    await worker().install()
    const v2 = worker({ version: 'v2', files: [['assets/app2.js'], ['assets/Record.js']] })
    server = (p) => (p === '/' ? html(page('v2')) : js(p))
    await v2.install(); await v2.activate()
    const gone = () => { throw new TypeError('Failed to fetch') }
    box.damaged.add('offline-v2')
    for (const onLine of [false, true]) {
      nav.onLine = onLine; server = gone
      expect(await v2.text('/record')).toBe(page('v1'))
      for (const f of ['/assets/app.js', '/assets/Record.js']) expect(await v2.text(f, { mode: 'cors' })).toBe(f)
    }
    server = (p) => (p === '/' ? html(page('v2')) : js(p)); asked = []
    await v2.message('keep-copy')
    expect(box.paths('offline-v2').sort()).toEqual(['/', '/assets/Record.js', '/assets/app2.js'])
    expect(asked.sort()).toEqual(['/', '/assets/app2.js'])   // (what the older one has too comes from there)
    // (and the older one damaged says nothing about this one)
    box.damaged.add('offline-v1'); server = gone; nav.onLine = false
    expect(await v2.text('/record')).toBe(page('v2'))
    await v2.activate(); expect(box.names()).toEqual(['offline-v2'])
  })

  it('a device that takes its time to read it: without a network the page and its files still come', async () => {
    const w = await ready()
    vi.useFakeTimers()
    box.ms = 4000; server = () => { throw new TypeError('Failed to fetch') }
    const came: string[] = []
    for (const [path, r] of [['/record'], ['/assets/Record.js', { mode: 'cors' }]] as Array<[string, object?]>) void w.text(path, r).then((t) => { came.push(t) }, (e) => { came.push(String(e)) })
    await vi.advanceTimersByTimeAsync(9000)
    expect(came.sort()).toEqual(['/assets/Record.js', page('v1')])
  })

  describe('one that never answers (a damaged store can hang, not only fail)', () => {
    const v2 = () => worker({ version: 'v2', files: [['assets/app2.js'], ['assets/Record.js']] })
    const next = (p: string) => (p === '/' || p === '/record' ? html(page('v2', ['assets/app2.js'])) : js(p))
    const gone = () => { throw new TypeError('Failed to fetch') }
    /** what came of it within so many seconds */
    const within = async (s: number, p: Promise<unknown>) => { let out: unknown = 'no answer'; void p.then((r) => { out = r }, (e) => { out = e instanceof Error ? 'an error' : e }); await vi.advanceTimersByTimeAsync(s * 1000); return out }
    /** v1 whole and then stuck, before v2 */
    const old = async () => { await worker().install(); box.stuck.add('offline-v1'); server = next; asked = []; vi.useFakeTimers(); return v2() }

    it('the one before it: the new version is made and takes over, and the site opens', async () => {
      const w = await old()
      expect(await within(3, w.install().then(() => 'made'))).toBe('made')   // (it is waited for once, not once a file)
      expect(box.paths('offline-v2').sort()).toEqual(['/', '/assets/Record.js', '/assets/app2.js'])
      // (until it has taken over, the browser holds every page of the site back)
      expect(await within(5, w.activate().then(() => 'taken over'))).toBe('taken over')
      expect(await within(1, w.text('/record'))).toBe(page('v2', ['assets/app2.js']))
      server = gone; nav.onLine = false
      expect(await within(1, w.text('/record'))).toBe(page('v2', ['assets/app2.js']))
      expect(await within(1, w.text('/assets/app2.js', { mode: 'cors' }))).toBe('/assets/app2.js')
    })

    it('this version\'s own: the server\'s page and files, without waiting for it again each time', async () => {
      await worker().install()
      const w = v2(); server = next
      await w.install(); await w.activate()
      box.stuck.add('offline-v2'); vi.useFakeTimers()
      expect(await within(3, w.text('/record'))).toBe(page('v2', ['assets/app2.js']))
      expect(await within(0.1, w.text('/assets/app2.js', { mode: 'cors' }))).toBe('/assets/app2.js')
      expect(await within(0.1, w.text('/record'))).toBe(page('v2', ['assets/app2.js']))
      // the server's answer takes its time, and nothing else is there: it is shown when it comes
      box.all.delete('offline-v1'); await vi.advanceTimersByTimeAsync(61_000)
      server = async (p) => { await new Promise((r) => { setTimeout(r, 6000) }); return next(p) }
      expect(await within(9, w.text('/record'))).toBe(page('v2', ['assets/app2.js']))
    })

    it('this version\'s own, without a network: the version before it', async () => {
      await worker().install()
      const w = v2(); server = next
      await w.install(); await w.activate()
      box.stuck.add('offline-v2'); vi.useFakeTimers(); server = gone
      for (const onLine of [false, true]) {
        nav.onLine = onLine
        expect(await within(6, w.text('/record'))).toBe(page('v1'))
        for (const f of ['/assets/app.js', '/assets/Record.js']) expect(await within(6, w.text(f, { mode: 'cors' }))).toBe(f)
      }
    })

    it('none that answers and no network: an error in the end, never a page that goes on loading', async () => {
      const w = await ready()
      box.stuck.add('offline-v1'); vi.useFakeTimers(); server = gone
      for (const [path, r] of [['/record'], ['/assets/app.js', { mode: 'cors' }]] as Array<[string, object?]>) expect(await within(40, w.text(path, r))).toBe('an error')
    })

    it('made anew when a page says so', async () => {
      const w = await ready()
      box.stuck.add('offline-v1'); vi.useFakeTimers()
      box.delete = async (name) => { box.stuck.delete(name); return box.all.delete(name) }
      expect(await within(30, w.message('keep-copy').then(() => 'done'))).toBe('done')
      expect(box.paths('offline-v1').sort()).toEqual(['/', '/assets/Record.js', '/assets/app.js'])
    })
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
    const run = async (kind: string) => {
      const self = { skipWaiting: vi.fn(), registration: { active: {} }, addEventListener: (k: string, f: (e: object) => void) => { if (k === kind) f({ waitUntil: (p: Promise<unknown>) => { done = p } }) } }
      let done: Promise<unknown> | null = null
      new Function('self', 'caches', off)(self, box)
      return { self, done: done as Promise<unknown> | null }
    }
    await (await run('activate')).done
    expect(box.names()).toEqual(['bafin-cutout-v1'])
    // (one that cannot be taken away holds nobody back, and the others go)
    vi.useFakeTimers()
    for (const v of ['v1', 'v2']) await box.open(`offline-${v}`)
    const { delete: del } = box
    box.delete = async (name) => (name === 'offline-v1' ? new Promise(() => undefined) : del(name))
    let over = false
    void (await run('activate')).done!.then(() => { over = true })
    await vi.advanceTimersByTimeAsync(2500)
    expect(over).toBe(true); expect(box.names()).toEqual(['bafin-cutout-v1', 'offline-v1'])
    // (and it takes over as the others do)
    const { self } = await run('install')
    await vi.advanceTimersByTimeAsync(5900)
    expect(self.skipWaiting).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(self.skipWaiting).toHaveBeenCalledTimes(1)
  })
})
