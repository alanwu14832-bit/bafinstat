import { Link } from 'react-router-dom'
import type { GameStar } from '../../data/gameStars'
import type { PlayerPhoto } from '../../data/playerPhotos'
import { Portrait } from '../ui/Portrait'

/** To his own page, on the half of it this is about; plain text where the 球員 pages are closed to the reader. */
const Who = ({ s, open, className, children }: { s: GameStar; open: boolean; className: string; children: React.ReactNode }) => (open
  ? <Link to={`/players?player=${encodeURIComponent(s.name)}${s.pitching ? '&tab=pitching' : ''}`} className={`${className} tap-44 inline-block hover:underline underline-offset-4 decoration-1`}>{children}</Link>
  : <span className={className}>{children}</span>)

/**
 * 誰決定了這一場 (data/gameStars), the dark block of a game's page: the winning pitcher lit against his own photo (his number where he has
 * none) with four figures, and under him who saved it and the best batter.
 */
export function GameStarsCard({ stars, photo, number, open }: { stars: GameStar[]; photo?: PlayerPhoto; number?: string; /** the names lead to the 球員 pages */ open: boolean }) {
  const [lead, ...others] = stars
  if (!lead) return null
  return (
    <section aria-label={`${lead.label} ${lead.name}`} data-board className="@container/stars relative overflow-hidden rounded-[var(--radius)] bg-[var(--board)] text-[var(--board-ink)] grow">
      <Portrait photo={photo} number={number} at={0.7} tall={1.02} top={0.05} wide={1.04} batting={!lead.pitching} wash="left" width={620} numberSize={0.6} />
      <div className="relative min-h-[264px] @lg/stars:min-h-[320px] h-full flex flex-col justify-between gap-6 px-[var(--card-x)] pt-5 pb-[18px] @lg/stars:pt-[26px] @lg/stars:pb-6">
        <div>
          <p className="text-[14px] leading-[1.4] font-bold text-[var(--board-soft)]">{lead.label}</p>
          <p className="flex items-baseline gap-2 @lg/stars:gap-3">
            <Who s={lead} open={open} className="font-display font-bold text-[28px] @lg/stars:text-[40px] leading-[1.35]">{lead.name}</Who>
            {number && <span className="figure font-bold text-[20px] @lg/stars:text-[28px] leading-none">{number}</span>}
          </p>
          <dl className="m-0 mt-2 @lg/stars:mt-3 flex gap-3.5 @min-[330px]/stars:gap-5 @lg/stars:gap-7">
            {lead.figures.map((f) => (
              <div key={f.label} className="flex flex-col-reverse"><dt className="text-[14px] leading-[1.5] font-medium text-[var(--board-soft)]">{f.label}</dt><dd className="m-0 figure font-bold text-[40px] @lg/stars:text-[60px] leading-none -ml-[0.04em]">{f.value}</dd></div>
            ))}
          </dl>
        </div>
        {others.length > 0 && (
          <div className="flex gap-7 @lg/stars:gap-10">
            {others.map((o) => (
              <div key={o.label} className="min-w-0">
                <p className="text-[14px] leading-[1.5] font-bold text-[var(--board-soft)]">{o.label}</p>
                <p className="leading-[1.3]"><Who s={o} open={open} className="font-display font-bold text-[20px]">{o.name}</Who></p>
                <p className="text-[14px] leading-[1.45] font-medium text-[var(--board-soft)] text-balance">{o.line}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
