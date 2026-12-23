/**
 * Dataset + global filter store.
 *
 * Two modes:
 *  - local (default): the imported dataset is persisted in localStorage.
 *  - cloud (VITE_SUPABASE_* set): Supabase is the source of truth; the local
 *    copy is only a cache for instant first paint. Signed-in users can push.
 * The demo overlay is generated on the fly and never stored anywhere.
 */
import { create } from 'zustand'
import type { User } from '@supabase/supabase-js'
import { generateDemo, mergeDatasets } from '../data/demo'
import { nextGameId } from '../data/gameIds'
import { SEED_DATASET } from '../data/seed'
import { TEAM } from '../config/team'
import { ARCHIVE } from '../config/archive'
import { SPEEDS_COLUMN, claimEditor, cloudConfigured, currentUser, storedUser, deleteCloudGame, fetchCanEditAlbums, fetchMyRole, type Role, END_TIME_COLUMN, fetchCloudDataset, fetchCloudGame, fetchDraftHead, fetchIsEditor, type EditorAccess, onAuthChange, OPP_HAND_COLUMN, OPP_PITCHER_COLUMN, pushCloudDataset, ERRORS_COLUMN, EVENTS_COLUMN, pushRoster, BATTING_ERRORS, OPP_BATS_COLUMN, PITCHING_RBI, PRIOR_PITCHERS_COLUMN, PITCHING_RUNNER, RUNNER_COLUMN, SAVE_GAMES_FN, SAVE_GAMES_UNSUPPORTED, subscribeCloudChanges, subscribeRegistrationChanges, updateGameDayRosters, updateGameHolds } from '../data/supabase'
import { applyRosterChange, renamesOf, validateRosterChange, type RosterChange } from '../data/roster'
import { deleteCloudAlbum, loadCloudAlbums, readLocalAlbums, saveCloudAlbum, writeLocalAlbums, type AlbumLink } from '../data/albums'
import {
  applyRegistrationMoves, deleteCloudRegistration, loadCloudRegistrations, parseRegistration, readLocalRegistrations, registrationMoves, keepRegistrations, readKeptRegistrations, removeFromRegistrations, renameInRegistrations, saveCloudRegistration,
  seasonOf, withoutRegistration, withRegistration, writeLocalRegistrations, REGISTRATIONS_UNSUPPORTED,
} from '../data/registrations'
import { DAY_ROSTER_UNSUPPORTED, ERRORS_UNSUPPORTED, EVENTS_UNSUPPORTED, RUNNER_UNSUPPORTED } from '../data/gameRoster'
import { applyGameEdit, normalizeGameEdit, removeGame, type GameEdit } from '../data/edit'
import { ALL_RECORD_FIELDS, recordFieldWarnings, type RecordFields } from '../data/recordFields'
import type { GameWarning } from '../data/normalize'
import { DEFAULT_FILTERS, DEFAULT_PARAMS, EMPTY_DATASET, isPracticeId, type Dataset, type Filters, type Game, type Registration, type StatParams } from '../data/types'
import { localDate } from '../lib/dates'

/** 紀錄員 and 管理者 write; 球員 only read. */
const canWrite = (role: Role | null | undefined) => role === 'recorder' || role === 'admin'
/** The role of an account bound to the list; a database without the roles migration: every recorder manages the
 *  list as before (管理者). A request that failed says nothing about the role: it throws. */
async function roleOfBound(): Promise<Role | null> {
  const r = await fetchMyRole()
  return r === undefined ? 'admin' : r
}

/**
 * Who the signed-in account is, as far as this page knows (2026-12-22: unlocking the iPad closed 紀錄比賽). The sign-in
 * client speaks up every time the screen comes back, and every hour when it renews the session: the same account keeps
 * its pages while the database is asked again, instead of the gate closing them — the recording page went away and came
 * back empty, and the play being filled in went with it. Only an answer changes what is known: a request that failed
 * says nothing, and a "no" asked for before a newer "yes" (a 邀請碼 used meanwhile) never takes it back.
 */
let accessTick = 0       // numbers the checks as they start, and the yeses as they come in
let accessYes = 0        // the newest yes
let accessFailed = false // the last check got no answer: asked again as soon as there is a connection
/** the last yes on this device: a page opened again (the iPad dropped it, a bad signal at the field) starts from it
 *  while the account is checked, instead of waiting on the check */
const ROLE_KEY = 'bafin.role.v1'
const keptRole = (id: string): Role | undefined => { const r = readJSON<{ id?: string; role?: Role }>(ROLE_KEY); return r?.id === id ? r.role : undefined }
const keepRole = (id: string, role: Role | null) => {
  if (role) { writeJSON(ROLE_KEY, { id, role }); return }
  if (keptRole(id)) forgetRole()
}
const forgetRole = () => { try { localStorage.removeItem(ROLE_KEY) } catch { /* storage unavailable */ } }
/** The database's word on this account; throws when there is none (offline, or the renewed session is not in yet: then it
 *  asks as nobody, which says nothing about the account). */
async function askAccess(user: User): Promise<{ role: Role | null; access: EditorAccess | null }> {
  const a = await claimEditor()
  // a database without the security migration: the email check
  if (a === null) return (await fetchIsEditor(user.email)) ? { role: 'admin', access: null } : { role: null, access: 'not_listed' }
  if (a === 'not_signed_in') throw new Error(a)
  return { role: a === 'ok' ? await roleOfBound() : null, access: a }
}
/** Take in the answer of the check started at `asked` (null: it got none). */
function settleAccess(userId: string, asked: number, answer: { role: Role | null; access: EditorAccess | null } | null) {
  const c = useDataStore.getState().cloud
  accessFailed = !answer
  if (c.user?.id !== userId) return
  if (!answer) {
    if (c.role === undefined) useDataStore.setState({ cloud: { ...c, isEditor: false, role: null, access: null } })
    return
  }
  const { role } = answer
  if (role) accessYes = ++accessTick
  else if (asked < accessYes) return
  keepRole(userId, role)
  useDataStore.setState({ cloud: { ...c, isEditor: canWrite(role), role, access: role ? null : answer.access } })
  checkAlbumEditor(userId, role)
}
const enterQuick = (user: User) => useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, user, isEditor: true, role: 'recorder', access: null } })
/** The same for a 快速登入 account: 'ok' while its session is live; anything else and nobody is signed in — also where the
 *  page started with it (2026-12-23), or an expired one would stay 紀錄員 on this device with every save refused. */
async function askQuick(user: User) {
  const asked = ++accessTick
  const a = await claimEditor()
  accessFailed = false
  if (a === 'ok') { accessYes = ++accessTick; keepRole(user.id, 'recorder'); enterQuick(user); return }
  // (an answer from before the password was accepted never takes it back)
  if (asked < accessYes) return
  keepRole(user.id, null)
  const c = useDataStore.getState().cloud
  if (c.user?.id === user.id) useDataStore.setState({ cloud: { ...c, user: null, isEditor: false, role: null, access: null } })
}
/** 可編輯相簿 (2026-12-05): a player or coach an admin ticked in 帳號管理 also adds and changes albums */
function checkAlbumEditor(userId: string, role: Role | null) {
  if (role !== 'player' && role !== 'coach') return
  void fetchCanEditAlbums().then((on) => {
    const c = useDataStore.getState().cloud
    if (c.user?.id === userId && on !== undefined) useDataStore.setState({ cloud: { ...c, albumEditor: on } })
  }, () => undefined)
}

/** loadCloud's reads: the number of the latest one started, and of the latest whose answer was shown */
let cloudReadSeq = 0
let cloudAppliedSeq = 0
/** How many reads have started: one with a higher number (`cloud.read`) holds what the cloud had after this moment. */
export const readsStarted = (): number => cloudReadSeq
/** the day the data on the screen were taken in (loadCloud): a tab left open overnight takes them in again, so its 今天 moves on */
let shownOn = localDate()

const DATA_KEY = 'bafin.dataset.v1'
const DEMO_KEY = 'bafin.demo'
const PARAMS_KEY = 'bafin.params'

function readJSON<T>(key: string): T | null {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : null } catch { return null }
}
/** false when the browser refused the write (storage full or blocked) */
function writeJSON(key: string, value: unknown | null): boolean {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}
export const STORAGE_FULL = '這台裝置的瀏覽器儲存空間不足（或被封鎖），這次的資料沒有存起來，重新整理後會回到之前的樣子。請先到「資料匯入」按「匯出備份」，再清理瀏覽器空間。'
/** Without the cloud the data lives only in this browser: a write that did not stick is an error, not a success. */
function keepLocal(value: Persisted) { if (!writeJSON(DATA_KEY, value)) throw new Error(STORAGE_FULL) }
/** The cloud copy kept on this device is only a cache: drop it to make room (e.g. for a game in progress). */
export function dropCloudCache() { if (cloudConfigured) writeJSON(DATA_KEY, null) }

export type DataSource = 'seed' | 'imported' | 'cloud'
export type CloudStatus = 'off' | 'loading' | 'ready' | 'error'
/** Result of a whole-dataset write. `dropped` = games columns the cloud lacks (migration not run); `warnings` says what that lost. */
export interface PushResult { games: number; skipped: number; dropped: string[]; warnings: GameWarning[] }

interface DataState {
  base: Dataset
  source: DataSource
  importedAt: string | null
  demo: boolean
  filters: Filters
  /** 預設看本季 (2026-12-04): the first day of the season the latest played game is in, once the games cover two seasons
   *  or more ('' with one season): the filters' default period, what 重設 goes back to (hooks/useSeasonDefault) */
  seasonFrom: string
  params: StatParams
  cloud: { configured: boolean; status: CloudStatus; error: string | null; user: User | null; lastSync: string | null; /** which read is on the screen (its number, see readsStarted) */ read?: number; pushing: boolean; /** signed in AND on the editors allowlist (true while unknown) */ isEditor: boolean
    /** why a signed-in account cannot write yet (need_code: enter the 邀請碼…); null when it can, or unknown */
    access?: EditorAccess | null
    /** 身分 of the signed-in account: 球員 reads everything, 紀錄員 also writes, 管理者 also manages the accounts;
     *  null when signed out or not on the list, undefined while it is being checked */
    role?: Role | null
    /** a player or coach an admin let edit albums (帳號管理 → 可編輯相簿) */
    albumEditor?: boolean
    /** the saved sign-in has been looked at (before that, a signed-in member still looks signed out) */
    authReady?: boolean }
  setFilters: (patch: Partial<Filters>) => void
  resetFilters: () => void
  setSeasonFrom: (from: string) => void
  setDemo: (on: boolean) => void
  /** Local replace/append (also pushes to the cloud when signed in). */
  replaceDataset: (ds: Dataset) => Promise<PushResult | null>
  appendDataset: (ds: Dataset) => Promise<PushResult | null>
  resetToSeed: () => void
  /** Save an in-app correction of one game (local, or cloud when signed in). Returns review warnings. */
  saveGame: (edit: GameEdit) => Promise<GameWarning[]>
  deleteGame: (id: string) => Promise<void>
  /** An entry of the 賽程, saved or taken out. Written the way a game is, it takes away the plate appearances the game has
   *  got since — another device recorded it, and the list on this one is an old one —: the cloud is asked first.
   *  `sent`: a new one, whose number is found here. It never goes over a game that has the number already; the form
   *  keeps in it what it has sent without an answer, so pressed again on a poor line the entry is there once. */
  saveEntry: (game: Game, sent?: Game[]) => Promise<void>
  deleteEntry: (id: string) => Promise<void>
  /** Add / edit / rename / remove players (renames follow through to every record). */
  saveRoster: (change: RosterChange) => Promise<void>
  /** True when edits can be written: local mode, or cloud mode with a signed-in user. */
  canEdit: () => boolean
  /** may add, change and remove albums: whoever can edit, plus the accounts an admin ticked 可編輯相簿 */
  canEditAlbums: () => boolean
  setParams: (patch: Partial<StatParams>) => void
  loadCloud: () => Promise<void>
  setCloudUser: (user: User | null) => void
  /** 啟用紀錄員權限 with the one-time 邀請碼 */
  claimWithCode: (code: string) => Promise<EditorAccess>
  /** Ask the database again whether the signed-in account may write (after 快速登入) */
  recheckAccess: () => Promise<void>
  /** photo album links (see data/albums.ts) */
  albums: AlbumLink[]
  albumsSupported: boolean
  /** the first read of the albums is over (whatever came of it): until then 相簿 cannot say a game has no photos */
  albumsRead: boolean
  /** the last read failed: an empty list then says nothing about the albums (2026-12-23) */
  albumsFailed: boolean
  loadAlbums: () => Promise<void>
  saveAlbum: (a: AlbumLink) => Promise<void>
  deleteAlbum: (id: string) => Promise<void>
  /** false once a cloud save reported that games.day_roster is missing (supabase/migrations/2026-09-26_rosters.sql not run) */
  dayRosterSupported: boolean
  /** whether the cloud has the 2026-10-14 columns (結束時間, 對方投手); refreshed on every loadCloud, always true without the cloud */
  recordFields: RecordFields
  /** tournament registration lists (報名名單, see data/registrations.ts), sorted season desc */
  registrations: Registration[]
  /** false when the cloud has no registrations table yet (show REGISTRATIONS_UNSUPPORTED instead of the editor) */
  registrationsSupported: boolean
  /** the lists came from the cloud in this visit: until then they are this device's old copy, to read but not to write on */
  registrationsRead: boolean
  loadRegistrations: () => Promise<void>
  /** Insert or overwrite the list for r.season + r.tournament. */
  saveRegistration: (r: Registration) => Promise<void>
  deleteRegistration: (season: number, tournament: string) => Promise<void>
}

interface Persisted { base: Dataset; importedAt: string | null }

const persisted = readJSON<Persisted>(DATA_KEY)
/** Who is signed in on this device, when the database has said before what the account may do: the page opens with it, and
 *  asks again meanwhile. Renewing a session takes a network: without one the recorder looked at a skeleton for 26
 *  seconds and was then asked to sign in (2026-12-23). */
const held = cloudConfigured && !ARCHIVE ? storedUser() : null
const heldRole = held ? keptRole(held.id) : undefined
// With a database the site starts empty and waits for it (2026-12-22: the two built-in games used to be shown first, as
// if they were the season). Without one, BaFiN's site starts from its recorded games; any other team empty (VITE_TEAM_SEED=0).
const STARTER = TEAM.seed && !cloudConfigured ? SEED_DATASET : EMPTY_DATASET
const initialBase = persisted?.base ?? STARTER
const storedDemo = readJSON<boolean>(DEMO_KEY)
// First visit with only the seed game and no cloud: show the demo overlay so the dashboard is explorable.
const initialDemo = cloudConfigured ? (storedDemo ?? false) : (storedDemo ?? initialBase.games.length < 3)

const denied = (cloud: DataState['cloud']) => new Error(cloud.user ? '你的帳號不在紀錄員名單，不能修改資料' : '請先登入才能修改雲端資料')
/** Turn the cloud's missing columns into warnings the save UIs already show. 結束時間／對方投手 only when what was saved
 *  had them: toGameRow always sends end_time (null when blank), so the old schema drops it on every save. */
const droppedWarnings = (dropped: string[], saved: Parameters<typeof recordFieldWarnings>[1], gameId = ''): GameWarning[] => [
  ...(dropped.includes('day_roster') ? [{ gameId, message: DAY_ROSTER_UNSUPPORTED }] : []),
  ...(dropped.includes(RUNNER_COLUMN) ? [{ gameId, message: RUNNER_UNSUPPORTED }] : []),
  ...(dropped.includes(ERRORS_COLUMN) ? [{ gameId, message: ERRORS_UNSUPPORTED }] : []),
  ...(dropped.includes(EVENTS_COLUMN) ? [{ gameId, message: EVENTS_UNSUPPORTED }] : []),
  ...(dropped.includes(SAVE_GAMES_FN) ? [{ gameId, message: SAVE_GAMES_UNSUPPORTED }] : []),
  ...recordFieldWarnings({ endTime: !dropped.includes(END_TIME_COLUMN), oppPitcher: !dropped.includes(OPP_PITCHER_COLUMN) && !dropped.includes(OPP_HAND_COLUMN), oppRunner: !dropped.includes(PITCHING_RUNNER), oppErrors: !dropped.includes(BATTING_ERRORS), oppRbi: !dropped.includes(PITCHING_RBI), oppBats: !dropped.includes(OPP_BATS_COLUMN), priorPitchers: !dropped.includes(PRIOR_PITCHERS_COLUMN), speeds: !dropped.includes(SPEEDS_COLUMN) }, saved, gameId),
]
/** The same warning once (a dropped column and the columns check can both report it). */
const dedupe = (ws: GameWarning[]): GameWarning[] => { const seen = new Set<string>(); return ws.filter((w) => !seen.has(w.message) && !!seen.add(w.message)) }
/** Throws when the entry of the 賽程 has become a game with plate appearances (the list is then read again). */
async function onlyPlanned(id: string): Promise<void> {
  const now = await fetchCloudGame(id)
  if (!now.batting.length && !now.pitching.length) return
  await useDataStore.getState().loadCloud()
  throw new Error('這場已經有比賽紀錄了，賽程沒有改')
}
const sameEntry = (a: Game, b: Game) => (['date', 'time', 'opponent', 'tournament', 'homeAway', 'status'] as const).every((k) => (a[k] ?? '') === (b[k] ?? ''))
let registrationsLive = false
/** Renaming a tournament renames its 報名名單 (data/registrations registrationMoves): `before` / `after` are the games
 *  around a save. Never fails the save that triggered it: what could not be moved comes back as a warning. */
async function followTournamentRenames(before: Game[], after: Game[]): Promise<GameWarning[]> {
  // (this device's own copy may be days old — a page opened without a network —, or there is none: until the lists are
  // read every 杯賽 may have one, and they are asked for before anything is moved)
  const read = useDataStore.getState().registrationsRead
  const lists = read ? useDataStore.getState().registrations : before.map((g) => ({ season: seasonOf(g.date), tournament: g.tournament, players: [] }))
  let moves = registrationMoves(lists, before, after)
  if (!moves.length) return []
  try {
    if (!read) moves = registrationMoves(await loadCloudRegistrations() ?? [], before, after)
    const { cloud, registrations, registrationsSupported } = useDataStore.getState()
    if (!moves.length) return []
    if (cloud.configured) {
      if (!registrationsSupported) return []
      for (const m of moves) {
        await saveCloudRegistration(m.to)
        await deleteCloudRegistration(m.from.season, m.from.tournament)
      }
    } else writeLocalRegistrations(applyRegistrationMoves(registrations, moves))
    useDataStore.setState({ registrations: applyRegistrationMoves(useDataStore.getState().registrations, moves) })
    return []
  } catch (e) {
    return [{ gameId: '', message: `報名名單沒有跟著改名（${moves.map((m) => `${m.from.season} ${m.from.tournament}`).join('、')}）：請到「球員」頁的「報名名單」改杯賽名稱。${e instanceof Error ? e.message : ''}` }]
  }
}

export const useDataStore = create<DataState>((set, get) => ({
  base: initialBase,
  source: cloudConfigured ? 'cloud' : persisted ? 'imported' : 'seed',
  importedAt: persisted?.importedAt ?? null,
  demo: initialDemo,
  filters: DEFAULT_FILTERS,
  seasonFrom: '',
  params: { ...DEFAULT_PARAMS, ...(readJSON<Partial<StatParams>>(PARAMS_KEY) ?? {}) },
  cloud: { configured: cloudConfigured, status: cloudConfigured ? 'loading' : 'off', error: null, lastSync: cloudConfigured ? persisted?.importedAt ?? null : null, pushing: false,
    user: heldRole ? held : null, isEditor: canWrite(heldRole), role: heldRole ?? null, authReady: !cloudConfigured || !!ARCHIVE || !!heldRole },
  setFilters: (patch) => set({ filters: { ...get().filters, ...patch } }),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS, from: get().seasonFrom } }),
  setSeasonFrom: (from) => set({ seasonFrom: from }),
  setDemo: (on) => { writeJSON(DEMO_KEY, on); set({ demo: on }) },
  replaceDataset: async (ds) => {
    const { cloud } = get()
    let result: PushResult | null = null
    if (cloud.configured && cloud.user) {
      set({ cloud: { ...cloud, pushing: true, error: null } })
      try {
        const before = get().base.games
        const r = await pushCloudDataset(ds, 'replace')
        if (r.dropped.includes('day_roster')) set({ dayRosterSupported: false })
        const moved = await followTournamentRenames(before, ds.games)
        await get().loadCloud()
        // (the columns check runs on what was just loaded back)
        result = { ...r, warnings: dedupe([...droppedWarnings(r.dropped, ds), ...recordFieldWarnings(get().recordFields, ds), ...moved]) }
      }
      catch (e) { set({ cloud: { ...get().cloud, pushing: false, error: e instanceof Error ? e.message : String(e) } }); throw e }
      set({ cloud: { ...get().cloud, pushing: false } })
      return result
    }
    const importedAt = new Date().toISOString()
    const before = get().base.games
    keepLocal({ base: ds, importedAt })
    set({ base: ds, source: 'imported', importedAt, filters: DEFAULT_FILTERS })
    await followTournamentRenames(before, ds.games)
    return result
  },
  appendDataset: async (ds) => {
    const { cloud } = get()
    if (cloud.configured && cloud.user) {
      set({ cloud: { ...cloud, pushing: true, error: null } })
      try {
        const r = await pushCloudDataset(ds, 'append')
        if (r.dropped.includes('day_roster')) set({ dayRosterSupported: false })
        await get().loadCloud(); set({ cloud: { ...get().cloud, pushing: false } })
        return { ...r, warnings: dedupe([...droppedWarnings(r.dropped, ds), ...recordFieldWarnings(get().recordFields, ds)]) }
      }
      catch (e) { set({ cloud: { ...get().cloud, pushing: false, error: e instanceof Error ? e.message : String(e) } }); throw e }
    }
    const merged = mergeDatasets(get().base, ds)
    // games whose 比賽ID is already here are skipped
    const games = merged.games.length - get().base.games.length
    const importedAt = new Date().toISOString()
    keepLocal({ base: merged, importedAt })
    set({ base: merged, source: 'imported', importedAt })
    return { games, skipped: ds.games.length - games, dropped: [], warnings: [] }
  },
  resetToSeed: () => { writeJSON(DATA_KEY, null); set({ base: STARTER, source: 'seed', importedAt: null, filters: DEFAULT_FILTERS }) },
  canEdit: () => { const { cloud } = get(); return !cloud.configured || (!!cloud.user && cloud.isEditor) },
  canEditAlbums: () => { const { cloud } = get(); return !cloud.configured || (!!cloud.user && (cloud.isEditor || !!cloud.albumEditor)) },
  saveGame: async (edit) => {
    if (isPracticeId(edit.game.id)) throw new Error('練習比賽不會存檔')
    const { cloud, base } = get()
    const { fragment, warnings } = normalizeGameEdit(base.roster, edit)
    if (cloud.configured) {
      if (!cloud.user || !cloud.isEditor) throw denied(cloud)
      const game = fragment.games[0]
      set({ cloud: { ...cloud, pushing: true, error: null } })
      try {
        const { dropped } = await pushCloudDataset(fragment, 'upsert')
        warnings.push(...droppedWarnings(dropped, fragment, game.id))
        warnings.push(...await followTournamentRenames(base.games, [...base.games.filter((g) => g.id !== game.id), game]))
        if (dropped.includes('day_roster')) set({ dayRosterSupported: false })
        else if (game.dayRoster) set({ dayRosterSupported: true })
        // the upsert leaves day_roster out when the game has none, so a roster removed in the editor is cleared explicitly
        else if (base.games.find((g) => g.id === game.id)?.dayRoster) await updateGameDayRosters([{ id: game.id, day_roster: null }])
        await get().loadCloud()
        const lost = recordFieldWarnings(get().recordFields, fragment, game.id).filter((w) => !warnings.some((x) => x.message === w.message))
        warnings.push(...lost)
      }
      catch (e) { set({ cloud: { ...get().cloud, pushing: false, error: e instanceof Error ? e.message : String(e) } }); throw e }
      set({ cloud: { ...get().cloud, pushing: false } })
      return warnings
    }
    const next = applyGameEdit(base, fragment)
    const importedAt = new Date().toISOString()
    keepLocal({ base: next, importedAt })
    set({ base: next, source: 'imported', importedAt })
    warnings.push(...await followTournamentRenames(base.games, next.games))
    return warnings
  },
  saveRoster: async (change) => {
    const { cloud, base } = get()
    const err = validateRosterChange(base, change)
    if (err) throw new Error(err)
    const next = applyRosterChange(base, change)
    const renames = Object.entries(renamesOf(change))
    // registration lists follow renames and removals (unchanged lists keep their identity)
    const fixRegs = (regs: Registration[]) => removeFromRegistrations(renameInRegistrations(regs, renames), change.removed)
    if (cloud.configured) {
      if (!cloud.user || !cloud.isEditor) throw denied(cloud)
      set({ cloud: { ...cloud, pushing: true, error: null } })
      try {
        await pushRoster(next.roster, renamesOf(change), change.removed)
        // pushRoster renames plain columns; names inside the day_roster jsonb are rewritten per game
        const was = new Map(base.games.map((g) => [g.id, g.dayRoster]))
        const moved = next.games.filter((g) => g.dayRoster && g.dayRoster !== was.get(g.id)).map((g) => ({ id: g.id, day_roster: g.dayRoster! }))
        if (moved.length) await updateGameDayRosters(moved) // false = column missing: no rosters in the cloud to fix
        // and the 中繼成功 lists (an array column)
        const holdsWas = new Map(base.games.map((g) => [g.id, (g.holds ?? []).join('\u0000')]))
        const holds = next.games.filter((g) => (g.holds ?? []).join('\u0000') !== holdsWas.get(g.id)).map((g) => ({ id: g.id, holds: g.holds?.length ? g.holds : null }))
        if (holds.length) await updateGameHolds(holds)
        if (renames.length || change.removed.length) {
          const regs = await loadCloudRegistrations() // fresh copy; null = table missing
          if (regs) {
            const fixed = fixRegs(regs)
            const saved = await Promise.all(fixed.map((r, i) => (r === regs[i] ? r : saveCloudRegistration(r, cloud.user?.email))))
            set({ registrations: saved, registrationsSupported: true })
          }
        }
        await get().loadCloud()
      }
      catch (e) { set({ cloud: { ...get().cloud, pushing: false, error: e instanceof Error ? e.message : String(e) } }); throw e }
      set({ cloud: { ...get().cloud, pushing: false } })
      return
    }
    const importedAt = new Date().toISOString()
    keepLocal({ base: next, importedAt })
    const regs = get().registrations
    const fixed = fixRegs(regs)
    if (fixed.some((r, i) => r !== regs[i])) writeLocalRegistrations(fixed)
    set({ base: next, source: 'imported', importedAt, registrations: fixed })
  },
  saveEntry: async (game, sent) => {
    const { cloud } = get(), entry = (g: Game) => ({ game: g, batting: [], pitching: [], fielding: [] })
    const free = (taken: string[] = []) => nextGameId(game.date, [...get().base.games.map((x) => x.id), ...taken])
    if (!cloud.configured) { await get().saveGame(entry(sent ? { ...game, id: free() } : game)); return }
    if (!cloud.user || !cloud.isEditor) throw denied(cloud)
    if (!sent) { await onlyPlanned(game.id); await get().saveGame(entry(game)); return }
    for (const taken: string[] = []; taken.length < 10;) {
      const g = { ...game, id: sent[0]?.id ?? free(taken) }
      // (a game being recorded has no row there until its first plate appearance, which would then go over this entry)
      if (sent.length || !await fetchDraftHead(g.id)) {
        sent.push(g)
        if ((await get().appendDataset({ ...EMPTY_DATASET, games: [g] }))?.games) return
        // the number is in use. By this very entry, sent before without an answer or put in by another recorder: what was
        // typed here goes on it. By another game: the next number
        const { game: there, batting, pitching } = await fetchCloudGame(g.id)
        if (there && !batting.length && !pitching.length && sent.some((x) => x.id === g.id && sameEntry(there, x))) {
          await get().saveGame(entry({ ...there, ...Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)) }))
          return
        }
      }
      taken.push(g.id)
      sent.splice(0, sent.length, ...sent.filter((x) => x.id !== g.id))
    }
    throw new Error('沒有存成功：這天的比賽編號都有人用了')
  },
  deleteEntry: async (id) => { if (get().cloud.configured) await onlyPlanned(id); await get().deleteGame(id) },
  deleteGame: async (id) => {
    const { cloud, base } = get()
    if (cloud.configured) {
      if (!cloud.user || !cloud.isEditor) throw new Error(cloud.user ? '你的帳號不在紀錄員名單，不能修改資料' : '請先登入才能修改雲端資料')
      set({ cloud: { ...cloud, pushing: true, error: null } })
      try { await deleteCloudGame(id); await get().loadCloud() }
      catch (e) { set({ cloud: { ...get().cloud, pushing: false, error: e instanceof Error ? e.message : String(e) } }); throw e }
      set({ cloud: { ...get().cloud, pushing: false } })
      return
    }
    const next = removeGame(base, id)
    const importedAt = new Date().toISOString()
    keepLocal({ base: next, importedAt })
    set({ base: next, source: 'imported', importedAt })
  },
  setParams: (patch) => { const params = { ...get().params, ...patch }; writeJSON(PARAMS_KEY, params); set({ params }) },
  loadCloud: async () => {
    if (!cloudConfigured) return
    // Reads can overlap (a live-update event, a write's read-back, a phone coming back): each gets a number when it
    // starts, and an answer older than one already shown is dropped, so a slow early read never puts old data back on
    // the screen or in the cache. An event is never skipped: every call reads again.
    const mine = ++cloudReadSeq
    set({ cloud: { ...get().cloud, status: get().base.games.length ? get().cloud.status : 'loading', error: null } })
    try {
      const { dataset: ds, missing } = await fetchCloudDataset()
      if (mine < cloudAppliedSeq) return
      cloudAppliedSeq = mine
      const lastSync = new Date().toISOString()
      writeJSON(DATA_KEY, { base: ds, importedAt: lastSync } satisfies Persisted)
      // the 2026-10-14 columns: read off the rows just loaded, so the notes go away right after the admin runs the SQL
      const recordFields: RecordFields = { endTime: !missing.includes(END_TIME_COLUMN), oppPitcher: !missing.includes(OPP_HAND_COLUMN), oppRunner: !missing.includes(PITCHING_RUNNER), oppErrors: !missing.includes(BATTING_ERRORS), oppRbi: !missing.includes(PITCHING_RBI), oppBats: !missing.includes(OPP_BATS_COLUMN), priorPitchers: !missing.includes(PRIOR_PITCHERS_COLUMN) , speeds: !missing.includes(SPEEDS_COLUMN) }
      const was = get().recordFields
      // the same rows as on the screen (every coming back to the site reads them again): keep the object the pages were
      // worked out from, or every number is worked out and drawn again (0.4 s on a slow phone, twice that at 45 games)
      const today = localDate(), shown = get().base
      const base = shownOn === today && JSON.stringify(ds) === JSON.stringify(shown) ? shown : ds
      shownOn = today
      set({ base, source: 'cloud', importedAt: lastSync, cloud: { ...get().cloud, status: 'ready', error: null, lastSync, read: mine },
        ...(was.endTime !== recordFields.endTime || was.oppPitcher !== recordFields.oppPitcher || was.oppRunner !== recordFields.oppRunner || was.oppErrors !== recordFields.oppErrors || was.oppRbi !== recordFields.oppRbi || was.oppBats !== recordFields.oppBats || was.priorPitchers !== recordFields.priorPitchers || was.speeds !== recordFields.speeds ? { recordFields } : {}) })
    } catch (e) {
      // only the newest read speaks for the connection: an older one failing late changes nothing (a newer answer is
      // already shown, or a newer read is still on its way and will settle the status itself)
      if (mine !== cloudReadSeq || mine < cloudAppliedSeq) return
      set({ cloud: { ...get().cloud, status: 'error', error: e instanceof Error ? e.message : String(e) } })
    }
  },
  setCloudUser: (user) => {
    const c0 = get().cloud
    if (user?.is_anonymous) {
      // a 快速登入 account counts as signed in only once the database says it is a live quick session: while the
      // password is being checked, after a wrong one, or once it expired, the site shows the sign-in form
      if (c0.user?.id !== user.id) set({ cloud: { ...c0, user: null, isEditor: false, role: null, access: null } })
      void askQuick(user).catch(() => { accessFailed = true; if (keptRole(user.id) && !get().cloud.user) enterQuick(user) })
      return
    }
    // the same account again (the screen came back, the session was renewed) keeps what is known of it
    if (user && c0.user?.id === user.id && c0.role !== undefined) set({ cloud: { ...c0, user } })
    else { const role = user ? keptRole(user.id) : null; set({ cloud: { ...c0, user, isEditor: canWrite(role), role, access: null, albumEditor: false } }) }
    if (!user) { if (c0.user) forgetRole(); return }
    // the account must be the one bound to its listed email (a database without the security migration: email check)
    const asked = ++accessTick
    void askAccess(user).then((r) => settleAccess(user.id, asked, r), () => settleAccess(user.id, asked, null))
  },
  recheckAccess: async () => {
    const user = get().cloud.user ?? (await currentUser())
    if (!user) return
    if (user.is_anonymous) { await askQuick(user); return }
    const asked = ++accessTick
    settleAccess(user.id, asked, await askAccess(user))
  },
  claimWithCode: async (code) => {
    const user = get().cloud.user
    if (!user) return 'not_signed_in'
    const asked = ++accessTick
    const a = await claimEditor(code)
    if (a === null) return 'ok'
    settleAccess(user.id, asked, { role: a === 'ok' ? await roleOfBound() : null, access: a })
    return a
  },
  albums: cloudConfigured ? [] : readLocalAlbums(),
  albumsSupported: true,
  albumsRead: !cloudConfigured,
  albumsFailed: false,
  loadAlbums: async () => {
    if (!cloudConfigured) { set({ albums: readLocalAlbums() }); return }
    try { const list = await loadCloudAlbums(); if (list === null) set({ albumsSupported: false }); else set({ albums: list, albumsSupported: true }); set({ albumsFailed: false }) } catch { set((s) => ({ albumsFailed: s.albumsFailed || !s.albumsRead })) /* offline: keep what we have (read once, an empty list is known to be empty) */ }
    if (!get().albumsRead) set({ albumsRead: true })
  },
  saveAlbum: async (a) => {
    const { cloud } = get()
    if (cloud.configured) {
      if (!cloud.user || !(cloud.isEditor || cloud.albumEditor)) throw new Error(cloud.user ? '你的帳號還不能編輯相簿，請管理者在帳號管理打開「可編輯相簿」' : '請先登入才能修改雲端資料')
      const saved = await saveCloudAlbum(a, cloud.user.email)
      set({ albums: [saved, ...get().albums.filter((x) => x.id !== saved.id)] })
      return
    }
    const next = [a, ...get().albums.filter((x) => x.id !== a.id)]
    writeLocalAlbums(next); set({ albums: next })
  },
  deleteAlbum: async (id) => {
    const { cloud } = get()
    if (cloud.configured) {
      if (!cloud.user || !(cloud.isEditor || cloud.albumEditor)) throw new Error('你的帳號還不能編輯相簿')
      await deleteCloudAlbum(id)
    } else writeLocalAlbums(get().albums.filter((x) => x.id !== id))
    set({ albums: get().albums.filter((x) => x.id !== id) })
  },
  dayRosterSupported: true,
  recordFields: ALL_RECORD_FIELDS,
  registrations: cloudConfigured ? readKeptRegistrations() : readLocalRegistrations(),
  registrationsSupported: true,
  registrationsRead: !cloudConfigured,
  loadRegistrations: async () => {
    if (!cloudConfigured) { set({ registrations: readLocalRegistrations() }); return }
    try {
      const list = await loadCloudRegistrations()
      if (list === null) { set({ registrationsSupported: false, registrationsRead: true }); return }
      set({ registrations: list, registrationsSupported: true, registrationsRead: true })
      keepRegistrations(list)
      // live refresh only once the table is known to exist (see subscribeRegistrationChanges)
      if (!registrationsLive && typeof window !== 'undefined') { registrationsLive = true; subscribeRegistrationChanges(() => { void useDataStore.getState().loadRegistrations() }) }
    } catch { /* offline: keep what we have */ }
  },
  saveRegistration: async (input) => {
    const r = parseRegistration(input)
    if (!r) throw new Error('請填年度與杯賽')
    const { cloud } = get()
    if (cloud.configured) {
      if (!cloud.user || !cloud.isEditor) throw denied(cloud)
      if (!get().registrationsSupported) throw new Error(REGISTRATIONS_UNSUPPORTED)
      const saved = await saveCloudRegistration(r, cloud.user.email)
      set({ registrations: withRegistration(get().registrations, saved) })
      return
    }
    const next = withRegistration(get().registrations, { ...r, updatedAt: new Date().toISOString() })
    writeLocalRegistrations(next); set({ registrations: next })
  },
  deleteRegistration: async (season, tournament) => {
    const { cloud } = get()
    if (cloud.configured) {
      if (!cloud.user || !cloud.isEditor) throw denied(cloud)
      await deleteCloudRegistration(season, tournament)
    } else writeLocalRegistrations(withoutRegistration(get().registrations, season, tournament))
    set({ registrations: withoutRegistration(get().registrations, season, tournament) })
  },
}))

// Boot the cloud connection: load once, follow auth, refetch on remote changes.
if (cloudConfigured && typeof window !== 'undefined') {
  const st = useDataStore.getState()
  void st.loadCloud()
  void st.loadAlbums()
  void st.loadRegistrations()
  // a saved older version of the site (網站版本) only shows the data: nobody signs in there
  if (!ARCHIVE) {
    void currentUser().then((u) => { st.setCloudUser(u); const c = useDataStore.getState().cloud; useDataStore.setState({ cloud: { ...c, authReady: true } }) }, () => { const c = useDataStore.getState().cloud; useDataStore.setState({ cloud: { ...c, authReady: true } }) })
    onAuthChange((u) => useDataStore.getState().setCloudUser(u))
  }
  subscribeCloudChanges(() => { const s = useDataStore.getState(); void s.loadCloud(); void s.loadAlbums(); void s.loadRegistrations() })
  // live updates stop while a phone sleeps or a tab sits in the background (the connection drops quietly); coming back
  // fetches the latest so another device's edits (and the game's 待核對) show without a reload — at most every 15 s
  if (typeof window !== 'undefined') {
    let last = Date.now()
    const back = () => {
      const s = useDataStore.getState()
      // (a read that failed is tried again at once: a first visit has nothing on the screen until one works)
      if (document.visibilityState !== 'visible' || (Date.now() - last < 15_000 && s.cloud.status !== 'error')) return
      last = Date.now(); void s.loadCloud(); void s.loadAlbums(); void s.loadRegistrations()
    }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    // (and an account whose check got no answer is asked about again)
    window.addEventListener('online', () => { if (accessFailed) void useDataStore.getState().recheckAccess().catch(() => undefined) })
    window.addEventListener('focus', back)
  }
}

let demoCache: { base: Dataset; ds: Dataset } | null = null
/** Base dataset merged with the deterministic demo overlay when enabled. Cached per base object, so any edit invalidates it. */
export function effectiveDataset(base: Dataset, demo: boolean): Dataset {
  if (!demo) return base
  if (!demoCache || demoCache.base !== base) demoCache = { base, ds: mergeDatasets(base, generateDemo(base.roster)) }
  return demoCache.ds
}
