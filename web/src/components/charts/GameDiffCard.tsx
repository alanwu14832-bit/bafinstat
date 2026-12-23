import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { ScrollX } from '../ui/ScrollFade'
import { cx } from '../../lib/format'
import { byMonth, spansSeasons } from '../../data/timeScale'

export interface DiffGame { id: string; date: string; opponent: string; us: number; opp: number; result: string }

const H = 78 // px each side of the line

/** One column: a bar above the line (margin won) or below it (margin lost), its label at the end, the date under it. */
interface Col { d: number; label: string; date: string; rec?: string; sub?: string; aria: string; title: string; onClick?: () => void; divider?: boolean }

/**
 * 逐場得失分 (數據呈現改版 A): one column a game; a win's margin stands above the line in the team colour, a loss's below it in
 * the cool grey-blue, the score written at the end of the bar. Click a game to open it.
 * 長時間軸 (2026-12-04): when the games cover more than one season, one column a month instead — the month's runs scored
 * minus runs allowed, its record under the bar, the season's name where each season starts; a click narrows the filter
 * to that month (`onMonth`), where the card goes back to one column a game.
 */
export function GameDiffCard({ games, onPick, onMonth, title = '逐場得失分差', id, className }: { games: DiffGame[]; onPick?: (g: DiffGame) => void; onMonth?: (from: string, to: string) => void; title?: string; id?: string; className?: string }) {
  const monthly = spansSeasons(games.map((g) => g.date))
  const cols: Col[] = monthly
    ? byMonth(games, (g) => g.date).map((m): Col => {
      const rs = m.items.reduce((a, g) => a + g.us, 0), ra = m.items.reduce((a, g) => a + g.opp, 0), d = rs - ra
      const w = m.items.filter((g) => g.us > g.opp).length, l = m.items.filter((g) => g.us < g.opp).length, t = m.items.length - w - l
      const rec = `${w}-${l}${t ? `-${t}` : ''}`
      const name = `${m.key.slice(0, 4)} 年 ${m.month} 月`
      return { d, label: d > 0 ? `+${d}` : `${d}`, date: `${m.month}月`, rec, sub: m.seasonStart, divider: !!m.seasonStart,
        aria: `${name}：${m.items.length} 場 ${w} 勝 ${l} 敗${t ? ` ${t} 和` : ''}，得 ${rs} 失 ${ra}，${d > 0 ? '淨贏' : d < 0 ? '淨輸' : '持平'} ${Math.abs(d)} 分`,
        title: `${name}　${rec}　得 ${rs} 失 ${ra}`, onClick: onMonth ? () => onMonth(m.from, m.to) : undefined }
    })
    : games.map((g): Col => {
      const d = g.us - g.opp
      return { d, label: `${g.us}-${g.opp}`, date: g.date.slice(5).replace('-', '/'),
        aria: `${g.date} 對 ${g.opponent}，${g.us} 比 ${g.opp}，${d > 0 ? '贏' : d < 0 ? '輸' : '和'} ${Math.abs(d)} 分`,
        title: `${g.date.slice(5).replace('-', '/')} 對 ${g.opponent}　${g.us} 比 ${g.opp}`, onClick: onPick ? () => onPick(g) : undefined }
    })
  const max = Math.max(1, ...cols.map((c) => Math.abs(c.d)))
  // each half is only as tall as its longest bar (a season without a loss keeps no empty band under the line)
  const up = (Math.max(0, ...cols.map((c) => c.d)) / max) * H + 18
  const lost = Math.max(0, ...cols.map((c) => -c.d))
  const down = lost > 0 ? (lost / max) * H + 18 : 0
  const shown = monthly ? title.replace('逐場', '逐月') : title
  return (
    <Card id={id} title={shown} className={className}
      subtitle={monthly
        ? '一欄一個月：往上是淨贏的分數，往下是淨輸；長條旁是淨分，下面是勝敗'
        : '一欄一場：往上是贏的分數差，往下是輸的；長條旁是比數'}>
      {games.length === 0 ? <EmptyState title="還沒有比賽" /> : (
        <ScrollX fromEnd className="-mx-1 px-1 pb-1">
          <div className="flex gap-1.5 min-w-max w-full" role="group" aria-label={shown}>
            {cols.map((c, i) => {
              const h = c.d === 0 ? 3 : Math.max(6, (Math.abs(c.d) / max) * H)
              const Tag = c.onClick ? 'button' : 'div'
              return (
                <Tag key={i} role={c.onClick ? undefined : 'img'} {...(c.onClick ? { type: 'button' as const, onClick: c.onClick } : {})} title={c.title} aria-label={c.aria}
                  className={cx('relative flex flex-col items-center bg-transparent rounded-lg py-1', 'flex-1 min-w-[2.6rem]', c.onClick && 'cursor-pointer hover:bg-surface-2',
                    c.divider && i > 0 && 'before:absolute before:-left-[4px] before:top-1 before:bottom-1 before:border-l before:border-dashed before:border-axis')}>
                  <span className="flex flex-col justify-end items-center w-full" style={{ height: up }}>
                    {c.d >= 0 && <><span className="figure-body text-[11px] text-ink-2 leading-4">{c.label}</span><span className="w-[38%] min-w-5 max-w-9 rounded-t-[4px]" style={{ height: h, background: c.d > 0 ? 'var(--accent)' : 'var(--series-2)' }} /></>}
                  </span>
                  <span className="w-full h-px bg-border" aria-hidden />
                  <span className="flex flex-col justify-start items-center w-full" style={{ height: down }}>
                    {c.d < 0 && <><span className="w-[38%] min-w-5 max-w-9 rounded-b-[4px]" style={{ height: h, background: 'var(--series-7)' }} /><span className="figure-body text-[11px] text-ink-2 leading-4">{c.label}</span></>}
                  </span>
                  <span className="figure-body text-[11px] text-muted mt-0.5 whitespace-nowrap">{c.date}</span>
                  {monthly && <span className="figure-body text-[11px] text-ink-2 whitespace-nowrap leading-4">{c.rec}</span>}
                  {monthly && <span className="figure-body text-[11px] text-ink font-medium whitespace-nowrap h-4 leading-4">{c.sub}</span>}
                </Tag>
              )
            })}
          </div>
        </ScrollX>
      )}
    </Card>
  )
}
