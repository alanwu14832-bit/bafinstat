import { useState, type SyntheticEvent } from 'react'

/**
 * 滑到圖上的哪一塊，標題旁就是哪一塊 (2026-12-25; the browser's white box came late and covered the figures): a part of a chart carries what it
 * says in `data-say`, and the card (or the section) writes it beside its title while the pointer or the keyboard is on it. Its place is
 * kept free there, so nothing moves. (A screen reader has the part's own label.)
 */
export function useSaid(): [string, Record<'onPointerOver' | 'onPointerLeave' | 'onFocus' | 'onBlur', (e: SyntheticEvent) => void>] {
  const [said, setSaid] = useState('')
  const say = (e: SyntheticEvent) => setSaid((e.target as Element).closest?.('[data-say]')?.getAttribute('data-say') ?? '')
  const quiet = () => setSaid('')
  return [said, { onPointerOver: say, onPointerLeave: quiet, onFocus: say, onBlur: quiet }]
}
