import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Trash2, X } from 'lucide-react'
import { isValidAlbumUrl, isVideoLink, isVideoUrl, VIDEO_TITLE, type AlbumLink } from '../../data/albums'
import { localDate } from '../../lib/dates'
import { cx } from '../../lib/format'
import { useDataStore } from '../../store/data'
import { Button } from './Button'
import { Card } from './Card'
import { useInfoNote } from './InfoNote'
import { Field, Input } from './Input'
import { Select } from './Select'

const BAD_URL = '請貼完整的連結（以 https:// 開頭）'
/** a field's name at the size of the page's notes */
const FIELD = '[&>span:first-child]:text-[14px]'

/**
 * One link of the 相簿 page, new or changed: which game (or none), a photo album or the game's video, the address, who took them, a note.
 * `inCard`: a new one, in a card of its own over the list; else it opens in its row.
 */
export function AlbumForm({ initial, gameId, inCard, onSave, onCancel, onDelete }: { initial: AlbumLink | null; /** a new one for this game */ gameId?: string; inCard?: boolean; onSave: (a: AlbumLink) => Promise<void>; onCancel: () => void; onDelete?: () => Promise<void> }) {
  const base = useDataStore((s) => s.base)
  const games = useMemo(() => [...base.games].sort((a, b) => (a.date < b.date ? 1 : -1)), [base.games])
  const [target, setTarget] = useState<string>(initial?.gameId ?? gameId ?? (initial?.title ? 'custom' : games[0]?.id ?? 'custom'))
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
    if (!isValidAlbumUrl(url)) { setError(BAD_URL); return }
    if (target === 'custom' && !title.trim()) { setError('請填相簿名稱'); return }
    setBusy(true)
    const now = new Date().toISOString()
    try {
      await onSave({ id: initial?.id ?? crypto.randomUUID(), gameId: target === 'custom' ? undefined : target, title: target === 'custom' ? title.trim() : video ? VIDEO_TITLE : undefined, date: target === 'custom' ? date : undefined, url: url.trim(), photographer: photographer.trim() || undefined, note: note.trim() || undefined, createdBy: initial?.createdBy, createdAt: initial ? initial.createdAt ?? initial.updatedAt : now, updatedAt: now })
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!onDelete || !window.confirm(video ? '移除這個影片連結？（影片本身不會被刪）' : '移除這個相簿連結？（照片本身不會被刪）')) return
    setError(null); setBusy(true)
    try { await onDelete() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const heading = `${initial ? '編輯' : '新增'}${video ? '影片' : '相簿'}連結`
  const how = video ? '整場比賽的影片：上傳到 YouTube（不公開）或 Google Drive（知道連結的使用者：檢視者），把連結貼在這裡' : '攝影師把照片放在自己的 Google Drive 或 Google 相簿，設成「知道連結的人可檢視」，把連結貼在這裡'
  const bad = !!url.trim() && !isValidAlbumUrl(url)
  const body = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="這是哪一場" className={FIELD}><Select value={target} onChange={(e) => setTarget(e.target.value)} className="w-full" options={[...games.map((g) => ({ value: g.id, label: `${g.date} vs ${g.opponent}${g.status === 'scheduled' ? '（預定）' : ''}` })), { value: 'custom', label: '不是比賽（春訓、迎新、聚餐…）' }]} /></Field>
        {target === 'custom' ? (<>
          <Field label="相簿名稱" className={FIELD}><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如 2026 春訓" /></Field>
          <Field label="日期" className={FIELD}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="tnum" /></Field>
        </>) : <Field label="類型" className={FIELD}><Select value={kind} onChange={(e) => setKind(e.target.value === 'video' ? 'video' : 'photo')} className="w-full" options={[{ value: 'photo', label: '照片相簿' }, { value: 'video', label: '比賽影片' }]} /></Field>}
        <Field label={video ? '影片連結' : '相簿連結'} className={cx(FIELD, 'sm:col-span-2')} hint={bad ? <span className="text-[14px] text-critical-text">{BAD_URL}</span> : undefined}><Input value={url} onChange={(e) => changeUrl(e.target.value)} placeholder={video ? 'https://youtu.be/…' : 'https://drive.google.com/drive/folders/…'} inputMode="url" aria-invalid={bad} /></Field>
        <Field label="攝影師（選填）" className={FIELD}><Input value={photographer} onChange={(e) => setPhotographer(e.target.value)} placeholder="誰拍的" /></Field>
        <Field label={video ? '說明（選填）' : '備註（選填）'} className={FIELD}><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={video ? '例如 上半場、本壘後方' : '例如 只有上半場、原檔另外索取'} /></Field>
      </div>
      {error && <p role="alert" className="mt-3 text-[14px] text-critical-text">{error}</p>}
      <div className="mt-4 flex items-center gap-2">
        <Button variant="primary" onClick={() => void submit()} disabled={busy}>{busy ? '儲存中…' : '儲存'}</Button>
        <Button variant="ghost" onClick={onCancel} icon={<X />}>取消</Button>
        {onDelete && <Button variant="ghost" className="ml-auto text-critical-text!" icon={<Trash2 />} onClick={() => void remove()} disabled={busy}>移除</Button>}
      </div>
    </>
  )
  return inCard ? <Card still title={heading} subtitle={how}>{body}</Card> : <InRow heading={heading} how={how}>{body}</InRow>
}

/** In its row: named, and where the keyboard (and a screen reader) goes when it opens. */
function InRow({ heading, how, children }: { heading: string; how: string; children: ReactNode }) {
  const id = useId(), box = useRef<HTMLDivElement>(null), info = useInfoNote(how, { what: heading })
  useEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView?.({ block: 'nearest' }) }, [])
  return (
    <div ref={box} role="group" aria-labelledby={id} tabIndex={-1} className="mt-3 pt-4 pb-3 border-t border-border outline-none scroll-mt-20 scroll-mb-24">
      <div className="flex items-center gap-1.5"><h3 id={id} className="m-0 font-display text-[20px] font-bold leading-[1.3]">{heading}</h3>{info.button}</div>
      {info.panel}
      <div className="mt-3">{children}</div>
    </div>
  )
}
