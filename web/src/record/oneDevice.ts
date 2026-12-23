/**
 * 一場比賽一台裝置記 (2026-12-22, from a check of the site at a game). The progress of a game in the cloud (record_drafts)
 * and its rows were written by whichever device saved last. An iPad left open at the third inning, touched once after
 * another device had gone on to the fifth, put the third inning back and took the later plate appearances away.
 *
 * So every device tags the progress it writes, and remembers the time of the cloud's copy it last wrote or loaded. A
 * save that finds another device's newer copy there — or none at all, where there was one: the game was finished or
 * thrown away elsewhere — stops, and the recorder is asked which one goes on (pages/Record). Nothing is taken over
 * silently, and just looking at a game on a second device (接續, no tap) writes nothing.
 */
import type { DraftHead } from '../data/supabase'
import type { CloudGame } from './outsideEdits'

const DEVICE_KEY = 'bafin.device.v1'
const SEEN_KEY = 'bafin.record.seen.v1'

let tag: string | null = null
/** This device's tag: a random word kept on it, which says nothing about whose it is. */
export function deviceTag(): string {
  if (tag) return tag
  try { tag = localStorage.getItem(DEVICE_KEY) } catch { /* storage unavailable: one tag per visit */ }
  if (!tag) {
    tag = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')
    try { localStorage.setItem(DEVICE_KEY, tag) } catch { /* as above */ }
  }
  return tag
}

/** The time of the cloud's copy as this device last wrote or loaded it, kept with the progress (a page opened again
 *  still knows it). One game at a time, like the progress itself. */
let seen: { id: string; at: string } | null = null
export function seenAt(id: string): string | null {
  if (!seen) { try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as typeof seen } catch { seen = null } }
  return seen?.id === id ? seen.at : null
}
export function setSeen(id: string | null, at = ''): void {
  seen = id ? { id, at } : null
  try { if (seen) localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); else localStorage.removeItem(SEEN_KEY) } catch { /* kept in memory */ }
}

/** Another tab of this device went on with the game: what it saw is read from the device again. */
export const rereadSeen = (): void => { seen = null }

/** What this device knows of the game's rows in the cloud: `known`, as it read them after its last save, and `lost`,
 *  those of a save since without an answer (it may have gone in all the same). Kept next to the progress, so a page
 *  opened again still tells another device's fix from its own play (record/outsideEdits). Not when there is no room. */
export interface CloudRows { id: string; known: CloudGame | null; lost: CloudGame | null }
const BASE_KEY = 'bafin.record.base.v1'
export function keptBase(id: string): CloudRows | null {
  try { const b = JSON.parse(localStorage.getItem(BASE_KEY) ?? 'null') as CloudRows | null; return b?.id === id ? { id, known: b.known ?? null, lost: b.lost ?? null } : null } catch { return null }
}
export function keepBase(rows: CloudRows | null): void {
  try { if (rows) localStorage.setItem(BASE_KEY, JSON.stringify(rows)); else localStorage.removeItem(BASE_KEY) } catch { try { localStorage.removeItem(BASE_KEY) } catch { /* no storage */ } }
}

const time = (v: string | null | undefined) => (v ? Date.parse(v) : NaN)

/**
 * Who has the game now? `head` is the cloud's copy (null: there is none), `me` what this device knows: the time of the
 * copy it last wrote or loaded, and its own progress's last change. null: this device goes on; 'other': another device
 * wrote after that; 'ended': the copy is gone.
 */
export function takenOver(head: DraftHead | null, me: { device: string; seen: string | null; stateAt: string | null }): 'other' | 'ended' | null {
  if (!head) return me.seen ? 'ended' : null
  if (head.device === me.device || (!!me.seen && time(head.at) === time(me.seen))) return null
  // (a copy without a tag was written by the site as it was before this check: with nothing else to go by, the later
  // change goes on, as before)
  if (!head.device && !me.seen) return (time(head.stateAt) || 0) > (time(me.stateAt) || 0) ? 'other' : null
  return 'other'
}
