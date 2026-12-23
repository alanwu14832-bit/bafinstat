import { Fragment, useMemo, useState } from 'react'
import { Camera, ChevronDown, ExternalLink, Pencil, Plus, Trash2, Video, X } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { NoData, PageLoading, SlowNote } from '../components/layout/PageData'
import { Field, Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { useDataStore } from '../store/data'
import { albumDate, albumGroups, albumProvider, albumTitle, ALBUMS_SETUP_NOTE, isValidAlbumUrl, isVideoLink, isVideoUrl, VIDEO_TITLE, type AlbumLink } from '../data/albums'
import { liveText, summarizeGame } from '../data/stats'
import { useLiveIds } from '../hooks/useLiveGames'
import { playedGames } from '../data/filters'
import { cx } from '../lib/format'
import { localDate, readerDate, slashDate } from '../lib/dates'

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

/** which 盃賽 groups this device opened or closed (a group nobody touched: only the newest is open) */
const OPEN_KEY = 'bafin.photos.open.v1'
function readOpen(): Record<string, boolean> {
  try { const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, boolean>) : {} } catch { return {} }
}
function writeOpen(v: Record<string, boolean>) { try { localStorage.setItem(OPEN_KEY, JSON.stringify(v)) } catch { /* private window: forget on reload */ } }

/* ------------------------------------------------------------------ editor */
function AlbumForm({ initial, presetGameId, onSave, onCancel, onDelete }: { initial: AlbumLink | null; presetGameId?: string; onSave: (a: AlbumLink) => Promise<void>; onCancel: () => void; onDelete?: () => Promise<void> }) {
  const base = useDataStore((s) => s.base)
  const games = useMemo(() => [...base.games].sort((a, b) => (a.date < b.date ? 1 : -1)), [base.games])
  const [target, setTarget] = useState<string>(initial?.gameId ?? presetGameId ?? (initial?.title ? 'custom' : games[0]?.id ?? 'custom'))
  const [title, setTitle] = useState(initial?.title ?? '')
  const [date, setDate] = useState(initial?.date ?? localDate())
  const [url, setUrl] = useState(initial?.url ?? '')
  // a game's link is a photo album or the game's video (albums.title = 比賽影片); a YouTube / Vimeo link picks 比賽影片
  const [kind, setKind] = useState<'photo' | 'video'>(initial && isVideoLink(initial) ? 'video' : 'photo')
  const changeUrl = (v: string) => { setUrl(v); if (isVideoUrl(v)) setKind('video') }
  const video = target !== 'custom' && kind === 'video'
  const [photographer, setPhotographer] = useState(initial?.photographer ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setError(null)
    if (!isValidAlbumUrl(url)) { setError('請貼完整的連結（以 https:// 開頭）'); return }
    if (target === 'custom' && !title.trim()) { setError('請填相簿名稱'); return }
    setBusy(true)
    try {
      await onSave({ id: initial?.id ?? crypto.randomUUID(), gameId: target === 'custom' ? undefined : target, title: target === 'custom' ? title.trim() : video ? VIDEO_TITLE : undefined, date: target === 'custom' ? date : undefined, url: url.trim(), photographer: photographer.trim() || undefined, note: note.trim() || undefined, createdBy: initial?.createdBy, updatedAt: new Date().toISOString() })
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  return (
    <Card still title={initial ? (video ? '編輯影片連結' : '編輯相簿連結') : (video ? '新增影片連結' : '新增相簿連結')} subtitle={video ? '整場比賽的影片：上傳到 YouTube（不公開）或 Google Drive（知道連結的使用者：檢視者），把連結貼在這裡' : '攝影師把照片放在自己的 Google Drive 或 Google 相簿，設成「知道連結的人可檢視」，把連結貼在這裡'}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="這是哪一場"><Select value={target} onChange={(e) => setTarget(e.target.value)} className="w-full" options={[...games.map((g) => ({ value: g.id, label: `${g.date} vs ${g.opponent}${g.status === 'scheduled' ? '（預定）' : ''}` })), { value: 'custom', label: '不是比賽（春訓、迎新、聚餐…）' }]} /></Field>
        {target === 'custom' ? (<>
          <Field label="相簿名稱"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如 2026 春訓" /></Field>
          <Field label="日期"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="tnum" /></Field>
        </>) : <Field label="類型"><Select value={kind} onChange={(e) => setKind(e.target.value === 'video' ? 'video' : 'photo')} className="w-full" options={[{ value: 'photo', label: '照片相簿' }, { value: 'video', label: '比賽影片' }]} /></Field>}
        <Field label={video ? '影片連結' : '相簿連結'} className="sm:col-span-2" hint={url.trim() && !isValidAlbumUrl(url) ? <span className="text-critical-text">請貼完整的連結（以 https:// 開頭）</span> : undefined}><Input value={url} onChange={(e) => changeUrl(e.target.value)} placeholder={video ? 'https://youtu.be/…' : 'https://drive.google.com/drive/folders/…'} inputMode="url" aria-invalid={!!url.trim() && !isValidAlbumUrl(url)} /></Field>
        <Field label="攝影師（選填）"><Input value={photographer} onChange={(e) => setPhotographer(e.target.value)} placeholder="誰拍的" /></Field>
        <Field label={video ? '說明（選填）' : '備註（選填）'}><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={video ? '例如 上半場、本壘後方' : '例如 只有上半場、原檔另外索取'} /></Field>
      </div>
      {error && <p className="mt-3 text-[13px] text-critical-text">{error}</p>}
      <div className="mt-4 flex items-center gap-2">
        <Button variant="primary" onClick={() => void submit()} disabled={busy}>{busy ? '儲存中…' : '儲存'}</Button>
        <Button variant="ghost" onClick={onCancel} icon={<X />}>取消</Button>
        {onDelete && <Button variant="ghost" className="ml-auto text-critical-text" icon={<Trash2 />} onClick={() => { if (window.confirm(video ? '移除這個影片連結？（影片本身不會被刪）' : '移除這個相簿連結？（照片本身不會被刪）')) void onDelete() }}>移除</Button>}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ page */
export function PhotosPage() {
  const base = useDataStore((s) => s.base)
  useLiveIds()   // (scoreOf below: a game being recorded says 比賽進行中)
  const albums = useDataStore((s) => s.albums)
  const supported = useDataStore((s) => s.albumsSupported)
  const read = useDataStore((s) => s.albumsRead)
  const failed = useDataStore((s) => s.albumsFailed)
  const loadAlbums = useDataStore((s) => s.loadAlbums)
  const saveAlbum = useDataStore((s) => s.saveAlbum)
  const deleteAlbum = useDataStore((s) => s.deleteAlbum)
  const canEdit = useDataStore((s) => s.canEditAlbums())
  const [editing, setEditing] = useState<AlbumLink | null | 'new'>(null)
  const [preset, setPreset] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  // played games that nobody has linked photos for yet, so the gap is visible instead of silent (a video is not a photo album)
  const missing = useMemo(() => playedGames(base).filter((g) => !albums.some((a) => a.gameId === g.id && !isVideoLink(a))).reverse(), [base, albums])
  // (the gap is a job for those who may fill it: a visitor saw a page of empty boxes, 2026-12-22)
  const groups = useMemo(() => albumGroups(albums, base.games, canEdit ? missing : []), [albums, base.games, missing, canEdit])
  const [opened, setOpened] = useState(readOpen)
  const editingId = editing && editing !== 'new' ? editing.id : null
  const isOpen = (key: string, i: number) => opened[key] ?? i === 0
  const shown = (key: string, i: number, list: AlbumLink[]) => isOpen(key, i) || (!!editingId && list.some((a) => a.id === editingId))
  const setOpen = (patch: Record<string, boolean>) => setOpened((o) => { const next = { ...o, ...patch }; writeOpen(next); return next })
  const allOpen = groups.every((g, i) => isOpen(g.key, i))
  const scoreOf = (a: AlbumLink) => {
    const g = a.gameId ? base.games.find((x) => x.id === a.gameId) : undefined
    if (!g || g.status) return null
    const s = summarizeGame(base, g)
    return { text: `${s.runsUs}–${s.runsOpp}`, result: s.result }
  }
  const save = async (a: AlbumLink) => { try { await saveAlbum(a); setEditing(null); setError(null) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } }
  const remove = async (id: string) => { try { await deleteAlbum(id); setEditing(null) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } }

  // (the games came first: they would all read 還沒有 until the albums are in)
  if (!read) return <PageLoading note={<SlowNote again={loadAlbums} />} />
  // (not read: 還沒有相簿 would be a guess, and would have a recorder paste the same links again)
  if (failed && !albums.length) return <><PageHeader title="相簿" /><NoData again={loadAlbums} /></>
  return (
    <>
      <PageHeader title="相簿" description="每場比賽與活動的照片與影片連結。"
        actions={canEdit ? <Button variant="primary" size="sm" icon={<Plus />} onClick={() => { setPreset(undefined); setEditing('new') }}>新增相簿連結</Button> : undefined} />
      {!supported && <div role="status" className="rounded-[var(--radius-sm)] bg-surface-2 px-3 py-2.5 text-[13px] text-ink-2">{ALBUMS_SETUP_NOTE}</div>}
      {error && <div role="alert" className="rounded-[var(--radius-sm)] bg-[color-mix(in_srgb,var(--critical)_10%,var(--surface))] px-3 py-2.5 text-[13px] text-critical-text">{error}</div>}
      {editing === 'new' && <AlbumForm initial={null} presetGameId={preset} onSave={save} onCancel={() => { setEditing(null); setPreset(undefined) }} />}
      {groups.length === 0 && editing !== 'new' && (
        <Card><EmptyState icon={<Camera />} title="還沒有相簿" description={canEdit ? '請攝影師把照片放到 Google Drive 資料夾並開啟連結分享，再按右上角新增。' : '等紀錄員貼上相簿連結後就會出現在這裡。'} /></Card>
      )}
      {groups.length > 1 && (
        <div className="flex justify-end -mb-1">
          <Button variant="ghost" size="sm" className="tap-44" onClick={() => setOpen(Object.fromEntries(groups.map((g) => [g.key, !allOpen])))}>{allOpen ? '全部收合' : '全部展開'}</Button>
        </div>
      )}
      {groups.map((grp, i) => {
        const open = shown(grp.key, i, grp.albums)
        const videos = grp.albums.filter(isVideoLink).length
        const photos = grp.albums.length - videos
        const bodyId = `album-group-${i}`
        return (
          <Fragment key={grp.key}>
            {grp.year !== groups[i - 1]?.year && <h2 className="text-[13px] font-semibold text-muted tracking-[0.04em] mt-2 first:mt-0">{grp.year}</h2>}
            <section className="flex flex-col gap-3" aria-label={`${grp.year} ${grp.name}`}>
              <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen({ [grp.key]: !open })}
                className="tap-44 group flex w-full items-center gap-3 rounded-[var(--radius)] border border-border bg-surface px-4 py-3 text-left hover:bg-surface-2/60 active:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
                <ChevronDown aria-hidden className={cx('size-4 shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none', open ? '' : '-rotate-90')} />
                <span className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="text-[15px] font-semibold text-ink truncate">{grp.name}</span>
                  <span className="text-[12px] text-muted tnum flex flex-wrap gap-x-2.5">
                    {photos > 0 && <span>{photos} 本相簿</span>}
                    {videos > 0 && <span>{videos} 部影片</span>}
                    {grp.missing.length > 0 && <span>{grp.missing.length} 場還沒有</span>}
                  </span>
                </span>
                <span className="text-[12px] text-muted tnum whitespace-nowrap">{grp.first === grp.latest ? md(grp.latest) : `${md(grp.first)}–${md(grp.latest)}`}</span>
              </button>
              {open && (
                <ul id={bodyId} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {grp.albums.map((a) => {
                  const sc = scoreOf(a)
                  const isVideo = isVideoLink(a)
                  const title = albumTitle(a, base.games), date = albumDate(a, base.games)
                  // (a game's title starts with its date: not said twice)
                  const under = [!title.includes(slashDate(date)) && readerDate(date), a.photographer && `${a.photographer} 攝`].filter(Boolean).join('・')
                  if (editing && editing !== 'new' && editing.id === a.id) return <li key={a.id} className="md:col-span-2 xl:col-span-3"><AlbumForm initial={a} onSave={save} onCancel={() => setEditing(null)} onDelete={() => remove(a.id)} /></li>
                  return (
                    <li key={a.id}>
                      <Card className="h-full relative lift" bodyClassName="p-5 flex flex-col gap-3 h-full">
                        {/* The whole card opens the album; the buttons row sits above this layer. */}
                        <a href={a.url} target="_blank" rel="noreferrer" aria-label={`${isVideo ? '開啟影片' : '開啟相簿'}：${title}`} tabIndex={-1} className="absolute inset-0 z-[1] rounded-[inherit]" />
                        <div className="flex items-start gap-3">
                          <span className="size-10 rounded-[12px] bg-surface-2 text-ink-2 grid place-items-center shrink-0">{isVideo ? <Video className="size-5" /> : <Camera className="size-5" />}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[15px] font-semibold text-ink leading-5 truncate">{title}</div>
                            {/* the 影片 badge sits on the date line, so on a phone it does not cut off the game's title */}
                            {(isVideo || under) && <div className="text-[12px] text-muted mt-0.5 tnum flex items-center gap-1.5 flex-wrap">{isVideo && <Badge variant="accent">影片</Badge>}{under && <span>{under}</span>}</div>}
                          </div>
                          {sc && <Badge variant={sc.result === 'W' || sc.result === 'live' ? 'accent' : 'neutral'} className="tnum">{sc.result === 'live' ? `${liveText(a.gameId)} ${sc.text}` : sc.text}</Badge>}
                        </div>
                        {a.note && <p className="text-[13px] text-ink-2 leading-relaxed">{a.note}</p>}
                        <div className="relative z-[2] mt-auto flex items-center gap-2">
                          <Button variant="primary" size="sm" icon={<ExternalLink />} href={a.url} className={cx('flex-1')} title={a.url}>{isVideo ? '開啟影片' : '開啟相簿'}</Button>
                          {a.gameId && base.games.some((g) => g.id === a.gameId) && <Button variant="outline" size="sm" to={`/games/${encodeURIComponent(a.gameId)}`} title="看這場比賽的比分、摘要與逐球紀錄">比賽</Button>}
                          <span className="text-[11px] text-muted whitespace-nowrap">{albumProvider(a.url)}</span>
                          {canEdit && <Button variant="ghost" size="sm" aria-label="編輯" icon={<Pencil />} onClick={() => setEditing(a)} />}
                        </div>
                      </Card>
                    </li>
                  )
                })}
                {grp.missing.map((g) => (
                  <li key={`missing-${g.id}`}>
                    <button type="button" onClick={() => { setPreset(g.id); setEditing('new'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                      className="w-full h-full min-h-[120px] rounded-[var(--radius)] border border-dashed border-border-strong text-muted text-[13px] flex flex-col items-center justify-center gap-1 px-4 cursor-pointer hover:bg-surface-2/60 active:bg-surface-2">
                      <span className="text-ink-2 font-medium">{slashDate(g.date)} vs {g.opponent}</span>
                      <span>還沒有相簿，點這裡貼連結</span>
                    </button>
                  </li>
                ))}
                </ul>
              )}
            </section>
          </Fragment>
        )
      })}
    </>
  )
}
