import { Card } from '../ui/Card'
import { Fig, FigureTable, NameCell, nameWidth } from '../ui/FigureTable'
import { cx } from '../../lib/format'
import { shortDate } from '../../lib/fmt'

export interface RecentGame { id: string; date: string; opponent: string }
export interface RecentRow { name: string; by: Map<string, { pitches: number; /** plate appearances with no pitches recorded */ unknownPAs: number }> }

const TITLE = ['', '這場的用球數', '最近兩場的用球數', '最近三場的用球數', '最近四場的用球數']

/**
 * 最近四場的用球數 (2026-12-24): a column a game, the newest at the right, each pitcher's pitches on one scale. 沒記完: some of his
 * plate appearances have no pitches, so the count would be too low. A game's head opens the game, a row the pitcher.
 */
export function RecentPitchesCard({ games, rows, dailyMax, onGame, onPick, id, className }: {
  games: RecentGame[]; rows: RecentRow[]; dailyMax: number; onGame: (id: string) => void; onPick: (name: string) => void; id?: string; className?: string
}) {
  if (!games.length || !rows.length) return null
  const counts = rows.flatMap((r) => games.map((g) => r.by.get(g.id)).filter((o) => !!o && !o.unknownPAs).map((o) => o!.pitches))
  // (a full bar is never less than 0.6 of the day's limit: the few pitches of one short outing are not a long one)
  // (and one game alone does not draw its bars across the whole card)
  const max = Math.max(dailyMax * 0.6, ...counts) * (games.length > 1 ? 1 : 2), over = counts.some((n) => n > dailyMax)
  // (the room a count takes after its bar, clear of the next game's: 「105」 on a phone's four narrow columns)
  const room = counts.some((n) => n > 99) ? 38 : 30
  return (
    <Card id={id} title={TITLE[games.length]} className={className}>
      <div className="@container"><FigureTable label={TITLE[games.length]} rows={rows} rowKey={(r) => r.name} onRow={(r) => onPick(r.name)}
        rowLabel={(r) => `${r.name}：${games.filter((g) => r.by.has(g.id)).map((g) => `${shortDate(g.date)} 對 ${g.opponent} ${r.by.get(g.id)!.unknownPAs ? '沒記完' : `${r.by.get(g.id)!.pitches} 球`}`).join('、')}`}
        columns={[
          { key: 'name', head: <span className="sr-only">投手</span>, width: nameWidth(rows.map((r) => r.name), 26), align: 'left', cell: (r) => <NameCell name={r.name} /> },
          ...games.map((g) => ({
            key: g.id, align: 'left' as const,
            head: (
              <button type="button" onClick={() => onGame(g.id)} title={g.opponent} className="tap-44 block w-full pr-1 bg-transparent text-left font-medium cursor-pointer hover:underline underline-offset-2">
                <span className="line-clamp-2 whitespace-normal text-balance [overflow-wrap:anywhere] leading-[1.25]">{g.opponent}</span>
                <span className="figure block font-semibold leading-[1.35]">{shortDate(g.date)}</span>
              </button>
            ),
            cell: (r: RecentRow) => {
              const o = r.by.get(g.id)
              if (!o) return null
              if (o.unknownPAs) return <span className="text-[14px] text-ink-2">沒記完</span>
              const high = o.pitches > dailyMax
              return (
                <span className="flex items-center gap-[5px]">
                  {o.pitches > 0 && <span aria-hidden data-bar className="block shrink-0 h-[18px] min-w-1" style={{ width: `calc((100% - ${room}px) * ${(o.pitches / max).toFixed(4)})`, background: high ? 'var(--critical)' : 'var(--ours)' }} />}
                  <Fig className={cx(high && 'text-critical-text')}>{o.pitches}</Fig>
                </span>
              )
            },
          })),
        ]} /></div>
      {over && <p className="m-0 pt-3 text-[14px] text-ink-2">紅字：超過一天 {dailyMax} 球</p>}
    </Card>
  )
}
