import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { KCard } from './Plate'
import { Portrait } from './Portrait'
import { LeadFigures } from './PlayerLead'
import { cx } from '../../lib/format'
import type { PlayerPhoto } from '../../data/playerPhotos'
import type { PlayerLeadData } from '../../data/playerLead'

/** the cards one row holds: a phone's, and an iPad's or a computer's */
const ROOM = { phone: 9, wide: 18 }

/** 三振牌 in the order they came, one row; the ones past its end as a count. */
function KRow({ cards }: { cards: { called: boolean }[] }) {
  if (!cards.length) return null
  const more = (n: number, cls: string) => n > 0 && <span className={cx('figure self-center pl-1.5 text-[20px] font-bold', cls)}>＋{n}</span>
  return (
    <div aria-hidden data-k-row className="flex gap-1">
      {cards.slice(0, ROOM.wide).map((k, i) => <KCard key={i} called={k.called} size="l" className={i >= ROOM.phone ? 'hidden! @2xl/lead:inline-flex!' : undefined} />)}
      {more(cards.length - ROOM.phone, '@2xl/lead:hidden')}
      {more(cards.length - ROOM.wide, 'hidden @2xl/lead:block')}
    </div>
  )
}

/**
 * The other half of a player who bats and pitches (2026-12-24), at the end of the tab: a dark block with that half's figure and
 * five more, on 投球 his strikeouts as cards. All of it opens that tab. His photo is the one the opening did not lead with: on 打擊
 * the front photo where it is known to show him at bat, else the background behind the cut-out, with him lit in it; with one photo
 * only, it comes closer than up there.
 */
export function OtherHalf({ title, to, onOpen, data, small, cards = [], photo, number }: { title: '打擊' | '投球'; to: string; onOpen: () => void; data: PlayerLeadData; small?: boolean; cards?: { called: boolean }[]; photo?: PlayerPhoto; number?: string }) {
  if (!data.figure) return null
  const batting = title === '打擊' && !!photo?.bat
  const second = photo?.bg && !batting ? { bg: photo.bg, look: photo.look } : photo
  const closer = !photo?.fg
  const says = [`${data.figure.label} ${data.figure.value}（${data.figure.note}）`, ...data.facts.map((f) => (f.label === 'WHIP' || f.label.startsWith('勝敗') ? `${f.label} ${f.value}` : `${f.value} ${f.label}`))].join('，')
  // (the focus ring is drawn inside, over the photo: outside it would be white on the page's pale ground)
  return (
    <Link to={to} replace onClick={onOpen} data-bleed data-board data-other-half aria-label={`${title}：${says}`}
      className="@container/lead group relative block -mb-6 md:-mb-10 overflow-clip bg-[var(--board)] text-[var(--board-ink)] focus-visible:outline-none focus-visible:rounded-none after:pointer-events-none after:absolute after:inset-1.5 after:z-[2] after:rounded-[6px] after:border-2 after:border-[var(--board-ink)] after:opacity-0 focus-visible:after:opacity-100">
      <Portrait photo={second} number={number} numberSize={0.82} at={0.74} tall={closer ? 1.35 : 1.06} top={0.07} wash="both" width={900} batting={batting} alone={batting} />
      <div className="lead-in flex flex-col min-h-[330px] pt-4 pb-4 @2xl/lead:pt-6 @2xl/lead:pb-6">
        <h2 className="m-0 flex items-center gap-1 text-[28px] leading-[1.35]">{title}<ChevronRight aria-hidden className="size-6 text-[var(--board-soft)] transition-transform motion-reduce:transition-none group-hover:translate-x-1" /></h2>
        {/* (with no cards between them the figure stands on its five, as in the opening) */}
        <div className={cx('mt-1 flex-1 flex flex-col gap-3.5', cards.length ? 'justify-between' : 'justify-end')}>
          <LeadFigures data={data} small={small} figureClass="text-[88px]" factClass="text-[28px]"><KRow cards={cards} /></LeadFigures>
        </div>
      </div>
    </Link>
  )
}
