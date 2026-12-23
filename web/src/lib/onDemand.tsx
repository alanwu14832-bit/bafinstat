import { useEffect, useReducer, useState, type ComponentType, type ReactNode } from 'react'

/** What stands in a part's place until its file is here: `failed` once the download did not work, `again` asks once more. */
export interface PartWait { failed: boolean; again: () => void }

/**
 * A part of a page with a file of its own, for what most readers opening the page do not use (the charts' library,
 * 修改資料, the 限動 desk): asked for when the part is first drawn, or before (`ahead`); once it is here it is drawn at
 * once. Unlike React.lazy, a download that fails (no signal at the field) leaves the rest of the page standing: the
 * page's error boundary used to take the whole page away for one chart (2026-12-23).
 */
export function onDemand<P extends object>(load: () => Promise<ComponentType<P>>) {
  let part: ComponentType<P> | null = null
  let coming: Promise<void> | null = null
  const waiting = new Set<() => void>()   // (every place the part is waited for: one 再試一次 serves them all)
  const ahead = (): Promise<void> => (coming ??= load().then((c) => { part = c; for (const draw of waiting) draw() }, (e: unknown) => { coming = null; throw e }))
  function OnDemand({ props, wait }: { props: P; wait: (w: PartWait) => ReactNode }) {
    const [failed, setFailed] = useState(false)
    const [tries, setTries] = useState(0)
    const [, redraw] = useReducer((n: number) => n + 1, 0)
    const here = part !== null
    useEffect(() => {
      if (here) return
      let on = true
      waiting.add(redraw)
      ahead().then(() => { if (on) redraw() }, () => { if (on) setFailed(true) })
      return () => { on = false; waiting.delete(redraw) }
    }, [here, tries])
    const Part = part
    if (Part) return <Part {...props} />
    return <>{wait({ failed, again: () => { setFailed(false); setTries((n) => n + 1) } })}</>
  }
  return Object.assign(OnDemand, { ahead })
}
