/** 調色 for one photo: one-tap looks, then the five sliders. */
import { RotateCcw } from 'lucide-react'
import { ADJUST_LABEL, FILTERS, filterOf, isPlain, NO_ADJUST, type Adjust } from '../../../lib/storyAdjust'
import { Chip, Range } from './controls'

const pctOf = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`

export function AdjustControls({ value, onChange, name }: { value: Adjust; onChange: (a: Adjust) => void; name: string }) {
  const on = filterOf(value)
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={`${name}調色`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-muted">調色</span>
        {!isPlain(value) && <button type="button" onClick={() => onChange({ ...NO_ADJUST })} className="inline-flex items-center gap-1 text-[12px] text-ink-2 hover:text-ink cursor-pointer"><RotateCcw className="size-3" />原圖</button>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => <Chip key={f.id} on={on === f.id} onClick={() => onChange({ ...f.adj })} label={`${name}濾鏡：${f.label}`}>{f.label}</Chip>)}
      </div>
      {(Object.keys(ADJUST_LABEL) as Array<keyof Adjust>).map((k) => (
        <Range key={k} label={ADJUST_LABEL[k]} value={value[k]} min={k === 'fade' ? 0 : -1} max={1} step={0.01} format={pctOf} onChange={(v) => onChange({ ...value, [k]: v })} />
      ))}
    </div>
  )
}
