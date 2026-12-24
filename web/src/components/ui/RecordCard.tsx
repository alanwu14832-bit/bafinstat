import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/format'
import { recordDay, recordRun, recordSample, tieWho, valueRows, type RecordEntry, type RecordList, type Said } from '../../data/records'
import { Card } from './Card'
import { Plate } from './Plate'
import { careerHref, gameHref } from './RecordLead'

/** The room a value takes at 28 px on its plate, by its characters: the plates of a view are all as wide as its widest record, so the
 *  values hang in one line and the names stand in another. */
const PLATE = [56, 56, 56, 60, 68, 76, 84]
const plateWidth = (lists: RecordList[]) => PLATE[Math.min(PLATE.length - 1, Math.max(0, ...lists.map((l) => (l.entries[0]?.display ?? l.moreDisplay).length)))]

/** a list's name and the line under it, in px */
const HEAD = 33
/** How many of `max` columns blocks of these heights really fill, one under the other in their order (as the browser evens columns out).
 *  Two lists, or one long one and two short, leave the third empty: two wide columns stand better then. */
export function columnsUsed(tall: number[], max: number, gap = 36): number {
  if (!tall.length) return 1
  const used = (h: number) => { let n = 1, at = 0; for (const t of tall) { if (at && at + t > h) { n++; at = 0 } at += t + gap } return n }
  let h = Math.max(...tall)
  while (used(h) > max) h += 8
  return used(h)
}

/** A row beside a value, as high as the plate; what is in it is 28 px a line, 44 px under a finger. What does not fit beside a long
 *  name goes under it, whole, still at the right edge. */
const ROW = 'min-h-10 py-1.5 pointer-coarse:py-0 flex flex-wrap gap-x-3'
const LINE = 'min-h-7 pointer-coarse:min-h-11 flex items-center'
const NOTE = 'text-[14px] leading-[1.45] text-ink-2'
const LINK = 'hover:underline underline-offset-4 decoration-1'

/**
 * 紀錄簿's lists on one white card (2026-12-24), like the record board of a park: the value that stands hangs on a dark plate, every other
 * one is a figure under it, and beside each value stand all who hold it. What every row would repeat (the year, 進行中) is `said` once, over them.
 */
export function RecordsCard({ title, subtitle, corner, lists, said, mayRead }: { title: string; subtitle?: ReactNode; corner?: ReactNode; lists: RecordList[]; said: Said; mayRead: boolean }) {
  // the team's own figures of its only season, or of its only game: that season (that game) once over them, not on every row
  const only = (l: RecordList) => l.category === 'team' && l.entries.length === 1 && !l.moreTied && (l.entries[0].score ? said.oneGame : said.oneSeason && !l.entries[0].from)
  const together = [true, false].map((game) => lists.filter((l) => only(l) && !!l.entries[0].score === game)).filter((g) => g.length > 1)
  // the lists nobody is on yet come last, a line each; those with the same reason share one
  const held = lists.filter((l) => l.entries.length > 0 || l.moreTied > 0), nobody = new Map<string, RecordList[]>()
  for (const l of lists) if (!held.includes(l)) { const why = l.none ?? '還沒有紀錄'; nobody.set(why, [...(nobody.get(why) ?? []), l]) }
  const blocks: ReactNode[] = [], tall: number[] = []
  for (const l of held) {
    const group = together.find((g) => g.includes(l))
    if (!group) { blocks.push(<OneList key={l.id} list={l} said={said} mayRead={mayRead} />); tall.push(HEAD + valueRows(l).reduce((n, r) => n + 9 + r.holders.reduce((m, x) => m + 12 + 28 * x.entries.length, 0), l.moreTied ? 49 : 0)) }
    else if (group[0] === l) { blocks.push(<Together key={l.id} lists={group} said={said} />); tall.push(HEAD + 49 * group.length) }
  }
  if (nobody.size) tall.push(41 * nobody.size)
  if (nobody.size) blocks.push(
    <ul key="none" className={cx(BLOCK, 'm-0 px-0 pt-0 list-none')} aria-label="還沒有紀錄">
      {[...nobody].map(([why, of]) => (
        <li key={why} className={cx(ROW, 'items-center border-t border-border-strong')}>
          <span className="min-w-0 min-h-7 leading-7 font-display text-[17px] font-medium text-ink-2">{of.map((l) => l.title).join('、')}</span>
          <span className={cx(NOTE, 'grow text-right')}>{why}</span>
        </li>
      ))}
    </ul>)
  return (
    // (on paper a plain block: a flex box does not grow for a list that went on to the next sheet whole, and the next card came over it)
    <Card title={title} subtitle={subtitle} corner={corner} className="print:block" bodyClassName="@container">
      <div className={cx('columns-1 @xl:columns-2 gap-x-10 -mb-9', columnsUsed(tall, 3) > 2 && '@4xl:columns-3')} style={{ '--plate-w': `${plateWidth(lists)}px` } as CSSProperties}>{blocks}</div>
    </Card>
  )
}

const Head = ({ title, rule, side }: { title: ReactNode; rule?: string; side?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3 pb-2">
    <h3 className="min-w-0 text-[20px] leading-tight text-ink" title={rule}>{title}</h3>
    {side && <span className={cx(NOTE, 'text-right')}>{side}</span>}
  </div>
)
const BLOCK = 'break-inside-avoid pb-9'

function OneList({ list, said, mayRead }: { list: RecordList; said: Said; mayRead: boolean }) {
  const rows = valueRows(list)
  // runs that all go on: said once, beside the list's name
  const going = list.entries.length > 1 && list.entries.every((e) => e.from && e.ongoing)
  return (
    <section className={BLOCK}>
      <Head title={list.title} rule={list.rule} side={going ? '都在進行中' : list.least} />
      <ol className="m-0 p-0 list-none" aria-label={list.title}>
        {rows.map((r) => (
          <Value key={r.value} display={r.display} top={r.top}>
            {r.holders.map((x, i) => x.name
              ? <Holder key={x.name} name={x.name} entries={x.entries} list={list} said={said} top={r.top} mayRead={mayRead} going={going} />
              : <TeamLine key={i} e={x.entries[0]} said={said} top={r.top} />)}
          </Value>
        ))}
        {list.moreTied > 0 && <Value display={list.moreDisplay} top={!rows.length}><span className={ROW}><span className={cx(LINE, 'text-[17px] text-ink-2')}>{list.moreTied} {tieWho(list)}並列</span></span></Value>}
      </ol>
    </section>
  )
}

const Value = ({ display, top, children }: { display: string; top: boolean; children: ReactNode }) => (
  <li className="grid grid-cols-[var(--plate-w)_minmax(0,1fr)] gap-x-3.5 items-start border-t border-border-strong py-1">
    <span className="h-10 pointer-coarse:h-11 flex items-center">{top ? <Plate className="w-full h-10 text-[28px]">{display}</Plate> : <span className="figure w-full text-center text-[20px] font-semibold leading-none">{display}</span>}</span>
    <div className="min-w-0">{children}</div>
  </li>
)

/** One person, and every time he did it: the games under one another, closer than the next name. */
function Holder({ name, entries, list, said, top, mayRead, going }: { name: string; entries: RecordEntry[]; list: RecordList; said: Said; top: boolean; mayRead: boolean; going: boolean }) {
  const cls = cx(LINE, 'min-w-0 font-display leading-tight', top ? 'text-[20px] font-bold' : 'text-[17px] font-medium')
  return (
    <div className={cx(ROW, 'items-start')}>
      {mayRead ? <Link to={careerHref(name)} className={cx(cls, LINK)}>{name}</Link> : <span className={cls}>{name}</span>}
      <div className="grow min-w-0 flex flex-col items-end">
        {entries.map((e, i) => <When key={i} e={e} list={list} said={said} going={going} />)}
      </div>
    </div>
  )
}

/** The game, or the season, the years, the days of a run, with what they are worth (55 打席). */
function When({ e, list, said, going }: { e: RecordEntry; list: RecordList; said: Said; going: boolean }) {
  const cls = cx(LINE, NOTE, 'min-w-0 gap-x-1.5 text-right')
  const state = [e.ongoing && !said.ongoing && !going && '進行中', e.active && !said.active && '現役', e.demo && !said.demo && '示範'].filter(Boolean).join('・')
  const tail = state && <span className="shrink-0">{state}</span>
  if (e.date) return said.oneGame ? null : <Link to={gameHref(e.gameId!)} className={cx(cls, LINK)}><span><span className="figure">{recordDay(e.date, said)}</span> 對 {e.opponent}</span>{tail}</Link>
  const run = e.from && recordRun(e.from, e.to ?? e.from, said)
  const what = run || [!said.oneSeason && e.season, recordSample(e, list)].filter(Boolean).join('・')
  if (!what && !state) return null
  const inner = <>{what && <span className="figure-body">{what}</span>}{tail}</>
  return run && e.gameId ? <Link to={gameHref(e.gameId)} className={cx(cls, LINK)}>{inner}</Link> : <span className={cls}>{inner}</span>
}

const Score = ({ s }: { s: NonNullable<RecordEntry['score']> }) => <span className="figure shrink-0 text-[17px] font-semibold text-ink">{s.us}<span className="text-[var(--score-dim)]">:{s.opp}</span></span>
/** 「15 場 14 勝 1 敗，進行中」 */
const seasonText = (e: RecordEntry) => <>{e.context.replace('・', ' ')}{e.ongoing && '，進行中'}</>

/** One game of the team's, one season or one run: one link, whatever is in it. */
function TeamLine({ e, said, top }: { e: RecordEntry; said: Said; top: boolean }) {
  const main = cx('min-w-0 min-h-7 leading-7', top ? 'text-[20px] font-bold' : 'text-[17px] font-medium'), side = 'grow flex items-center justify-end gap-x-3 min-h-7'
  const inner = e.score
    ? <>
        <span className={cx(main, 'font-display')}>對 {e.opponent}</span>
        <span className={side}>
          <span className={NOTE}>{e.inning && <>第 <span className="figure">{e.inning}</span> 局　</>}<span className="figure">{recordDay(e.date!, said)}</span></span>
          <Score s={e.score} />
        </span>
      </>
    : e.from
      ? <><span className={cx(main, 'figure')}>{recordRun(e.from, e.to ?? e.from, said)}</span>{e.ongoing && <span className={cx(side, NOTE)}>進行中</span>}</>
      : <><span className={cx(main, 'figure-body')}>{e.title}</span><span className={cx(side, NOTE)}>{seasonText(e)}</span></>
  const cls = cx(ROW, 'pointer-coarse:min-h-11 content-center text-ink')
  return e.gameId ? <Link to={gameHref(e.gameId)} className={cx(cls, LINK)}>{inner}</Link> : <span className={cls}>{inner}</span>
}

/** The figures of one season (or of one game) under its own head: a plate each, and what it counts. */
function Together({ lists, said }: { lists: RecordList[]; said: Said }) {
  const e = lists[0].entries[0]
  return (
    <section className={BLOCK}>
      {e.score
        ? <Head title={<Link to={gameHref(e.gameId!)} className={LINK}><span className="figure">{recordDay(e.date!, said)}</span> 對 {e.opponent}</Link>} side={<Score s={e.score} />} />
        : <Head title="單季" side={seasonText(e)} />}
      <ol className="m-0 p-0 list-none">
        {lists.map((l) => <Value key={l.id} display={l.entries[0].display} top><span className={ROW}><span className={cx(LINE, 'font-display text-[17px] font-medium')} title={l.rule}>{l.title}</span></span></Value>)}
      </ol>
    </section>
  )
}
