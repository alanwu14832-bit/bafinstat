import { useState } from 'react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Fig, FigureTable, NameCell, nameWidth } from '../ui/FigureTable'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { f2 } from '../../lib/fmt'

export interface PitcherRow {
  name: string; outs: number; ip: string; era: number | null; whip: number | null; r: number
  /** his outs season by season, where the games shown cover more than one: the bar is cut there */
  seasons?: Array<{ label: string; outs: number; ip: string }>
}
export interface PitcherSeason { label: string; from: string; to: string }

/** More pitchers than this: the ten with the most innings, the rest behind a button (two at the least). */
const FIRST = 10

/**
 * 投手 (2026-12-24): who threw how much, as a bar, and what came of it. A rate over few innings is written in grey. Across seasons a
 * bar is cut into them, and the seasons over the table narrow the page to one (what 誰投了多少's segments did).
 */
export function PitcherTable({ rows, team, minOuts, minIP, inningsPerGame, seasons = [], onSeason, onPick, id }: {
  rows: PitcherRow[]; team: PitcherRow; /** the innings a rate needs to be written in full, in outs and as shown */ minOuts: number; minIP: string
  inningsPerGame: number; seasons?: PitcherSeason[]; onSeason?: (from: string, to: string) => void; onPick: (name: string) => void; id?: string
}) {
  const [all, setAll] = useState(false)
  const wide = useMediaQuery('(min-width: 768px)')
  if (!rows.length) return null
  const folds = rows.length > FIRST + 1, shown = folds && !all ? rows.slice(0, FIRST) : rows
  const max = Math.max(1, ...rows.map((r) => r.outs)), soft = (r: PitcherRow) => r.outs < minOuts
  // (the bar takes what the names and the figures leave)
  const w = wide ? { name: 20, era: 14, whip: 14, r: 14 } : { name: 26, era: 17, whip: 16, r: 14 }
  const rate = (r: PitcherRow, v: number | null, lead?: boolean) => <Fig lead={lead} soft={soft(r)} className={soft(r) ? 'font-medium!' : undefined}>{f2(v)}</Fig>
  return (
    <Card id={id} title="投手" action={seasons.length > 1 && onSeason ? <span role="group" aria-label="只看一季" className="flex flex-wrap gap-2">{seasons.map((s) => <Button key={s.label} size="sm" onClick={() => onSeason(s.from, s.to)}>{s.label}</Button>)}</span> : undefined}>
      <div className="@container"><FigureTable label="投手" rows={shown} rowKey={(r) => r.name} onRow={(r) => onPick(r.name)} rowLabel={(r) => `${r.name}：${r.ip} 局，防禦率 ${f2(r.era)}，WHIP ${f2(r.whip)}，失 ${r.r} 分`}
        columns={[
          { key: 'name', head: <span className="sr-only">投手</span>, width: nameWidth(rows.map((r) => r.name), w.name), align: 'left', cell: (r) => <NameCell name={r.name} /> },
          { key: 'ip', head: '局數', align: 'left', cell: (r) => (
            <span className="flex items-center gap-[7px]">
              {r.outs > 0 && <span aria-hidden data-bar className="flex gap-0.5 h-4 md:h-[18px] min-w-1" style={{ width: `calc((100% - 50px) * ${(r.outs / max).toFixed(4)})` }}>
                {/* (a phone's bars are too short to be cut) */}
                {(wide && r.seasons?.length ? r.seasons : [{ label: '', outs: 1, ip: '' }]).map((s) => <span key={s.label} data-say={s.label ? `${s.label}：${s.ip} 局` : undefined} className="block h-full min-w-px bg-[var(--ours)]" style={{ flex: `${s.outs} 1 0` }} />)}
              </span>}
              <Fig className="relative -top-0.5">{r.ip}</Fig>
            </span>
          ) },
          { key: 'era', head: '防禦率', width: w.era, cell: (r) => rate(r, r.era, true) },
          { key: 'whip', head: 'WHIP', width: w.whip, cell: (r) => rate(r, r.whip) },
          { key: 'r', head: '失分', width: w.r, cell: (r) => <Fig>{r.r}</Fig> },
        ]}
        foot={rows.length > 1 ? [<span key="n" className="font-bold text-[14px] md:text-[17px]">全隊</span>, <Fig key="ip">{team.ip}</Fig>, <Fig key="era" lead>{f2(team.era)}</Fig>, <Fig key="whip">{f2(team.whip)}</Fig>, <Fig key="r">{team.r}</Fig>] : undefined} /></div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 pt-3">
        <p className="m-0 text-[14px] text-ink-2">防禦率每 {inningsPerGame} 局{rows.some(soft) ? `。灰字：未滿 ${minIP} 局` : ''}</p>
        {folds && <Button size="sm" aria-expanded={all} onClick={() => setAll(!all)}>{all ? '收起' : `再看 ${rows.length - FIRST} 位`}</Button>}
      </div>
    </Card>
  )
}
