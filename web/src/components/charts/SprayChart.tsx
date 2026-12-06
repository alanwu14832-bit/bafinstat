import { useState } from 'react'
import { motion } from 'framer-motion'
import { Card, type CardProps } from '../ui/Card'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { useUiStore } from '../../store/ui'
import { FIELD_ZONES, ZONE_OF, type FieldZone } from '../../data/pregame'
import { FieldSlices, STEPS } from './FieldSlices'

export interface SprayChartProps extends Omit<CardProps, 'children'> {
  /** counts by 落點 code (1–9 and the gap codes; index 0 unused) */
  counts: number[]
  /** the hits among them, by code: the card then offers 全部／安打／出局 */
  secondary?: number[]
  unit?: string
  emptyText?: string
}

/** 落點 codes summed into the field's slices (gaps go to their side, the catcher with the pitcher: data/pregame ZONE_OF) */
export function zonesOf(counts: number[]): Record<FieldZone, number> {
  const z = Object.fromEntries(FIELD_ZONES.map((k) => [k, 0])) as Record<FieldZone, number>
  counts.forEach((n, code) => { const k = ZONE_OF[code]; if (k && n) z[k] += n })
  return z
}

export const Seg = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; text: string }>; onChange: (v: T) => void }) => (
  <div role="group" aria-label={label} className="inline-flex rounded-full bg-surface-2 p-0.5">
    {options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cx('tap-44 h-8 px-3 rounded-full text-[13px] cursor-pointer whitespace-nowrap', value === o.value ? 'bg-surface text-ink font-semibold shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>{o.text}</button>)}
  </div>
)

type Kind = 'all' | 'hit' | 'out'

/** 百分比 on / off for every 落點 chart (store/ui `sprayPct`, remembered on this device). */
export function PctSwitch() {
  const on = useUiStore((s) => s.sprayPct)
  const set = useUiStore((s) => s.setSprayPct)
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)}
      className="tap-44 inline-flex items-center gap-1.5 text-[12px] text-ink-2 hover:text-ink cursor-pointer rounded-full">
      <span aria-hidden className={cx('relative inline-block w-7 h-4 rounded-full transition-colors', on ? 'bg-accent' : 'bg-muted/45')}>
        <span className={cx('absolute top-0.5 left-0.5 size-3 rounded-full bg-surface shadow-[var(--shadow-card)] transition-transform', on && 'translate-x-3')} />
      </span>
      百分比
    </button>
  )
}

/**
 * 落點分佈: the same field as 賽前近況 and 守備's 球場 (2026-12-02, the user's ask: every 落點 chart in one look) — five outfield
 * slices, four infield and the mound, coloured by how many balls went there, one figure a slice; with the hits given the card
 * switches between 全部／安打／出局.
 */
export function SprayChart({ counts, secondary, unit = '球', emptyText = '還沒有場內球資料', action, ...card }: SprayChartProps) {
  const reduced = usePrefersReducedMotion()
  const pct = useUiStore((s) => s.sprayPct)
  const [kind, setKind] = useState<Kind>('all')
  const all = zonesOf(counts)
  const hits = secondary ? zonesOf(secondary) : undefined
  const k: Kind = hits ? kind : 'all'
  const shown = k === 'all' || !hits ? all : k === 'hit' ? hits : (Object.fromEntries(FIELD_ZONES.map((z) => [z, Math.max(0, all[z] - hits[z])])) as Record<FieldZone, number>)
  const total = FIELD_ZONES.reduce((a, z) => a + shown[z], 0)
  const word = k === 'hit' ? '安打' : k === 'out' ? '出局' : ''
  const toggle = hits ? <Seg label="哪些球" value={kind} onChange={setKind} options={[{ value: 'all', text: '全部' }, { value: 'hit', text: '安打' }, { value: 'out', text: '出局' }]} /> : null
  return (
    <Card {...card} action={toggle || action ? <div className="flex gap-2 flex-wrap justify-end">{toggle}{action}</div> : undefined} className={cx('h-full', card.className)} bodyClassName="flex flex-col justify-center">
      <motion.div initial={reduced ? false : { opacity: 0.01 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">
        <div className="w-full max-w-[420px] mx-auto"><FieldSlices zones={shown} label={`${typeof card.title === 'string' ? card.title : '落點分佈'}${word ? `（${word}）` : ''}`} unit={unit} pct={pct} /></div>
        <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted mt-3">
          <span className="flex items-center gap-3"><span>{total === 0 ? emptyText : `${word ? `${word} ` : ''}${total} ${unit}`}</span>{total > 0 && <PctSwitch />}</span>
          <span className="flex items-center gap-1" aria-hidden>
            少 {STEPS.map((s) => <span key={s} className="inline-block size-2.5 rounded-[2px]" style={{ background: `var(${s})` }} />)} 多
          </span>
        </div>
      </motion.div>
    </Card>
  )
}
