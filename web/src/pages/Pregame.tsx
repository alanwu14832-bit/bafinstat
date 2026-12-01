import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardList, Printer } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Field } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useDataStore } from '../store/data'
import { useAccess } from '../hooks/useAccess'
import { defaultPregameGame, pregameChoices, pregameReport, RECENT_CHOICES, RECENT_GAMES, PREGAME_SMALL, type FormRow, type OppBatterScout, type OppPitcherScout } from '../data/pregame'
import { backOn, md, mdWeek, type RestStatus } from '../data/pitchRest'
import { resultText, type BattingLine } from '../data/stats'
import { daysBetween, localDate } from '../lib/dates'
import { f3 } from '../lib/fmt'
import { cx } from '../lib/format'
import { emptyLineup, readLineup, writeLineup } from '../record/lineup'
import type { Game, OppHand } from '../data/types'

const HAND: Record<OppHand, string> = { L: '左投', R: '右投' }
/** the count of games 近況 is over, kept on this device */
const RECENT_KEY = 'bafin.pregame.recent.v1'
const readRecent = () => { try { return localStorage.getItem(RECENT_KEY) } catch { return null } }
const writeRecent = (n: number) => { try { localStorage.setItem(RECENT_KEY, String(n)) } catch { /* none */ } }
/** 近 3／5／10 場 */
function RecentPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div role="group" aria-label="近況看幾場" className="inline-flex rounded-full bg-surface-2 p-0.5 print:hidden">
      {RECENT_CHOICES.map((n) => (
        <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}
          className={cx('tap-44 h-8 px-3 rounded-full text-[13px] tnum cursor-pointer', value === n ? 'bg-surface text-ink font-semibold shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>近 {n} 場</button>
      ))}
    </div>
  )
}
const when = (iso: string, today: string) => { const n = daysBetween(today, iso); return n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : n > 0 ? `${n} 天後` : `${-n} 天前` }
/** 「2-7」: hits − at bats */
const hAb = (l: BattingLine) => `${l.h}-${l.ab}`
const small = <Badge variant="outline" className="shrink-0">樣本小</Badge>

function Table({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full text-[13px] tnum">
        <thead><tr className="text-muted text-[12px] text-left">{head.map((h, i) => <th key={h} scope="col" className={cx('font-normal px-4 py-2 whitespace-nowrap', i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[var(--border)]">{children}</tbody>
      </table>
    </div>
  )
}
const td = 'px-4 py-2 text-right whitespace-nowrap'

function OppPitchers({ list }: { list: OppPitcherScout[] }) {
  if (!list.length) return <p className="px-5 pb-5 text-[13px] text-muted">還沒有記到對方投手的名字（紀錄比賽時填「對方投手」才會有）。</p>
  return (
    <Table label="對方投手" head={['投手', '左右', '場數', '我隊打擊', '打擊率', '三振', '保送']}>
      {list.map((p) => (
        <tr key={p.name}>
          <th scope="row" className="px-4 py-2 text-left font-medium text-ink whitespace-nowrap"><span className="inline-flex items-center gap-1.5">{p.name}{p.small && small}</span></th>
          <td className={td}>{p.hand ? HAND[p.hand] : '—'}</td>
          <td className={td}>{p.games}</td>
          <td className={td}>{hAb(p.line)}</td>
          <td className={td}>{f3(p.line.avg)}</td>
          <td className={td}>{p.line.so}</td>
          <td className={td}>{p.line.bb + p.line.hbp}</td>
        </tr>
      ))}
    </Table>
  )
}

function OppBatters({ list }: { list: OppBatterScout[] }) {
  if (!list.length) return <p className="px-5 pb-5 text-[13px] text-muted">還沒有記到對方打者的名字（紀錄比賽時填對方打者才會有）。</p>
  return (
    <Table label="對方打者" head={['打者', '上次棒次', '打擊', '打擊率', '長打', '三振', '保送', '擊球落點']}>
      {list.map((b) => (
        <tr key={b.name}>
          <th scope="row" className="px-4 py-2 text-left font-medium text-ink whitespace-nowrap"><span className="inline-flex items-center gap-1.5">{b.name}{b.small && small}</span></th>
          <td className={td}>{b.lastOrder ?? '—'}</td>
          <td className={td}>{hAb(b.line)}</td>
          <td className={td}>{f3(b.line.avg)}</td>
          <td className={td}>{b.line.xbh}</td>
          <td className={td}>{b.line.so}</td>
          <td className={td}>{b.line.bb + b.line.hbp}</td>
          <td className={cx(td, 'text-left text-ink-2')}>{b.spray.length ? b.spray.slice(0, 3).map((s) => `${s.where} ${s.n}`).join('・') : '—'}</td>
        </tr>
      ))}
    </Table>
  )
}

const vsHand = (l: BattingLine) => (l.pa ? `${f3(l.avg)}（${l.pa}）` : '—')
function Form({ rows, recent }: { rows: FormRow[]; recent: number }) {
  if (!rows.length) return <p className="px-5 pb-5 text-[13px] text-muted">這場之前還沒有比賽紀錄。</p>
  return (
    <Table label="我隊近況" head={['打者', '狀態', `近 ${recent} 場打擊`, '近況 OPS', '本季 OPS', '對左投', '對右投']}>
      {rows.map((r) => (
        <tr key={r.name}>
          <th scope="row" className="px-4 py-2 text-left font-medium whitespace-nowrap"><Link to={`/players?player=${encodeURIComponent(r.name)}`} className="text-ink hover:underline underline-offset-2">{r.name}</Link></th>
          <td className={td}>{r.trend === 'hot' ? <Badge variant="good">手感熱</Badge> : r.trend === 'cold' ? <Badge variant="warning">手感冷</Badge> : <span className="text-muted">—</span>}</td>
          <td className={td}>{hAb(r.recent)}<span className="text-muted">（{r.recent.pa} 打席）</span></td>
          <td className={td}>{f3(r.recent.ops)}</td>
          <td className={td}>{f3(r.season.ops)}</td>
          <td className={td}>{vsHand(r.vsL)}</td>
          <td className={td}>{vsHand(r.vsR)}</td>
        </tr>
      ))}
    </Table>
  )
}

function RestList({ title, list, render }: { title: string; list: RestStatus[]; render: (s: RestStatus) => string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-[13px] text-muted">{title}（{list.length}）</h3>
      {list.length ? (
        <ul className="flex flex-col gap-1">
          {list.map((s) => <li key={s.name} className="text-[13px] text-ink tnum"><span className="font-medium">{s.name}</span><span className="text-ink-2">・{render(s)}</span></li>)}
        </ul>
      ) : <p className="text-[13px] text-muted">沒有</p>}
    </div>
  )
}

/**
 * 賽前近況 (/pregame, 2026-12-01): the page a coach opens before a game — the opponent (our record against them, their
 * pitchers and how we hit them, their batters and where they hit the ball, their last order), our batters lately, and
 * who may pitch that day. data/pregame.ts works it out; 系隊 opens it to everyone (teamDefaults.openPregame), the other
 * sites keep it for 教練以上. Prints on one sheet for the dugout.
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
  const pickRecent = (n: number) => { setRecent(n); writeRecent(n) }
  const report = useMemo(() => (game ? pregameReport(base, game, recent) : null), [base, game, recent])

  if (!game || !report) {
    return (
      <>
        <PageHeader title="賽前近況" description="下一場比賽的對手資料、我隊打者近況和投手可用度。" />
        <Card><EmptyState icon={<ClipboardList />} title="還沒有排定的比賽" description="到「比賽 → 賽程」新增下一場，這裡就會整理好賽前資料。" /></Card>
      </>
    )
  }
  const pick = (id: string) => { setPicked(id); setParams((p) => { p.set('game', id); return p }, { replace: true }) }
  const scheduled = game.status === 'scheduled'
  const toLineup = () => { const l = readLineup() ?? emptyLineup(); writeLineup({ ...l, gameId: game.id, regKey: '', updatedAt: new Date().toISOString() }); navigate('/lineup') }
  const { meetings: m, rest } = report
  const options = choices.map((g) => ({ value: g.id, label: `${mdWeek(g.date)}vs ${g.opponent}・${g.tournament}${g.status === 'scheduled' ? '' : '・已打完'}` }))

  return (
    <>
      <PageHeader title="賽前近況" description={`比賽之前整理好的資料：跟對手交手的紀錄、對方投手和打者、我隊打者近幾場（3／5／10 場可選）和整季的比較，以及比賽當天誰能投。只算這場之前打完的比賽；交手不到 ${PREGAME_SMALL} 個打席的會標「樣本小」。`}
        actions={<div className="flex gap-2 print:hidden">
          {scheduled && level >= 2 && <Button variant="outline" size="sm" onClick={toLineup}>排先發陣容</Button>}
          <Button variant="ghost" size="sm" icon={<Printer />} onClick={() => window.print()}>列印</Button>
        </div>} />

      <Card bodyClassName="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <Field label="哪一場" className="sm:w-[360px] print:hidden"><Select value={game.id} onChange={(e) => pick(e.target.value)} options={options} className="w-full" /></Field>
          <div className="flex flex-col gap-0.5 sm:pb-1">
            <div className="text-[18px] font-semibold text-ink">vs {game.opponent}<span className="ml-2 text-[13px] font-normal text-muted">{game.tournament}</span></div>
            <div className="text-[13px] text-ink-2 tnum">{[`${mdWeek(game.date)}${game.time ? ` ${game.time}` : ''}`, scheduled ? when(game.date, today) : '已打完', game.homeAway === '主' ? '主場' : '客場', game.venue].filter(Boolean).join('・')}</div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <Card title="交手紀錄" subtitle={`這場之前跟${game.opponent}打完的比賽`}>
          {m.games.length ? (
            <div className="px-5 pb-5 flex flex-col gap-3">
              <div className="flex items-baseline gap-4 flex-wrap tnum">
                <span className="text-[26px] font-semibold text-ink">{m.w} 勝 {m.l} 敗{m.t ? ` ${m.t} 和` : ''}</span>
                <span className="text-[13px] text-ink-2">得分 {m.runsUs}・失分 {m.runsOpp}</span>
              </div>
              <ul className="flex flex-col divide-y divide-[var(--border)]">
                {m.games.slice(0, 5).map((s) => (
                  <li key={s.game.id} className="flex items-center gap-3 py-2 text-[13px] tnum">
                    <Badge variant={s.result === 'W' ? 'good' : s.result === 'L' ? 'critical' : 'neutral'}>{resultText(s.result)}</Badge>
                    <span className="font-medium text-ink">{s.runsUs}:{s.runsOpp}</span>
                    <span className="text-ink-2">{md(s.game.date)}・{s.game.tournament}</span>
                    <Link to={`/games?game=${encodeURIComponent(s.game.id)}`} className="ml-auto text-accent-text hover:underline underline-offset-2 print:hidden">看這場</Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="px-5 pb-5 text-[13px] text-muted">這場之前還沒跟{game.opponent}交手過。</p>}
        </Card>

        <Card title="投手可用度" subtitle={`${mdWeek(game.date)}當天：依投手休息表的規則（建議，不會擋住換投），只算這場之前的出賽`}
          action={<Link to="/pitching/rest" className="text-[13px] text-accent-text hover:underline underline-offset-2 print:hidden">投手休息表</Link>}>
          <div className="px-5 pb-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <RestList title="可以投" list={rest.available} render={(s) => `近 7 天 ${s.last7} 球`} />
            <RestList title="休息中" list={rest.resting} render={(s) => backOn(s)} />
            {rest.idle.length > 0 && <p className="sm:col-span-2 text-[13px] text-ink-2">最近沒出賽、也可以投：{rest.idle.join('、')}</p>}
          </div>
        </Card>
      </div>

      <Card title="對方投手" subtitle="我隊打過的對方投手：場數、我隊對他的打擊（安打-打數）、三振和保送（含觸身）" flush><OppPitchers list={report.oppPitchers} /></Card>
      <Card title="對方打者" subtitle="對方打者對我隊投手的成績，擊球落點列最多的三個方向，可以當守備站位的參考" flush><OppBatters list={report.oppBatters} /></Card>

      {report.lastLineup && (
        <Card title="對方上次打序" subtitle={`${mdWeek(report.lastLineup.date)}那場的先發打序`}>
          <ol className="px-5 pb-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-1 text-[13px]">
            {report.lastLineup.names.map((n, i) => <li key={i} className="tnum"><span className="text-muted mr-1.5">{i + 1}</span><span className="text-ink">{n || '—'}</span></li>)}
          </ol>
        </Card>
      )}

      <Card title="我隊近況" action={<RecentPicker value={recent} onChange={pickRecent} />} subtitle={`近 ${recent} 場（${report.recentGames.length ? `${md(report.recentGames[0].date)}–${md(report.recentGames[report.recentGames.length - 1].date)}` : '—'}）和本季的比較。近況 OPS 比本季高 0.150 以上是「手感熱」、低 0.150 以上是「手感冷」（近況至少 ${PREGAME_SMALL * 2} 個打席）；對左投／對右投是本季打擊率（打席）`} flush>
        <Form rows={report.form} recent={recent} />
      </Card>
    </>
  )
}
