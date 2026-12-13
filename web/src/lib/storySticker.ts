/**
 * IG 貼紙 (2026-12-13, the user's ask after Strava's story sharing): the card's numbers alone on a transparent ground, to
 * be copied and pasted into an Instagram story over the reader's own photo or video — there the pasted picture is a
 * sticker that can be moved and sized. (Strava hands its sticker to Instagram through the app-only story API; a web
 * page cannot, so the clipboard is the way in.) Three shapes, three tones; nothing here reads a photo.
 */
import type { StoryCard, StoryStat } from '../data/storyCard'

export type StickerKind = 'numbers' | 'score' | 'line'
export type StickerTone = 'plate' | 'light' | 'dark'
export interface StickerLook { kind: StickerKind; tone: StickerTone }
export const STICKER_KIND_LABEL: Record<StickerKind, string> = { numbers: '三個數字', score: '比分牌', line: '一行成績' }
export const STICKER_TONE_LABEL: Record<StickerTone, string> = { plate: '深色底板', light: '白字', dark: '深色字' }
export const STICKER_KINDS: StickerKind[] = ['numbers', 'score', 'line']
export const STICKER_TONES: StickerTone[] = ['plate', 'light', 'dark']
export const defaultSticker = (): StickerLook => ({ kind: 'numbers', tone: 'plate' })

/** 「勝 8:5」 + 「vs 長安國中」 → the two sides, ours first; null when the card is not one game's. */
export function stickerScore(card: Pick<StoryCard, 'result' | 'title' | 'team'>): { us: string; them: string; our: number; their: number; tag: string; win: boolean } | null {
  const m = /(\d+)\s*[:：]\s*(\d+)/.exec(card.result?.text ?? '')
  if (!m || !card.result) return null
  const them = card.title.replace(/^vs\.?\s*/i, '').trim()
  if (!them) return null
  return { us: card.team, them, our: Number(m[1]), their: Number(m[2]), tag: card.result.text.replace(m[0], '').trim(), win: card.result.win }
}
/** The shapes this card can make: 比分牌 needs a game's score, 一行成績 a line to write. */
export function stickerKinds(card: StoryCard): StickerKind[] {
  return STICKER_KINDS.filter((k) => (k === 'score' ? !!stickerScore(card) : k === 'line' ? !!card.statLine.trim() : card.big.length > 0))
}
export function readSticker(raw: unknown): StickerLook {
  const r = (raw ?? {}) as Partial<StickerLook>
  return { kind: STICKER_KINDS.includes(r.kind as StickerKind) ? (r.kind as StickerKind) : 'numbers', tone: STICKER_TONES.includes(r.tone as StickerTone) ? (r.tone as StickerTone) : 'plate' }
}
/** The look as this card can show it (a 比分牌 kept from a game card, opened on a season card, falls to the first it has). */
export function stickerFor(card: StoryCard, look: StickerLook): StickerLook {
  const kinds = stickerKinds(card)
  return { ...look, kind: kinds.includes(look.kind) ? look.kind : kinds[0] ?? 'numbers' }
}

export interface StickerDraw { accent: string; /** the card's font stack (lib/storyImage cardFace) */ font: string; mark?: CanvasImageSource | null }
const PAD = 44, W = 920
const PLATE = 'rgba(14, 17, 22, 0.86)'

/**
 * Draws the sticker on `c` (sized to fit, transparent outside it). The plate tone carries its own dark ground; the
 * other two are bare text with a soft edge of the opposite colour, so they read on a bright or a dark photo.
 */
export function drawSticker(c: HTMLCanvasElement, card: StoryCard, look: StickerLook, o: StickerDraw): boolean {
  const { kind, tone } = stickerFor(card, look)
  const ink = tone === 'dark' ? '#14171c' : '#ffffff'
  const muted = tone === 'dark' ? 'rgba(20, 23, 28, 0.72)' : 'rgba(255, 255, 255, 0.78)'
  const edge = tone === 'dark' ? 'rgba(255, 255, 255, 0.9)' : 'rgba(0, 0, 0, 0.6)'
  const F = o.font
  const score = kind === 'score' ? stickerScore(card) : null
  const stats: StoryStat[] = card.big.slice(0, 3)
  const H = kind === 'line' ? 150 : kind === 'score' ? 370 : 400
  const g = c.getContext('2d')
  if (!g) return false
  const font = (size: number, weight = 700) => `${weight} ${size}px ${F}`
  const fit = (s: string, size: number, max: number, weight = 700) => { g.font = font(size, weight); const w = g.measureText(s).width; return w > max ? Math.max(12, Math.floor(size * max / w)) : size }
  const say = (s: string, x: number, y: number, size: number, color: string, weight = 700, align: CanvasTextAlign = 'left') => {
    g.font = font(size, weight); g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(s, x, y)
  }
  const round = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h) }
  // (一行成績 is only as wide as its words)
  const NAME = 62, LINE = 58, GAP = 36
  const lineW = (() => {
    if (kind !== 'line') return W
    g.font = font(NAME, 900); const nw = g.measureText(card.name).width
    g.font = font(LINE); return Math.min(W, Math.ceil(nw + GAP + g.measureText(card.statLine).width + (PAD + 8) * 2))
  })()
  c.width = lineW; c.height = H
  g.clearRect(0, 0, lineW, H)
  if (tone === 'plate') {
    g.fillStyle = PLATE; round(0, 0, lineW, H, kind === 'line' ? H / 2 : 44); g.fill()
    if (kind !== 'line') { g.save(); round(0, 0, W, H, 44); g.clip(); g.fillStyle = o.accent; g.fillRect(0, 0, W, 12); g.restore() }
  } else { g.shadowColor = edge; g.shadowBlur = 16 }

  if (kind === 'line') {
    // 「林昱丞  2-4 1HR 3RBI」 on one pill
    const nameSize = fit(card.name, NAME, W * 0.34, 900)
    g.font = font(nameSize, 900)
    const nw = g.measureText(card.name).width
    const lineSize = fit(card.statLine, LINE, lineW - (PAD + 8) * 2 - nw - GAP)
    say(card.name, PAD + 8, H / 2 + nameSize * 0.36, nameSize, ink, 900)
    say(card.statLine, PAD + 8 + nw + GAP, H / 2 + lineSize * 0.36, lineSize, tone === 'plate' ? o.accent : ink)
    return true
  }
  // the head: our mark, who, and what this is of
  let x = PAD
  if (o.mark) { g.save(); g.shadowColor = 'transparent'; g.drawImage(o.mark, PAD, 44, 84, 84); g.restore(); x += 104 }
  if (kind === 'score' && score) {
    const head = [score.tag, card.sub].filter(Boolean).join('・')
    say(head, x, 100, fit(head, 36, W - x - PAD, 600), muted, 600)
    const mid = W / 2, y = 300, side = mid - PAD - 110
    const big = 150
    say(String(score.our), mid - 56, y, big, score.win ? (tone === 'plate' ? o.accent : ink) : ink, 800, 'right')
    say(':', mid, y - 22, 96, muted, 700, 'center')
    say(String(score.their), mid + 56, y, big, ink, 800, 'left')
    g.font = font(big, 800)
    const ow = g.measureText(String(score.our)).width, tw = g.measureText(String(score.their)).width
    const room = (w: number) => Math.max(120, side - w + 54)
    say(score.us, mid - 56 - ow - 28, y - 36, fit(score.us, 50, room(ow), 800), ink, 800, 'right')
    say(score.them, mid + 56 + tw + 28, y - 36, fit(score.them, 50, room(tw), 800), ink, 800, 'left')
    return true
  }
  const nameSize = fit(card.name, 68, W - x - PAD, 900)
  say(card.name, x, 88, nameSize, ink, 900)
  const under = [card.role, card.title].filter(Boolean).join('・')
  say(under, x, 132, fit(under, 30, W - x - PAD, 500), muted, 500)
  // up to three numbers, each over its name
  const n = Math.max(1, stats.length), col = (W - PAD * 2) / n
  stats.forEach((s, i) => {
    const cx = PAD + col * i + col / 2
    say(s.value, cx, 290, fit(s.value, 124, col - 24, 800), i === 0 && tone === 'plate' ? o.accent : ink, 800, 'center')
    say(s.label, cx, 344, fit(s.label, 34, col - 16, 600), muted, 600, 'center')
  })
  return true
}
