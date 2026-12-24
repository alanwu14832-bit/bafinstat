import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, ExternalLink, Pencil, Plus } from 'lucide-react'
import { albumProvider, isVideoLink, linkNames, linkText, longNotes, type AlbumEntry, type AlbumGroup, type AlbumLink } from '../../data/albums'
import { monthDay } from '../../lib/dates'
import { cx } from '../../lib/format'
import { Button } from './Button'
import { Card } from './Card'

/** A game's score as a row says it: ours first, and how it ended (進行中, 保留中 while it has not; 還沒紀錄: no figures yet). */
export interface RowScore { us?: number; opp?: number; word?: string; /** the other side's figure in grey: not in a 隊內賽 */ dim?: boolean }
export const rowId = (key: string) => `album-${key}`

/** 「11/22」, or 「9/27–11/22」 from the first to the last. */
const days = (g: AlbumGroup) => (g.first === g.latest ? monthDay(g.latest) : `${monthDay(g.first)}–${monthDay(g.latest)}`)

/**
 * One 杯賽 of the 相簿 page (2026-12-24): a white card whose head folds it, a row a game inside. `form` opens in the row it belongs to
 * (`formAt`), so the card stays as it was.
 */
export function AlbumCard({ group, entries, open, onToggle, nameOf, scoreOf, usual, formAt, form, onEdit, onAdd }: {
  group: AlbumGroup; entries: AlbumEntry[]; open: boolean; onToggle: () => void
  nameOf: (e: AlbumEntry) => string; scoreOf: (e: AlbumEntry) => RowScore | null
  /** where most of the page's links go: another place is named on the link, this one only in its tooltip */ usual?: string
  formAt?: string; form?: ReactNode
  /** whoever may change them */ onEdit?: (a: AlbumLink) => void; onAdd?: (gameId: string) => void
}) {
  const body = useId()
  const videos = group.albums.filter(isVideoLink).length, photos = group.albums.length - videos
  return (
    <Card flush>
      <h2 className="m-0 text-ink">
        <button type="button" data-group={group.key} aria-expanded={open} aria-controls={body} onClick={onToggle}
          className={cx('group/head w-full grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-[var(--card-x)] pt-[22px] md:pt-6 text-left cursor-pointer', open ? 'pb-3.5' : 'pb-[22px] md:pb-6')}>
          <span className="min-w-0 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="card-title">{group.name}</span>
            <span className="flex flex-wrap gap-x-3 text-[14px] leading-[1.4] font-medium text-ink-2 tnum" style={{ fontFamily: 'var(--font-body)' }}>
              {photos > 0 && <span>{photos} 本相簿</span>}
              {videos > 0 && <span>{videos} 支影片</span>}
              {group.missing.length > 0 && <span>還沒有 {group.missing.length}</span>}
              <span className="md:hidden">{days(group)}</span>
            </span>
          </span>
          <span className="flex items-center gap-3">
            <span className="figure hidden md:inline text-[17px] font-medium text-ink-2">{days(group)}</span>
            <ChevronDown aria-hidden className={cx('size-5 -mr-1 text-muted transition-transform duration-200 motion-reduce:transition-none group-hover/head:text-ink', open && 'rotate-180')} />
          </span>
        </button>
      </h2>
      {open && (
        <ul id={body} className="@container/rows m-0 list-none px-[var(--card-x)] pb-3">
          {entries.map((e) => <Row key={e.key} entry={e} name={nameOf(e)} score={scoreOf(e)} usual={usual} onEdit={onEdit} onAdd={onAdd}>{formAt === e.key && form}</Row>)}
        </ul>
      )}
    </Card>
  )
}

function Row({ entry, name, score, usual, onEdit, onAdd, children }: { entry: AlbumEntry; name: string; score: RowScore | null; usual?: string; onEdit?: (a: AlbumLink) => void; onAdd?: (gameId: string) => void; children?: ReactNode }) {
  const links = [...entry.photos, ...entry.videos], names = linkNames(links), notes = longNotes(links), what = `${monthDay(entry.date)} ${name}`
  return (
    <li id={rowId(entry.key)} className="border-t border-border-strong py-2.5 scroll-mt-24">
      {/* (wide: every column begins on the links' first line, however many lines they take) */}
      <div className="grid gap-x-3 gap-y-1.5 grid-cols-[46px_minmax(0,1fr)_auto] items-baseline @2xl/rows:items-start @2xl/rows:gap-x-5 @2xl/rows:grid-cols-[52px_minmax(0,9.5rem)_84px_minmax(0,1fr)_auto] @4xl/rows:grid-cols-[52px_minmax(0,14rem)_84px_minmax(0,1fr)_auto]">
        <span className={cx(FIRST, 'figure proportional-nums text-[17px] font-bold leading-none')}>{monthDay(entry.date)}</span>
        {/* (an outing has no score: its name takes that room) */}
        <span className={cx(FIRST, 'min-w-0 font-display text-[20px] font-bold leading-[1.3] break-words', !entry.game && 'col-span-2')}><span className="min-w-0 text-balance">{name}</span></span>
        {entry.game && <span className={cx(FIRST, 'whitespace-nowrap')}>
          {score && <span>{score.us !== undefined && <span className="figure proportional-nums mr-1.5 text-[17px] font-bold">{score.us}<span className="mx-[1px] text-ink-2">:</span><span className={cx(score.dim && 'text-[var(--score-dim)]')}>{score.opp}</span></span>}<span className="text-[14px] text-ink-2">{score.word}</span></span>}
        </span>}
        <div className="min-w-0 col-start-2 col-span-2 @2xl/rows:col-start-4 @2xl/rows:col-span-1 flex flex-wrap items-center gap-2">
          {links.map((a, i) => {
            const n = names[i], by = n.by && `${n.by} 攝`, where = albumProvider(a.url), other = where !== usual && where
            return (
              <span key={a.id} data-album={a.id} className="inline-flex items-center max-w-full">
                <Button href={a.url} title={`在 ${where} 開啟`} aria-label={`${[linkText(n), by, other].filter(Boolean).join(' ')}：${what}`} className="min-w-0 pl-3.5 pr-3">
                  <span>{linkText(n)}</span>
                  {by && <span className="font-normal text-ink-2">{by}</span>}
                  {other && <span className="min-w-0 truncate font-normal text-ink-2">{other}</span>}
                  <ExternalLink aria-hidden />
                </Button>
                {onEdit && <Button variant="ghost" aria-label={`編輯：${what} ${linkText(n)}`} title="編輯" icon={<Pencil />} onClick={() => onEdit(a)} className="-ml-0.5 -mr-1" />}
              </span>
            )
          })}
          {entry.missing && onAdd && entry.game && <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className="text-[14px] text-ink-2">還沒有相簿</span><Button variant="outline" aria-label={`補上：${what}`} icon={<Plus />} onClick={() => onAdd(entry.game!.id)}>補上</Button></span>}
          {entry.game && <GameLink id={entry.game.id} what={what} className="flex ml-auto @2xl/rows:hidden" />}
          {notes.map((n, i) => <p key={i} className="m-0 basis-full text-[14px] leading-[1.5] text-ink-2">{n.of && `${n.of}：`}{n.text}</p>)}
        </div>
        {entry.game && <GameLink id={entry.game.id} what={what} className="hidden @2xl/rows:flex" />}
      </div>
      {children}
    </li>
  )
}
/** a column's words on the first line of the links beside it */
const FIRST = '@2xl/rows:min-h-11 @2xl/rows:pointer-fine:min-h-9 @2xl/rows:flex @2xl/rows:items-center'

const GameLink = ({ id, what, className }: { id: string; what: string; className?: string }) => (
  <Link to={`/games/${encodeURIComponent(id)}`} aria-label={`看這場：${what}`} className={cx('items-center h-11 pointer-fine:h-9 pl-2 text-[14px] font-medium text-ink-2 hover:text-ink whitespace-nowrap', className)}>看這場<ChevronRight aria-hidden className="size-4 -mr-1" /></Link>
)
