import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A saved version (網站版本, dist/v/<id>/) made before 2026-12-23 takes every service worker of the address off when it is
 * opened: the one that keeps the site for a recorder's device (offline/worker.js) went with it, and that iPad did not open
 * at a field any more. The call is taken out of those copies; a saved version has no worker of its own to remove.
 * Returns how many were changed.
 */
export function leaveWorkers(dir) {
  let changed = 0
  for (const id of readdirSync(dir)) {
    const assets = join(dir, id, 'assets')
    if (!existsSync(assets)) continue
    for (const f of readdirSync(assets).filter((x) => /^index-.*\.js$/.test(x))) {
      const code = readFileSync(join(assets, f), 'utf8'), calm = code.replaceAll('.unregister()', '.scope')
      if (calm === code) continue
      writeFileSync(join(assets, f), calm)
      changed++
    }
  }
  return changed
}
