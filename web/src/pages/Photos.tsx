import { Fragment, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { NoData, PageLoading, SlowNote } from '../components/layout/PageData'
import { AlbumForm } from '../components/ui/AlbumForm'
import { AlbumLead } from '../components/ui/AlbumLead'
import { AlbumCard, rowId, type RowScore } from '../components/ui/AlbumRows'
import { Button } from '../components/ui/Button'
import { gameStar } from '../components/ui/GameCard'
import { notPlayed } from '../components/game/NotPlayed'
import { findNavItem } from '../components/layout/nav'
import { useAccess } from '../hooks/useAccess'
import { useLiveIds } from '../hooks/useLiveGames'
import { usePlayerPhotos } from '../hooks/usePlayerPhotos'
import { useDataStore } from '../store/data'
import { albumEntries, albumGroups, ALBUMS_SETUP_NOTE, isVideoLink, newestEntry, usualPlace, type AlbumEntry, type AlbumLink } from '../data/albums'
import { playedGames } from '../data/filters'
import { isIntra, sideNames, withMirrors } from '../data/intrasquad'
import { isSuspendedGame } from '../data/liveGames'
import { photoFor } from '../data/playerPhotos'
import { daysUntil } from '../data/schedule'
import { resultText, summarizeGame, type SummaryResult } from '../data/stats'
import { TEAM_NAME } from '../data/seed'
import type { Dataset, Game } from '../data/types'

/** which 杯賽 this device opened or closed (one nobody touched: only the newest is open) */
const OPEN_KEY = 'bafin.photos.open.v1'
function readOpen(): Record<string, boolean> {
  try { const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, boolean>) : {} } catch { return {} }
}
function writeOpen(v: Record<string, boolean>) { try { localStorage.setItem(OPEN_KEY, JSON.stringify(v)) } catch { /* private window: forget on reload */ } }

/** the form that is open: a link being changed, or a new one (for a game whose row asked for it, else over the list) */
type Editing = { link?: AlbumLink; gameId?: string } | null

/** What a row says of its game: the score, ours first, and how it ended; a day that is over with nothing on record says so (never 0:0). */
function scoreOf(ds: Dataset, game: Game, live: ReadonlySet<string>): (RowScore & { result?: SummaryResult }) | null {
  if (notPlayed(ds, game, live)) return game.status === 'cancelled' ? { word: '已取消' } : daysUntil(game.date) < 0 ? { word: '還沒紀錄' } : null
  const s = summarizeGame(ds, game), intra = isIntra(game)
  const word = s.result === 'live' ? (isSuspendedGame(game.id) ? '保留中' : '進行中') : intra ? '隊內賽' : resultText(s.result)
  return { us: s.runsUs, opp: s.runsOpp, dim: !intra, result: s.result, word }
}

export function PhotosPage() {
  const base = useDataStore((s) => s.base)
  const live = useLiveIds()
  const albums = useDataStore((s) => s.albums)
  const supported = useDataStore((s) => s.albumsSupported)
  const read = useDataStore((s) => s.albumsRead)
  const failed = useDataStore((s) => s.albumsFailed)
  const loadAlbums = useDataStore((s) => s.loadAlbums)
  const saveAlbum = useDataStore((s) => s.saveAlbum)
  const deleteAlbum = useDataStore((s) => s.deleteAlbum)
  const canEdit = useDataStore((s) => s.canEditAlbums())
  const configured = useDataStore((s) => s.cloud.configured)
  const { photos, settled } = usePlayerPhotos()
  // (where 球員 asks for an account a visitor's names are plain text, as on the game page)
  const mayRead = useAccess().level >= (findNavItem('/players')?.level ?? 0)
  const [editing, setEditing] = useState<Editing>(null)
  // played games that nobody has linked photos for yet (a video is not a photo album): a job for those who may fill it, not for a visitor
  const missing = useMemo(() => (canEdit ? playedGames(base).filter((g) => !albums.some((a) => a.gameId === g.id && !isVideoLink(a))) : []), [base, albums, canEdit])
  const cards = useMemo(() => albumGroups(albums, base.games, missing).map((group) => ({ group, entries: albumEntries(group, base.games) })), [albums, base.games, missing])
  const newest = useMemo(() => newestEntry(cards.flatMap((c) => c.entries)), [cards])
  // (a 隊內賽 has two sides to pick him from)
  const star = useMemo(() => (newest?.game ? gameStar(withMirrors(base), newest.game.id) : undefined), [base, newest])
  const [opened, setOpened] = useState(readOpen)
  const isOpen = (key: string, i: number) => opened[key] ?? i === 0
  const setOpen = (patch: Record<string, boolean>) => setOpened((o) => { const next = { ...o, ...patch }; writeOpen(next); return next })
  const allOpen = cards.every((c, i) => isOpen(c.group.key, i))

  // the form opens where it was asked for; when it closes the keyboard goes back there, or to the link that was saved (`to`)
  const asked = useRef<HTMLElement | null>(null)
  const ask = (e: Editing) => { asked.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setEditing(e) }
  const close = (to?: () => HTMLElement | null) => {
    const from = asked.current
    asked.current = null; setEditing(null)
    requestAnimationFrame(() => {
      const el = to ? to() : from
      if (el?.isConnected) { el.focus({ preventScroll: true }); if (to) el.scrollIntoView({ block: 'nearest' }) }
    })
  }
  const save = async (a: AlbumLink) => {
    await saveAlbum(a)
    // (its card opens: a new link in a folded one could not be seen)
    const to = albumGroups([a], base.games)[0]
    if (to) setOpen({ [to.key]: true })
    close(() => document.querySelector(`[data-album="${CSS.escape(a.id)}"] a`))
  }
  const remove = async (id: string) => {
    const row = formAt, card = cards.find((c) => c.entries.some((e) => e.key === row))?.group.key
    await deleteAlbum(id)
    // (its button is gone: on to what is left of its row, else its card's head, else the page)
    close(() => (row && document.getElementById(rowId(row))?.querySelector<HTMLElement>('a, button')) || document.querySelector<HTMLElement>(`[data-group="${CSS.escape(card ?? '')}"]`) || document.getElementById('main'))
  }
  const link = editing?.link, rows = cards.flatMap((c) => c.entries)
  const formAt = editing ? rows.find((e) => (link ? [...e.photos, ...e.videos].some((a) => a.id === link.id) : !!editing.gameId && e.game?.id === editing.gameId))?.key : undefined
  const form = editing && <AlbumForm key={link?.id ?? editing.gameId ?? 'new'} initial={link ?? null} gameId={editing.gameId} inCard={!formAt} onSave={save} onCancel={() => close()} onDelete={link ? () => remove(link.id) : undefined} />

  const nameOf = (e: AlbumEntry) => { const g = e.game; if (!g) return e.title!; if (!isIntra(g)) return g.opponent; const s = sideNames(g, TEAM_NAME); return `${s.us}－${s.opp}` }
  const scores = useMemo(() => new Map(cards.flatMap((c) => c.entries.flatMap(({ game }) => { const v = game && scoreOf(base, game, live); return v ? [[game.id, v] as const] : [] }))), [cards, base, live])
  const goToNewest = () => {
    if (!newest) return
    const card = cards.find((c) => c.entries.includes(newest))!
    setOpen({ [card.group.key]: true })
    requestAnimationFrame(() => { const row = document.getElementById(rowId(newest.key)); row?.scrollIntoView({ block: 'center' }); row?.querySelector('a')?.focus({ preventScroll: true }) })
  }

  // (the games came first: they would all read 還沒有 until the albums are in)
  if (!read) return <PageLoading note={<SlowNote again={loadAlbums} />} />
  // (not read: 還沒有相簿 would be a guess, and would have a recorder paste the same links again)
  if (failed && !albums.length) return <><PageHeader title="相簿" /><NoData again={loadAlbums} /></>
  // (the table is not there yet: nothing can be read or added, so nothing is missing either)
  if (!supported) return <><AlbumLead title="相簿" word="相簿還沒開通" mayRead={mayRead} /><p role="status" className="px-[var(--card-x)] pt-3 text-[14px] leading-[1.6] text-ink-2">{ALBUMS_SETUP_NOTE}</p></>
  const add = canEdit ? () => ask({}) : undefined
  const videos = albums.filter(isVideoLink).length, total = [albums.length - videos && `${albums.length - videos} 本相簿`, videos && `${videos} 支影片`].filter(Boolean).join('・')
  const at = newest?.game && scores.get(newest.game.id), lost = at && at.dim && at.result === 'L' ? 'us' : at && at.dim && at.result === 'W' ? 'opp' : undefined
  const years = new Set(cards.map((c) => c.group.year)).size
  return (
    <>
      <AlbumLead title="相簿" entry={newest} versus={newest?.game ? (isIntra(newest.game) ? nameOf(newest) : `vs ${newest.game.opponent}`) : undefined}
        score={at && at.us !== undefined ? { us: at.us, opp: at.opp!, lost } : undefined}
        star={star} photo={star && photoFor(photos.get(star.name), 'batting')} number={star && base.roster.find((p) => p.name === star.name)?.number} ready={settled || !configured}
        mayRead={mayRead} onMore={goToNewest} onAdd={add} />
      {(total || cards.length > 1) && (
        <div className="scope-line flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="m-0 text-[14px] text-ink-2 tnum">{total}</p>
          <div className="ml-auto flex items-center gap-1.5">
            {cards.length > 1 && <Button variant="ghost" size="sm" className="-ml-3 last:-mr-3" onClick={() => setOpen(Object.fromEntries(cards.map((c) => [c.group.key, !allOpen])))}>{allOpen ? '全部收合' : '全部展開'}</Button>}
            {add && newest && <Button variant="outline" size="sm" icon={<Plus />} onClick={add}>新增相簿</Button>}
          </div>
        </div>
      )}
      {form && !formAt && form}
      {cards.map(({ group, entries }, i) => (
        <Fragment key={group.key}>
          {years > 1 && group.year !== cards[i - 1]?.group.year && <p className="px-[var(--card-x)] pt-3 text-[20px] font-display font-bold text-ink-2">{group.year}</p>}
          <AlbumCard group={group} entries={entries} open={isOpen(group.key, i) || (!!formAt && entries.some((e) => e.key === formAt))} onToggle={() => setOpen({ [group.key]: !isOpen(group.key, i) })}
            nameOf={nameOf} scoreOf={(e) => (e.game && scores.get(e.game.id)) || null} usual={usualPlace(albums)} formAt={formAt} form={form}
            onEdit={canEdit ? (link) => ask({ link }) : undefined} onAdd={canEdit ? (gameId) => ask({ gameId }) : undefined} />
        </Fragment>
      ))}
    </>
  )
}
