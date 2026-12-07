import { lazy, Suspense, type ReactNode } from 'react'
import { Card } from '../ui/Card'
import { Skeleton } from '../ui/Skeleton'
import { cx } from '../../lib/format'
import type { BarChartCardProps } from './BarChartCard'
import type { LineChartCardProps } from './LineChartCard'
import type { AreaChartCardProps } from './AreaChartCard'
import type { RadarCardProps } from './RadarCard'
import type { DonutCardProps } from './DonutCard'

/**
 * The chart cards a page shows, without the page waiting for the chart library. recharts and what it brings
 * (d3, redux, …) is about 105 KB gzipped: a page that imports a chart card directly cannot draw its numbers until all
 * of that has arrived (measured on a slow phone: 總覽's first content waited for it, 2026-12-07). These load it on the
 * side; meanwhile the card stands in its place with its title and its height, so nothing jumps when the chart lands.
 * Pages import their chart cards from here; the cards themselves (BarChartCard.tsx …) are unchanged.
 */
const Bar = lazy(() => import('./BarChartCard').then((m) => ({ default: m.BarChartCard })))
const Line = lazy(() => import('./LineChartCard').then((m) => ({ default: m.LineChartCard })))
const Area = lazy(() => import('./AreaChartCard').then((m) => ({ default: m.AreaChartCard })))
const Radar = lazy(() => import('./RadarCard').then((m) => ({ default: m.RadarCard })))
const Donut = lazy(() => import('./DonutCard').then((m) => ({ default: m.DonutCard })))

interface WaitProps { title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; id?: string; className?: string; height: number; legend?: boolean }

/** The card while its chart is on the way: the same frame as ChartFrame (title, legend row, plot height). */
function ChartWait({ title, subtitle, action, id, className, height, legend }: WaitProps) {
  return (
    <div className={cx('min-w-0 h-full', className)} aria-busy="true">
      <Card id={id} title={title} subtitle={subtitle} action={action} className="h-full" still>
        {legend && <div className="mb-3 h-5" aria-hidden />}
        <div style={{ height, width: '100%' }} className="min-w-0"><Skeleton className="size-full" /></div>
      </Card>
    </div>
  )
}

export function BarChartCard(p: BarChartCardProps) {
  // (the same height BarChartCard works out for itself)
  const horizontal = p.layout === 'horizontal'
  const rowH = p.series.length > 1 && p.showLabels ? 40 : p.xSubKey ? 36 : 32
  const h = p.height ?? (horizontal ? Math.max(180, p.data.length * rowH + 24) : p.xSubKey ? 280 : 260)
  return <Suspense fallback={<ChartWait {...p} height={p.data.length ? h : 120} legend={p.data.length > 0} />}><Bar {...p} /></Suspense>
}
export function LineChartCard(p: LineChartCardProps) {
  return <Suspense fallback={<ChartWait {...p} height={p.height ?? 260} legend />}><Line {...p} /></Suspense>
}
export function AreaChartCard(p: AreaChartCardProps) {
  return <Suspense fallback={<ChartWait {...p} height={p.height ?? 260} />}><Area {...p} /></Suspense>
}
export function RadarCard(p: RadarCardProps) {
  return <Suspense fallback={<ChartWait {...p} height={p.height ?? 280} legend />}><Radar {...p} /></Suspense>
}
export function DonutCard(p: DonutCardProps) {
  return <Suspense fallback={<ChartWait {...p} height={p.size ?? 180} />}><Donut {...p} /></Suspense>
}
