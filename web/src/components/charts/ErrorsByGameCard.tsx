import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { resultText } from '../../data/stats'
import type { GameErrors } from '../../data/fieldingView'

/** 每場失誤 (數據呈現改版 B): both sides' errors in each game side by side, with the unearned runs our pitchers gave up and the result. */
export function ErrorsByGameCard({ games, usName, oppName = '對手', onPick, note, id, className }: { games: GameErrors[]; usName: string; oppName?: string; onPick?: (id: string) => void; note?: string | null; id?: string; className?: string }) {
  const max = Math.max(1, ...games.flatMap((g) => [g.us, g.opp]))
  const tot = games.reduce((a, g) => ({ us: a.us + g.us, opp: a.opp + g.opp, un: a.un + g.unearned }), { us: 0, opp: 0, un: 0 })
  return (
    <Card id={id} title="每場失誤" className={className} subtitle="每一場兩邊各失誤幾次，右邊是我們投手失掉的非自責分（失誤造成的失分）；點一場看那一場"
      action={<span className="text-[12px] text-ink-2 inline-flex gap-3"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] inline-block" style={{ background: 'var(--accent)' }} />{usName}</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] inline-block" style={{ background: 'var(--series-2)' }} />{oppName}</span></span>}>
      {games.length === 0 ? <EmptyState title="還沒有比賽" /> : (
        <div className="figure" role="group" aria-label="每場失誤">
          {games.map((g) => {
            const Tag = onPick ? 'button' : 'div'
            return (
              <Tag key={g.id} role={onPick ? undefined : 'img'} {...(onPick ? { type: 'button' as const, onClick: () => onPick(g.id) } : {})} aria-label={`${g.date} 對 ${g.opponent}：${usName} 失誤 ${g.us}，${oppName} 失誤 ${g.opp}，非自責分 ${g.unearned}，${resultText(g.result as never)}`}
                className={cx('w-full grid grid-cols-[6.5rem_minmax(0,1fr)_0.5rem_minmax(0,1fr)_6.5rem] gap-x-2 items-center h-9 border-t border-border first:border-t-0 text-[13px] text-left bg-transparent', onPick && 'cursor-pointer hover:bg-surface-2')}>
                <span><b className="text-ink">{g.date.slice(5).replace('-', '/')}</b> <span className="text-ink-2" style={{ fontFamily: 'var(--font-sans)' }}>{g.opponent}</span></span>
                <span className="flex items-center justify-end gap-1.5"><b>{g.us}</b><span className="h-3.5 rounded-l-[4px]" style={{ width: `${(g.us / max) * 70}%`, background: 'var(--accent)' }} /></span>
                <span />
                <span className="flex items-center gap-1.5"><span className="h-3.5 rounded-r-[4px]" style={{ width: `${(g.opp / max) * 70}%`, background: 'var(--series-2)' }} /><span className="text-ink-2">{g.opp}</span></span>
                <span className="text-right text-ink-2">{g.unearned ? <>非自責 <b className="text-ink">{g.unearned}</b></> : '—'} <span className="text-[11px] ml-1 text-muted">{resultText(g.result as never)}</span></span>
              </Tag>
            )
          })}
          <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_0.5rem_minmax(0,1fr)_6.5rem] gap-x-2 items-center h-10 border-t-2 border-border text-[13px]">
            <b>整季</b><span className="text-right font-bold">{tot.us}</span><span /><span className="text-ink-2">{tot.opp}</span><span className="text-right text-ink-2">非自責 <b className="text-ink">{tot.un}</b></span>
          </div>
          {note && <p className="text-[13px] text-ink-2 mt-2 mb-0">{note}</p>}
        </div>
      )}
    </Card>
  )
}
