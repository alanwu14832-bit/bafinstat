import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import {
  ChevronDown, ChevronsDown, ChevronsUp, ChevronUp, ClipboardCopy, Crosshair, Download, FileArchive, FlipHorizontal2, ImagePlus, Redo2, RotateCcw, RotateCw, Share2, Trash2, Undo2, Wand2,
} from 'lucide-react'
import { Sheet } from './Sheet'
import { Button } from './Button'
import { Select } from './Select'
import { Tabs } from './Tabs'
import { useStats } from '../../hooks/useStats'
import { useAccess } from '../../hooks/useAccess'
import { TEAM, teamAsset } from '../../config/team'
import { TEAM_NAME } from '../../data/seed'
import { opponentLabel } from '../../data/intrasquad'
import { applyPicks, milestones, PICK_MAX, STORY_KIND_LABEL, storyCard, storyFileName, storyGames, storyPlayers, teamCard, type StoryKind, type StorySource } from '../../data/storyCard'
import {
  canCopyImage, canShareFile, canvasBlob, copyImage, DATA_LAYOUTS, DEFAULT_TITLE, DEFAULT_VIEW, defaultFg, defaultGround, defaultStyle, downloadBlob, drawStory, extraId, extraTarget,
  FG_COUNT, FG_SCALE_MAX, FG_SCALE_MIN, cardFace, cardFontIds, cardHan, fgIndex, fgTarget, GROUND_LABEL, hitTest, LAYERS, moveLayer, readOrder, defaultOrder, isTemplate,
  layersFor, LAYOUT_LABEL, layoutLook, loadImage, loadPhoto, palettes, panView, photoFrame, postersOn, readStyle, SAFE_BOTTOM, SAFE_TOP, SCALE_MAX, SCALE_MIN, shareBlob,
  SIZE_LABEL, sizeFrame, SIZES, STORY_H, STORY_W, TEMPLATE_LAYOUTS, TEXTURE_LABEL, TITLE_MAX, viewSize,
  type FgStyle, type GroundKind, type ImageFormat, type LayerKey, type PhotoView, type StoryBoxes, type StoryLayout, type StoryStyle, type StoryTarget,
  type TextStyle, type Texture,
} from '../../lib/storyImage'
import { EXTRA_SCALE_MAX, EXTRA_SCALE_MIN, EXTRAS_MAX, newGraphic, newId, newSticker, newText, type Extra, type GraphicName, type StickerName } from '../../lib/storyExtras'
import { zipFiles } from '../../lib/zip'
import { checkpoint, LOOKS_MAX, lookCode, readLookCode, readLooks, redo, snapBox, startHistory, undo, type History, type SavedLook } from '../../lib/storyKit'
import { loadCardFonts, loadStoryFonts } from '../../lib/storyFonts'
import { FontPicker } from './story/FontPicker'
import { fontById } from '../../lib/fontCatalog'
import { graphicSize, graphicsFor } from '../../lib/storyGraphics'
import { cx } from '../../lib/format'
import { canCutout, cutWith, removeBackground, type CutoutProgress } from '../../lib/cutout'
import { CutoutRefine } from './CutoutRefine'
import { Check, Chip, ColorField, Field, Group, IconBtn, Range, Swatches } from './story/controls'
import { AdjustControls } from './story/AdjustControls'
import { ExtrasPanel, extraLabel, type GraphicOption } from './story/ExtrasPanel'
import { LooksPanel } from './story/LooksPanel'
import { StickerPanel } from './story/StickerPanel'
import { useDockedPreview } from './story/useDockedPreview'

const KINDS: StoryKind[] = ['game-bat', 'game-pit', 'season-bat', 'season-pit', 'milestone', 'team']
const HEADLINE_MAX = 44
/** the reader's look for the card, kept on this device (never the photos) */
const STYLE_KEY = 'bafin.story.style.v1'
const STAT_MAX = 40
/** the numbers the reader put on each kind of card (keys in the order picked), kept on this device */
const PICKS_KEY = 'bafin.story.picks.v1'
/** 我的範本 and the file type, kept on this device */
const LOOKS_KEY = 'bafin.story.looks.v1'
const FORMAT_KEY = 'bafin.story.format.v1'
type Picks = Partial<Record<StoryKind, string[]>>
function loadPicks(): Picks {
  try {
    const raw = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}') as unknown
    const out: Picks = {}
    if (raw && typeof raw === 'object') for (const k of KINDS) { const v = (raw as Record<string, unknown>)[k]; if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string').slice(0, PICK_MAX) }
    return out
  } catch { return {} }
}
const loadLooks = (): Array<SavedLook<StoryStyle>> => { try { return readLooks(JSON.parse(localStorage.getItem(LOOKS_KEY) ?? '[]'), readStyle) } catch { return [] } }
const loadFormat = (): ImageFormat => { try { return localStorage.getItem(FORMAT_KEY) === 'jpg' ? 'jpg' : 'png' } catch { return 'png' } }
type Photo = Awaited<ReturnType<typeof loadPhoto>>
/** a front-photo slot: the picked photo, its cut-out (自動去背) with the mask it was cut by, and whether the cut-out is used */
type Front = { photo: Photo; cut: HTMLCanvasElement | null; mask: HTMLCanvasElement | null; useCut: boolean }
type Panel = 'content' | 'layout' | 'photo' | 'text' | 'extras' | 'layers' | 'looks' | 'sticker'
const PANELS: Array<{ value: Panel; label: string }> = [
  { value: 'content', label: '內容' }, { value: 'layout', label: '版面' }, { value: 'photo', label: '照片' }, { value: 'text', label: '文字' },
  { value: 'extras', label: '加字貼紙' }, { value: 'layers', label: '圖層' }, { value: 'looks', label: '範本' }, { value: 'sticker', label: 'IG 貼紙' },
]
const EMPTY: Array<Front | null> = Array.from({ length: FG_COUNT }, () => null)
/** what 復原／重做 steps through: the look and where the background photo sits */
type Snap = { style: StoryStyle; view: PhotoView }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const turn = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180
const PREVIEW_W: Record<StoryStyle['size'], string> = { story: 'w-[230px] sm:w-[320px]', post: 'w-[260px] sm:w-[360px]', square: 'w-[280px] sm:w-[380px]' }
const FILE_SUFFIX: Record<StoryStyle['size'], string> = { story: '', post: '_貼文', square: '_方形' }

function loadStyle(): StoryStyle {
  try { const raw = localStorage.getItem(STYLE_KEY); return raw ? readStyle(JSON.parse(raw)) : defaultStyle() } catch { return defaultStyle() }
}

export interface StoryDialogProps {
  open: boolean
  onClose: () => void
  /** 球員頁: this player, any of his games. */
  player?: string
  /** 比賽頁: this game, any of our players in it. */
  gameId?: string
}

/**
 * 限時動態: pick a card (單場打擊／單場投球／本季), then lay it out like a small design desk — a layout and a size (限動 9:16,
 * 貼文 4:5, 正方形 1:1), a background photo and up to three front photos (調色, 旋轉, 翻轉), every block of text sized,
 * coloured and moved, the reader's own 文字方塊 and 貼紙, the colours, 圖層, 我的範本 — with 復原／重做, snapping to the
 * middle and margins, pinch and turn with two fingers, the arrow keys — and share, download (PNG / JPG) or copy the image.
 * Nothing is uploaded: the photos are only drawn here.
 */
export function StoryDialog({ open, onClose, player, gameId }: StoryDialogProps) {
  const s = useStats()
  const { level } = useAccess()
  const src: StorySource = useMemo(() => ({ team: TEAM_NAME, site: TEAM.siteUrl, full: s.full, counted: s.dataset, params: s.params, season: level >= 1 }), [s.full, s.dataset, s.params, level])
  const players = useMemo(() => (gameId ? storyPlayers(s.full, gameId) : player ? [player] : []), [s.full, gameId, player])
  const [pickedName, setName] = useState('')
  const name = players.includes(pickedName) ? pickedName : players[0] ?? ''
  const games = useMemo(() => { const g = storyGames(s.full, name); return gameId ? { bat: g.bat.filter((x) => x.id === gameId), pit: g.pit.filter((x) => x.id === gameId) } : g }, [s.full, name, gameId])
  // 里程碑 this player reached (in this game, on a game page) and the 全隊總結 of the game
  const msList = useMemo(() => (open && name ? milestones(src, name).filter((m) => !gameId || m.gameId === gameId) : []), [open, src, name, gameId])
  const teamOk = useMemo(() => !!gameId && !!teamCard(src, gameId), [src, gameId])
  const kinds = useMemo(() => KINDS.filter((k) => (k === 'game-bat' ? games.bat.length > 0 : k === 'game-pit' ? games.pit.length > 0 : k === 'milestone' ? msList.length > 0 : k === 'team' ? teamOk : !!storyCard(src, k, name))), [games, src, name, msList, teamOk])
  const [pickedKind, setKind] = useState<StoryKind>('game-bat')
  const kind = kinds.includes(pickedKind) ? pickedKind : kinds[0]
  const list = kind === 'game-bat' ? games.bat : kind === 'game-pit' ? games.pit : []
  const [pickedGame, setGame] = useState('')
  const [pickedMs, setMs] = useState('')
  const msKey = msList.some((m) => m.key === pickedMs) ? pickedMs : msList[0]?.key
  const gid = kind === 'milestone' ? msKey : kind === 'team' ? gameId : list.some((g) => g.id === pickedGame) ? pickedGame : list[0]?.id
  /** the day the card is about (the file name carries it) */
  const cardDate = kind === 'milestone' ? msList.find((m) => m.key === msKey)?.date : kind === 'team' ? s.full.games.find((g) => g.id === gameId)?.date : list.find((g) => g.id === gid)?.date
  const base = useMemo(() => (kind && name ? storyCard(src, kind, name, gid) : null), [src, kind, name, gid])
  // the reader's own wording belongs to one card: another player, game or kind starts from the site's sentence again
  const id = `${kind}|${name}|${gid ?? ''}`
  const [custom, setCustom] = useState<{ id: string; text: string } | null>(null)
  const headline = custom?.id === id ? custom.text : base?.headline ?? ''
  // the numbers on the card: the reader's picks for this kind of card, else the site's
  const [picks, setPicks] = useState<Picks>(loadPicks)
  useEffect(() => { try { localStorage.setItem(PICKS_KEY, JSON.stringify(picks)) } catch { /* private mode: kept while the dialog is open */ } }, [picks])
  const picked = useMemo(() => (base && kind ? applyPicks(base, picks[kind]) : base), [base, kind, picks])
  const [customLine, setCustomLine] = useState<{ id: string; text: string } | null>(null)
  const line = customLine?.id === id ? customLine.text : picked?.statLine ?? ''
  const card = useMemo(() => (picked ? { ...picked, headline, statLine: line } : null), [picked, headline, line])
  const togglePick = (key: string) => {
    if (!kind || !picked) return
    const now = picked.picks
    const next = now.includes(key) ? now.filter((k) => k !== key) : now.length < PICK_MAX ? [...now, key] : now
    if (!next.length || next === now) return
    setPicks((p) => ({ ...p, [kind]: next }))
    setCustomLine(null)
  }
  const ownPicks = !!(kind && picks[kind] && base && picked && picked.picks.join() !== base.picks.join())

  const [style, setStyle] = useState<StoryStyle>(loadStyle)
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [view, setView] = useState<PhotoView>(DEFAULT_VIEW)
  // the front photos by slot (up to three: 連續動作), the slot being edited, and the 自動去背 run in progress
  const [fronts, setFronts] = useState<Array<Front | null>>(EMPTY)
  const [slot, setSlot] = useState(0)
  const [cutting, setCutting] = useState<{ slot: number; p: CutoutProgress } | null>(null)
  const [cutNote, setCutNote] = useState<{ slot: number; text: string } | null>(null)
  const cutRun = useRef(0)
  // 手動修邊 open for the slot being edited
  const [refining, setRefining] = useState(false)
  const [mark, setMark] = useState<HTMLImageElement | null>(null)
  const [panel, setPanel] = useState<Panel>('content')
  const [selected, setSelected] = useState<StoryTarget | null>(null)
  const [layer, setLayer] = useState<LayerKey>('headline')
  const [fonts, setFonts] = useState(0)
  const [present, setPresent] = useState<StoryTarget[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [format, setFormatState] = useState<ImageFormat>(loadFormat)
  const [looks, setLooksState] = useState<Array<SavedLook<StoryStyle>>>(loadLooks)
  const [snap, setSnap] = useState<{ x: number | null; y: number | null } | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  // (the canvas mounts after the sheet opens: listeners that need it wait for this)
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null)
  const canvasRef = useCallback((el: HTMLCanvasElement | null) => { canvas.current = el; setCanvasEl(el) }, [])
  const dock = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  const bgFile = useRef<HTMLInputElement>(null)
  const fgFile = useRef<HTMLInputElement>(null)
  const boxes = useRef<StoryBoxes>({})
  /** one finger: what it holds, where it started (client px), the value it started from and the box it moves */
  const drag = useRef<{ target: StoryTarget | 'bg'; x0: number; y0: number; lx: number; ly: number; a: number; b: number; box?: { x: number; y: number; w: number; h: number } } | null>(null)
  /** the fingers on the card, and a two-finger pinch / turn in progress */
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ target: StoryTarget | 'bg'; d0: number; a0: number; scale: number; rot: number } | null>(null)
  const shareable = useMemo(() => canShareFile(), [])
  const copyable = useMemo(() => canCopyImage(), [])
  const fr = sizeFrame(style.size)
  useDockedPreview(dock, canvasEl, open, `${style.size}|${panel}`, foot)
  const frame = photoFrame(style.layout, style.size)
  const template = isTemplate(style.layout)
  const extraTargets = useMemo(() => style.extras.map(extraTarget), [style.extras])
  const order = useMemo(() => readOrder(style.order, extraTargets), [style.order, extraTargets])

  const setFormat = (f: ImageFormat) => { setFormatState(f); try { localStorage.setItem(FORMAT_KEY, f) } catch { /* only for this visit */ } }
  const setLooks = (next: Array<SavedLook<StoryStyle>>) => { setLooksState(next); try { localStorage.setItem(LOOKS_KEY, JSON.stringify(next)) } catch { setNote('這台裝置沒辦法存範本（可能是無痕模式）。') } }

  useEffect(() => { try { localStorage.setItem(STYLE_KEY, JSON.stringify(style)) } catch { /* private mode: the look is only kept while the dialog is open */ } }, [style])
  useEffect(() => {
    if (!open) return
    let live = true
    loadImage(teamAsset(TEAM.mark)).then((img) => { if (live) setMark(img) }).catch(() => undefined)
    // the typefaces may not have been used on this page yet: draw again once they are there
    const fs = (document as Document & { fonts?: FontFaceSet }).fonts
    if (fs?.load) Promise.all([fs.load('800 136px "Barlow Semi Condensed"'), fs.load('700 44px "Barlow Semi Condensed"'), fs.load('700 60px "Noto Serif TC"')]).then(() => { if (live) setFonts((n) => n + 1) }).catch(() => undefined)
    return () => { live = false }
  }, [open])
  // the other faces (the poster templates', 明體, 窄體) and the name's characters in them
  useEffect(() => {
    if (!open || !name) return
    let live = true
    void loadStoryFonts(name).then(() => { if (live) setFonts((n) => n + 1) })
    return () => { live = false }
  }, [open, name])
  // the card's two faces, for the characters it shows (and the text boxes'): drawn again once they are there
  const faceIds = cardFontIds(style)
  const faceText = useMemo(() => (card ? cardHan(style, card) + style.extras.map((x) => (x.kind === 'text' ? x.text : '')).join('') : ''), [card, style])
  useEffect(() => {
    if (!open) return
    let live = true
    void loadCardFonts(faceIds, faceText).then(() => { if (live) setFonts((n) => n + 1) })
    return () => { live = false }
  }, [open, faceIds.latin, faceIds.cjk, faceText]) // eslint-disable-line react-hooks/exhaustive-deps
  const fgPhotos = useMemo(() => fronts.map((f) => (f ? (f.cut && f.useCut ? f.cut : f.photo) : null)), [fronts])
  const drawOpts = useMemo(() => ({ photo, view, fgs: fgPhotos, mark, style }), [photo, view, fgPhotos, mark, style])
  useEffect(() => {
    if (!open || !card || !canvas.current) return
    boxes.current = drawStory(canvas.current, card, { ...drawOpts, guides: true, selected, snap: snap ?? undefined }) ?? {}
    // what is on the card now (the 圖層 list shows these)
    const on = (Object.keys(boxes.current) as StoryTarget[]).sort().join(',')
    setPresent((was) => (was.join(',') === on ? was : (on ? on.split(',') as StoryTarget[] : [])))
  }, [open, card, drawOpts, selected, fonts, snap, canvasEl])

  // ---- 復原／重做: the look and the background's place, remembered once a change settles (a drag counts once)
  const hist = useRef<History<Snap>>(startHistory({ style, view }))
  const [, setHistTick] = useState(0)
  const live = useRef<Snap>({ style, view })
  live.current = { style, view }
  const remember = useCallback(() => {
    const h = checkpoint(hist.current, live.current)
    if (h !== hist.current) { hist.current = h; setHistTick((n) => n + 1) }
  }, [])
  useEffect(() => {
    if (drag.current || pinch.current) return
    const t = setTimeout(remember, 450)
    return () => clearTimeout(t)
  }, [style, view, remember])
  const step = (h: History<Snap>) => { hist.current = h; setStyle(h.cur.style); setView(h.cur.view); setHistTick((n) => n + 1) }
  const doUndo = () => step(undo(hist.current, live.current))
  const doRedo = () => step(redo(hist.current))
  const canUndo = hist.current.past.length > 0 || JSON.stringify(hist.current.cur) !== JSON.stringify(live.current)
  const canRedo = hist.current.future.length > 0
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (!(e.metaKey || e.ctrlKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); step(undo(hist.current, live.current)) }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); step(redo(hist.current)) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])

  const setText = (key: LayerKey, patch: Partial<TextStyle>) => setStyle((st) => ({ ...st, text: { ...st.text, [key]: { ...st.text[key], ...patch } } }))
  const setFgStyle = (i: number, patch: Partial<FgStyle>) => setStyle((st) => ({ ...st, fgs: st.fgs.map((f, k) => (k === i ? { ...f, ...patch } : f)) }))
  const setFront = (i: number, f: Front | null) => setFronts((all) => all.map((x, k) => (k === i ? f : x)))
  const setExtra = (xid: string, patch: Partial<Extra>) => setStyle((st) => ({ ...st, extras: st.extras.map((e) => (e.id === xid ? ({ ...e, ...patch } as Extra) : e)) }))
  /** a layout brings its own treatment of the photo and puts the front photos where it wants them */
  const chooseLayout = (l: StoryLayout) => setStyle((st) => ({ ...st, layout: l, ...layoutLook(l), fonts: { latin: '', cjk: '' }, fgs: st.fgs.map((f, i) => ({ ...f, ...defaultFg(l, i), frame: f.frame, shadow: f.shadow, adj: f.adj, opacity: f.opacity })) }))
  const pick = async (which: 'bg' | number, f?: File) => {
    if (!f) return
    setNote('')
    try {
      const p = await loadPhoto(f)
      if (which === 'bg') { setPhoto(p); setView(DEFAULT_VIEW); if (style.layout === 'plain') chooseLayout('full') }
      else { cutRun.current++; setCutting(null); setCutNote(null); setRefining(false); setFront(which, { photo: p, cut: null, mask: null, useCut: true }); setSlot(which); setSelected(fgTarget(which)) }
    } catch { setNote('這張照片讀不出來，換一張試試（建議 JPG 或 PNG）。') }
  }

  // ---- 加字與貼紙
  const centre = () => ({ x: STORY_W / 2, y: fr.view.y + fr.view.h / 2 })
  /** where the next added thing lands: open spots round the card in turn (inside what the size shows), not all on one */
  const SPOTS: Array<[number, number]> = [[0.5, 0.5], [0.74, 0.3], [0.26, 0.3], [0.74, 0.72], [0.26, 0.72], [0.5, 0.86], [0.5, 0.16]]
  const nextAt = () => {
    const [fx, fy] = SPOTS[style.extras.length % SPOTS.length], round = Math.floor(style.extras.length / SPOTS.length)
    return { x: fr.view.x + fr.view.w * fx + round * 30, y: fr.view.y + fr.view.h * fy + round * 30 }
  }
  const addExtra = (e: Extra) => {
    if (style.extras.length >= EXTRAS_MAX) return
    setStyle((st) => ({ ...st, extras: [...st.extras, e] }))
    setSelected(extraTarget(e)); setPanel('extras')
  }
  const removeExtra = (xid: string) => {
    setStyle((st) => ({ ...st, extras: st.extras.filter((e) => e.id !== xid), order: st.order.filter((o) => o !== `x:${xid}`) }))
    setSelected((s0) => (s0 === `x:${xid}` ? null : s0))
  }
  const duplicateExtra = (xid: string) => {
    const e = style.extras.find((x) => x.id === xid)
    if (e) addExtra({ ...e, id: newId(), x: e.x + 40, y: e.y + 40 })
  }
  const stickers: StickerName[] = [...(mark ? ['logo' as const] : []), ...(card?.result ? ['score' as const] : []), 'date']
  const graphics: GraphicOption[] = useMemo(() => graphicsFor(card), [card])

  // ---- the preview is the desk: tap to pick, drag to move (snapping to the middle and margins), two fingers to size and
  // turn, ctrl + scroll (a trackpad pinch) to size; dragging the empty card moves the background photo
  const toCard = (clientX: number, clientY: number) => {
    const r = canvas.current?.getBoundingClientRect()
    const m = r && r.width ? fr.out.w / r.width / fr.k : 1
    return { x: fr.view.x + (clientX - (r?.left ?? 0)) * m, y: fr.view.y + (clientY - (r?.top ?? 0)) * m, m }
  }
  /** the size and turn a target starts a pinch from */
  const startOf = (t: StoryTarget | 'bg'): { scale: number; rot: number } => {
    if (t === 'bg') return { scale: view.zoom, rot: 0 }
    const fi = fgIndex(t), xi = extraId(t)
    if (fi >= 0) return { scale: style.fgs[fi].scale, rot: style.fgs[fi].rot }
    if (xi) { const e = style.extras.find((x) => x.id === xi); return { scale: e?.scale ?? 1, rot: e?.rot ?? 0 } }
    return { scale: style.text[t as LayerKey].scale, rot: 0 }
  }
  /** sizes (× k from where it started) and turns (+ deg) a target */
  const resize = (t: StoryTarget | 'bg', from: { scale: number; rot: number }, k: number, deg: number) => {
    if (t === 'bg') { setView((v) => ({ ...v, zoom: clamp(from.scale * k, 1, 3) })); return }
    const fi = fgIndex(t), xi = extraId(t)
    if (fi >= 0) setFgStyle(fi, { scale: clamp(from.scale * k, FG_SCALE_MIN, FG_SCALE_MAX), rot: turn(from.rot + deg) })
    else if (xi) setExtra(xi, { scale: clamp(from.scale * k, EXTRA_SCALE_MIN, EXTRA_SCALE_MAX), rot: turn(from.rot + deg) })
    else setText(t as LayerKey, { scale: clamp(from.scale * k, SCALE_MIN, SCALE_MAX) })
  }
  const pickTarget = (hit: StoryTarget) => {
    setSelected(hit)
    const i = fgIndex(hit)
    if (i >= 0) { setSlot(i); setPanel('photo') }
    else if (extraId(hit)) setPanel('extras')
    else { setLayer(hit as LayerKey); setPanel('text') }
  }
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* a synthetic pointer cannot be captured */ }
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()]
      const target = drag.current?.target ?? selected ?? (photo && frame ? 'bg' : null)
      drag.current = null; setSnap(null)
      if (target) pinch.current = { target, d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x), ...startOf(target) }
      return
    }
    if (fingers.current.size > 2) return
    const p = toCard(e.clientX, e.clientY)
    const hit = hitTest(boxes.current, p.x, p.y, order)
    if (hit) pickTarget(hit)
    else setSelected(null)
    const target = hit ?? (photo && frame ? 'bg' : null)
    if (!target) return
    const fi = target === 'bg' ? -1 : fgIndex(target), xi = target === 'bg' ? null : extraId(target)
    const start = target === 'bg' ? [0, 0] : fi >= 0 ? [style.fgs[fi].cx, style.fgs[fi].cy] : xi ? (() => { const x = style.extras.find((q) => q.id === xi); return [x?.x ?? 0, x?.y ?? 0] })() : [style.text[target as LayerKey].dx, style.text[target as LayerKey].dy]
    drag.current = { target, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, a: start[0], b: start[1], box: target === 'bg' ? undefined : boxes.current[target] }
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!fingers.current.has(e.pointerId)) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pz = pinch.current
    if (pz) {
      if (fingers.current.size < 2) return
      const [a, b] = [...fingers.current.values()]
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x)
      resize(pz.target, pz, d / pz.d0, ((ang - pz.a0) * 180) / Math.PI)
      return
    }
    const d = drag.current
    if (!d) return
    const { m } = toCard(e.clientX, e.clientY)
    if (d.target === 'bg') {
      const dx = (e.clientX - d.lx) * m, dy = (e.clientY - d.ly) * m
      d.lx = e.clientX; d.ly = e.clientY
      if (photo && frame) setView((v) => { const ts = viewSize(photo.width, photo.height, v); return panView(v, dx, dy, ts.w, ts.h, frame.h, frame.w) })
      return
    }
    let tx = (e.clientX - d.x0) * m, ty = (e.clientY - d.y0) * m
    // 對齊: the moved box snaps to the card's middle and its margins (hold Alt / Option to move freely)
    if (d.box && !e.altKey) {
      const sn = snapBox({ ...d.box, x: d.box.x + tx, y: d.box.y + ty }, [STORY_W / 2, 72, STORY_W - 72], [fr.view.y + fr.view.h / 2, ...(style.size === 'story' ? [SAFE_TOP, STORY_H - SAFE_BOTTOM] : [])], 16)
      tx += sn.dx; ty += sn.dy
      setSnap((was) => (was?.x === sn.lineX && was?.y === sn.lineY ? was : { x: sn.lineX, y: sn.lineY }))
    } else setSnap(null)
    const fi = fgIndex(d.target), xi = extraId(d.target)
    if (fi >= 0) setFgStyle(fi, { cx: d.a + tx, cy: d.b + ty })
    else if (xi) setExtra(xi, { x: d.a + tx, y: d.b + ty })
    else setText(d.target as LayerKey, { dx: d.a + tx, dy: d.b + ty })
  }
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    fingers.current.delete(e.pointerId)
    if (pinch.current && fingers.current.size < 2) { pinch.current = null; drag.current = null; remember(); return }
    if (fingers.current.size === 0) { drag.current = null; setSnap(null); remember() }
  }
  // ctrl + wheel (a trackpad pinch) sizes what is picked, or zooms the background (a non-passive listener: it stops the page zoom)
  const wheelState = useRef({ selected, startOf, resize })
  wheelState.current = { selected, startOf, resize }
  useEffect(() => {
    const c = canvasEl
    if (!open || !c) return
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const w = wheelState.current
      const target = w.selected ?? 'bg'
      w.resize(target, w.startOf(target), Math.exp(-e.deltaY * 0.002), 0)
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [open, canvasEl])
  // the arrow keys nudge what is picked (Shift: ten times as far); Delete takes an added sticker or text off
  const keyOnCard = (e: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (!selected) return
    const n = e.shiftKey ? 20 : 2
    const d = e.key === 'ArrowLeft' ? [-n, 0] : e.key === 'ArrowRight' ? [n, 0] : e.key === 'ArrowUp' ? [0, -n] : e.key === 'ArrowDown' ? [0, n] : null
    const xi = extraId(selected), fi = fgIndex(selected)
    if (d) {
      e.preventDefault()
      if (fi >= 0) setFgStyle(fi, { cx: style.fgs[fi].cx + d[0], cy: style.fgs[fi].cy + d[1] })
      else if (xi) { const x = style.extras.find((q) => q.id === xi); if (x) setExtra(xi, { x: x.x + d[0], y: x.y + d[1] }) }
      else { const t0 = style.text[selected as LayerKey]; setText(selected as LayerKey, { dx: t0.dx + d[0], dy: t0.dy + d[1] }) }
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && xi) { e.preventDefault(); removeExtra(xi) }
    else if (e.key === 'Escape') setSelected(null)
  }

  // ---- out: 分享, 下載 (PNG / JPG), 複製圖片
  const render = (f: ImageFormat): Promise<Blob | null> => {
    if (!card) return Promise.resolve(null)
    const c = document.createElement('canvas')
    return drawStory(c, card, drawOpts) ? canvasBlob(c, f) : Promise.resolve(null)
  }
  const fileName = () => card ? storyFileName(card, cardDate).replace(/\.png$/, `${FILE_SUFFIX[style.size]}.${format}`) : 'story.png'
  /** 一鍵全隊 (a game page): every player's card of this game, and the 全隊總結, in the same look — one .zip. The front
   *  photos are the player's own, so they are left off; the background photo, the colours and the added things stay. */
  const allCards = async () => {
    if (!gameId) return
    setBusy(true); setNote('')
    try {
      const date = s.full.games.find((g) => g.id === gameId)?.date ?? ''
      const jobs: Array<{ card: NonNullable<typeof card>; file: string }> = []
      const team = teamCard(src, gameId)
      if (team) jobs.push({ card: applyPicks(team, picks.team), file: `限動_賽後總結_${date}` })
      for (const n of players) {
        const k: StoryKind | null = storyCard(src, 'game-bat', n, gameId) ? 'game-bat' : storyCard(src, 'game-pit', n, gameId) ? 'game-pit' : null
        const b = k ? storyCard(src, k, n, gameId) : null
        if (k && b) jobs.push({ card: applyPicks(b, picks[k]), file: `限動_${n}_${date}` })
      }
      const files: Array<{ name: string; data: Uint8Array }> = []
      // every card's own characters in the card's faces first (Google's Chinese faces come in slices)
      await loadCardFonts(cardFontIds(style), jobs.map((j) => cardHan(style, j.card)).join(''))
      for (const j of jobs) {
        const c = document.createElement('canvas')
        const blob = drawStory(c, j.card, { photo, view, fgs: [], mark, style }) ? await canvasBlob(c, format) : null
        if (blob) files.push({ name: `${j.file}${FILE_SUFFIX[style.size]}.${format}`, data: new Uint8Array(await blob.arrayBuffer()) })
        setNote(`做好 ${files.length} / ${jobs.length} 張…`)
      }
      if (!files.length) { setNote('這台裝置做不出圖片，換個瀏覽器試試。'); return }
      downloadBlob(new Blob([zipFiles(files) as BlobPart], { type: 'application/zip' }), `限動_全隊_${date}.zip`)
      setNote(`已下載 ${files.length} 張（打包成一個 .zip）。前景照片只在原本那張卡上，其他人的卡不會放。`)
    } finally { setBusy(false) }
  }
  const out = async (how: 'share' | 'download') => {
    if (!card) return
    setBusy(true); setNote('')
    try {
      // the shared image is drawn again without the editing aids
      const blob = await render(format)
      if (!blob) { setNote('這台裝置做不出圖片，換個瀏覽器試試。'); return }
      if (how === 'share') {
        const r = await shareBlob(blob, fileName())
        if (r === 'failed') { downloadBlob(blob, fileName()); setNote('這台裝置不能直接分享，已改成下載圖片。') }
      } else { downloadBlob(blob, fileName()); setNote(style.size === 'story' ? '圖片已下載。到 Instagram 新增限時動態，選這張圖。' : '圖片已下載。到 Instagram 新增貼文，選這張圖。') }
    } finally { setBusy(false) }
  }
  const copy = async () => {
    setNote('')
    // (the image is made inside the tap: Safari only lets a write that starts there)
    const ok = await copyImage(render('png'))
    setNote(ok ? '圖片已複製，可以直接貼到 LINE、IG 或其他地方。' : '這個瀏覽器沒辦法複製圖片，改用「下載圖片」。')
  }

  const cut = async (i: number) => {
    const f = fronts[i]
    if (!f || cutting) return
    const run = ++cutRun.current
    setCutNote(null); setCutting({ slot: i, p: { stage: 'prepare' } })
    try {
      const c = await removeBackground(f.photo, (p) => { if (cutRun.current === run) setCutting({ slot: i, p }) })
      if (cutRun.current !== run) return
      setFronts((all) => all.map((x, k) => (k === i && x ? { ...x, cut: c.cut, mask: c.mask, useCut: true } : x)))
      setCutNote({ slot: i, text: '去背完成。還有沒去乾淨或被去掉的地方，按「手動修邊」塗一下；也可以取消勾選「使用去背」換回原圖。' })
    } catch (e) {
      if (cutRun.current === run) setCutNote({ slot: i, text: `去背沒有成功：${e instanceof Error ? e.message : '不明原因'}。可以換一張主體清楚的照片再試。` })
    } finally { if (cutRun.current === run) setCutting(null) }
  }
  const cp = cutting?.p
  const cuttingText = !cp ? '' : cp.stage === 'download' ? `下載去背工具 ${cp.total ? Math.round((cp.loaded / cp.total) * 100) : Math.round(cp.loaded / 1e6)}${cp.total ? '%' : ' MB'}（約 55 MB，只有第一次要下載）` : cp.stage === 'prepare' ? '準備去背工具…' : '正在去背，大約要 10～30 秒…'
  const layers = layersFor(style.layout)
  const layerNow: LayerKey = layers.some((l) => l.key === layer) ? layer : layers[0].key
  const front = fronts[slot]
  const fgStyle = style.fgs[slot]
  const filled = fronts.filter(Boolean).length
  // the slots offered: those with a photo, then one empty one to add the next
  const slots = fronts.map((_, i) => i).filter((i) => fronts[i] || i === fronts.findIndex((x) => !x))

  const t = style.text[layerNow]
  // which faces the card ends on (fonts are loaded by now or are redrawn when they arrive: `fonts` keeps this fresh)
  const face = useMemo(() => (card ? cardFace(style, card) : null), [style, card, fonts]) // eslint-disable-line react-hooks/exhaustive-deps
  const swatches = ['#ffffff', style.accent, '#1d1d1f', '#f2c14e', '#ff5a4e', '#7fb2ff']
  const hasGround = !photo || !frame
  const hint = selected
    ? `拖曳移動（會自動對齊中線和邊界，按住 Alt 可以自由移動），兩指縮放${fgIndex(selected) >= 0 || extraId(selected) ? '、旋轉' : ''}；方向鍵微調`
    : photo && frame ? '點文字、照片或貼紙可以選取；拖曳空白處移動背景照片，兩指縮放' : '點文字、照片或貼紙可以選取、拖曳移動'

  return (
    <Sheet open={open} onClose={onClose} ariaLabel="分享限時動態" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-5xl max-h-[94vh]">
      <div className="p-5 flex flex-col gap-4">
        <div>
          <div className="text-[16px] font-semibold text-ink">分享限時動態</div>
          <p className="text-[13px] text-ink-2 mt-1">做一張 Instagram 限時動態或貼文的成績圖。數字都是網站從紀錄算的，版面、照片、文字、貼紙和顏色都可以自己調。</p>
        </div>
        {!card ? <p className="text-[13px] text-muted py-6 text-center">{players.length ? '這位球員還沒有可以做成卡片的紀錄。' : '這場比賽還沒有我隊球員的紀錄。'}</p> : (
          <div className="flex flex-col sm:flex-row gap-5">
            {/* phones: the picture stays at the top of the sheet, smaller, while the panel under it is scrolled (useDockedPreview) */}
            <div ref={dock} className="relative shrink-0 self-stretch sm:self-start flex flex-col items-center gap-2 max-sm:sticky max-sm:z-10 max-sm:-mx-5 max-sm:px-5 max-sm:pb-2 max-sm:bg-surface max-sm:data-docked:border-b max-sm:data-docked:border-border sm:sticky sm:top-0">
              <div className="flex items-center gap-1 self-stretch justify-center">
                <IconBtn label="復原（Ctrl+Z）" disabled={!canUndo} onClick={doUndo}><Undo2 className="size-4" /></IconBtn>
                <IconBtn label="重做（Ctrl+Shift+Z）" disabled={!canRedo} onClick={doRedo}><Redo2 className="size-4" /></IconBtn>
                <span className="text-[11.5px] text-muted px-1 tnum">{SIZE_LABEL[style.size]}</span>
                {selected && extraId(selected) && <IconBtn label="拿掉選取的貼紙或文字" onClick={() => removeExtra(extraId(selected)!)}><Trash2 className="size-4" /></IconBtn>}
              </div>
              <canvas ref={canvasRef} width={fr.out.w} height={fr.out.h} role="img" tabIndex={0} aria-label={`預覽：${card.name}，${card.headline}`}
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keyOnCard}
                className={cx(PREVIEW_W[style.size], 'max-sm:order-last origin-bottom rounded-[14px] shadow-[var(--shadow-card)] select-none focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}
                style={{ aspectRatio: `${fr.out.w} / ${fr.out.h}`, background: style.shade, touchAction: 'none', cursor: drag.current ? 'grabbing' : 'grab' }} />
              <p className="text-[11.5px] text-muted text-center max-w-[320px]">{hint}。</p>
            </div>
            <div className="min-w-0 flex-1 flex flex-col gap-3.5">
              <Tabs aria-label="編輯" items={PANELS} value={panel} onChange={setPanel} />

              {panel === 'content' && (
                <div className="flex flex-col gap-3.5">
                  {players.length > 1 && kind !== 'team' && <Select label="球員" aria-label="球員" value={name} onChange={(e) => setName(e.target.value)} options={players.map((n) => ({ value: n, label: n }))} />}
                  {kinds.length > 1 && <Tabs aria-label="卡片種類" size="sm" items={kinds.map((k) => ({ value: k, label: STORY_KIND_LABEL[k] }))} value={kind} onChange={setKind} />}
                  {list.length > 1 && <Select label="比賽" aria-label="比賽" value={gid ?? ''} onChange={(e) => setGame(e.target.value)} options={list.map((g) => ({ value: g.id, label: `${g.date.slice(5).replace('-', '/')} vs ${opponentLabel(g)}` }))} />}
                  {kind === 'milestone' && msList.length > 1 && (
                    <Select label="里程碑" aria-label="里程碑" value={msKey ?? ''} onChange={(e) => setMs(e.target.value)}
                      options={msList.map((m) => { const g = s.full.games.find((x) => x.id === m.gameId); return { value: m.key, label: `${m.date.slice(5).replace('-', '/')}${g ? ` vs ${opponentLabel(g)}` : ''}：${m.label}` } })} />
                  )}
                  {picked && picked.pool.length > 0 && (
                    <div className="flex flex-col gap-1.5" role="group" aria-labelledby="story-picks">
                      <div className="flex items-center justify-between gap-2">
                        <span id="story-picks" className="text-[12px] text-muted">卡片上的數據（照點的順序：前 3 項大字，其餘最多 4 項小字）</span>
                        {ownPicks && <button type="button" onClick={() => { if (kind) setPicks((p) => { const n = { ...p }; delete n[kind]; return n }); setCustomLine(null) }} className="inline-flex items-center gap-1 text-[12px] text-ink-2 hover:text-ink cursor-pointer shrink-0"><RotateCcw className="size-3" />還原</button>}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {picked.pool.map((p) => {
                          const at = picked.picks.indexOf(p.key)
                          const full = at < 0 && picked.picks.length >= PICK_MAX
                          return (
                            <button key={p.key} type="button" aria-pressed={at >= 0} disabled={full || (at >= 0 && picked.picks.length === 1)} onClick={() => togglePick(p.key)}
                              aria-label={`${p.label} ${p.value}${at >= 0 ? `，第 ${at + 1} 項${at < 3 ? '（大字）' : ''}` : ''}`}
                              className={cx('h-9 pl-2 pr-3 rounded-full border text-[13px] inline-flex items-center gap-1.5 cursor-pointer pointer-fine:h-8 disabled:cursor-not-allowed',
                                at >= 0 ? 'bg-ink text-bg border-ink' : 'border-border-strong text-ink-2 hover:text-ink disabled:opacity-40')}>
                              <span className={cx('figure inline-grid place-items-center size-5 rounded-full text-[11px] font-bold', at >= 0 ? (at < 3 ? 'bg-bg text-ink' : 'border border-bg/60') : 'border border-border-strong text-transparent')} aria-hidden>{at >= 0 ? at + 1 : ''}</span>
                              {p.label}<span className={cx('figure tnum', at >= 0 ? 'text-bg/75' : 'text-muted')}>{p.value}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="story-headline" className="text-[12px] text-muted">亮點文字（可以自己改）</label>
                      {custom?.id === id && custom.text !== base?.headline && <button type="button" onClick={() => setCustom(null)} className="inline-flex items-center gap-1 text-[12px] text-ink-2 hover:text-ink cursor-pointer"><RotateCcw className="size-3" />還原</button>}
                    </div>
                    <textarea id="story-headline" rows={2} maxLength={HEADLINE_MAX} value={headline} onChange={(e) => setCustom({ id, text: e.target.value.replace(/\n/g, '') })}
                      className="w-full rounded-[10px] bg-surface-3/60 border border-transparent px-3 py-2 text-[14px] text-ink resize-none focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none" />
                    <span className="text-[11.5px] text-muted text-right tnum">{headline.length} / {HEADLINE_MAX}</span>
                  </div>
                  {template && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="story-title" className="text-[12px] text-muted">海報標題（用「/」換行）</label>
                        {style.title !== DEFAULT_TITLE && <button type="button" onClick={() => setStyle((st) => ({ ...st, title: DEFAULT_TITLE }))} className="inline-flex items-center gap-1 text-[12px] text-ink-2 hover:text-ink cursor-pointer"><RotateCcw className="size-3" />還原</button>}
                      </div>
                      <input id="story-title" maxLength={TITLE_MAX} value={style.title} onChange={(e) => setStyle((st) => ({ ...st, title: e.target.value }))}
                        className="w-full h-10 rounded-[10px] bg-surface-3/60 border border-transparent px-3 text-[14px] text-ink focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none" />
                    </div>
                  )}
                  {template && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="story-statline" className="text-[12px] text-muted">數據行（可以自己改）</label>
                        {customLine?.id === id && customLine.text !== picked?.statLine && <button type="button" onClick={() => setCustomLine(null)} className="inline-flex items-center gap-1 text-[12px] text-ink-2 hover:text-ink cursor-pointer"><RotateCcw className="size-3" />還原</button>}
                      </div>
                      <input id="story-statline" maxLength={STAT_MAX} value={line} onChange={(e) => setCustomLine({ id, text: e.target.value })}
                        className="w-full h-10 rounded-[10px] bg-surface-3/60 border border-transparent px-3 text-[14px] text-ink tnum focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none" />
                      <span className="text-[11.5px] text-muted">斜切海報、直排姓名用這一行；左欄數據直接列出各項數字。</span>
                    </div>
                  )}
                </div>
              )}

              {panel === 'layout' && (
                <div className="flex flex-col gap-4">
                  <Field label="尺寸">
                    <div className="flex flex-wrap gap-1.5">
                      {SIZES.map((z) => <Chip key={z} on={style.size === z} onClick={() => setStyle((st) => ({ ...st, size: z }))}>{SIZE_LABEL[z]}</Chip>)}
                    </div>
                    {style.size !== 'story' && <p className="text-[11.5px] text-muted">貼文尺寸用同一張卡片，裁掉限動上下留給 Instagram 介面的空間。</p>}
                  </Field>
                  <Field label="數據卡">
                    <div className="flex flex-wrap gap-1.5">
                      {DATA_LAYOUTS.map((l) => <Chip key={l} on={style.layout === l} onClick={() => chooseLayout(l)}>{LAYOUT_LABEL[l]}</Chip>)}
                    </div>
                  </Field>
                  {postersOn() && (
                    <Field label="海報模板（PLAYER OF THE GAME）">
                      <div className="flex flex-wrap gap-1.5">
                        {TEMPLATE_LAYOUTS.map((l) => <Chip key={l} on={style.layout === l} onClick={() => chooseLayout(l)}>{LAYOUT_LABEL[l]}</Chip>)}
                      </div>
                      {template && <p className="text-[11.5px] text-muted">建議：背景放一張動作照，前景放一到三張照片並按「自動去背」。換版型時，前景照片會回到這個版型的預設位置。</p>}
                    </Field>
                  )}
                  <Field label="配色組合">
                    <div className="flex flex-wrap gap-2">
                      {palettes().map((p) => {
                        const on = style.accent === p.accent && style.ink === p.ink && style.shade === p.shade
                        return (
                          <button key={p.name} type="button" aria-pressed={on} onClick={() => setStyle((st) => ({ ...st, accent: p.accent, ink: p.ink, shade: p.shade }))}
                            className={cx('inline-flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-full border text-[13px] cursor-pointer', on ? 'border-ink text-ink' : 'border-border-strong text-ink-2 hover:text-ink')}>
                            <span className="inline-flex size-6 rounded-full overflow-hidden border border-border-strong" style={{ background: p.shade }}>
                              <span className="m-auto size-3 rounded-full" style={{ background: p.accent }} />
                            </span>{p.name}
                          </button>
                        )
                      })}
                    </div>
                  </Field>
                  <div className="grid grid-cols-3 gap-3">
                    <ColorField label="主色" value={style.accent} onChange={(v) => setStyle((st) => ({ ...st, accent: v }))} />
                    <ColorField label="文字色" value={style.ink} onChange={(v) => setStyle((st) => ({ ...st, ink: v }))} />
                    <ColorField label="底色" value={style.shade} onChange={(v) => setStyle((st) => ({ ...st, shade: v }))} />
                  </div>
                  <p className="text-[11.5px] text-muted">主色用在背號、第一個大數字、比分和線條；底色是照片下方的漸層和沒有照片時的底。單獨一段文字的顏色在「文字」裡改。</p>
                  <Group title="沒有背景照片時的底" note={hasGround ? undefined : '放了背景照片就看不到；拿掉照片或換成「純數據」就會出現。'}>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(GROUND_LABEL) as GroundKind[]).map((k) => <Chip key={k} on={style.ground.kind === k} onClick={() => setStyle((st) => ({ ...st, ground: { ...st.ground, kind: k } }))}>{GROUND_LABEL[k]}</Chip>)}
                    </div>
                    {style.ground.kind !== 'auto' && (
                      <div className="grid grid-cols-2 gap-3">
                        <ColorField label={style.ground.kind === 'texture' ? '底色' : style.ground.kind === 'gradient' ? '起點顏色' : '顏色'} value={style.ground.c1} onChange={(v) => setStyle((st) => ({ ...st, ground: { ...st.ground, c1: v } }))} />
                        {style.ground.kind !== 'solid' && <ColorField label={style.ground.kind === 'texture' ? '紋理顏色' : '終點顏色'} value={style.ground.c2} onChange={(v) => setStyle((st) => ({ ...st, ground: { ...st.ground, c2: v } }))} />}
                      </div>
                    )}
                    {style.ground.kind === 'gradient' && <Range label="角度" value={style.ground.angle} min={0} max={360} step={5} onChange={(v) => setStyle((st) => ({ ...st, ground: { ...st.ground, angle: v } }))} format={(v) => `${Math.round(v)}°`} />}
                    {style.ground.kind === 'texture' && (
                      <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(TEXTURE_LABEL) as Texture[]).map((k) => <Chip key={k} on={style.ground.texture === k} onClick={() => setStyle((st) => ({ ...st, ground: { ...st.ground, texture: k } }))}>{TEXTURE_LABEL[k]}</Chip>)}
                      </div>
                    )}
                    {style.ground.kind !== 'auto' && <Button size="sm" variant="ghost" icon={<RotateCcw />} className="self-start" onClick={() => setStyle((st) => ({ ...st, ground: { ...defaultGround(), c2: st.accent } }))}>回到預設</Button>}
                  </Group>
                </div>
              )}

              {panel === 'photo' && (
                <div className="flex flex-col gap-4">
                  <Group title="背景照片" note={photo && !frame ? '「純數據」版型不顯示背景照片，換成其他版型就會出現。' : style.layout === 'column' ? '左欄數據把背景照片放在右側的框裡。' : undefined}>
                    <input ref={bgFile} type="file" accept="image/*" className="sr-only" aria-label="選背景照片" onChange={(e) => { void pick('bg', e.target.files?.[0]); e.target.value = '' }} />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="outline" icon={<ImagePlus />} onClick={() => bgFile.current?.click()}>{photo ? '換一張' : '選照片'}</Button>
                      {photo && <Button size="sm" variant="ghost" icon={<RotateCw />} onClick={() => setView((v) => ({ ...v, rot: ((v.rot ?? 0) + 90) % 360, fx: 0.5, fy: 0.5 }))}>轉 90°</Button>}
                      {photo && <Button size="sm" variant="ghost" icon={<FlipHorizontal2 />} aria-pressed={!!view.flip} onClick={() => setView((v) => ({ ...v, flip: !v.flip }))}>左右翻轉</Button>}
                      {photo && <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setPhoto(null)}>拿掉</Button>}
                    </div>
                    {photo && <>
                      <Range label="放大" value={view.zoom} min={1} max={3} step={0.01} onChange={(v) => setView((x) => ({ ...x, zoom: v }))} />
                      <Range label="變暗" value={style.dim} min={0} max={0.8} step={0.01} onChange={(v) => setStyle((st) => ({ ...st, dim: v }))} />
                      <Range label="模糊" value={style.blur} min={0} max={20} step={0.5} onChange={(v) => setStyle((st) => ({ ...st, blur: v }))} />
                      <AdjustControls name="背景照片" value={style.bgAdj} onChange={(a) => setStyle((st) => ({ ...st, bgAdj: a }))} />
                    </>}
                  </Group>
                  <Group title="前景照片" note="疊在前面，例如去背後的球員；最多三張，可以排成連續動作。">
                    {filled > 0 && (
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="前景照片">
                        {slots.map((i) => <Chip key={i} on={slot === i} onClick={() => { setSlot(i); setRefining(false); if (fronts[i]) setSelected(fgTarget(i)) }}>{fronts[i] ? `前景 ${i + 1}` : '＋ 再加一張'}</Chip>)}
                      </div>
                    )}
                    <input ref={fgFile} type="file" accept="image/*" className="sr-only" aria-label={`選前景照片 ${slot + 1}`} onChange={(e) => { void pick(slot, e.target.files?.[0]); e.target.value = '' }} />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="outline" icon={<ImagePlus />} onClick={() => fgFile.current?.click()}>{front ? '換一張' : '選照片'}</Button>
                      {front && <Button size="sm" variant="ghost" icon={<Crosshair />} onClick={() => { const d = defaultFg(style.layout, slot); setFgStyle(slot, { cx: d.cx, cy: d.cy, scale: d.scale, rot: 0 }) }}>位置還原</Button>}
                      {front && <Button size="sm" variant="ghost" icon={<FlipHorizontal2 />} aria-pressed={!!fgStyle?.flip} onClick={() => setFgStyle(slot, { flip: !fgStyle.flip })}>左右翻轉</Button>}
                      {front && <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => { if (cutting?.slot === slot) { cutRun.current++; setCutting(null) } setFront(slot, null); setCutNote(null); setSelected(null) }}>拿掉</Button>}
                    </div>
                    {front && canCutout() && (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-3">
                          {!front.cut && <Button size="sm" variant="primary" icon={<Wand2 />} disabled={!!cutting} onClick={() => void cut(slot)}>{cutting?.slot === slot ? '去背中…' : '自動去背'}</Button>}
                          {front.cut && <Check label="使用去背" checked={front.useCut} onChange={(v) => setFront(slot, { ...front, useCut: v })} />}
                          {front.cut && front.mask && !refining && <Button size="sm" variant="outline" onClick={() => setRefining(true)}>手動修邊</Button>}
                        </div>
                        {refining && front.mask && (
                          <CutoutRefine key={slot} photo={front.photo} mask={front.mask} onCancel={() => setRefining(false)}
                            onDone={(m) => {
                              const cutDone = cutWith(front.photo, m)
                              setRefining(false)
                              if (!cutDone) { setCutNote({ slot, text: '整張都擦掉了：按「取消」或用「補回」塗回來。' }); return }
                              setFront(slot, { ...front, mask: m, cut: cutDone, useCut: true }); setCutNote({ slot, text: '修邊完成。' })
                            }} />
                        )}
                        <p className="text-[11.5px] text-muted" role="status">{(cutting?.slot === slot && cuttingText) || (cutNote?.slot === slot && cutNote.text) || (cutting ? `前景 ${cutting.slot + 1} 正在去背，好了再做這張。` : '在這台裝置上計算，照片不會上傳。第一次要下載約 55 MB 的去背工具（建議用 Wi‑Fi），之後會快很多。')}</p>
                      </div>
                    )}
                    {front && fgStyle && <>
                      <Range label="大小" value={fgStyle.scale} min={FG_SCALE_MIN} max={FG_SCALE_MAX} step={0.01} onChange={(v) => setFgStyle(slot, { scale: v })} />
                      <Range label="旋轉" value={fgStyle.rot} min={-180} max={180} step={1} onChange={(v) => setFgStyle(slot, { rot: v })} format={(v) => `${Math.round(v)}°`} />
                      <Range label="透明" value={fgStyle.opacity} min={0.1} max={1} step={0.01} onChange={(v) => setFgStyle(slot, { opacity: v })} format={(v) => `${Math.round(v * 100)}%`} />
                      <div className="flex flex-wrap gap-4">
                        <Check label="白框" checked={fgStyle.frame} onChange={(v) => setFgStyle(slot, { frame: v })} />
                        <Check label="陰影" checked={fgStyle.shadow} onChange={(v) => setFgStyle(slot, { shadow: v })} />
                      </div>
                      <AdjustControls name={`前景照片 ${slot + 1}`} value={fgStyle.adj} onChange={(a) => setFgStyle(slot, { adj: a })} />
                    </>}
                  </Group>
                  <p className="text-[11.5px] text-muted">照片只在這台裝置上用來做圖，不會上傳，也不會存到網站。</p>
                </div>
              )}

              {panel === 'text' && (
                <div className="flex flex-col gap-4">
                  <Field label="要調整的文字">
                    <div className="flex flex-wrap gap-1.5">
                      {layers.map((l) => <Chip key={l.key} on={layerNow === l.key} dim={!style.text[l.key].show} onClick={() => { setLayer(l.key); setSelected(l.key) }}>{l.label}</Chip>)}
                    </div>
                  </Field>
                  <Group title={layers.find((l) => l.key === layerNow)!.label}>
                    <Check label="顯示" checked={t.show} onChange={(v) => setText(layerNow, { show: v })} />
                    <Range label="大小" value={t.scale} min={SCALE_MIN} max={SCALE_MAX} step={0.01} onChange={(v) => setText(layerNow, { scale: v })} format={(v) => `${Math.round(v * 100)}%`} />
                    <Swatches label="顏色" value={t.color} colors={swatches} none="預設" fallback={style.ink} onChange={(v) => setText(layerNow, { color: v })} />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="ghost" icon={<Crosshair />} onClick={() => setText(layerNow, { dx: 0, dy: 0 })}>位置還原</Button>
                      <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={() => setText(layerNow, defaultStyle().text[layerNow])}>這段還原</Button>
                    </div>
                  </Group>
                  <Group title="整張的字型" note="同一種語言整張只用一種字型：中文一種、英文和數字一種（加上去的文字方塊也用這兩種）。">
                    <FontPicker script="cjk" value={style.fonts.cjk} auto={cardFontIds({ ...style, fonts: { latin: '', cjk: '' } }).cjk} sample={card?.name || '本場最佳'} onChange={(id) => setStyle((st) => ({ ...st, fonts: { ...st.fonts, cjk: id } }))} />
                    {face?.fellBack && <p className="text-[11.5px] text-muted">這張有「{fontById('cjk', faceIds.cjk)?.label}」沒有的字，所以整張的中文改用明體。</p>}
                    <FontPicker script="latin" value={style.fonts.latin} auto={cardFontIds({ ...style, fonts: { latin: '', cjk: '' } }).latin} sample="HR 3-4 .333" onChange={(id) => setStyle((st) => ({ ...st, fonts: { ...st.fonts, latin: id } }))} />
                  </Group>
                  <p className="text-[11.5px] text-muted">也可以直接在預覽圖上點文字選取，按住拖曳移動。想加自己的字，到「加字貼紙」。</p>
                </div>
              )}

              {panel === 'extras' && (
                <ExtrasPanel extras={style.extras} selected={extraId(selected)} onSelect={(x) => setSelected(x ? `x:${x}` : null)}
                  onAddText={() => addExtra(newText(nextAt()))} onAddSticker={(n, label) => addExtra(newSticker(n, nextAt(), label))}
                  onAddGraphic={(n: GraphicName) => {
                    // a chart starts in the middle, sized to fit the card's width
                    const size = graphicSize(n, card?.charts), at = nextAt()
                    const k = size ? Math.min(1, 920 / size.w, 1100 / size.h) : 1, half = size ? (size.h * k) / 2 + 24 : 0
                    const y = clamp(at.y, fr.view.y + half, fr.view.y + fr.view.h - half)
                    addExtra({ ...newGraphic(n, { x: STORY_W / 2, y }), scale: k })
                  }}
                  onChange={setExtra} onRemove={removeExtra} onDuplicate={duplicateExtra}
                  onCentre={(x, axis) => setExtra(x, axis === 'x' ? { x: STORY_W / 2 } : { y: centre().y })}
                  stickers={stickers} graphics={graphics} colors={[style.accent, '#f2c14e', '#ff5a4e', '#7fb2ff']} ink={style.ink} />
              )}

              {panel === 'layers' && (
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] text-muted">上面的蓋住下面的。用箭頭調整先後，點名稱可以在預覽圖上選到它。</p>
                  <ol className="flex flex-col rounded-[12px] border border-border divide-y divide-[var(--border)]" aria-label="圖層（上面的在最上層）">
                    {[...order.filter((x) => present.includes(x))].reverse().map((lid, k, all) => {
                      const i = fgIndex(lid), xi = extraId(lid)
                      const ex = xi ? style.extras.find((e) => e.id === xi) : undefined
                      const label = i >= 0 ? `前景照片 ${i + 1}` : ex ? extraLabel(ex, graphics) : LAYERS.find((l) => l.key === lid)?.label ?? lid
                      const shift = (dir: 'up' | 'down' | 'top' | 'bottom') => setStyle((st) => ({ ...st, order: moveLayer(readOrder(st.order, st.extras.map(extraTarget)), lid, dir, present) }))
                      return (
                        <li key={lid} className={cx('flex items-center gap-1 pl-3 pr-1 min-h-11', selected === lid && 'bg-surface-2')}>
                          <button type="button" onClick={() => { setSelected(lid); if (i >= 0) setSlot(i); else if (!xi) setLayer(lid as LayerKey) }} className="flex-1 min-w-0 text-left text-[13px] text-ink truncate cursor-pointer">{label}</button>
                          <IconBtn label={`${label} 移到最上層`} disabled={k === 0} onClick={() => shift('top')}><ChevronsUp className="size-4" /></IconBtn>
                          <IconBtn label={`${label} 往上一層`} disabled={k === 0} onClick={() => shift('up')}><ChevronUp className="size-4" /></IconBtn>
                          <IconBtn label={`${label} 往下一層`} disabled={k === all.length - 1} onClick={() => shift('down')}><ChevronDown className="size-4" /></IconBtn>
                          <IconBtn label={`${label} 移到最下層`} disabled={k === all.length - 1} onClick={() => shift('bottom')}><ChevronsDown className="size-4" /></IconBtn>
                          {xi && <IconBtn label={`拿掉${label}`} onClick={() => removeExtra(xi)}><Trash2 className="size-4" /></IconBtn>}
                        </li>
                      )
                    })}
                    <li className="pl-3 pr-3 min-h-11 flex items-center text-[13px] text-muted">背景（照片、底色、色塊；固定在最下面）</li>
                  </ol>
                  <Button size="sm" variant="ghost" icon={<RotateCcw />} className="self-start" onClick={() => setStyle((st) => ({ ...st, order: defaultOrder() }))}>回到預設順序</Button>
                </div>
              )}

              {panel === 'looks' && (
                <LooksPanel looks={looks}
                  onSave={(n) => { if (looks.length < LOOKS_MAX) setLooks([{ id: newId(), name: n, at: new Date().toISOString(), style }, ...looks]) }}
                  onApply={(l) => { setStyle(readStyle(l.style)); setSelected(null) }}
                  onRename={(lid, n) => setLooks(looks.map((l) => (l.id === lid ? { ...l, name: n } : l)))}
                  onRemove={(lid) => setLooks(looks.filter((l) => l.id !== lid))}
                  codeOf={(lid) => lookCode(lid ? looks.find((l) => l.id === lid)?.style ?? style : style)}
                  onImport={(code) => { const raw = readLookCode(code); if (!raw) return false; setStyle(readStyle(raw)); setSelected(null); return true }} />
              )}

              {panel === 'sticker' && face && (
                <StickerPanel card={card} accent={style.accent} font={face.stack} mark={mark} fileName={storyFileName(card, cardDate).replace(/\.png$/, '_貼紙.png')} />
              )}
              {/* phones: sending the picture is always one tap away; the rest of the row comes at the end of the panel */}
              {panel !== 'sticker' && (
                <div ref={foot} className="flex flex-wrap items-center gap-2 border-t border-border mt-1 pt-3 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-5 max-sm:px-5 max-sm:pb-3 max-sm:bg-surface">
                  {shareable && <Button variant="primary" icon={<Share2 />} disabled={busy} onClick={() => void out('share')}>分享</Button>}
                  <Button variant={shareable ? 'outline' : 'primary'} icon={<Download />} disabled={busy} onClick={() => void out('download')}>下載圖片</Button>
                  {copyable && <Button variant="outline" icon={<ClipboardCopy />} disabled={busy} onClick={() => void copy()}>複製圖片</Button>}
                  {/* what came of it, beside the button that did it (an empty line takes no room) */}
                  <p className="basis-full text-[12px] text-ink-2 empty:-mt-2" role="status">{note}</p>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {panel !== 'sticker' && <>
                {gameId && players.length > 1 && <Button variant="outline" icon={<FileArchive />} disabled={busy} onClick={() => void allCards()}>全隊每人一張</Button>}
                <div className="inline-flex rounded-[8px] border border-border-strong overflow-hidden" role="group" aria-label="檔案格式">
                  {(['png', 'jpg'] as ImageFormat[]).map((f) => (
                    <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)}
                      className={cx('h-9 pointer-fine:h-8 px-3 text-[12px] font-medium cursor-pointer uppercase', format === f ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink')}>{f}</button>
                  ))}
                </div>
                <Button variant="ghost" icon={<RotateCcw />} onClick={() => { setStyle(defaultStyle()); setView(DEFAULT_VIEW); setSelected(null); setCustomLine(null) }}>版面回到預設</Button>
                </>}
                <Button variant="ghost" onClick={onClose}>關閉</Button>
              </div>
              {panel !== 'sticker' && !note && <p className="text-[12px] text-ink-2">{(shareable ? `按「分享」後選 Instagram → ${style.size === 'story' ? '限時動態' : '貼文'}。` : `下載後傳到手機，在 Instagram 新增${style.size === 'story' ? '限時動態' : '貼文'}時選這張圖。`)}{format === 'jpg' ? '（JPG 檔案比較小；PNG 比較清楚。）' : ''}</p>}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}
