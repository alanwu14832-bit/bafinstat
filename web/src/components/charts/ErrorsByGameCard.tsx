import { useState, type ReactNode } from 'react'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { ScrollX } from '../ui/ScrollFade'
import { cx } from '../../lib/format'
import { f1, shortDate } from '../../lib/fmt'
import { resultText } from '../../data/stats'
import type { GameErrors } from '../../data/fieldingView'
import { byMonth, spansSeasons } from '../../data/timeScale'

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

/** One column: a game, or across seasons a month (its errors and unearned runs a game, so a 6-game month and a 2-game one compare). */
interface Col { id: string; us: number; unearned: number; label: string; sub?: string; aria: string; divider?: boolean
  pick: { title: string; games?: number; errors: number; unearned: number; open?: () => void; openLabel: string } }

/**
 * 每場失誤 (2026-12-04, the user's pick): one column a game with our errors on top of it, a dashed line at our average a
 * game, and over the bars, on the same scale, a line of the unearned runs our pitchers gave up in each game. The other side's errors are not here (they are our
 * batting's: 打擊 → 怎麼上壘的). A click picks a game; its card opens the game.
 */
export function ErrorsByGameCard({ games, usName, onPick, onMonth, id, className }: { games: GameErrors[]; usName: string; onPick?: (id: string) => void; onMonth?: (from: string, to: string) => void; id?: string; className?: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const n = games.length
  const total = games.reduce((a, g) => a + g.us, 0)
  const unearned = games.reduce((a, g) => a + g.unearned, 0)
  const avg = n ? total / n : 0
  // 長時間軸 (2026-12-04): across seasons one column a month, its errors and unearned runs a game; a click narrows the filter to it
  const monthly = spansSeasons(games.map((g) => g.date))
  const cols: Col[] = monthly
    ? byMonth(games, (g) => g.date).map((m) => {
      const k = m.items.length, e = m.items.reduce((a, g) => a + g.us, 0), u = m.items.reduce((a, g) => a + g.unearned, 0)
      const name = `${m.key.slice(0, 4)} 年 ${m.month} 月`
      return { id: m.key, us: e / k, unearned: u / k, label: `${m.month}月`, sub: m.seasonStart, divider: !!m.seasonStart,
        aria: `${name}：${k} 場，失誤 ${e}（每場 ${f1(e / k)}），非自責分 ${u}`,
        pick: { title: name, games: k, errors: e, unearned: u, open: onMonth ? () => onMonth(m.from, m.to) : undefined, openLabel: '只看這個月 ›' } }
    })
    : games.map((g) => ({ id: g.id, us: g.us, unearned: g.unearned, label: shortDate(g.date),
      aria: `${g.date} 對 ${g.opponent}：失誤 ${g.us}，非自責分 ${g.unearned}，${resultText(g.result as never)}`,
      pick: { title: `${shortDate(g.date)} ${g.opponent}　${resultText(g.result as never)}`, errors: g.us, unearned: g.unearned, open: onPick ? () => onPick(g.id) : undefined, openLabel: '看這場 ›' } }))
  const fmt = (v: number) => (monthly ? f1(v) : String(v))
  // one scale for both: errors and unearned runs are counts of the same size
  const peak = Math.max(monthly ? 2 : 4, ...cols.flatMap((c) => [c.us, c.unearned])) * 1.08
  const recent = games.slice(-5)
  const before = games.slice(0, -5)
  const pick = cols.find((c) => c.id === picked)
  const y = (v: number) => TOP + H - (v / peak) * H
  return (
    <Card id={id} title="每場失誤" className={className} subtitle={monthly
        ? '跨了不只一季，一欄一個月：長條是那個月每場的失誤，紅色折線是每場的非自責分（失誤、捕逸造成的失分）；虛線是整段每場平均；點一個月可以只看那個月'
        : '每一場我們的失誤次數；虛線是整季每場平均；紅色折線是我們投手那場失掉的非自責分（失誤、捕逸造成的失分）'}
      action={<span className="text-[12px] text-ink-2 inline-flex gap-3 flex-wrap justify-end">
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] inline-block" style={{ background: 'var(--series-1)' }} />{usName}</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-3.5 border-t-2 border-dashed border-muted inline-block" />每場平均</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-3.5 border-t-2 inline-block" style={{ borderColor: 'var(--critical)' }} />非自責分</span>
      </span>}>
      {n === 0 ? <EmptyState title="還沒有比賽" /> : (
        <div className="figure-body flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <Tile value={f1(avg)} label="每場失誤" note={`${monthly ? '共' : '整季'} ${total}`} />
            {before.length >= 3
              ? <Tile value={f1(recent.reduce((a, g) => a + g.us, 0) / recent.length)} label="近 5 場每場" note={`之前 ${before.length} 場 ${f1(before.reduce((a, g) => a + g.us, 0) / before.length)}`} />
              : <Tile value={Math.max(...games.map((g) => g.us))} label="單場最多" />}
            <Tile value={unearned} label="非自責分" note={`每場 ${f1(unearned / n)}`} />
          </div>
          <ScrollX>
              <div className="relative w-full min-w-max">
                <div className="absolute left-0 right-0 border-t border-dashed border-muted pointer-events-none" style={{ top: y(avg) }} />
                <svg className="absolute left-0 top-0 w-full pointer-events-none z-[1]" style={{ height: TOP + H }} viewBox={`0 0 ${cols.length} ${TOP + H}`} preserveAspectRatio="none" aria-hidden>
                  <polyline points={cols.map((c, i) => `${i + 0.5},${y(c.unearned)}`).join(' ')} fill="none" stroke="var(--critical)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="flex" role="group" aria-label={monthly ? '每月每場失誤' : '每場失誤'}>
                  {cols.map((c, i) => {
                    const on = c.id === picked
                    return (
                      <button key={c.id} type="button" aria-label={c.aria} aria-pressed={on} title={c.aria} onClick={() => setPicked(on ? null : c.id)}
                        className={cx('relative flex-1 min-w-[2.4rem] flex flex-col items-center bg-transparent p-0 border-0 rounded-md cursor-pointer', on ? 'bg-accent-soft' : 'hover:bg-surface-2',
                          c.divider && i > 0 && 'before:absolute before:left-0 before:top-1 before:bottom-1 before:border-l before:border-dashed before:border-axis')}>
                        <span className="relative w-full" style={{ height: TOP + H }}>
                          <span className={cx('absolute left-1/2 -translate-x-1/2 text-[12px] tabular-nums text-ink', on ? 'font-bold' : 'font-medium')} style={{ top: y(c.us) - 17 }}>{fmt(c.us)}</span>
                          {c.us > 0 && <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-3.5 rounded-t-[4px]" style={{ height: (c.us / peak) * H, background: 'var(--series-1)', opacity: on || !pick ? 1 : 0.7 }} />}
                          <span aria-hidden className="absolute z-[2] left-1/2 -translate-x-1/2 -translate-y-1/2 size-2 rounded-full border-2 border-surface box-content" style={{ top: y(c.unearned), background: c.unearned ? 'var(--critical)' : 'var(--muted)' }} />
                          {c.unearned > 0 && <span aria-hidden className="absolute z-[2] left-1/2 ml-[10px] -translate-y-1/2 px-0.5 rounded-sm bg-surface text-[12px] font-semibold tabular-nums leading-none" style={{ top: y(c.unearned), color: 'var(--critical-text)' }}>{fmt(c.unearned)}</span>}
                        </span>
                        <span className="w-full border-t border-border" />
                        <span className="text-[11px] text-ink-2 tabular-nums leading-[18px] whitespace-nowrap" style={{ height: ROW }}>{c.label}</span>
                        {monthly && <span className="text-[11px] text-ink font-medium whitespace-nowrap leading-4 h-4">{c.sub}</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
          </ScrollX>
          {pick && (
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 items-baseline rounded-xl border px-3 py-2 text-[13px]" style={{ borderColor: 'var(--series-1)' }}>
              <div className="col-span-2 flex justify-between gap-2 font-semibold">
                <span>{pick.pick.title}{pick.pick.games ? `・${pick.pick.games} 場` : ''}</span>
                {pick.pick.open && <button type="button" className="text-accent-text font-medium bg-transparent border-0 p-0 cursor-pointer tap-44" onClick={pick.pick.open}>{pick.pick.openLabel}</button>}
              </div>
              <span className="text-ink-2">失誤</span><b className="tabular-nums">{pick.pick.errors}{pick.pick.games ? <span className="font-normal text-ink-2">（每場 {f1(pick.pick.errors / pick.pick.games)}）</span> : null}</b>
              <span className="text-ink-2">非自責分</span><b className="tabular-nums">{pick.pick.unearned}</b>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
