/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { accentCss, assetUrl, resolveTeam, type TeamConfig } from './src/config/teamDefaults'
import { contentSecurityPolicy } from './src/config/security'
import { escapeHtml, socialMeta } from './src/config/social'
import { offlineCopy } from './offline/build'
import { nineSizes } from './scripts/nine-sizes'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** the widths Vercel's resizer may be asked for: web/vercel.json is the one list (the other hosts' folders have no such file) */
const PHOTO_WIDTHS: number[] = existsSync(resolve(process.cwd(), 'vercel.json')) ? (JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')).images?.sizes ?? []) : []

/**
 * Puts this deployment's team (VITE_TEAM_*, see src/config/teamDefaults.ts) into the parts the app cannot
 * set itself: the page title, link-preview and home-screen tags in index.html, and the web app manifest.
 */
function teamSite(): Plugin {
  let team: TeamConfig
  let base = '/'
  let supabaseUrl: string | undefined
  let publicDir = ''
  // the 1200×630 link-preview picture: a full URL, or a file that is really in web/public (else the logo is used)
  const hasOgImage = () => /^https?:/.test(team.ogImage) || (!!publicDir && existsSync(resolve(publicDir, team.ogImage)))
  // the home-screen icon: an opaque picture of its own when web/public has one (icon-180.png, icon-512.png: iOS fills a
  // transparent mark with black, and a line drawing disappears in it), else the mark
  const own = (f: string) => team.mark === 'mark.png' && !!publicDir && existsSync(resolve(publicDir, f))
  const manifest = () => JSON.stringify({
    name: team.org, short_name: team.short, lang: 'zh-TW', start_url: base, scope: base, display: 'standalone',
    background_color: '#f5f5f7', theme_color: '#f5f5f7',
    icons: [own('icon-512.png')
      ? { src: assetUrl('icon-512.png', base), sizes: '512x512', type: 'image/png', purpose: 'any' }
      : { src: assetUrl(team.mark, base), sizes: 'any', type: 'image/png', purpose: 'any' }],
  }, null, 2)
  return {
    name: 'team-site',
    // A build-time constant, so a team that starts empty (VITE_TEAM_SEED=0) does not ship BaFiN's recorded
    // games in its bundle at all — not just hidden. src/data/seed.ts reads it.
    config(_, { mode }) {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      const t = resolveTeam(env)
      // a site with its own database never starts from the built-in games (src/store/data.ts), so it does not carry them
      const seed = t.seed && !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY)
      // 開場形象區: the team photo only when it is really there (a full URL, or a file in web/public); src/config/hero.ts reads it
      const there = (f: string) => (/^https?:/.test(f) || (!!f && existsSync(resolve(process.cwd(), 'public', f))) ? f : '')
      const hero = { photo: mode === 'test' ? '' : there(t.heroPhoto), mobile: mode === 'test' ? '' : there(t.heroPhotoMobile) }
      // on Vercel the players' photos come through its resizer (src/lib/photoSrc.ts): the widths vercel.json allows
      const widths = process.env.VERCEL && !env.VITE_ARCHIVE_ID ? PHOTO_WIDTHS.join(',') : ''
      return { define: { __TEAM_SEED__: JSON.stringify(seed), __TEAM_HERO__: JSON.stringify(hero), 'import.meta.env.VITE_PHOTO_WIDTHS': JSON.stringify(widths) } }
    },
    configResolved(config) {
      const env = loadEnv(config.mode, config.envDir || process.cwd(), 'VITE_')
      team = resolveTeam(env)
      supabaseUrl = env.VITE_SUPABASE_URL
      base = config.base
      publicDir = config.publicDir
    },
    transformIndexHtml: (html, ctx) => html
      // the built site only (the dev server needs inline scripts and its own websocket)
      .replace('<meta charset="UTF-8" />', ctx.server ? '<meta charset="UTF-8" />' : `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${escapeHtml(contentSecurityPolicy(supabaseUrl))}" />`)
      .replaceAll('%TEAM_ORG%', escapeHtml(team.org))
      .replaceAll('%TEAM_SHORT%', escapeHtml(team.short))
      .replaceAll('%TEAM_ICON%', escapeHtml(assetUrl(own('icon-180.png') ? 'icon-180.png' : team.mark, base)))
      .replaceAll('%TEAM_MARK%', escapeHtml(assetUrl(team.mark, base)))
      // the tab icon: the small copy of the default mark (public/mark-s.png, 128 px); a mark of the team's own as it is
      .replaceAll('%TEAM_MARK_S%', escapeHtml(assetUrl(team.mark === 'mark.png' ? 'mark-s.png' : team.mark, base)))
      .replaceAll('%BASE%', escapeHtml(base))
      .replace('%SOCIAL_META%', socialMeta(team, base, { hasOgImage: hasOgImage() }))
      .replace('</head>', `<style id="team-accent">${accentCss(team)}</style>\n  </head>`)
      .replace(/[\s\S]*/, (page) => (ctx.server ? page : appFirst(page, supabaseUrl))),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.endsWith('/manifest.webmanifest')) return next()
        res.setHeader('Content-Type', 'application/manifest+json')
        res.end(manifest())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest() })
    },
  }
}

/**
 * The built page asks for the app first. Vite writes the app's own tags (its script, the files it needs at once, its
 * stylesheet) at the end of <head>, after boot.js; on a slow phone they only started once boot.js had come and run
 * (measured 2026-12-07: 0.5 s lost before the largest download began). They go in front of it, and the database's
 * address is opened early (preconnect), so the first data request does not pay for the connection after the app runs.
 */
function appFirst(html: string, supabaseUrl: string | undefined): string {
  const boot = html.match(/[ \t]*<script src="[^"]*boot\.js"><\/script>\n?/)
  if (!boot) return html
  const tags: string[] = []
  const rest = html.replace(/[ \t]*<(?:script type="module" crossorigin src="[^"]+"><\/script|link rel="(?:modulepreload|stylesheet)" crossorigin href="[^"]+")>\n?/g, (tag) => { tags.push(tag.trim()); return '' })
  let origin = ''
  try { if (supabaseUrl) origin = new URL(supabaseUrl).origin } catch { /* not an address: no preconnect */ }
  if (origin) tags.unshift(`<link rel="preconnect" href="${escapeHtml(origin)}" crossorigin />`)
  if (!tags.length) return html
  return rest.replace(boot[0], tags.map((t) => `    ${t}\n`).join('') + boot[0])
}

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss(), teamSite(), offlineCopy()],
  // 九種字級: the sizes the new pages may use (scripts/nine-sizes.ts)
  css: { postcss: { plugins: [nineSizes()] } },
  build: {
    chunkSizeWarningLimit: 1500,
  },
  // the 自動去背 worker (lib/cutout.worker.ts) is a module: ONNX Runtime loads its WebAssembly glue with import()
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // a page's file, fetched when it is first opened, can take seconds on a busy machine: that is no failure
    testTimeout: 20_000,
    // the tests cover the 身分分層 gate itself; this site runs with the 球員 pages open (teamDefaults.openStats)
    env: { VITE_TEAM_OPEN_STATS: '0', VITE_TEAM_OPEN_PREGAME: '0' },
  },
})
