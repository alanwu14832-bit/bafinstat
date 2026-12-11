// 總控台: what each migration makes (tables, columns, functions), written to web/schema-manifest.json and published
// in /version.json. The control console compares it with what a site's database really holds (site_health()), so it
// can say which migration a database still lacks — also for the migrations from before the schema_migrations list.
//   node scripts/schema-manifest.mjs          rewrite web/schema-manifest.json
// src/test/schemaManifest.test.ts fails when the committed file is out of date.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const NAME = '(?:public\\.)?"?(?!(?:if|not|exists|only)\\b)([a-z_][a-z0-9_]*)"?(?![a-z0-9_."])'
const all = (sql, re, pick = (m) => m[1]) => [...sql.matchAll(re)].map(pick)
const uniq = (list) => [...new Set(list)].sort()

/** the objects one migration file makes and the ones it takes away (names in the public schema only) */
export function parseMigration(text) {
  const sql = text.replace(/--[^\n]*/g, '').toLowerCase()
  const columns = []
  const dropColumns = []
  for (const m of sql.matchAll(new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${NAME}\\s+([^;]*)`, 'g'))) {
    for (const c of m[2].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/g)) columns.push(`${m[1]}.${c[1]}`)
    for (const c of m[2].matchAll(/drop\s+column\s+(?:if\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/g)) dropColumns.push(`${m[1]}.${c[1]}`)
  }
  return {
    tables: uniq(all(sql, new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?${NAME}`, 'g'))),
    columns: uniq(columns),
    functions: uniq(all(sql, new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${NAME}\\s*\\(`, 'g'))),
    drops: {
      tables: uniq(all(sql, new RegExp(`drop\\s+table\\s+(?:if\\s+exists\\s+)?${NAME}`, 'g'))),
      columns: uniq(dropColumns),
      functions: uniq(all(sql, new RegExp(`drop\\s+function\\s+(?:if\\s+exists\\s+)?${NAME}`, 'g'))),
    },
  }
}

/** every migration in date order; what a later file drops (and does not make again) is no longer expected of an earlier one */
export function buildManifest(supabaseDir) {
  const dir = resolve(supabaseDir, 'migrations')
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.sql')).sort() : []
  const parsed = files.map((f) => ({ id: f.replace(/\.sql$/, ''), ...parseMigration(readFileSync(resolve(dir, f), 'utf8')) }))
  parsed.forEach((later, i) => {
    for (const kind of ['tables', 'columns', 'functions']) {
      const gone = later.drops[kind].filter((x) => !later[kind].includes(x))
      if (gone.length) for (const earlier of parsed.slice(0, i)) earlier[kind] = earlier[kind].filter((x) => !gone.includes(x))
    }
  })
  const fn = resolve(supabaseDir, 'functions')
  const edgeFunctions = existsSync(fn)
    ? readdirSync(fn, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_')).map((d) => d.name).sort()
    : []
  return { migrations: parsed.map(({ id, tables, columns, functions }) => ({ id, tables, columns, functions })), edgeFunctions }
}

export const manifestText = (supabaseDir) => JSON.stringify(buildManifest(supabaseDir), null, 1) + '\n'

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.cwd(), 'schema-manifest.json')
  writeFileSync(out, manifestText(resolve(process.cwd(), '..', 'supabase')))
  console.log(`[schema-manifest] wrote ${out}`)
}
