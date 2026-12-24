import { useEffect, useRef } from 'react'
import { SIDE_WORD, type FieldSide, type OppBatterScout, type PregameReport } from '../../data/pregame'
import { spoken } from '../../data/gameText'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { monthDay } from '../../lib/dates'
import { cx } from '../../lib/format'
import { FieldSlices } from '../charts/FieldSlices'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

/** Figures side by side, each over its name; `lead`: the one of them that says it, the others quieter. */
const Figures = ({ of }: { of: Array<{ v: string; label: string; quiet?: boolean }> }) => (
  <dl className="m-0 flex gap-x-5 @sm/spot:gap-x-7">
    {of.map((x) => <div key={x.label} className="flex flex-col-reverse justify-end"><dt className="text-[14px] leading-[1.5] text-ink-2 whitespace-nowrap">{x.label}</dt><dd className={cx('figure m-0 font-bold text-[28px] leading-[1.15]', x.quiet && 'text-ink-2')}>{x.v}</dd></div>)}
  </dl>
)

/** Every plate appearance against us, a line a game; a hit in ink. */
const Pas = ({ b, name }: { b: OppBatterScout; name: string }) => (
  <ul aria-label={`${name}的每個打席`} className="m-0 p-0 list-none">
    {[...new Set(b.pas.map((p) => p.gameId))].map((gid) => {
      const pas = b.pas.filter((p) => p.gameId === gid)
      return (
        <li key={gid} className="flex gap-x-4 border-t border-border-strong py-2 text-[14px] leading-6 text-ink-2">
          <span className="figure w-10 shrink-0 font-semibold">{monthDay(pas[0].date)}</span>
          <span className="flex flex-wrap gap-x-4">{pas.map((p, i) => <span key={i} className={cx('whitespace-nowrap', p.hit && 'font-semibold text-ink')}>{p.where ? `${p.where}・` : ''}{p.result}</span>)}</span>
        </li>
      )
    })}
  </ul>
)

/**
 * 守備參考 (2026-12-24): where their balls go, in greys as everything of the other side — the whole lineup's with the share of each
 * side, or the batter's picked in 對方打線 with his numbers and every plate appearance. Where the field is out of sight when he is
 * picked (a phone), it comes into view.
 */
export function OppFieldCard({ report, pick, onPick, className }: { report: PregameReport; pick: string | null; onPick: (name: string | null) => void; className?: string }) {
  const b = pick ? report.oppBatters.find((x) => x.name === pick) : undefined, name = b ? spoken(b.name) : '整條打線'
  const f = b ? b.field : report.oppField, most = Math.max(f.sides.L, f.sides.C, f.sides.R)
  const field = useRef<HTMLDivElement>(null), reduced = usePrefersReducedMotion()
  useEffect(() => {
    const el = field.current
    if (!pick || !el) return
    const r = el.getBoundingClientRect(), seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
    if (r.height && seen < r.height * 0.6) el.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  }, [pick, reduced])
  return (
    <Card title="守備參考" subtitle="對方的球打到哪裡，顏色越深越多" className={cx('print:break-inside-avoid', className)}
      corner={b && <Button size="sm" className="print:hidden" onClick={() => onPick(null)}>看整條打線</Button>}>
      {report.oppField.bip ? (
        // (beside a long batting order the field goes along, so whoever is picked is seen)
        <div className="@container/spot @4xl:sticky @4xl:top-[calc(var(--bars-top)+16px)] print:static!">
          {/* beside the field where there is room (an iPad upright), else over it and under it */}
          <div className="grid gap-x-10 gap-y-4 @min-[640px]/spot:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] @min-[720px]/spot:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] @min-[640px]/spot:grid-rows-[1fr_auto_auto_1fr]">
            <div className="@min-[640px]/spot:col-start-2 @min-[640px]/spot:row-start-2 min-w-0 flex flex-wrap items-start justify-between @min-[640px]/spot:justify-start gap-x-4 gap-y-3">
              <div className="min-w-0 @min-[640px]/spot:basis-full">
                <h3 className="m-0 text-[20px] leading-[1.35] text-ink [overflow-wrap:anywhere]">{name}</h3>
                <p className="m-0 text-[14px] leading-[1.5] text-ink-2">{b?.lastOrder && !b.unnamed ? `第 ${b.lastOrder} 棒　` : ''}{f.bip ? <span className="whitespace-nowrap"><span className="figure">{f.bip}</span> 顆場內球</span> : '沒有場內球的落點'}</p>
              </div>
              <Figures of={b
                ? [{ v: b.line.paPitched ? `${b.line.firstPitchSwing}/${b.line.paPitched}` : '—', label: '首球就揮' }, { v: b.line.pPerPA === null ? '—' : b.line.pPerPA.toFixed(1), label: '每打席球數' }, { v: String(b.line.so), label: '三振' }]
                : (['L', 'C', 'R'] as FieldSide[]).map((s) => ({ v: `${Math.round((f.sides[s] / f.bip) * 100)}%`, label: SIDE_WORD[s], quiet: f.sides[s] < most }))} />
            </div>
            <div ref={field} className="@min-[640px]/spot:col-start-1 @min-[640px]/spot:row-start-1 @min-[640px]/spot:row-span-4 w-full max-w-[30rem] mx-auto @max-[640px]/spot:print:-mx-3 @max-[640px]/spot:print:w-auto">
              <FieldSlices tone="theirs" zones={f.zones} label={b ? `${name}的擊球落點` : '對方整條打線的擊球落點'} unit="顆" />
            </div>
            {b && <div className="@min-[640px]/spot:col-start-2 @min-[640px]/spot:row-start-3 min-w-0"><Pas b={b} name={name} /></div>}
          </div>
        </div>
      ) : <p className="m-0 text-[14px] text-ink-2">還沒有對方擊球落點的紀錄</p>}
    </Card>
  )
}
