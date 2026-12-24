import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PitchingLine } from '../../data/stats'
import type { PlayerPhoto } from '../../data/playerPhotos'
import { f2, f3, pct } from '../../lib/fmt'
import { Lead, Seams } from './Lead'
import { Portrait } from './Portrait'

/** The most innings first; level on innings, the lower 防禦率, then the most batters. The opening's man and 投手's first row are one. */
export const byInnings = (a: PitchingLine, b: PitchingLine): number =>
  b.outs - a.outs || (a.era === b.era ? 0 : (a.era ?? Infinity) - (b.era ?? Infinity)) || b.bf - a.bf
/** The man of the opening: the most innings in the games shown. */
export const mostInnings = (rows: PitchingLine[]): PitchingLine | undefined => rows.filter((p) => p.bf > 0 || p.outs > 0).sort(byInnings)[0]

type Band = 'phone' | 'pad' | 'desk'
/** Where he stands in the band, by its width (Portrait takes numbers, not classes): lit, at the right, his head clear of the top;
 *  a number in his place stays over the row of figures and beside 防禦率 on a phone. */
const PLACE: Record<Band, { at: number; tall: number; top: number; width: number; numberSize: number; numberWide?: number }> = {
  phone: { at: 0.63, tall: 1, top: 0.05, width: 620, numberSize: 0.78, numberWide: 0.66 },
  pad: { at: 0.68, tall: 1.12, top: 0.05, width: 900, numberSize: 1 },
  desk: { at: 0.66, tall: 1.16, top: 0.05, width: 1200, numberSize: 1 },
}

/** The seams of 打擊's opening where nobody can be shown: at the right, where he would stand, clear of the words. */
const Bare = () => (
  <>
    <Seams h={400} half={230} className="top-0 left-[74%]! hidden @5xl/lead:block" />
    <Seams w={820} h={330} half={150} r={620} gap={18} className="top-0 left-[78%]! hidden @2xl/lead:block @5xl/lead:hidden" />
    <Seams w={390} h={300} half={74} r={480} gap={17} opacity={0.2} className="top-0 left-[96%]! @2xl/lead:hidden" />
  </>
)

/**
 * 投球的開場 (2026-12-24): 我隊防禦率 is the page's one large figure, over the pitcher who has thrown the most innings (his photo, lit; his
 * number where he has none). His name opens him; every figure leads to the 投手成績 table sorted by it.
 */
export function PitchingLead({ title, team, games, pitcher, number, photo, ready = true, onPick }: {
  title: string; team: PitchingLine; /** how many games the page shows */ games: number
  /** none: these games have no pitching on record */ pitcher?: PitchingLine; number?: string; photo?: PlayerPhoto
  /** the photos have been read (or there are none to read): until then no number stands in for one still on its way */
  ready?: boolean; onPick: (name: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [band, setBand] = useState<Band>('phone')
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    // (the same widths as the classes below: @2xl/lead, @5xl/lead)
    const read = () => setBand(el.clientWidth >= 1024 ? 'desk' : el.clientWidth >= 672 ? 'pad' : 'phone')
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
    // (a filter with no pitching draws no box to measure: read again once there is one)
  }, [!pitcher])
  if (!pitcher) return (
    <Lead title={title} art={<Bare />} bodyClassName="flex items-end h-[200px] pb-6 @2xl/lead:h-[240px] @2xl/lead:pb-[34px]">
      <p className="m-0 font-display font-bold text-[28px] @2xl/lead:text-[40px] leading-[1.3]">{games === 1 ? '這場' : <>這 <span className="figure">{games}</span> 場</>}沒有投球紀錄</p>
    </Lead>
  )
  const era = f2(team.era)
  const figures = [
    { label: '局', value: team.ipDisplay, to: '?view=basic&sort=outs#stats' },
    { label: '被打擊率', value: f3(team.oppAvg), to: '?view=advanced&sort=oppAvg&dir=asc#stats' },
    { label: 'WHIP', value: f2(team.whip), to: '?view=basic&sort=whip&dir=asc#stats' },
    { label: 'CSW', value: pct(team.cswPct), to: '?view=process&sort=cswPct#stats', title: '沒揮棒的好球＋揮空 ÷ 用球數' },
  ]
  return (
    <Lead title={title} bodyClassName="flex flex-col h-[300px] pt-4 pb-4 @2xl/lead:h-[330px] @2xl/lead:pt-[26px] @2xl/lead:pb-6 @5xl/lead:h-[400px] @5xl/lead:pb-[26px]"
      art={<div ref={box} className="absolute inset-0">{ready && !photo && !number ? <Bare /> : <Portrait photo={photo} number={ready ? number : undefined} wash="both" eager {...PLACE[band]} />}</div>}>
      <button type="button" data-row-key={pitcher.name} onClick={() => onPick(pitcher.name)} className="self-start -my-1.5 py-1.5 px-0 bg-transparent text-left cursor-pointer group/who">
        <span className="flex items-baseline gap-1.5 @5xl/lead:gap-2.5 font-display font-bold text-[17px] @2xl/lead:text-[20px] @5xl/lead:text-[28px] leading-[1.3] group-hover/who:underline underline-offset-4 decoration-1">
          {pitcher.name}{number && <span className="figure text-[var(--board-soft)]">{number}</span>}
        </span>
        <span className="flex gap-3.5 text-[14px] @5xl/lead:text-[17px] leading-[1.5] text-[var(--board-soft)]">
          <span><span className="figure">{pitcher.ipDisplay}</span> 局</span>{pitcher.era !== null && <span>防禦率 <span className="figure">{f2(pitcher.era)}</span></span>}
        </span>
      </button>
      <Link to="?view=basic&sort=era&dir=asc#stats" aria-label={`我隊防禦率 ${era}`} className="self-start mt-[22px] @2xl/lead:mt-auto">
        <span className="block font-display font-bold text-[14px] @2xl/lead:text-[20px] leading-[1.4]">我隊防禦率</span>
        {/* (a figure's own side bearing taken back, so it stands under the words) */}
        <span className="figure proportional-nums block font-bold text-[88px] @5xl/lead:text-[136px] leading-none tracking-[-0.02em]" style={{ marginLeft: era.startsWith('1') ? '-0.06em' : '-0.03em' }}>{era}</span>
      </Link>
      <ul className="mt-auto flex justify-between @2xl/lead:justify-start @2xl/lead:gap-x-10 @5xl/lead:gap-x-14">
        {figures.map((f) => (
          <li key={f.label}>
            <Link to={f.to} title={f.title} className="block">
              <span className="figure proportional-nums block font-bold text-[28px] @5xl/lead:text-[40px] leading-none">{f.value}</span>
              <span className="block text-[14px] leading-[1.6] text-[var(--board-soft)]">{f.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Lead>
  )
}
