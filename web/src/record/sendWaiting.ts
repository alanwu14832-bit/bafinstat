/**
 * A game that waited on this device for a network (record/waitingList), sent the way 結束比賽 sends one: the cloud is asked
 * first whose the game is, another device's fixes are taken in, then the rows go, and its progress comes out of the cloud.
 * What needs the recorder's word (another device has the game too) waits for it.
 */
import { useDataStore } from '../store/data'
import { deleteCloudDraft, fetchDraftHead } from '../data/supabase'
import { normalizeGameEdit, type GameEdit } from '../data/edit'
import type { GameWarning } from '../data/normalize'
import { errorText, isOffline } from '../lib/errorText'
import { sendPush } from '../lib/push'
import { liveGameEnded } from '../hooks/useLiveGames'
import { md } from '../data/pitchRest'
import { askCloud } from './askCloud'
import { deviceTag, takenOver } from './oneDevice'
import { readDraft } from './draft'
import { cameFrom, mergeOutsideEdits, type CloudGame } from './outsideEdits'
import { endMessage } from './pushEvents'
import { nextGameId, renumbered, toGameEdit, type RecordState } from './model'
import { addSent, dropWaiting, patchWaiting, setBusy, waiting, type FinishForm, type WaitingGame } from './waitingList'

/** the game's rows as the cloud gets them */
export function rowsOf(edit: GameEdit): CloudGame {
  const { games, batting, pitching } = normalizeGameEdit(useDataStore.getState().base.roster, edit).fragment
  return { game: games[0], batting, pitching }
}
/** the finished game, with what 結束比賽 asked (the actual first-pitch time replaces the schedule's planned one) */
export const finishedEdit = (s: RecordState, f: FinishForm): GameEdit => toGameEdit({ ...s, finished: true }, {
  winningPitcher: f.w || undefined, losingPitcher: f.l || undefined, savePitcher: f.sv || undefined, holds: f.holds.length ? f.holds : undefined, time: f.start || undefined, endTime: f.end || undefined,
})
/** Every recorded game has its 守備 worked out from the plate appearances: no news, the game page says so. */
const ROUTINE_SAVE = [/^沒有守備紀錄，已依打席守位/, /^刺殺／助殺由投球紀錄推定[^；]*$/]
export const newsOf = (w: GameWarning[]): string[] => w.filter((x) => !ROUTINE_SAVE.some((r) => r.test(x.message))).map((x) => x.message)

/** The game's progress out of the cloud; another device's copy is not this one's to remove. Tried again a few times: left
 *  there, a finished game would go on reading 比賽進行中 for hours. `startedAgain`: a game started again under the same
 *  number meanwhile (放棄這場 with the wrong lineup, then 開始紀錄) keeps its progress. */
export async function clearProgress(id: string, seen: string | null, startedAgain: () => boolean = () => readDraft()?.game.id === id): Promise<void> {
  for (const pause of [0, 3, 10, 30, 60]) {
    if (pause) await new Promise((r) => window.setTimeout(r, pause * 1000))
    if (startedAgain()) return
    try {
      const head = await fetchDraftHead(id)
      if (head && takenOver(head, { device: deviceTag(), seen, stateAt: null }) !== 'other') await deleteCloudDraft(id)
      return
    } catch { /* no answer: once more */ }
  }
}

/** the numbers taken on this device: the games waiting, and the one being recorded */
export const numbersHere = (): string[] => [...waiting().games.map((w) => w.state.game.id), readDraft()?.game.id ?? ''].filter(Boolean)
/** (a save of the game still on its way when it was put aside: its progress is taken out of the cloud after that) */
let before: Promise<unknown> = Promise.resolve()
export const waitFor = (p: Promise<unknown> | null): void => { before = Promise.race([Promise.resolve(p).catch(() => undefined), new Promise((r) => window.setTimeout(r, 35_000))]) }

async function sendOne(w: WaitingGame): Promise<void> {
  const store = useDataStore.getState
  let last = w.state, rows = w.rows, seen = w.seen, now: CloudGame | null = null
  if (!w.overrule) {
    let asked = await askCloud(last, true, { seen: () => seen, rows })
    for (const taken: string[] = []; asked.another; asked = await askCloud(last, true, { seen: () => null, rows: null })) {
      // (another game of that day under this number: this one gets the next free one, as while recording)
      taken.push(last.game.id)
      last = renumbered(last, nextGameId(last.game.date, [...store().base.games.map((g) => g.id), ...numbersHere(), ...taken]))
      rows = null; seen = null
    }
    if (asked.stale) { patchWaiting(w.at, { asks: true, error: undefined }); return }
    last = mergeOutsideEdits(last, rows && cameFrom(asked.now, rows.known, rows.lost), asked.now).state
    now = asked.now
  }
  const id = last.game.id, edit = finishedEdit(last, w.finish)
  // (its answer may get lost: the next try then knows these rows as its own)
  patchWaiting(w.at, { state: last, seen, rows: { id, known: now ?? rows?.known ?? null, lost: rowsOf(edit) }, error: undefined })
  const warnings = await store().saveGame(edit)
  dropWaiting(w.at)
  addSent({ id, label: `${md(last.game.date)} vs ${last.game.opponent}`, notes: newsOf(warnings) })
  // 終場 to the devices that asked for it — not of a game that is no news any more
  if (!last.suspended && Date.now() - Date.parse(w.at) < 12 * 3_600_000) void sendPush(endMessage(last))
  void before.then(() => clearProgress(id, seen)).then(() => liveGameEnded(id))
}

/** Every game that can go, one after the other. `all`: also one the cloud refused before (再試一次, a page opened again). */
async function round(all: boolean): Promise<void> {
  const store = useDataStore.getState
  for (const { at } of waiting().games) {
    const w = waiting().games.find((x) => x.at === at)
    if (!w || w.asks || (w.error && !all)) continue
    const { user, isEditor, status } = store().cloud
    if (!user || !isEditor || status === 'loading') return
    if (status !== 'ready') { await store().loadCloud(); if (store().cloud.status !== 'ready') return }
    setBusy(at)
    try { await sendOne(w) } catch (e) {
      if (isOffline(e)) return
      patchWaiting(at, { error: errorText(e) })
    } finally { setBusy(null) }
  }
}
let running: Promise<void> | null = null
export function sendWaiting(all = false): Promise<void> {
  // (one tab of the site at a time, where the browser can tell)
  running ??= Promise.resolve(navigator.locks?.request ? navigator.locks.request('bafin-waiting', { ifAvailable: true }, (lock) => (lock ? round(all) : undefined)) : round(all))
    .then(() => undefined, () => undefined).finally(() => { running = null })
  return running
}
