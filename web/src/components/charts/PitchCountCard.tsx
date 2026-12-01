import { useState } from 'react'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { cx } from '../../lib/format'

export interface PitchGame { id: string; date: string; opponent: string }
export interface PitchOuting { pitches: number; ip: string; r: number; k: number; bb: number }

/**
 * 每場用球數 (數據呈現改版 C): pick a pitcher, then one column a game of the season — a game he did not pitch stays as an
 * empty column, so the gaps between his outings show — and a dashed line where the team's daily maximum is. A click on a game
 * opens it.
 */
export function PitchCountCard({ pitchers, games, outings, dailyMax, onGame, id, className }: {
  pitchers: string[]; games: PitchGame[]; outings: Map<string, Map<string, PitchOuting>>; dailyMax: number; onGame?: (gameId: string) => void; id?: string; className?: string
}) {
  const [picked, setPicked] = useState('')
  const who = pitchers.includes(picked) ? picked : pitchers[0]
  const mine = who ? outings.get(who) : undefined
  const peak = Math.max(dailyMax * 1.1, ...games.map((g) => mine?.get(g.id)?.pitches ?? 0))
  const H = 150
  return (
    <Card id={id} title={who ? `${who} 的每一場` : '每場用球數'} className={className} subtitle="整季每一場排成一排，沒投的場次留空，看得出隔多久投一次；虛線是球隊設定的單日用球上限；點一場看那一場"
      action={pitchers.length > 1 ? <div role="group" aria-label="選投手" className="inline-flex rounded-full bg-surface-2 p-0.5 flex-wrap">{pitchers.map((p) => <button key={p} type="button" aria-pressed={p === who} onClick={() => setPicked(p)} className={cx('tap-44 h-8 px-3 rounded-full text-[13px] cursor-pointer whitespace-nowrap', p === who ? 'bg-surface text-ink font-semibold shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>{p}</button>)}</div> : undefined}>
      {!who || games.length === 0 ? <EmptyState title="還沒有投球紀錄" /> : (
        <div className="overflow-x-auto">
          <div className="relative min-w-max" style={{ paddingTop: 26 }}>
            <div className="absolute left-0 right-0 border-t-2 border-dashed pointer-events-none" style={{ top: 26 + H - (dailyMax / peak) * H, borderColor: 'var(--series-5)' }}>
              <span className="absolute left-0 -top-5 text-[11px] font-semibold bg-surface pr-1" style={{ color: 'var(--critical-text)' }}>{dailyMax} 球</span>
            </div>
            <div className="flex gap-1.5 items-end" role="group" aria-label={`${who} 每場用球數`} style={{ height: H + 4 }}>
              {games.map((g) => {
                const o = mine?.get(g.id)
                const Tag = onGame && o ? 'button' : 'div'
                return (
                  <Tag key={g.id} role={onGame && o ? undefined : 'img'} {...(onGame && o ? { type: 'button' as const, onClick: () => onGame(g.id) } : {})} title={o ? `${g.date.slice(5).replace('-', '/')} 對 ${g.opponent}：${o.pitches} 球、${o.ip} 局、失 ${o.r} 分、三振 ${o.k}、保送 ${o.bb}` : `${g.date.slice(5).replace('-', '/')} 沒投`}
                    aria-label={o ? `${g.date} 對 ${g.opponent}，${o.pitches} 球、${o.ip} 局、失 ${o.r} 分` : `${g.date} 沒投`}
                    className={cx('w-[3.2rem] h-full flex flex-col justify-end items-center bg-transparent p-0 border-0', onGame && o && 'cursor-pointer')}>
                    {o ? <><span className="figure text-[13px] font-bold leading-4">{o.pitches}</span><span className="w-8 rounded-t-[4px]" style={{ height: Math.max(3, (o.pitches / peak) * H), background: o.pitches >= dailyMax ? 'var(--series-5)' : 'var(--accent)' }} /></> : <span className="w-8 h-[3px] rounded-full bg-surface-2" />}
                  </Tag>
                )
              })}
            </div>
            <div className="flex gap-1.5 mt-1 border-t border-border pt-1">
              {games.map((g) => {
                const o = mine?.get(g.id)
                return <div key={g.id} className="w-[3.2rem] text-center"><div className="figure text-[12px] text-ink-2">{g.date.slice(5).replace('-', '/')}</div><div className="figure text-[11px] text-muted">{o ? `${o.ip} 局` : '—'}</div><div className="figure text-[11px] text-muted">{o ? `失 ${o.r}` : ''}</div></div>
              })}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
