// 總控台: write dist/version.json — which commit this build is, when it was built, where its database is and what
// that database should hold (web/schema-manifest.json). The maintainer's control console reads it every few minutes to
// say whether a site runs the newest version and whether its database has every migration.
// Nothing in it is secret: the commit is public, and the Supabase address and publishable key are in the site's own
// JavaScript already. Runs after every build (npm "postbuild"); never fails the build. A saved copy (網站版本) has none.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

try {
  const dist = resolve(process.cwd(), 'dist')
  if (process.env.VITE_ARCHIVE_ID) console.log('[version] skipped: this build is itself a saved copy')
  else if (!existsSync(dist)) console.log('[version] no dist/; skipped')
  else {
    const env = { ...readEnv('.env'), ...readEnv('.env.production'), ...readEnv('.env.local'), ...process.env }
    let commit = env.VERCEL_GIT_COMMIT_SHA || env.WORKERS_CI_COMMIT_SHA || env.CF_PAGES_COMMIT_SHA || env.GITHUB_SHA || ''
    if (!commit) {
      try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { /* no git here */ }
    }
    const file = resolve(process.cwd(), 'schema-manifest.json')
    const manifest = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { migrations: null, edgeFunctions: null }
    const url = (env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '')
    const key = (env.VITE_SUPABASE_ANON_KEY || '').trim()
    const version = {
      v: 1,
      commit: /^[0-9a-f]{7,40}$/.test(commit) ? commit : null,
      builtAt: new Date().toISOString(),
      supabase: url && key ? { url, key } : null,
      migrations: manifest.migrations,
      edgeFunctions: manifest.edgeFunctions,
    }
    writeFileSync(resolve(dist, 'version.json'), JSON.stringify(version) + '\n')
    console.log(`[version] wrote dist/version.json (${version.commit ? version.commit.slice(0, 7) : 'no commit'}, ${manifest.migrations?.length ?? 0} migrations)`)
  }
} catch (e) {
  console.log(`[version] skipped: ${e instanceof Error ? e.message : e}`)
}

function readEnv(name) {
  const file = resolve(process.cwd(), name)
  if (!existsSync(file)) return {}
  const out = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(VITE_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}
