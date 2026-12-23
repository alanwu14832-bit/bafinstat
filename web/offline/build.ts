/**
 * 離線版 (2026-12-23): once a build has written every file, list what a recorder's device keeps and write the service
 * worker that keeps it: dist/sw-offline.js = public/sw.js (the notifications) + offline/worker.js with the list in it.
 * The page is told its version and the files 紀錄比賽 cannot open without (`<meta name="bafin-copy">`): lib/offline.ts
 * reads the first, a worker of an earlier version the second.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadEnv, type Plugin, type Rollup } from 'vite'

/** The off switch. With false the file is still written, as a worker that takes the copies away and answers nothing.
 *  Never leave the file out of a build instead: the hosts answer a missing file with the page, which a browser refuses
 *  as a script — and the old worker would stay on every recorder's device. */
export const KEEP_COPY = true

export const WORKER = 'sw-offline.js'
/** the files outside assets/ a page asks for (the hero photo, the Excel template and the link preview are not among them) */
const TOP = ['boot.js', 'manifest.webmanifest', 'mark-s.png', 'mark.png']
/** the pages a recorder opens first: a newer version is shown to them only once these are in hand */
const PAGES = ['/src/pages/Record.tsx', '/src/pages/Overview.tsx']

const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex').slice(0, 16)

/** The app's own script and stylesheet and those of `pages`, with everything they import. */
export function neededFiles(bundle: Rollup.OutputBundle, pages: string[] = PAGES): string[] {
  const out = new Set<string>()
  const add = (file: string) => {
    const c = bundle[file]
    if (out.has(file) || c?.type !== 'chunk') return
    out.add(file)
    c.viteMetadata?.importedCss.forEach((f) => out.add(f))
    c.imports.forEach(add)
  }
  for (const c of Object.values(bundle)) if (c.type === 'chunk' && (c.isEntry || pages.some((p) => c.moduleIds.some((id) => id.endsWith(p))))) add(c.fileName)
  return [...out].sort()
}

export interface OfflineCopy { version: string; files: Array<[path: string] | [path: string, hash: string]> }

/** What is kept of the finished site in `dir`: the same files give the same version, whenever and wherever they are built. */
export function listCopy(dir: string, code: string): OfflineCopy {
  const files: OfflineCopy['files'] = [
    ...readdirSync(join(dir, 'assets')).filter((f) => /\.(js|css|woff2|png|webp|svg)$/.test(f)).sort().map((f): [string] => [`assets/${f}`]),
    ...TOP.filter((f) => existsSync(join(dir, f))).map((f): [string, string] => [f, sha(readFileSync(join(dir, f)))]),
  ]
  return { version: sha([code, readFileSync(join(dir, 'index.html'), 'utf8'), JSON.stringify(files)].join('\n')), files }
}

const GONE = `
// 離線版 is switched off (offline/build.ts): the kept copies go, and every page and file comes from the server. (Nothing waits
// here for a store that gives no answer, and it takes over in a quiet moment: offline/worker.js says why.)
const goodbye = async () => Promise.all((await caches.keys()).filter((k) => k.startsWith('offline-')).map((k) => caches.delete(k)))
self.addEventListener('install', (e) => e.waitUntil((async () => {
  if (self.registration.active) await new Promise((r) => { setTimeout(r, 3000) })
  setTimeout(() => void self.skipWaiting(), 3000)
})()))
self.addEventListener('activate', (e) => e.waitUntil(Promise.race([goodbye().catch(() => undefined), new Promise((r) => { setTimeout(r, 2500) })])))
`

/** Write the worker into the finished site, and the version into its page. */
export function writeCopy(dir: string, source: { push: string; worker: string }, need: string[], on = KEEP_COPY): OfflineCopy | null {
  if (!on) { writeFileSync(join(dir, WORKER), source.push + GONE); return null }
  const copy = listCopy(dir, source.push + source.worker)
  const missing = need.filter((f) => !copy.files.some(([path]) => path === f))
  if (!need.length || missing.length) throw new Error(`[offline] the site cannot open without ${missing.join(', ') || 'its own script'}, which is not in the copy`)
  writeFileSync(join(dir, WORKER), `${source.push}\n${source.worker.replace('__COPY__', () => JSON.stringify(copy))}`)
  const page = join(dir, 'index.html'), html = readFileSync(page, 'utf8')
  if (!html.includes('</head>')) throw new Error('[offline] index.html has no </head>')
  writeFileSync(page, html.replace('</head>', () => `  <meta name="bafin-copy" content="${[copy.version, ...need].join(' ')}" />\n  </head>`))
  return copy
}

export function offlineCopy(): Plugin {
  let root = '', saved = false
  return {
    name: 'offline-copy',
    apply: 'build',
    configResolved(c) { root = c.root; saved = !!loadEnv(c.mode, c.envDir || c.root, 'VITE_').VITE_ARCHIVE_ID },
    // (by now public/ and index.html are on the disk too)
    writeBundle(options, bundle) {
      if (saved || !options.dir) return   // 網站版本: a saved copy keeps none of its own
      const read = (f: string) => readFileSync(join(root, f), 'utf8')
      const copy = writeCopy(options.dir, { push: read('public/sw.js'), worker: read('offline/worker.js') }, neededFiles(bundle))
      this.info(copy ? `${WORKER}: version ${copy.version}, ${copy.files.length} files` : `${WORKER}: switched off`)
    },
  }
}
