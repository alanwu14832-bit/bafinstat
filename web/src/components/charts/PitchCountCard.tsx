import { ScrollX } from '../ui/ScrollFade'
import { useState } from 'react'
import { Card } from '../ui/Card'
import { Select } from '../ui/Select'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'
import { shortDate } from '../../lib/fmt'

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
  const H = 150, limit = (dailyMax / peak) * H
  // the limit's words stand on its line; with an outing whose bar or count reaches up there, in a row of their own over the chart
  const crowded = games.some((g) => ((mine?.get(g.id)?.pitches ?? 0) / peak) * H > limit - 28)
  const TOP = crowded ? 54 : 28, col = 'flex-1 min-w-[3.4rem]'
  return (
    <Card id={id} title={who ? `${who} 的每一場` : '每場用球數'} className={className} subtitle="沒投的場次留空；虛線是單日用球上限"
      action={pitchers.length > 1 ? <Select size="sm" label="投手" aria-label="選投手" value={who} onChange={(e) => setPicked(e.target.value)} options={pitchers.map((p) => ({ value: p, label: p }))} /> : undefined}>
      {!who || games.length === 0 ? <EmptyState title="還沒有投球紀錄" /> : (
        // (the words are not in the part that scrolls: they stay in sight, clear of the fade at its edge)
        <div className="relative">
        <span className="absolute left-0 z-[4] text-[14px] leading-6 font-medium text-critical-text pointer-events-none" style={{ top: crowded ? 0 : TOP + H - limit - 24 }}>上限 <span className="figure">{dailyMax}</span> 球</span>
        <ScrollX fromEnd>
          <div className="relative min-w-max" style={{ paddingTop: TOP }}>
            <div aria-hidden className="absolute left-0 right-0 border-t-2 border-dashed pointer-events-none border-critical" style={{ top: TOP + H + 2 - limit }} />
            <div className="flex gap-1.5 items-end border-b border-border-strong" role="group" aria-label={`${who} 每場用球數`} style={{ height: H + 4 }}>
              {games.map((g) => {
                const o = mine?.get(g.id)
                const Tag = onGame && o ? 'button' : 'div'
                // (the count stands on the card's colour, so the limit's line does not run through it)
                return (
                  <Tag key={g.id} role={onGame && o ? undefined : 'img'} {...(onGame && o ? { type: 'button' as const, onClick: () => onGame(g.id) } : {})} title={o ? `${shortDate(g.date)} 對 ${g.opponent}：${o.pitches} 球${o.partial ? '（沒記完）' : ''}、${o.ip} 局、失 ${o.r} 分、三振 ${o.k}、保送 ${o.bb}` : `${shortDate(g.date)} 沒投`}
                    aria-label={o ? `${g.date} 對 ${g.opponent}，${o.pitches} 球${o.partial ? '（沒記完）' : ''}、${o.ip} 局、失 ${o.r} 分` : `${g.date} 沒投`}
                    className={cx(col, 'h-full flex flex-col justify-end items-center bg-surface p-0 border-0', onGame && o && 'cursor-pointer hover:bg-surface-2')}>
                    {o && <>{o.partial ? <span className="relative shrink-0 bg-inherit text-[14px] text-ink-2 leading-none px-0.5 mb-1.5 whitespace-nowrap">沒記完</span> : <span className={cx('relative shrink-0 bg-inherit figure text-[20px] font-bold leading-none px-1 mb-1.5', o.pitches > dailyMax && 'text-critical-text')}>{o.pitches}</span>}<span className="shrink-0 w-3/5 min-w-8 max-w-[4.5rem]" style={{ height: Math.max(3, (o.pitches / peak) * H), background: o.pitches > dailyMax ? 'var(--critical)' : o.partial ? 'var(--ours-pale)' : 'var(--ours)' }} /></>}
                  </Tag>
                )
              })}
            </div>
            <div className="flex gap-1.5 pt-1.5 text-center" aria-hidden>
              {games.map((g) => {
                const o = mine?.get(g.id)
                return <div key={g.id} className={cx(col, 'text-[14px] leading-[1.45]')}><div className={cx('figure font-semibold', o ? 'text-ink' : 'text-ink-2')}>{shortDate(g.date)}</div>{o && <div className="text-ink-2 whitespace-nowrap"><span className="figure">{o.ip}</span> 局<br />失 <span className="figure">{o.r}</span></div>}</div>
              })}
            </div>
          </div>
        </ScrollX>
        </div>
      )}
    </Card>
  )
}
