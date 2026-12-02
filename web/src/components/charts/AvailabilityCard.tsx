import { Link } from 'react-router-dom'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { backOn, md, type RestStatus } from '../../data/pitchRest'

/** 誰可以投 (數據呈現改版 C): each pitcher with his last outing and whether he may pitch today (the 投手休息表's rules). */
export function AvailabilityCard({ available, resting, idle, today, id, className }: { available: RestStatus[]; resting: RestStatus[]; idle: string[]; today: string; id?: string; className?: string }) {
  const rows = [...resting.map((s) => ({ s, ok: false })), ...available.map((s) => ({ s, ok: true }))]
  const last = (s: RestStatus) => { const d = s.days[s.days.length - 1]; return d ? `上次 ${md(d.date)}・${d.pitches} 球` : '近期沒投' }
  return (
    <Card id={id} title="誰可以投" className={className} subtitle={`${md(today)} 這天依「投手休息表」的規則算；只是建議，網站不會擋任何換投`} action={<Link to="/pitching/rest" className="text-[13px] text-accent-text hover:underline">投手休息表 →</Link>}>
      {rows.length === 0 && idle.length === 0 ? <EmptyState title="近期沒有投球紀錄" /> : rows.length === 0 ? (
        <div className="flex flex-col gap-1"><span className="text-[13px] text-muted">近期沒有投球紀錄</span><span className="text-[14px] text-ink" style={{ fontFamily: 'var(--font-sans)' }}>可以上場：{idle.join('、')}</span></div>
      ) : (
        <ul className="m-0 p-0 list-none">
          {rows.map(({ s, ok }) => (
            <li key={s.name} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] gap-x-3 items-center h-10 border-t border-border first:border-t-0 text-[14px]">
              <span className="truncate" style={{ fontFamily: 'var(--font-sans)' }}>{s.name}</span>
              <span className="text-[13px] text-ink-2 figure truncate">{last(s)}</span>
              <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[12px] font-semibold whitespace-nowrap" style={ok ? { background: 'color-mix(in srgb, var(--good) 12%, transparent)', color: 'var(--good-text)' } : { background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>{ok ? '✓ 可以上場' : `◷ ${backOn(s)}`}</span>
            </li>
          ))}
          {idle.length > 0 && <li className="text-[12px] text-muted pt-2 border-t border-border">近期沒投的投手：{idle.join('、')}</li>}
        </ul>
      )}
    </Card>
  )
}
