import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DotItemDotProps } from 'recharts/types/util/types'
import { axisCommon, chartClick, endRoom, ChartFrame, chartName, ChartLegend, ChartTooltip, resolveSeries, useChartAnimation, type ChartFrameProps, type SeriesConfig } from './common'

export interface LineDatum {
  name: string
  [key: string]: string | number
}

export interface LineChartCardProps extends Omit<ChartFrameProps, 'children' | 'legend'> {
  data: LineDatum[]
  series: SeriesConfig[]
  formatValue?: (v: number) => string
  yDomain?: [number | 'auto', number | 'auto']
  /** Optional reference band label for the y-axis width. */
  yWidth?: number
  /** Makes each point a button (e.g. open that game). */
  onPointClick?: (datum: LineDatum) => void
  /** Where each season starts (data/timeScale seasonBreaks): a dashed divider with the season's name over it, clear of the lines. */
  breaks?: Array<{ x: string; label: string }>
}

/** End-dot (r=4) with a 2px surface ring, drawn only on the last point. */
function endDot(color: string, lastIndex: number) {
  return function EndDot(props: DotItemDotProps) {
    if (props.index !== lastIndex || props.cx === undefined || props.cy === undefined) return null
    return <circle cx={props.cx} cy={props.cy} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />
  }
}

export function LineChartCard({ data, series, formatValue, yDomain, yWidth = 40, height = 260, onPointClick, breaks, ...frame }: LineChartCardProps) {
  const resolved = resolveSeries(series)
  const anim = useChartAnimation()
  const fmt = formatValue ?? ((v: number) => String(v))
  const last = data.length - 1
  // Where two games of one day share a label, or with dividers, the x axis runs on the points' order (`__i`), not on the labels: by
  // label the tooltip gave both games the first one's numbers (2026-12-24), and a divider named by its label would not land.
  const indexed = !!breaks?.length || new Set(data.map((d) => d.name)).size < data.length
  const rows = indexed ? data.map((d, i) => ({ ...d, __i: i })) : data
  const nameAt = (v: unknown) => (indexed ? String(data[Number(v)]?.name ?? '') : String(v))
  const lines = (breaks ?? []).map((b) => ({ ...b, at: data.findIndex((d) => d.name === b.x) })).filter((b) => b.at > 0)

  return (
    <ChartFrame height={height} legend={<ChartLegend series={resolved} />} {...frame}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} {...chartName(frame.title)} margin={{ top: lines.length ? 24 : 8, right: endRoom(data), bottom: 0, left: -4 }} {...chartClick(data, onPointClick)}>
          <CartesianGrid stroke="var(--grid)" strokeDasharray="0" vertical={false} />
          <XAxis dataKey={indexed ? '__i' : 'name'} {...axisCommon} axisLine={{ stroke: 'var(--axis)' }} minTickGap={16} {...(indexed ? { tickFormatter: nameAt } : {})} />
          <YAxis {...axisCommon} width={yWidth} domain={yDomain} tickFormatter={fmt} tickCount={5} />
          <Tooltip
            cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }}
            content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={indexed ? nameAt(label) : label} formatValue={(v) => fmt(v)} />}
          />
          {lines.map((b) => (
            <ReferenceLine key={b.at} x={b.at} stroke="var(--axis)" strokeDasharray="4 3"
              label={{ value: b.label, position: 'top', fill: 'var(--muted)', fontSize: 12 }} />
          ))}
          {resolved.map((s) => (
            <Line
              key={s.key}
              type="linear"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={endDot(s.color, last)}
              activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
              {...anim}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export const AnimatedLine = LineChartCard
