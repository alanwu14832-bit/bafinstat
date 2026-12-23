/**
 * 修改資料 saved over a game that went on meanwhile (2026-12-23). The editor holds the whole game as it was when it was
 * opened, and a save writes the whole game back: with 修改資料 left open on a second iPad since the fourth plate
 * appearance — somebody typing 球速 in — the save took away everything recorded since, and the 勝投 and 結束時間 of a game
 * finished by then. So the game is read again before the save, and what changed there since is kept: plate appearances
 * recorded after, and every field changed there and not here. Where the two do not fit together (plate appearances put
 * in at the same place on both, one deleted here and changed there) it is the recorder's call.
 */
import type { FieldingLine, Game } from './types'
import { reconcileFielding, type GameEdit } from './edit'
import { mergeRow, mergeRows3, same } from './rowMerge'

export interface NewerMerge {
  edit: GameEdit
  /** plate appearances recorded there since */
  added: number
  /** plate appearances (and the game itself) changed there and kept */
  taken: number
}

const lineKey = (l: Pick<FieldingLine, 'player' | 'pos'>) => `${l.player}|${l.pos}`
/** The 守備 lines: the newer ones, moved along with the plate appearances changed here, and what was typed into the 守備
 *  table here (every line that is not simply what the changed plate appearances make of the old ones). */
function mergeFielding(edit: GameEdit, opened: GameEdit, now: GameEdit, merged: GameEdit): FieldingLine[] {
  const own = new Map(reconcileFielding(opened.fielding, opened.game, opened, edit, edit.game).map((l) => [lineKey(l), l]))
  const typed = edit.fielding.filter((l) => !same(own.get(lineKey(l)), l))
  const here = new Set(edit.fielding.map(lineKey))
  const lines = reconcileFielding(now.fielding, now.game, now, merged, merged.game)
    .filter((l) => here.has(lineKey(l)) || !own.has(lineKey(l)))   // (a line taken out here)
  const keys = new Set(typed.map(lineKey))
  return [...lines.filter((l) => !keys.has(lineKey(l))), ...typed]
}

/**
 * `edit` as it can be saved now: `opened` is the game the editor started from, `now` the game as the cloud has it. null
 * when the two cannot be put together (data/rowMerge mergeRows3).
 */
export function mergeNewer(edit: GameEdit, opened: GameEdit, now: GameEdit): NewerMerge | null {
  const batting = mergeRows3(edit.batting, opened.batting, now.batting)
  const pitching = mergeRows3(edit.pitching, opened.pitching, now.pitching)
  if (!batting || !pitching) return null
  // (the 登錄名單 is one field of the game: its parts are told apart, so a 換投 recorded there and a 板凳 typed here both stay)
  const { dayRoster: rosterHere, ...gameHere } = edit.game, { dayRoster: rosterWas, ...gameWas } = opened.game, { dayRoster: rosterNow, ...gameNow } = now.game
  const roster = mergeRow(rosterHere ?? {}, rosterWas ?? {}, rosterNow ?? {}) as Game['dayRoster'] | null
  const game = mergeRow(gameHere, gameWas, gameNow)
  const taken = batting.taken + pitching.taken + (game || roster ? 1 : 0), added = batting.added + pitching.added
  if (!taken && !added && same(opened.fielding, now.fielding)) return { edit, added: 0, taken: 0 }
  const merged: GameEdit = { game: { ...(game ?? gameHere), dayRoster: roster ?? rosterHere }, batting: batting.rows, pitching: pitching.rows, fielding: [] }
  return { edit: { ...merged, fielding: mergeFielding(edit, opened, now, merged) }, added, taken }
}

/** The line that says so, after 「已儲存」. */
export function newerText(m: Pick<NewerMerge, 'added' | 'taken'>): string {
  if (m.added) return `這場在你修改的時候又記了 ${m.added} 個打席，都一起留著。`
  return m.taken ? '別的裝置在你修改的時候也改過這場，兩邊的修改都留著。' : ''
}
