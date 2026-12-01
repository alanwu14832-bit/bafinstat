/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { accentCss, assetUrl, resolveTeam, type TeamConfig } from './src/config/teamDefaults'
import { contentSecurityPolicy } from './src/config/security'
import { escapeHtml, socialMeta } from './src/config/social'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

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
  const manifest = () => JSON.stringify({
    name: team.org, short_name: team.short, lang: 'zh-TW', start_url: base, scope: base, display: 'standalone',
    background_color: '#f5f5f7', theme_color: '#f5f5f7',
    icons: [{ src: assetUrl(team.mark, base), sizes: 'any', type: 'image/png', purpose: 'any' }],
  }, null, 2)
  return {
    name: 'team-site',
    // A build-time constant, so a team that starts empty (VITE_TEAM_SEED=0) does not ship BaFiN's recorded
    // games in its bundle at all — not just hidden. src/data/seed.ts reads it.
    config(_, { mode }) {
      const t = resolveTeam(loadEnv(mode, process.cwd(), 'VITE_'))
      // 開場形象區: the team photo only when it is really there (a full URL, or a file in web/public); src/config/hero.ts reads it
      const there = (f: string) => (/^https?:/.test(f) || (!!f && existsSync(resolve(process.cwd(), 'public', f))) ? f : '')
      const hero = { photo: mode === 'test' ? '' : there(t.heroPhoto), mobile: mode === 'test' ? '' : there(t.heroPhotoMobile) }
      return { define: { __TEAM_SEED__: JSON.stringify(t.seed), __TEAM_HERO__: JSON.stringify(hero) } }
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
      .replaceAll('%TEAM_MARK%', escapeHtml(assetUrl(team.mark, base)))
      .replaceAll('%BASE%', escapeHtml(base))
      .replace('%SOCIAL_META%', socialMeta(team, base, { hasOgImage: hasOgImage() }))
      .replace('</head>', `<style id="team-accent">${accentCss(team)}</style>\n  </head>`),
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

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss(), teamSite()],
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
    // the tests cover the 身分分層 gate itself; this site runs with the 球員 pages open (teamDefaults.openStats)
    env: { VITE_TEAM_OPEN_STATS: '0', VITE_TEAM_OPEN_PREGAME: '0' },
  },
})
