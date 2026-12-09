/**
 * 限時動態 數據圖形: charts drawn from the records as stickers — 本場打席 (a chip per plate appearance), 落點圖 (the field in
 * slices), 逐局用球數 (a bar per inning), 好壞球比例 (a ring) and 逐局比分 (the line score). Each draws centred at (0, 0)
 * in the card's font stack and says its size, so it can be placed, sized and turned like any sticker.
 */
import type { PaTone, StoryCard, StoryCharts } from '../data/storyCard'
import { FIELD_ZONES } from '../data/pregame'
import type { GraphicName } from './storyExtras'

export const GRAPHIC_LABEL: Record<GraphicName, string> = { pa: '本場打席', spray: '落點圖', innings: '逐局用球數', strikes: '好壞球比例', linescore: '逐局比分' }
/** The charts this card has the records for. */
export function graphicsFor(card: Pick<StoryCard, 'charts'> | null | undefined): Array<{ name: GraphicName; label: string }> {
  const c = card?.charts
  if (!c) return []
  const has: Record<GraphicName, boolean> = { pa: !!c.pa?.length, spray: !!c.spray, innings: !!c.innings?.length, strikes: !!c.strikes && c.strikes.strikes + c.strikes.balls > 0, linescore: !!c.line }
  return (Object.keys(GRAPHIC_LABEL) as GraphicName[]).filter((n) => has[n]).map((name) => ({ name, label: GRAPHIC_LABEL[name] }))
}

export interface GraphicLook { font: string; latinW: number; ink: string; accent: string }
type G = CanvasRenderingContext2D
const HEX = /^#?([0-9a-f]{6})$/i
const alpha = (hex: string, a: number) => { const m = HEX.exec(hex); if (!m) return hex; const n = parseInt(m[1], 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})` }
const light = (hex: string) => { const m = HEX.exec(hex); if (!m) return false; const n = parseInt(m[1], 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 }
const onto = (hex: string) => (light(hex) ? '#141517' : '#ffffff')
function round(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, r)
  else g.rect(x, y, w, h)
}
function say(g: G, s: string, x: number, y: number, size: number, color: string, font: string, weight: number, align: CanvasTextAlign = 'center', max?: number) {
  g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'
  g.fillText(s, x, y, max)
}
/** a plate behind a chart so it reads over a photo */
function plate(g: G, w: number, h: number) {
  g.save(); g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 24; g.fillStyle = 'rgba(12,13,15,0.62)'; round(g, -w / 2, -h / 2, w, h, 28); g.fill(); g.restore()
}

/** A chart's size before any drawing (the editor sizes a new one to fit the card). */
export function graphicSize(name: GraphicName, charts: StoryCharts | undefined): { w: number; h: number } | null {
  return storyGraphic({} as CanvasRenderingContext2D, name, charts, { font: '', latinW: 700, ink: '#fff', accent: '#fff' }, '#fff', false)
}
/** Draws chart `name` centred at (0, 0) (when `draw`) and returns its size; null when the card has no records for it. */
export function storyGraphic(g: G, name: GraphicName, charts: StoryCharts | undefined, look: GraphicLook, color: string, draw: boolean): { w: number; h: number } | null {
  if (!charts) return null
  switch (name) {
    case 'pa': return charts.pa?.length ? paChips(g, charts.pa, look, color, draw) : null
    case 'spray': return charts.spray ? spray(g, charts.spray, look, color, draw) : null
    case 'innings': return charts.innings?.length ? innings(g, charts.innings, look, color, draw) : null
    case 'strikes': return charts.strikes && charts.strikes.strikes + charts.strikes.balls ? ring(g, charts.strikes, look, color, draw) : null
    case 'linescore': return charts.line ? lineScore(g, charts.line, look, color, draw) : null
  }
}

const TONE: Record<PaTone, (accent: string) => string> = {
  hr: (a) => a, hit: (a) => a, walk: () => '#7fb2ff', k: () => '#ff6b5e', reach: () => '#9be07a', out: () => 'rgba(255,255,255,0.16)',
}
function paChips(g: G, pa: NonNullable<StoryCharts['pa']>, look: GraphicLook, color: string, draw: boolean) {
  const S = 120, GAP = 16, per = Math.min(6, pa.length), rows = Math.ceil(pa.length / per)
  const w = per * S + (per - 1) * GAP + 56, h = rows * (S + 48) + 40
  if (!draw) return { w, h }
  plate(g, w, h)
  pa.forEach((p, i) => {
    const r = Math.floor(i / per), c = i % per, inRow = Math.min(per, pa.length - r * per)
    const x = -((inRow * S + (inRow - 1) * GAP) / 2) + c * (S + GAP), y = -h / 2 + 28 + r * (S + 48)
    const fill = TONE[p.tone](color)
    g.save()
    if (p.tone === 'hr') { g.shadowColor = alpha(color, 0.8); g.shadowBlur = 26 }
    g.fillStyle = fill; round(g, x, y, S, S, 24); g.fill()
    g.restore()
    if (p.tone === 'out') { g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; round(g, x + 1.5, y + 1.5, S - 3, S - 3, 22); g.stroke() }
    const ink = p.tone === 'out' ? '#ffffff' : onto(fill.startsWith('#') ? fill : '#000000')
    say(g, p.text, x + S / 2, y + S / 2 + 16, p.text.length > 2 ? 34 : 44, ink, look.font, 800, 'center', S - 12)
    say(g, `${p.inning} 局`, x + S / 2, y + S + 32, 24, 'rgba(255,255,255,0.75)', look.font, 600)
  })
  return { w, h }
}

/** the field's slices: five outfield arcs and four infield ones round home plate, the mound in the middle */
function spray(g: G, sp: NonNullable<StoryCharts['spray']>, look: GraphicLook, color: string, draw: boolean) {
  const R = 380, r = 220, w = R * 2 * Math.sin(Math.PI / 4) + 120, h = R + 150
  if (!draw) return { w, h }
  plate(g, w, h)
  const hx = 0, hy = h / 2 - 50        // home plate
  const max = Math.max(1, ...FIELD_ZONES.map((z) => sp.n[z]))
  const tint = (n: number) => (n ? alpha(color, 0.25 + 0.7 * (n / max)) : 'rgba(255,255,255,0.08)')
  const deg = (d: number) => (d * Math.PI) / 180
  const slice = (a0: number, a1: number, r0: number, r1: number, n: number, hits: number, roomy: boolean) => {
    g.beginPath(); g.arc(hx, hy, r1, deg(a0), deg(a1)); g.arc(hx, hy, r0, deg(a1), deg(a0), true); g.closePath()
    g.fillStyle = tint(n); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.stroke()
    if (!n) return
    const mid = deg((a0 + a1) / 2), rr = (r0 + r1) / 2
    const x = hx + Math.cos(mid) * rr, y = hy + Math.sin(mid) * rr
    const ink = n / max > 0.45 ? onto(color) : '#ffffff'
    // (the narrow infield slices hold the count only)
    say(g, String(n), x, y + (roomy && hits ? 4 : 13), roomy ? 40 : 36, ink, look.font, look.latinW)
    if (hits && roomy) say(g, `${hits} 安`, x, y + 34, 22, ink, look.font, 600)
  }
  // outfield: LF … RF from -135° to -45°
  const out = ['LF', 'LCF', 'CF', 'RCF', 'RF'] as const
  out.forEach((z, i) => slice(-135 + i * 18, -135 + (i + 1) * 18, r, R, sp.n[z], sp.h[z], true))
  const inf = ['3B', 'SS', '2B', '1B'] as const
  inf.forEach((z, i) => slice(-135 + i * 22.5, -135 + (i + 1) * 22.5, 64, r, sp.n[z], sp.h[z], false))
  // the mound (pitcher and catcher)
  g.beginPath(); g.arc(hx, hy, 58, 0, Math.PI * 2); g.fillStyle = tint(sp.n.P); g.fill()
  if (sp.n.P) say(g, String(sp.n.P), hx, hy + 12, 34, sp.n.P / max > 0.45 ? onto(color) : '#ffffff', look.font, look.latinW)
  say(g, `${sp.title}・${sp.total} 球`, 0, -h / 2 + 50, 30, '#ffffff', look.font, 700)
  return { w, h }
}

function innings(g: G, inn: NonNullable<StoryCharts['innings']>, look: GraphicLook, color: string, draw: boolean) {
  const BW = 70, GAP = 26, H = 260, bars = inn.length * (BW + GAP) - GAP, w = Math.max(400, bars + 80), h = H + 170
  if (!draw) return { w, h }
  plate(g, w, h)
  const max = Math.max(...inn.map((x) => x.pitches), 1)
  const base = h / 2 - 60
  say(g, `逐局用球數・共 ${inn.reduce((a, x) => a + x.pitches, 0)} 球`, 0, -h / 2 + 48, 30, '#ffffff', look.font, 700)
  inn.forEach((x, i) => {
    const bx = -bars / 2 + i * (BW + GAP), bh = (x.pitches / max) * H, sh = (x.strikes / max) * H
    g.fillStyle = 'rgba(255,255,255,0.22)'; round(g, bx, base - bh, BW, bh, 10); g.fill()
    g.fillStyle = color; round(g, bx, base - sh, BW, sh, 10); g.fill()
    say(g, String(x.pitches), bx + BW / 2, base - bh - 14, 34, '#ffffff', look.font, look.latinW)
    say(g, String(x.inning), bx + BW / 2, base + 40, 28, 'rgba(255,255,255,0.8)', look.font, 600)
  })
  return { w, h }
}

function ring(g: G, s: NonNullable<StoryCharts['strikes']>, look: GraphicLook, color: string, draw: boolean) {
  const R = 150, T = 40, w = R * 2 + 80, h = R * 2 + 150
  if (!draw) return { w, h }
  plate(g, w, h)
  const share = s.strikes / Math.max(1, s.strikes + s.balls), cy = -20
  g.lineCap = 'round'; g.lineWidth = T
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(0, cy, R - T / 2, 0, Math.PI * 2); g.stroke()
  g.strokeStyle = color; g.beginPath(); g.arc(0, cy, R - T / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share); g.stroke()
  say(g, `${Math.round(share * 100)}%`, 0, cy + 26, 84, '#ffffff', look.font, look.latinW)
  say(g, '好球率', 0, cy + 66, 26, 'rgba(255,255,255,0.75)', look.font, 600)
  say(g, `${s.strikes} 好球・${s.balls} 壞球`, 0, h / 2 - 34, 28, '#ffffff', look.font, 600)
  return { w, h }
}

function lineScore(g: G, line: NonNullable<StoryCharts['line']>, look: GraphicLook, color: string, draw: boolean) {
  const NAME = 190, CELL = 58, RHE = 66, ROW = 78, HEAD = 56, PAD = 24
  const w = PAD * 2 + NAME + line.innings * CELL + 3 * RHE, h = PAD * 2 + HEAD + ROW * 2
  if (!draw) return { w, h }
  plate(g, w, h)
  const x0 = -w / 2 + PAD, y0 = -h / 2 + PAD
  const cx = (i: number) => x0 + NAME + i * CELL + CELL / 2
  const rx = (i: number) => x0 + NAME + line.innings * CELL + i * RHE + RHE / 2
  for (let i = 0; i < line.innings; i++) say(g, String(i + 1), cx(i), y0 + 38, 26, 'rgba(255,255,255,0.6)', look.font, 600)
  ;['R', 'H', 'E'].forEach((t, i) => say(g, t, rx(i), y0 + 38, 26, 'rgba(255,255,255,0.6)', look.font, 700))
  ;[line.away, line.home].forEach((side, k) => {
    const y = y0 + HEAD + k * ROW
    if (side.us) { g.fillStyle = alpha(color, 0.18); round(g, x0 - 8, y + 4, w - PAD * 2 + 16, ROW - 8, 14); g.fill() }
    say(g, side.name, x0 + 6, y + 50, 30, side.us ? color : '#ffffff', look.font, 800, 'left', NAME - 16)
    side.runs.forEach((v, i) => say(g, v === null ? '–' : String(v), cx(i), y + 50, 34, v ? '#ffffff' : 'rgba(255,255,255,0.55)', look.font, look.latinW))
    ;[side.r, side.h, side.e].forEach((v, i) => say(g, String(v), rx(i), y + 50, 38, i === 0 ? (side.us ? color : '#ffffff') : '#ffffff', look.font, 800))
  })
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2
  g.beginPath(); g.moveTo(x0 + NAME + line.innings * CELL + 4, y0 + 8); g.lineTo(x0 + NAME + line.innings * CELL + 4, y0 + HEAD + ROW * 2 - 8); g.stroke()
  return { w, h }
}
