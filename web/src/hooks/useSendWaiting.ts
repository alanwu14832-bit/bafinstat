import { useEffect } from 'react'
import { useDataStore } from '../store/data'
import { useWaiting } from '../record/waitingList'

const EVERY = 30_000

/** Games finished without a network (record/waitingList) go by themselves once there is one: when the page opens, when the
 *  connection comes back, when the page is looked at again, and every half minute. So does what is left of one that went. */
export function useSendWaiting(): void {
  const ready = useDataStore((s) => s.cloud.configured && !!s.cloud.user && s.cloud.isEditor && s.cloud.status !== 'loading')
  const { games, left } = useWaiting()
  const on = ready && (left || games.some((w) => !w.asks))
  useEffect(() => {
    if (!on) return
    const send = (all: boolean) => { if (document.visibilityState === 'visible') void import('../record/sendWaiting').then((m) => m.sendWaiting(all), () => undefined) }
    const go = () => send(false)
    send(true)
    const t = window.setInterval(go, EVERY)
    window.addEventListener('online', go); document.addEventListener('visibilitychange', go)
    return () => { window.clearInterval(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', go) }
  }, [on])
}
