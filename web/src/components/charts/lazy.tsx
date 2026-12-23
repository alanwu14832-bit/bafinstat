import type { ReactNode } from 'react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Skeleton } from '../ui/Skeleton'
import { useIsMobile } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { onDemand, type PartWait } from '../../lib/onDemand'
import type { BarChartCardProps } from './BarChartCard'
import type { LineChartCardProps } from './LineChartCard'
import type { AreaChartCardProps } from './AreaChartCard'
import type { RadarCardProps } from './RadarCard'
import type { DonutCardProps } from './DonutCard'
import type { WinProbChartProps } from './WinProbChart'

/**
 * The chart cards a page shows, without the page waiting for the chart library. recharts and what it brings
 * (d3, redux, …) is about 105 KB gzipped: a page that imports a chart card directly cannot draw its numbers until all
 * of that has arrived (measured on a slow phone: 總覽's first content waited for it, 2026-12-07). These load it on the
 * side; meanwhile the card stands in its place with its title and its height, so nothing jumps when the chart lands (a
 * chart whose file did not come says so there, and the page stands: lib/onDemand).
 * Pages import their chart cards from here; the cards themselves (BarChartCard.tsx …) are unchanged.
 */
const Bar = onDemand(() => import('./BarChartCard').then((m) => m.BarChartCard))
const Line = onDemand(() => import('./LineChartCard').then((m) => m.LineChartCard))
const Area = onDemand(() => import('./AreaChartCard').then((m) => m.AreaChartCard))
const Radar = onDemand(() => import('./RadarCard').then((m) => m.RadarCard))
const Donut = onDemand(() => import('./DonutCard').then((m) => m.DonutCard))
const WinProb = onDemand(() => import('./WinProbChart').then((m) => m.WinProbChart))

interface WaitProps extends PartWait { title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; id?: string; className?: string; height: number; legend?: boolean }

/** The plot's place while the chart is on the way, or once its file did not come. */
function PlotWait({ height, failed, again }: PartWait & { height: number }) {
  return (
    <div style={{ height, width: '100%' }} className="min-w-0">
      {failed
        ? <div role="status" className="size-full flex flex-col items-center justify-center gap-2 text-[13px] text-muted">圖沒有載入成功<Button size="sm" variant="outline" onClick={again}>再試一次</Button></div>
        : <Skeleton className="size-full" />}
    </div>
  )
}

/** The card while its chart is on the way: the same frame as ChartFrame (title, legend row, plot height). */
function ChartWait({ title, subtitle, action, id, className, height, legend, failed, again }: WaitProps) {
  return (
    <div className={cx('min-w-0 h-full', className)} aria-busy={!failed}>
      <Card id={id} title={title} subtitle={subtitle} action={action} className="h-full" still>
        {legend && <div className="mb-3 h-5" aria-hidden />}
        <PlotWait height={height} failed={failed} again={again} />
      </Card>
    </div>
  )
}

export function BarChartCard(p: BarChartCardProps) {
  // (the same height BarChartCard works out for itself)
  const horizontal = p.layout === 'horizontal'
  const rowH = p.series.length > 1 && p.showLabels ? 40 : p.xSubKey ? 36 : 32
  const h = p.height ?? (horizontal ? Math.max(180, p.data.length * rowH + 24) : p.xSubKey ? 280 : 260)
  return <Bar props={p} wait={(w) => <ChartWait {...p} {...w} height={p.data.length ? h : 120} legend={p.data.length > 0} />} />
}
export function LineChartCard(p: LineChartCardProps) {
  return <Line props={p} wait={(w) => <ChartWait {...p} {...w} height={p.height ?? 260} legend />} />
}
export function AreaChartCard(p: AreaChartCardProps) {
  return <Area props={p} wait={(w) => <ChartWait {...p} {...w} height={p.height ?? 260} />} />
}
export function RadarCard(p: RadarCardProps) {
  return <Radar props={p} wait={(w) => <ChartWait {...p} {...w} height={p.height ?? 280} legend />} />
}
export function DonutCard(p: DonutCardProps) {
  return <Donut props={p} wait={(w) => <ChartWait {...p} {...w} height={p.size ?? 180} />} />
}
/** 獲勝機率走勢 of a game's page: the page draws the card round it, so only the plot's place waits. */
export function WinProbChart(p: WinProbChartProps) {
  const height = useIsMobile() ? 200 : 240
  return <WinProb props={p} wait={(w) => <div aria-busy={!w.failed}><PlotWait {...w} height={p.events.length ? height : 20} /></div>} />
}
