import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Card } from '../ui/Card'
import { ScrollX } from '../ui/ScrollFade'
import { cx } from '../../lib/format'
import { f1, shortDate } from '../../lib/fmt'
import { resultText } from '../../data/stats'
import type { GameErrors } from '../../data/fieldingView'
import { byMonth, spansSeasons } from '../../data/timeScale'

/* px: the tallest bar, the room over it for the figures, a bar's figure, and how far the red dot reaches from its middle */
const H = 150, TOP = 34, FIG = 20, DOT = 6

/** One column: a game, or across seasons a month (its errors and unearned runs a game, so a 6-game month and a 2-game one compare). */
interface Col { id: string; us: number; unearned: number | null; label: string; /** the day alone, where the game before was in the same month */ day?: string; season?: string; aria: string; /** beside the title while the pointer is on it */ say?: string; divider?: boolean
  /** picked: what it is, and what opens it */ name: ReactNode; open?: () => void; openLabel: string }

/** A figure over the chart that is its key as well: `line` is how the chart draws it. */
const Key = ({ value, label, line }: { value: ReactNode; label: ReactNode; line: ReactNode }) => (
  <div>
    <span className="figure proportional-nums block text-[28px] @md/errors:text-[40px] font-bold leading-none text-ink">{value}</span>
    <span className="mt-1.5 flex items-center gap-1.5 text-[14px] leading-[1.5] text-ink-2 whitespace-nowrap">{line}{label}</span>
  </div>
)

/**
 * 每場失誤 (2026-12-04, the user's pick; redrawn 2026-12-24): one column a game with our errors over it, a dashed line at our average a game,
 * and on the same scale a red line of the unearned runs our pitchers gave up in each game (the user's own wish; its figures stand
 * under the dates). The other side's errors are not here: they are our batting's (打擊 → 怎麼上壘的). A click picks a game (the latest
 * until then), and 看這場 opens it. Under a 守位 filter there is no red line: no run can be put down to one position.
 */
export function ErrorsByGameCard({ games, onPick, onMonth, id, className }: { games: GameErrors[]; onPick?: (id: string) => void; onMonth?: (from: string, to: string) => void; id?: string; className?: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const n = games.length
  if (!n) return null
  const red = games.every((g) => g.unearned !== null)
  const total = games.reduce((a, g) => a + g.us, 0), unearned = games.reduce((a, g) => a + (g.unearned ?? 0), 0), avg = total / n
  // 長時間軸 (2026-12-04): across seasons one column a month, its errors and unearned runs a game; its button narrows the filter to it
  const monthly = spansSeasons(games.map((g) => g.date))
  const cols: Col[] = monthly
    ? byMonth(games, (g) => g.date).map((m) => {
      const k = m.items.length, e = m.items.reduce((a, g) => a + g.us, 0), u = m.items.reduce((a, g) => a + (g.unearned ?? 0), 0)
      const name = `${m.key.slice(0, 4)} 年 ${m.month} 月`
      return { id: m.key, us: e / k, unearned: red ? u / k : null, label: `${m.month}月`, season: m.seasonStart, divider: !!m.seasonStart,
        aria: `${name}：${k} 場，失誤 ${e}（每場 ${f1(e / k)}）${red ? `，非自責分 ${u}` : ''}`,
        name: <><span className="figure">{m.key.slice(0, 4)}/{m.month}</span><span className="text-ink-2"><span className="figure">{k}</span> 場　失誤 <span className="figure">{e}</span></span></>, open: onMonth && (() => onMonth(m.from, m.to)), openLabel: '只看這個月' }
    })
    : games.map((g, i) => ({ id: g.id, us: g.us, unearned: g.unearned, label: shortDate(g.date), day: i && games[i - 1].date.slice(0, 7) === g.date.slice(0, 7) ? String(Number(g.date.slice(8, 10))) : undefined,
      aria: `${g.date} 對 ${g.opponent}：失誤 ${g.us}${red ? `，非自責分 ${g.unearned}` : ''}，${resultText(g.result as never)}`,
      say: `${shortDate(g.date)} 對 ${g.opponent}：失誤 ${g.us}${red ? `，非自責分 ${g.unearned}` : ''}`,
      name: <><span className="figure">{shortDate(g.date)}</span><span className="truncate">對 {g.opponent}</span><span className="text-ink-2">{resultText(g.result as never)}</span></>, open: onPick && (() => onPick(g.id)), openLabel: '看這場' }))
  const fmt = (v: number) => (monthly ? f1(v) : String(v))
  // one scale for both: errors and unearned runs are counts of the same size
  const peak = Math.max(monthly ? 2 : 4, ...cols.flatMap((c) => [c.us, c.unearned ?? 0]))
  const y = (v: number) => TOP + H - (v / peak) * H
  const path = cols.map((c, i) => `${i + 0.5},${y(c.unearned ?? 0)}`).join(' ')
  /** a bar's figure stands on the bar, and over the red dot where the dot is in its way */
  const figureAt = (c: Col) => { const bar = y(c.us), dot = c.unearned === null ? Infinity : y(c.unearned); return (dot < bar + DOT + 2 && dot > bar - FIG - DOT - 4 ? Math.min(bar, dot - DOT) : bar) - FIG - 4 }
  // many games: narrower columns, and the month only where it changes, so a season of fifteen needs no scrolling on a desktop
  const dense = cols.length > 9
  const sel = cols.find((c) => c.id === picked) ?? cols[cols.length - 1]
  return (
    <Card id={id} title="每場失誤" className={className}
      subtitle={`${monthly ? '一欄一個月，數字是每場的。' : ''}${red ? '非自責分是失誤、捕逸造成的失分' : '只算篩選的守位，非自責分沒辦法分到守位'}`}>
      <div className="@container/errors">
      <div className="grid grid-cols-1 @md/errors:grid-cols-[auto_minmax(0,1fr)] gap-x-10">
        <div className="flex gap-x-10">
          <Key value={f1(avg)} label="每場平均" line={<span aria-hidden className="w-5 border-t-2 border-dashed border-ink" />} />
          {red && <Key value={unearned} label={<>非自責分<span className="text-ink-2">每場 <span className="figure">{f1(unearned / n)}</span></span></>} line={<span aria-hidden className="relative w-5 border-t-2 border-critical"><i className="absolute left-1/2 top-[-1px] -translate-x-1/2 -translate-y-1/2 size-2 rounded-full bg-critical" /></span>} />}
        </div>
        <div className="@md/errors:col-span-2 pt-4 flex">
          {red && <p aria-hidden className="m-0 shrink-0 w-[3.9rem] self-end text-[14px] leading-6 font-medium text-critical-text whitespace-nowrap" style={{ paddingBottom: monthly ? 24 : 0 }}>非自責分</p>}
          <ScrollX fromEnd wrapClassName="flex-1">
            <div className="relative w-full min-w-max">
              <div className="flex" role="group" aria-label={monthly ? '每月每場失誤' : '每場失誤'}>
                {cols.map((c, i) => {
                  const on = c.id === sel.id
                  return (
                    <button key={c.id} type="button" aria-label={c.aria} data-say={c.say ?? c.aria} aria-pressed={on} onClick={() => setPicked(c.id)}
                      className={cx('group/col relative flex-1 flex flex-col items-center p-0 border-0 rounded-none cursor-pointer', dense ? 'min-w-[2.75rem] @md/errors:min-w-[2.2rem]' : 'min-w-[2.5rem]', on ? 'bg-surface-2' : 'bg-transparent hover:bg-surface-2',
                        c.divider && i > 0 && 'before:absolute before:left-0 before:top-1 before:bottom-1 before:border-l before:border-dashed before:border-[var(--axis)]')}>
                      <span className="relative w-full border-b border-border-strong" style={{ height: TOP + H + 1 }}>
                        {c.us > 0 && <span data-bar="ours" className="absolute left-1/2 -translate-x-1/2 bottom-0 w-3/5 max-w-14" style={{ height: (c.us / peak) * H, background: 'var(--ours)' }} />}
                        <span className={cx('absolute z-[3] left-1/2 -translate-x-1/2 figure font-bold leading-none text-ink px-1', on ? 'bg-surface-2' : 'bg-surface group-hover/col:bg-surface-2', dense ? 'text-[17px]' : 'text-[20px]')} style={{ top: figureAt(c) }}>{fmt(c.us)}</span>
                        {c.unearned !== null && <span aria-hidden data-dot={c.unearned} className="absolute z-[2] left-1/2 -translate-x-1/2 -translate-y-1/2 size-2 rounded-full bg-critical ring-2 ring-surface" style={{ top: y(c.unearned) }} />}
                      </span>
                      <span className={cx('figure h-6 leading-6 whitespace-nowrap', 'text-[12px] @md/errors:text-[14px]', on ? 'font-bold text-ink' : 'font-semibold text-ink-2')}>{dense && c.day ? <><span className="@md/errors:hidden">{c.label}</span><span className="hidden @md/errors:inline">{c.day}</span></> : c.label}</span>
                      {red && <span className={cx('figure h-6 text-[14px] leading-6 font-semibold', c.unearned ? 'text-critical-text' : 'text-ink-2')}>{fmt(c.unearned ?? 0)}</span>}
                      {monthly && <span className="h-6 text-[14px] leading-6 text-ink font-medium whitespace-nowrap">{c.season}</span>}
                    </button>
                  )
                })}
              </div>
              <svg aria-hidden className="absolute z-[1] left-0 top-0 w-full pointer-events-none overflow-visible" style={{ height: TOP + H }} viewBox={`0 0 ${cols.length} ${TOP + H}`} preserveAspectRatio="none">
                {/* (a hair of the card's colour round the red, or on an amber bar it is lost) */}
                {red && <polyline points={path} fill="none" stroke="var(--surface)" strokeWidth="5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
                <line x1="0" x2={cols.length} y1={y(avg)} y2={y(avg)} stroke="var(--ink)" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                {red && <polyline points={path} fill="none" stroke="var(--critical)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
              </svg>
            </div>
          </ScrollX>
        </div>
        {/* (on a wide card at the right of the figures, over the chart; on a phone under it) */}
        <p data-picked={sel.id} className="m-0 min-w-0 @max-md/errors:mt-2 @max-md/errors:min-h-11 flex items-center gap-x-2.5 @md/errors:col-start-2 @md/errors:row-start-1 @md/errors:flex-col @md/errors:items-end @md/errors:justify-end text-[17px] leading-[1.4] text-ink">
          <span className="min-w-0 max-w-full flex items-baseline gap-x-2.5 font-medium whitespace-nowrap">{sel.name}</span>
          {sel.open && <button type="button" className="tap-44 print:hidden @max-md/errors:ml-auto shrink-0 inline-flex items-center gap-0.5 p-0 bg-transparent text-[14px] leading-[1.5] font-semibold text-ink cursor-pointer hover:underline underline-offset-4" onClick={sel.open}>{sel.openLabel}<ChevronRight aria-hidden className="size-4 -mr-1" /></button>}
        </p>
      </div>
      </div>
    </Card>
  )
}
