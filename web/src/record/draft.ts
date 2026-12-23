import type { BallFacts } from './infer'
import type { PAPlan, RecordState } from './model'
import type { FinishForm } from './waitingList'

// v1 on purpose: fields added later (starters, bench, reentry, subs) are optional and every reader defaults them,
// so a game in progress when the app updates can still be resumed
export const DRAFT_KEY = 'bafin.record.draft.v1'
/** 練習紀錄's own progress, apart from the real one (the 即時比分 page only reads DRAFT_KEY, so it never shows a practice) */
export const PRACTICE_KEY = 'bafin.record.practice.v1'
export const hasDraft = (): boolean => { try { return localStorage.getItem(DRAFT_KEY) !== null } catch { return false } }
/** The progress word for word: a page that last wrote or read other words sees by it that another tab has gone on since. */
export const draftText = (key: string = DRAFT_KEY): string | null => { try { return localStorage.getItem(key) } catch { return null } }
export const parseDraft = (text: string | null): RecordState | null => { try { return text ? (JSON.parse(text) as RecordState) : null } catch { return null } }
export const readDraft = (key: string = DRAFT_KEY): RecordState | null => parseDraft(draftText(key))
/** false when the browser refused to keep it (storage full or blocked): the page then says the progress is not on this device */
export const writeDraft = (s: RecordState | null, key: string = DRAFT_KEY): boolean => { try { if (s) { localStorage.setItem(key, JSON.stringify(s)); if (isGone(s)) keepGone(gone().filter((x) => x !== s.startedAt)) } else { localStorage.removeItem(key); localStorage.removeItem(playKey(key)); localStorage.removeItem(finishKey(key)) } return true } catch { return false } }

/** The last few progresses taken off this device (the game finished, put aside or given up): the same game still open in
 *  another tab is let go of there. One that comes back to the page is not among them any more. */
const GONE_KEY = 'bafin.record.gone.v1'
const gone = (): string[] => { try { const v = JSON.parse(localStorage.getItem(GONE_KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } }
const keepGone = (list: string[]) => { try { if (list.length) localStorage.setItem(GONE_KEY, JSON.stringify(list.slice(-10))); else localStorage.removeItem(GONE_KEY) } catch { /* the other tab asks, then */ } }
export const isGone = (s: Pick<RecordState, 'startedAt'>): boolean => !!s.startedAt && gone().includes(s.startedAt)
export const markGone = (s: Pick<RecordState, 'startedAt'>): void => { if (s.startedAt && !isGone(s)) keepGone([...gone(), s.startedAt]) }

/**
 * The plate appearance being filled in and not sent yet (its result, the ball, the runners), kept next to the progress
 * it belongs to (2026-12-22): an iPad drops a page it has not shown for a while, and the page opened again came back
 * with the pitches but without the play. `at` is the progress's own last change: with any other, it is not this play.
 */
export interface OpenPlay { id: string; at: string; plan: PAPlan | null; rbiTouched: boolean; auto: string | null; ball: BallFacts; from: 'implied' | 'ip' | 'pick' | null }
const playKey = (key: string) => `${key}.play`
export const readOpenPlay = (s: RecordState, key: string): OpenPlay | null => {
  try {
    const p = JSON.parse(localStorage.getItem(playKey(key)) ?? 'null') as OpenPlay | null
    return p && p.id === s.game.id && p.at === s.updatedAt ? p : null
  } catch { return null }
}
export const writeOpenPlay = (p: OpenPlay | null, key: string): void => {
  try { if (p) localStorage.setItem(playKey(key), JSON.stringify(p)); else localStorage.removeItem(playKey(key)) } catch { /* storage unavailable */ }
}

/** What was filled in under 結束比賽 (勝投, the times), kept next to the progress the same way: a page that was dropped, or
 *  closed because there was no network, asked for all of it again. `n`: how many plate appearances the game had then.
 *  `lead`: the game was finished with it and put aside, and who was ahead (1 us, -1 them, 0 nobody): a forgotten batter
 *  added since changes no 勝投 while the same side is ahead. */
export interface KeptFinish { id: string; at: string; n: number; lead?: number; form: FinishForm }
const finishKey = (key: string) => `${key}.finish`
export const readFinish = (id: string, key: string = DRAFT_KEY): KeptFinish | null => {
  try {
    const f = JSON.parse(localStorage.getItem(finishKey(key)) ?? 'null') as KeptFinish | null
    return f && f.id === id && f.form ? f : null
  } catch { return null }
}
export const keepFinish = (f: KeptFinish, key: string = DRAFT_KEY): void => { try { localStorage.setItem(finishKey(key), JSON.stringify(f)) } catch { /* storage unavailable */ } }
