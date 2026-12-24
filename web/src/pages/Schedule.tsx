import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LiveBadge } from '../components/ui/ResultBadge'
import { useLiveIds } from '../hooks/useLiveGames'
import { CalendarPlus, ClipboardList, MapPin, Pencil, PenLine, Plus, Trash2, X } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { Field, Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useDataStore } from '../store/data'
import { useFilterOptions } from '../hooks/useStats'
import { canCoach, useAccess } from '../hooks/useAccess'
import { useRegistrationMoveNote } from '../hooks/useRegistrationMoves'
import { calendarUrl, dayOf, daysUntil, scheduledGames, whenLabel } from '../data/schedule'
import { liveText } from '../data/stats'
import type { Game } from '../data/types'
import { TEAM } from '../config/team'
import { cx } from '../lib/format'
import { localDate } from '../lib/dates'
import { errorText } from '../lib/errorText'

// (the device's own day: toISOString() is UTC, so a Taiwan morning before 08:00 read as yesterday)
const today = () => localDate()
/** A card's rows, 12 px above and below each: under the last one as much as any card keeps at its foot. */
const LIST = 'divide-y divide-[var(--border)] pb-[max(0px,calc(var(--card-y)-12px))]'

/* ------------------------------------------------------------------ form */
function GameForm({ initial, onSave, onCancel, onDelete }: { initial: Game | null; onSave: (g: Game, sent?: Game[]) => Promise<void>; onCancel: () => void; onDelete?: () => Promise<void> }) {
  const opts = useFilterOptions()
  const [g, setG] = useState<Game>(initial ?? { id: '', date: today(), tournament: opts.tournamentNames[0] ?? '友誼賽', opponent: '', homeAway: '主', innings: TEAM.innings, status: 'scheduled' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'status' | 'delete' | null>(null)
  const sent = useRef<Game[]>([])   // (a new entry, as this form has sent it without an answer: store saveEntry)
  const run = async (what: 'save' | 'status' | 'delete', f: () => Promise<void>) => { setBusy(what); try { await f() } catch (e) { setError(errorText(e)) } finally { setBusy(null) } }
  const set = <K extends keyof Game>(k: K, v: Game[K]) => setG((x) => ({ ...x, [k]: v }))
  // renaming the 杯賽 of a scheduled game: its 報名名單 follows on save (one line says so)
  const regMove = useRegistrationMoveNote(initial ? g : null)
  const submit = async () => {
    setError(null)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.date)) { setError('請選日期'); return }
    if (!g.opponent.trim()) { setError('請填對手'); return }
    await run('save', () => onSave({ ...g, opponent: g.opponent.trim(), tournament: g.tournament.trim() || '未分類', venue: g.venue?.trim() || undefined, note: g.note?.trim() || undefined, time: g.time || undefined }, initial ? undefined : sent.current))
  }
  return (
    <Card still title={initial ? '編輯賽程' : '新增賽程'} subtitle="比賽當天在「紀錄比賽」選這場就能直接開始記，不用重填">
      <datalist id="sch-tournaments">{opts.tournamentNames.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="sch-opponents">{opts.opponents.map((t) => <option key={t} value={t} />)}</datalist>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Field label="日期"><Input type="date" value={g.date} onChange={(e) => set('date', e.target.value)} className="tnum" /></Field>
        <Field label="時間"><Input type="time" value={g.time ?? ''} onChange={(e) => set('time', e.target.value || undefined)} className="tnum" /></Field>
        <Field label="杯賽" hint={regMove || undefined}><Input list="sch-tournaments" value={g.tournament} onChange={(e) => set('tournament', e.target.value)} /></Field>
        <Field label="對手"><Input list="sch-opponents" value={g.opponent} onChange={(e) => set('opponent', e.target.value)} placeholder="必填" /></Field>
        <Field label="主客"><Select value={g.homeAway} onChange={(e) => set('homeAway', e.target.value as Game['homeAway'])} className="w-full" options={[{ value: '主', label: '主場（對方先攻）' }, { value: '客', label: '客場（我隊先攻）' }]} /></Field>
        <Field label="場地"><Input value={g.venue ?? ''} onChange={(e) => set('venue', e.target.value)} placeholder="例如 台大棒球場" /></Field>
        <Field label="集合／備註" className="col-span-2"><Input value={g.note ?? ''} onChange={(e) => set('note', e.target.value)} placeholder="例如 12:30 球場集合、穿白色球衣" /></Field>
      </div>
      {error && <p className="mt-3 text-[13px] text-critical-text">{error}</p>}
      <div className="mt-4 flex items-center gap-2 flex-wrap">
        <Button variant="primary" onClick={() => void submit()} disabled={!!busy}>{busy === 'save' ? '儲存中…' : '儲存'}</Button>
        <Button variant="ghost" onClick={onCancel} icon={<X />}>取消</Button>
        {initial && <Button variant="ghost" disabled={!!busy} onClick={() => void run('status', () => onSave({ ...g, status: g.status === 'cancelled' ? 'scheduled' : 'cancelled' }))}>{busy === 'status' ? '儲存中…' : g.status === 'cancelled' ? '恢復這場' : '標記為取消'}</Button>}
        {onDelete && <Button variant="ghost" className="ml-auto text-critical-text" icon={<Trash2 />} disabled={!!busy} onClick={() => { if (window.confirm('刪除這筆賽程？')) void run('delete', onDelete) }}>{busy === 'delete' ? '刪除中…' : '刪除'}</Button>}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ section */
/** The schedule half of the 比賽 page: what is coming, what still needs recording, what was called off.
 *  `children` come under what is ahead (the 比賽 page's newest results, 2026-12-22). */
export function ScheduleSection({ children }: { children?: ReactNode }) {
  const base = useDataStore((s) => s.base)
  const saveEntry = useDataStore((s) => s.saveEntry)
  const deleteEntry = useDataStore((s) => s.deleteEntry)
  const canEdit = useDataStore((s) => s.canEdit)()
  const coach = canCoach(useAccess())
  // a scheduled game already being recorded (before its first plate appearance is saved) says so
  const liveIds = useLiveIds()
  const [editing, setEditing] = useState<Game | null | 'new'>(null)
  const [error, setError] = useState<string | null>(null)
  const t = today()
  const upcoming = useMemo(() => scheduledGames(base.games).filter((g) => g.date >= t), [base.games, t])
  const missed = useMemo(() => base.games.filter((g) => g.status === 'scheduled' && g.date < t).sort((a, b) => b.date.localeCompare(a.date)), [base.games, t])
  const cancelled = useMemo(() => base.games.filter((g) => g.status === 'cancelled').sort((a, b) => b.date.localeCompare(a.date)), [base.games])
  const save = async (g: Game, sent?: Game[]) => { try { await saveEntry(g, sent); setEditing(null); setError(null) } catch (e) { setError(errorText(e)) } }
  const remove = async (id: string) => { try { await deleteEntry(id); setEditing(null); setError(null) } catch (e) { setError(errorText(e)) } }

  const Row = ({ g, tone }: { g: Game; tone: 'up' | 'past' | 'off' }) => {
    const n = daysUntil(g.date)
    const soon = tone === 'up' && n >= 0 && n <= 2
    if (editing && editing !== 'new' && editing.id === g.id) return <li><GameForm initial={g} onSave={save} onCancel={() => setEditing(null)} onDelete={() => remove(g.id)} /></li>
    return (
      <li className={cx('flex items-center gap-4 px-[var(--card-x)] py-3', tone === 'off' && 'opacity-60')}>
        <div className={cx('w-14 shrink-0 text-center rounded-[10px] py-1.5 tnum', soon ? 'bg-ink text-bg' : 'bg-surface-2 text-ink')}>
          <div className="text-[11px] leading-3 opacity-80">{g.date.slice(5, 7)} 月</div>
          <div className="text-[20px] font-semibold leading-6">{Number(g.date.slice(8, 10))}</div>
          <div className="text-[11px] leading-3 opacity-80">週{dayOf(g.date)}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[15px] font-semibold text-ink">vs {g.opponent}</span>
            <Badge>{g.homeAway === '主' ? '主場' : '客場'}</Badge>
            {g.tournament && <span className="text-[12px] text-muted">{g.tournament}</span>}
            {tone === 'up' && <span className={cx('text-[12px] font-medium', soon ? 'text-accent-text' : 'text-muted')}>{whenLabel(g.date)}</span>}
            {tone === 'off' && <Badge variant="critical">已取消</Badge>}
            {liveIds.has(g.id) && <Link to="/live" aria-label={`${liveText(g.id)}，看即時比分`} className="inline-flex items-center min-h-9"><LiveBadge id={g.id} /></Link>}
          </div>
          <div className="text-[13px] text-ink-2 mt-0.5 flex items-center gap-x-3 gap-y-0.5 flex-wrap tnum">
            {g.time && <span>{g.time}</span>}
            {g.venue ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5 text-muted" />{g.venue}</span> : tone === 'up' && <span className="text-muted">場地未定</span>}
            {g.note && <span className="text-muted">{g.note}</span>}
          </div>
          {/* (its own line: beside the calendar and 編輯 a phone has no room for it) */}
          {coach && g.id === upcoming[0]?.id && <Button size="sm" className="mt-2" icon={<ClipboardList />} to={`/pregame?game=${encodeURIComponent(g.id)}`}>賽前近況</Button>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {tone === 'up' && <Button variant="ghost" size="sm" href={calendarUrl(g)} icon={<CalendarPlus />} title="加到 Google 日曆" aria-label="加到 Google 日曆" />}
          {tone === 'past' && canEdit && <Button variant="outline" size="sm" icon={<PenLine />} to={`/record?game=${encodeURIComponent(g.id)}`} title="到紀錄比賽補記這一場">去紀錄</Button>}
          {canEdit && <Button variant="ghost" size="sm" icon={<Pencil />} aria-label="編輯" onClick={() => setEditing(g)} />}
        </div>
      </li>
    )
  }

  return (
    <>
      {error && <div role="alert" className="rounded-[var(--radius-sm)] bg-[color-mix(in_srgb,var(--critical)_10%,var(--surface))] px-3 py-2.5 text-[13px] text-critical-text">{error}</div>}
      {editing === 'new' && <GameForm initial={null} onSave={save} onCancel={() => setEditing(null)} />}
      <Card title="接下來" subtitle={upcoming.length ? '點日曆圖示可加到 Google 日曆；比賽當天紀錄員在「紀錄比賽」選這場就能開始記' : undefined}
        action={canEdit && editing !== 'new' ? <Button variant="primary" size="sm" icon={<Plus />} onClick={() => setEditing('new')}>新增賽程</Button> : undefined} flush>
        {upcoming.length ? <ul className={LIST}>{upcoming.map((g) => <Row key={g.id} g={g} tone="up" />)}</ul>
          : <EmptyState compact title="沒有排定的比賽" description={canEdit ? '按右上角「新增賽程」。' : '等紀錄員排上賽程。'} />}
      </Card>
      {missed.length > 0 && (
        <Card title="日期已過、還沒紀錄" subtitle="打完了就去「紀錄比賽」補記，或標記為取消" flush>
          <ul className={LIST}>{missed.map((g) => <Row key={g.id} g={g} tone="past" />)}</ul>
        </Card>
      )}
      {children}
      {cancelled.length > 0 && <Card title="已取消" flush><ul className={LIST}>{cancelled.map((g) => <Row key={g.id} g={g} tone="off" />)}</ul></Card>}
    </>
  )
}

/** How soon the next scheduled game is, so the 比賽 page can open on the right tab. */
export function daysToNextGame(games: Game[]): number | null {
  const t = today()
  const next = games.filter((g) => g.status === 'scheduled' && g.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0]
  return next ? daysUntil(next.date) : null
}
