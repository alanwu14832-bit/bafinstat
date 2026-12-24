import { motion } from 'framer-motion'
import { Card, type CardProps } from '../ui/Card'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { useUiStore } from '../../store/ui'
import { FIELD_ZONES, ZONE_OF, type FieldZone } from '../../data/pregame'
import { FieldSlices } from './FieldSlices'

export interface SprayChartProps extends Omit<CardProps, 'children'> {
  /** counts by 落點 code (1–9 and the gap codes; index 0 unused) */
  counts: number[]
  /** the hits among them, by code: each slice then reads 安打／球數 */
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

/** 百分比 on / off for every 落點 chart (store/ui `sprayPct`, remembered on this device). */
export function PctSwitch() {
  const on = useUiStore((s) => s.sprayPct)
  const set = useUiStore((s) => s.setSprayPct)
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)}
      className="tap-44 inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink cursor-pointer rounded-full">
      <span aria-hidden className={cx('relative inline-block w-7 h-4 rounded-full transition-colors', on ? 'bg-accent' : 'bg-muted/45')}>
        <span className={cx('absolute top-0.5 left-0.5 size-3 rounded-full bg-surface shadow-[var(--shadow-card)] transition-transform', on && 'translate-x-3')} />
      </span>
      百分比
    </button>
  )
}

/**
 * 落點: the site's one field (FieldSlices). With the hits given, a slice reads 安打／球數 and is painted by its hits (2026-12-24: the
 * two figures in one place took the place of the 全部／安打／出局 switch); 百分比 writes each slice's share of the balls instead.
 */
export function SprayChart({ counts, secondary, unit = '球', emptyText = '還沒有場內球資料', action, ...card }: SprayChartProps) {
  const reduced = usePrefersReducedMotion()
  const pct = useUiStore((s) => s.sprayPct)
  const zones = zonesOf(counts), hits = secondary ? zonesOf(secondary) : undefined
  const total = FIELD_ZONES.reduce((a, z) => a + zones[z], 0)
  return (
    <Card {...card} action={action} className={cx('h-full', card.className)} bodyClassName="flex flex-col justify-center">
      <motion.div initial={reduced ? false : { opacity: 0.01 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">
        <div className="w-full max-w-[560px] mx-auto"><FieldSlices zones={zones} hits={hits} label={typeof card.title === 'string' ? card.title : '落點分佈'} unit={unit} pct={pct} /></div>
        <div className="flex items-center justify-between flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2 mt-3">
          <span className="flex items-center gap-4"><span>{total === 0 ? emptyText : `${total} ${unit}`}</span>{total > 0 && <PctSwitch />}</span>
          {total > 0 && <span>{pct ? '占全部球數' : hits ? '安打／球數，顏色越濃安打越多' : '顏色越濃越多'}</span>}
        </div>
      </motion.div>
    </Card>
  )
}
