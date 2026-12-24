import type { CSSProperties } from 'react'
import type { InningTotal } from '../../data/seasonBoard'
import { cx } from '../../lib/format'
import { Card } from '../ui/Card'

/**
 * 各局得分合計 (2026-12-24, the art direction): all the games together, inning by inning — our runs up in our colour, theirs down, the
 * figure at the end of each bar, and under the inning how many games got that far. The chart is at least as tall as it needs to be
 * read and fills the card when the one beside it is taller; both halves are on one scale.
 */
export function InningTotalsCard({ innings, title = '各局得分合計', id, className }: { innings: InningTotal[]; title?: string; id?: string; className?: string }) {
  const up = Math.max(1, ...innings.map((r) => r.us)), down = Math.max(1, ...innings.map((r) => r.opp))
  // ten innings or more on a phone: the count of games in the size of an axis tick; one game needs no count
  const many = innings.length > 9, counted = innings.some((r) => r.games > 1)
  const figure = 'figure font-bold text-[20px] @md:text-[28px] leading-[1.2]'
  const share = (v: number, of: number) => ({ height: `${((v / of) * 100).toFixed(2)}%` })
  return (
    <Card id={id} title={title} className={cx('[&>header]:flex-row [&>header]:flex-wrap [&>header]:items-baseline [&>header]:justify-between [&>header>div:first-child]:min-w-max', className)} bodyClassName="@container flex"
      action={counted ? <span className="text-[14px] font-medium text-ink-2 whitespace-nowrap">場數：打到那局的比賽</span> : undefined}>
      <ol aria-label={title} style={{ '--rows': `minmax(0,${up}fr) ${counted ? 46 : 30}px minmax(0,${down}fr)` } as CSSProperties} className="m-0 p-0 list-none flex-1 min-w-0 flex gap-1 min-[380px]:gap-1.5 @md:gap-2.5 min-h-[276px] @md:min-h-[346px]">
        {innings.map((r) => (
          <li key={r.inning} className="flex-1 min-w-0 grid py-[34px] [grid-template-rows:var(--rows)] justify-items-stretch text-center">
            <span className="sr-only">{r.games ? `第 ${r.inning} 局：我隊 ${r.us} 分，對手 ${r.opp} 分${counted ? `，${r.games} 場` : ''}` : `第 ${r.inning} 局：沒打到`}</span>
            <span aria-hidden className="min-h-0 flex flex-col justify-end">
              {r.games > 0 && <span className={figure}>{r.us}</span>}
              <i data-bar="us" className="block shrink-0 bg-[var(--ours)]" style={share(r.us, up)} />
            </span>
            <span aria-hidden className="flex flex-col items-center justify-center whitespace-nowrap">
              <span className="figure font-bold text-[17px] leading-[1.2]">{r.inning}</span>
              {counted && <span className={cx('font-medium text-ink-2 leading-[1.3]', many ? 'text-[11px] @lg:text-[14px]' : 'text-[14px]')}>{r.games} 場</span>}
            </span>
            <span aria-hidden className="min-h-0 flex flex-col">
              <i data-bar="opp" className="block shrink-0 bg-[var(--theirs-soft)]" style={share(r.opp, down)} />
              {r.games > 0 && <span className={cx(figure, 'text-ink-2')}>{r.opp}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  )
}
