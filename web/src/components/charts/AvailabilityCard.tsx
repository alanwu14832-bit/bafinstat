import { BedDouble } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { Fig, FigureTable, NameCell } from '../ui/FigureTable'
import { backOn, md, type RestStatus } from '../../data/pitchRest'

/** The last day a pitcher threw: every pitch of that day, 隊內賽 too. */
export interface LastDay { date: string; pitches: number; /** plate appearances with no pitches recorded */ unknownPAs: number }

/** As many rows as the card beside it has room for; who is left is named under them. */
const ROWS = 10

/**
 * 誰可以投 (數據呈現改版 C; as a table since 2026-12-24): each pitcher's last day and whether he may pitch today, by the 投手休息表's
 * rules — who has to rest first, then who may pitch: the ones of the last month, then the rest of this season's (`last`).
 */
export function AvailabilityCard({ available, resting, idle, last, today, onPick, id, className }: {
  available: RestStatus[]; resting: RestStatus[]; /** nobody of these threw in the last month: all of them may */ idle: string[]
  last?: Map<string, LastDay>; today: string; onPick?: (name: string) => void; id?: string; className?: string
}) {
  const day = (s: RestStatus): LastDay | undefined => s.days[s.days.length - 1]
  const recent = [...resting.map((s) => ({ name: s.name, day: day(s), back: backOn(s) })), ...available.map((s) => ({ name: s.name, day: day(s), back: '' }))]
  const before = idle.filter((n) => last?.has(n)).slice(0, Math.max(0, ROWS - recent.length)).map((n) => ({ name: n, day: last!.get(n), back: '' }))
  // (beside 最近四場, whose heads take two lines: the two tables' rows stay level)
  const head = (text: string) => <span className="block @4xl:pt-[14px]">{text}</span>
  const rows = [...recent, ...before], rest = idle.filter((n) => !before.some((b) => b.name === n))
  return (
    <Card id={id} title="誰可以投" className={className} subtitle={`${md(today)} 依「投手休息表」的規則；只是建議`}
      action={<Button size="sm" icon={<BedDouble />} to="/pitching/rest" title="依 Pitch Smart 建議看每位投手要休幾天、哪天可以再投">投手休息表</Button>}>
      {rows.length === 0 && rest.length === 0 ? <EmptyState title="近期沒有投球紀錄" /> : (
        <>
          {rows.length > 0 && (
            <FigureTable label="誰可以投" rows={rows} rowKey={(r) => r.name} onRow={onPick && ((r) => onPick(r.name))}
              rowLabel={(r) => `${r.name}：${r.day ? `${md(r.day.date)} 投${r.day.unknownPAs ? '，球數沒記完' : ` ${r.day.pitches} 球`}，` : ''}${r.back || '可以上場'}`}
              columns={[
                { key: 'name', head: <span className="sr-only">投手</span>, width: 26, align: 'left', cell: (r) => <NameCell name={r.name} /> },
                { key: 'date', head: head('上次'), width: 18, align: 'left', cell: (r) => r.day && <Fig>{md(r.day.date)}</Fig> },
                { key: 'n', head: head('球數'), width: 15, cell: (r) => r.day && (r.day.unknownPAs ? <span className="text-[14px] text-ink-2">沒記完</span> : <Fig>{r.day.pitches}</Fig>) },
                { key: 'ok', head: <span className="sr-only">今天</span>, width: 41, cell: (r) => (r.back ? <span className="text-[14px] text-ink-2">{r.back}</span> : <span className="text-[14px] font-semibold text-good-text">可以上場</span>) },
              ]} />
          )}
          {rest.length > 0 && <p className="m-0 pt-3 text-[14px] text-ink-2 text-pretty">{rows.length ? '也可以上場' : '可以上場'}：{rest.join('、')}</p>}
        </>
      )}
    </Card>
  )
}
