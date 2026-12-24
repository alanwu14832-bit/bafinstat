/**
 * How tall the box is that a long table scrolls in. All of the table when that takes only a little more than asked: a box that hides one
 * or two rows is worse than none. Otherwise down to the middle of a row, so it can be seen that the list goes on under the totals (cut
 * between two rows it read as the end of the list, with a sliver of the next one). undefined: no box.
 */
export function boxHeight(max: number, head: number, foot: number, rows: number[]): number | undefined {
  const all = rows.reduce((a, h) => a + h, head + foot)
  if (all <= max * 1.25) return undefined
  let used = head + foot, cut = used + (rows[0] ?? 0) / 2
  for (const h of rows) {
    if (used + h / 2 > max) break
    cut = used + h / 2
    used += h
  }
  return Math.round(cut)
}
