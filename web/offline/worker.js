/*
 * 離線版 (2026-12-23, the user: 「沒網路也打得開紀錄比賽」). The second half of dist/sw-offline.js, after public/sw.js (the
 * notifications): the device of a 紀錄員 keeps a whole copy of the site, so 紀錄比賽 opens at a field without a signal.
 * offline/build.ts writes this build's version and its files into COPY after every build; lib/offline.ts registers the
 * worker for 紀錄員 and 管理者 only, readers never get it.
 *
 * One rule: never a page whose files are not all in hand. A copy counts once it is whole (its page is stored last), and
 * the server's page is shown only when it answers in time — a newer version with everything 紀錄比賽 needs.
 */
const COPY = __COPY__

const PREFIX = 'offline-'
const MINE = PREFIX + COPY.version
const BASE = new URL('./', self.location.href).pathname
const at = (path) => new URL(BASE + path, self.location.origin).href
const LOOSE = { ignoreVary: true }

/** How long a page opened on a poor signal waits for the server before the copy is shown: for its answer, and in all. */
const ANSWER_MS = 2500
const ALL_MS = 5000

const within = (ms, p) => Promise.race([p, new Promise((r) => { setTimeout(r, Math.max(0, ms), null) })])

/* ------------------------------------------------------------------ making the copy */

/** the answer as it is kept: read to the end, never "redirected" (a browser refuses that for a page) */
const rebuilt = (body, res) => {
  const headers = new Headers(res.headers)
  for (const h of ['content-encoding', 'content-length', 'vary']) headers.delete(h)
  return new Response(body, { status: 200, headers })
}
const digest = async (body) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
/** a request that gets no answer is given up: left open, the browser would have the next one for the same file wait for it */
const upTo = (ms) => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {})

/** One file into a copy. A name under assets/ says what is in it, so any copy that has it already will do; the others
 *  are compared with the build's (`hash`): while a release is spreading the server can still answer with the old ones. */
async function keep(cache, path, hash, ms = 30000) {
  const url = at(path)
  if (!hash) {
    const had = await caches.match(url, LOOSE)
    if (had) return cache.put(url, had)
  }
  let why = ''
  // (a second try past the browser's own cache: it may hold on to a page in a script's place)
  for (const mode of [hash ? 'no-store' : 'default', 'reload']) {
    const res = await fetch(url, { cache: mode, ...upTo(ms) })
    why = `${path}: ${res.status} ${res.headers.get('content-type')}`
    if (!res.ok || /html/.test(res.headers.get('content-type') ?? 'html')) continue
    const body = await res.arrayBuffer()
    if (!hash || (await digest(body)) === hash) return cache.put(url, rebuilt(body, res))
    why = `${path}: another version`
  }
  throw new Error(why)
}

const isWhole = async () => (await (await caches.open(MINE)).keys()).length > COPY.files.length

/** The whole copy. What an earlier try got is not fetched again: an iPad locked half-way ends the work without a word. */
async function keepAll() {
  const cache = await caches.open(MINE)
  const have = new Set((await cache.keys()).map((r) => r.url))
  const todo = COPY.files.filter(([path]) => !have.has(at(path)))
  const lane = async () => { for (let f = todo.shift(); f; f = todo.shift()) await keep(cache, ...f) }
  await Promise.all([lane(), lane(), lane(), lane(), lane()])
  // the page itself last, and only this version's
  if (!have.has(at(''))) {
    const res = await fetch(at(''), { cache: 'no-store', ...upTo(30000) })
    const html = await res.text()
    if (!res.ok || about(html)?.version !== COPY.version) throw new Error('the page on the server is of another version')
    await cache.put(at(''), rebuilt(html, res))
  }
  if (!(await isWhole())) throw new Error('the copy was cleared meanwhile')
}

/** What a page says of itself: its version and the files it cannot start without (offline/build.ts). A page of this
 *  site without that line comes from a version that keeps no copy; anything else is not this site (a hotel's sign-in). */
function about(html) {
  const said = /<meta name="bafin-copy" content="([^"]*)"/.exec(html)
  if (said) { const [version, ...need] = said[1].split(' '); return { version, need } }
  const need = [...html.matchAll(/(?:src|href)="[^"]*?(assets\/[^"/]+\.(?:js|css))"/g)].map((m) => m[1])
  return need.length ? { version: 'next', need } : null
}

/** Copies no longer wanted: half-made ones, and all but this one and the three before it — a page still open runs the
 *  version it was opened with, and asks for that version's files long after the server has dropped them. */
async function tidy() {
  const whole = []
  for (const name of (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== MINE)) {
    if (await (await caches.open(name)).match(at(''), LOOSE)) whole.push(name)
    else await caches.delete(name)
  }
  for (const name of whole.slice(0, -3)) await caches.delete(name)
}

self.addEventListener('install', (e) => e.waitUntil(keepAll()))
self.addEventListener('activate', (e) => e.waitUntil(tidy()))

// lib/offline.ts: the browser has cleared the files while this worker stayed — the only time a page speaks to it. (A
// worker woken by a message in the moment a newer one is taking over holds the change up: a page that wants to know
// whether the copy is there looks at the caches itself.)
self.addEventListener('message', (e) => { if (e.data === 'keep-copy') e.waitUntil(keepAll().catch(() => undefined)) })

/* ------------------------------------------------------------------ answering */

/** The server's page, read to the end: a weak signal can stop half-way. Null when there is none worth showing; `moved`
 *  when the site has another address now. (Asked for at the site's own address: every page of the site is the same file.) */
async function newest() {
  try {
    const res = await fetch(at(''), { cache: 'no-store', redirect: 'manual', ...upTo(10000) })
    if (res.type === 'opaqueredirect') return { moved: true }
    if (!res.ok || !/html/.test(res.headers.get('content-type') ?? '')) return null
    const html = await res.text()
    const it = about(html)
    return it && { ...it, page: rebuilt(html, res) }
  } catch { return null }
}

const none = () => undefined

/** Another version's files, before its page is shown: they go where that version's own worker will look for them. One that
 *  came is in hand also where there was no room to keep it: a full device went on with its old version, release after
 *  release. */
async function bring({ version, need }) {
  const cache = await caches.open(PREFIX + version).catch(none)
  const soft = { put: async (url, res) => cache?.put(url, res).catch(none) }
  await Promise.all(need.map(async (path) => { if (!(await cache?.match(at(path), LOOSE).catch(none))) await keep(soft, path, '', ALL_MS) }))
}

/** (An error here is "nothing kept", for the page and for every file: the browser's list of caches can be damaged — a full
 *  device, a power cut —, and an answer that never came would have closed the whole site on that device, for good.) */
const mine = async (url) => (await caches.open(MINE)).match(url, LOOSE)

let silentAt = 0
async function page(event) {
  const start = Date.now()
  const kept = await within(ANSWER_MS, mine(at('')).catch(none))
  if (!kept) return fetch(event.request)          // the browser cleared the copy: as if there were no worker
  if (navigator.onLine === false) return kept
  const asked = newest().then((got) => { if (got) silentAt = 0; return got })
  event.waitUntil(asked)
  // (a field's Wi-Fi without internet: only the first page waits for it)
  const got = Date.now() - silentAt < 60000 ? null : await within(ANSWER_MS, asked)
  if (!got) { silentAt = Date.now(); return kept }
  if (got.moved) return fetch(event.request)      // the browser goes there itself
  if (got.version === COPY.version) return got.page
  const files = bring(got).then(() => true, () => false)
  event.waitUntil(files)
  return (await within(ALL_MS - (Date.now() - start), files)) ? got.page : kept
}

/** A file of the site: from this copy, from the version an open page still runs, else from the server. */
async function file(request) {
  const kept = async () => (await mine(request.url)) ?? caches.match(request.url, LOOSE)
  return (await within(ANSWER_MS, kept().catch(none))) ?? fetch(request)
}

const TOP = new Set(COPY.files.map(([path]) => path).filter((path) => !path.startsWith('assets/')))

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || request.headers.has('range') || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return
  const path = url.pathname.slice(BASE.length)
  // 網站版本 (/v/<id>/) and the host's own answers (/api/) are nobody's copy
  if (/^(v|api)\//.test(path)) return
  // (an address with a dot in its last part is a file: the Excel template, version.json)
  if (request.mode === 'navigate') { if (!/\.[^/]*$/.test(path)) e.respondWith(page(e)) }
  else if (path.startsWith('assets/') || TOP.has(path)) e.respondWith(file(request))
})
