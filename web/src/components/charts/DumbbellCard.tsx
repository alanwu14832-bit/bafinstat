import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { Fig, FigureTable, NameCell, nameWidth, RefHead, ROW_DASH } from '../ui/FigureTable'

export interface DumbbellRow { name: string; a: number; b: number; n?: string; /** a sample still small: his figures in grey */ soft?: boolean }

const Dot = ({ hollow, className }: { hollow?: boolean; className?: string }) => (
  <i aria-hidden className={`inline-block shrink-0 size-3.5 rounded-full ${hollow ? 'bg-surface shadow-[inset_0_0_0_2.5px_var(--ink)]' : 'bg-[var(--ours)]'} ${className ?? ''}`} />
)

/**
 * 防禦率和 FIP (數據呈現改版 A): one row a pitcher, ERA a filled dot and FIP a ring on the same scale, a line between; the longer the
 * line, the more of his runs came from the defence, the order of events or a small sample. The dashed line: the team's own number
 * (its FIP is set equal to its ERA).
 */
export function DumbbellCard({ title, subtitle, rows, team, aLabel, bLabel, format, onPick, emptyText = '還沒有資料', id, className }: {
  title: string; subtitle?: string; rows: DumbbellRow[]; team?: number | null; aLabel: string; bLabel: string; format: (v: number) => string
  onPick?: (name: string) => void; emptyText?: string; id?: string; className?: string
}) {
  const vs = [...rows.flatMap((r) => [r.a, r.b]), ...(team === null || team === undefined ? [] : [team])]
  // (the team's line never so far right that its words leave the plot)
  const lo = Math.min(0, ...vs), hi = Math.max(...vs, lo + 1, (team ?? 0) / 0.66)
  const share = (v: number) => (v - lo) / (hi - lo), at = (v: number) => `${(share(v) * 100).toFixed(2)}%`
  return (
    <Card id={id} title={title} subtitle={subtitle} className={className}>
      {rows.length === 0 ? <EmptyState title={emptyText} /> : (
        <div className="@container"><FigureTable label={title} rows={rows} rowKey={(r) => r.name} onRow={onPick && ((r) => onPick(r.name))}
          rowLabel={(r) => `${r.name}：${aLabel} ${format(r.a)}，${bLabel} ${format(r.b)}${r.n ? `，${r.n}` : ''}`}
          columns={[
            { key: 'name', head: <span className="sr-only">投手</span>, width: nameWidth(rows.map((r) => r.name), 24), align: 'left', cell: (r) => <NameCell name={r.name} /> },
            { key: 'plot', align: 'left', head: team === null || team === undefined ? undefined : <span className="block mx-2"><RefHead line={share(team)} max={1}>全隊 <span className="figure">{format(team)}</span></RefHead></span>,
              cell: (r) => (
                <span aria-hidden className="relative block h-[42px] mx-2">
                  {team !== null && team !== undefined && <span className={cx('absolute -top-px bottom-0 -translate-x-px', ROW_DASH)} style={{ left: at(team) }} />}
                  <span className="absolute top-5 h-0.5 bg-[var(--series-2)]" style={{ left: at(Math.min(r.a, r.b)), width: `${(Math.abs(share(r.a) - share(r.b)) * 100).toFixed(2)}%` }} />
                  <span className="absolute top-3.5 -translate-x-1/2" style={{ left: at(r.b) }}><Dot hollow className="block!" /></span>
                  <span className="absolute top-3.5 -translate-x-1/2" style={{ left: at(r.a) }}><Dot className="block!" /></span>
                </span>
              ) },
            { key: 'a', width: 21, head: <span className="inline-flex items-center gap-1.5"><Dot className="size-2.5!" />{aLabel}</span>, cell: (r) => <Fig lead soft={r.soft}>{format(r.a)}</Fig> },
            { key: 'b', width: 18, head: <span className="inline-flex items-center gap-1.5"><Dot hollow className="size-2.5!" />{bLabel}</span>, cell: (r) => <Fig soft={r.soft}>{format(r.b)}</Fig> },
          ]} /></div>
      )}
    </Card>
  )
}
