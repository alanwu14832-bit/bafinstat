/**
 * 總控台 (the maintainer's control console) reads /version.json: the list of migrations with what each one makes
 * (web/schema-manifest.json, from scripts/schema-manifest.mjs), and compares it with the database's own answer
 * (site_health(), supabase/migrations/2026-12-11_site_health.sql). These keep the three in step.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a plain build script, no types
import { manifestText, parseMigration } from '../../scripts/schema-manifest.mjs'

const supabase = resolve(process.cwd(), '..', 'supabase')
const ids = readdirSync(resolve(supabase, 'migrations')).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, '')).sort()
const FIRST_LISTED = '2026-12-11_site_health'

describe('what a migration makes', () => {
  it('finds tables, columns and functions, and nothing outside the public schema or in a comment', () => {
    const got = parseMigration(`
      -- create table not_this (id int);
      create table if not exists Push_Log (key text primary key);
      alter table games add column if not exists end_time text, add column status text;
      alter table public.batting_pa add column if not exists events jsonb;
      create or replace function push_claim(p_key text) returns boolean language sql as $$ select true $$;
      create or replace function public.my_role() returns text language sql as $$ select 'x' $$;
      insert into storage.buckets (id) values ('player-photos');
      create table if not exists storage.things (id int);
      alter table games drop column if exists old_one;
      drop function if exists gone(text);`)
    expect(got.tables).toEqual(['push_log'])
    expect(got.columns).toEqual(['batting_pa.events', 'games.end_time', 'games.status'])
    expect(got.functions).toEqual(['my_role', 'push_claim'])
    expect(got.drops).toEqual({ tables: [], columns: ['games.old_one'], functions: ['gone'] })
  })
})

describe('schema-manifest.json and the schema_migrations list', () => {
  it('the committed manifest is up to date (run: node scripts/schema-manifest.mjs in web/)', () => {
    expect(readFileSync(resolve(process.cwd(), 'schema-manifest.json'), 'utf8')).toBe(manifestText(supabase))
  })
  it('schema.sql lists every migration, so a database made from it is known to have them all', () => {
    const schema = readFileSync(resolve(supabase, 'schema.sql'), 'utf8')
    const listed = schema.slice(schema.lastIndexOf('insert into schema_migrations'))
    for (const id of ids) expect(listed, id).toContain(`('${id}')`)
  })
  it('every migration from the list on writes its own name into it', () => {
    for (const id of ids.filter((x) => x >= FIRST_LISTED)) {
      const sql = readFileSync(resolve(supabase, 'migrations', `${id}.sql`), 'utf8')
      expect(sql, id).toMatch(new RegExp(`insert into schema_migrations[^;]*'${id}'`))
    }
  })
})
