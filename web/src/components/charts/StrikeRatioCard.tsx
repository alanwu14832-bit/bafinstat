import { useMemo, useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Card } from '../ui/Card'
import { NameCell, nameEms, RefHead } from '../ui/FigureTable'
import { cx } from '../../lib/format'

export interface StrikeRatioRow { name: string; strikes: number; balls: number }
type SortKey = 'pct' | 'pitches' | 'name'

/** Fewer pitches than this and the share is written lighter and marked 樣本少. */
export const STRIKE_SMALL_SAMPLE = 30
const SORTS: Array<{ key: SortKey; label: string }> = [{ key: 'pct', label: '好球率' }, { key: 'pitches', label: '球數' }, { key: 'name', label: '姓名' }]

/** The order of the bars: by strike rate, by pitches, or by name; `desc` flips it (a name A→Z when not). */
export function sortStrikeRows(rows: StrikeRatioRow[], key: SortKey, desc: boolean): StrikeRatioRow[] {
  const pct = (r: StrikeRatioRow) => (r.strikes + r.balls ? r.strikes / (r.strikes + r.balls) : 0)
  const by: Record<SortKey, (a: StrikeRatioRow, b: StrikeRatioRow) => number> = {
    pct: (a, b) => pct(b) - pct(a) || b.strikes + b.balls - (a.strikes + a.balls),
    pitches: (a, b) => b.strikes + b.balls - (a.strikes + a.balls) || pct(b) - pct(a),
    name: (a, b) => b.name.localeCompare(a.name, 'zh-Hant'),
  }
  const out = [...rows].sort(by[key])
  return desc ? out : out.reverse()
}

/**
 * 好壞球分佈: each pitcher's strikes (含界外) against balls as one bar of the same length — the share, not the count, so a
 * pitcher who threw 200 pitches reads as easily as one who threw 40. Total pitches sit at the end; the dashed line is the whole
 * staff's share, and a bar under it is pale (2026-12-24; it was a fixed 60%). Sortable by 好球率 / 球數 / 姓名 (tap the active one
 * again to turn the order around).
 */
export function StrikeRatioCard({ rows, onPick, className }: { rows: StrikeRatioRow[]; onPick?: (name: string) => void; className?: string }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'pct', desc: true })
  const shown = useMemo(() => sortStrikeRows(rows.filter((r) => r.strikes + r.balls > 0), sort.key, sort.desc), [rows, sort])
  const strikes = shown.reduce((a, r) => a + r.strikes, 0), pitches = shown.reduce((a, r) => a + r.strikes + r.balls, 0), team = pitches ? strikes / pitches : 0
  const pick = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: true }))
  const action = (
    <div role="group" aria-label="排序" className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-surface-2">
      {SORTS.map((o) => {
        const on = sort.key === o.key
        return (
          <button key={o.key} type="button" aria-pressed={on} onClick={() => pick(o.key)} aria-label={`依${o.label}排序${on ? (sort.desc ? '（由高到低）' : '（由低到高）') : ''}`}
            className={cx('tap-44 h-8 px-2.5 rounded-[6px] text-[14px] font-medium inline-flex items-center gap-1 cursor-pointer', on ? 'bg-surface text-ink shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>
            {o.label}{on && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
          </button>
        )
      })}
    </div>
  )
  // (the names' column as wide as the longest of them; its em is a name's size)
  const grid = 'grid grid-cols-[max(5.6rem,var(--names))_minmax(0,1fr)_5.75rem] md:grid-cols-[max(6.75rem,var(--names))_minmax(0,1fr)_6.5rem] text-[17px] md:text-[20px]'
  const cols = { '--names': `${nameEms(shown.map((r) => r.name))}em` } as CSSProperties
  return (
    <Card title="好壞球分佈" subtitle={`好球（含界外）占全部用球的比例；不到 ${STRIKE_SMALL_SAMPLE} 球的標「樣本少」`} action={action} className={className}>
      {!shown.length ? <p className="text-[14px] text-ink-2 py-6 text-center">沒有投球紀錄</p> : (
        <>
          <div className={cx(grid, 'items-end pb-1.5')} style={cols} aria-hidden>
            <span /><span className="text-[14px] font-medium text-ink-2"><RefHead line={team} max={1}>全隊 <span className="figure">{Math.round(team * 100)}%</span></RefHead></span><span />
          </div>
          <ol className="m-0 p-0 list-none">
            {shown.map((r) => {
              const n = r.strikes + r.balls, share = r.strikes / n, small = n < STRIKE_SMALL_SAMPLE, good = share >= team - 1e-9
              const label = `${Math.round(share * 100)}%`
              const inner = (
                <>
                  <span className="truncate leading-6"><NameCell name={r.name} /></span>
                  <span className="relative block h-6 bg-surface-3">
                    <span className="absolute inset-y-0 left-0" data-bar={good ? 'ours' : 'pale'} style={{ width: `${share * 100}%`, background: good ? 'var(--ours)' : 'var(--ours-pale)' }} />
                    {/* the share on the bar; a sliver too thin for it gets it just after */}
                    <span className={cx('figure absolute inset-y-0 flex items-center px-2 text-[17px]', small ? 'font-medium' : 'font-bold', share >= 0.2 && 'left-0')} style={share >= 0.2 ? { color: good ? 'var(--ours-ink)' : 'var(--ink)' } : { left: `${share * 100}%` }}>{label}</span>
                    <span className="absolute -top-[9px] -bottom-[9px] border-l-2 border-dashed border-ink -translate-x-px" style={{ left: `${team * 100}%` }} />
                  </span>
                  <span className="pl-2.5 text-[14px] text-ink-2 whitespace-nowrap leading-tight"><span className="figure">{n}</span> 球{small && <span className="block">樣本少</span>}</span>
                </>
              )
              return (
                <li key={r.name} data-row-key={r.name} className="border-t border-border-strong" title={`${r.name}：好球 ${r.strikes}、壞球 ${r.balls}（好球率 ${(share * 100).toFixed(1)}%）`}>
                  {onPick
                    ? <button type="button" onClick={() => onPick(r.name)} aria-label={`${r.name} 好球率 ${label}，${n} 球`} style={cols} className={cx(grid, 'w-full h-[41px] items-center bg-transparent hover:bg-surface-2 cursor-pointer text-left')}>{inner}</button>
                    : <div style={cols} className={cx(grid, 'h-[41px] items-center')}>{inner}</div>}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </Card>
  )
}
