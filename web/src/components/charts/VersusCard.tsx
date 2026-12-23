import { Card } from '../ui/Card'

export interface VersusRow { label: string; us: number | null; opp: number | null; format: (v: number) => string; /** lower is better for us (失分, 被打擊率…) */ low?: boolean }

/** 我隊和對手 (數據呈現改版 A): the same number for both sides, one pair of bars a row on a shared scale, the better side in bold. */
export function VersusCard({ title = '我隊和對手', subtitle, rows, usName, oppName = '對手', id, className }: { title?: string; subtitle?: string; rows: VersusRow[]; usName: string; oppName?: string; id?: string; className?: string }) {
  const shown = rows.filter((r) => r.us !== null && r.opp !== null)
  if (shown.length === 0) return null
  return (
    <Card id={id} title={title} subtitle={subtitle ?? '每一列兩邊用同一把尺；粗體是比較好的那一邊（失分、被打擊率這類越低越好）'} className={className} bodyClassName="flex flex-col justify-center"
      action={<span className="text-[12px] text-ink-2 inline-flex gap-3"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] inline-block" style={{ background: 'var(--accent)' }} />{usName}</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] inline-block" style={{ background: 'var(--series-2)' }} />{oppName}</span></span>}>
      <div className="figure-body" role="list" aria-label={title}>
        {shown.map((r) => {
          const us = r.us as number, opp = r.opp as number
          const max = Math.max(us, opp, 1e-9) * 1.08
          const usBetter = r.low ? us < opp : us > opp, oppBetter = r.low ? opp < us : opp > us
          return (
            <div key={r.label} role="listitem" aria-label={`${r.label}：${usName} ${r.format(us)}，${oppName} ${r.format(opp)}`} className="grid grid-cols-[2.6rem_minmax(0,1fr)_4.75rem_minmax(0,1fr)_2.6rem] sm:grid-cols-[3rem_minmax(0,1fr)_6.5rem_minmax(0,1fr)_3rem] items-center gap-x-2 h-10 border-t border-border first:border-t-0">
              {/* (the number has a column of its own: beside its bar in one row, the longer bar was squeezed and .483 looked like .341) */}
              <span className={`text-right text-[14px] ${usBetter ? 'font-bold text-ink' : 'text-ink-2'}`}>{r.format(us)}</span>
              <span className="flex justify-end"><span className="h-4 rounded-l-[4px]" data-bar="us" style={{ width: `${(us / max) * 100}%`, background: 'var(--accent)' }} /></span>
              <span className="text-center text-[13px] text-ink" >{r.label}</span>
              <span className="flex"><span className="h-4 rounded-r-[4px]" data-bar="opp" style={{ width: `${(opp / max) * 100}%`, background: 'var(--series-2)' }} /></span>
              <span className={`text-[14px] ${oppBetter ? 'font-bold text-ink' : 'text-ink-2'}`}>{r.format(opp)}</span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
