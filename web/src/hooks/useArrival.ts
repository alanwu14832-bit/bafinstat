import { useDataStore } from '../store/data'

/**
 * Whether there is anything to show yet (2026-12-22). A device that has never read this site's database (a first
 * visit, LINE's own browser, a private window) has nothing until the first answer, and the pages used to be drawn from
 * nothing meanwhile: 「找不到這場比賽」 on a shared game, 「沒有比賽」 on 比賽, the two built-in games on the 系隊's site.
 *  here     the database answered, this device has a copy from last time, or the site has no database
 *  waiting  the first answer is on its way
 *  failed   it did not come, and there is no copy
 */
export type Arrival = 'here' | 'waiting' | 'failed'

export function arrivalOf(cloud: { configured: boolean; status: string }, copyFrom: string | null): Arrival {
  if (!cloud.configured || copyFrom !== null || cloud.status === 'ready') return 'here'
  return cloud.status === 'error' ? 'failed' : 'waiting'
}

export const useArrival = (): Arrival => useDataStore((s) => arrivalOf(s.cloud, s.importedAt))

/** The same for this visit's own answer: a copy from last time may lack the game that was just played. */
export const useFreshArrival = (): Arrival => useDataStore((s) => arrivalOf(s.cloud, null))
