import { RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'
import { Select } from '../ui/Select'
import { MultiChips, MultiSelect, type MultiOption } from '../ui/MultiSelect'
import { cx } from '../../lib/format'
import { inputCls } from '../ui/Input'
import { POSITION_LABEL } from '../../lib/fmt'
import { useFilterOptions } from '../../hooks/useStats'
import { useDataStore } from '../../store/data'
import { DEFAULT_FILTERS, type Filters } from '../../data/types'
import { ALL_FILTERS, maskFilters, type FilterKey } from '../../hooks/usePageFilters'
import { SEASON_START, seasonLabel, seasonOfDate, seasonRange } from '../../data/seasons'

type Preset = 'all' | 'season' | 'last90'

/**
 * The 「本季」 button: from the first day of the season the latest game is in (data/seasons.ts). With calendar years
 * (the default) it reads 「2026年」 and starts on 01-01; with 學年 it reads 「115 學年」 and starts on 08-01.
 */
export function seasonPreset(maxDate: string, start = SEASON_START): { from: string; label: string } {
  const season = seasonOfDate(maxDate, start)
  if (!season) return { from: '', label: start === 1 ? '本年' : '本季' }
  return { from: seasonRange(season, start).from, label: start === 1 ? `${season}年` : seasonLabel(season, start) }
}

function presetRange(p: Preset, maxDate: string): Pick<Filters, 'from' | 'to'> {
  if (p === 'all' || !maxDate) return { from: '', to: '' }
  const end = new Date(maxDate)
  if (p === 'season') return { from: seasonPreset(maxDate).from, to: '' }
  const start = new Date(end); start.setDate(end.getDate() - 90)
  return { from: start.toISOString().slice(0, 10), to: '' }
}

/** Number of filters that differ from the default (the date range counts as one). `seasonFrom`: the default period
 *  is 本季 from that day (store seasonFrom, once the games cover two seasons), so 全部 is the one that counts. */
export function activeFilterCount(f: Filters, seasonFrom = ''): number {
  let n = 0
  if (f.tournament.length) n++
  if (seasonFrom ? f.from !== seasonFrom || !!f.to : f.from || f.to) n++
  if (f.position.length) n++
  if (f.opponent.length) n++
  if (f.homeAway !== DEFAULT_FILTERS.homeAway) n++
  if (f.result.length) n++
  if (f.intra !== DEFAULT_FILTERS.intra) n++
  return n
}

export interface FilterBarProps {
  className?: string
  /** 'row' = one 32px toolbar row (desktop); 'stack' = full-width controls with labels (phone sheet). */
  layout?: 'row' | 'stack'
  /** the filters this page offers (hooks/usePageFilters); all of them when left out */
  keys?: FilterKey[]
}

/** Global filters. Every page reads the same slice. Demo data is toggled on the import page. */
export function FilterBar({ className, layout = 'row', keys = ALL_FILTERS }: FilterBarProps) {
  const filters = useDataStore((s) => s.filters)
  const setFilters = useDataStore((s) => s.setFilters)
  const resetFilters = useDataStore((s) => s.resetFilters)
  const seasonFrom = useDataStore((s) => s.seasonFrom)
  const opts = useFilterOptions()
  const on = new Set(keys)
  const active = activeFilterCount(maskFilters(filters, keys), on.has('period') ? seasonFrom : '')
  const isDefault = active === 0
  // 重設: only what this page offers (a 守位 picked on 打擊 stays for 打擊); the period goes back to 本季 where that is the default
  const resetShown = () => setFilters(Object.fromEntries(Object.entries(maskFilters({ ...DEFAULT_FILTERS, from: seasonFrom }, ALL_FILTERS)).filter(([k]) => on.has((k === 'from' || k === 'to' ? 'period' : k) as FilterKey))) as Partial<Filters>)
  void resetFilters
  const stack = layout === 'stack'
  const size = stack ? 'md' : 'sm'

  const season = seasonPreset(opts.maxDate)
  const activePreset: Preset = !filters.from && !filters.to ? 'all' : season.from && filters.from === season.from && !filters.to ? 'season' : filters.from === presetRange('last90', opts.maxDate).from ? 'last90' : 'all'
  const presets: Array<{ value: Preset; label: string }> = [{ value: 'all', label: '全部' }, { value: 'season', label: season.label }, { value: 'last90', label: '近 90 天' }]
  const dateCls = cx(inputCls(size), stack ? 'w-full' : 'w-[126px]', 'tnum')

  const presetsEl = (
    <div className={cx('inline-flex items-center rounded-[var(--radius-sm)] bg-surface-2 p-0.5 gap-0.5', stack && 'w-full [&>*]:flex-1')}>
      {presets.map((p) => (
        <button key={p.value} type="button" aria-pressed={activePreset === p.value} onClick={() => setFilters(presetRange(p.value, opts.maxDate))}
          className={cx('rounded-[6px] font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none', stack ? 'h-8 px-3 text-[13px]' : 'h-7 px-2.5 text-[12px]',
            activePreset === p.value ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_var(--border)]' : 'text-ink-2 hover:text-ink')}>
          {p.label}
        </button>
      ))}
    </div>
  )
  // 杯賽, 守位, 對手, 勝敗 take several values (a dropdown of checkboxes; chips in the phone sheet)
  // (the toolbar keeps each control's width whatever is picked: a wider one would push the row into the 篩選 button)
  const multi = (key: string, label: string, options: MultiOption[], value: string[], set: (v: string[]) => void, width: string) => (stack
    ? <MultiChips key={key} label={label} options={options} value={value} onChange={set} />
    : <MultiSelect key={key} label={label} size={size} options={options} value={value} onChange={set} className={width} />)
  const selects = [
    multi('t', '杯賽', opts.tournaments.map((t) => ({ value: t, label: t })), filters.tournament, (v) => setFilters({ tournament: v }), 'w-[136px]'),
    multi('p', '守位', opts.positions.map((p) => ({ value: p, label: `${p} ${POSITION_LABEL[p] ?? ''}`.trim() })), filters.position, (v) => setFilters({ position: v }), 'w-[104px]'),
    multi('o', '對手', opts.opponents.map((o) => ({ value: o, label: o })), filters.opponent, (v) => setFilters({ opponent: v }), 'w-[120px]'),
    <Select key="h" id={`filter-homeAway${stack ? "-sheet" : ""}`} label="主客" size={size} value={filters.homeAway} onChange={(e) => setFilters({ homeAway: e.target.value as Filters['homeAway'] })} className={stack ? 'w-full' : undefined}
      options={[{ value: 'all', label: '全部' }, { value: '主', label: '主場' }, { value: '客', label: '客場' }]} />,
    multi('r', '勝敗', [{ value: 'W', label: '勝' }, { value: 'L', label: '敗' }, { value: 'T', label: '和' }], filters.result, (v) => setFilters({ result: v as Filters['result'] }), 'w-[100px]'),
    <Select key="i" id={`filter-intra${stack ? "-sheet" : ""}`} label="隊內賽" size={size} value={filters.intra} onChange={(e) => setFilters({ intra: e.target.value as Filters['intra'] })} className={stack ? 'w-full' : undefined}
      options={[{ value: 'exclude', label: '不含' }, { value: 'include', label: '含隊內賽' }, { value: 'only', label: '只看隊內賽' }]} />,
  ]

  // the controls this page offers, in the toolbar's order
  const pick = (k: FilterKey, el: (typeof selects)[number]) => (on.has(k) ? el : null)
  const [tSel, pSel, oSel, hSel, rSel, iSel] = selects
  const rowSelects = [pick('position', pSel), pick('opponent', oSel), pick('homeAway', hSel), pick('result', rSel), pick('intra', iSel)].filter(Boolean)
  const period = on.has('period')

  if (stack) {
    return (
      <div className={cx('flex flex-col gap-4', className)} role="group" aria-label="全域篩選">
        {period && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-ink-2">期間</span>
            {presetsEl}
            <div className="grid grid-cols-2 gap-2">
              <input type="date" aria-label="起始日期" className={dateCls} value={filters.from} min={opts.minDate} max={opts.maxDate} onChange={(e) => setFilters({ from: e.target.value })} />
              <input type="date" aria-label="結束日期" className={dateCls} value={filters.to} min={opts.minDate} max={opts.maxDate} onChange={(e) => setFilters({ to: e.target.value })} />
            </div>
          </div>
        )}
        <div className="flex flex-col gap-4">{[pick('tournament', tSel), pick('position', pSel), pick('opponent', oSel), pick('result', rSel)].filter(Boolean)}</div>
        <div className="grid grid-cols-1 gap-2">{[pick('homeAway', hSel), pick('intra', iSel)].filter(Boolean)}</div>
        <Button variant="outline" icon={<RotateCcw />} onClick={resetShown} disabled={isDefault} className="w-full">重設篩選</Button>
      </div>
    )
  }

  return (
    <div className={cx('flex items-center gap-2 min-w-max', className)} role="group" aria-label="全域篩選">
      {pick('tournament', tSel)}
      {period && <>
        {presetsEl}
        <input type="date" aria-label="起始日期" className={dateCls} value={filters.from} min={opts.minDate} max={opts.maxDate} onChange={(e) => setFilters({ from: e.target.value })} />
        <span className="text-muted text-xs -mx-0.5">–</span>
        <input type="date" aria-label="結束日期" className={dateCls} value={filters.to} min={opts.minDate} max={opts.maxDate} onChange={(e) => setFilters({ to: e.target.value })} />
      </>}
      {rowSelects}
      {/* (an icon only: with a word it would push the row past the room it has and into the 篩選 button) */}
      {/* (the count of filters in force rides on it: 「↺ 2」) */}
      {!isDefault && <Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={resetShown} aria-label={`重設篩選（${active} 項生效）`} title={`重設篩選（${active} 項生效）`} className="px-2"><span className="tnum text-[12px]">{active}</span></Button>}
    </div>
  )
}
