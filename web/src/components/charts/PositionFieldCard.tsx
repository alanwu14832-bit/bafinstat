import { useState } from 'react'
import { Card } from '../ui/Card'
import { cx } from '../../lib/format'
import { FIELD_POS, POS_SMALL_TC, POS_WORD, type FieldPos, type PosStat } from '../../data/fieldingView'
import { f3 } from '../../lib/fmt'

/* the field on a 200 × 160 board, home plate at (100, 150): three outfield slices, four infield, the mound and the plate */
const pt = (r: number, deg: number): [number, number] => { const a = (deg * Math.PI) / 180; return [100 + r * Math.cos(a), 150 - r * Math.sin(a)] }
const n1 = (v: number) => v.toFixed(1)
function wedge(r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0)
  return r0 === 0 ? `M100 150 L${n1(x0)} ${n1(y0)} A${r1} ${r1} 0 0 1 ${n1(x1)} ${n1(y1)} Z` : `M${n1(x3)} ${n1(y3)} L${n1(x0)} ${n1(y0)} A${r1} ${r1} 0 0 1 ${n1(x1)} ${n1(y1)} L${n1(x2)} ${n1(y2)} A${r0} ${r0} 0 0 0 ${n1(x3)} ${n1(y3)} Z`
}
const SHAPE: Partial<Record<FieldPos, string>> = {
  LF: wedge(82, 138, 135, 106), CF: wedge(82, 138, 104, 76), RF: wedge(82, 138, 74, 45),
  '3B': wedge(0, 76, 134, 113.5), SS: wedge(0, 76, 111.5, 91), '2B': wedge(0, 76, 89, 68.5), '1B': wedge(0, 76, 66.5, 46),
}
const AT: Record<FieldPos, [number, number]> = { LF: [44, 64], CF: [100, 40], RF: [156, 64], '3B': [70, 106], SS: [89, 96], '2B': [111, 96], '1B': [130, 106], P: [100, 130], C: [100, 152] }
const STEPS = ['--seq-150', '--seq-300', '--seq-450', '--seq-600', '--seq-700']
const step = (n: number, max: number) => (n <= 0 || max <= 0 ? -1 : Math.min(STEPS.length - 1, Math.ceil((n / max) * STEPS.length) - 1))
const fillOf = (n: number, max: number) => { const i = step(n, max); return i < 0 ? 'var(--surface-2)' : `var(${STEPS[i]})` }
const inkOf = (n: number, max: number) => (step(n, max) >= 3 ? 'var(--accent-ink)' : 'var(--ink)')

/** a position lists this many players (the rest are in the table above) */
const PLAYERS_SHOWN = 6
type Metric = 'e' | 'tc'
const METRICS: Array<{ value: Metric; text: string; unit: string }> = [{ value: 'e', text: '失誤', unit: '次失誤' }, { value: 'tc', text: '守備機會', unit: '次守備機會' }]

/**
 * 球場圖 (數據呈現改版 A＋C): each position coloured by its errors (or chances), the figure in it; a click on a position lists who
 * played there and the games with an error. The 守備率 of a position under 20 chances is said to be a small sample.
 */
export function PositionFieldCard({ stats, id, className, onPlayer, onGame, gameLabel }: {
  stats: Record<FieldPos, PosStat>; id?: string; className?: string; onPlayer?: (name: string) => void; onGame?: (gameId: string) => void; gameLabel: (gameId: string) => string
}) {
  const [metric, setMetric] = useState<Metric>('e')
  const [picked, setPicked] = useState<FieldPos | null>(null)
  const val = (p: FieldPos) => stats[p][metric]
  const max = Math.max(0, ...FIELD_POS.map(val))
  // until one is clicked, the position with the most (the first to look at) is shown
  const top = [...FIELD_POS].sort((a, c) => val(c) - val(a))[0]
  const shown = picked ?? top
  const sel = val(shown) > 0 || picked ? stats[shown] : null
  const unit = METRICS.find((m) => m.value === metric)!.unit
  return (
    <Card id={id} title="球場上的失誤" className={className} subtitle="依失誤（或守備機會）上色，顏色越深越多"
      action={<div role="group" aria-label="球場上色依據" className="inline-flex rounded-full bg-surface-2 p-0.5">{METRICS.map((m) => <button key={m.value} type="button" aria-pressed={metric === m.value} onClick={() => setMetric(m.value)} className={cx('tap-44 h-8 px-3 rounded-full text-[13px] cursor-pointer', metric === m.value ? 'bg-surface text-ink font-semibold shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>{m.text}</button>)}</div>}>
      {/* (by the card's own width: beside an open 球員快看 a laptop's card is as narrow as a tablet's, and the names were squeezed to nothing) */}
      <div className="@container">
      <div className="grid grid-cols-1 @2xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] gap-x-8 gap-y-4 items-start">
        <svg role="group" aria-label={`各守位${METRICS.find((m) => m.value === metric)!.text}：${FIELD_POS.map((p) => `${POS_WORD[p]} ${val(p)}`).join('、')}`} viewBox="0 6 200 157" className="w-full max-w-[26rem] mx-auto h-auto block figure-body">
          {FIELD_POS.filter((p) => SHAPE[p]).map((p) => <path key={p} d={SHAPE[p]} fill={fillOf(val(p), max)} stroke={sel?.pos === p ? 'var(--ink)' : 'var(--surface)'} strokeWidth={sel?.pos === p ? 1.6 : 1.2} className="cursor-pointer" onClick={() => setPicked(p)}><title>{POS_WORD[p]}：{val(p)} {unit}</title></path>)}
          {(['P', 'C'] as const).map((p) => <circle key={p} cx={AT[p][0]} cy={p === 'P' ? 132 : 152} r={p === 'P' ? 8.5 : 8} fill={fillOf(val(p), max)} stroke={sel?.pos === p ? 'var(--ink)' : 'var(--surface)'} strokeWidth="1.2" className="cursor-pointer" onClick={() => setPicked(p)}><title>{POS_WORD[p]}：{val(p)} {unit}</title></circle>)}
          <g fontWeight="700" textAnchor="middle" pointerEvents="none">
            {FIELD_POS.map((p) => { const [x, y] = AT[p]; const small = p === 'P' || p === 'C'; return <text key={p} x={x} y={small ? y + (p === 'P' ? 6.5 : 4.5) : y} fontSize={small ? 8 : ['LF', 'CF', 'RF'].includes(p) ? 13 : 11} fill={val(p) ? inkOf(val(p), max) : 'var(--muted)'}>{val(p)}</text> })}
          </g>
          <g fontSize="6.2" textAnchor="middle" pointerEvents="none">
            {FIELD_POS.filter((p) => SHAPE[p]).map((p) => { const [x, y] = AT[p]; return <text key={p} x={x} y={y + 8} fill={val(p) && step(val(p), max) >= 3 ? 'var(--accent-ink)' : 'var(--ink-2)'}>{p}</text> })}
            <text x="114" y="135" textAnchor="start" fill="var(--muted)">P</text><text x="113" y="155" textAnchor="start" fill="var(--muted)">C</text>
          </g>
        </svg>
        <div className="min-w-0 flex flex-col gap-3" aria-live="polite">
          {sel ? (
            <>
              <div className="flex items-baseline justify-between gap-3"><h3 className="m-0 text-[18px] text-ink">{POS_WORD[sel.pos]}</h3>
                <span className="figure-body text-[14px] text-ink-2">守備率 <b className="text-ink">{f3(sel.fpct)}</b>{sel.tc < POS_SMALL_TC && <span className="ml-2 text-[11px] text-muted">樣本小（{sel.tc} 次機會）</span>}</span></div>
              <ul className="m-0 p-0 list-none">
                <li className="grid grid-cols-[minmax(0,1fr)_3.5rem_3rem_3.5rem] gap-x-2 text-[12px] text-muted"><span>守過的人</span><span className="text-right">機會</span><span className="text-right">失誤</span><span className="text-right">守備率</span></li>
                {sel.players.filter((p) => p.tc > 0).slice(0, PLAYERS_SHOWN).map((p) => (
                  <li key={p.name} className="figure-body grid grid-cols-[minmax(0,1fr)_3.5rem_3rem_3.5rem] gap-x-2 items-center h-9 border-t border-border text-[14px]">
                    <button type="button" onClick={() => onPlayer?.(p.name)} className={cx('text-left truncate bg-transparent p-0', onPlayer && 'cursor-pointer hover:underline')} >{p.name}</button>
                    <span className="text-right">{p.tc}</span><span className={cx('text-right', p.e >= 3 && 'font-bold text-accent-text')}>{p.e}</span><span className="text-right">{f3(p.fpct)}</span>
                  </li>
                ))}
                {sel.players.filter((p) => p.tc > 0).length > PLAYERS_SHOWN && <li className="text-[12px] text-muted border-t border-border pt-2">另有 {sel.players.filter((p) => p.tc > 0).length - PLAYERS_SHOWN} 位守過</li>}
                {sel.players.filter((p) => p.tc > 0).length === 0 && <li className="text-[13px] text-muted border-t border-border pt-2">這個守位還沒有守備紀錄。</li>}
              </ul>
              <div>
                <div className="text-[13px] font-semibold mb-1">{sel.e ? `${sel.e} 次失誤出在` : '沒有失誤'}</div>
                <ul className="m-0 p-0 list-none">
                  {sel.errorGames.map((g) => (
                    <li key={g.gameId} className="flex items-center justify-between gap-3 h-9 border-t border-border text-[13px]">
                      <button type="button" onClick={() => onGame?.(g.gameId)} className={cx('text-left bg-transparent p-0 text-ink-2', onGame && 'cursor-pointer hover:underline')}>{gameLabel(g.gameId)}</button>
                      <span className="text-ink-2" >{g.players.join('、')}・<b className="figure-body text-ink">{g.e}</b> 次</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <p className="m-0 text-[14px] text-ink-2 leading-relaxed">還沒有守備紀錄。</p>
          )}
        </div>
      </div>
      </div>
    </Card>
  )
}
