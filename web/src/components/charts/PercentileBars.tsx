import type { ReactNode } from 'react'
import { Card } from '../ui/Card'
import { StatHint } from '../ui/StatHint'
import { pctTitle, type PctRow } from '../../data/playerMetrics'
import { prInk, prMix } from '../../lib/fmt'
import { cx } from '../../lib/format'

export interface PercentileCardProps {
  title: ReactNode
  rows: PctRow[]
  /** who the player is compared with (subtitle) */
  poolNote: ReactNode
  /** e.g. 「存成圖片」 */
  action?: ReactNode
  /** e.g. the 長條｜雷達 switch */
  toggle?: ReactNode
}

/** 「較差 [blue, grey, red] 較佳」: what the bars' colours say. */
function Legend() {
  return (
    <p className="m-0 shrink-0 flex items-center gap-2 text-[14px] text-ink-2">
      <span>較差</span><span aria-hidden className="w-16 h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${prMix(0)}, ${prMix(50)}, ${prMix(100)})` }} /><span>較佳</span>
    </p>
  )
}

// a small sample's circle is paler, with its figure in full ink
const SMALL_FILL = 'color-mix(in srgb, var(--pr-mid) 55%, var(--surface))'

/** One bar: Chinese name (its code under it; beside it where the card has room), a track filled from 0 to the PR with the PR in a circle
 *  at its end, the value. The rows share the height the card has: beside 落點 it is as tall as that. */
function Bar({ r }: { r: PctRow }) {
  const pr = r.pr
  const fill = r.small || pr === null ? 'var(--pr-mid)' : prMix(pr)
  const at = pr === null ? 0 : Math.max(0, Math.min(100, pr))
  return (
    <li className="grid grid-cols-[84px_minmax(0,1fr)_52px] @sm:grid-cols-[136px_minmax(0,1fr)_84px] items-center gap-2 h-9 @sm:h-auto @sm:min-h-7 @sm:flex-1 @2xl:min-h-8" data-testid="pct-row">
      <span className="min-w-0 leading-[14px] @sm:flex @sm:items-baseline @sm:gap-1.5">
        <span className="block text-[12px] text-ink truncate">{r.label !== r.name ? r.name : <StatHint label={r.label}>{r.name}</StatHint>}</span>
        {r.label !== r.name
          ? <span className="block text-[11px] text-muted truncate figure"><StatHint label={r.label}>{r.label}</StatHint></span>
          : null}
      </span>
      <span className="relative h-6 flex items-center">
        <span aria-hidden className="absolute inset-x-0 h-1.5 rounded-full bg-surface-3" />
        {pr !== null && (
          <>
            <span aria-hidden className={cx('absolute left-0 h-1.5 rounded-full', r.small && 'opacity-60')} style={{ width: `${at}%`, background: fill }} />
            <span className="absolute -translate-x-1/2" style={{ left: `clamp(12px, ${at}%, calc(100% - 12px))` }}>
              <StatHint hint={{ title: `${r.name} PR ${pr}`, text: pctTitle(r) }} className="no-underline!">
                <span title={pctTitle(r)} aria-label={`PR ${pr}，${pctTitle(r)}`}
                  className="grid place-items-center size-6 rounded-full text-[11px] font-bold figure tnum shadow-[var(--shadow-sm)]"
                  style={{ background: r.small ? SMALL_FILL : fill, color: r.small ? 'var(--ink)' : prInk(pr) }}>{pr}</span>
              </StatHint>
            </span>
          </>
        )}
      </span>
      <span className="text-right leading-[14px] min-w-0 @sm:flex @sm:flex-row-reverse @sm:items-baseline @sm:gap-1.5">
        <span className={cx('block text-[13px] tnum', r.small ? 'text-muted' : 'text-ink font-medium')}>{r.display.replace(/^-(?=[\d.])/, '−')}</span>
        {r.small && <span className="block text-[10px] text-muted whitespace-nowrap">樣本少</span>}
      </span>
    </li>
  )
}

/** 隊內百分位 as Baseball Savant-style bars, grouped (打擊結果、選球與揮棒…). Plain HTML/CSS, fits 360px. */
export function PercentileCard({ title, rows, poolNote, action, toggle }: PercentileCardProps) {
  const groups = [...new Set(rows.map((r) => r.group))]
  return (
    <Card title={title} subtitle={poolNote} action={(toggle || action) && <>{toggle}{action}</>} bodyClassName="@container flex flex-col gap-2.5">
      {groups.map((g, i) => {
        const own = rows.filter((r) => r.group === g)
        return (
          <section key={g} aria-label={g} className="flex flex-col" style={{ flexGrow: own.length }}>
            <div className="flex items-center justify-between gap-3"><h4 className="text-[14px] font-semibold text-ink-2">{g}</h4>{i === 0 && <Legend />}</div>
            <ul className="flex-1 flex flex-col">{own.map((r) => <Bar key={r.key} r={r} />)}</ul>
          </section>
        )
      })}
    </Card>
  )
}
