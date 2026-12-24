import type { MouseEvent } from 'react'
import { ChevronDown } from 'lucide-react'

const STOPS = 'a[href], button:not([disabled])'

/** 還有 N 人: the last row of a list that shows its first ones, as tall as they are; a press shows them all. It is gone then, and the
 *  keyboard goes on from the first of the new rows (they stand where it stood). */
export function MoreRows({ n, unit, onClick }: { n: number; unit: string; onClick: () => void }) {
  const press = (e: MouseEvent<HTMLButtonElement>) => {
    const me = e.currentTarget, place = [...document.querySelectorAll(STOPS)].indexOf(me)
    onClick()
    requestAnimationFrame(() => { if (!me.isConnected) document.querySelectorAll<HTMLElement>(STOPS)[place]?.focus({ preventScroll: true }) })
  }
  return (
    <button type="button" onClick={press} className="w-full h-[42px] p-0 flex items-center gap-1 bg-transparent border-t border-border-strong text-left text-[14px] text-ink-2 cursor-pointer hover:text-ink">
      <span>還有 <span className="figure">{n}</span> {unit}</span><ChevronDown aria-hidden className="size-4" />
    </button>
  )
}
