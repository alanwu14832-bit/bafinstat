import { ScrollX } from '../ui/ScrollFade'
import { useState } from 'react'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { paAtBats, paSummary, type PaCell } from '../../data/playerView'
import { monthDay } from '../../lib/dates'

export interface PaGame { id: string; date: string; opponent: string; text: string }

const sq = (c: PaCell) => c.kind === 'hit' ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : c.kind === 'reach' ? { background: 'var(--surface)', boxShadow: 'inset 0 0 0 2px var(--accent)', color: 'var(--accent-text)' } : { background: 'var(--surface-2)', color: 'var(--muted)' }

/**
 * 每一場的每一個打席 (數據呈現改版 C): one column a game, one square a plate appearance from the bottom up — filled for a hit
 * (安 二 三 全), outlined for reaching without one (保 觸 失 選), grey for an out (振 for a strikeout). A click on a game shows
 * that day's plate appearances beside the grid.
 */
export function PaGridCard({ games, cells, onGame, id, className }: { games: PaGame[]; cells: Map<string, PaCell[]>; onGame?: (gameId: string) => void; id?: string; className?: string }) {
  const [picked, setPicked] = useState('')
  const shown = games.filter((g) => (cells.get(g.id) ?? []).length > 0)
  const sel = shown.find((g) => g.id === picked) ?? shown[shown.length - 1]
  const selCells = sel ? cells.get(sel.id) ?? [] : []
  const tallest = Math.max(1, ...shown.map((g) => (cells.get(g.id) ?? []).length))
  return (
    <Card id={id} title="每一場的每一個打席" className={className} subtitle="一格一個打席，由下往上：實心是安打（安 二 三 全），框線是保送、觸身、失誤、野選上壘，灰色是出局（振＝三振、殺＝雙殺、飛＝犧飛、犧＝犧觸）">
      {shown.length === 0 ? <EmptyState title="還沒有打席紀錄" /> : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-x-8 gap-y-4">
          <ScrollX fromEnd wrapClassName="-mx-0.5">
            {/* (room for the ring round the picked game: the row clips what stands outside it) */}
            <div className="flex gap-1 sm:gap-1.5 min-w-max p-0.5" role="group" aria-label="每場打席">
              {shown.map((g) => {
                const c = cells.get(g.id) ?? []
                const on = sel?.id === g.id
                const h = c.filter((x) => x.kind === 'hit').length
                return (
                  <button key={g.id} type="button" aria-pressed={on} onClick={() => setPicked(g.id)} aria-label={`${g.date} 對 ${g.opponent}：${paSummary(c)}`}
                    className={cx('w-[3.4rem] flex flex-col items-center gap-1.5 py-2 rounded-xl cursor-pointer border-0 bg-transparent', on ? 'bg-accent-soft ring-[1.5px] ring-[var(--accent)]' : 'hover:bg-surface-2')}>
                    <span className="flex flex-col-reverse gap-1 justify-start" style={{ height: tallest * 34 }}>
                      {c.map((x, i) => <span key={i} data-say={`${monthDay(g.date)}　${x.inning} 局 ${x.result}`} className="size-[30px] rounded-[7px] grid place-items-center text-[12px] font-bold" style={sq(x)}>{x.label}</span>)}
                    </span>
                    <b className="figure-body text-[14px]">{h}-{paAtBats(c)}</b>
                    <span className="figure-body text-[12px] text-ink-2">{monthDay(g.date)}</span>
                    <span className="text-[11px] text-muted truncate max-w-full" >{g.opponent}</span>
                  </button>
                )
              })}
            </div>
          </ScrollX>
          {sel && (
            <aside aria-live="polite" className="min-w-0 lg:border-l lg:border-border lg:pl-6 flex flex-col gap-2">
              <div><span className="text-[12px] text-muted">選到的場次</span>
                <h3 className="m-0 text-[17px] text-ink">{monthDay(sel.date)} 對 {sel.opponent} <span className="figure-body text-[14px] text-ink-2 font-medium">{sel.text}</span></h3>
                <span className="figure-body text-[13px] text-ink-2">{paSummary(selCells)}</span></div>
              <ul className="m-0 p-0 list-none">
                {selCells.map((x, i) => (
                  <li key={i} className="grid grid-cols-[1.9rem_minmax(0,1fr)_auto] gap-x-3 items-center py-2 border-t border-border first:border-t-0">
                    <span className="size-[30px] rounded-[7px] grid place-items-center text-[12px] font-bold" style={sq(x)}>{x.label}</span>
                    <span className="text-[14px] leading-snug">{x.result}<br /><span className="figure-body text-[12px] text-muted">{x.inning} 局{x.pitches ? `・${x.pitches} 球` : ''}</span></span>
                    {x.rbi > 0 ? <span className="text-[12px] font-semibold px-2 h-5 inline-flex items-center rounded-full bg-accent-soft text-accent-text">{x.rbi} 打點</span> : <span />}
                  </li>
                ))}
              </ul>
              {onGame && <button type="button" onClick={() => onGame(sel.id)} className="tap-44 self-start text-[13px] text-accent-text hover:underline cursor-pointer bg-transparent p-0">打開這一場 →</button>}
            </aside>
          )}
        </div>
      )}
    </Card>
  )
}
