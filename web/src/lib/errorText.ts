/**
 * What went wrong, in the reader's words: a request that never got out is 「沒有網路」, whatever each browser calls it
 * (Chrome 「Failed to fetch」, Safari 「Load failed」, Firefox 「NetworkError…」), and so is one that got no answer in time
 * (AbortError, 「signal timed out」: data/supabase's limits); anything else as it came.
 */
export const NO_NETWORK = '沒有網路'
const LOST = /Failed to fetch|Load failed|NetworkError|Network request failed|fetch failed|network connection was lost|appears to be offline|hostname could not be found|AbortError|\btimed out\b/i
export const isOffline = (e: unknown): boolean => LOST.test(e instanceof Error ? e.message : String(e))
export const errorText = (e: unknown): string => (isOffline(e) ? NO_NETWORK : e instanceof Error ? e.message : String(e))
