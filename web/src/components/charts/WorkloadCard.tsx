import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'

export interface WorkloadSeg { gameId: string; date: string; opponent: string; pitches: number }
export interface WorkloadRow { name: string; total: number; ipText: string; segs: WorkloadSeg[] }

/** 誰投了多少 (數據呈現改版 A): one bar a pitcher — the season's pitches — cut into one segment a game, so the reader sees who carried the staff and in how many outings. */
export function WorkloadCard({ rows, onPick, onGame, id, className }: { rows: WorkloadRow[]; onPick?: (name: string) => void; onGame?: (gameId: string) => void; id?: string; className?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.total))
  const all = rows.reduce((a, r) => a + r.total, 0)
  const top = rows[0]
  return (
    <Card id={id} title="誰投了多少" subtitle="長條是整季用球數，每一段是一場（點一段看那場，點名字看投手）；用球數不含沒記球數的打席" className={className}>
      {rows.length === 0 ? <EmptyState title="還沒有投球紀錄" /> : (
        <>
          <div className="figure" role="list" aria-label="每位投手整季用球數">
            {rows.map((r) => (
              <div key={r.name} role="listitem" className="grid grid-cols-[4.5rem_minmax(0,1fr)_8.5rem] gap-x-3 items-center h-10 border-t border-border first:border-t-0 text-[14px]" aria-label={`${r.name}：${r.total} 球、${r.segs.length} 場`}>
                <button type="button" onClick={() => onPick?.(r.name)} className={cx('text-left truncate bg-transparent p-0', onPick && 'cursor-pointer hover:underline')} style={{ fontFamily: 'var(--font-sans)' }}>{r.name}</button>
                <span className="flex gap-[2px] h-[18px]" style={{ width: `${(r.total / max) * 100}%` }}>
                  {r.segs.map((g, i) => (
                    <button key={g.gameId} type="button" title={`${g.date.slice(5).replace('-', '/')} 對 ${g.opponent}：${g.pitches} 球`} aria-label={`${g.date} 對 ${g.opponent}，${g.pitches} 球`} onClick={() => onGame?.(g.gameId)}
                      className={cx('h-full first:rounded-l-[4px] last:rounded-r-[4px] p-0 border-0', onGame && 'cursor-pointer hover:brightness-95')} style={{ flex: g.pitches, background: i % 2 ? 'color-mix(in srgb, var(--accent) 62%, var(--surface))' : 'var(--accent)' }} />
                  ))}
                </span>
                <span className="text-ink-2 text-[13px]"><b className="text-ink">{r.total}</b> 球・{r.ipText} 局</span>
              </div>
            ))}
          </div>
          {top && all > 0 && rows.length > 1 && <p className="text-[13px] text-ink-2 mt-3 mb-0">{top.name} 一人投了 <b className="text-ink">{Math.round((100 * top.total) / all)}%</b> 的球，分 {top.segs.length} 場。</p>}
        </>
      )}
    </Card>
  )
}
