import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { MoreHorizontal, X } from 'lucide-react'
import { cx } from '../../lib/format'
import { BarButton } from '../layout/BarActions'
import { OppMark } from '../ui/GameCard'
import { Sheet } from '../ui/Sheet'
import { TeamLogo } from '../ui/TeamLogo'

/** One thing to do with a game: 分享, 列印, 修改資料… */
export interface GameAct { key: string; icon: ReactNode; label: string; title?: string; onClick?: () => void; to?: string; href?: string; popup?: boolean; tone?: 'critical'; /** the icon alone */ short?: boolean; disabled?: boolean; /** stands in the bar on a phone too */ first?: boolean }

const ROW = 'w-full h-13 px-5 flex items-center gap-3.5 text-[17px] font-medium text-left cursor-pointer hover:bg-surface-2 disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0'

/** What can be done with this game, in the bar over the page. A phone has room for the two most used; the rest are behind ⋯. */
export function GameActs({ acts, phone }: { acts: GameAct[]; phone: boolean }) {
  const [more, setMore] = useState(false)
  const rest = phone ? acts.filter((a) => !a.first) : []
  const row = (a: GameAct) => {
    const cls = cx(ROW, a.tone === 'critical' && 'text-critical-text'), inner = <>{a.icon}{a.label}</>
    if (a.to) return <Link to={a.to} className={cls}>{inner}</Link>
    if (a.href) return <a href={a.href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
    return <button type="button" disabled={a.disabled} onClick={() => { setMore(false); a.onClick?.() }} className={cls}>{inner}</button>
  }
  return (
    <>
      {acts.filter((a) => !rest.includes(a)).map(({ key, first: _, ...a }) => <BarButton key={key} {...a} />)}
      {rest.length > 0 && (
        <>
          <BarButton icon={<MoreHorizontal />} label="更多動作" onClick={() => setMore(true)} popup short />
          <Sheet open={more} onClose={() => setMore(false)} ariaLabel="這場比賽" side="bottom" desktopFrom="never">
            <ul data-nine className="m-0 p-0 pb-3 list-none">{rest.map((a) => <li key={a.key}>{row(a)}</li>)}</ul>
          </Sheet>
        </>
      )}
    </>
  )
}

/** A game over the list it was opened from: a bar of its own, and the same page under it. */
export function QuickView({ heading, acts, phone, onClose, children }: { heading: ReactNode; acts: GameAct[]; phone: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <div data-nine className="min-h-full bg-bg">
      <div className="glass sticky top-0 z-30 h-14 pl-[var(--row-x)] pr-2 flex items-center gap-1 border-b border-border">
        <div className="flex-1 min-w-0 flex items-center">{heading}</div>
        <GameActs acts={acts} phone={phone} />
        <BarButton icon={<X />} label="關閉" onClick={onClose} short />
      </div>
      <div className="nine-page pb-5">{children}</div>
    </div>
  )
}

/** The score once the board has scrolled away: both marks, the names where there is room, the side that lost in grey. */
export function MiniScore({ sides, decided, label, onClick }: { sides: Array<{ name: string; ours: boolean; runs: number }>; /** there is a result: the loser is grey */ decided: boolean; label: string; onClick: () => void }) {
  const mark = (t: { name: string; ours: boolean }) => (t.ours ? <TeamLogo size={24} /> : <OppMark name={t.name} size={24} />)
  const name = (t: { name: string }) => <span className="max-sm:hidden min-w-0 truncate font-display text-[17px] font-bold">{t.name}</span>
  const runs = (i: 0 | 1) => <span className={cx('figure text-[28px] font-bold leading-none', decided && sides[i].runs < sides[1 - i].runs && 'text-[var(--score-dim)]')}>{sides[i].runs}</span>
  return (
    <button type="button" onClick={onClick} aria-label={`${label}，回到計分板`} title="回到計分板" className="h-11 min-w-0 flex items-center gap-2.5 text-ink cursor-pointer">
      {mark(sides[0])}{name(sides[0])}{runs(0)}<span className="figure text-[28px] font-bold leading-none text-[var(--score-dim)] -mx-1">:</span>{runs(1)}{name(sides[1])}{mark(sides[1])}
    </button>
  )
}
