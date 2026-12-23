/**
 * May this device write the game as it stands here? Asked in the cloud before a game's rows go out: by 紀錄比賽's saves and
 * 結束比賽 (pages/Record), and for a game that waited on this device for a network (record/sendWaiting).
 */
import { fetchCloudGame, fetchDraftHead, type DraftHead } from '../data/supabase'
import { inOrder } from '../data/rowMerge'
import type { BattingPA, PitchingPA } from '../data/types'
import { deviceTag, takenOver, type CloudRows } from './oneDevice'
import { cameFrom, type CloudGame } from './outsideEdits'
import type { RecordState } from './model'

/**
 * A progress that must not be written as it is: `more` = the cloud has more plate appearances of the game than it;
 * `other` = another device went on with the game (`head`: who wrote last, and when); `ended` = another device finished
 * it, or threw its progress away.
 */
export interface StaleDraft {
  gameId: string; draftPAs: number; cloudPAs: number; why: 'more' | 'other' | 'ended'; head?: DraftHead | null
  /** neither a plate appearance of this device's is known to have been in the cloud under that number, nor its progress: what
   *  is there may be another game */
  fresh?: boolean
  /** `more`, and the progress in the cloud is this device's own: they were put in with 修改資料 while it was recording */
  own?: boolean
  /** how many plate appearances are on this device alone, never uploaded: they go when its progress does */
  onlyHere: number
  /** the opponent of the game that is there, when it reads another one */
  vs?: string
}
/** what to do with the cloud's copy. `another`: under this number it holds a game against someone else (two games of a
 *  day, started on devices that had not heard of each other). While one is being recorded there the recorder is asked: the
 *  opponent's name may only have been put right on that device, and this one's old progress would count every plate
 *  appearance twice (2026-12-23). `same`: most of what it holds went the way this one did */
export interface CloudAnswer { stale: StaleDraft | null; another: boolean; same: boolean; head: DraftHead | null | undefined; now: CloudGame | null }

/** Without a network the client goes on trying for 7 seconds, for 25 while the sign-in has run out: where the browser says
 *  there is none, 4 are enough to see whether it is wrong (it sometimes is). */
const soon = <T>(p: Promise<T>): Promise<T> => navigator.onLine !== false ? p
  : Promise.race([p, new Promise<never>((_, no) => window.setTimeout(() => no(new TypeError('Failed to fetch')), 4000))])

const count = (g: CloudGame | null | undefined) => (g ? g.batting.length + g.pitching.length : 0)
type Rows = Pick<CloudGame, 'batting' | 'pitching'>
/** how many plate appearances of two copies went the same way, in order */
const alike = (a: Rows, b: Rows) => {
  const bat = (p: BattingPA) => `${p.inning}|${p.order}|${p.result ?? ''}`, pit = (p: PitchingPA) => `${p.inning}|${p.result ?? ''}`
  return inOrder(a.batting.map(bat), b.batting.map(bat)) + inOrder(a.pitching.map(pit), b.pitching.map(pit))
}
/** One game kept by two people, who wrote the opponent or the 杯賽 in two ways: most of it went the same way. (Two games of
 *  the three sites never had more than half of their plate appearances alike, two thirds in their first twelve.) */
function sameGame(a: Rows, b: Rows): boolean {
  const n = Math.min(a.batting.length, b.batting.length) + Math.min(a.pitching.length, b.pitching.length)
  return n >= 12 && alike(a, b) >= n * 0.7
}

/** The cloud's rows too when `rows` (they are about to be written). `mine`: what this device knows of the cloud's copy. A
 *  read that gets no answer throws: nothing is written on a check that never came back (2026-12-22), the save goes again
 *  later. */
export async function askCloud(s: RecordState, rows: boolean, mine: { seen: () => string | null; rows: CloudRows | null }): Promise<CloudAnswer> {
  const id = s.game.id
  const whose = (h: DraftHead | null | undefined) => (h === undefined ? null : takenOver(h, { device: deviceTag(), seen: mine.seen(), stateAt: s.updatedAt ?? null }))
  let [head, read] = await soon(Promise.all([fetchDraftHead(id), rows ? fetchCloudGame(id) : null]))
  let took = whose(head)
  // (someone else's: its rows too, so the question can name what would go)
  const now = read ?? (took ? await fetchCloudGame(id) : null)
  const draftPAs = s.batting.length + s.pitching.length, cloudPAs = count(now)
  const was = mine.rows, there = now?.game
  // This device's own rows are in the cloud under that number: read back after a save, or like those of a save whose
  // answer got lost — with no more of them than it had, and no 勝投 or end time it did not have: those were never sent from
  // here. A check that was answered before a save that was not says nothing of the kind (2026-12-23: another recorder's
  // finished game was written over by one that had waited for a network).
  const beyond = cloudPAs > count(was?.lost) || (['winningPitcher', 'losingPitcher', 'endTime'] as const).some((k) => there?.[k] && !was?.lost?.game?.[k])
  const landed = count(was?.known) > 0 || (cloudPAs > 0 && !beyond && cameFrom(now, was!.known, was!.lost) !== was!.known)
  const fresh = !mine.seen() && !landed
  const differs = !!there && (there.opponent !== s.game.opponent || there.tournament !== s.game.tournament)
  const same = !!now && sameGame(s, now)
  // (a schedule entry put there after this device last heard of the schedule is another game too — unless this progress is
  // from before they carried the mark: it may have been started from that entry)
  const another = fresh && !head && differs && (cloudPAs > 0 ? !same : !!there!.status && s.planned === false)
  // (a save whose answer got lost on the way is still this device's own)
  const ahead = cloudPAs > Math.max(draftPAs, count(was?.known), count(was?.lost))
  // (rows nobody here has written, and nobody is recording any more: finished on another device. A progress from before
  // this check must not put the game back)
  const over = fresh && !another && cloudPAs > 0 && (head === null || (!head && differs))
    && (!ahead || !!(there?.winningPitcher || there?.losingPitcher || there?.endTime))
  const more = !took && !over && ahead
  if (more && head && !fresh) {
    // more rows, and the progress there still this device's own: put in with 修改資料 — or another device is just
    // taking the game over (it writes the rows first, its progress right after): a moment later that is known
    await new Promise((r) => window.setTimeout(r, 3000))
    head = await fetchDraftHead(id)
    took = whose(head)
  }
  const why = took ?? (over ? 'ended' : more ? 'more' : null)
  // (uploaded: what is there now, and what was there when this device last read it — another one may have put a result right
  // since. A progress that was in the cloud itself, 接續 on this device, is of that game too)
  const uploaded = Math.max(now && (landed || same || mine.seen()) ? alike(s, now) : 0, was?.known ? alike(s, was.known) : 0)
  const stale: StaleDraft | null = why && {
    gameId: id, draftPAs, cloudPAs, why, head, fresh: !landed && (!mine.seen() || differs), own: why === 'more' && !!head && !fresh,
    onlyHere: draftPAs - uploaded, ...(differs ? { vs: there!.opponent } : {}),
  }
  return { stale, another, same, head, now }
}
