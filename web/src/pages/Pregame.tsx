import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardList, Printer } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Select } from '../components/ui/Select'
import { useDataStore } from '../store/data'
import { useAccess } from '../hooks/useAccess'
import {
  defaultPregameGame, FIELD_ZONES, pitchTimeline, pregameChoices, pregamePoints, pregameReport, RECENT_CHOICES, RECENT_GAMES, PREGAME_SMALL, SIDE_WORD,
  type FieldCounts, type FieldSide, type FieldZone, type FormRow, type OppBatterScout, type OppPitcherScout, type PregameReport, type TimelineRow,
} from '../data/pregame'
import { backOn, md, mdWeek } from '../data/pitchRest'
import { resultText, type BattingLine } from '../data/stats'
import { daysBetween, localDate } from '../lib/dates'
import { f3 } from '../lib/fmt'
import { cx } from '../lib/format'
import { emptyLineup, readLineup, writeLineup } from '../record/lineup'
import type { Game, OppHand } from '../data/types'

const HAND: Record<OppHand, string> = { L: '左投', R: '右投' }
const when = (iso: string, today: string) => { const n = daysBetween(today, iso); return n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : n > 0 ? `${n} 天後` : `${-n} 天前` }
/** 「2-7」: hits − at bats */
const hAb = (l: BattingLine) => `${l.h}-${l.ab}`
const pct0 = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`)
const small = <Badge variant="outline" className="shrink-0">樣本小</Badge>

/** the count of games 近況 is over, kept on this device */
const RECENT_KEY = 'bafin.pregame.recent.v1'
const readRecent = () => { try { return localStorage.getItem(RECENT_KEY) } catch { return null } }
const writeRecent = (n: number) => { try { localStorage.setItem(RECENT_KEY, String(n)) } catch { /* none */ } }

/** One more of a count, darker: five steps of the team colour, an empty slice the plain surface. */
const STEPS = ['--seq-150', '--seq-300', '--seq-450', '--seq-600', '--seq-700']
const step = (n: number, max: number) => (n <= 0 || max <= 0 ? -1 : Math.min(STEPS.length - 1, Math.ceil((n / max) * STEPS.length) - 1))
const fillOf = (n: number, max: number) => { const i = step(n, max); return i < 0 ? 'var(--surface-2)' : `var(${STEPS[i]})` }
const inkOf = (n: number, max: number) => (step(n, max) >= 3 ? 'var(--accent-ink)' : 'var(--ink)')

/* ------------------------------------------------------------------ small parts */

function Segmented<T extends number | string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; text: string }>; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full bg-surface-2 p-0.5 print:hidden">
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx('tap-44 h-8 px-3 rounded-full text-[13px] tnum cursor-pointer whitespace-nowrap', value === o.value ? 'bg-surface text-ink font-semibold shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>{o.text}</button>
      ))}
    </div>
  )
}
const Key = ({ color, ring, children }: { color: string; ring?: boolean; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span aria-hidden className={cx('size-2.5 shrink-0', ring ? 'rounded-full' : 'rounded-[3px]')} style={ring ? { background: 'var(--surface)', boxShadow: `inset 0 0 0 2px ${color}` } : { background: color }} />{children}
  </span>
)
function SectionHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pt-4 md:pt-6">
      <h2 className="font-display text-[22px] md:text-[26px] text-ink leading-tight">{title}</h2>
      {note && <span className="text-[13px] text-muted">{note}</span>}
    </div>
  )
}

/* ------------------------------------------------------------------ the field */

/** the slices on a 200 × 150 field (home plate at 100,150) and where each count and name goes */
const ZONE_PATH: Record<FieldZone, string> = {
  LF: 'M44.2 92.6 L3.8 51.1 A138 138 0 0 1 35.6 27.9 L62.7 79.2 A80 80 0 0 0 44.2 92.6 Z',
  LCF: 'M64.7 78.2 L39.1 26.2 A138 138 0 0 1 76.5 14.0 L86.4 71.2 A80 80 0 0 0 64.7 78.2 Z',
  CF: 'M88.6 70.8 L80.3 13.4 A138 138 0 0 1 119.7 13.4 L111.4 70.8 A80 80 0 0 0 88.6 70.8 Z',
  RCF: 'M113.6 71.2 L123.5 14.0 A138 138 0 0 1 160.9 26.2 L135.3 78.2 A80 80 0 0 0 113.6 71.2 Z',
  RF: 'M137.3 79.2 L164.4 27.9 A138 138 0 0 1 196.2 51.1 L155.8 92.6 A80 80 0 0 0 137.3 79.2 Z',
  '3B': 'M100 150 L47.2 95.3 A76 76 0 0 1 69.7 80.3 Z',
  SS: 'M100 150 L72.1 79.3 A76 76 0 0 1 98.7 74.0 Z',
  '2B': 'M100 150 L101.3 74.0 A76 76 0 0 1 127.9 79.3 Z',
  '1B': 'M100 150 L130.3 80.3 A76 76 0 0 1 152.8 95.3 Z',
  P: '',
}
const ZONE_AT: Record<FieldZone, { x: number; y: number; name: string }> = {
  LF: { x: 35, y: 65, name: '左外野' }, LCF: { x: 66, y: 50, name: '左中' }, CF: { x: 100, y: 44, name: '中外野' }, RCF: { x: 134, y: 50, name: '右中' }, RF: { x: 165, y: 65, name: '右外野' },
  '3B': { x: 71, y: 106, name: '三壘' }, SS: { x: 89, y: 98, name: '游擊' }, '2B': { x: 111, y: 98, name: '二壘' }, '1B': { x: 129, y: 106, name: '一壘' }, P: { x: 100, y: 130, name: '投捕' },
}

function FieldChart({ field, label }: { field: FieldCounts; label: string }) {
  const max = Math.max(0, ...FIELD_ZONES.map((z) => field.zones[z]))
  const words = FIELD_ZONES.filter((z) => field.zones[z] > 0).sort((a, b) => field.zones[b] - field.zones[a]).map((z) => `${ZONE_AT[z].name} ${field.zones[z]}`).join('、')
  return (
    <svg role="img" aria-label={`${label}：${words || '沒有記到落點'}`} viewBox="0 6 200 150" className="w-full h-auto block">
      {FIELD_ZONES.filter((z) => z !== 'P').map((z) => <path key={z} d={ZONE_PATH[z]} fill={fillOf(field.zones[z], max)} stroke="var(--surface)" strokeWidth="1.2" />)}
      <circle cx="100" cy="130" r="8" fill={fillOf(field.zones.P, max)} stroke="var(--surface)" strokeWidth="1.2" />
      <g className="figure" fontWeight="700" textAnchor="middle">
        {FIELD_ZONES.map((z) => {
          const n = field.zones[z], at = ZONE_AT[z], infield = ['3B', 'SS', '2B', '1B', 'P'].includes(z)
          return <text key={z} x={at.x} y={z === 'P' ? at.y + 3 : at.y} fontSize={z === 'P' ? 8 : infield ? 11 : 13} fill={n ? inkOf(n, max) : 'var(--muted)'}>{n}</text>
        })}
      </g>
      <g fontSize="6.2" textAnchor="middle">
        {FIELD_ZONES.filter((z) => z !== 'P').map((z) => { const at = ZONE_AT[z]; return <text key={z} x={at.x} y={at.y + 8} fill={field.zones[z] && step(field.zones[z], max) >= 3 ? 'var(--accent-ink)' : 'var(--ink-2)'}>{at.name}</text> })}
      </g>
    </svg>
  )
}
const leanText = (f: FieldCounts) => {
  if (!f.bip) return null
  const side = (['L', 'C', 'R'] as const).reduce((a, b) => (f.sides[b] > f.sides[a] ? b : a), 'L' as FieldSide)
  return { side, pct: Math.round((f.sides[side] / f.bip) * 100) }
}

/* ------------------------------------------------------------------ our side */

/** 手感熱 in the hot red, 手感冷 in the cold blue (the 百分位 colours), each with its arrow so it never rests on colour alone */
const TrendChip = ({ hot }: { hot: boolean }) => {
  const c = hot ? 'var(--pr-hot)' : 'var(--pr-cold)'
  return <span className="inline-flex items-center h-5 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap" style={{ background: `color-mix(in srgb, ${c} 14%, var(--surface))`, color: `color-mix(in srgb, ${c} 72%, var(--ink))` }}>{hot ? '▲ 手感熱' : '▼ 手感冷'}</span>
}

function FormCard({ rows, recent, onRecent, games }: { rows: FormRow[]; recent: number; onRecent: (n: number) => void; games: Game[] }) {
  const top = Math.max(1.6, ...rows.flatMap((r) => [r.recent.ops ?? 0, r.season.ops ?? 0]))
  const scale = Math.ceil(top / 0.4) * 0.4
  const at = (v: number | null) => `${(Math.max(0, v ?? 0) / scale) * 100}%`
  const ticks = Array.from({ length: Math.round(scale / 0.4) + 1 }, (_, i) => i * 0.4)
  const span = games.length ? `${md(games[0].date)}–${md(games[games.length - 1].date)}` : '—'
  return (
    <Card title="我隊近況" flush
      subtitle={`近 ${recent} 場（${span}）和本季的 OPS。近況比本季高 0.150 以上是「手感熱」、低 0.150 以上是「手感冷」（近況至少 ${PREGAME_SMALL * 2} 個打席）；對左投／對右投是本季打擊率（打席）。`}
      action={<Segmented label="近況看幾場" value={recent} onChange={onRecent} options={RECENT_CHOICES.map((n) => ({ value: n, text: `近 ${n} 場` }))} />}>
      {rows.length ? (
        <div className="px-5 pb-4">
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-3 pb-2 text-[12px] text-ink-2">
            <Key color="var(--muted)" ring>本季 OPS</Key><Key color="var(--ink)">近 {recent} 場 OPS</Key><Key color="var(--pr-hot)">手感熱</Key><Key color="var(--pr-cold)">手感冷</Key>
          </div>
          <div role="table" aria-label="我隊近況" className="tnum text-[14px]">
            <div role="row" className="grid grid-cols-[64px_minmax(0,1fr)_64px] md:grid-cols-[84px_88px_minmax(0,1fr)_96px_104px_104px] gap-x-3 items-end text-[12px] text-muted pb-1">
              <span role="columnheader">打者</span>
              <span role="columnheader" className="hidden md:block">狀態</span>
              <span role="columnheader" className="relative h-4" aria-label="OPS">{ticks.map((t) => <span key={t} className="absolute -translate-x-1/2 figure" style={{ left: `${(t / scale) * 100}%` }}>{t === 0 ? '0' : t.toFixed(1)}</span>)}</span>
              <span role="columnheader" className="text-right">近 {recent} 場</span>
              <span role="columnheader" className="hidden md:block text-right">對左投</span>
              <span role="columnheader" className="hidden md:block text-right">對右投</span>
            </div>
            {rows.map((r) => {
              const tone = r.trend === 'hot' ? 'var(--pr-hot)' : r.trend === 'cold' ? 'var(--pr-cold)' : 'var(--ink)'
              const a = Math.min(r.recent.ops ?? 0, r.season.ops ?? 0), b = Math.max(r.recent.ops ?? 0, r.season.ops ?? 0)
              return (
                <div role="row" key={r.name} className="grid grid-cols-[64px_minmax(0,1fr)_64px] md:grid-cols-[84px_88px_minmax(0,1fr)_96px_104px_104px] gap-x-3 items-center border-t border-[var(--border)] min-h-10">
                  <span role="cell" className="font-medium truncate"><Link to={`/players?player=${encodeURIComponent(r.name)}`} className="text-ink hover:underline underline-offset-2">{r.name}</Link></span>
                  <span role="cell" className="hidden md:block">{r.trend ? <TrendChip hot={r.trend === 'hot'} /> : <span className="text-muted">—</span>}</span>
                  <span role="cell" className="relative h-10" aria-label={`本季 ${f3(r.season.ops)}，近 ${recent} 場 ${f3(r.recent.ops)}`}
                    style={{ backgroundImage: ticks.slice(1, -1).map(() => 'linear-gradient(var(--grid), var(--grid))').join(','), backgroundSize: ticks.slice(1, -1).map(() => '1px 100%').join(','), backgroundPosition: ticks.slice(1, -1).map((t) => `${(t / scale) * 100}% 0`).join(','), backgroundRepeat: 'no-repeat' }}>
                    <span aria-hidden className="absolute top-1/2 -translate-y-1/2 h-0.5" style={{ left: at(a), width: `calc(${at(b)} - ${at(a)})`, background: r.trend ? tone : 'var(--muted)' }} />
                    {r.season.ops !== null && <span aria-hidden className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-3 rounded-full bg-surface" style={{ left: at(r.season.ops), boxShadow: 'inset 0 0 0 2px var(--muted)' }} />}
                    {r.recent.ops !== null && <span aria-hidden className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-3.5 rounded-full" style={{ left: at(r.recent.ops), background: tone, boxShadow: '0 0 0 2px var(--surface)' }} />}
                  </span>
                  <span role="cell" className="text-right whitespace-nowrap"><span className="hidden md:inline text-ink-2 mr-1.5">{hAb(r.recent)}</span><b className="figure text-[15px]">{f3(r.recent.ops)}</b>{r.trend && <span className="md:hidden ml-0.5" style={{ color: tone }}>{r.trend === 'hot' ? '▲' : '▼'}</span>}</span>
                  <span role="cell" className="hidden md:block text-right">{r.vsL.pa ? <>{f3(r.vsL.avg)} <span className="text-muted">({r.vsL.pa})</span></> : '—'}</span>
                  <span role="cell" className="hidden md:block text-right">{r.vsR.pa ? <>{f3(r.vsR.avg)} <span className="text-muted">({r.vsR.pa})</span></> : '—'}</span>
                </div>
              )
            })}
          </div>
        </div>
      ) : <p className="px-5 py-4 text-[13px] text-muted">這場之前還沒有比賽紀錄。</p>}
    </Card>
  )
}

function TimelineCard({ rows, idle, date }: { rows: TimelineRow[]; idle: string[]; date: string }) {
  const dates = rows[0]?.cells.map((c) => c.date) ?? []
  return (
    <Card title="投手可用度" subtitle={`近 14 天每天的球數和建議休息日，最右邊是比賽日（${mdWeek(date)}）。依投手休息表的規則，只是提醒，不會擋住換投；只算這場之前的出賽。`}
      action={<Link to="/pitching/rest" className="text-[13px] text-accent-text hover:underline underline-offset-2 print:hidden">投手休息表</Link>}>
      <div className="px-5 pb-5 flex flex-col gap-3">
        {rows.length ? (
          <div className="figure grid gap-y-2 gap-x-[3px] items-center text-[12px] grid-cols-[60px_repeat(7,minmax(0,1fr))_auto] sm:grid-cols-[72px_repeat(14,minmax(0,1fr))_auto]">
            <span />
            {dates.map((d, i) => {
              const last = i === dates.length - 1
              // a date every few days (on a phone only the first of its seven), the game's day as 比賽
              const show = last || i === 7 || (i % 3 === 0 && i < dates.length - 2)
              return <span key={d} className={cx('text-center text-[11px] text-muted whitespace-nowrap', i < 7 && 'hidden sm:block', !last && i !== 7 && 'max-sm:invisible', last && 'text-accent-text font-bold')}>{show ? (last ? '比賽' : md(d)) : ''}</span>
            })}
            <span />
            {rows.map((r) => (
              <TimelineLine key={r.name} r={r} />
            ))}
          </div>
        ) : <p className="text-[13px] text-muted">近 14 天沒有投手出賽。</p>}
        {idle.length > 0 && <p className="text-[13px] text-ink-2">最近沒出賽、也可以投：{idle.join('、')}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
          <span className="inline-flex items-center gap-1.5"><span className="figure inline-flex items-center justify-center w-6 h-4 rounded-[4px] bg-ink text-bg text-[10px] font-bold">86</span>當天球數</span>
          <Key color="color-mix(in srgb, var(--warning) 28%, var(--surface))">建議休息日</Key>
        </div>
      </div>
    </Card>
  )
}
function TimelineLine({ r }: { r: TimelineRow }) {
  const last = r.cells.length - 1
  return (
    <>
      <span className="text-[14px] font-medium font-sans text-ink truncate">{r.name}</span>
      {r.cells.map((c, i) => (
        <span key={c.date} title={`${md(c.date)}${c.pitches !== undefined ? ` 投 ${c.pitches} 球` : c.rest ? ' 建議休息' : ''}`}
          className={cx('h-7 rounded-[5px] flex items-center justify-center font-bold text-[11px]', i < 7 && 'hidden sm:flex', c.pitches !== undefined ? 'bg-ink text-bg' : !c.rest && 'bg-surface-2')}
          style={c.pitches === undefined && c.rest ? { background: 'color-mix(in srgb, var(--warning) 28%, var(--surface))' } : i === last ? { boxShadow: `inset 0 0 0 2px ${r.available ? 'var(--good)' : 'var(--warning-text)'}` } : undefined}>
          {c.pitches ?? ''}
        </span>
      ))}
      <span className="justify-self-end pl-2">{r.available ? <Badge variant="good">✓ 可以投</Badge> : <Badge variant="warning">{backOn({ earliest: r.earliest } as never).replace('起可投', ' 起')}</Badge>}</span>
    </>
  )
}

/* ------------------------------------------------------------------ their side */

function SideChips({ f, max }: { f: FieldCounts; max: number }) {
  return (
    <span className="inline-flex gap-[3px]" aria-label={`左 ${f.sides.L}、中 ${f.sides.C}、右 ${f.sides.R}`}>
      {(['L', 'C', 'R'] as const).map((s) => (
        <span key={s} aria-hidden className="figure inline-flex items-center justify-center w-8 h-6 rounded-[6px] text-[13px] font-semibold" style={{ background: fillOf(f.sides[s], max), color: f.sides[s] ? inkOf(f.sides[s], max) : 'var(--muted)' }}>{f.sides[s] || '·'}</span>
      ))}
    </span>
  )
}

function LineupCard({ list, pick, onPick }: { list: OppBatterScout[]; pick: string | null; onPick: (name: string | null) => void }) {
  const max = Math.max(0, ...list.flatMap((b) => [b.field.sides.L, b.field.sides.C, b.field.sides.R]))
  return (
    <Card title="對方打線" flush subtitle="上次的棒次、對我隊投手的成績和擊球方向（左・中・右，顏色越深越多）。點名字，旁邊的球場圖就換成他。">
      {list.length ? (
        <div className="overflow-x-auto">
          <table aria-label="對方打線" className="w-full text-[14px] tnum">
            <thead><tr className="text-muted text-[12px]">
              <th scope="col" className="font-normal text-left pl-5 pr-2 py-2 w-10">棒</th>
              <th scope="col" className="font-normal text-left px-2 py-2">打者</th>
              <th scope="col" className="font-normal text-right px-2 py-2">安打-打數</th>
              <th scope="col" className="font-normal text-right px-2 py-2">打擊率</th>
              <th scope="col" className="font-normal text-right px-2 py-2 hidden sm:table-cell">長打</th>
              <th scope="col" className="font-normal text-right px-2 py-2 hidden sm:table-cell">三振</th>
              <th scope="col" className="font-normal text-right px-2 py-2 hidden sm:table-cell">保送</th>
              <th scope="col" className="font-normal text-center pl-2 pr-5 py-2">左・中・右</th>
            </tr></thead>
            <tbody>
              {list.map((b) => {
                const on = pick === b.name
                return (
                  <tr key={b.name} className={cx('border-t border-[var(--border)]', on && 'bg-accent-soft')}>
                    <td className="pl-5 pr-2 py-1.5 text-muted">{b.lastOrder ?? '—'}</td>
                    <th scope="row" className="px-2 py-1.5 text-left font-medium">
                      <button type="button" aria-pressed={on} onClick={() => onPick(on ? null : b.name)} className="tap-44 inline-flex items-center gap-1.5 min-h-8 text-ink hover:underline underline-offset-2 cursor-pointer whitespace-nowrap">{b.name}{b.small && small}</button>
                    </th>
                    <td className="px-2 py-1.5 text-right">{hAb(b.line)}</td>
                    <td className={cx('px-2 py-1.5 text-right', (b.line.avg ?? 0) >= 0.4 && !b.small && 'font-bold')}>{f3(b.line.avg)}</td>
                    <td className="px-2 py-1.5 text-right hidden sm:table-cell">{b.line.xbh}</td>
                    <td className="px-2 py-1.5 text-right hidden sm:table-cell">{b.line.so}</td>
                    <td className="px-2 py-1.5 text-right hidden sm:table-cell">{b.line.bb + b.line.hbp}</td>
                    <td className="pl-2 pr-5 py-1.5 text-center whitespace-nowrap"><SideChips f={b.field} max={max} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="px-5 py-4 text-[13px] text-muted">還沒有記到對方打者的名字（紀錄比賽時填對方打者才會有）。</p>}
    </Card>
  )
}

function FieldCard({ report, pick, onPick }: { report: PregameReport; pick: string | null; onPick: (name: string | null) => void }) {
  const b = pick ? report.oppBatters.find((x) => x.name === pick) : undefined
  const f = b ? b.field : report.oppField
  const lean = leanText(f)
  return (
    <Card title="守備參考" subtitle="對方的球打到哪裡，顏色越深越多。預設是整條打線，點左邊（手機在下面）的打者看他一個人。"
      action={b ? <Button variant="ghost" size="sm" onClick={() => onPick(null)} className="print:hidden">看整條打線</Button> : undefined}>
      <div className="px-5 pb-5 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[17px] font-semibold text-ink">{b ? <>{b.lastOrder ? <span className="figure text-muted mr-1.5">{b.lastOrder} 棒</span> : null}{b.name}</> : '整條打線'}</span>
          <span className="text-[13px] text-muted tnum">{f.bip} 顆場內球</span>
        </div>
        <FieldChart field={f} label={b ? `${b.name}的擊球落點` : '對方整條打線的擊球落點'} />
        {lean && f.bip >= 3 ? (
          <p className="m-0 rounded-[var(--radius-sm)] bg-accent-soft px-3.5 py-2.5 text-[14px] leading-relaxed text-ink">
            <b>{SIDE_WORD[lean.side]} {lean.pct}%</b>
            {(() => { const z = FIELD_ZONES.reduce((a, c) => (f.zones[c] > f.zones[a] ? c : a), 'LF' as FieldZone); return f.zones[z] ? `・${ZONE_AT[z].name}最多（${f.zones[z]} 顆）` : '' })()}
          </p>
        ) : <p className="m-0 text-[13px] text-muted">{f.bip ? '球數太少，看不出方向。' : '沒有記到落點。'}</p>}
        {b && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center tnum">
              <div className="rounded-[10px] bg-surface-2 py-2"><div className="figure text-[20px] font-bold">{b.line.paPitched ? `${b.line.firstPitchSwing}/${b.line.paPitched}` : '—'}</div><div className="text-[12px] text-muted">首球就揮</div></div>
              <div className="rounded-[10px] bg-surface-2 py-2"><div className="figure text-[20px] font-bold">{b.line.pPerPA === null ? '—' : b.line.pPerPA.toFixed(1)}</div><div className="text-[12px] text-muted">每打席球數</div></div>
              <div className="rounded-[10px] bg-surface-2 py-2"><div className="figure text-[20px] font-bold">{b.line.so}</div><div className="text-[12px] text-muted">三振</div></div>
            </div>
            <ul aria-label={`${b.name}的每個打席`} className="flex flex-col gap-1.5">
              {[...new Set(b.pas.map((p) => p.gameId))].map((gid) => {
                const pas = b.pas.filter((p) => p.gameId === gid)
                return (
                  <li key={gid} className="flex items-start gap-2">
                    <span className="figure text-[12px] text-muted w-10 shrink-0 pt-1.5">{md(pas[0].date)}</span>
                    <span className="flex flex-wrap gap-1.5">{pas.map((p, i) => <span key={i} className={cx('inline-flex items-center h-7 px-2 rounded-[8px] text-[13px] whitespace-nowrap', p.hit ? 'bg-accent-soft text-accent-text font-medium' : 'bg-surface-2 text-ink-2')}>{p.where ? `${p.where}・` : ''}{p.result}</span>)}</span>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
    </Card>
  )
}

const MIX: Array<{ key: keyof OppPitcherScout['mix']; label: string; color: string }> = [
  { key: 'h', label: '安打', color: 'var(--accent)' }, { key: 'bb', label: '保送', color: 'var(--series-7)' }, { key: 'so', label: '三振', color: 'var(--series-5)' }, { key: 'other', label: '其他', color: 'var(--axis)' },
]
function PitcherBlock({ p }: { p: OppPitcherScout }) {
  const total = MIX.reduce((a, m) => a + p.mix[m.key], 0)
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="text-[16px] font-semibold text-ink">{p.name}</span>
        {p.hand && <Badge>{HAND[p.hand]}</Badge>}
        {p.small && small}
        <span className="text-[13px] text-muted tnum">{p.games} 場・我隊 {p.line.pa} 個打席</span>
        <span className="figure ml-auto text-[22px] font-bold text-ink">{f3(p.line.avg)}</span>
      </div>
      {total > 0 && (
        <div role="img" aria-label={`我隊對${p.name}：${MIX.map((m) => `${m.label} ${p.mix[m.key]}`).join('、')}`} className="flex gap-[2px] h-5">
          {MIX.filter((m) => p.mix[m.key] > 0).map((m, i, arr) => <span key={m.key} style={{ flex: p.mix[m.key], background: m.color }} className={cx(i === 0 && 'rounded-l-[4px]', i === arr.length - 1 && 'rounded-r-[4px]')} />)}
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-2 tnum">{MIX.map((m) => <Key key={m.key} color={m.color}>{m.label} {p.mix[m.key]}</Key>)}</div>
      <div className="flex flex-wrap gap-x-4 text-[13px] text-ink-2 tnum">
        <span>好球率 <b className="figure text-[15px] text-ink">{pct0(p.strikePct)}</b></span>
        <span>首球好球 <b className="figure text-[15px] text-ink">{pct0(p.firstStrikePct)}</b></span>
        <span>每打席 <b className="figure text-[15px] text-ink">{p.pPerPA === null ? '—' : p.pPerPA.toFixed(1)}</b> 球</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the page */

/**
 * 賽前近況 (/pregame; 2026-12-01, laid out again the same day: the canvas's A＋C, our side first): the game and our
 * record against them with runs by inning, 賽前重點 in sentences, then our batters (OPS lately against the season, vs
 * 左投／右投) and our pitchers' last 14 days, then the opponent: their lineup with where each batter hits the ball, a
 * field that follows the batter picked, and their pitchers (how our plate appearances ended, strike rates).
 * data/pregame.ts works it out; 系隊 opens it to everyone (teamDefaults.openPregame), the other sites keep it for 教練以上.
 */
export function PregamePage() {
  const base = useDataStore((s) => s.base)
  const today = localDate()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { level } = useAccess()
  const choices = useMemo(() => pregameChoices(base), [base])
  const fallback = useMemo(() => defaultPregameGame(base, today), [base, today])
  const [picked, setPicked] = useState<string>(params.get('game') ?? '')
  const game: Game | undefined = choices.find((g) => g.id === picked) ?? fallback ?? choices[0]
  const [recent, setRecent] = useState<number>(() => { const n = Number(readRecent()); return (RECENT_CHOICES as readonly number[]).includes(n) ? n : RECENT_GAMES })
  const [batter, setBatter] = useState<{ game: string; name: string | null }>({ game: '', name: null })
  const report = useMemo(() => (game ? pregameReport(base, game, recent) : null), [base, game, recent])
  const points = useMemo(() => (report ? pregamePoints(report) : []), [report])
  const timeline = useMemo(() => (report ? pitchTimeline(report.rest, report.game.date) : []), [report])

  if (!game || !report) {
    return (
      <>
        <PageHeader title="賽前近況" description="下一場比賽的我隊狀況、投手可用度和對手資料。" />
        <Card><EmptyState icon={<ClipboardList />} title="還沒有排定的比賽" description="到「比賽 → 賽程」新增下一場，這裡就會整理好賽前資料。" /></Card>
      </>
    )
  }
  const pick = (id: string) => { setPicked(id); setParams((p) => { p.set('game', id); return p }, { replace: true }) }
  const pickRecent = (n: number) => { setRecent(n); writeRecent(n) }
  const chosen = batter.game === game.id ? batter.name : null
  const pickBatter = (name: string | null) => setBatter({ game: game.id, name })
  const scheduled = game.status === 'scheduled'
  const toLineup = () => { const l = readLineup() ?? emptyLineup(); writeLineup({ ...l, gameId: game.id, regKey: '', updatedAt: new Date().toISOString() }); navigate('/lineup') }
  const { meetings: m } = report
  const options = choices.map((g) => ({ value: g.id, label: `${mdWeek(g.date)}vs ${g.opponent}・${g.tournament}${g.status === 'scheduled' ? '' : '・已打完'}` }))
  const maxRuns = Math.max(1, ...report.byInning.flatMap((x) => [x.us, x.opp]))

  return (
    <>
      <PageHeader title="賽前近況" description={`比賽之前整理好的資料：先看我隊（打者近況、投手可用度），再看對手（打線和擊球方向、投手）。只算這場之前打完的比賽；交手不到 ${PREGAME_SMALL} 個打席的會標「樣本小」。`}
        actions={<div className="flex flex-wrap items-center gap-2 print:hidden">
          <Select aria-label="哪一場" value={game.id} onChange={(e) => pick(e.target.value)} options={options} className="w-[300px] max-w-full" />
          {scheduled && level >= 2 && <Button variant="outline" size="sm" onClick={toLineup}>排先發陣容</Button>}
          <Button variant="ghost" size="sm" icon={<Printer />} onClick={() => window.print()}>列印</Button>
        </div>} />

      {/* the game, the record against them, runs by inning */}
      <section aria-label="這場比賽" className="bg-surface rounded-[var(--radius)] shadow-[var(--shadow-card)] grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr_1.2fr]">
        <div className="px-6 py-5 flex flex-col gap-1">
          <span className="text-[13px] font-semibold text-accent-text">{scheduled ? `下一場・${when(game.date, today)}` : '已打完的比賽（看當時的賽前資料）'}</span>
          <span className="font-display text-[32px] leading-tight text-ink">vs {game.opponent}</span>
          <span className="text-[14px] text-ink-2 tnum">{[`${mdWeek(game.date)}${game.time ? ` ${game.time}` : ''}`, game.tournament, game.homeAway === '主' ? '主場' : '客場', game.venue].filter(Boolean).join('・')}</span>
        </div>
        <div className="px-6 py-5 border-t lg:border-t-0 lg:border-l border-[var(--border)] flex flex-col gap-2">
          <span className="text-[13px] text-muted">交手紀錄</span>
          {m.games.length ? (
            <>
              <span className="figure text-[34px] font-bold leading-none text-ink">{m.w} 勝 {m.l} 敗{m.t ? ` ${m.t} 和` : ''}</span>
              <ul className="flex flex-col gap-1">
                {m.games.slice(0, 3).map((s) => (
                  <li key={s.game.id} className="flex items-center gap-2 text-[13px] tnum">
                    <Badge variant={s.result === 'W' ? 'good' : s.result === 'L' ? 'critical' : 'neutral'}>{resultText(s.result)}</Badge>
                    <Link to={`/games?game=${encodeURIComponent(s.game.id)}`} className="figure text-[15px] font-semibold text-ink hover:underline underline-offset-2">{s.runsUs} : {s.runsOpp}</Link>
                    <span className="text-muted">{md(s.game.date)}・{s.game.tournament}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : <span className="text-[14px] text-ink-2">這場之前還沒跟{game.opponent}交手過。</span>}
        </div>
        <div className="px-6 py-5 border-t lg:border-t-0 lg:border-l border-[var(--border)] flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-[13px] text-muted">交手的逐局得失分</span>
            <span className="flex gap-3 text-[12px] text-ink-2"><Key color="var(--accent)">我隊得分</Key><Key color="var(--series-2)">對方得分</Key></span>
          </div>
          {report.byInning.length ? (
            <div role="img" aria-label={`逐局得失分：${report.byInning.map((x) => `第 ${x.inning} 局 我隊 ${x.us} 對方 ${x.opp}`).join('，')}`}
              className="grid items-center gap-x-1.5" style={{ gridTemplateColumns: `repeat(${report.byInning.length}, minmax(0, 1fr))` }}>
              {report.byInning.map((x) => <div key={`u${x.inning}`} className="h-10 flex flex-col justify-end items-center gap-0.5">{x.us > 0 && <><span className="figure text-[11px] font-semibold">{x.us}</span><span className="w-full rounded-t-[4px] bg-accent" style={{ height: `${(x.us / maxRuns) * 28}px` }} /></>}</div>)}
              <div className="figure col-span-full grid gap-x-1.5 text-center text-[11px] text-muted py-0.5 border-y border-[var(--axis)]" style={{ gridTemplateColumns: `repeat(${report.byInning.length}, minmax(0, 1fr))` }}>{report.byInning.map((x) => <span key={x.inning}>{x.inning}</span>)}</div>
              {report.byInning.map((x) => <div key={`o${x.inning}`} className="h-10 flex flex-col items-center gap-0.5">{x.opp > 0 && <><span className="w-full rounded-b-[4px]" style={{ height: `${(x.opp / maxRuns) * 28}px`, background: 'var(--series-2)' }} /><span className="figure text-[11px] font-semibold">{x.opp}</span></>}</div>)}
            </div>
          ) : <span className="text-[13px] text-muted">還沒有交手的比賽。</span>}
        </div>
      </section>

      {points.length > 0 && (
        <Card title="賽前重點" subtitle="依下面的數字自動寫的幾句話；數字撐不起的就不寫。">
          <ul className="px-5 pb-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3">
            {points.map((p) => (
              <li key={p.tag} className="flex gap-3 items-start">
                <Badge variant="accent" className="mt-0.5 shrink-0">{p.tag}</Badge>
                <p className="m-0 text-[15px] leading-relaxed text-ink flex flex-col gap-0.5">{p.lines.map((line, k) => <span key={k}>{line.map((x, i) => (x.b ? <b key={i}>{x.t}</b> : <span key={i}>{x.t}</span>))}</span>)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <SectionHead title="我隊" note={`近 ${recent} 場與本季`} />
      <FormCard rows={report.form} recent={recent} onRecent={pickRecent} games={report.recentGames} />
      <TimelineCard rows={timeline} idle={report.rest.idle} date={game.date} />

      <SectionHead title={`對手：${game.opponent}`} note={m.games.length ? `${m.games.length} 場交手的紀錄` : '還沒交手過'} />
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-4 md:gap-6 items-start">
        <LineupCard list={report.oppBatters} pick={chosen} onPick={pickBatter} />
        <div className="order-first lg:order-none"><FieldCard report={report} pick={chosen} onPick={pickBatter} /></div>
      </div>
      <Card title="對方投手" subtitle="我隊打過的對方投手：我隊對他的打擊率、打席怎麼結束（安打、保送含觸身、三振、其他），以及他的好球率、首球好球率、每打席球數。">
        {report.oppPitchers.length ? (
          <div className="px-5 pb-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">{report.oppPitchers.map((p) => <PitcherBlock key={p.name} p={p} />)}</div>
        ) : <p className="px-5 pb-5 text-[13px] text-muted">還沒有記到對方投手的名字（紀錄比賽時填「對方投手」才會有）。</p>}
      </Card>
    </>
  )
}
