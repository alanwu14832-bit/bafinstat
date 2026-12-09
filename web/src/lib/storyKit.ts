/**
 * 限時動態 editor helpers with no drawing in them: 復原／重做 (a history of the look), 對齊 (snapping a dragged block to the
 * card's middle and margins) and 範本 (looks saved on this device, and a code to hand one to a teammate).
 */

// ---------------------------------------------------------------- 復原／重做

/** The looks before and after the one on the card (the photos are not in it: they stay as they are). */
export interface History<T> { past: T[]; cur: T; future: T[] }
export const HISTORY_MAX = 60
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
export const startHistory = <T>(cur: T): History<T> => ({ past: [], cur, future: [] })
/** Remember `live` as a step (nothing when it is what the history already holds). */
export function checkpoint<T>(h: History<T>, live: T): History<T> {
  if (same(h.cur, live)) return h
  return { past: [...h.past, h.cur].slice(-HISTORY_MAX), cur: live, future: [] }
}
/** One step back: `live` (not yet remembered) is kept first, so 重做 brings it back. */
export function undo<T>(h: History<T>, live: T): History<T> {
  const at = checkpoint(h, live)
  if (!at.past.length) return at
  return { past: at.past.slice(0, -1), cur: at.past[at.past.length - 1], future: [at.cur, ...at.future] }
}
export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h
  return { past: [...h.past, h.cur].slice(-HISTORY_MAX), cur: h.future[0], future: h.future.slice(1) }
}

// ---------------------------------------------------------------- 對齊

export interface Rect { x: number; y: number; w: number; h: number }
/** Where a moved box snaps: its left / centre / right to the lines in `xs`, its top / middle / bottom to `ys`. */
export function snapBox(b: Rect, xs: number[], ys: number[], within = 14): { dx: number; dy: number; lineX: number | null; lineY: number | null } {
  const best = (edges: number[], lines: number[]) => {
    let pick: { d: number; line: number } | null = null
    for (const e of edges) for (const l of lines) { const d = l - e; if (Math.abs(d) <= within && (!pick || Math.abs(d) < Math.abs(pick.d))) pick = { d, line: l } }
    return pick
  }
  const sx = best([b.x, b.x + b.w / 2, b.x + b.w], xs), sy = best([b.y, b.y + b.h / 2, b.y + b.h], ys)
  return { dx: sx?.d ?? 0, dy: sy?.d ?? 0, lineX: sx?.line ?? null, lineY: sy?.line ?? null }
}

// ---------------------------------------------------------------- 範本

/** A look saved on this device under a name (never the photos). */
export interface SavedLook<T> { id: string; name: string; at: string; style: T }
export const LOOKS_MAX = 20
export const LOOK_NAME_MAX = 20
const PREFIX = 'STORY1.'
function toB64(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fromB64(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}
/** A look as a code to paste into LINE (「STORY1.…」). */
export const lookCode = (style: unknown) => PREFIX + toB64(JSON.stringify(style))
/** The look in a pasted code (spaces and line breaks LINE added are ignored); null when it is not one. */
export function readLookCode(text: string): unknown | null {
  const t = text.replace(/\s+/g, '')
  const at = t.indexOf(PREFIX)
  if (at < 0) return null
  try { const v = JSON.parse(fromB64(t.slice(at + PREFIX.length))) as unknown; return v && typeof v === 'object' ? v : null } catch { return null }
}
/** Saved looks read back from storage, each cleaned by `read`. */
export function readLooks<T>(raw: unknown, read: (v: unknown) => T): Array<SavedLook<T>> {
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string')
    .slice(0, LOOKS_MAX)
    .map((x) => ({ id: String(x.id), name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, LOOK_NAME_MAX) : '未命名', at: typeof x.at === 'string' ? x.at : '', style: read(x.style) }))
}
