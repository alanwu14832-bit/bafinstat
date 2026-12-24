import { createContext, isValidElement, useContext, useEffect, useRef, useState, type RefObject } from 'react'
import { motion, useInView } from 'framer-motion'
import type { ReactNode } from 'react'
import type { TooltipPayloadEntry } from 'recharts'
import { Card, type CardProps } from '../ui/Card'
import { readThemeTokens, seriesColor, useThemeTokens, type ThemeTokens } from '../../theme/tokens'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'

export interface SeriesConfig {
  key: string
  label: string
  /** Defaults to var(--series-N) in fixed order. */
  color?: string
}

export type ResolvedSeries = Required<SeriesConfig>

/** Assign fixed-order series colors to any series without an explicit color. */
export function resolveSeries(series: SeriesConfig[]): ResolvedSeries[] {
  return series.map((s, i) => ({ ...s, color: s.color ?? seriesColor(i) }))
}

/** Chart colors derived from the current theme tokens (real hex values, for gradients/SVG attrs). */
export interface ChartTheme {
  tokens: ThemeTokens
  series: string[]
  grid: string
  axis: string
  muted: string
  ink: string
  surface: string
  border: string
}

export function chartTheme(tokens: ThemeTokens = readThemeTokens()): ChartTheme {
  return {
    tokens,
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => tokens[`series-${n}` as keyof ThemeTokens]),
    grid: tokens.grid,
    axis: tokens.axis,
    muted: tokens.muted,
    ink: tokens.ink,
    surface: tokens.surface,
    border: tokens.border,
  }
}

export function useChartTheme(): ChartTheme {
  return chartTheme(useThemeTokens())
}

/**
 * Chart-level click: the whole column under the pointer (the bar, a point, the gap above it) is the target,
 * which is far easier to hit on a phone than a thin bar or a 4px dot. Spread onto <BarChart>, <LineChart>, …
 */
// A tap can deliver its click before the chart has placed the finger (see primeTouch). The click is then
// parked here and completed by the chart's next pointer update, if that lands within a moment.
let parked: { at: number; pick: (i: number) => void } | null = null

export function chartClick<D>(data: D[], onPick?: (datum: D) => void) {
  if (!onPick) return {}
  const indexOf = (state: { activeTooltipIndex?: unknown } | null) => {
    // null means no column under the pointer; Number(null) would be 0, the first datum.
    const raw = state?.activeTooltipIndex
    const i = raw === null || raw === undefined || raw === '' ? NaN : Number(raw)
    return Number.isInteger(i) && data[i] ? i : null
  }
  return {
    onClick: (state: { activeTooltipIndex?: unknown } | null) => {
      const i = indexOf(state)
      if (i !== null) { parked = null; onPick(data[i]); return }
      parked = { at: Date.now(), pick: (j) => onPick(data[j]) }
    },
    onMouseMove: (state: { activeTooltipIndex?: unknown } | null) => {
      if (!parked) return
      const i = indexOf(state)
      if (Date.now() - parked.at > 400) { parked = null; return }
      if (i !== null) { const p = parked; parked = null; p.pick(i) }
    },
    style: { cursor: 'pointer' },
  }
}

/**
 * Recharts animation props. Charts arrive already drawn: a page people revisit all day should not replay a
 * draw-in. Once mounted, a change of data (a new filter) animates so the eye can follow what moved.
 */
export function useChartAnimation() {
  const reduced = usePrefersReducedMotion()
  const [mounted, setMounted] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setMounted(true)); return () => cancelAnimationFrame(id) }, [])
  return {
    isAnimationActive: !reduced && mounted,
    animationDuration: 350,
    animationEasing: 'ease-out' as const,
    animationBegin: 0,
  }
}

/** Shared axis props: tick text in --muted 12px, no axis line, no tick line. */
export const axisTick = { fontSize: 12, fill: 'var(--muted)' }
/** room on the right for half of the last date (it stands centred under the last point, and was cut there: 「12/13」, and twice as
 *  wide 「2026/12/13」 across seasons) */
export const endRoom = (data: ReadonlyArray<{ name?: unknown }>): number => Math.min(40, 4 + Math.ceil(String(data[data.length - 1]?.name ?? '').length * 3))

export const axisCommon = { tickLine: false, axisLine: false, tick: axisTick }

/** Subset of recharts' TooltipContentProps we render, plus our own formatters. */
export interface ChartTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<TooltipPayloadEntry>
  label?: ReactNode
  formatValue?: (value: number, entry: TooltipPayloadEntry) => string
  formatLabel?: (label: ReactNode) => ReactNode
  /** Per-entry series name (e.g. the opponent of that game instead of a generic 對手). */
  formatName?: (entry: TooltipPayloadEntry) => ReactNode
}

/** The words of a node (a card's title that is more than a string). */
const wordsOf = (n: ReactNode): string => (typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(wordsOf).join('') : isValidElement<{ children?: ReactNode }>(n) ? wordsOf(n.props.children) : '')
/** What a chart is called by a screen reader: its card's title (recharts makes the plot a stop of the keyboard, 「application」
 *  with no name; 2026-12-22). Spread onto <LineChart>, <BarChart>, … */
export const chartName = (title: ReactNode) => ({ 'aria-label': wordsOf(title) || '圖表' })

/** The card's line for screen readers: the tooltip writes the point it shows there, so ← → through a chart is read aloud. */
const ChartSay = createContext<RefObject<HTMLElement | null> | null>(null)

/** Card-styled tooltip using text tokens; the swatch carries series identity. */
export function ChartTooltip({ active, payload, label, formatValue, formatLabel, formatName }: ChartTooltipProps) {
  const say = useContext(ChartSay)
  const words = !active || !payload?.length ? '' : [wordsOf(formatLabel ? formatLabel(label) : label), ...payload.map((entry) => {
    const num = Number(entry.value)
    return `${wordsOf(formatName ? formatName(entry) : entry.name)} ${formatValue && Number.isFinite(num) ? formatValue(num, entry) : String(entry.value ?? '')}`
  })].filter(Boolean).join('，')
  useEffect(() => { if (say?.current && say.current.textContent !== words) say.current.textContent = words }, [say, words])
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="rounded-[var(--radius-sm)] bg-surface border border-border shadow-[var(--shadow-hover)] px-3 py-2 text-xs min-w-[132px]">
      {label !== undefined && label !== '' && (
        <div className="text-muted mb-1.5 font-medium">{formatLabel ? formatLabel(label) : label}</div>
      )}
      <ul className="flex flex-col gap-1">
        {payload.map((entry, i) => {
          const raw = entry.value
          const num = typeof raw === 'number' ? raw : Number(raw)
          const text = formatValue && Number.isFinite(num) ? formatValue(num, entry) : String(raw ?? '')
          return (
            <li key={`${String(entry.dataKey)}-${i}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-ink-2">
                <span
                  className="inline-block size-2.5 rounded-[2px] shrink-0"
                  style={{ background: entry.color ?? entry.fill ?? 'var(--ink-2)' }}
                />
                {formatName ? formatName(entry) : entry.name}
              </span>
              <span className="text-ink font-medium tnum">{text}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export interface ChartLegendProps {
  series: ResolvedSeries[]
  className?: string
  /** Called with the hovered series key (for future dimming). */
  align?: 'left' | 'center' | 'right'
}

/** Custom legend: 10px square swatch + label in --ink-2. Render only when >= 2 series. */
export function ChartLegend({ series, className, align = 'left' }: ChartLegendProps) {
  if (series.length < 2) return null
  return (
    <ul
      className={cx(
        'flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2',
        align === 'center' && 'justify-center',
        align === 'right' && 'justify-end',
        className,
      )}
    >
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-[2px]" style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  )
}

export interface ChartFrameProps extends Omit<CardProps, 'children'> {
  /** Chart height in px; the container includes the x-axis band so nothing is clipped. */
  height?: number
  legend?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** The plot wipes in from the left the first time it scrolls into view (總覽's charts: a change of state, not another fade). */
  wipe?: boolean
}

/**
 * Card wrapper for charts. Rises in on mount via framer-motion and is
 * visible immediately (no intersection observer gating).
 */
/**
 * Recharts only learns which column is under the pointer from mouse movement, so a finger tap reaches the
 * chart's onClick with no column. Replaying the touch point as a mousemove first lets the tap pick (and
 * show the tooltip for) the column it landed on.
 */
export function primeTouch(e: React.PointerEvent<HTMLDivElement>) {
  if (e.pointerType === 'mouse') return
  e.target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: e.clientX, clientY: e.clientY }))
}

export function ChartFrame({ height = 260, legend, footer, children, wipe, ...card }: ChartFrameProps) {
  const reduced = usePrefersReducedMotion()
  const plot = useRef<HTMLDivElement>(null)
  const say = useRef<HTMLParagraphElement>(null)
  const seen = useInView(plot, { once: true, amount: 0.35 })
  return (
    <ChartSay.Provider value={say}>
    <motion.div
      initial={reduced ? false : { opacity: 0.01 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={cx('min-w-0 h-full', card.className)}
    >
      <Card {...card} className="h-full">
        {legend && <div className="mb-3">{legend}</div>}
        {/* (the box that is watched is never clipped itself: a fully clipped box would not count as on screen) */}
        <div ref={plot} style={{ height, width: '100%' }} className="min-w-0" onPointerDownCapture={primeTouch}>
          {wipe && !reduced ? (
            <motion.div className="size-full print:[clip-path:none]!" initial={false} animate={{ clipPath: seen ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)' }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
              {children}
            </motion.div>
          ) : children}
        </div>
        <p ref={say} aria-live="polite" className="sr-only" />
        {footer && <div className="mt-3 text-xs text-muted">{footer}</div>}
      </Card>
    </motion.div>
    </ChartSay.Provider>
  )
}
