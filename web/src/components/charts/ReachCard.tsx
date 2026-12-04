import type { ReactNode } from 'react'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { f3 } from '../../lib/fmt'
import type { ReachSummary } from '../../data/reach'

const SEG = [
  { key: 'hits', label: '安打', color: 'var(--series-1)', ink: 'var(--accent-ink)' },
  { key: 'walks', label: '保送・觸身', color: 'color-mix(in oklab, var(--series-1) 40%, var(--surface))', ink: 'var(--ink)' },
  { key: 'roe', label: '失誤上壘', color: 'var(--series-5)', ink: '#fff' },
] as const

function Tile({ value, label, note }: { value: ReactNode; label: string; note?: string }) {
  return (
    <div className="rounded-xl border border-border px-3 py-2 min-w-0">
      <b className="block text-[22px] leading-tight font-semibold tabular-nums text-ink">{value}</b>
      <span className="block text-[12px] text-ink-2">{label}</span>
      {note && <span className="block text-[12px] text-muted truncate">{note}</span>}
    </div>
  )
}

/** 怎麼上壘的 (打擊, 2026-12-04): every time our batters got on, split 安打 / 保送・觸身 / 失誤上壘, with 上壘率 with and
 *  without the errors, the runs the other side's errors gave us, and who reached on an error. */
export function ReachCard({ data, onPlayer, id, className }: { data: ReachSummary; onPlayer?: (name: string) => void; id?: string; className?: string }) {
  const top = data.byBatter.slice(0, 5)
  const rest = data.byBatter.slice(5)
  return (
    <Card id={id} title="怎麼上壘的" className={className}
      subtitle="上壘率照規則不算失誤上壘（ROE）；「算進失誤」＝（安打＋保送＋觸身＋失誤上壘）÷ 上壘率的分母。對手非自責分：照規則 9.16 把每個半局當作沒有失誤和捕逸重演一次，沒在三出局前回來的分。">
      {data.times === 0 ? <EmptyState title="還沒有上壘" /> : (
        <div className="figure-body flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Tile value={data.times} label="次上壘" note={`${data.pa} 打席`} />
            <Tile value={f3(data.obp)} label="上壘率" />
            <Tile value={f3(data.obpWithErrors)} label="算進失誤" />
            <Tile value={data.giftRuns} label="對手非自責分" note="失誤送的分" />
          </div>
          <div className="flex h-8 rounded-lg overflow-hidden gap-0.5" role="img" aria-label={SEG.map((s) => `${s.label} ${data[s.key]}`).join('、')}>
            {SEG.map((s) => data[s.key] > 0 && (
              <span key={s.key} className="flex items-center justify-center text-[13px] font-bold tabular-nums overflow-hidden whitespace-nowrap" style={{ flex: data[s.key], background: s.color, color: s.ink }}>{data[s.key]}</span>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 text-[12px] text-ink-2">
            {SEG.map((s) => (
              <span key={s.key} className="flex flex-col min-w-0">
                <span className="truncate"><i className="inline-block size-2.5 rounded-[3px] mr-1.5 align-[-1px]" style={{ background: s.color }} />{s.label}</span>
                <span><b className="text-[17px] text-ink tabular-nums">{data[s.key]}</b> <span className="text-muted tabular-nums">{Math.round((data[s.key] / data.times) * 100)}%</span></span>
              </span>
            ))}
          </div>
          {top.length > 0 && (
            <div>
              <h3 className="text-[13px] font-semibold mb-1">靠失誤上壘</h3>
              <ul className="border-t border-border">
                {top.map((b) => {
                  const Tag = onPlayer ? 'button' : 'span'
                  return (
                    <li key={b.name} className="border-b border-border">
                      <Tag {...(onPlayer ? { type: 'button' as const, onClick: () => onPlayer(b.name) } : {})} className={cx('w-full grid grid-cols-[minmax(0,1fr)_auto_2.5rem] gap-2 items-center h-8 text-[13px] text-left bg-transparent', onPlayer && 'cursor-pointer hover:bg-surface-2')}>
                        <span className="truncate">{b.name}</span>
                        <span className="flex gap-0.5" aria-hidden>{Array.from({ length: Math.min(b.roe, 8) }, (_, i) => <i key={i} className="size-2 rounded-full" style={{ background: 'var(--series-5)' }} />)}</span>
                        <b className="text-right tabular-nums">{b.roe}</b>
                      </Tag>
                    </li>
                  )
                })}
                {rest.length > 0 && (
                  <li className="grid grid-cols-[minmax(0,1fr)_2.5rem] gap-2 items-center h-8 text-[13px] text-muted border-b border-border">
                    <span>其他 {rest.length} 人</span><b className="text-right tabular-nums font-normal">{rest.reduce((a, b) => a + b.roe, 0)}</b>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
