import type { PregamePoint } from '../../data/pregame'
import { cx } from '../../lib/format'
import { Card } from '../ui/Card'

/** A sentence that breaks between its names, not inside one (「翁林 / 立 .579」), nor between a figure and its share or its unit (「11 顆 /
 *  （52%）」, 「投 96 / 球」). */
export const Words = ({ t }: { t: string }) => <>{(t.replace(/投 (\d+) 球/g, '投\u00a0$1\u00a0球').match(/[^、，：）]*[、，：）]*/g) ?? []).filter(Boolean).map((w, i) => <span key={i} className={w.length <= 12 ? 'whitespace-nowrap' : undefined}>{w}</span>)}</>

/**
 * 賽前重點 (2026-12-24: rows, not chips): what the numbers below say before the game, a row a part of it — its name in the serif, then
 * one line per kind of thing with the part worth reading first in ink. Three and more run down two columns where there is room.
 */
export function PointsCard({ points, id, className }: { points: PregamePoint[]; id?: string; className?: string }) {
  if (!points.length) return null
  return (
    <Card id={id} title="賽前重點" subtitle="依下面的數字自動產生" className={cx('print:break-inside-avoid', className)} bodyClassName="@container">
      <ul className={cx('m-0 p-0 list-none', points.length >= 3 && '@4xl:columns-2 @4xl:gap-x-12')}>
        {points.map((p) => (
          <li key={p.tag} className="flex gap-x-4 @2xl:gap-x-6 border-t border-border-strong py-3 @2xl:py-3.5 last:pb-0 break-inside-avoid">
            <h3 className="m-0 w-11 shrink-0 text-[20px] leading-[27px] text-ink">{p.tag}</h3>
            <div className="min-w-0 text-[17px] leading-[27px] text-ink-2 text-pretty">
              {p.lines.map((line, k) => <p key={k} className="m-0">{line.map((x, i) => (x.b ? <b key={i} className="font-semibold text-ink"><Words t={x.t} /></b> : <Words key={i} t={x.t} />))}</p>)}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
