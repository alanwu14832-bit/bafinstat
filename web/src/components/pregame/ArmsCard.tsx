import type { CSSProperties } from 'react'
import { BedDouble } from 'lucide-react'
import type { TimelineRow } from '../../data/pregame'
import { mdw, monthDay } from '../../lib/dates'
import { cx } from '../../lib/format'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { nameEms } from '../ui/FigureTable'
import { PlayerLink } from './PlayerLink'
import { Words } from './PointsCard'

/** the day he threw last, on the chart */
const lastThrown = (r: TimelineRow) => { for (let i = r.cells.length - 1; i >= 0; i--) if (r.cells[i].pitches !== undefined) return i; return -1 }
/** In the order 投球's 誰可以投 has them: who has to rest first, the soonest back at the top, then who may pitch, the last to have
 *  thrown at the top — the days run down the chart like a stair. */
export const armOrder = (rows: TimelineRow[]): TimelineRow[] => {
  const n = (r: TimelineRow) => { const i = lastThrown(r); return i < 0 ? 0 : r.cells[i].pitches! }
  return [...rows].sort((a, b) => Number(a.available) - Number(b.available) || (a.available ? 0 : a.earliest.localeCompare(b.earliest)) || lastThrown(b) - lastThrown(a) || n(b) - n(a))
}

const REST = 'color-mix(in srgb, var(--ours) 24%, var(--surface))'
/** one of the chart's colours in the legend */
const Key = ({ children, fill, text }: { children: string; fill?: string; text?: string }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">{text ? <span aria-hidden className="figure font-bold text-ink">{text}</span> : <span aria-hidden className="size-2.5 shrink-0" style={{ background: fill }} />}{children}</span>
)

/**
 * 投手可用度 (2026-12-24): the two weeks up to the game, a cell a day. The days a pitcher threw are in our colour with the pitches on
 * them, the days 投手休息表 asks him to rest run on behind in its palest step; where they reach the last column, the day of the game in
 * its frame, he is not back yet. In a narrow card (a phone) his days stand under his name.
 */
export function ArmsCard({ rows, idle, today, id, className }: { rows: TimelineRow[]; /** may pitch, and have not in these days */ idle: string[]; /** no game: the last column is today */ today: boolean; id?: string; className?: string }) {
  const list = armOrder(rows), days = list[0]?.cells.map((c) => c.date) ?? [], n = days.length
  const cells = list.flatMap((r) => r.cells), wait = list.some((r) => !r.available)
  // 「12/12 13 14 … 12/25」: the month where it begins, and at the game (a phone has room for every other day)
  const label = (d: string, i: number) => (i === 0 || i === n - 1 || d.endsWith('-01') ? monthDay(d) : String(Number(d.slice(8))))
  // (a name's line, then his days; from 576 px on one line: the name, the days, the word)
  const row = 'grid items-center grid-cols-[repeat(var(--days),minmax(0,1fr))] @xl/arms:grid-cols-[var(--who)_repeat(var(--days),minmax(0,1fr))_var(--ok)]'
  const said = (r: TimelineRow) => [...r.cells.filter((c) => c.pitches !== undefined).map((c) => `${monthDay(c.date)} ${c.unknown ? '沒記完' : `投 ${c.pitches} 球`}`), r.available ? '可以上場' : `${mdw(r.earliest)}起可投`].join('，')
  return (
    <Card id={id} title="投手可用度" className={cx('print:break-inside-avoid', className)}
      subtitle={`近 14 天每天的用球數和建議休息的日子，最右邊是${today ? '今天' : '比賽日'}。依「投手休息表」的規則，只是建議${today ? '' : '；只算這場之前的出賽'}`}
      action={list.length > 0 && (
        <span aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-ink-2 sm:py-1.5 sm:mr-3">
          {cells.some((c) => c.pitches !== undefined) && <Key fill="var(--ours)">用球數</Key>}
          {cells.some((c) => c.rest && c.pitches === undefined) && <Key fill={REST}>建議休息</Key>}
          {cells.some((c) => c.unknown) && <Key text="?">沒記完</Key>}
        </span>
      )}
      corner={<Button size="sm" className="print:hidden" icon={<BedDouble />} to="/pitching/rest" title="依 Pitch Smart 建議看每位投手要休幾天、哪天可以再投">投手休息表</Button>}>
      <div className="@container/arms [--row:42px] print:[--row:32px]">
        {list.length > 0 ? (
          <div className="relative text-[17px] @xl/arms:text-[20px]" style={{ '--days': n, '--who': `${nameEms(list.map((r) => r.name))}em`, '--ok': wait ? '132px' : '76px' } as CSSProperties}>
            <div aria-hidden className={cx(row, 'pb-1.5')}>
              <span className="hidden @xl/arms:block" />
              {days.map((d, i) => <span key={d} className={cx('figure flex', i === 0 ? '@max-xl/arms:justify-start' : i === n - 1 && '@max-xl/arms:justify-end', 'justify-center text-[12px] @xl/arms:text-[14px] leading-[18px] whitespace-nowrap', i === n - 1 ? 'font-bold text-ink' : 'font-medium text-ink-2', i < n - 1 && (i % 2 === 1 || i === n - 2) && '@max-xl/arms:invisible')}>{label(d, i)}</span>)}
            </div>
            <ul aria-label="投手可用度" className="m-0 p-0 list-none">
              {list.map((r) => (
                <li key={r.name} className={cx(row, 'border-t border-border-strong @max-xl/arms:pt-1 @max-xl/arms:pb-2.5')}>
                  <span className="col-span-full @xl/arms:col-span-1 min-w-0 flex items-center justify-between gap-x-3 @max-xl/arms:h-[30px]">
                    <PlayerLink name={r.name} pitching />
                    <span className="sr-only">：{said(r)}</span>
                    <span aria-hidden className="@xl/arms:hidden"><State r={r} /></span>
                  </span>
                  {r.cells.map((c, i) => {
                    const threw = c.pitches !== undefined, long = String(c.pitches ?? '').length > 2
                    return (
                      <span key={c.date} aria-hidden data-day={c.date} data-cell={threw ? 'threw' : c.rest ? 'rest' : undefined}
                        className={cx('h-7 @xl/arms:h-[var(--row)] flex items-center justify-center figure font-bold leading-none border-l border-border', long ? 'text-[12px] @xl/arms:text-[14px] @2xl/arms:text-[17px]' : 'text-[14px] @xl/arms:text-[17px]', '@max-xl/arms:border-y',
                          i === n - 1 && '@max-xl/arms:border-2 @max-xl/arms:border-ink')}
                        style={threw ? { background: 'var(--ours)', color: 'var(--ours-ink)' } : c.rest ? { background: REST } : undefined}>
                        {threw ? (c.unknown ? '?' : c.pitches) : ''}
                      </span>
                    )
                  })}
                  <span aria-hidden className="hidden @xl/arms:block text-right"><State r={r} /></span>
                </li>
              ))}
            </ul>
            {/* the day of the game, one frame down the chart */}
            <span aria-hidden data-game-day className="hidden @xl/arms:block absolute top-6 bottom-0 right-[var(--ok)] w-[calc((100%-var(--who)-var(--ok))/var(--days))] border-2 border-ink pointer-events-none" />
          </div>
        ) : <p className="m-0 text-[17px] text-ink">近 14 天沒有投手出賽</p>}
        {idle.length > 0 && <p className="m-0 pt-3 text-[14px] leading-[1.6] text-ink-2 text-pretty"><Words t={`${list.length ? '也可以上場' : '可以上場'}：${idle.join('、')}`} /></p>}
      </div>
    </Card>
  )
}
const State = ({ r }: { r: TimelineRow }) => (r.available ? <span className="text-[14px] font-semibold text-good-text whitespace-nowrap">可以上場</span> : <span className="text-[14px] text-ink-2 whitespace-nowrap">{mdw(r.earliest)}起可投</span>)
