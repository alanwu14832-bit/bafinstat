import { useMemo, useState } from 'react'
import { SprayChart } from './SprayChart'
import { cx } from '../../lib/format'
import { sprayCounts } from '../../data/stats'
import { isPA, type BattingPA } from '../../data/types'

type Kind = 'all' | 'hit' | 'out'
type Hand = 'all' | 'L' | 'R'

const Seg = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; text: string }>; onChange: (v: T) => void }) => (
  <div role="group" aria-label={label} className="inline-flex rounded-full bg-surface-2 p-0.5">
    {options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cx('tap-44 h-8 px-3 rounded-full text-[13px] cursor-pointer whitespace-nowrap', value === o.value ? 'bg-surface text-ink font-semibold shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>{o.text}</button>)}
  </div>
)

/** 擊球落點 with 全部／安打／出局 and 都看／左投／右投 (數據呈現改版 C): the same field chart on the chosen balls in play. */
export function SprayFilterCard({ rows, title = '落點分佈', className }: { rows: BattingPA[]; title?: string; className?: string }) {
  const [kind, setKind] = useState<Kind>('all')
  const [hand, setHand] = useState<Hand>('all')
  const counts = useMemo(() => {
    const pick = rows.filter((p) => isPA(p) && (hand === 'all' || p.oppHand === hand))
    const c = sprayCounts(pick)
    if (kind === 'hit') return { all: c.hits, hits: c.hits }
    if (kind === 'out') return { all: c.all.map((n, i) => Math.max(0, (n ?? 0) - (c.hits[i] ?? 0))), hits: [] as number[] }
    return c
  }, [rows, kind, hand])
  return (
    <SprayChart className={className} title={title} subtitle="場內球落點；上面的切換只看安打或出局、只看對左投或右投的球（沒記投手慣用手的打席，選左投或右投時不列入）"
      action={<div className="flex gap-2 flex-wrap"><Seg label="哪些球" value={kind} onChange={setKind} options={[{ value: 'all', text: '全部' }, { value: 'hit', text: '安打' }, { value: 'out', text: '出局' }]} /><Seg label="對哪種投手" value={hand} onChange={setHand} options={[{ value: 'all', text: '都看' }, { value: 'L', text: '左投' }, { value: 'R', text: '右投' }]} /></div>}
      counts={counts.all} secondary={kind === 'all' ? counts.hits : undefined} />
  )
}
