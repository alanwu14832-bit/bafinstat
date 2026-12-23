/** The Cloudflare sites' worker (worker/index.js, 2026-12-22): a missing file is never kept, a chat app gets the preview. */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

const FILE = resolve(__dirname, '../../worker/index.js')
const PAGE = '<title>站名</title><meta name="apple-mobile-web-app-title" content="我隊" /><meta property="og:title" content="站名" />'
const LINE = { 'User-Agent': 'facebookexternalhit/1.1;line-poker/1.0' }

describe.runIf(existsSync(FILE))('the worker', () => {
  const files = vi.fn(async (r: Request | URL) => {
    const path = new URL(r instanceof Request ? r.url : r).pathname
    return path === '/version.json'
      ? new Response(JSON.stringify({ supabase: { url: 'https://db', key: 'k' } }))
      : new Response(PAGE, { headers: { ETag: '"x"', 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Frame-Options': 'DENY' } })
  })
  const ask = async (path: string, headers: Record<string, string> = {}, method = 'GET') => {
    const worker = ((await import(/* @vite-ignore */ FILE)) as { default: { fetch: (r: Request, env: unknown) => Promise<Response> } }).default
    return worker.fetch(new Request(`https://site${path}`, { headers, method }), { ASSETS: { fetch: files } })
  }
  it('a file that is not there is a 404 nobody keeps', async () => {
    for (const p of ['/assets/index-gone.js', '/v/2026-12-01/assets/gone.css']) {
      const r = await ask(p)
      expect([r.status, r.headers.get('Cache-Control')]).toEqual([404, 'no-store'])
    }
    expect(files).not.toHaveBeenCalled()
  })
  it('a chat app reading a game gets its score; everyone else the page as it is', async () => {
    vi.stubGlobal('fetch', async (u: string) => new Response(JSON.stringify(u.includes('/games?') ? [{ id: 'G1', date: '2026-12-13', tournament: '新生盃', opponent: '經濟', home_away: '客' }] : u.includes('/batting_pa') ? [{ run: 1, result: '一安' }] : [])))
    const r = await ask('/games/G1', LINE)
    expect(await r.text()).toContain('content="我隊 1:0 經濟（勝）"')
    expect([r.headers.get('ETag'), r.headers.get('Cache-Control'), r.headers.get('X-Frame-Options')]).toEqual([null, 'no-store', 'DENY'])
    for (const [path, headers, method] of [['/games/G1', {}, 'GET'], ['/games', LINE, 'GET'], ['/players', LINE, 'GET']] as const) {
      expect(await (await ask(path, headers, method)).text(), path).toBe(PAGE)
    }
    vi.unstubAllGlobals()
  })
})
