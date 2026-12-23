import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { f3 } from '../../lib/fmt'
import type { ReachSummary } from '../../data/reach'

/** 對手失誤 (打擊, 2026-12-04; its bar moved into 「N 個打席」 on 2026-12-24): how often the other side's error put us on, 上壘率 with
 *  those counted, the runs they gave us, and who reached on one. */
export function ReachCard({ data, onPlayer, id, className }: { data: ReachSummary; onPlayer?: (name: string) => void; id?: string; className?: string }) {
  const top = data.byBatter.slice(0, 6), rest = data.byBatter.slice(6)
  const facts = [{ label: '失誤上壘', value: String(data.roe) }, { label: '算進失誤的上壘率', value: f3(data.obpWithErrors) }, { label: '對手非自責分', value: String(data.giftRuns) }]
  return (
    <Card id={id} title="對手失誤" className={className} bodyClassName="@container"
      subtitle="上壘率不算失誤上壘（ROE）；「算進失誤」＝（安打＋保送＋觸身＋失誤上壘）÷ 上壘率的分母。對手非自責分依規則 9.16。">
      {data.times === 0 ? <EmptyState title="還沒有上壘" /> : (
        <div className="grid grid-cols-1 @3xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] gap-x-12 gap-y-5 items-start">
          <dl className="flex justify-between gap-3 max-w-[34rem]">
            {facts.map((f) => <div key={f.label} className="flex flex-col-reverse justify-end min-w-0"><dt className="text-[14px] text-ink-2 leading-snug whitespace-nowrap">{f.label}</dt><dd className="figure m-0 text-[28px] md:text-[40px] font-bold leading-tight">{f.value}</dd></div>)}
          </dl>
          {top.length > 0 && (
            <ul aria-label="靠失誤上壘" className="@3xl:columns-2 gap-x-10">
              {top.map((b) => {
                const Tag = onPlayer ? 'button' : 'span'
                return (
                  <li key={b.name} className="border-t border-border-strong break-inside-avoid">
                    <Tag {...(onPlayer ? { type: 'button' as const, onClick: () => onPlayer(b.name) } : {})} aria-label={onPlayer ? `${b.name}：靠失誤上壘 ${b.roe} 次` : undefined} className={cx('w-full grid grid-cols-[minmax(0,1fr)_auto_2.5rem] gap-2 items-center h-[42px] text-left bg-transparent', onPlayer && 'cursor-pointer hover:bg-surface-2')}>
                      <span className="font-display font-bold text-[17px] md:text-[20px] truncate">{b.name}</span>
                      <span className="flex gap-1" aria-hidden>{Array.from({ length: Math.min(b.roe, 8) }, (_, i) => <i key={i} className="size-3" style={{ background: 'var(--theirs)' }} />)}</span>
                      <span className="figure text-right text-[20px] font-bold">{b.roe}</span>
                    </Tag>
                  </li>
                )
              })}
              {rest.length > 0 && (
                <li className="grid grid-cols-[minmax(0,1fr)_2.5rem] gap-2 items-center h-[42px] text-[14px] text-ink-2 border-t border-border-strong">
                  <span>其他 {rest.length} 人</span><span className="figure text-right text-[17px] font-semibold">{rest.reduce((a, b) => a + b.roe, 0)}</span>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
