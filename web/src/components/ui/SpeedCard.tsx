import { Card } from './Card'
import { FigureCells } from './PlayerNumbersCard'
import { LineChartCard } from '../charts/lazy'
import type { SpeedSummary } from '../../data/speeds'
import { zhInning } from '../../data/broadcast'
import { shortDate } from '../../lib/fmt'
import { cx } from '../../lib/format'

/** The pitcher's games, oldest first. */
export interface SpeedGame { id: string; date: string; opponent: string }

const one = (v: number) => v.toFixed(1)

/**
 * 球速 on a pitcher's page: the fastest (the way to that game), the average and how many pitches were measured, by inning, and
 * (two games or more) a line per game beside them; with one game the innings stand beside the figures instead. Nothing is shown
 * for a pitcher with no measured pitch.
 */
export function SpeedCard({ summary, games, onGame }: { summary: SpeedSummary; games: SpeedGame[]; onGame: (d: object) => void }) {
  // (in the order of `games`: oldest first)
  const perGame = new Map(summary.byGame.map((g) => [g.gameId, g]))
  const trend = games.filter((g) => perGame.has(g.id)).map((g) => ({ id: g.id, name: shortDate(g.date), 最快: perGame.get(g.id)!.max, 均速: perGame.get(g.id)!.avg }))
  const more = trend.length > 1
  const top = games.find((g) => g.id === summary.maxGameId), when = top ? `${shortDate(top.date)} 對 ${top.opponent}` : undefined
  return (
    <div className="@container">
      <div className={cx('grid gap-[var(--page-gap)]', more && '@4xl:grid-cols-2')}>
        <Card title="球速" subtitle="公里／小時；均速不分球種。" bodyClassName="@container">
          <div className="grid gap-x-10 gap-y-5 @4xl:grid-cols-2">
            <FigureCells columns="grid-cols-3" cells={[
              { label: '最快', value: String(summary.max), note: when, ...(top && { to: `/games?game=${encodeURIComponent(top.id)}`, opens: `${when}，看那一場` }) },
              { label: '均速', value: one(summary.avg) },
              { label: '測到', value: String(summary.n), unit: '球', note: `共投 ${summary.pitches} 球` },
            ]} />
            <table className="w-full text-[14px] tnum" aria-label="各局球速">
              <thead>
                <tr className="text-ink-2 text-right"><th scope="col" className="text-left font-medium py-1.5">局</th><th scope="col" className="font-medium">測到</th><th scope="col" className="font-medium">均速</th><th scope="col" className="font-medium">最快</th></tr>
              </thead>
              <tbody>
                {summary.byInning.map((r) => (
                  <tr key={r.inning} className="border-t border-border text-right">
                    <th scope="row" className="text-left font-normal text-ink-2 py-1.5">第{zhInning(r.inning)}局</th>
                    <td className="text-ink-2">{r.n}</td>
                    <td className="text-ink">{one(r.avg)}</td>
                    <td className="text-ink font-semibold">{r.max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        {more && <LineChartCard title="每場球速" subtitle="每一場的最快與均速（公里／小時）" onPointClick={onGame} data={trend} series={[{ key: '最快', label: '最快' }, { key: '均速', label: '均速' }]} formatValue={(v) => String(Math.round(v * 10) / 10)} yDomain={['auto', 'auto']} yWidth={40} />}
      </div>
    </div>
  )
}
