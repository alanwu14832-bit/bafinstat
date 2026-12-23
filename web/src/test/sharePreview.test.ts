/**
 * What LINE shows for a link to a game (share/preview.mjs, 2026-12-22), and that the two hosts ask for the same fetchers.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fillTags, gameIdOf, gamePreview, isPreviewFetcher, previewPage, teamOf, type PreviewGame } from '../../share/preview.mjs'
import { SEED_DATASET } from '../data/seed'
import { summarizeGame } from '../data/stats'

const LINE = 'facebookexternalhit/1.1;line-poker/1.0'
const LINE_BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.1.0'
const TEAM = '我隊'
const HTML = `<html><head><meta name="apple-mobile-web-app-title" content="A &amp; B" /><title>站名</title>
<meta name="description" content="站的說明" /><meta property="og:title" content="站名" /><meta property="og:description" content="站的說明" /><meta property="og:image" content="https://x/og.png" /></head><body></body></html>`
const NOW = Date.parse('2026-12-20T12:00:00Z')
const game = (g: Partial<PreviewGame['game']> = {}, rest: Partial<PreviewGame> = {}): PreviewGame => ({
  game: { id: 'G1', date: '2026-12-13', tournament: '新生盃', opponent: '經濟', home_away: '客', venue: '台大棒球場', ...g }, bat: [], pit: [], draft: null, ...rest,
})
const bat = [{ run: 1, result: '全壘打' }, { run: 1, result: '四壞' }, { run: 0, result: '一安' }]
const pit = [{ code: 'ER', result: '二安' }, { code: 'III', result: '三振' }]

describe('which addresses and which visitors', () => {
  it('a game\'s page, or a game opened over the list', () => {
    expect(gameIdOf('/games/G20261213-01')).toBe('G20261213-01')
    expect(gameIdOf('/games/G1~2?tab=bat')).toBe('G1')
    expect(gameIdOf('/games?view=results&game=G1')).toBe('G1')
    for (const other of ['/', '/games', '/games?view=results', '/players?game=G1', '/games/a/b', '/games/%E0%A4%A', '/games/a b', `/games/${'x'.repeat(90)}`]) expect(gameIdOf(other), other).toBeNull()
  })
  it('chat apps\' fetchers, never a reader in LINE\'s own browser', () => {
    for (const ua of [LINE, 'Twitterbot/1.0', 'TelegramBot (like TwitterBot)', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)']) expect(isPreviewFetcher(ua), ua).toBe(true)
    for (const ua of [LINE_BROWSER, 'Mozilla/5.0 (Windows NT 10.0) Chrome/140', '', null, undefined]) expect(isPreviewFetcher(ua)).toBe(false)
  })
})

describe('the two lines', () => {
  it('a finished game: the score, who won, and the hits', () => {
    expect(gamePreview(TEAM, game({}, { bat, pit }), NOW)).toEqual({ title: '我隊 2:1 經濟（勝）', description: '12/13（日）新生盃・客場・台大棒球場｜安打 2:1' })
    expect(gamePreview(TEAM, game({ home_away: '主', venue: null }, { bat: [], pit }), NOW)).toEqual({ title: '我隊 0:1 經濟（敗）', description: '12/13（日）新生盃・主場｜安打 0:1' })
    expect(gamePreview(TEAM, game({}, { bat: [{ run: 0, result: '三振' }], pit: [] }), NOW).title).toBe('我隊 0:0 經濟（和）')
  })
  it('one still to come: when and against whom; a cancelled one says so', () => {
    expect(gamePreview(TEAM, game({ date: '2026-12-25', time: '14:30', status: 'scheduled' }), NOW)).toEqual({ title: '12/25（五）14:30 我隊 vs 經濟', description: '新生盃・客場・台大棒球場' })
    expect(gamePreview(TEAM, game({ status: 'cancelled' }), NOW).title).toBe('我隊 vs 經濟（取消）')
  })
  it('one being recorded gets no score: a chat keeps its preview, and the score moves on', () => {
    const draft = (d: object) => gamePreview(TEAM, game({}, { bat, pit, draft: { updated_at: '2026-12-20T11:50:00Z', finished: 'false', practice: 'false', ...d } }), NOW).title
    expect(draft({})).toBe('我隊 vs 經濟（比賽進行中）')
    expect(draft({ suspended: 'true' })).toBe('我隊 vs 經濟（保留中）')
    expect(draft({ finished: 'true' })).toBe('我隊 2:1 經濟（勝）')
    expect(draft({ practice: 'true' })).toBe('我隊 2:1 經濟（勝）')
    expect(draft({ updated_at: '2026-12-13T09:00:00Z' })).toBe('我隊 2:1 經濟（勝）')
  })
  it('a played game with no rows has no score to show', () => { expect(gamePreview(TEAM, game(), NOW)).toEqual({ title: '我隊 vs 經濟', description: '12/13（日）新生盃・客場・台大棒球場' }) })
  it('an 隊內賽 is named by its side', () => { expect(gamePreview(TEAM, game({ intra: '紅隊', opponent: '白隊' }, { bat, pit }), NOW)).toEqual({ title: '紅隊 2:1 白隊（勝）', description: '12/13（日）隊內賽・台大棒球場｜安打 2:1' }) })
  it('counts runs and hits as the site does, on every built-in game', () => {
    for (const g of SEED_DATASET.games.filter((x) => !x.status)) {
      const s = summarizeGame(SEED_DATASET, g)
      const rows: Partial<PreviewGame> = {
        bat: SEED_DATASET.batting.filter((p) => p.gameId === g.id).map((p) => ({ run: p.run, result: p.result })),
        pit: SEED_DATASET.pitching.filter((p) => p.gameId === g.id).map((p) => ({ code: p.code ?? null, result: p.result })),
      }
      const p = gamePreview(TEAM, game({ opponent: g.opponent }, rows), NOW)
      expect(p.title).toContain(` ${s.runsUs}:${s.runsOpp} `)
      expect(p.description).toContain(`安打 ${s.hitsUs}:${s.hitsOpp}`)
    }
  })
})

describe('the page a chat app gets', () => {
  const db = { url: 'https://db', key: 'k' }
  const answers = (over: Record<string, unknown> = {}) => (async (u: string | URL | Request) => {
    const table = /v1\/(\w+)/.exec(String(u))![1]
    const body = { games: [game().game], batting_pa: bat, pitching_pa: pit, record_drafts: [], ...over }[table]
    return new Response(JSON.stringify(body), { status: body === undefined ? 500 : 200 })
  }) as typeof fetch
  it('carries the game in its title and tags, the rest as it was', async () => {
    const out = await previewPage(HTML, '/games/G1', db, answers())
    expect(out).toContain('<title>A &amp; B 2:1 經濟（勝）</title>')
    expect(out).toContain('<meta property="og:title" content="A &amp; B 2:1 經濟（勝）" />')
    expect(out).toContain('<meta property="og:image" content="https://x/og.png" />')
    expect(out).not.toContain('站的說明')
  })
  it('stays the plain page for any other address, a game that is not there, or a database that does not answer', async () => {
    expect(await previewPage(HTML, '/players', db, answers())).toBe(HTML)
    expect(await previewPage(HTML, '/games/G1', null, answers())).toBe(HTML)
    expect(await previewPage(HTML, '/games/G1', db, answers({ games: [] }))).toBe(HTML)
    expect(await previewPage(HTML, '/games/G1', db, answers({ games: undefined }))).toBe(HTML)
    expect(await previewPage(HTML, '/games/G1', db, (async () => { throw new Error('offline') }) as typeof fetch)).toBe(HTML)
  })
  it('a name is text, never markup or a pattern', () => {
    const out = fillTags(HTML, { title: `$& "><script>x</script>`, description: `it's $1` })
    expect(out).not.toContain('<script>')
    expect(out).toContain('$&amp; &quot;&gt;&lt;script&gt;')
    expect(out).toContain('it&#39;s $1')
    expect(teamOf(HTML)).toBe('A & B')
  })
})

describe('the host sends chat apps there', () => {
  const read = (f: string) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
  const has = (f: string) => existsSync(resolve(__dirname, '../..', f))
  it.runIf(has('api/share.js'))('Vercel: the same fetchers, before the rule that answers every page', () => {
    const { rewrites } = JSON.parse(read('vercel.json')) as { rewrites: Array<{ source: string; destination: string; has?: Array<{ key: string; value: string }> }> }
    const [game1, list, rest] = rewrites
    expect([game1.source, list.source, rest.destination]).toEqual(['/games/:game', '/games', '/index.html'])
    for (const r of [game1, list]) {
      const re = new RegExp(`^${r.has![0].value}$`)
      expect(r.destination.startsWith('/api/share')).toBe(true)
      expect(re.test(LINE)).toBe(true)
      expect(re.test(LINE_BROWSER)).toBe(false)
    }
  })
  // a missing file under /assets/ must not be kept for a year like the files that are there (worker/index.js does it on Cloudflare)
  it.runIf(has('api/gone.js'))('Vercel: a file that is not there is a 404 nobody keeps', async () => {
    const conf = JSON.parse(read('vercel.json')) as { rewrites: Array<{ source: string; destination: string }>; functions: Record<string, unknown> }
    const at = (path: string) => conf.rewrites.filter((r) => !('has' in r)).find((r) => new RegExp(`^${r.source}$`).test(path))?.destination
    expect([at('/assets/index-OLD.js'), at('/batting'), at('/v/9f/assets/x.js')]).toEqual(['/api/gone', '/index.html', '/index.html'])
    expect(Object.keys(conf.functions).every((f) => has(f))).toBe(true)
    const { GET, HEAD } = await import(/* @vite-ignore */ resolve(__dirname, '../..', 'api/gone.js')) as Record<string, () => Response>
    for (const answer of [GET, HEAD]) { const r = answer(); expect([r.status, r.headers.get('Cache-Control')]).toEqual([404, 'no-store']) }
  })
  it.runIf(has('worker/index.js'))('Cloudflare: the worker is switched on and can read the site\'s files', () => {
    const conf = read('wrangler.jsonc')
    expect(conf).toContain('"main": "worker/index.js"')
    expect(conf).toMatch(/"binding":\s*"ASSETS"/)
  })
})
