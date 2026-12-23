import { useEffect } from 'react'

/**
 * Keep the screen on while a game is being recorded (2026-12-22): an iPad set to lock after two minutes went dark
 * between pitches. The browser lets go of it whenever the page is hidden, so it is asked for again when the page comes
 * back, and at the next tap where the browser wants one first. Where it is not supported, or the battery is low,
 * nothing happens. The browser is also asked once to keep this site's storage, where plays not synced yet wait.
 */
export function useKeepAwake(on: boolean) {
  useEffect(() => {
    if (!on) return
    void navigator.storage?.persist?.().catch(() => undefined)
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, asking = false, over = false
    const ask = async () => {
      if (over || asking || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      asking = true
      try { lock = await navigator.wakeLock.request('screen'); if (over) void lock.release().catch(() => undefined) } catch { /* not now: the next tap asks again */ }
      asking = false
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    document.addEventListener('pointerdown', ask, { passive: true })
    return () => {
      over = true
      document.removeEventListener('visibilitychange', ask)
      document.removeEventListener('pointerdown', ask)
      void lock?.release().catch(() => undefined)
    }
  }, [on])
}
