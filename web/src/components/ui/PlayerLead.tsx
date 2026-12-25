import { useRef, type RefObject } from 'react'
import { ChevronDown } from 'lucide-react'
import { Lead } from './Lead'
import { PlayerStage, type Slack } from './PlayerArt'
import { RollingNumber } from '../motion/RollingNumber'
import { cx } from '../../lib/format'
import type { PlayerPhoto } from '../../data/playerPhotos'
import type { LeadStat, PlayerLeadData } from '../../data/playerLead'

/** The page's figure and the five under it, on a dark ground. `small`: under the sample the site asks for, his rates are grey. */
export function LeadFigures({ data, small, figureClass, factClass, children }: { data: PlayerLeadData; small?: boolean; figureClass: string; factClass: string; children?: React.ReactNode }) {
  const grey = (s: LeadStat) => small && s.rate && 'text-[var(--board-dim)]'
  return (
    <>
      {data.figure && (
        <div>
          <div className="flex items-baseline gap-2.5 text-[14px] leading-[1.4]">
            <span className="font-bold">{data.figure.label}</span>
            <span className="text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]">{data.figure.note}</span>
          </div>
          <div className={cx('figure -ml-[0.04em] font-bold leading-[0.92] tracking-[-0.02em]', figureClass, grey(data.figure))}><RollingNumber text={data.figure.value} /></div>
        </div>
      )}
      {children}
      {data.facts.length > 0 && (
        <dl className="flex justify-between gap-x-3 @2xl/lead:justify-start @2xl/lead:gap-x-10 @5xl/lead:gap-x-14">
          {data.facts.map((s) => (
            <div key={s.label} className="flex flex-col-reverse">
              <dt className="text-[14px] leading-[1.5] whitespace-nowrap text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]">{s.label}</dt>
              <dd className={cx('figure m-0 font-bold leading-none', factClass, grey(s))}>{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

/**
 * 球員卡, the opening of the 球員 page (2026-12-24): the player over his photo (components/ui/PlayerArt), his name and jersey number
 * at the top left, the page's figure at the foot and five more under it. The name opens the list (`picker`); without it, the same
 * drawing for the 照片 dialog's preview, `wide` or a phone's.
 */
export function PlayerLead({ name, number, sub, data, photo, wide, still, picker, onSlack }: {
  name: string; number?: string; sub?: string; data: PlayerLeadData; photo?: PlayerPhoto
  wide?: boolean; still?: boolean
  picker?: { button: RefObject<HTMLButtonElement | null>; open: boolean; toggle: () => void }
  onSlack?: (s: Slack) => void
}) {
  const words = useRef<HTMLDivElement>(null)
  // (the name and the number carry the view-transition names 球員快看 hands over: lib/viewTransition; the preview is no destination)
  const travels = (n: string) => (still ? undefined : { viewTransitionName: n })
  return (
    <Lead title="球員" art={<PlayerStage photo={photo} number={number} playKey={name} words={words} wide={wide} still={still} onSlack={onSlack} />}
      bodyClassName={cx('flex flex-col pt-[14px] pb-4 @2xl/lead:pt-6 @5xl/lead:pt-8 @2xl/lead:pb-6', data.figure || photo ? 'min-h-[450px] @5xl/lead:min-h-[480px]' : 'min-h-[260px]')}>
      <div ref={words} className="flex-1 flex flex-col items-start">
        <div className="relative max-w-full">
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <h2 className="m-0 font-display font-black text-[40px] leading-[1.25] [word-break:keep-all] [overflow-wrap:anywhere]" style={travels('player-name')}>{name}</h2>
            {number && <span className="figure font-bold text-[40px] leading-none text-[color-mix(in_srgb,var(--board-ink)_86%,transparent)]" style={travels('player-number')}>{number}</span>}
          </div>
          {sub && <p className="m-0 text-[14px] leading-[1.6] text-[color-mix(in_srgb,var(--board-ink)_90%,transparent)]">{sub}</p>}
          {picker && (
            <>
              <span aria-hidden className="mt-2 inline-flex items-center gap-1 h-8 pl-3 pr-2 rounded-full bg-[color-mix(in_srgb,var(--board-ink)_16%,var(--board))] text-[14px] font-medium">換球員<ChevronDown className={cx('size-4 transition-transform motion-reduce:transition-none', picker.open && 'rotate-180')} /></span>
              {/* (the whole block opens the list; it lies over the words, so the name stays a heading) */}
              <button ref={picker.button} type="button" onClick={picker.toggle} aria-label={`換球員，現在是${name}`} aria-expanded={picker.open} aria-haspopup="dialog" aria-controls="roster-panel"
                className="absolute -inset-x-2 -inset-y-1 rounded-[12px] cursor-pointer transition-colors motion-reduce:transition-none hover:bg-[color-mix(in_srgb,var(--board-ink)_7%,transparent)]" />
            </>
          )}
        </div>
        <div className="mt-auto pt-10 w-full flex flex-col gap-3 @2xl/lead:gap-6" style={travels('player-figures')}>
          <LeadFigures data={data} figureClass="text-[88px] @5xl/lead:text-[136px]" factClass="text-[28px] @5xl/lead:text-[40px]" />
        </div>
      </div>
    </Lead>
  )
}
