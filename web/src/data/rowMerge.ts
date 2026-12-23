/**
 * Three-way merging of a game's rows: `base` = how both sides started, `ours`, `theirs`. Field by field, what the other
 * side changed and ours did not is taken in; what both changed stays ours. Used while a game is being recorded
 * (record/outsideEdits) and when 修改資料 is saved over a game that went on meanwhile (data/editMerge).
 */

/** A value as it means: undefined, null, false, '', an empty list or a list of nothing are all "not filled"; objects key-sorted. */
export function canon(v: unknown): string {
  const norm = (x: unknown): unknown => {
    if (x === undefined || x === null || x === '' || x === false) return null
    if (Array.isArray(x)) { const a = x.map(norm); return a.every((y) => y === null) ? null : a }
    if (typeof x === 'object') { const o: Record<string, unknown> = {}; for (const k of Object.keys(x as object).sort()) { const y = norm((x as Record<string, unknown>)[k]); if (y !== null) o[k] = y } return Object.keys(o).length ? o : null }
    return x
  }
  return JSON.stringify(norm(v))
}
export const same = (a: unknown, b: unknown) => canon(a) === canon(b)

/** One row merged: each field the other side changed (theirs ≠ base) and ours did not (ours = base) comes from theirs. null: nothing to take. */
export function mergeRow<T extends object>(ours: T, base: T, theirs: T, skip?: Set<string>): T | null {
  let out: T | null = null
  for (const k of new Set([...Object.keys(base), ...Object.keys(theirs)])) {
    if (skip?.has(k)) continue
    const b = (base as Record<string, unknown>)[k], c = (theirs as Record<string, unknown>)[k], o = (ours as Record<string, unknown>)[k]
    if (same(c, b) || !same(o, b) || same(o, c)) continue
    out ??= { ...ours }
    if (c === undefined || c === null) delete (out as Record<string, unknown>)[k]
    else (out as Record<string, unknown>)[k] = c
  }
  return out
}

const at = (r: object, k: string) => (r as Record<string, unknown>)[k]
export const samePA = (a: object, b: object) => ['inning', 'order', 'oppOrder'].every((k) => same(at(a, k), at(b, k)))
/** what happened in a plate appearance, without its place in the batting order (that moves along when one is put in) */
const playOf = (r: object) => canon(['inning', 'batter', 'pitcher', 'oppBatter', 'pitches', 'result', 'loc'].map((k) => at(r, k)))
/** How many of two lists go together, in order (their longest common subsequence). */
export function inOrder(a: string[], b: string[]): number {
  let best = new Array<number>(b.length + 1).fill(0)
  for (const x of a) { const last = best; best = [0]; b.forEach((y, k) => best.push(x === y ? last[k] + 1 : Math.max(last[k + 1], best[k]))) }
  return best[b.length]
}
/** Is row i the same plate appearance in both lists? Not once one was put in, taken out or moved: then some shift fits
 *  the plays better than row by row does. */
export function inStep(base: object[], other: object[]): boolean {
  if (base.length !== other.length && base.some((b, i) => i < other.length && !samePA(b, other[i]))) return false
  const a = base.map(playOf), b = other.map(playOf)
  return inOrder(a, b) <= a.filter((x, k) => x === b[k]).length
}

/** Where each row of `was` stands in `other` (−1: taken out). Rows are matched by what happened in them (then by place in
 *  the batting order, then whole); rows left between two matches pair up in order when there are as many on both sides.
 *  null: it cannot be told which is which. */
function align(was: object[], other: object[]): number[] | null {
  const key = (r: object) => ({ play: playOf(r), all: canon(r) })
  const a = was.map(key), b = other.map(key)
  const worth = (i: number, j: number) => (a[i].play !== b[j].play ? 0 : 1000 + (samePA(was[i], other[j]) ? 1 : 0) + (a[i].all === b[j].all ? 1 : 0))
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) { const w = worth(i, j); best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], w ? w + best[i + 1][j + 1] : 0) }
  const out = new Array<number>(a.length).fill(-1)
  let i = 0, j = 0, gapI = 0, gapJ = 0
  const close = (toI: number, toJ: number): boolean => {
    const rows = toI - gapI, others = toJ - gapJ
    if (rows && others && rows !== others) return false
    if (rows && others) for (let k = 0; k < rows; k++) out[gapI + k] = gapJ + k
    return true
  }
  while (i < a.length && j < b.length) {
    const w = worth(i, j)
    if (w && best[i][j] === w + best[i + 1][j + 1]) {
      if (!close(i, j)) return null
      out[i] = j; i++; j++; gapI = i; gapJ = j
    } else if (best[i][j] === best[i + 1][j]) i++
    else j++
  }
  return close(a.length, b.length) ? out : null
}

/**
 * Two copies of one list of plate appearances put together: every field changed on one side only, the rows either side
 * put in where it put them, the rows either side took out (when the other had not worked on them). null when they do not
 * fit: rows put in at the same place on both sides, a row taken out here and changed there, or rows put in on both with
 * the batting order moved along on one (the other's rows would carry the old numbers).
 */
export function mergeRows3<T extends object>(mine: T[], was: T[], there: T[]): { rows: T[]; added: number; taken: number } | null {
  const alike = (rows: T[]) => rows.length === was.length && rows.every((r, i) => same(r, was[i]))
  if (alike(there)) return { rows: mine, added: 0, taken: 0 }
  const m = align(was, mine), t = align(was, there)
  if (!m || !t) return null
  const uneven = (list: T[], to: number[]) => list.length !== was.length || to.some((x) => x < 0)
  const shifted = (list: T[], to: number[]) => was.some((r, i) => to[i] >= 0 && !samePA(r, list[to[i]]))
  if (uneven(mine, m) && uneven(there, t) && (shifted(mine, m) || shifted(there, t))) return null
  const putIn = (rows: T[], to: number[], g: number) => {
    const from = Math.max(-1, ...to.slice(0, g)) + 1, next = to.slice(g).find((x) => x >= 0) ?? rows.length
    return rows.slice(from, next)
  }
  const rows: T[] = []
  let added = 0, taken = 0
  for (let g = 0; g <= was.length; g++) {
    // (a gap is looked at once: where the row before it was taken out on that side, its rows were counted at the last one)
    const ours = g && m[g - 1] < 0 ? [] : putIn(mine, m, g), theirs = g && t[g - 1] < 0 ? [] : putIn(there, t, g)
    if (ours.length && theirs.length) { if (!same(ours, theirs)) return null; rows.push(...ours) } else rows.push(...ours, ...theirs)
    added += ours.length ? 0 : theirs.length
    if (g === was.length) break
    if (m[g] < 0 || t[g] < 0) {
      const kept = m[g] < 0 ? (t[g] < 0 ? null : there[t[g]]) : mine[m[g]]
      if (kept && !same(kept, was[g])) return null
      if (kept && t[g] < 0) taken++
      continue
    }
    const both = mergeRow(mine[m[g]], was[g], there[t[g]])
    if (both) taken++
    rows.push(both ?? mine[m[g]])
  }
  return { rows, added, taken }
}
