import { useState, type ReactNode } from 'react'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { ScrollX } from '../ui/ScrollFade'
import { cx } from '../../lib/format'
import { f1, shortDate } from '../../lib/fmt'
import { resultText } from '../../data/stats'
import type { GameErrors } from '../../data/fieldingView'

function Tile({ value, label, note }: { value: ReactNode; label: string; note?: string }) {
  return (
    <div className="rounded-xl border border-border px-3 py-2 min-w-0">
      <b className="block text-[22px] leading-tight font-semibold tabular-nums text-ink">{value}</b>
      <span className="block text-[12px] text-ink-2">{label}</span>
      {note && <span className="block text-[12px] text-muted truncate">{note}</span>}
    </div>
  )
}

const H = 150
const TOP = 22
const ROW = 18

/**
 * 每場失誤 (2026-12-04, the user's pick): one column a game with our errors on top of it, a dashed line at our average a
 * game, and the unearned runs our pitchers gave up under each game. The other side's errors are not here (they are our
 * batting's: 打擊 → 怎麼上壘的). A click picks a game; its card opens the game.
 */
export function ErrorsByGameCard({ games, usName, onPick, id, className }: { games: GameErrors[]; usName: string; onPick?: (id: string) => void; id?: string; className?: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const n = games.length
  const total = games.reduce((a, g) => a + g.us, 0)
  const unearned = games.reduce((a, g) => a + g.unearned, 0)
  const avg = n ? total / n : 0
  const peak = Math.max(4, ...games.map((g) => g.us)) * 1.08
  const recent = games.slice(-5)
  const before = games.slice(0, -5)
  const pick = games.find((g) => g.id === picked)
  const y = (v: number) => TOP + H - (v / peak) * H
  return (
    <Card id={id} title="每場失誤" className={className} subtitle="每一場我們的失誤次數；虛線是整季每場平均；下面一排是我們投手那場失掉的非自責分（失誤、捕逸造成的失分）"
      action={<span className="text-[12px] text-ink-2 inline-flex gap-3 flex-wrap justify-end">
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] inline-block" style={{ background: 'var(--series-1)' }} />{usName}</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-3.5 border-t-2 border-dashed border-muted inline-block" />每場平均</span>
      </span>}>
      {n === 0 ? <EmptyState title="還沒有比賽" /> : (
        <div className="figure-body flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <Tile value={f1(avg)} label="每場失誤" note={`整季 ${total}`} />
            {before.length >= 3
              ? <Tile value={f1(recent.reduce((a, g) => a + g.us, 0) / recent.length)} label="近 5 場每場" note={`之前 ${before.length} 場 ${f1(before.reduce((a, g) => a + g.us, 0) / before.length)}`} />
              : <Tile value={Math.max(...games.map((g) => g.us))} label="單場最多" />}
            <Tile value={unearned} label="非自責分" note={`每場 ${f1(unearned / n)}`} />
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
            <div className="flex flex-col justify-end text-[11px] text-muted" style={{ paddingBottom: 0 }} aria-hidden>
              <span style={{ height: ROW }} className="leading-[18px]">非自責</span>
            </div>
            <ScrollX>
              <div className="relative w-full min-w-max">
                <div className="absolute left-0 right-0 border-t border-dashed border-muted pointer-events-none" style={{ top: y(avg) }} />
                <div className="flex" role="group" aria-label="每場失誤">
                  {games.map((g) => {
                    const on = g.id === picked
                    const label = `${g.date} 對 ${g.opponent}：失誤 ${g.us}，非自責分 ${g.unearned}，${resultText(g.result as never)}`
                    return (
                      <button key={g.id} type="button" aria-label={label} aria-pressed={on} title={label} onClick={() => setPicked(on ? null : g.id)}
                        className={cx('relative flex-1 min-w-[2.4rem] flex flex-col items-center bg-transparent p-0 border-0 rounded-md cursor-pointer', on ? 'bg-accent-soft' : 'hover:bg-surface-2')}>
                        <span className="relative w-full" style={{ height: TOP + H }}>
                          <span className={cx('absolute left-1/2 -translate-x-1/2 text-[12px] tabular-nums text-ink', on ? 'font-bold' : 'font-medium')} style={{ top: y(g.us) - 17 }}>{g.us}</span>
                          {g.us > 0 && <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-3.5 rounded-t-[4px]" style={{ height: (g.us / peak) * H, background: 'var(--series-1)', opacity: on || !pick ? 1 : 0.7 }} />}
                        </span>
                        <span className="w-full border-t border-border" />
                        <span className="text-[11px] text-ink-2 tabular-nums leading-[18px] whitespace-nowrap" style={{ height: ROW }}>{shortDate(g.date)}</span>
                        <span className={cx('text-[12px] tabular-nums leading-[18px]', g.unearned ? 'font-semibold' : 'text-muted')} style={{ height: ROW, color: g.unearned ? 'var(--critical-text)' : undefined }}>{g.unearned}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </ScrollX>
          </div>
          {pick && (
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 items-baseline rounded-xl border px-3 py-2 text-[13px]" style={{ borderColor: 'var(--series-1)' }}>
              <div className="col-span-2 flex justify-between gap-2 font-semibold">
                <span>{shortDate(pick.date)} {pick.opponent}　{resultText(pick.result as never)}</span>
                {onPick && <button type="button" className="text-accent-text font-medium bg-transparent border-0 p-0 cursor-pointer tap-44" onClick={() => onPick(pick.id)}>看這場 ›</button>}
              </div>
              <span className="text-ink-2">失誤</span><b className="tabular-nums">{pick.us}</b>
              <span className="text-ink-2">非自責分</span><b className="tabular-nums">{pick.unearned}</b>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
