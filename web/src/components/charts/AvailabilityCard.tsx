import { BedDouble } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { Fig, FigureTable, NameCell, nameWidth } from '../ui/FigureTable'
import type { RestStatus } from '../../data/pitchRest'
import { mdw, monthDay } from '../../lib/dates'
import { cx } from '../../lib/format'

/** The last day a pitcher threw: every pitch of that day, 隊內賽 too. */
export interface LastDay { date: string; pitches: number; /** plate appearances with no pitches recorded */ unknownPAs: number }

/** Everyone who threw and when he may again, in the order 誰可以投 has them (and 最近四場 beside it): who has to rest first, the soonest
 *  back at the top, then who may pitch, the last to have thrown at the top; `rest`: nothing is known of their last day. */
export function availability({ available, resting, idle, last }: { available: RestStatus[]; resting: RestStatus[]; idle: string[]; last?: Map<string, LastDay> }) {
  const day = (s: RestStatus): LastDay | undefined => s.days[s.days.length - 1]
  const wait = resting.map((s) => ({ name: s.name, day: day(s), back: `${mdw(s.earliest)}起可投` }))
  const may = [...available.map((s) => ({ name: s.name, day: day(s), back: '' })), ...idle.map((n) => ({ name: n, day: last?.get(n), back: '' }))]
  const thrown = may.filter((r) => r.day).sort((a, b) => b.day!.date.localeCompare(a.day!.date) || b.day!.pitches - a.day!.pitches)
  return { wait, thrown, rest: may.filter((r) => !r.day) }
}

/**
 * 誰可以投 (數據呈現改版 C; as a table since 2026-12-24): each pitcher's last day and whether he may pitch today, by the 投手休息表's
 * rules — who has to rest first, the soonest back at the top, then who may pitch, the last to have thrown at the top (`last`: the
 * ones of this season who have not thrown for a month). `room`: about as many rows as the card beside it has, five at the least;
 * who is left is named under them.
 */
export function AvailabilityCard({ available, resting, idle, last, today, onPick, room = 10, id, className }: {
  available: RestStatus[]; resting: RestStatus[]; /** nobody of these threw in the last month: all of them may */ idle: string[]
  last?: Map<string, LastDay>; today: string; room?: number; onPick?: (name: string) => void; id?: string; className?: string
}) {
  const { wait, thrown, rest: unknown } = availability({ available, resting, idle, last })
  const head = (text: string) => <span className="block pt-[var(--head-lead,0px)]">{text}</span>
  const rows = [...wait, ...thrown.slice(0, Math.max(0, Math.max(5, room) - wait.length))]
  const rest = [...thrown, ...unknown].map((r) => r.name).filter((n) => !rows.some((r) => r.name === n))
  return (
    // (beside 最近四場, whose heads take two lines: the two tables' rows stay level)
    <Card id={id} title="誰可以投" className={cx('@4xl:[--head-lead:14px]', className)} subtitle={`${monthDay(today)} 依「投手休息表」的規則；只是建議`}
      corner={<Button size="sm" icon={<BedDouble />} to="/pitching/rest" title="依 Pitch Smart 建議看每位投手要休幾天、哪天可以再投">投手休息表</Button>}>
      {rows.length === 0 && rest.length === 0 ? <EmptyState title="近期沒有投球紀錄" /> : (
        <>
          {rows.length > 0 && (
            <div className="@container"><FigureTable label="誰可以投" rows={rows} rowKey={(r) => r.name} onRow={onPick && ((r) => onPick(r.name))}
              rowLabel={(r) => `${r.name}：${r.day ? `${monthDay(r.day.date)} 投${r.day.unknownPAs ? '，球數沒記完' : ` ${r.day.pitches} 球`}，` : ''}${r.back || '可以上場'}`}
              columns={[
                { key: 'name', head: <span className="sr-only">投手</span>, width: nameWidth(rows.map((r) => r.name), 26), align: 'left', cell: (r) => <NameCell name={r.name} /> },
                { key: 'date', head: head('上次'), width: 16, align: 'left', cell: (r) => r.day && <Fig>{monthDay(r.day.date)}</Fig> },
                { key: 'n', head: head('球數'), width: 14, cell: (r) => r.day && (r.day.unknownPAs ? <span className="text-[14px] text-ink-2">沒記完</span> : <Fig>{r.day.pitches}</Fig>) },
                { key: 'ok', head: <span className="sr-only">今天</span>, cell: (r) => (r.back ? <span className="text-[14px] text-ink-2 whitespace-nowrap">{r.back}</span> : <span className="text-[14px] font-semibold text-good-text">可以上場</span>) },
              ]} /></div>
          )}
          {rest.length > 0 && <p className="m-0 pt-3 text-[14px] text-ink-2 text-pretty">{rows.length ? '也可以上場' : '可以上場'}：{rest.join('、')}</p>}
        </>
      )}
    </Card>
  )
}
