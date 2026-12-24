import { eventText, situationText, type GameEvent } from '../../data/winTimeline'
import type { BattingPA, PitchingPA } from '../../data/types'
import { signedPts } from '../../lib/fmt'
import { cx } from '../../lib/format'

/**
 * 本場關鍵 5 打席: the plate appearances that moved our win probability most, as a list (never a table: the game
 * simulations find the box score by its 打者／投手 header). A tap opens that half-inning's 逐球.
 */
export function KeyPlays({ events, rows, onPick }: { events: GameEvent[]; rows: { bat: BattingPA[]; pit: PitchingPA[] }; onPick?: (e: GameEvent) => void }) {
  if (!events.length) return <p className="text-[14px] text-ink-2">這場沒有逐打席紀錄。</p>
  return (
    <ol className="m-0 p-0 list-none">
      {events.map((e, i) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] leading-[1.4] font-medium text-ink">{eventText(e, rows, { count: true })}</span>
              <span className="block text-[14px] leading-[1.5] text-ink-2">{situationText(e)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className={cx('block figure text-[20px] font-bold leading-[1.2]', e.wpa > 0 ? 'text-good-text' : e.wpa < 0 ? 'text-critical-text' : 'text-ink-2')}>{signedPts(e.wpa)}</span>
              <span className="block text-[14px] leading-[1.5] text-ink-2 tnum">LI {e.li.toFixed(1)}</span>
            </span>
          </>
        )
        return (
          <li key={`${e.side}-${e.row}-${i}`} className="border-t border-border-strong">
            {onPick
              ? <button type="button" onClick={() => onPick(e)} className="w-full py-2.5 flex items-center gap-3 text-left cursor-pointer hover:bg-surface-2 transition-colors motion-reduce:transition-none" title={`看第 ${e.inning} 局${e.half === 'top' ? '上' : '下'}的逐球`}>{body}</button>
              : <div className="py-2.5 flex items-center gap-3">{body}</div>}
          </li>
        )
      })}
    </ol>
  )
}
