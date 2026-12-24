import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { PREGAME_SMALL, RECENT_CHOICES, type FormRow, type PregameReport } from '../../data/pregame'
import type { BattingLine } from '../../data/stats'
import { monthDay } from '../../lib/dates'
import { f3 } from '../../lib/fmt'
import { cx } from '../../lib/format'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Fig, FigureTable, nameWidth, RefHead, ROW_DASH, type FigureColumn } from '../ui/FigureTable'
import { Tabs } from '../ui/Tabs'
import { PlayerLink } from './PlayerLink'

/** never fewer batters than a lineup has, however few of them have batted five times */
const LINEUP = 9
/** What shows and what folds: the ones with five plate appearances in these games, and nine of them at least. One or two more are not
 *  worth a button. `rows` come with the most plate appearances first. */
export function foldForm(rows: FormRow[]): { shown: FormRow[]; folded: FormRow[] } {
  const enough = Math.max(LINEUP, rows.filter((r) => r.recent.pa >= PREGAME_SMALL).length)
  return rows.length - enough < 3 ? { shown: rows, folded: [] } : { shown: rows.slice(0, enough), folded: rows.slice(enough) }
}

/** on paper the rows stand closer: the whole team on one sheet */
const PAPER = 'print:[&_tbody_:is(th,td)]:h-7'
const WIDE = '@max-[640px]/form:hidden', NARROW = '@min-[640px]/form:hidden'
const tone = (r: FormRow) => (r.trend === 'hot' ? 'var(--pr-hot)' : r.trend === 'cold' ? 'var(--pr-cold)' : null)
/** 手感熱 red, 手感冷 blue (百分位's colours), each with its arrow so it never rests on colour alone */
const Trend = ({ r }: { r: FormRow }) => (r.trend ? <span className="text-[14px] font-semibold whitespace-nowrap" style={{ color: tone(r)! }}>{r.trend === 'hot' ? '▲ 手感熱' : '▼ 手感冷'}</span> : null)
const Ring = ({ className }: { className?: string }) => <i aria-hidden className={cx('block shrink-0 size-3.5 rounded-full bg-surface shadow-[inset_0_0_0_2.5px_var(--ink)]', className)} />
const Dot = ({ className }: { className?: string }) => <i aria-hidden className={cx('block shrink-0 size-3.5 rounded-full bg-[var(--ours)]', className)} />

/** A batting average with the plate appearances it is made of; grey while they are few. The averages stand one under the other, and
 *  the widest count (`--count`) ends where the column's head does. */
const Hand = ({ l }: { l: BattingLine }) => (l.pa
  ? <span className="whitespace-nowrap"><Fig soft={l.pa < PREGAME_SMALL}>{f3(l.avg)}</Fig><span className="figure inline-block w-[var(--count)] pl-1.5 text-left text-[14px] text-ink-2">({l.pa})</span></span>
  : <span className="pr-[var(--count)]"><Fig soft>{f3(null)}</Fig></span>)

/** On a phone a batter takes two lines: the columns stand on the first, the second runs under all of them. */
const Line = ({ children, className }: { children?: ReactNode; className?: string }) => <span className={cx('flex h-[var(--row)] max-w-full items-center @max-[640px]/form:mb-[22px]', className)}>{children}</span>

/**
 * 我隊近況 (2026-12-24): how our batters have been doing lately (the dot) against their season (the ring), on one scale with the team's
 * OPS as the dashed line — red and blue only for 手感熱 and 手感冷 —, and how they hit left- and right-handers. Who batted fewer than five
 * times in these games stands behind one button; on paper everybody does.
 */
export function FormCard({ report, recent, onRecent, id, className }: { report: PregameReport; recent: number; onRecent: (n: number) => void; id?: string; className?: string }) {
  const { form: rows, teamOps, recentGames: games, seasonWord } = report
  const [open, setOpen] = useState(false)
  const more = useId()
  const { shown, folded } = foldForm(rows)
  const last = `近 ${games.length || recent} 場`, span = games.length > 1 ? `${monthDay(games[0].date)} 到 ${monthDay(games[games.length - 1].date)}` : games.length ? monthDay(games[0].date) : ''
  // these games are the whole season so far: one figure and one dot say both
  const whole = report.sameGames
  // (a dot says nothing after one or two times at bat: those rows have their figures only)
  const plotted = (r: FormRow) => r.recent.pa >= PREGAME_SMALL
  const dots = shown.filter(plotted), team = teamOps
  // (the team's line never so far right that its words leave the plot)
  const hi = Math.max(1, (team ?? 0) / 0.7, ...dots.flatMap((r) => [r.recent.ops ?? 0, r.season.ops ?? 0]))
  const share = (v: number) => Math.min(1, Math.max(0, v / hi)), at = (v: number) => `${(share(v) * 100).toFixed(2)}%`
  const trends = rows.some((r) => r.trend), names = rows.map((r) => r.name)
  const count = `${14 + 7.5 * String(Math.max(1, ...rows.flatMap((r) => [r.vsL.pa, r.vsR.pa]))).length}px`

  const plot = (r: FormRow) => {
    const now = r.recent.ops, all = r.season.ops, far = now !== null && all !== null && Math.abs(share(now) - share(all)) > 0.015
    return (
      <Line className="mx-3">
        <span role="img" aria-label={`${whole ? '' : `${seasonWord} ${f3(all)}，`}${last} ${f3(now)}${r.trend ? `，${r.trend === 'hot' ? '手感熱' : '手感冷'}` : ''}`} className="relative block w-full h-[var(--row)]">
          {team !== null && <span className={cx('absolute -top-px bottom-[5px] @min-[640px]/form:bottom-0 -translate-x-px', ROW_DASH)} style={{ left: at(team) }} />}
          {plotted(r) && <>
            {/* (the line joins two numbers: with one missing there is none) */}
            {far && <span data-joins className="absolute top-[calc(50%-1px)] h-0.5" style={{ left: at(Math.min(now, all)), width: `${(Math.abs(share(now) - share(all)) * 100).toFixed(2)}%`, background: tone(r) ?? 'var(--series-2)' }} />}
            {!whole && all !== null && (far || now === null) && <span className="absolute top-[calc(50%-7px)] -translate-x-1/2" style={{ left: at(all) }}><Ring /></span>}
            {now !== null && <span className="absolute top-[calc(50%-7px)] -translate-x-1/2" style={{ left: at(now) }}>
              {/* (the two at one place: the dot wears the ring) */}
              <i className={cx('block size-3.5 rounded-full', !whole && !far && all !== null && 'shadow-[0_0_0_2.5px_var(--ink)] scale-[0.72]')} style={{ background: tone(r) ?? 'var(--ours)' }} />
            </span>}
          </>}
        </span>
      </Line>
    )
  }
  const columns: Array<FigureColumn<FormRow>> = [
    { key: 'name', head: <><span className="sr-only">打者</span>{!whole && <span aria-hidden className={cx(NARROW, 'inline-flex items-center gap-1.5')}><Ring className="size-2.5!" />{seasonWord}</span>}</>, width: nameWidth(names, 11), align: 'left', cell: (r) => (
      <span className="relative block">
        <Line><PlayerLink name={r.name} /></Line>
        <span className={cx(NARROW, 'absolute left-0 top-[35px] pointer-events-none flex gap-x-3 text-[14px] leading-6 text-ink-2 whitespace-nowrap')}>
          <Trend r={r} />
          {([['左投', r.vsL], ['右投', r.vsR]] as const).map(([hand, l]) => l.pa > 0 && <span key={hand}>{hand} <span className={cx('figure', l.pa >= PREGAME_SMALL && 'font-semibold text-ink')}>{f3(l.avg)}</span> <span className="figure">({l.pa})</span></span>)}
        </span>
      </span>
    ) },
    ...(trends ? [{ key: 'trend', head: <span className="sr-only">手感</span>, width: 'max(68px, 7.5cqw)', align: 'left' as const, hide: WIDE, cell: (r: FormRow) => <Trend r={r} /> }] : []),
    // (after one game nobody has five plate appearances: no scale of nothing)
    ...(dots.length ? [{ key: 'plot', align: 'left' as const, head: team !== null && <span className="block mx-3"><RefHead line={share(team)} max={1}>全隊 <span className="figure">{f3(team)}</span></RefHead></span>, cell: plot }] : []),
    ...(whole ? [] : [{ key: 'season', head: <span className="inline-flex items-center gap-1.5"><Ring className="size-2.5!" />{seasonWord}</span>, width: 'max(58px, 8cqw)', hide: WIDE, cell: (r: FormRow) => <Fig soft={r.season.pa < PREGAME_SMALL}>{f3(r.season.ops)}</Fig> }]),
    { key: 'ops', head: <span className="inline-flex items-center gap-1.5"><Dot className="size-2.5!" />{last}</span>, width: 'max(60px, min(116px, 40cqw - 140px), 14cqw)', cell: (r) => (
      <span className="relative block">
        <Line className="justify-end">
          <span className={WIDE}><Fig soft>{r.recent.h}-{r.recent.ab}</Fig></span>
          <span className="w-[58px]"><Fig lead soft={r.recent.pa < PREGAME_SMALL}>{f3(r.recent.ops)}</Fig></span>
        </Line>
        <span className={cx(NARROW, 'figure absolute right-0 top-[35px] text-[14px] leading-6 text-ink-2')}>{r.recent.h}-{r.recent.ab}</span>
      </span>
    ) },
    { key: 'L', head: '對左投', width: 'max(86px, 11cqw)', hide: WIDE, cell: (r) => <Hand l={r.vsL} /> },
    { key: 'R', head: '對右投', width: 'max(86px, 11cqw)', hide: WIDE, cell: (r) => <Hand l={r.vsR} /> },
  ]
  return (
    <Card id={id} title="我隊近況" className={cx('print:break-inside-avoid', className)}
      subtitle={`${last}${span && `（${span}）`}${whole ? `的 OPS，也就是${seasonWord}到目前的全部比賽。` : `和${seasonWord}的 OPS。${last}滿 ${PREGAME_SMALL * 2} 個打席、和${seasonWord}差 0.150 以上的標手感：熱要高於全隊 OPS，冷要低於。`}對左投、對右投是${seasonWord}打擊率，括號是打席`}
      action={rows.length > 0 && <Tabs aria-label="近況看幾場" className="print:hidden" value={String(recent)} onChange={(v) => onRecent(Number(v))} items={RECENT_CHOICES.map((n) => ({ value: String(n), label: `近 ${n} 場` }))} />}>
      {rows.length ? (
        <div className="@container/form [--row:42px] print:[--row:28px]" style={{ '--count': count } as CSSProperties}>
          <FigureTable className={PAPER} label="我隊近況" columns={columns} rows={shown} rowKey={(r) => r.name} />
          {folded.length > 0 && <>
            <div id={more} className={cx(!open && 'hidden print:block')}><FigureTable className={cx('[&_thead]:sr-only', PAPER)} label={`我隊近況：不到 ${PREGAME_SMALL} 個打席`} columns={columns} rows={folded} rowKey={(r) => r.name} /></div>
            <div className="pt-3 border-t border-border-strong print:hidden">
              <Button size="sm" aria-expanded={open} aria-controls={more} onClick={() => setOpen(!open)}>其他 {folded.length} 人（不到 {PREGAME_SMALL} 個打席）<ChevronDown aria-hidden className={cx('transition-transform motion-reduce:transition-none', open && 'rotate-180')} /></Button>
            </div>
          </>}
        </div>
      ) : <p className="m-0 text-[14px] text-ink-2">這場之前還沒有比賽紀錄</p>}
    </Card>
  )
}
