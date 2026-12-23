/**
 * 比賽中別台裝置的修改: while a game is being recorded, the recording device writes the whole game back every time its
 * rows change (pages/Record.tsx sync). A second device that fixed something meanwhile in 修改資料 — a 球速 typed in from
 * the back office, a 落點, a note — saved it to the cloud, but the recording device did not know, and its next save put
 * its own copy back over it (a recorder's report, 2026-11-26: 球速 存好了，回去看又不見).
 *
 * So before each save the recording device reads the game from the cloud and compares it with how the cloud was right
 * after its own last save (`base`): whatever another device changed there, and the recording device did not change
 * since, is taken in — field by field, row by row (a three-way merge). What both changed keeps the recording device's
 * version. Rows the other device does not have (it opened the game earlier) are left alone; rows are never added or
 * removed here, and once some were put in or taken out there, none is compared (2026-12-22: after one was put in at the
 * front, each row took in its neighbour).
 */
import { canon, inStep, mergeRow, same, samePA } from '../data/rowMerge'
import type { BattingPA, Game, PitchingPA } from '../data/types'
import { applyLiveEdit } from './liveEdit'
import type { RecordState } from './model'

export interface CloudGame { game?: Game; batting: BattingPA[]; pitching: PitchingPA[] }

/** The fields that carry the game along (who is up, the count, the runners, the outs): the recording screen follows these. */
const FLOW = new Set(['gameId', 'inning', 'outsBefore', 'basesBefore', 'order', 'batter', 'oppOrder', 'oppBatter', 'pitcher', 'pitches', 'result', 'code', 'runner', 'events',
  'sb', 'cs', 'sba', 'advOnError', 'outOnBase', 'run', 'rbi', 'er', 'wp', 'pb', 'pk', 'errors', 'baserunningOuts', 'priorPitchers'])
/** Game fields the recording device writes from its own setup (never taken from another device here). */
const GAME_OWN = new Set(['id', 'dayRoster', 'innings', 'status', 'updatedBy', 'createdBy'])

/** `moved`: plate appearances were put in, taken out or moved on the other device (none of these rows is touched then),
 *  or added after ours. */
function mergeRows<T extends object>(ours: T[], base: T[], cloud: T[], skip?: Set<string>): { rows: T[]; changed: number; moved: boolean } {
  if (!inStep(base, cloud)) return { rows: ours, changed: 0, moved: true }
  let changed = 0
  const rows = ours.map((o, i) => {
    const m = i < base.length && i < cloud.length ? mergeRow(o, base[i], cloud[i], skip) : null
    if (m) changed++
    return m ?? o
  })
  // (rows past the last ones known there may be this device's own: a save whose answer got lost)
  return { rows, changed, moved: cloud.slice(base.length).some((c, k) => !ours[base.length + k] || !samePA(ours[base.length + k], c)) }
}

/**
 * What the cloud must have held when `own` (this progress's own rows) was written, for a page that never read it back
 * itself (接續 from another device). A field no row there has is one the database cannot keep (a migration not run
 * yet): that is no difference.
 */
export function asWritten(own: CloudGame, cloud: CloudGame): CloudGame {
  const only = <T extends object>(mine: T[], theirs: T[]): T[] => {
    const kept = new Set(theirs.flatMap((r) => Object.entries(r).flatMap(([k, v]) => (canon(v) === 'null' ? [] : [k]))))
    return mine.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => kept.has(k))) as T)
  }
  return { game: own.game && cloud.game ? only([own.game], [cloud.game])[0] : undefined, batting: only(own.batting, cloud.batting), pitching: only(own.pitching, cloud.pitching) }
}

/** How many fields of the plate appearances and of the game two copies tell apart (a row only one of them has: one). */
function apart(a: CloudGame, b: CloudGame): number {
  const fields = (x: object | undefined, y: object | undefined, skip?: Set<string>) => (!x || !y ? (x === y ? 0 : 1)
    : [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => !skip?.has(k) && !same((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k])).length)
  const rows = (x: object[], y: object[]) => Array.from({ length: Math.max(x.length, y.length) }, (_, i) => fields(x[i], y[i])).reduce((n, k) => n + k, 0)
  return fields(a.game, b.game, GAME_OWN) + rows(a.batting, b.batting) + rows(a.pitching, b.pitching)
}

/**
 * What the cloud's copy goes back to, so that only another device's changes stand out from it: `known`, the rows as
 * they were after this device's last save — or `lost`, the rows of a save since whose answer never came: it may have
 * gone in all the same. The one the cloud is nearer to. (2026-12-23: a walk that brought a run in, its answer lost,
 * then 復原 and a strikeout: the undone walk was taken for a fix made in 修改資料, and the runner had scored.)
 */
export function cameFrom(cloud: CloudGame | null, known: CloudGame | null, lost: CloudGame | null): CloudGame | null {
  if (!cloud || !lost) return known
  const sent = asWritten(lost, cloud)
  if (!known) return cloud.batting.length + cloud.pitching.length >= lost.batting.length + lost.pitching.length ? sent : null
  return apart(sent, cloud) < apart(known, cloud) ? sent : known
}

/**
 * The recording state with another device's changes taken in. `changed` counts the plate appearances (and the game
 * itself) that took something; 0 = nothing came in (the same state is returned). A change to how the game went (a
 * result, the runners) that the recording screen cannot follow is left out (`skipped`): the recorder fixes that in
 * 逐打席 — the rest still comes in. `moved`: plate appearances were added or taken out there; that waits until the game
 * is over (the order here would no longer follow), and the recorder is told.
 */
export function mergeOutsideEdits(s: RecordState, base: CloudGame | null, cloud: CloudGame | null): { state: RecordState; changed: number; skipped: number; moved: boolean } {
  if (!base || !cloud) return { state: s, changed: 0, skipped: 0, moved: false }
  const bat = mergeRows(s.batting, base.batting, cloud.batting)
  const pit = mergeRows(s.pitching, base.pitching, cloud.pitching)
  const moved = bat.moved || pit.moved
  const g = base.game && cloud.game ? mergeRow(s.game, base.game, cloud.game, GAME_OWN) : null
  const changed = bat.changed + pit.changed + (g ? 1 : 0)
  if (!changed) return { state: s, changed: 0, skipped: 0, moved }
  const game = g ?? s.game
  try {
    return { state: { ...applyLiveEdit(s, bat.rows, pit.rows), game }, changed, skipped: 0, moved }
  } catch {
    // the game's flow could not take it: everything but the flow fields comes in
    const bat2 = mergeRows(s.batting, base.batting, cloud.batting, FLOW)
    const pit2 = mergeRows(s.pitching, base.pitching, cloud.pitching, FLOW)
    const kept = bat2.changed + pit2.changed + (g ? 1 : 0)
    return { state: kept ? { ...s, batting: bat2.rows, pitching: pit2.rows, game } : s, changed: kept, skipped: changed - kept || 1, moved }
  }
}
