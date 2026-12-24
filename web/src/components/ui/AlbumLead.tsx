import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Plus } from 'lucide-react'
import { linkNames, linkText, type AlbumEntry, type AlbumLink } from '../../data/albums'
import type { PlayerPhoto } from '../../data/playerPhotos'
import { monthDay } from '../../lib/dates'
import { cx } from '../../lib/format'
import { DayFigure, Lead, LeadButton, Seams, useLeadBand, type LeadBand } from './Lead'
import type { GameStar } from './GameCard'
import { Plate } from './Plate'
import { Portrait } from './Portrait'

/** Where the man of the game stands in the band, by its width (Portrait takes numbers, not classes): at the right, clear of the day; a
 *  number in his place ends over his name, and on a phone it is as wide as the day leaves room for. */
const PLACE: Record<LeadBand, { at: number; tall: number; top: number; width: number; numberSize: number }> = {
  phone: { at: 0.84, tall: 1.06, top: 0.05, width: 620, numberSize: 0.78 },
  pad: { at: 0.76, tall: 1.12, top: 0.05, width: 900, numberSize: 0.72 },
  desk: { at: 0.77, tall: 1.16, top: 0.05, width: 1200, numberSize: 0.74 },
}
const beside = (day: string) => ({ 3: 0.52, 4: 0.42 })[day.length] ?? 0.28
/** The seams of a ball where nobody can be shown (an outing, a game nobody hit in): at the right, clear of the words. */
const Bare = () => (
  <>
    <Seams h={400} half={230} className="top-0 left-[76%]! hidden @5xl/lead:block" />
    <Seams w={820} h={330} half={150} r={620} gap={18} className="top-0 left-[80%]! hidden @2xl/lead:block @5xl/lead:hidden" />
    <Seams w={390} h={360} half={74} r={480} gap={17} opacity={0.2} className="top-0 left-[96%]! @2xl/lead:hidden" />
  </>
)
/** A number stands over his name, so on a very wide screen it keeps to the cards' column (a photo runs on to the edge of the band). */
const COLUMN = 'absolute inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[calc(var(--content-max)+2*var(--page-x))]'
/** How many links stand in the opening; the others are in its row. */
const MOST = 3

/** What a link reads in the opening: 「開啟相簿」 for the only album (「開啟影片」 where a video is all there is), else as in its row. */
function buttons({ photos, videos }: AlbumEntry): Array<{ link: AlbumLink; text: string; by?: string }> {
  const links = [...photos, ...videos], names = linkNames(links), one = photos.length === 1 ? photos[0] : links.length === 1 ? links[0] : undefined
  return links.map((link, i) => (link === one && !names[i].note ? { link, text: `開啟${names[i].kind}` } : { link, text: linkText(names[i]), by: link === one ? undefined : names[i].by }))
}

/**
 * 相簿的開場 (2026-12-24): the newest day that has photos or a video. The day is the page's one large figure, its links are what there is to
 * press, and the man of that game stands beside them (his photo, his number where he has none).
 */
export function AlbumLead({ title, entry, word = '還沒有相簿', versus, score, star, photo, number, ready = true, mayRead, onMore, onAdd }: {
  title: string; /** none: no album at all, and `word` says so */ entry?: AlbumEntry; word?: string
  /** 「vs 工海物治」 */ versus?: string; /** the game's score, ours first; none while nothing is recorded */ score?: { us: number; opp: number; lost?: 'us' | 'opp' }
  star?: GameStar; photo?: PlayerPhoto; number?: string; /** the photos have been read (or there are none to read) */ ready?: boolean
  mayRead: boolean; /** more links than fit: to its row */ onMore?: () => void; /** whoever may add one */ onAdd?: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const band = useLeadBand(box, !entry)
  if (!entry) return (
    <Lead title={title} art={<Bare />} bodyClassName="flex flex-col justify-end items-start gap-4 min-h-[200px] py-6 @2xl/lead:min-h-[240px] @2xl/lead:pb-[34px]">
      <p className="m-0 font-display font-bold text-[28px] @2xl/lead:text-[40px] leading-[1.3]">{word}</p>
      {onAdd && <LeadButton onClick={onAdd} icon={<Plus aria-hidden />}>新增相簿</LeadButton>}
    </Lead>
  )
  const all = buttons(entry), game = entry.game
  const man = star && (
    <>
      <span className="flex items-baseline justify-end gap-1.5 font-display font-bold text-[20px] leading-[1.3]">{star.name}{number && <span className="figure text-[17px] text-[var(--board-soft)]">{number}</span>}</span>
      <span className="block text-[14px] leading-[1.5] text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]">{star.text}</span>
    </>
  )
  const art = !star || (ready && !photo && !number) ? <Bare /> : (
    <Portrait photo={photo} number={ready ? number : undefined} wash="both" batting far={!!photo?.bat} eager {...PLACE[band]} numberWide={band === 'phone' ? beside(monthDay(entry.date)) : 1}>
      {/* (his name stands on his own legs: white trousers, as often as not) */}
      {photo && <span className="absolute inset-x-0 bottom-0 h-[120px] bg-[linear-gradient(0deg,color-mix(in_srgb,var(--board)_88%,transparent)_50%,transparent)]" />}
    </Portrait>
  )
  return (
    <Lead title={title} art={<div ref={box} className={photo ? 'absolute inset-0' : COLUMN}>{art}</div>} bodyClassName="flex flex-col items-start min-h-[300px] pt-4 pb-4 @2xl/lead:min-h-[330px] @2xl/lead:pt-[26px] @2xl/lead:pb-6 @5xl/lead:min-h-[400px] @5xl/lead:pb-[26px]">
      <p className="m-0 font-display font-bold text-[14px] @2xl/lead:text-[20px] leading-[1.4]">{entry.photos.length ? '最新的相簿' : '最新的影片'}</p>
      <DayFigure date={entry.date} className="mt-2 @5xl/lead:mt-3" />
      {/* (a long name breaks before it comes to the seams, or to him; the plates then stand under it) */}
      <div className={cx('mt-2 @5xl/lead:mt-4 flex flex-wrap items-center gap-x-5 gap-y-2', versus ? 'max-w-full @2xl/lead:max-w-[460px] @5xl/lead:max-w-[680px]' : 'max-w-[256px] @2xl/lead:max-w-[430px] @5xl/lead:max-w-[560px]')}>
        <p className="m-0 min-w-0 font-display font-bold text-[28px] @5xl/lead:text-[40px] leading-[1.3] text-balance">{versus ?? entry.title}</p>
        {score && (
          <span role="img" aria-label={`比分 ${score.us} 比 ${score.opp}`} className="hidden @2xl/lead:flex gap-1.5">
            {(['us', 'opp'] as const).map((side) => <Plate key={side} tone={score.lost === side ? 'dim' : 'ink'} className="min-w-10 h-10 px-1.5 text-[28px] @5xl/lead:min-w-[52px] @5xl/lead:h-[52px] @5xl/lead:text-[40px]">{score[side]}</Plate>)}
          </span>
        )}
      </div>
      {/* (where his name does not fit beside the buttons it goes under them: the ground is darkest at the foot) */}
      <div className="mt-auto pt-6 w-full flex flex-wrap items-end gap-2">
        {all.slice(0, MOST).map(({ link, text, by }) => (
          <LeadButton key={link.id} href={link.url} icon={<ExternalLink aria-hidden />}>{text}{by && <span className="font-medium">{by} 攝</span>}</LeadButton>
        ))}
        {all.length > MOST && <LeadButton quiet onClick={onMore}>還有 {all.length - MOST} 個</LeadButton>}
        {game && <LeadButton quiet to={`/games/${encodeURIComponent(game.id)}`}>看這場</LeadButton>}
        {man && (mayRead ? <Link to={`/players?player=${encodeURIComponent(star.name)}`} className="ml-auto pl-2 shrink-0 text-right hover:underline underline-offset-4 decoration-1">{man}</Link> : <p className="m-0 ml-auto pl-2 shrink-0 text-right">{man}</p>)}
      </div>
    </Lead>
  )
}
