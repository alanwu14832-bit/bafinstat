import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'

export interface DiffGame { id: string; date: string; opponent: string; us: number; opp: number; result: string }

/**
 * 逐場得失分 (數據呈現改版 A): one column a game; a win's margin stands above the line in the team colour, a loss's below it in
 * the cool grey-blue, the score written at the end of the bar. Click a game to open it.
 */
export function GameDiffCard({ games, onPick, title = '逐場得失分差', id, className }: { games: DiffGame[]; onPick?: (g: DiffGame) => void; title?: string; id?: string; className?: string }) {
  const max = Math.max(1, ...games.map((g) => Math.abs(g.us - g.opp)))
  const H = 78 // px each side of the line
  return (
    <Card id={id} title={title} subtitle="一欄一場；往上是贏的分數差（我隊色），往下是輸的分數差；長條旁是比數，點一場看那一場" className={className}>
      {games.length === 0 ? <EmptyState title="還沒有比賽" /> : (
        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <div className="flex gap-1.5 min-w-max" role="group" aria-label={title}>
            {games.map((g) => {
              const d = g.us - g.opp
              const h = d === 0 ? 3 : Math.max(6, (Math.abs(d) / max) * H)
              const Tag = onPick ? 'button' : 'div'
              return (
                <Tag key={g.id} role={onPick ? undefined : 'img'} {...(onPick ? { type: 'button' as const, onClick: () => onPick(g) } : {})} title={`${g.date.slice(5).replace('-', '/')} 對 ${g.opponent}　${g.us} 比 ${g.opp}`}
                  aria-label={`${g.date} 對 ${g.opponent}，${g.us} 比 ${g.opp}，${d > 0 ? '贏' : d < 0 ? '輸' : '和'} ${Math.abs(d)} 分`}
                  className={cx('flex flex-col items-center w-[2.6rem] bg-transparent rounded-lg py-1', onPick && 'cursor-pointer hover:bg-surface-2')}>
                  <span className="flex flex-col justify-end items-center" style={{ height: H + 18 }}>
                    {d >= 0 && <><span className="figure-body text-[11px] text-ink-2 leading-4">{g.us}-{g.opp}</span><span className="w-5 rounded-t-[4px]" style={{ height: h, background: d > 0 ? 'var(--accent)' : 'var(--series-2)' }} /></>}
                  </span>
                  <span className="w-full h-px bg-border" aria-hidden />
                  <span className="flex flex-col justify-start items-center" style={{ height: H + 18 }}>
                    {d < 0 && <><span className="w-5 rounded-b-[4px]" style={{ height: h, background: 'var(--series-7)' }} /><span className="figure-body text-[11px] text-ink-2 leading-4">{g.us}-{g.opp}</span></>}
                  </span>
                  <span className="figure-body text-[11px] text-muted mt-0.5">{g.date.slice(5).replace('-', '/')}</span>
                </Tag>
              )
            })}
          </div>
        </div>
      )}
    </Card>
  )
}
