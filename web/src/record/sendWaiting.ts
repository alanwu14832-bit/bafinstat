/**
 * A game that waited on this device for a network (record/waitingList), sent the way 結束比賽 sends one: the cloud is asked
 * first whose the game is, another device's fixes are taken in, then the rows go, and its progress comes out of the cloud.
 * What needs the recorder's word (another device has the game too) waits for it.
 */
import { dropCloudCache, useDataStore } from '../store/data'
import { deleteCloudDraft, fetchDraftHead } from '../data/supabase'
import { normalizeGameEdit, type GameEdit } from '../data/edit'
import type { GameWarning } from '../data/normalize'
import type { Game } from '../data/types'
import { errorText, isOffline } from '../lib/errorText'
import { sendPush } from '../lib/push'
import { liveGameEnded } from '../hooks/useLiveGames'
import { md } from '../lib/dates'
import { askCloud } from './askCloud'
import { deviceTag, takenOver } from './oneDevice'
import { cameFrom, mergeOutsideEdits, type CloudGame } from './outsideEdits'
import { endMessage } from './pushEvents'
import { nextGameId, renumbered, toGameEdit, type RecordState } from './model'
import { addSent, dropWaiting, findWaiting, numbersHere, patchWaiting, progressLeft, setBusy, setProgressLeft, waiting, waitingFailed, type FinishForm, type WaitingGame } from './waitingList'

/** the game's rows as the cloud gets them */
export function rowsOf(edit: GameEdit): CloudGame {
  const { games, batting, pitching } = normalizeGameEdit(useDataStore.getState().base.roster, edit).fragment
  return { game: games[0], batting, pitching }
}
/** The finished game, with what 結束比賽 asked (the actual first-pitch time replaces the schedule's planned one). A field
 *  left empty there says nothing: the 敗投 typed in 修改資料 meanwhile stays. */
export function finishedEdit(s: RecordState, f: FinishForm): GameEdit {
  const said: Partial<Game> = { winningPitcher: f.w, losingPitcher: f.l, savePitcher: f.sv, holds: f.holds.length ? f.holds : undefined, time: f.start, endTime: f.end }
  return toGameEdit({ ...s, finished: true }, Object.fromEntries(Object.entries(said).filter(([, v]) => v)))
}
/** Every recorded game has its 守備 worked out from the plate appearances: no news, the game page says so. */
const ROUTINE_SAVE = [/^沒有守備紀錄，已依打席守位/, /^刺殺／助殺由投球紀錄推定[^；]*$/]
export const newsOf = (w: GameWarning[]): string[] => w.filter((x) => !ROUTINE_SAVE.some((r) => r.test(x.message))).map((x) => x.message)
/** what another device put in meanwhile and this progress could not take in */
export const leftOut = (m: { moved: boolean; skipped: number }): string[] => [
  ...(m.moved ? ['有人在「修改資料」加了、刪了或移動了打席，沒有收進來：請到這場比賽再改一次。'] : []),
  ...(m.skipped ? ['「修改資料」改到打擊結果或跑者的部分沒有收進來：請到這場比賽再改一次。'] : []),
]
/** another game had the number this one was recorded under */
export const numberNote = (was: string, vs: string | undefined, now: string): string => `${was} 已經是另一場${vs ? `（vs ${vs}）` : ''}，這場改用 ${now}，兩場都會留著。`

/** The game's progress out of the cloud; true once that was answered. Another device's copy is not this one's to remove,
 *  and a game started again under the same number meanwhile (放棄這場 with the wrong lineup, then 開始紀錄) keeps its own. */
async function takeOut(id: string, seen: string | null): Promise<boolean> {
  if (numbersHere().includes(id)) return true
  try {
    const head = await fetchDraftHead(id)
    if (head && takenOver(head, { device: deviceTag(), seen, stateAt: null }) !== 'other') await deleteCloudDraft(id, head.at)
    return true
  } catch { return false }
}
/** the ones of which a save (`after`) is still on its way: it may yet put the progress back */
const held = new Set<string>()
/** Tried again a few times, and once more whenever the site is opened: left there, a finished game would go on reading
 *  比賽進行中 for hours. On the device's list from the first moment — the page may be closed before `after` is answered —
 *  and not off it before that. */
export async function clearProgress(id: string, seen: string | null, after?: Promise<unknown> | null): Promise<void> {
  setProgressLeft(id, seen); held.add(id)
  await Promise.resolve(after).catch(() => undefined)
  held.delete(id)
  for (const pause of [0, 3, 10, 30, 60]) {
    if (pause) await new Promise((r) => window.setTimeout(r, pause * 1000))
    if (await takeOut(id, seen)) { setProgressLeft(id); return }
  }
}
async function clearLeft(): Promise<void> {
  const { user, isEditor } = useDataStore.getState().cloud
  if (!user || !isEditor) return   // (nobody else may take it out: the database answers with nothing done)
  for (const [id, seen] of Object.entries(progressLeft())) {
    if (!await takeOut(id, seen)) return
    if (!held.has(id)) setProgressLeft(id)
    void liveGameEnded(id)
  }
}

/** (a save of the game still on its way when it was put aside: its progress is taken out of the cloud after that) */
let before: Promise<unknown> = Promise.resolve()
export const waitFor = (p: Promise<unknown> | null): void => { before = Promise.race([Promise.resolve(p).catch(() => undefined), new Promise((r) => window.setTimeout(r, 35_000))]) }

async function sendOne(w: WaitingGame): Promise<void> {
  const store = useDataStore.getState
  let last = w.state, rows = w.rows, seen = w.seen, now: CloudGame | null = null
  const notes = [...w.notes ?? []]
  if (w.overrule) {
    // (this device's progress goes over the cloud's, the recorder said: the one that is there goes with it)
    seen = (await fetchDraftHead(last.game.id))?.at ?? seen
  } else {
    let asked = await askCloud(last, true, { seen: () => seen, rows })
    const taken: string[] = [], vs = asked.now?.game?.opponent
    // (another game of that day under this number: this one gets the next free one, as while recording. That may be in use as
    // well, by a game this device has not heard of: the one after it then — unless it is this very game, kept by somebody else)
    for (; asked.another || (taken.length > 0 && !!asked.stale && !asked.same); asked = await askCloud(last, true, { seen: () => null, rows: null })) {
      taken.push(last.game.id)
      last = renumbered(last, nextGameId(last.game.date, [...store().base.games.map((g) => g.id), ...numbersHere(), ...taken]))
      rows = null; seen = null
    }
    if (taken.length) notes.push(numberNote(taken[0], vs, last.game.id))
    if (asked.stale) { patchWaiting(w.at, { asks: true, error: undefined, ...(taken.length ? { state: last, seen, rows, notes } : {}) }); return }
    const m = mergeOutsideEdits(last, rows && cameFrom(asked.now, rows.known, rows.lost), asked.now)
    for (const n of leftOut(m)) if (!notes.includes(n)) notes.push(n)
    last = m.state
    now = asked.now
  }
  const id = last.game.id, edit = finishedEdit(last, w.finish)
  // (its answer may get lost: the next try then knows these rows as its own — without that nothing goes, or a game that
  // got another number could take a third one, and be there twice)
  const kept = { state: last, seen, rows: { id, known: now ?? rows?.known ?? null, lost: rowsOf(edit) }, notes, error: undefined }
  if (!patchWaiting(w.at, kept)) { dropCloudCache(); if (!patchWaiting(w.at, kept)) throw new Error('這台裝置的空間滿了，清出一點空間再試一次') }
  if (!findWaiting(w.at)) return   // (opened again in another tab meanwhile)
  const warnings = await store().saveGame(edit)
  dropWaiting(w.at)
  addSent({ id, label: `${md(last.game.date)} vs ${last.game.opponent}`, notes: [...notes, ...newsOf(warnings)] })
  // 終場 to the devices that asked for it — not of a game that is no news any more
  if (!last.suspended && Date.now() - Date.parse(w.at) < 12 * 3_600_000) void sendPush(endMessage(last))
  void clearProgress(id, seen, before).then(() => liveGameEnded(id))
}

/** When a game that did not go through is tried again: after 2 minutes, then 4, 8 and every 10 (a database waking up
 *  answers with an error once, and used to end the tries for good). */
const later = new Map<string, { n: number; at: number }>()
const notYet = (at: string) => {
  const n = (later.get(at)?.n ?? 0) + 1
  later.set(at, { n, at: Date.now() + Math.min(10, 2 ** n) * 60_000 })
}

/** Every game that can go, one after the other. `all`: also one that did not go through a moment ago (再試一次, a page
 *  opened again). */
async function round(all: boolean): Promise<void> {
  const store = useDataStore.getState
  const tried = new Set<string>()
  const next = () => waiting().games.find((w) => !tried.has(w.at) && !w.asks && (!w.error || all || Date.now() >= (later.get(w.at)?.at ?? 0)))
  while (next()) {
    const { user, isEditor, status } = store().cloud
    if (!user || !isEditor || status === 'loading') return
    if (status !== 'ready') { await store().loadCloud(); if (store().cloud.status !== 'ready') return }
    // (looked up only now, as the device has it: while the site's games were being read it may have been opened again and
    // put right, and the old copy must not go)
    const at = next()?.at, w = at ? findWaiting(at) : undefined
    if (at) tried.add(at)
    if (!at || !w || w.asks) continue
    setBusy(at)
    try { await sendOne(w); later.delete(at) } catch (e) {
      if (isOffline(e)) return
      waitingFailed(at, errorText(e)); notYet(at)
    } finally { setBusy(null) }
  }
}
let running: Promise<void> | null = null
export function sendWaiting(all = false): Promise<void> {
  const go = async () => { await round(all); await clearLeft() }
  // (one tab of the site at a time, where the browser can tell)
  running ??= Promise.resolve(navigator.locks?.request ? navigator.locks.request('bafin-waiting', { ifAvailable: true }, (lock) => (lock ? go() : undefined)) : go())
    .then(() => undefined, () => undefined).finally(() => { running = null })
  return running
}
