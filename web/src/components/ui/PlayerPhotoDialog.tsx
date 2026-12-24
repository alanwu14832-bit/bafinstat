import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ImagePlus, Trash2, Wand2 } from 'lucide-react'
import { Sheet } from './Sheet'
import { Button } from './Button'
import { Tabs } from './Tabs'
import { CutoutRefine } from './CutoutRefine'
import { stageKind, type Slack } from './PlayerArt'
import { PlayerLead } from './PlayerLead'
import { canCutout, featherCut, removeBackground, whoOf, type CutoutProgress } from '../../lib/cutout'
import { loadPhoto } from '../../lib/storyImage'
import { cleanLook, photoFor, DEFAULT_LIT, DEFAULT_LOOK, encodePhoto, hasTransparency, LOOK_LIMITS, LOOK_VERSION, photoPath, type PhotoLit, type PhotoLook, type PhotoWho, type PlayerPhoto } from '../../data/playerPhotos'
import { battingLead, type PlayerLeadData } from '../../data/playerLead'
import { deletePlayerPhotoRow, fetchPlayerPhotos, removePlayerPhotoFiles, savePlayerPhotoRow, uploadPlayerPhoto } from '../../data/supabase'
import { refreshPlayerPhotos, usePlayerPhotos } from '../../hooks/usePlayerPhotos'
import { useMediaQuery } from '../../hooks/useMediaQuery'

type Photo = CanvasImageSource & { width: number; height: number }
/** A front photo picked here: the photo, the mask it was cut with (none for a picture that came already cut out), the cut-out. */
interface Front { photo: Photo; mask?: HTMLCanvasElement; cut: HTMLCanvasElement | Photo; url: string }

/** A picture from an address, readable by a canvas (the bucket answers anyone, so it can be cut again here). */
function loadRemote(src: string): Promise<HTMLImageElement> {
  return new Promise((done, fail) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => done(img)
    img.onerror = () => fail(new Error('讀不到這張照片'))
    img.src = src
  })
}
async function pngUrl(src: HTMLCanvasElement | Photo): Promise<string> {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  c.getContext('2d')?.drawImage(src, 0, 0)
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/png'))
  return blob ? URL.createObjectURL(blob) : ''
}

const progressText = (p: CutoutProgress): string => (p.stage === 'download'
  ? `下載去背工具 ${p.total ? Math.round((p.loaded / p.total) * 100) : Math.round(p.loaded / 1e6)}${p.total ? '%' : ' MB'}（約 55 MB，只有第一次要下載）`
  : p.stage === 'prepare' ? '準備去背工具…' : '正在去背，大約要 10～30 秒…')

/** 儲存 waits this long for the player to be found in a new background; then it goes without (a slow line fetching 55 MB, 2026-12-24). */
const WAIT = 60_000
const NOT_FOUND = '照片存好了，但還沒找到照片裡的球員，先照原樣顯示。要再找一次，重選這張背景照片。'

/** The two openings the preview shows, at their own size: a phone 390 px wide, the page of a 1440 px computer beside its sidebar. */
const SCREEN = { phone: { width: 390, '--page-x': '8px', '--card-x': '12px' }, desk: { width: 1192, '--page-x': '16px', '--card-x': '24px' } }

/** Laid out as wide as that screen, then drawn as small as the dialog needs: what stands where is the page's own. */
function AtSize({ on, label, children }: { on: keyof typeof SCREEN; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ k: number; h: number } | null>(null)
  const { width } = SCREEN[on]
  useLayoutEffect(() => {
    const b = box.current, p = page.current
    if (!b || !p || typeof ResizeObserver === 'undefined') return
    // (layout sizes: the dialog opens with a scale of its own)
    const read = () => { const k = Math.min(1, b.clientWidth / width), h = p.offsetHeight * k; if (h) setFit((f) => (f && f.k === k && f.h === h ? f : { k, h })) }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(b); ro.observe(p)
    return () => ro.disconnect()
  }, [width])
  return (
    <div ref={box} role="img" aria-label={label} className="overflow-hidden rounded-[var(--radius)] shadow-[var(--shadow-card)]" style={{ height: fit?.h }}>
      <div ref={page} className="origin-top-left" style={{ ...SCREEN[on], transform: fit ? `scale(${fit.k})` : undefined } as CSSProperties}>{children}</div>
    </div>
  )
}

/**
 * 球員卡照片 (管理者 only): a background photo and a front photo (cut out on this device, then 手動修邊 if needed), where
 * each sits, and the page's own opening as phones and computers will show it (`sub` and `lead`: what the page has in it). A
 * background with the player found in it and no front photo is shown with him lit: 位置 and 大小 move him, not the photo.
 * 儲存 uploads the pictures (WebP) to the public `player-photos` bucket and saves where they sit; files no longer used are removed.
 * It starts from what is saved: open it only after the list of photos was read (hooks/usePlayerPhotos `refreshPlayerPhotos`).
 * `onClose(note)`: something to say about what was saved.
 */
export function PlayerPhotoDialog({ open, onClose, player, number, sub, lead }: { open: boolean; onClose: (note?: string) => void; player: string; number?: string; sub?: string; lead?: PlayerLeadData }) {
  const photos = usePlayerPhotos()
  const savedRow = photos.rows.get(player)
  const saved = photos.photos.get(player)
  const wide = useMediaQuery('(min-width: 640px)')
  const [look, setLook] = useState<PhotoLook>(saved?.look ?? DEFAULT_LOOK)
  const [bg, setBg] = useState<{ photo: Photo; file: Blob; url: string } | null>(null)
  const [bgGone, setBgGone] = useState(false)
  const [front, setFront] = useState<Front | null>(null)
  const [slack, setSlack] = useState<Slack | null>(null)
  const [fgGone, setFgGone] = useState(false)
  const [cutting, setCutting] = useState<CutoutProgress | null>(null)
  // where he stands in a new background photo (look.who): worked out as soon as it is picked, waited for on 儲存
  const [finding, setFinding] = useState<CutoutProgress | null>(null)
  const found = useRef<{ photo: Photo; who: Promise<PhotoWho | undefined> } | null>(null)
  const [refining, setRefining] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<'desk' | 'phone'>('desk')
  const bgFile = useRef<HTMLInputElement>(null)
  const fgFile = useRef<HTMLInputElement>(null)
  const run = useRef(0)
  const softTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // object addresses made here go when they are replaced or the dialog closes
  useEffect(() => () => { if (bg) URL.revokeObjectURL(bg.url) }, [bg])
  useEffect(() => () => { if (front?.url) URL.revokeObjectURL(front.url) }, [front])
  useEffect(() => () => { run.current++; found.current = null }, [])
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])

  const bgUrl = bg?.url ?? (bgGone ? undefined : saved?.bg)
  const fgUrl = front?.url ?? (fgGone ? undefined : saved?.fg)
  // (the saved front photo known to show him at bat is drawn as the page draws it; a new one has no such note yet)
  const bat = front || fgGone ? undefined : saved?.bat
  const preview: PlayerPhoto = useMemo(() => ({ bg: bgUrl, fg: fgUrl, look, ...(bat && { bat }) }), [bgUrl, fgUrl, look, bat])
  const changed = !!bg || !!front || bgGone || fgGone || JSON.stringify(look) !== JSON.stringify(saved?.look ?? DEFAULT_LOOK)
  const phone = !wide || view === 'phone'

  const setBgLook = (p: Partial<PhotoLook['bg']>) => setLook((l) => ({ ...l, bg: { ...l.bg, ...p } }))
  const setFgLook = (p: Partial<PhotoLook['fg']>) => setLook((l) => ({ ...l, fg: { ...l.fg, ...p } }))
  // (him in the background he is in: nothing is stored until he is moved)
  const isLit = stageKind(preview) === 'lit', lit = look.lit ?? DEFAULT_LIT
  const setLit = (p: Partial<PhotoLit>) => setLook((l) => ({ ...l, lit: { ...(l.lit ?? DEFAULT_LIT), ...p } }))

  const pickBg = async (file?: File) => {
    if (!file) return
    setError(null)
    try { const photo = await loadPhoto(file); setBg({ photo, file, url: URL.createObjectURL(file) }); setBgGone(false); findWho(photo) } catch (e) { setError(e instanceof Error ? e.message : '這張照片讀不出來') }
  }

  /** Where the player stands in this photo (the pages light him and darken the rest). Not found, or a browser that cannot look: the
   *  photo is shown as it is. */
  const findWho = (photo: Photo) => {
    const mine = () => found.current?.photo === photo
    const look1 = async (): Promise<PhotoWho | undefined> => {
      if (!canCutout()) return undefined
      setFinding({ stage: 'prepare' })
      try { const c = await removeBackground(photo, (p) => { if (mine()) setFinding(p) }); return whoOf(c.mask) } catch { return undefined } finally { if (mine()) setFinding(null) }
    }
    setLook((l) => ({ ...l, who: undefined, lit: undefined }))
    const who = look1()
    found.current = { photo, who }
    void who.then((w) => { if (mine()) setLook((l) => ({ ...l, who: w })) })
  }

  /** The front photo from a picture: one already cut out is used as it is, anything else is cut out here. */
  const takeFront = async (photo: Photo) => {
    setError(null); setNote(null); setRefining(false)
    if (hasTransparency(photo)) { setFront({ photo, cut: photo, url: await pngUrl(photo) }); setFgGone(false); setNote('這張已經去背，直接使用。'); return }
    if (!canCutout()) { setFront({ photo, cut: photo, url: await pngUrl(photo) }); setFgGone(false); setNote('這個瀏覽器不能自動去背：請換一張已經去背的 PNG，或用電腦版 Chrome 再試。'); return }
    const me = ++run.current
    setCutting({ stage: 'prepare' })
    try {
      const c = await removeBackground(photo, (p) => { if (run.current === me) setCutting(p) })
      if (run.current !== me) return
      const cut = featherCut(photo, c.mask, look.fg.soft) ?? c.cut
      setFront({ photo, mask: c.mask, cut, url: await pngUrl(cut) }); setFgGone(false)
      setNote('去背完成。還有沒去乾淨或被去掉的地方，按「手動修邊」塗一下。')
    } catch (e) {
      if (run.current === me) setNote(`去背沒有成功：${e instanceof Error ? e.message : '不明原因'}。可以換一張主體清楚的照片再試。`)
    } finally { if (run.current === me) setCutting(null) }
  }
  const pickFg = async (file?: File) => {
    if (!file) return
    try { await takeFront(await loadPhoto(file)) } catch (e) { setError(e instanceof Error ? e.message : '這張照片讀不出來') }
  }
  /** 暈開: the halo round the player cut again from the kept mask (a moment after the slider stops). */
  const setSoft = (v: number) => {
    setFgLook({ soft: v })
    clearTimeout(softTimer.current)
    const f = front
    if (!f?.mask) return
    softTimer.current = setTimeout(() => {
      const cut = featherCut(f.photo, f.mask!, v)
      if (!cut) return
      void pngUrl(cut).then((url) => setFront((cur) => (cur && cur.photo === f.photo ? { ...cur, cut, url } : (URL.revokeObjectURL(url), cur))))
    }, 180)
  }
  useEffect(() => () => clearTimeout(softTimer.current), [])
  const frontFromBg = async () => {
    try { await takeFront(bg ? bg.photo : await loadRemote(saved!.bg!)) } catch (e) { setError(e instanceof Error ? e.message : '讀不到背景照片') }
  }

  const save = async () => {
    // (as it stands at the tap: another photo or the dialog going would take it away)
    const looking = bg ? found.current?.who : undefined, asked = Date.now()
    setBusy(true); setError(null)
    const uploaded: string[] = []
    try {
      let bgPath = bgGone ? null : savedRow?.bg ?? null
      let fgPath = fgGone ? null : savedRow?.fg ?? null
      if (bg) { const blob = await encodePhoto(bg.photo, 1920, 'image/jpeg', 0.82); const path = photoPath('bg', blob.type); await uploadPlayerPhoto(path, blob); uploaded.push(path); bgPath = path }
      if (front) { const blob = await encodePhoto(front.cut, 1400, 'image/png', 0.9); const path = photoPath('fg', blob.type); await uploadPlayerPhoto(path, blob); uploaded.push(path); fgPath = path }
      let late = false
      const who = looking && await Promise.race([looking, new Promise<undefined>((done) => setTimeout(() => { late = true; done(undefined) }, Math.max(0, WAIT - (Date.now() - asked))))])
      const row = { player, bg: bgPath, fg: fgPath, look: { ...look, who: !bgPath ? undefined : bg ? who : look.who, v: LOOK_VERSION } }
      try { await (bgPath || fgPath ? savePlayerPhotoRow(row) : deletePlayerPhotoRow(player)) } catch (e) {
        // no answer is not 「not saved」: see what the cloud has. Nobody can say: the new files stay, a row may name them
        const rows = await fetchPlayerPhotos().catch(() => undefined)
        if (!rows) { uploaded.length = 0; throw e }
        const now = rows.find((r) => r.player === player), same = (now?.bg ?? null) === bgPath && (now?.fg ?? null) === fgPath
        if (!same || (now && JSON.stringify(cleanLook(now.look)) !== JSON.stringify(cleanLook(JSON.parse(JSON.stringify(row.look)))))) { if (same) uploaded.length = 0; throw e }
      }
      // (the pages first: they go on showing the old files when the list cannot be read now)
      if (await refreshPlayerPhotos()) await removePlayerPhotoFiles([savedRow?.bg, savedRow?.fg].filter((p): p is string => !!p && p !== bgPath && p !== fgPath))
      if (here.current) onClose(late ? NOT_FOUND : undefined)
    } catch (e) {
      await removePlayerPhotoFiles(uploaded)
      setError(e instanceof Error ? e.message : '沒有存成功')
    } finally { setBusy(false) }
  }

  const cuttingText = !cutting ? '' : progressText(cutting)
  const L = LOOK_LIMITS
  // (a phone's window has the phone's preview alone: nothing to tell apart)
  const placeNote = !wide ? '' : phone ? '位置調的是手機版。' : '位置調的是電腦版，手機版另外調。'

  return (
    <Sheet open={open} onClose={() => onClose()} ariaLabel="球員卡照片" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-4xl max-h-[94vh]" confirmClose={() => !busy && (!changed || window.confirm('還沒儲存，確定要關掉嗎？'))}>
      <div className="p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="text-[16px] font-semibold text-ink">球員卡照片・{player}</div>
          {wide && <Tabs size="sm" aria-label="預覽" items={[{ value: 'desk', label: '電腦' }, { value: 'phone', label: '手機' }]} value={view} onChange={setView} />}
        </div>
        {photos.missing && <p className="text-[13px] text-critical-text" role="alert">要先在 Supabase 執行 supabase/migrations/2026-12-05_player_photos.sql 才能存照片。</p>}

        <div className={phone ? 'mx-auto w-full max-w-[360px]' : 'w-full'}>
          <AtSize key={phone ? 'phone' : 'desk'} on={phone ? 'phone' : 'desk'} label={phone ? '手機上的樣子' : '電腦上的樣子'}>
            <PlayerLead name={player} number={number} sub={sub} data={lead ?? battingLead(undefined)} photo={preview} wide={!phone} still onSlack={setSlack} />
          </AtSize>
        </div>

        {/* (while it is being saved nothing here changes what is on its way) */}
        <fieldset disabled={busy} className="contents"><div className="grid gap-5 sm:grid-cols-2">
          <section className="flex flex-col gap-2.5" aria-label="背景照片">
            <h3 className="text-[13px] font-semibold text-ink">背景照片</h3>
            <input ref={bgFile} type="file" accept="image/*" className="sr-only" aria-label="選背景照片" onChange={(e) => { void pickBg(e.target.files?.[0]); e.target.value = '' }} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" icon={<ImagePlus />} onClick={() => bgFile.current?.click()}>{bgUrl ? '換一張' : '選照片'}</Button>
              {bgUrl && <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => { found.current = null; setFinding(null); setBg(null); setBgGone(true) }}>拿掉</Button>}
            </div>
            {finding && <p className="text-[11.5px] text-muted" role="status">正在找照片裡的球員{finding.stage === 'download' ? `：${progressText(finding)}` : '…'}</p>}
            {bgUrl && isLit && <>
              {phone
                ? <Range label="位置" value={lit.px} min={L.litPx[0]} max={L.litPx[1]} step={1} onChange={(v) => setLit({ px: v })} />
                : <Range label="位置" value={lit.x} min={L.litX[0]} max={L.litX[1]} step={1} onChange={(v) => setLit({ x: v })} />}
              <Range label="大小" value={lit.size} min={L.litSize[0]} max={L.litSize[1]} step={0.01} onChange={(v) => setLit({ size: v })} />
              {placeNote && <p className="text-[11.5px] text-muted">{placeNote}</p>}
            </>}
            {bgUrl && !isLit && <>
              <Range label="左右" value={look.bg.x} min={L.bgX[0]} max={L.bgX[1]} step={1} onChange={(v) => setBgLook({ x: v })} />
              {slack && !slack.x && <p className="-mt-1.5 pl-10 text-[11.5px] text-muted">左右已經填滿，先放大才能移動</p>}
              <Range label="上下" value={look.bg.y} min={L.bgY[0]} max={L.bgY[1]} step={1} onChange={(v) => setBgLook({ y: v })} />
              {slack && !slack.y && <p className="-mt-1.5 pl-10 text-[11.5px] text-muted">上下已經填滿，先放大才能移動</p>}
              <Range label="放大" value={look.bg.zoom} min={L.zoom[0]} max={L.zoom[1]} step={0.01} onChange={(v) => setBgLook({ zoom: v })} />
              <Range label="變暗" value={look.bg.dim} min={L.dim[0]} max={L.dim[1]} step={0.01} onChange={(v) => setBgLook({ dim: v })} />
            </>}
          </section>

          <section className="flex flex-col gap-2.5" aria-label="前景照片">
            <h3 className="text-[13px] font-semibold text-ink">前景照片（球員和他周圍一點）</h3>
            <input ref={fgFile} type="file" accept="image/*" className="sr-only" aria-label="選前景照片" onChange={(e) => { void pickFg(e.target.files?.[0]); e.target.value = '' }} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" icon={<ImagePlus />} disabled={!!cutting} onClick={() => fgFile.current?.click()}>{fgUrl ? '換一張' : '選照片'}</Button>
              {bgUrl && !cutting && <Button size="sm" variant="ghost" icon={<Wand2 />} onClick={() => void frontFromBg()}>用背景照片去背</Button>}
              {front?.mask && !refining && !cutting && <Button size="sm" variant="ghost" onClick={() => setRefining(true)}>手動修邊</Button>}
              {fgUrl && !cutting && <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => { setFront(null); setFgGone(true); setNote(null); setRefining(false) }}>拿掉</Button>}
            </div>
            {refining && front?.mask && (
              <CutoutRefine photo={front.photo} mask={front.mask} onCancel={() => setRefining(false)}
                onDone={async (m) => {
                  const cut = featherCut(front.photo, m, look.fg.soft)
                  setRefining(false)
                  if (!cut) { setNote('整張都擦掉了：按「取消」或用「補回」塗回來。'); return }
                  setFront({ ...front, mask: m, cut, url: await pngUrl(cut) }); setNote('修邊完成。')
                }} />
            )}
            {(cutting || note) && <p className="text-[11.5px] text-muted" role="status">{cuttingText || note}</p>}
            {fgUrl && <>
              {/* the phone keeps a position of its own (it is narrow, and the words have its left): the slider moves the one previewed */}
              {phone
                ? <Range label="位置" value={look.fg.px} min={L.fgPx[0]} max={L.fgPx[1]} step={1} onChange={(v) => setFgLook({ px: v })} />
                : <Range label="位置" value={look.fg.x} min={L.fgX[0]} max={L.fgX[1]} step={1} onChange={(v) => setFgLook({ x: v })} />}
              <Range label="大小" value={look.fg.size} min={L.size[0]} max={L.size[1]} step={0.01} onChange={(v) => setFgLook({ size: v })} />
              <Range label="明亮" value={look.fg.bright} min={L.bright[0]} max={L.bright[1]} step={0.01} onChange={(v) => setFgLook({ bright: v })} />
              {front?.mask && <Range label="暈開" value={look.fg.soft} min={L.soft[0]} max={L.soft[1]} step={0.01} onChange={setSoft} />}
            </>}
            <p className="text-[11.5px] text-muted">去背在這台裝置上算；按儲存才會上傳。{fgUrl && placeNote}{photoFor(preview, 'pitching') !== preview && '這張是他打擊的樣子：投球頁改放背景照片裡的他。'}</p>
          </section>
        </div></fieldset>

        {error && <p className="text-[13px] text-critical-text" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => onClose()} disabled={busy}>取消</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || !!cutting || !changed || photos.missing}>{busy ? '儲存中…' : '儲存'}</Button>
        </div>
      </div>
    </Sheet>
  )
}

function Range({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-[12px] text-muted">
      <span className="w-8 shrink-0">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 min-w-0 accent-[var(--accent)]" />
    </label>
  )
}
