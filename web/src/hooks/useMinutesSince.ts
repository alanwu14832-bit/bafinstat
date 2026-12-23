import { useEffect, useState } from 'react'

const since = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 60_000)) : 0 }

/** Whole minutes since a moment, kept true while the page is open (and as soon as it is looked at again). */
export function useMinutesSince(iso: string): number {
  const [min, setMin] = useState(() => since(iso))
  useEffect(() => {
    const now = () => setMin(since(iso))
    now()
    const t = window.setInterval(now, 20_000)
    document.addEventListener('visibilitychange', now)
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', now) }
  }, [iso])
  return min
}

/** 「11 分鐘前」「2 小時前」「3 天前」 */
export const agoText = (min: number): string => (min < 60 ? `${min} 分鐘前` : min < 1440 ? `${Math.floor(min / 60)} 小時前` : `${Math.floor(min / 1440)} 天前`)
