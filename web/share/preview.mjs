/**
 * 連結預覽 (2026-12-22): a game's address pasted into LINE shows its score — or when and where it will be played —
 * instead of the same line for every link. Chat apps read index.html without running the site, so the tags are filled
 * in on the way out, and only for them (`isPreviewFetcher`): a reader opening the page never waits for this.
 * Used by worker/index.js (Cloudflare) and api/share.js (Vercel; its rewrites in vercel.json name the same fetchers).
 * Plain JavaScript with no imports, so both can load it. Only what the game page itself shows to everyone goes in: no
 * player's numbers.
 */

const HITS = new Set(['一安', '內安', '二安', '場地二安', '三安', '全壘打'])
const WEEK = '日一二三四五六'
/** a recorder's draft untouched for this long is an abandoned one (data/liveGames LIVE_STALE_MS) */
const LIVE_STALE_MS = 12 * 60 * 60 * 1000

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const unescapeHtml = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k])

/** What a chat app calls itself when it reads a page for a preview (LINE: 「facebookexternalhit/1.1;line-poker/1.0」);
 *  its in-app browser, which a reader uses, says something else. */
const FETCHERS = /facebookexternalhit|facebot|line-poker|twitterbot|telegrambot|whatsapp|discordbot|slackbot|linkedinbot/i
export const isPreviewFetcher = (userAgent) => FETCHERS.test(userAgent ?? '')

/** The game an address is about: /games/<id>, or /games?game=<id>. Null for every other page. */
export function gameIdOf(address) {
  const url = typeof address === 'string' ? new URL(address, 'https://x.invalid') : address
  const m = /^\/games(?:\/([^/]+))?\/?$/.exec(url.pathname)
  if (!m) return null
  let id = m[1] ?? url.searchParams.get('game') ?? ''
  try { id = m[1] ? decodeURIComponent(id) : id } catch { return null }
  id = id.replace(/~2$/, '')   // a 隊內賽 read from its other side
  return /^[\w.-]{1,80}$/.test(id) ? id : null
}

/** Read one game the way the site does: public rows, nothing else. Null when there is no such game. */
export async function readGame(db, id, fetcher = fetch, timeout = 2500) {
  const signal = AbortSignal.timeout(timeout)
  const get = async (path) => {
    const r = await fetcher(`${db.url}/rest/v1/${path}`, { headers: { apikey: db.key, Authorization: `Bearer ${db.key}` }, signal })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.json()
  }
  const g = encodeURIComponent(id)
  const [games, bat, pit, drafts] = await Promise.all([
    get(`games?id=eq.${g}&select=id,date,time,tournament,opponent,home_away,venue,status,intra:day_roster->intra->>team`),
    get(`batting_pa?game_id=eq.${g}&select=run,result&limit=1000`),
    get(`pitching_pa?game_id=eq.${g}&select=code,result&limit=1000`),
    get(`record_drafts?game_id=eq.${g}&select=updated_at,finished:state->>finished,practice:state->>practice,suspended:state->>suspended`).catch(() => []),
  ])
  return games[0] ? { game: games[0], bat, pit, draft: drafts[0] ?? null } : null
}

/**
 * The preview's two lines. A finished game: the score and 勝／敗; one still to come: when, and against whom; one being
 * recorded: no score, because LINE keeps a preview for a while and an old score would be a wrong one.
 */
export function gamePreview(team, { game: g, bat, pit, draft }, now = Date.now()) {
  const us = g.intra || team
  const [y, m, d] = String(g.date).split('-').map(Number)
  const day = `${m}/${d}（${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? ''}）`
  const place = [g.intra ? '隊內賽' : g.tournament, g.intra ? null : g.home_away === '客' ? '客場' : '主場', g.venue].filter(Boolean).join('・')
  if (g.status === 'cancelled') return { title: `${us} vs ${g.opponent}（取消）`, description: `${day}${place}` }
  if (g.status === 'scheduled') return { title: `${day}${g.time ? `${g.time} ` : ''}${us} vs ${g.opponent}`, description: place }
  const touched = draft ? Date.parse(draft.updated_at) : NaN
  if (draft && draft.finished !== 'true' && draft.practice !== 'true' && (draft.suspended || now - touched <= LIVE_STALE_MS)) {
    return { title: `${us} vs ${g.opponent}（${draft.suspended ? '保留中' : '比賽進行中'}）`, description: `${day}${place}` }
  }
  const runsUs = bat.reduce((a, r) => a + (r.run || 0), 0)
  const runsOpp = pit.filter((r) => r.code === 'R' || r.code === 'ER').length
  const hits = (rows) => rows.filter((r) => HITS.has(r.result)).length
  if (!bat.length && !pit.length) return { title: `${us} vs ${g.opponent}`, description: `${day}${place}` }
  const word = runsUs > runsOpp ? '勝' : runsUs < runsOpp ? '敗' : '和'
  return { title: `${us} ${runsUs}:${runsOpp} ${g.opponent}（${word}）`, description: `${day}${place}｜安打 ${hits(bat)}:${hits(pit)}` }
}

/** index.html with the two lines in its title and link-preview tags; everything else as it was. */
export function fillTags(html, { title, description }) {
  const t = escapeHtml(title); const d = escapeHtml(description)
  // (a function as the replacement: a "$" in a team's name is a plain character)
  const content = (attr, name, value) => (h) => h.replace(new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`), (_, a, b) => a + value + b)
  return [
    (h) => h.replace(/<title>[^<]*<\/title>/, () => `<title>${t}</title>`),
    content('property', 'og:title', t), content('property', 'og:description', d), content('name', 'description', d),
  ].reduce((h, step) => step(h), html)
}

/** The team's short name as the page itself carries it. */
export const teamOf = (html) => unescapeHtml(/<meta name="apple-mobile-web-app-title" content="([^"]*)"/.exec(html)?.[1] ?? '')

/** index.html for one address: with the game's own preview when it is a game's, else (or when anything fails) unchanged. */
export async function previewPage(html, address, db, fetcher = fetch) {
  const id = gameIdOf(address)
  if (!id || !db?.url || !db?.key) return html
  try {
    const found = await readGame(db, id, fetcher)
    return found ? fillTags(html, gamePreview(teamOf(html), found)) : html
  } catch { return html }
}
