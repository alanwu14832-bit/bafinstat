import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { bySeason, spansSeasons } from '../../data/timeScale'

export interface WorkloadSeg { gameId: string; date: string; opponent: string; pitches: number }
export interface WorkloadRow { name: string; total: number; ipText: string; segs: WorkloadSeg[] }

/** 誰投了多少 (數據呈現改版 A): one bar a pitcher — the season's pitches — cut into one segment a game, so the reader sees who carried the staff and in how many outings.
 *  長時間軸 (2026-12-04): when the games cover more than one season, one segment a season (a click narrows the filter to it, `onSeason`). */
export function WorkloadCard({ rows, onPick, onGame, onSeason, id, className }: { rows: WorkloadRow[]; onPick?: (name: string) => void; onGame?: (gameId: string) => void; onSeason?: (from: string, to: string) => void; id?: string; className?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.total))
  const seasonal = spansSeasons(rows.flatMap((r) => r.segs.map((g) => g.date)))
  // the segments to draw: a game each, or across seasons a season each
  const parts = (r: WorkloadRow) => (seasonal
    ? bySeason(r.segs, (g) => g.date).map((b) => {
      const p = b.items.reduce((a, g) => a + g.pitches, 0)
      const label = `${b.label}：${b.items.length} 場、${p} 球`
      return { key: String(b.season), pitches: p, title: label, label, onClick: onSeason && b.from ? () => onSeason(b.from, b.to) : undefined }
    })
    : r.segs.map((g) => ({ key: g.gameId, pitches: g.pitches, title: `${g.date.slice(5).replace('-', '/')} 對 ${g.opponent}：${g.pitches} 球`, label: `${g.date} 對 ${g.opponent}，${g.pitches} 球`, onClick: onGame ? () => onGame(g.gameId) : undefined })))
  return (
    <Card id={id} title="誰投了多少" className={className}
      subtitle={seasonal
        ? '長條是這段期間的用球數，跨了不只一季，每一段是一季（點一段只看那一季，點名字看投手）；用球數不含沒記球數的打席'
        : '長條是整季用球數，每一段是一場（點一段看那場，點名字看投手）；用球數不含沒記球數的打席'}>
      {rows.length === 0 ? <EmptyState title="還沒有投球紀錄" /> : (
        <>
          <div className="figure-body" role="list" aria-label={seasonal ? '每位投手各季用球數' : '每位投手整季用球數'}>
            {rows.map((r) => (
              <div key={r.name} role="listitem" className="grid grid-cols-[4.5rem_minmax(0,1fr)_8.5rem] gap-x-3 items-center h-10 border-t border-border first:border-t-0 text-[14px]" aria-label={`${r.name}：${r.total} 球、${r.segs.length} 場`}>
                <button type="button" onClick={() => onPick?.(r.name)} className={cx('text-left truncate bg-transparent p-0', onPick && 'cursor-pointer hover:underline')} >{r.name}</button>
                <span className="flex gap-[2px] h-[18px]" style={{ width: `${(r.total / max) * 100}%` }}>
                  {parts(r).map((g, i) => (
                    <button key={g.key} type="button" title={g.title} aria-label={g.label} onClick={g.onClick}
                      className={cx('h-full first:rounded-l-[4px] last:rounded-r-[4px] p-0 border-0', g.onClick && 'cursor-pointer hover:brightness-95')} style={{ flex: g.pitches, background: i % 2 ? 'color-mix(in srgb, var(--accent) 62%, var(--surface))' : 'var(--accent)' }} />
                  ))}
                </span>
                <span className="text-ink-2 text-[13px]"><b className="text-ink">{r.total}</b> 球・{r.ipText} 局</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}
