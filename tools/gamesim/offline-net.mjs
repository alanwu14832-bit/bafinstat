// offline.mjs plays a day at a field without a signal: this is the network it switches off. Two small servers on this
// machine (nothing leaves it): the site's host (a folder of built files, with the rules Vercel and Cloudflare have for
// them) and the database (the tables in memory, PostgREST's filters, upserts and conditional updates, save_games() as in
// supabase/schema.sql, the sign-in's token renewal). Both can be cut off in the middle of a request.
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' }
const listen = (server, port) => new Promise((ok, no) => { server.on('error', no); server.listen(port, 'localhost', ok) })
const switchable = (server, o) => Object.assign(o, {
  down: () => { o.up = false; server.closeAllConnections() },
  close: () => new Promise((r) => { server.closeAllConnections(); server.close(r) }),
})

export async function startHost(dir, port) {
  const h = { up: true, dir, base: `http://localhost:${port}` }
  const server = http.createServer(async (req, res) => {
    if (!h.up) return req.socket.destroy()
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const send = (code, body, type, cache) => { res.writeHead(code, { 'content-type': type, 'cache-control': cache }); res.end(body) }
    const at = join(h.dir, path)
    if (await stat(at).then((s) => s.isFile(), () => false)) return send(200, await readFile(at), TYPES[extname(at)] ?? 'application/octet-stream', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate')
    if (path.startsWith('/assets/')) return send(404, 'Not found', 'text/plain', 'no-store')
    // (plain http here: the page's own policy would turn every request into https)
    send(200, (await readFile(join(h.dir, 'index.html'), 'utf8')).replace('; upgrade-insecure-requests', ''), TYPES['.html'], 'public, max-age=0, must-revalidate')
  })
  await listen(server, port)
  return switchable(server, h)
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
/** a signed-in recorder's session, `minutes` before it runs out (or after: below 0) */
export function session(minutes = 60) {
  const exp = Math.floor(Date.now() / 1000) + minutes * 60, id = 'u1'
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated' })}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id, aud: 'authenticated', role: 'authenticated', email: 'recorder@example.invalid', is_anonymous: false, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
}

const KEY = { record_drafts: 'game_id', games: 'id', players: 'name' }
const time = (v) => new Date(v).toISOString().replace('Z', '+00:00')
export async function startCloud(port, tables) {
  const c = { up: true, db: { players: [], games: [], batting_pa: [], pitching_pa: [], fielding_lines: [], record_drafts: [], albums: [], registrations: [], player_photos: [], ...tables }, asNobody: [] }
  const value = (row, expr) => {
    const [, col, arrow, key] = expr.match(/^([a-z_]+)(?:(->>?)([A-Za-z_]+))?$/) ?? []
    const v = row[col]; if (!arrow) return v
    const w = v?.[key] ?? null
    return arrow === '->>' && w !== null && typeof w !== 'string' ? JSON.stringify(w) : w
  }
  const project = (row, sel) => (!sel || sel === '*' ? row : Object.fromEntries(sel.split(',').map((x) => x.trim().match(/^(?:([A-Za-z_]+):)?(.+)$/)).map(([, as, e]) => [as ?? e.replace(/->>?.*/, ''), value(row, e)])))
  const pick = (rows, q) => [...q].reduce((out, [k, v]) => {
    if (v.startsWith('eq.')) return out.filter((r) => (k === 'updated_at' ? Date.parse(r[k]) === Date.parse(v.slice(3)) : String(r[k]) === v.slice(3)))
    if (v.startsWith('in.(')) { const s = new Set(v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, ''))); return out.filter((r) => s.has(String(r[k]))) }
    return out
  }, rows)
  const server = http.createServer(async (req, res) => {
    if (!c.up) return req.socket.destroy()
    const u = new URL(req.url, 'http://x'), m = req.method, q = u.searchParams, path = u.pathname.replace('/rest/v1/', '')
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,HEAD,OPTIONS', 'access-control-expose-headers': '*' }
    const send = (status, body) => { res.writeHead(status, { ...cors, 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)) }
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
    let raw = ''; for await (const part of req) raw += part
    if (u.pathname.startsWith('/auth/')) return send(200, u.pathname.endsWith('/user') ? session().user : session())
    if (u.pathname.startsWith('/functions/')) return send(404, { message: 'no function' })
    const bearer = (req.headers.authorization ?? '').replace('Bearer ', ''), nobody = !bearer || bearer === 'anon'
    if (nobody && (m !== 'GET' || path === 'editors') && !path.startsWith('rpc/track_')) { c.asNobody.push(`${m} ${path}`); return send(401, { code: '42501', message: `permission denied for ${path}` }) }
    if (path === 'rpc/claim_editor') return send(200, 'ok')
    if (path === 'rpc/my_role') return send(200, 'recorder')
    if (path === 'rpc/save_games') {
      const b = JSON.parse(raw), ids = new Set(b.p_games.map((g) => g.id))
      for (const g of b.p_games) { const had = c.db.games.find((x) => x.id === g.id); if (had) Object.assign(had, g); else c.db.games.push(g) }
      for (const [t, rows] of [['batting_pa', b.p_batting], ['pitching_pa', b.p_pitching], ['fielding_lines', b.p_fielding]]) c.db[t] = [...c.db[t].filter((r) => !ids.has(r.game_id)), ...(rows ?? [])]
      return send(200, ids.size)
    }
    if (path.startsWith('rpc/')) return send(200, null)
    if (!(path in c.db)) return send(404, { code: '42P01', message: `relation "${path}" does not exist` })
    const table = c.db[path], key = KEY[path] ?? 'id'
    if (m === 'GET' || m === 'HEAD') {
      const by = (q.get('order') ?? '').split(',').filter(Boolean).map((x) => x.split('.')), from = Number(q.get('offset') ?? 0)
      const rows = pick(table, q).sort((a, b) => by.map(([k, d]) => (a[k] === b[k] ? 0 : (a[k] ?? '') > (b[k] ?? '') ? 1 : -1) * (d === 'desc' ? -1 : 1)).find(Boolean) ?? 0)
      return send(200, rows.slice(from, from + Number(q.get('limit') ?? 1000)).map((r) => project(r, q.get('select'))))
    }
    if (m === 'POST') {
      const keepOld = /ignore-duplicates/.test(req.headers.prefer ?? '')
      for (const r of [JSON.parse(raw)].flat()) { if (r.updated_at) r.updated_at = time(r.updated_at); const had = table.find((x) => x[key] === r[key]); if (!had) table.push(r); else if (!keepOld) Object.assign(had, r) }
      return send(201)
    }
    if (m === 'PATCH') {
      const change = JSON.parse(raw); if (change.updated_at) change.updated_at = time(change.updated_at)
      const hit = pick(table, q); for (const r of hit) Object.assign(r, change)
      return send(200, q.get('select') ? hit.map((r) => project(r, q.get('select'))) : undefined)
    }
    const gone = new Set(pick(table, q)); c.db[path] = table.filter((r) => !gone.has(r)); send(204)
  })
  server.on('upgrade', (_, s) => s.destroy())
  await listen(server, port)
  return switchable(server, c)
}
