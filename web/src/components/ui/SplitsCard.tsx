/**
 * 情境拆分 card: a batter's (or the batters our pitchers faced) numbers by count, outs and runners, inning, batting
 * order, n-th plate appearance / time through the order, and the opponent pitcher's hand (data/splits.ts). The rows
 * passed in are already filtered by the filter bar; the situation of each plate appearance comes from the whole
 * dataset. Rows under 10 plate appearances are greyed out with a 「樣本少」 tag.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { usePageFilters } from '../../hooks/usePageFilters'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Card } from './Card'
import { Button } from './Button'
import { DataTable, type Column } from './DataTable'
import { EmptyState } from './EmptyState'
import { Tabs } from './Tabs'
import { cx } from '../../lib/format'
import { CountGrid } from './CountGrid'
import { useTableView } from './jerseyColumn'
import { useStats } from '../../hooks/useStats'
import { scopeText } from '../layout/FilterChips'
import { downloadCsv } from '../../lib/csv'
import { f3, pct } from '../../lib/fmt'
import { availableGroups, paContexts, SPLIT_GROUP_LABEL, SPLIT_MIN_PA, splitTable, type SplitGroup, type SplitSide } from '../../data/splits'
import type { BattingPA, PitchingPA } from '../../data/types'

interface View { id: string; label: string; desc?: string; small: boolean; all?: boolean; pa: number; ab: number; h: number; h2: number; h3: number; hr: number; bb: number; so: number; avg: number | null; obp: number | null; slg: number | null; ops: number | null; kPct: number | null; bbPct: number | null }

/** `compact` (精簡): a narrower 情境 column and, for pitchers, shorter 被… headers, so 情境 / PA (BF) / AVG / OBP / OPS
 *  fit a 360px phone without swiping */
function columnsFor(side: SplitSide, compact = false): Column<View>[] {
  const bat = side === 'bat'
  const short = compact && !bat
  const dim = (r: View, node: ReactNode) => (r.small ? <span className="text-muted">{node}</span> : node)
  const num = (key: keyof View & string, header: string, fmt: (v: number | null) => string = (v) => String(v ?? '')): Column<View> => ({
    key, header, align: 'right', sortable: false,
    format: (v, r) => (r.pa === 0 ? <span className="text-muted">—</span> : dim(r, fmt(v as number | null))),
    text: (v, r) => (r.pa === 0 ? '' : fmt(v as number | null)),
  })
  const label: Column<View> = {
    key: 'label', header: '情境', sortable: false,
    // phones: long labels wrap so the numbers stay on screen
    className: cx('font-medium whitespace-normal md:max-w-none md:whitespace-nowrap', compact ? 'min-w-[5.5rem] max-w-[8rem]' : 'min-w-[7rem] max-w-[9.5rem]'),
    format: (_, r) => (
      <span className={r.all ? 'font-semibold text-ink' : r.small ? 'text-muted' : undefined}>
        <span className="inline-flex items-center gap-1.5 flex-wrap">{r.label}{r.small && r.pa > 0 && !r.all && <span className="text-[10px] font-medium text-muted border border-border rounded px-1 leading-4 whitespace-nowrap">樣本少</span>}</span>
        {r.desc && <span className="block text-[11px] font-normal text-muted leading-4">{r.desc}</span>}
      </span>
    ),
    text: (_, r) => r.label,
  }
  return [label, num('pa', bat ? 'PA' : 'BF'), num('ab', 'AB'), num('h', 'H'), num('h2', '2B'), num('h3', '3B'), num('hr', 'HR'), num('bb', 'BB'), num('so', bat ? 'SO' : 'K'),
    num('avg', bat ? 'AVG' : short ? '被打擊' : '被打擊率', f3), num('obp', bat ? 'OBP' : short ? '被上壘' : '被上壘率', f3), num('slg', bat ? 'SLG' : '被長打率', f3), num('ops', bat ? 'OPS' : '被OPS', f3),
    num('kPct', 'K%', pct), num('bbPct', 'BB%', pct)]
}
const COMPACT = ['label', 'pa', 'avg', 'obp', 'ops']

export function SplitsCard({ side, rows, title, subtitle, who, action, id, perPlayer, only, tight }: {
  side: SplitSide
  /** the plate appearances to split (already filtered) */
  rows: Array<BattingPA | PitchingPA>
  title?: string
  subtitle?: string
  /** whose rows these are, for the CSV (「全隊」, a name) */
  who: string
  /** the rows are one player's: no 左右打 tab for a batter (his own side is a single row; 對左右投 is his split) */
  perPlayer?: boolean
  /** show just this one tab (no tab bar), even before anything is recorded for it: 對左右打 for pitchers ('bats'), 對左右投 for batters ('hand') */
  only?: SplitGroup
  /** e.g. the 「對象」 picker */
  action?: ReactNode
  id?: string
  /** CSV beside the title on a phone, the other two tools on one line under it (投球) */
  tight?: boolean
}) {
  const s = useStats()
  const filters = usePageFilters()
  const ctx = useMemo(() => paContexts(s.dataset, side), [s.dataset, side])
  const groups = useMemo(() => availableGroups(side, s.dataset, ctx, perPlayer), [side, s.dataset, ctx, perPlayer])
  const [picked, setGroup] = useState<SplitGroup>('count')
  const group = only ?? (groups.includes(picked) ? picked : 'count')
  const roster = s.dataset.roster
  const innings = s.params.inningsPerGame
  const table = useMemo(() => splitTable(rows, ctx, side, group, { roster, innings }), [rows, ctx, side, group, roster, innings])
  const tableView = useTableView()
  const full = useMemo(() => columnsFor(side), [side])
  const columns = useMemo(() => (tableView.compact ? columnsFor(side, true).filter((c) => COMPACT.includes(c.key)) : full), [tableView.compact, side, full])
  const view: View[] = table.rows.map((r) => ({ id: r.key, label: r.label, desc: r.desc, small: r.small, all: r.all, pa: r.line.pa, ab: r.line.ab, h: r.line.h, h2: r.line.h2, h3: r.line.h3, hr: r.line.hr, bb: r.line.bb, so: r.line.so, avg: r.line.avg, obp: r.line.obp, slg: r.line.slg, ops: r.line.ops, kPct: r.line.kPct, bbPct: r.line.bbPct }))
  const any = rows.some((r) => ctx.has(r))
  // (only) no plate appearance has the hand recorded yet
  const noHand = !!only && table.rows[0].line.pa === 0
  const groupLabel = SPLIT_GROUP_LABEL[group](side)
  const note = (() => {
    if (group === 'count') return `經過＝打席中出現過這個球數，看整個打席的結果；結束＝最後一球在這個球數投。顏色越深對我們越有利，打席不到 10 個不上色，大字是${side === 'pit' ? '被' : ''}OPS。球數由逐球紀錄推算：界外球在兩好球前算一個好球，兩好球後不加。記成『好球（S）』的球當作沒揮。沒記逐球的打席不列入（這段期間有 ${table.missing} 個）。`
    if (group === 'situation') {
      const parts = [table.missingOuts ? `沒記出局 ${table.missingOuts} 個` : '', table.missingBases ? `沒記壘上 ${table.missingBases} 個` : ''].filter(Boolean)
      return parts.length ? `${parts.join('、')}打席不列入` : ''
    }
    if (group === 'order') return table.missing ? `沒記棒次的 ${table.missing} 個打席不列入` : ''
    if (group === 'nth') return side === 'pit' ? '同一場同一位投手第幾次面對對方同一棒；沒記對方棒次的，每 9 位打者算一輪。' : '這位打者在同一場的第幾個打席（全隊時每位打者各自算）。'
    if (group === 'hand') return '記了對方投手左右手的打席才算'
    if (group === 'bats' && side === 'pit') return '記了對方打者左打或右打的打席才算（左右開弓的打者算他那次站的那邊；按「不知道」的不列入）'
    if (group === 'bats') return '左打者／右打者依球員名單的打擊慣用。下面四列（左右打 × 對左右投）只算有記對方投手左右投的打席；左右開弓的打者對左投算右打、對右投算左打。'
    return ''
  })()
  const csv = () => downloadCsv(`情境拆分-${groupLabel}.csv`, full, view, [`對象：${who}`, scopeText(filters, s.games), `樣本少（打席 < ${SPLIT_MIN_PA}）僅供參考`, `來源：${window.location.href}`])
  const sub = subtitle ?? (side === 'bat'
    ? '打席不到 10 個的列變淡。'
    : '被打擊率、被 OPS 越低越好；打席不到 10 個的列變淡。')
  const csvButton = <Button size="sm" variant="ghost" icon={<Download />} title="把目前分頁的表下載成 CSV，可用 Excel 開" onClick={csv} disabled={!any}>CSV</Button>
  return (
    <Card id={id} title={title ?? '情境拆分'} subtitle={note ? `${sub} ${note}` : sub} flush corner={tight ? csvButton : undefined}
      action={<span className="flex items-center gap-2 flex-wrap justify-end">{action}{tableView.toggle}{!tight && csvButton}</span>}>
      {!any ? <EmptyState compact title="目前篩選條件下沒有打席" /> : noHand ? (
        <EmptyState compact title={side === 'pit' ? '還沒有記左右打的打席' : '還沒有記左右投的打席'} />
      ) : (
        <>
          {!only && <div className="px-[var(--card-x)] py-3 border-b border-border">
            <Tabs size="sm" aria-label="情境" value={group} onChange={setGroup} items={groups.map((g) => ({ value: g, label: SPLIT_GROUP_LABEL[g](side) }))} />
          </div>}
          {group === 'count' && <div className="px-[var(--card-x)] py-4 border-b border-border"><CountGrid rows={rows} ctx={ctx} side={side} roster={roster} /></div>}
          <DataTable columns={columns} rows={view} rowKey={(r) => r.id} dense tight={tableView.compact} maxHeight={520} />
          {group === 'bats' && !!table.noBats?.length && (
            <div className="px-[var(--card-x)] pb-2 -mt-1 text-[12px] text-ink-2 leading-5">
              <p>未填左右打：{table.noBats.length > 10 ? `${table.noBats.slice(0, 10).join('、')} 等 ${table.noBats.length} 位` : table.noBats.join('、')}。</p>
              <Link to="/players" className="flex w-fit items-center min-h-9 pointer-fine:min-h-7 underline underline-offset-2 hover:text-ink">到球員名單填左右打</Link>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
