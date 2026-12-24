/**
 * Photo albums are links, not files: photographers keep the originals in their own Google Drive (or any
 * shared folder) and a recorder pastes the folder link here. Cloud mode stores links in the `albums` table;
 * local mode keeps them in this browser.
 *
 * 比賽影片 are rows of the same table: a game's link whose title is VIDEO_TITLE (game albums never set a title
 * otherwise), or any link on a video site (isVideoUrl), so a video added as an album still shows as a video.
 * The site never embeds a player (the Content-Security-Policy has no frame-src): links open in a new tab.
 */
import { slashDate } from '../lib/dates'
import { deleteAlbumRow, fetchAlbums, upsertAlbum, type AlbumRow } from './supabase'
import { ALBUMS_MIGRATION, type Game } from './types'

export interface AlbumLink {
  id: string
  gameId?: string
  title?: string
  /** ISO date; for game albums the game's date is used when blank */
  date?: string
  url: string
  photographer?: string
  note?: string
  createdBy?: string
  /** when the link was put here (none on this device's own ones: `updatedAt` then stands in) */
  createdAt?: string
  updatedAt: string
}

const LOCAL_KEY = 'bafin.albums.v1'
export const readLocalAlbums = (): AlbumLink[] => { try { const v = localStorage.getItem(LOCAL_KEY); return v ? (JSON.parse(v) as AlbumLink[]) : [] } catch { return [] } }
export const writeLocalAlbums = (list: AlbumLink[]) => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)) } catch { /* ignore */ } }

const fromRow = (r: AlbumRow): AlbumLink => ({ id: r.id, gameId: r.game_id ?? undefined, title: r.title ?? undefined, date: r.date ?? undefined, url: r.url, photographer: r.photographer ?? undefined, note: r.note ?? undefined, createdBy: r.created_by ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at })

/** null when the table is missing (migration not run yet). */
export async function loadCloudAlbums(): Promise<AlbumLink[] | null> { const rows = await fetchAlbums(); return rows === null ? null : rows.map(fromRow) }
export async function saveCloudAlbum(a: AlbumLink, _email?: string | null): Promise<AlbumLink> {
  // created_by is stamped by the database with the recorder's name (this table is public)
  const row = await upsertAlbum({ id: a.id, game_id: a.gameId ?? null, title: a.title ?? null, date: a.date ?? null, url: a.url, photographer: a.photographer ?? null, note: a.note ?? null, created_by: a.createdBy ?? null })
  return fromRow(row)
}
export const deleteCloudAlbum = (id: string) => deleteAlbumRow(id)

/** What the link points at, for the small label on the card. */
export function albumProvider(url: string): string {
  try {
    const h = new URL(url).hostname
    if (h.includes('drive.google')) return 'Google Drive'
    if (h.includes('photos.google') || h.includes('photos.app.goo.gl')) return 'Google 相簿'
    if (h.includes('icloud')) return 'iCloud'
    if (h.includes('dropbox')) return 'Dropbox'
    if (h.includes('onedrive') || h.includes('1drv')) return 'OneDrive'
    if (h.includes('flickr')) return 'Flickr'
    if (h === 'youtu.be' || h.endsWith('youtube.com')) return 'YouTube'
    if (h.endsWith('vimeo.com')) return 'Vimeo'
    if (h === 'fb.watch' || h.endsWith('facebook.com')) return 'Facebook'
    return h.replace(/^www\./, '')
  } catch { return '連結' }
}

export const isValidAlbumUrl = (url: string) => /^https?:\/\/\S+$/i.test(url.trim())

/** Display title: the game's date and opponent, or the custom title. */
export function albumTitle(a: AlbumLink, games: Game[]): string {
  const g = a.gameId ? games.find((x) => x.id === a.gameId) : undefined
  if (g) return `${slashDate(g.date)} vs ${g.opponent}`
  return a.title?.trim() || '未命名相簿'
}
export function albumDate(a: AlbumLink, games: Game[]): string {
  const g = a.gameId ? games.find((x) => x.id === a.gameId) : undefined
  return g?.date ?? a.date ?? a.updatedAt.slice(0, 10)
}

/** albums.title of a game's video link (the marker that tells a video from a photo album). */
export const VIDEO_TITLE = '比賽影片'
const VIDEO_HOSTS = ['youtube.com', 'm.youtube.com', 'youtu.be', 'vimeo.com', 'fb.watch']
/** A link on a video site (YouTube, Vimeo, fb.watch). */
export function isVideoUrl(url: string): boolean {
  try {
    const h = new URL(url.trim()).hostname.toLowerCase().replace(/^www\./, '')
    return VIDEO_HOSTS.some((v) => h === v || h.endsWith(`.${v}`))
  } catch { return false }
}
/** A video link: saved as 比賽影片, or pointing at a video site. */
export const isVideoLink = (a: Pick<AlbumLink, 'title' | 'url'>) => a.title === VIDEO_TITLE || isVideoUrl(a.url)
/** One game's photo albums and video links. */
export function gameMedia(albums: AlbumLink[], gameId: string): { photos: AlbumLink[]; videos: AlbumLink[] } {
  const mine = albums.filter((a) => a.gameId === gameId)
  return { photos: mine.filter((a) => !isVideoLink(a)), videos: mine.filter(isVideoLink) }
}

/** 相簿頁的一組 (2026-12-05): one 盃賽 in one year, or that year's albums that are not a game (其他活動). */
export interface AlbumGroup {
  /** `${year}|g|${tournament}` or `${year}|o` — what the page remembers a group's open / closed state by */
  key: string
  year: string
  name: string
  /** the latest date in it (groups are listed newest first) */
  latest: string
  first: string
  albums: AlbumLink[]
  /** played games of this 盃賽 nobody has linked photos for yet */
  missing: Game[]
}
export const OTHER_ALBUMS = '其他活動'
export const NO_TOURNAMENT = '其他比賽'
/** The 相簿 page's groups: by 盃賽 within each year, newest first; albums inside newest first. */
export function albumGroups(albums: AlbumLink[], games: Game[], missing: Game[] = []): AlbumGroup[] {
  const byId = new Map(games.map((g) => [g.id, g]))
  const m = new Map<string, AlbumGroup>()
  const at = (date: string, game: Game | undefined) => {
    const year = date.slice(0, 4)
    const name = game ? game.tournament?.trim() || NO_TOURNAMENT : OTHER_ALBUMS
    const key = game ? `${year}|g|${name}` : `${year}|o`
    let grp = m.get(key)
    if (!grp) { grp = { key, year, name, latest: date, first: date, albums: [], missing: [] }; m.set(key, grp) }
    if (date > grp.latest) grp.latest = date
    if (date < grp.first) grp.first = date
    return grp
  }
  for (const a of albums) {
    const g = a.gameId ? byId.get(a.gameId) : undefined
    at(albumDate(a, games), g).albums.push(a)
  }
  for (const g of missing) at(g.date, g).missing.push(g)
  for (const grp of m.values()) {
    grp.albums.sort((a, b) => albumDate(b, games).localeCompare(albumDate(a, games)) || b.updatedAt.localeCompare(a.updatedAt))
    grp.missing.sort((a, b) => b.date.localeCompare(a.date))
  }
  return [...m.values()].sort((a, b) => b.latest.localeCompare(a.latest) || a.name.localeCompare(b.name))
}

/** A row of the 相簿 page (2026-12-24): a game with everything linked to it, or the album of an outing. */
export interface AlbumEntry {
  /** `g|<game id>` or `a|<album id>` */
  key: string
  date: string
  game?: Game
  /** an album of no game (春訓、迎新…): its own name */
  title?: string
  photos: AlbumLink[]
  videos: AlbumLink[]
  /** a played game nobody has linked photos for yet (AlbumGroup.missing): it may have a video */
  missing: boolean
}
const since = (a: AlbumLink) => a.createdAt ?? a.updatedAt
/** One group's rows, newest day first (of two games on a day the later one first). A row's links stand in the order they were put here,
 *  so 「影片 2」 is the same one after somebody edits the first. */
export function albumEntries(group: Pick<AlbumGroup, 'albums' | 'missing'>, games: Game[]): AlbumEntry[] {
  const byId = new Map(games.map((g) => [g.id, g])), rows = new Map<string, AlbumEntry>()
  const at = (key: string, make: () => Omit<AlbumEntry, 'key' | 'photos' | 'videos' | 'missing'>) => {
    let row = rows.get(key)
    if (!row) { row = { key, ...make(), photos: [], videos: [], missing: false }; rows.set(key, row) }
    return row
  }
  for (const a of [...group.albums].sort((x, y) => since(x).localeCompare(since(y)) || x.id.localeCompare(y.id))) {
    const game = a.gameId ? byId.get(a.gameId) : undefined
    const row = game ? at(`g|${game.id}`, () => ({ date: game.date, game })) : at(`a|${a.id}`, () => ({ date: albumDate(a, games), title: albumTitle(a, games) }))
    ;(isVideoLink(a) ? row.videos : row.photos).push(a)
  }
  for (const game of group.missing) at(`g|${game.id}`, () => ({ date: game.date, game })).missing = true
  return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date) || (b.game?.id ?? '').localeCompare(a.game?.id ?? '') || a.key.localeCompare(b.key))
}
/** What the page opens with: the newest day that has an album or a video. */
export const newestEntry = (rows: AlbumEntry[]): AlbumEntry | undefined =>
  rows.filter((r) => r.photos.length + r.videos.length > 0).reduce<AlbumEntry | undefined>((best, r) => (!best || r.date > best.date || (r.date === best.date && (r.game?.id ?? '') > (best.game?.id ?? '')) ? r : best), undefined)

/** What a link says beside its game: 「相簿」「影片 全景」, whose photos they are, and a number where two would read the same. */
export interface LinkName { kind: '相簿' | '影片'; note?: string; by?: string; no?: number }
/** A note or a name this long still fits in a link's own words; a longer one stands on a line of its own (longNotes). */
const FITS = 8
const short = (s?: string) => { const t = s?.trim(); return t && [...t].length <= FITS ? t : undefined }
export function linkNames(links: AlbumLink[]): LinkName[] {
  const names = links.map((a): LinkName => ({ kind: isVideoLink(a) ? '影片' : '相簿', note: short(a.note), by: short(a.photographer) }))
  const same = (n: LinkName) => [n.kind, n.note, n.by].join('|'), seen = new Map<string, number>()
  return names.map((n) => {
    if (names.filter((o) => same(o) === same(n)).length < 2) return n
    const no = (seen.get(same(n)) ?? 0) + 1
    seen.set(same(n), no)
    return { ...n, no }
  })
}
export const linkText = (n: LinkName) => [n.kind, n.note, n.no].filter(Boolean).join(' ')
/** Where more than half of the links go: said once by not being said (「影片 YouTube」 among the ones on Google Drive). */
export function usualPlace(links: AlbumLink[]): string | undefined {
  const n = new Map<string, number>()
  for (const a of links) { const p = albumProvider(a.url); n.set(p, (n.get(p) ?? 0) + 1) }
  return [...n].find(([, k]) => k * 2 > links.length)?.[0]
}
/** What did not fit in the links' names: said once when it goes for all of them, else with the link it belongs to. */
export function longNotes(links: AlbumLink[]): Array<{ of?: string; text: string }> {
  const names = linkNames(links)
  const said = links.map((a, i) => ({ of: linkText(names[i]), text: [!names[i].note && a.note?.trim(), !names[i].by && a.photographer?.trim() && `${a.photographer.trim()} 攝`].filter(Boolean).join('・') }))
  if (said[0]?.text && said.every((n) => n.text === said[0].text)) return [{ text: said[0].text }]
  return said.filter((n) => n.text)
}

/** Shown to recorders while the albums table is missing (相簿 page and the game page's 照片與影片). */
export const ALBUMS_SETUP_NOTE = `相簿連結還沒開通：請管理員在 Supabase SQL Editor 執行一次 ${ALBUMS_MIGRATION}。`
