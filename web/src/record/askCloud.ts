/**
 * May this device write the game as it stands here? Asked in the cloud before a game's rows go out: by 紀錄比賽's saves and
 * 結束比賽 (pages/Record), and for a game that waited on this device for a network (record/sendWaiting).
 */
import { fetchCloudGame, fetchDraftHead, type DraftHead } from '../data/supabase'
import { deviceTag, takenOver, type CloudRows } from './oneDevice'
import type { CloudGame } from './outsideEdits'
import type { RecordState } from './model'

/**
 * A progress that must not be written as it is: `more` = the cloud has more plate appearances of the game than it;
 * `other` = another device went on with the game (`head`: who wrote last, and when); `ended` = another device finished
 * it, or threw its progress away.
 */
export interface StaleDraft {
  gameId: string; draftPAs: number; cloudPAs: number; why: 'more' | 'other' | 'ended'; head?: DraftHead | null
  /** this device has written nothing of that game: it may be another one with the same number */
  fresh?: boolean
  /** `more`, and the progress in the cloud is this device's own: they were put in with 修改資料 while it was recording */
  own?: boolean
}
/** what to do with the cloud's copy. `another`: under this number it holds a game against someone else (two games of a
 *  day, started on devices that had not heard of each other). While one is being recorded there the recorder is asked: the
 *  opponent's name may only have been put right on that device, and this one's old progress would count every plate
 *  appearance twice (2026-12-23) */
export interface CloudAnswer { stale: StaleDraft | null; another: boolean; head: DraftHead | null | undefined; now: CloudGame | null }

/** Without a network the client goes on trying for 7 seconds, for 25 while the sign-in has run out: where the browser says
 *  there is none, 4 are enough to see whether it is wrong (it sometimes is). */
const soon = <T>(p: Promise<T>): Promise<T> => navigator.onLine !== false ? p
  : Promise.race([p, new Promise<never>((_, no) => window.setTimeout(() => no(new TypeError('Failed to fetch')), 4000))])

/** The cloud's rows too when `rows` (they are about to be written). `mine`: what this device knows of the cloud's copy. A
 *  read that gets no answer throws: nothing is written on a check that never came back (2026-12-22), the save goes again
 *  later. */
export async function askCloud(s: RecordState, rows: boolean, mine: { seen: () => string | null; rows: CloudRows | null }): Promise<CloudAnswer> {
  const id = s.game.id
  const whose = (h: DraftHead | null | undefined) => (h === undefined ? null : takenOver(h, { device: deviceTag(), seen: mine.seen(), stateAt: s.updatedAt ?? null }))
  let [head, read] = await soon(Promise.all([fetchDraftHead(id), rows ? fetchCloudGame(id) : null]))
  let took = whose(head)
  // (finished elsewhere: its rows too, so the question can name what would go)
  const now = read ?? (took === 'ended' ? await fetchCloudGame(id) : null)
  const draftPAs = s.batting.length + s.pitching.length
  const cloudPAs = now ? now.batting.length + now.pitching.length : 0
  const was = mine.rows
  const fresh = !mine.seen() && !was
  const there = now?.game
  const another = fresh && cloudPAs > 0 && !!there && !head && (there.opponent !== s.game.opponent || there.tournament !== s.game.tournament)
  // (a progress from before this check, of a game finished on another device since: the page must not put it back)
  const over = fresh && head === null && cloudPAs > 0 && !!(there?.winningPitcher || there?.losingPitcher || there?.endTime)
  // (a save whose answer got lost on the way is still this device's own)
  const ours = Math.max(draftPAs, ...[was?.known, was?.lost].map((g) => (g ? g.batting.length + g.pitching.length : 0)))
  const more = !took && !over && cloudPAs > ours
  if (more && head && !fresh) {
    // more rows, and the progress there still this device's own: put in with 修改資料 — or another device is just
    // taking the game over (it writes the rows first, its progress right after): a moment later that is known
    await new Promise((r) => window.setTimeout(r, 3000))
    head = await fetchDraftHead(id)
    took = whose(head)
  }
  const why = took ?? (over ? 'ended' : more ? 'more' : null)
  return { stale: why ? { gameId: id, draftPAs, cloudPAs, why, head, fresh, own: why === 'more' && !!head && !fresh } : null, another, head, now }
}
