import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { axisCommon, chartClick, ChartFrame, chartName, ChartLegend, ChartTooltip, resolveSeries, useChartAnimation, type ChartFrameProps, type SeriesConfig } from './common'

export interface BarDatum {
  name: string
  [key: string]: string | number
}

export interface BarChartCardProps extends Omit<ChartFrameProps, 'children' | 'legend'> {
  data: BarDatum[]
  series: SeriesConfig[]
  /** said in the card when there is nothing to draw (never a blank plot) */
  emptyText?: string
  /** 'vertical' = bars rise from the bottom (default); 'horizontal' = bars extend to the right. */
  layout?: 'vertical' | 'horizontal'
  /** Only this category's bar keeps series-1; the rest are muted. Single-series only. */
  highlightKey?: string
  showLabels?: boolean
  formatValue?: (v: number) => string
  /** Width reserved for category labels in horizontal layout. */
  categoryWidth?: number
  /** Series name shown in the tooltip for a given datum (e.g. that game's opponent). */
  nameFor?: (seriesKey: string, datum: BarDatum) => string
  /** Makes each bar a button (e.g. open that game). */
  onBarClick?: (datum: BarDatum) => void
  /** Datum field rendered as a second, muted line under each category label (under the x-axis label, or under the
   *  name on the left in horizontal layout). */
  xSubKey?: string
}

interface TickProps { x?: number; y?: number; payload?: { value: string; index: number } }
function TwoLineTick({ x = 0, y = 0, payload, sub }: TickProps & { sub: (i: number) => string }) {
  const i = payload?.index ?? 0
  return (
    <text x={x} y={y + 4} textAnchor="middle" fill="var(--muted)" fontSize={12} style={{ fontVariantNumeric: 'tabular-nums' }}>
      <tspan x={x} dy={6}>{payload?.value ?? ''}</tspan>
      <tspan x={x} dy={13} fontSize={12} fill="var(--ink-2)">{sub(i)}</tspan>
    </text>
  )
}

/** Horizontal layout: the category (a name) with a smaller second line under it, right-aligned against the bars. */
function NameTick({ x = 0, y = 0, payload, sub }: TickProps & { sub: (i: number) => string }) {
  const i = payload?.index ?? 0
  return (
    <text x={x} y={y} textAnchor="end" fill="var(--muted)" fontSize={12}>
      <tspan x={x} dy={-2}>{payload?.value ?? ''}</tspan>
      <tspan x={x} dy={13} fontSize={12} fill="var(--muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>{sub(i)}</tspan>
    </text>
  )
}

const MUTED = 'var(--surface-3)'

export function BarChartCard({
  data, series, layout = 'vertical', highlightKey, showLabels, formatValue, categoryWidth = 56, height, nameFor, xSubKey, onBarClick, emptyText, ...frame
}: BarChartCardProps) {
  if (!data.length) return <ChartFrame height={120} {...frame}><p className="h-full flex items-center justify-center text-center px-4 text-[13px] text-muted">{emptyText ?? '還沒有資料'}</p></ChartFrame>
  const resolved = resolveSeries(series)
  const anim = useChartAnimation()
  const horizontal = layout === 'horizontal'
  const fmt = formatValue ?? ((v: number) => String(v))
  // a row of two labelled bars needs more height than one bar
  const rowH = resolved.length > 1 && showLabels ? 40 : xSubKey ? 36 : 32
  const h = height ?? (horizontal ? Math.max(180, data.length * rowH + 24) : xSubKey ? 280 : 260)
  const sub = (i: number) => String(data[i]?.[xSubKey ?? ''] ?? '')

  return (
    <ChartFrame height={h} legend={<ChartLegend series={resolved} />} {...frame}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          {...chartName(frame.title)}
          layout={horizontal ? 'vertical' : 'horizontal'}
          margin={{ top: showLabels && !horizontal ? 18 : 6, right: showLabels && horizontal ? 40 : 8, bottom: 0, left: horizontal ? 0 : -12 }}
          barGap={2}
          barCategoryGap={horizontal && resolved.length > 1 && showLabels ? '22%' : '28%'}
          {...chartClick(data, onBarClick)}
        >
          <CartesianGrid stroke="var(--grid)" strokeDasharray="0" vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...axisCommon} tickCount={5} />
              <YAxis type="category" dataKey="name" {...axisCommon} width={categoryWidth} interval={0} {...(xSubKey ? { tick: <NameTick sub={sub} /> } : {})} />
            </>
          ) : (
            <>
              {xSubKey ? (
                <XAxis dataKey="name" {...axisCommon} axisLine={{ stroke: 'var(--axis)' }} interval={data.length <= 12 ? 0 : 'preserveStartEnd'} minTickGap={4} height={34} tick={<TwoLineTick sub={sub} />} />
              ) : (
                <XAxis dataKey="name" {...axisCommon} axisLine={{ stroke: 'var(--axis)' }} interval="preserveStartEnd" minTickGap={6} />
              )}
              <YAxis {...axisCommon} tickCount={5} />
            </>
          )}
          <Tooltip
            cursor={{ fill: 'var(--surface-2)', opacity: 0.6 }}
            content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} formatValue={(v) => fmt(v)}
              formatName={nameFor ? (e) => nameFor(String(e.dataKey), (e.payload ?? {}) as BarDatum) : undefined} />}
          />
          {resolved.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color}
              maxBarSize={24}
              radius={horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0]}
              {...anim}
              {...(onBarClick ? { activeBar: { fillOpacity: 0.78 } } : {})}
            >
              {highlightKey !== undefined &&
                data.map((d) => <Cell key={d.name} fill={d.name === highlightKey ? s.color : MUTED} />)}
              {showLabels && (
                <LabelList
                  dataKey={s.key}
                  position={horizontal ? 'right' : 'top'}
                  fill="var(--ink-2)"
                  fontSize={12}
                  formatter={(v: unknown) => (typeof v === 'number' ? fmt(v) : String(v ?? ''))}
                />
              )}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export const AnimatedBar = BarChartCard
