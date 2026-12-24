import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/format'
import type { PlayerPhoto } from '../../data/playerPhotos'
import { recordDay, recordRun, recordSample, tieWho, type Headline, type RecordEntry, type Said } from '../../data/records'
import { Lead, Seams, useLeadBand, type LeadBand } from './Lead'
import { Plate } from './Plate'
import { Portrait } from './Portrait'

/** Where the holder stands in the band, by its width (Portrait takes numbers, not classes), as on 投球. */
const PLACE: Record<LeadBand, { at: number; tall: number; top: number; width: number; numberSize: number; numberWide?: number }> = {
  phone: { at: 0.7, tall: 1.06, top: 0.05, width: 620, numberSize: 0.78, numberWide: 0.66 },
  pad: { at: 0.68, tall: 1.12, top: 0.05, width: 900, numberSize: 1 },
  desk: { at: 0.66, tall: 1.16, top: 0.05, width: 1200, numberSize: 1 },
}
/** The seams of a ball where nobody can be shown: at the right, where he would stand, clear of the words. */
const Bare = () => (
  <>
    <Seams h={400} half={230} className="top-0 left-[74%]! hidden @5xl/lead:block" />
    <Seams w={820} h={330} half={150} r={620} gap={18} className="top-0 left-[78%]! hidden @2xl/lead:block @5xl/lead:hidden" />
    <Seams w={390} h={300} half={74} r={480} gap={17} opacity={0.2} className="top-0 left-[96%]! @2xl/lead:hidden" />
  </>
)
const LINK = 'hover:underline underline-offset-4 decoration-1'
/** The name and the line under it, 44 px each under a finger without standing further apart: the one's room goes up, the other's down. */
const UP = cx(LINK, "pointer-coarse:relative pointer-coarse:after:content-[''] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-top-3.5 pointer-coarse:after:bottom-1.5")
const DOWN = cx(LINK, "pointer-coarse:relative pointer-coarse:after:content-[''] pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-top-2 pointer-coarse:after:-bottom-[19px]")
export const gameHref = (id: string) => `/games?game=${encodeURIComponent(id)}`
export const careerHref = (name: string) => `/players?player=${encodeURIComponent(name)}&tab=career`

/**
 * 紀錄簿的開場 (2026-12-24): one record of the view that is open (data/records `headline`), its value the page's one large figure, and
 * the player who holds it lit in his own photo (his number where he has none). A team's record is a game: its score on two plates.
 */
export function RecordLead({ title, name, lead, said, photo, number, ready = true, mayRead }: {
  title: string; /** 「單場安打」; the view's own name while nothing is recorded in it */ name: string; lead: Headline | null; said: Said
  photo?: PlayerPhoto; number?: string; /** the photos have been read (or there are none to read) */ ready?: boolean; mayRead: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const band = useLeadBand(box, !lead)
  if (!lead) return (
    <Lead title={title} art={<Bare />} bodyClassName="flex flex-col justify-end h-[200px] pb-6 @2xl/lead:h-[240px] @2xl/lead:pb-[34px]">
      <p className="m-0 font-display font-bold text-[14px] @2xl/lead:text-[20px] leading-[1.4]">{name}</p>
      <p className="m-0 font-display font-bold text-[28px] @2xl/lead:text-[40px] leading-[1.3]">還沒有紀錄</p>
    </Lead>
  )
  const { list, entries, others } = lead, e = entries[0] as RecordEntry | undefined
  const value = e?.display ?? list.moreDisplay, score = e?.score
  const art = score ? null : ready && !photo && !number ? <Bare /> : <Portrait photo={photo} number={ready ? number : undefined} wash="both" batting={list.side === 'bat'} far={list.side === 'bat' && !!photo?.bat} eager {...PLACE[band]} />
  return (
    <Lead title={title} art={<div ref={box} className="absolute inset-0">{art}</div>} bodyClassName="flex h-[300px] pt-4 pb-4 @2xl/lead:h-[330px] @2xl/lead:pt-[26px] @2xl/lead:pb-6 @5xl/lead:h-[400px] @5xl/lead:pb-[26px]">
      <div className="min-w-0 flex-1 flex flex-col items-start">
        <p className="m-0 font-display font-bold text-[14px] @2xl/lead:text-[20px] leading-[1.4]">{name}</p>
        <p className="m-0 flex items-baseline gap-x-1.5 @5xl/lead:gap-x-3">
          {/* (a figure's own side bearing taken back, so it stands under the words) */}
          <span className="figure proportional-nums font-bold text-[88px] @5xl/lead:text-[136px] leading-none tracking-[-0.02em]" style={{ marginLeft: value.startsWith('1') ? '-0.06em' : '-0.03em' }}>{value}</span>
          {list.unit && <span className="font-bold text-[20px] @5xl/lead:text-[28px] leading-none">{list.unit}</span>}
        </p>
        <div className="mt-auto max-w-full">
          {!e ? <p className="m-0 font-display font-bold text-[28px] @5xl/lead:text-[40px] leading-[1.3]">{others} {tieWho(list)}並列</p>
            : <>
              <p className="m-0 flex flex-wrap items-baseline gap-x-2.5 font-display font-bold text-[28px] @5xl/lead:text-[40px] leading-[1.3]">
                {e.name ? (mayRead ? <Link to={careerHref(e.name)} className={UP}>{e.name}</Link> : e.name) : <GameLink e={e} className={UP}>對 {e.opponent}</GameLink>}
                {number && <span className="figure text-[20px] @5xl/lead:text-[28px] text-[var(--board-soft)]">{number}</span>}
                {others > 0 && <span className="text-[14px] @5xl/lead:text-[17px] text-[var(--board-soft)]" style={{ fontFamily: 'var(--font-body)' }}>另有 {others} {e.name ? '人' : '場'}</span>}
              </p>
              <What entries={entries} unit={list.unit} said={said} />
            </>}
        </div>
      </div>
      {score && <GameScore us={score.us} opp={score.opp} />}
    </Lead>
  )
}
/** The game's score on two plates, ours first, the losing side dim; a ball's seam comes down beside them (on a phone it goes behind them). */
function GameScore({ us, opp }: { us: number; opp: number }) {
  return (
    <div role="img" aria-label={`比分 ${us} 比 ${opp}`} className="relative shrink-0 self-end flex gap-2">
      {/* (the pair is so wide that only its left seam comes into the picture) */}
      <Seams h={400} half={406} className="-bottom-[26px] left-[calc(50%+160px)]! hidden @5xl/lead:block" />
      <Seams w={820} h={330} half={328} r={620} gap={18} className="-bottom-6 left-[calc(50%+150px)]! hidden @2xl/lead:block @5xl/lead:hidden" />
      <Seams w={390} h={300} half={74} r={480} gap={17} opacity={0.2} className="-bottom-4 left-[calc(50%+88px)]! @2xl/lead:hidden" />
      <span aria-hidden className="absolute -inset-4 bg-[var(--board)] @2xl/lead:hidden" />
      {[[us, us < opp], [opp, opp < us]].map(([v, lost], i) => (
        <Plate key={i} tone={lost ? 'dim' : 'ink'} className="relative w-20 h-20 @2xl/lead:w-[132px] @2xl/lead:h-[132px] @5xl/lead:w-[190px] @5xl/lead:h-[190px] @5xl/lead:rounded-[8px] text-[60px] @5xl/lead:text-[88px]">{v}</Plate>
      ))}
    </div>
  )
}
const GameLink = ({ e, className, children }: { e: RecordEntry; className: string; children: ReactNode }) => <Link to={gameHref(e.gameId!)} className={className}>{children}</Link>

/** What the record is: the game, or the season, the years, the days of a run. He did it more often: the newest two, and how many. */
function What({ entries, unit, said }: { entries: RecordEntry[]; unit: string; said: Said }) {
  const alone = entries.length === 1
  const one = (e: RecordEntry) => {
    if (e.score) return <span className="figure">{recordDay(e.date!, said)}</span>
    if (e.date) return <GameLink e={e} className={DOWN}><span className="figure">{recordDay(e.date, said)}</span> 對 {e.opponent}</GameLink>
    const run = e.from && recordRun(e.from, e.to ?? e.from, said)
    return alone ? <>{[e.season, run, recordSample(e, { unit })].filter(Boolean).join('・')}{e.ongoing && '，進行中'}</> : run || e.season
  }
  const and = entries[0].date ? '，' : '、', times = entries[0].date ? '場' : entries[0].from ? '次' : '季'
  return (
    <p className="m-0 text-[14px] @5xl/lead:text-[17px] leading-[1.6] text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]">
      {/* (each piece whole: a line ends between two of them) */}
      {entries.slice(0, 2).map((e, i) => <span key={i} className="inline-block">{one(e)}{i < entries.length - 1 && (i ? '，' : and)}</span>)}
      {entries.length > 2 && <span className="inline-block">共 {entries.length} {times}</span>}
    </p>
  )
}
