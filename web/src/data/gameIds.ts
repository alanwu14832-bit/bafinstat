/** G+YYYYMMDD-NN, NN = next free sequence for that date. */
export function nextGameId(date: string, existing: string[]): string {
  const prefix = `G${date.replace(/-/g, '')}-`
  let n = 1
  while (existing.includes(`${prefix}${String(n).padStart(2, '0')}`)) n++
  return `${prefix}${String(n).padStart(2, '0')}`
}
