import type { CSSProperties } from 'react'
import type { OppPitcherScout } from '../../data/pregame'
import type { OppHand } from '../../data/types'
import { spoken } from '../../data/gameText'
import { f1, f3, pct0 } from '../../lib/fmt'
import { cx } from '../../lib/format'
import { Card } from '../ui/Card'

const HAND: Record<OppHand, string> = { L: '左投', R: '右投' }
/** how a plate appearance ended, in the colours of 打擊's bar: our hits ours, the walks in ink, their strikeouts grey, the rest white */
const ENDS: Array<{ key: keyof OppPitcherScout['mix']; label: string; style: CSSProperties }> = [
  { key: 'h', label: '安打', style: { background: 'var(--ours)', color: 'var(--ours-ink)' } },
  { key: 'bb', label: '保送', style: { background: 'var(--ink)', color: 'var(--surface)' } },
  { key: 'so', label: '三振', style: { background: 'var(--theirs-soft)', color: 'var(--ink)' } },
  { key: 'other', label: '其他', style: { background: 'var(--surface)', color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px var(--series-2)' } },
]
/** The narrowest bar there is (beside the other figures in a card just wide enough for them): a figure stands on its part only where the
 *  part holds it — the lengths are what the bar says —, else beside its word under the bar. */
const NARROWEST = 199
const holds = (n: number, all: number) => (n / all) * NARROWEST >= String(n).length * 9.5 + 5

function Ends({ p, name }: { p: OppPitcherScout; name: string }) {
  const all = ENDS.reduce((a, e) => a + p.mix[e.key], 0), parts = ENDS.filter((e) => p.mix[e.key] > 0)
  if (!all) return null
  return (
    <div role="img" aria-label={`我隊對${name}：${ENDS.map((e) => `${e.label} ${p.mix[e.key]}`).join('、')}`}>
      <div className="flex gap-0.5">
        {parts.map((e) => <div key={e.key} data-part={e.key} className="min-w-0 h-11 flex items-center figure font-bold text-[20px] whitespace-nowrap" style={{ flex: `${p.mix[e.key]} 1 0`, ...e.style }}>{holds(p.mix[e.key], all) && <span className="pl-[min(8px,20%)]">{p.mix[e.key]}</span>}</div>)}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 print:gap-x-2 gap-y-0.5 text-[14px] leading-[1.5] text-ink">
        {parts.map((e) => <span key={e.key} className="inline-flex items-center gap-1.5 print:gap-1 whitespace-nowrap"><span aria-hidden className="size-2.5 shrink-0" style={e.style} />{e.label}{!holds(p.mix[e.key], all) && <span className="figure font-semibold">{p.mix[e.key]}</span>}</span>)}
      </div>
    </div>
  )
}

/**
 * 對方投手 (2026-12-24): a row a pitcher we have faced, the most plate appearances first: what we hit off him, how our plate appearances
 * ended (one bar, to scale), and how he throws strikes. One line each from the width of an iPad upright (and on paper), else three.
 */
export function OppPitchersCard({ list, className }: { list: OppPitcherScout[]; className?: string }) {
  return (
    <Card title="對方投手" subtitle="我隊對他的成績，保送含觸身。好球率：不是壞球的球；首球好球：第一球不是壞球的打席" className={cx('print:break-inside-avoid', className)}>
      {list.length ? (
        <ul className="@container/arm m-0 p-0 list-none">
          {list.map((p) => {
            const name = spoken(p.name), figures = [{ v: pct0(p.strikePct), label: '好球率' }, { v: pct0(p.firstStrikePct), label: '首球好球' }, { v: f1(p.pPerPA), label: '每打席球數' }]
            return (
              <li key={p.name} aria-label={name} className="border-t border-border-strong py-4 print:py-3 last:pb-0 grid grid-cols-[minmax(0,1fr)_auto] @min-[640px]/arm:grid-cols-[7.5rem_4.5rem_minmax(0,1fr)_auto] @min-[720px]/arm:grid-cols-[7.5rem_6.5rem_minmax(0,1fr)_auto] gap-x-6 @min-[640px]/arm:gap-x-4 @min-[720px]/arm:gap-x-6 @4xl/arm:gap-x-10 gap-y-3 items-start">
                <div className="min-w-0">
                  <h3 className="m-0 text-[20px] leading-[1.35] text-ink [overflow-wrap:anywhere]">{name}</h3>
                  <p className="m-0 flex flex-wrap gap-x-2 text-[14px] leading-[1.5] text-ink-2 [&>*]:whitespace-nowrap">{p.hand && <span>{HAND[p.hand]}</span>}<span><span className="figure">{p.games}</span> 場</span><span><span className="figure">{p.line.pa}</span> 打席</span></p>
                </div>
                <div className="text-right @min-[640px]/arm:text-left flex flex-col-reverse">
                  <span className="text-[14px] leading-[1.5] text-ink-2 whitespace-nowrap">我隊打擊率</span>
                  <span className={cx('figure font-bold text-[28px] @min-[720px]/arm:text-[40px] leading-[1.05]', p.small && 'text-ink-2')}>{f3(p.line.avg)}</span>
                </div>
                <div className="col-span-full @min-[640px]/arm:col-span-1"><Ends p={p} name={name} /></div>
                <dl className="m-0 col-span-full @min-[640px]/arm:col-span-1 flex gap-x-8 @min-[640px]/arm:gap-x-4 @min-[720px]/arm:gap-x-6 @4xl/arm:gap-x-9">
                  {figures.map((x) => <div key={x.label} className="flex flex-col-reverse justify-end"><dt className="text-[14px] leading-[1.5] text-ink-2 whitespace-nowrap">{x.label}</dt><dd className="figure m-0 font-bold text-[28px] leading-[1.15]">{x.v}</dd></div>)}
                </dl>
              </li>
            )
          })}
        </ul>
      ) : <p className="m-0 text-[14px] text-ink-2">還沒有對方投手的紀錄</p>}
    </Card>
  )
}
