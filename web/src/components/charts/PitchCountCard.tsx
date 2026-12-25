import { ScrollX } from '../ui/ScrollFade'
import { useState } from 'react'
import { Card } from '../ui/Card'
import { Select } from '../ui/Select'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { shortDate } from '../../lib/fmt'
import { seasonLabel, seasonOfDate } from '../../data/seasons'
import { seasonStarts, spansSeasons } from '../../data/timeScale'

export interface PitchGame { id: string; date: string; opponent: string }
export interface PitchOuting { pitches: number; /** some of his plate appearances have no pitches: the count is too low */ partial?: boolean; ip: string; r: number; k: number; bb: number }

/**
 * 每場用球數 (數據呈現改版 C): pick a pitcher, then one column a game of the season — a game he did not pitch stays as an
 * empty column, so the gaps between his outings show — and a dashed line where the team's daily maximum is. A click on a game
 * opens it. A few games share the card's width; a season scrolls, the newest first in sight.
 */
export function PitchCountCard({ pitchers, games, outings, dailyMax, onGame, id, className }: {
  pitchers: string[]; games: PitchGame[]; outings: Map<string, Map<string, PitchOuting>>; dailyMax: number; onGame?: (gameId: string) => void; id?: string; className?: string
}) {
  const [picked, setPicked] = useState('')
  const who = pitchers.includes(picked) ? picked : pitchers[0]
  const mine = who ? outings.get(who) : undefined
  const peak = Math.max(dailyMax * 1.1, ...games.map((g) => mine?.get(g.id)?.pitches ?? 0))
  const H = 150, TOP = 28, line = TOP + H + 2 - (dailyMax / peak) * H, col = 'flex-1 min-w-[3.4rem]'
  // (09/27 comes back every year: across seasons the first game of each has the season's name over its date)
  const dates = games.map((g) => g.date), first = spansSeasons(dates) ? seasonStarts(dates) : undefined
  return (
    <Card id={id} title={who ? `${who} 的每一場` : '每場用球數'} className={className} subtitle="沒投的場次留空；虛線是單日用球上限"
      action={pitchers.length > 1 ? <Select size="sm" label="投手" aria-label="選投手" value={who} onChange={(e) => setPicked(e.target.value)} options={pitchers.map((p) => ({ value: p, label: p }))} /> : undefined}>
      {!who || games.length === 0 ? <EmptyState title="還沒有投球紀錄" /> : (
        // (the limit's words stand at the end of its line, outside the part that scrolls: always in sight, never under a bar or its count)
        <div className="flex">
        <p className="m-0 shrink-0 w-12 h-0 text-[14px] leading-[17px] font-medium text-critical-text whitespace-nowrap" style={{ paddingTop: line - 16 }}>上限<br /><span className="figure">{dailyMax}</span> 球</p>
        <ScrollX key={who} fromEnd newest="[data-outing]" wrapClassName="flex-1">
          <div className="relative min-w-max" style={{ paddingTop: TOP }}>
            <div aria-hidden className="absolute left-0 right-0 border-t-2 border-dashed pointer-events-none border-critical" style={{ top: line }} />
            <div className="flex gap-1.5 items-end border-b border-border-strong" role="group" aria-label={`${who} 每場用球數`} style={{ height: H + 4 }}>
              {games.map((g) => {
                const o = mine?.get(g.id)
                const Tag = onGame && o ? 'button' : 'div'
                // (the count stands on the card's colour, so the limit's line does not run through it)
                return (
                  <Tag key={g.id} data-outing={o ? '' : undefined} role={onGame && o ? undefined : 'img'} {...(onGame && o ? { type: 'button' as const, onClick: () => onGame(g.id) } : {})} data-say={o ? `${shortDate(g.date)} 對 ${g.opponent}：${o.pitches} 球${o.partial ? '（沒記完）' : ''}、${o.ip} 局、失 ${o.r} 分、三振 ${o.k}、保送 ${o.bb}` : `${shortDate(g.date)} 沒投`}
                    aria-label={o ? `${g.date} 對 ${g.opponent}，${o.pitches} 球${o.partial ? '（沒記完）' : ''}、${o.ip} 局、失 ${o.r} 分` : `${g.date} 沒投`}
                    className={cx(col, 'h-full flex flex-col justify-end items-center bg-surface p-0 border-0', onGame && o && 'cursor-pointer hover:bg-surface-2')}>
                    {o && <>{o.partial ? <span className="relative shrink-0 bg-inherit text-[14px] text-ink-2 leading-none px-0.5 mb-1.5 whitespace-nowrap">沒記完</span> : <span className={cx('relative shrink-0 bg-inherit figure text-[20px] font-bold leading-none px-1 mb-1.5', o.pitches > dailyMax && 'text-critical-text')}>{o.pitches}</span>}<span data-bar className="shrink-0 w-3/5 min-w-8 max-w-[4.5rem]" style={{ height: o.pitches ? Math.max(3, (o.pitches / peak) * H) : 0, background: o.pitches > dailyMax ? 'var(--critical)' : o.partial ? 'var(--ours-pale)' : 'var(--ours)' }} /></>}
                  </Tag>
                )
              })}
            </div>
            <div className="flex gap-1.5 pt-1.5 text-center" aria-hidden>
              {games.map((g, i) => {
                const o = mine?.get(g.id)
                return <div key={g.id} className={cx(col, 'text-[14px] leading-[1.45]')}>{first && <div className="h-[1.45em] text-ink-2 whitespace-nowrap">{first[i] === i && seasonLabel(seasonOfDate(g.date))}</div>}<div className={cx('figure font-semibold', o ? 'text-ink' : 'text-ink-2')}>{shortDate(g.date)}</div>{o && <div className="text-ink-2 whitespace-nowrap"><span className="figure">{o.ip}</span> 局<br />失 <span className="figure">{o.r}</span></div>}</div>
              })}
            </div>
          </div>
        </ScrollX>
        </div>
      )}
    </Card>
  )
}
