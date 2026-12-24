import { useEffect, useRef, useState } from 'react'
import { Search, Users, X } from 'lucide-react'
import { Button } from './Button'
import { Input } from './Input'
import { Sheet } from './Sheet'
import { PlayerChips } from './PlayerSelect'
import type { Player } from '../../data/types'

export interface ComparePickerProps {
  /** who can be picked, in the site's player order (only those with numbers on this tab) */
  names: string[]
  selected: string[]
  /** the player the page is about (never in the list) */
  main: string
  onChange: (names: string[]) => void
  /** 完成, once the sheet is off the page: the page goes to the comparison, which is further down than the screen */
  onDone?: () => void
  max?: number
  /** for the search by jersey number */
  roster?: Player[]
}

/** Runs `run` when the sheet's content is taken off the page (its closing animation over, the page free to scroll again). */
function OnGone({ run }: { run: () => void }) {
  const latest = useRef(run)
  useEffect(() => { latest.current = run })
  useEffect(() => () => latest.current(), [])
  return null
}

/** 「比較」: up to 8 teammates next to the main player. A button, the chosen names as chips with ✕, and a sheet to pick. */
export function ComparePicker({ names, selected, main, onChange, onDone, max = 8, roster = [] }: ComparePickerProps) {
  const [open, setOpen] = useState(false)
  // the picks made in the sheet, handed to the page when it closes (any way): each used to go through the address and back at
  // once, a few tenths of a second on a phone, and a second quick tap built on the list without the first (2026-12-22)
  const [picked, setPicked] = useState(selected)
  const close = () => { setOpen(false); if (picked.join('\u0000') !== selected.join('\u0000')) onChange(picked) }
  const [q, setQ] = useState('')
  const finished = useRef(false)
  const gone = () => { if (finished.current) { finished.current = false; requestAnimationFrame(() => onDone?.()) } }
  const number = new Map(roster.map((p) => [p.name, p.number ?? '']))
  const pickable = names.filter((n) => n !== main)
  const shown = q.trim() ? pickable.filter((n) => n.includes(q.trim()) || (number.get(n) ?? '').includes(q.trim())) : pickable
  const full = picked.length >= max
  const toggle = (n: string) => setPicked((was) => (was.includes(n) ? was.filter((x) => x !== n) : was.length >= max ? was : [...was, n]))
  return (
    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
      <Button size="sm" variant="outline" icon={<Users />} onClick={() => { setPicked(selected); setOpen(true) }} aria-haspopup="dialog">{selected.length ? `比較・${selected.length} 人` : '比較'}</Button>
      {selected.map((n) => (
        <span key={n} className="inline-flex items-center h-9 pointer-fine:h-8 pl-3 pr-0 rounded-full bg-surface-2 text-[13px] text-ink">
          {n}
          <button type="button" aria-label={`移除 ${n}`} onClick={() => onChange(selected.filter((x) => x !== n))}
            className="tap-44 ml-0.5 grid place-items-center size-9 pointer-fine:size-7 pointer-fine:mr-1 rounded-full text-muted hover:text-ink hover:bg-surface-3 cursor-pointer"><X className="size-3.5" /></button>
        </span>
      ))}
      {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => onChange([])}>清除比較</Button>}
      <Sheet open={open} onClose={close} ariaLabel="選擇比較的球員" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-lg max-h-[88vh]">
        <div className="p-5 flex flex-col gap-3">
          <OnGone run={gone} />
          <div>
            <div className="text-[16px] font-semibold text-ink">選擇比較的球員</div>
            <p className="text-[13px] text-ink-2 mt-1">最多再選 {max} 位（連同 {main} 共 {max + 1} 位）；用目前的篩選範圍比較</p>
          </div>
          <Input icon={<Search />} size="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋姓名或背號" aria-label="搜尋比較的球員" />
          {full && <p className="text-[12px] text-warning-text">已選 {max} 位</p>}
          <div className="max-h-[46vh] overflow-y-auto">
            <PlayerChips names={shown} selected={picked} onToggle={toggle} disabled={full ? new Set(shown) : undefined} empty={q ? '沒有符合的球員' : '這個分頁沒有其他有數據的球員'} />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setPicked([])} disabled={!picked.length}>清除</Button>
            <Button size="sm" variant="primary" onClick={() => { finished.current = true; close() }}>完成</Button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
