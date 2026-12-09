/**
 * 限時動態: what the reader adds on top of a card — 文字方塊 (their own words, as many as they like) and 貼紙 (the team's mark,
 * the score plate, the date, badges such as MVP／勝投, and a few drawn icons). Each is placed by its centre, sized,
 * turned and faded, and drawn in the card's one font stack (the one-face-per-script rule holds for added words too).
 */
import type { StoryCard } from '../data/storyCard'

export type ExtraKind = 'text' | 'sticker' | 'graphic'
export type TextAlign = 'left' | 'center' | 'right'
interface Base { id: string; x: number; y: number; scale: number; rot: number; opacity: number }
export interface TextExtra extends Base {
  kind: 'text'; text: string
  /** the letters' size in card pixels, and bold or not */
  size: number; bold: boolean; align: TextAlign
  /** '' = the card's text colour / no outline / no box behind */
  color: string; outline: string; box: string
  shadow: boolean
}
export type StickerName = 'logo' | 'score' | 'date' | 'badge' | 'ball' | 'star' | 'crown' | 'bolt' | 'flame' | 'heart'
export type BadgeLook = 'pill' | 'stamp' | 'tag'
export interface StickerExtra extends Base { kind: 'sticker'; name: StickerName; color: string; label: string; look: BadgeLook }
/** a chart drawn from the records (lib/storyGraphics.ts) */
export type GraphicName = 'pa' | 'spray' | 'innings' | 'strikes' | 'linescore'
export interface GraphicExtra extends Base { kind: 'graphic'; name: GraphicName; color: string }
export type Extra = TextExtra | StickerExtra | GraphicExtra

export const EXTRAS_MAX = 16
export const EXTRA_TEXT_MAX = 80
export const EXTRA_SCALE_MIN = 0.2, EXTRA_SCALE_MAX = 4
export const STICKER_LABEL: Record<StickerName, string> = {
  logo: '隊徽', score: '比分牌', date: '日期', badge: '標章', ball: '棒球', star: '星星', crown: '皇冠', bolt: '閃電', flame: '火焰', heart: '愛心',
}
export const BADGES = ['MVP', '勝投', '猛打賞', '全壘打', '再見安打', '完投', '完封', '救援成功', '雙殺', '三振秀', '美技', '首安'] as const
export const BADGE_LOOK_LABEL: Record<BadgeLook, string> = { pill: '色塊', stamp: '圓章', tag: '外框' }
export const BADGE_MAX = 12

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d)
const HEX = /^#[0-9a-f]{6}$/i
const hex = (v: unknown) => (typeof v === 'string' && HEX.test(v) ? v : '')
let seq = 0
export const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function newText(at: { x: number; y: number }, text = '輸入文字'): TextExtra {
  return { id: newId(), kind: 'text', text, x: at.x, y: at.y, scale: 1, rot: 0, opacity: 1, size: 72, bold: true, align: 'center', color: '', outline: '', box: '', shadow: true }
}
export function newSticker(name: StickerName, at: { x: number; y: number }, label = ''): StickerExtra {
  return { id: newId(), kind: 'sticker', name, x: at.x, y: at.y, scale: 1, rot: name === 'badge' ? -6 : 0, opacity: 1, color: '', label: label.slice(0, BADGE_MAX), look: 'pill' }
}
export function newGraphic(name: GraphicName, at: { x: number; y: number }): GraphicExtra {
  return { id: newId(), kind: 'graphic', name, x: at.x, y: at.y, scale: 1, rot: 0, opacity: 1, color: '' }
}

const NAMES = Object.keys(STICKER_LABEL) as StickerName[]
const GRAPHICS: GraphicName[] = ['pa', 'spray', 'innings', 'strikes', 'linescore']
/** Added things read back from storage or a 範本 code: the unknown left out, every number in range. */
export function readExtras(raw: unknown): Extra[] {
  if (!Array.isArray(raw)) return []
  const out: Extra[] = []
  for (const r0 of raw.slice(0, EXTRAS_MAX)) {
    if (!r0 || typeof r0 !== 'object') continue
    const r = r0 as Record<string, unknown>
    const base = {
      id: typeof r.id === 'string' && /^[\w-]{1,40}$/.test(r.id) ? r.id : newId(),
      x: num(r.x, -2000, 3000, 540), y: num(r.y, -2000, 4000, 960), scale: num(r.scale, EXTRA_SCALE_MIN, EXTRA_SCALE_MAX, 1),
      rot: num(r.rot, -180, 180, 0), opacity: num(r.opacity, 0.1, 1, 1),
    }
    if (out.some((e) => e.id === base.id)) base.id = newId()
    if (r.kind === 'text') {
      out.push({ ...base, kind: 'text', text: typeof r.text === 'string' ? r.text.slice(0, EXTRA_TEXT_MAX) : '', size: num(r.size, 20, 260, 72), bold: r.bold !== false,
        align: r.align === 'left' || r.align === 'right' ? r.align : 'center', color: hex(r.color), outline: hex(r.outline), box: hex(r.box), shadow: r.shadow !== false })
    } else if (r.kind === 'sticker' && NAMES.includes(r.name as StickerName)) {
      out.push({ ...base, kind: 'sticker', name: r.name as StickerName, color: hex(r.color), label: typeof r.label === 'string' ? r.label.slice(0, BADGE_MAX) : '',
        look: r.look === 'stamp' || r.look === 'tag' ? r.look : 'pill' })
    } else if (r.kind === 'graphic' && GRAPHICS.includes(r.name as GraphicName)) {
      out.push({ ...base, kind: 'graphic', name: r.name as GraphicName, color: hex(r.color) })
    }
  }
  return out
}

/** What a drawn extra needs from the card. */
export interface ExtraCtx {
  card: StoryCard
  mark?: (CanvasImageSource & { width: number; height: number }) | null
  /** the card's font stack, and the weights its faces read well at */
  font: string; latinW: number
  accent: string; ink: string; shade: string
  /** batch 2's charts: draws `name` centred at (0, 0), returns its size, or null when the card has no data for it */
  graphic?: (g: CanvasRenderingContext2D, name: GraphicName, color: string, draw: boolean) => { w: number; h: number } | null
}
export interface Box { x: number; y: number; w: number; h: number }

const luminance = (h: string) => { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) }
/** dark or light letters on a colour */
export const inkOn = (h: string) => (HEX.test(h) && luminance(h) > 150 ? '#141517' : '#ffffff')
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, r)
  else g.rect(x, y, w, h)
}

/** The lines of a text box, and its size before scaling. */
function textLayout(g: CanvasRenderingContext2D, e: TextExtra, ctx: ExtraCtx) {
  const lines = (e.text || ' ').split('\n').slice(0, 6)
  g.font = `${e.bold ? 800 : 500} ${e.size}px ${ctx.font}`
  const widths = lines.map((l) => g.measureText(l).width)
  const lh = e.size * 1.22
  const pad = e.box ? e.size * 0.42 : e.outline ? e.size * 0.12 : 0
  return { lines, widths, lh, pad, w: Math.max(8, ...widths) + pad * 2, h: lines.length * lh + pad * 2 - e.size * 0.12 }
}

function sizeOf(g: CanvasRenderingContext2D, e: Extra, ctx: ExtraCtx): { w: number; h: number } | null {
  if (e.kind === 'text') { const t = textLayout(g, e, ctx); return { w: t.w, h: t.h } }
  if (e.kind === 'graphic') return ctx.graphic?.(g, e.name, e.color || ctx.accent, false) ?? null
  switch (e.name) {
    case 'logo': return ctx.mark ? { w: 220, h: 220 } : null
    case 'score': return ctx.card.result ? { w: 620, h: 150 } : null
    case 'date': { g.font = `700 44px ${ctx.font}`; return { w: g.measureText(ctx.card.sub).width + 64, h: 84 } }
    case 'badge': {
      const label = e.label || 'MVP'
      if (e.look === 'stamp') return { w: 260, h: 260 }
      g.font = `900 72px ${ctx.font}`; return { w: g.measureText(label).width + 84, h: 118 }
    }
    default: return { w: 200, h: 200 }
  }
}

/** Draws one extra; returns the box it covers on the card (the box of the turned shape), or null when it draws nothing. */
export function drawExtra(g: CanvasRenderingContext2D, e: Extra, ctx: ExtraCtx): Box | null {
  const size = sizeOf(g, e, ctx)
  if (!size) return null
  const s = clamp(e.scale, EXTRA_SCALE_MIN, EXTRA_SCALE_MAX), a = (e.rot * Math.PI) / 180
  g.save()
  g.globalAlpha *= clamp(e.opacity, 0.1, 1)
  g.translate(e.x, e.y); g.rotate(a); g.scale(s, s)
  const w = size.w, h = size.h
  const color = e.color || (e.kind === 'text' ? ctx.ink : ctx.accent)
  if (e.kind === 'text') drawText(g, e, ctx)
  else if (e.kind === 'graphic') ctx.graphic?.(g, e.name, color, true)
  else drawSticker(g, e, ctx, color, w, h)
  g.restore()
  // the turned rectangle's bounding box (what the finger can pick up)
  const cw = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) * s, ch = (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h) * s
  return { x: e.x - cw / 2, y: e.y - ch / 2, w: cw, h: ch }
}

function drawText(g: CanvasRenderingContext2D, e: TextExtra, ctx: ExtraCtx) {
  const t = textLayout(g, e, ctx)
  const x0 = -t.w / 2, y0 = -t.h / 2
  if (e.box) {
    g.save(); if (e.shadow) { g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 24; g.shadowOffsetY = 8 }
    g.fillStyle = e.box; round(g, x0, y0, t.w, t.h, Math.min(t.h / 2, e.size * 0.45)); g.fill(); g.restore()
  }
  g.font = `${e.bold ? 800 : 500} ${e.size}px ${ctx.font}`
  g.textBaseline = 'alphabetic'; g.textAlign = e.align
  const ax = e.align === 'left' ? x0 + t.pad : e.align === 'right' ? x0 + t.w - t.pad : 0
  const ink = e.color || (e.box ? inkOn(e.box) : ctx.ink)
  t.lines.forEach((line, i) => {
    const y = y0 + t.pad + i * t.lh + e.size * 0.92
    if (e.outline) { g.save(); g.lineJoin = 'round'; g.lineWidth = Math.max(4, e.size * 0.16); g.strokeStyle = e.outline; g.strokeText(line, ax, y); g.restore() }
    g.save()
    if (e.shadow && !e.box) { g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = e.size * 0.25; g.shadowOffsetY = e.size * 0.05 }
    g.fillStyle = ink; g.fillText(line, ax, y); g.restore()
  })
}

function drawSticker(g: CanvasRenderingContext2D, e: StickerExtra, ctx: ExtraCtx, color: string, w: number, h: number) {
  const { card } = ctx
  const shadow = () => { g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 22; g.shadowOffsetY = 8 }
  g.textBaseline = 'alphabetic'
  switch (e.name) {
    case 'logo': {
      g.save(); shadow(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 110, 0, Math.PI * 2); g.fill(); g.restore()
      if (ctx.mark) g.drawImage(ctx.mark, -80, -80, 160, 160)
      return
    }
    case 'score': {
      const r = card.result!
      const opp = card.title.replace(/^vs\s*/, '')
      const score = r.text.replace(/^\S+\s*/, '')
      g.save(); shadow(); g.fillStyle = ctx.shade; round(g, -w / 2, -h / 2, w, h, 26); g.fill(); g.restore()
      g.fillStyle = color; round(g, -w / 2, -h / 2, 16, h, 8); g.fill()
      g.textAlign = 'center'; g.fillStyle = ctx.ink
      g.font = `700 34px ${ctx.font}`
      g.fillText(card.team, -195, 14, 200); g.fillText(opp, 195, 14, 200)
      g.font = `${ctx.latinW} 92px ${ctx.font}`; g.fillStyle = color; g.fillText(score, 0, 32, 190)
      g.font = `700 26px ${ctx.font}`; g.fillStyle = r.win ? color : ctx.ink; g.globalAlpha *= 0.85; g.fillText(r.text.split(' ')[0], 0, -48)
      return
    }
    case 'date': {
      g.save(); shadow(); g.fillStyle = 'rgba(0,0,0,0.55)'; round(g, -w / 2, -h / 2, w, h, h / 2); g.fill(); g.restore()
      g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = `700 44px ${ctx.font}`; g.fillText(card.sub, 0, 15)
      return
    }
    case 'badge': {
      const label = e.label || 'MVP'
      if (e.look === 'stamp') {
        g.save(); g.strokeStyle = color; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 118, 0, Math.PI * 2); g.stroke()
        g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.stroke(); g.restore()
        g.textAlign = 'center'; g.fillStyle = color
        const fs = Math.min(84, 150 / Math.max(1, [...label].length) * 1.25)
        g.font = `900 ${fs}px ${ctx.font}`; g.fillText(label, 0, fs * 0.36, 170)
        return
      }
      if (e.look === 'tag') {
        g.save(); g.strokeStyle = color; g.lineWidth = 8; round(g, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, (h - 8) / 2); g.stroke(); g.restore()
        g.textAlign = 'center'; g.fillStyle = color; g.font = `900 72px ${ctx.font}`; g.fillText(label, 0, 26)
        return
      }
      g.save(); shadow(); g.fillStyle = color; round(g, -w / 2, -h / 2, w, h, h / 2); g.fill(); g.restore()
      g.textAlign = 'center'; g.fillStyle = inkOn(color); g.font = `900 72px ${ctx.font}`; g.fillText(label, 0, 26)
      return
    }
    case 'ball': {
      g.save(); shadow(); g.fillStyle = '#fbfaf6'; g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.fill(); g.restore()
      g.strokeStyle = color === ctx.accent && !e.color ? '#d6293b' : color; g.lineWidth = 7; g.lineCap = 'round'
      // two seams, each an arc of a circle centred off the ball, with stitches across it
      for (const side of [-1, 1]) {
        g.save(); g.scale(side, 1)
        g.lineWidth = 7; g.beginPath(); g.arc(150, 0, 112, Math.PI - 0.62, Math.PI + 0.62); g.stroke()
        g.lineWidth = 4
        for (let k = -3; k <= 3; k++) {
          const t = Math.PI + k * 0.17, x = 150 + Math.cos(t) * 112, y = Math.sin(t) * 112
          g.beginPath(); g.moveTo(x - 11, y - 7); g.lineTo(x + 11, y - 1); g.stroke()
        }
        g.restore()
      }
      return
    }
    case 'star': {
      g.save(); shadow(); g.fillStyle = color; g.beginPath()
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 42 : 100, t = -Math.PI / 2 + (i * Math.PI) / 5; g.lineTo(Math.cos(t) * r, Math.sin(t) * r) }
      g.closePath(); g.fill(); g.restore(); return
    }
    case 'crown': {
      g.save(); shadow(); g.fillStyle = color; g.beginPath()
      g.moveTo(-96, 60); g.lineTo(-100, -50); g.lineTo(-50, 0); g.lineTo(0, -80); g.lineTo(50, 0); g.lineTo(100, -50); g.lineTo(96, 60); g.closePath(); g.fill()
      g.fillRect(-96, 70, 192, 22); g.restore()
      g.fillStyle = inkOn(color); for (const x of [-100, 0, 100]) { g.beginPath(); g.arc(x, x ? -50 : -80, 11, 0, Math.PI * 2); g.fill() }
      return
    }
    case 'bolt': {
      g.save(); shadow(); g.fillStyle = color; g.beginPath()
      g.moveTo(20, -100); g.lineTo(-62, 14); g.lineTo(-6, 14); g.lineTo(-22, 100); g.lineTo(62, -16); g.lineTo(6, -16); g.closePath(); g.fill(); g.restore(); return
    }
    case 'flame': {
      g.save(); shadow(); g.fillStyle = color; g.beginPath()
      g.moveTo(0, 100); g.bezierCurveTo(-90, 96, -96, 10, -48, -36); g.bezierCurveTo(-40, -6, -24, 8, -10, 8); g.bezierCurveTo(-30, -40, -6, -80, 22, -100)
      g.bezierCurveTo(20, -50, 90, -30, 80, 30); g.bezierCurveTo(74, 80, 40, 100, 0, 100); g.closePath(); g.fill(); g.restore()
      g.fillStyle = 'rgba(255,240,180,0.85)'; g.beginPath(); g.moveTo(0, 92); g.bezierCurveTo(-40, 90, -46, 40, -16, 14); g.bezierCurveTo(-8, 34, 10, 40, 20, 26); g.bezierCurveTo(40, 50, 34, 90, 0, 92); g.fill()
      return
    }
    case 'heart': {
      g.save(); shadow(); g.fillStyle = color; g.beginPath()
      g.moveTo(0, 86); g.bezierCurveTo(-120, 10, -96, -94, -30, -90); g.bezierCurveTo(-10, -88, 0, -70, 0, -58); g.bezierCurveTo(0, -70, 10, -88, 30, -90)
      g.bezierCurveTo(96, -94, 120, 10, 0, 86); g.closePath(); g.fill(); g.restore(); return
    }
  }
}
