import type { CSSProperties, ReactNode } from 'react'
import type { BattingLine, PitchingLine } from '../../data/stats'
import { cx } from '../../lib/format'
import { f2, f3 } from '../../lib/fmt'
import { Card } from './Card'
import { Fig, FigureTable, NameCell, RefBar, RefHead } from './FigureTable'

/** on a touch screen a row is 44 px high (the kit's own is 42) */
const TOUCH_ROWS = 'pointer-coarse:[&_tbody_tr>*]:h-11 pointer-coarse:[&_tbody_button]:h-[43px]'
/** The name column's share: 23–24 holds four characters in the serif, a longer name (小野寺賢人, a full name in Latin letters) takes the
 *  room from the bars beside it, not from the figures. */
const nameShare = (names: string[]) => { const long = Math.max(0, ...names.map((n) => [...n].reduce((a, c) => a + (c < '\u2e80' ? 0.55 : 1), 0))); return long <= 4.2 ? 0 : long <= 5.2 ? 6 : 10 }
/** the figure beside a bar stands on the line of the others (centred, its foot is a pixel lower) */
const LINE_UP = 'relative -top-px'
/** a card's small note on its title's line; with no room for both, the note goes under the title, which stays in one piece */
const NOTE_AT_TITLE = '[&>header]:flex-row [&>header]:flex-wrap [&>header]:items-baseline [&>header]:justify-between [&>header>div:first-child]:min-w-max'

/**
 * 打席最多的十個人 (2026-12-24, the art direction): who has batted the most and how, OPS against the team's own as a bar. A row opens the
 * player. The full table is on 打擊. Where fewer than eleven have batted, everyone is here and nobody 「最多」. Beside a taller card the
 * rows share its height, so the team's dashed line is one line down the whole table (`data-line`), not a piece in every row.
 */
export function TopBattersCard({ batters, team, onOpen, id, className, action }: { batters: BattingLine[]; team: BattingLine; onOpen: (name: string) => void; id?: string; className?: string; action?: ReactNode }) {
  const all = batters.filter((b) => b.pa > 0).sort((a, b) => b.pa - a.pa || (b.ops ?? 0) - (a.ops ?? 0)), rows = all.slice(0, 10)
  if (!rows.length) return null
  const most = Math.max(team.ops ?? 0, ...rows.map((r) => r.ops ?? 0)) * 1.04 || 1
  const title = all.length > rows.length ? '打席最多的十個人' : '打者', wider = nameShare(rows.map((r) => r.name)), bar = 35 - wider
  return (
    <Card id={id} title={title} className={className} bodyClassName="@container/table" action={action}>
      <div className="relative h-full">
      <FigureTable<BattingLine> className={cx(TOUCH_ROWS, 'h-full')} label={title} rows={rows} rowKey={(r) => r.name} onRow={(r) => onOpen(r.name)}
        rowLabel={(r) => `${r.name}：${r.pa} 打席，打擊率 ${f3(r.avg)}，OPS ${f3(r.ops)}`}
        columns={[
          { key: 'name', width: 23 + wider, align: 'left', cell: (r) => <NameCell name={r.name} /> },
          { key: 'pa', head: '打席', width: 10, cell: (r) => <Fig soft>{r.pa}</Fig> },
          { key: 'avg', head: '打擊率', width: 13, hide: '@max-lg/table:hidden', cell: (r) => <Fig>{f3(r.avg)}</Fig> },
          { key: 'ops', head: 'OPS', width: 19, cell: (r) => <Fig lead>{f3(r.ops)}</Fig> },
          { key: 'bar', width: bar, align: 'left', head: team.ops !== null && <span className="block ml-3.5 @lg/table:ml-5"><RefHead line={team.ops} max={most}>全隊 {f3(team.ops)}</RefHead></span>,
            cell: (r) => <RefBar value={r.ops ?? 0} max={most} line={team.ops} className="ml-3.5 @lg/table:ml-5 pointer-coarse:h-[43px]! [&>[data-line]]:hidden" /> },
        ]} />
      {/* (as wide as the bar column is, less the space before the bars: with 打擊率 out the other columns' 87 share the table) */}
      {team.ops !== null && (
        <span aria-hidden data-line="team" className="absolute right-0 top-7 bottom-0 pointer-events-none w-[calc(var(--bar-narrow)-14px)] @lg/table:w-[calc(var(--bar)-20px)]" style={{ '--bar': `${bar}%`, '--bar-narrow': `${((bar / 87) * 100).toFixed(3)}%` } as CSSProperties}>
          <span className="absolute inset-y-0 border-l-2 border-dashed border-ink transition-[left] duration-[var(--dur-open)] ease-out motion-reduce:transition-none" style={{ left: `${((team.ops / most) * 100).toFixed(2)}%` }} />
        </span>
      )}
      </div>
    </Card>
  )
}

/**
 * 投最多局的五個人 (2026-12-24): how much each has thrown is the bar, how well is a figure — in grey until he has pitched as many
 * innings as one game has (`inningsPerGame`), where an 防禦率 says little yet. A row opens the player. The full table is on 投球.
 */
export function TopPitchersCard({ pitchers, inningsPerGame, onOpen, id, className }: { pitchers: PitchingLine[]; inningsPerGame: number; onOpen: (name: string) => void; id?: string; className?: string }) {
  const all = pitchers.filter((p) => p.outs > 0 || p.bf > 0).sort((a, b) => b.outs - a.outs || (a.era ?? Infinity) - (b.era ?? Infinity) || b.k - a.k), rows = all.slice(0, 5)
  if (!rows.length) return null
  const most = Math.max(1, rows[0].outs), enough = (p: PitchingLine) => p.outs >= 3 * inningsPerGame
  const title = all.length > rows.length ? '投最多局的五個人' : '投手', wider = nameShare(rows.map((r) => r.name))
  const note: ReactNode = rows.some((p) => !enough(p)) && <span className="text-[14px] font-medium text-ink-2 whitespace-nowrap">灰字未滿 {inningsPerGame} 局</span>
  return (
    <Card id={id} title={title} className={`${NOTE_AT_TITLE} ${className ?? ''}`} action={note || undefined} bodyClassName="@container/table">
      <FigureTable<PitchingLine> className={TOUCH_ROWS} label={title} rows={rows} rowKey={(r) => r.name} onRow={(r) => onOpen(r.name)}
        rowLabel={(r) => `${r.name}：${r.ipDisplay} 局，防禦率 ${f2(r.era)}，WHIP ${f2(r.whip)}，${r.k} 次三振`}
        columns={[
          { key: 'name', width: 24 + wider, align: 'left', cell: (r) => <NameCell name={r.name} /> },
          { key: 'ip', head: '局數', width: 35 - wider, align: 'left', cell: (r) => (
            <span className="flex items-center gap-2 pr-10">
              <span aria-hidden data-bar="ours" className="h-[18px] shrink-0 bg-[var(--ours)]" style={{ width: `${((r.outs / most) * 100).toFixed(1)}%` }} />
              <Fig className={LINE_UP}>{r.ipDisplay}</Fig>
            </span>
          ) },
          { key: 'era', head: '防禦率', width: 16, cell: (r) => <Fig lead className={enough(r) ? undefined : 'text-ink-2 font-medium!'}>{f2(r.era)}</Fig> },
          { key: 'whip', head: 'WHIP', width: 14, hide: '@max-md/table:hidden', cell: (r) => <Fig className={enough(r) ? undefined : 'text-ink-2 font-medium!'}>{f2(r.whip)}</Fig> },
          { key: 'k', head: '三振', width: 11, cell: (r) => <Fig>{r.k}</Fig> },
        ]} />
    </Card>
  )
}
