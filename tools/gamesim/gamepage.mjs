// What an open game page shows, read off the screen for the scripted games: the Box Score tables (its 攻守成績 tab) and the
// line score off the board (2026-12-24: the board's rows are its own plates, not a <table>).
/** a table whose heads include `header`: its heads and its rows */
export async function tableRows(p, scope, header) {
  const t = scope.locator('table', { has: p.locator('th', { hasText: new RegExp(`^${header}$`) }) }).first()
  const heads = (await t.locator('thead th').allTextContents()).map((x) => x.trim()), rows = []
  for (const tr of await t.locator('tbody tr').all()) rows.push((await tr.locator('td').allTextContents()).map((x) => x.trim()))
  return { heads, rows }
}
/** 「隊名\t1局\t2局…\tR\tH\tE」 a line, the visitors first; an inning not reached is empty */
export async function lineScore(scope) {
  const board = scope.getByRole('table', { name: '逐局比分' }), out = []
  for (const row of (await board.getByRole('row').all()).slice(1)) {
    const name = (await row.getByRole('rowheader').locator('.sr-only').textContent()).trim()   // (not the letter on the opponent's mark)
    out.push([name, ...(await row.getByRole('cell').allTextContents()).map((x) => x.trim().replace('還沒打', ''))].join('\t'))
  }
  return out.join('\n')
}
export async function boxScore(p, scope) {
  const lineText = await lineScore(scope)
  await scope.getByRole('tab', { name: /^攻守成績/ }).click(); await p.waitForTimeout(400)
  return { bat: await tableRows(p, scope, '打者'), pit: await tableRows(p, scope, '投手'), lineText }
}
