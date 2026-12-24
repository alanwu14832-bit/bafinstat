/**
 * How the scoreboard is laid out at a given width (2026-12-24): the approved drawings are a phone (390), an iPad held upright
 * (820), a computer (1192: the face-off beside the line score) and 大螢幕 (1600 × 900). Between them the plates, the field and the
 * gaps grow and shrink; the type stays in the site's nine sizes. 大螢幕 is one drawing made as large as the screen allows, type
 * and all: it is read from the other side of a field.
 *
 * What stands on the board stands in the page's column: `px`, `headP` and `pr` are the line the cards' own words begin and end on
 * (index.css --page-x + --card-x), and on a wide screen, where the cards stop at --content-max, the board's ground goes on and
 * its content does not (`inset`).
 */
export interface BoardSize {
  /** `side`: the line score and the last line stand beside the face-off */
  layout: 'stack' | 'side'
  /** `inset`: the room left of the column on a wide screen; `pr`: from the end of the line score to the board's right edge */
  w: number; faceW: number; inset: number; pr: number
  /** 大螢幕's own scale, 1 = 1600 × 900 (0: the page's board) */
  wall: number
  head: number; headF: number; headP: number
  /** the face-off: its height, the two plates and what stands over and under them, the field, the lamps */
  top: number; pw: number; ph: number; pf: number; px: number; py: number; name: number; ny: number; lab: number; mk: number; my: number
  inn: number; iy: number; fy: number; fw: number; lampY: number; lampF: number; lampD: number; gap: number; group: number
  /** the line score: a cell (`cw` is the least it may be), R, H and E, the heads, the marks */
  ls: number; lsP: number; lsT: number; cw: number; cg: number; ch: number; cf: number; rw: number; rf: number; hw: number; hf: number; lh: number; lhF: number; mark: number
  /** the last line, and the K cards on it */
  line: number; who: number; what: number; back: number; lp: number; kw: number; kh: number; kf: number
  r: number; win: number; winF: number
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const round = <T extends Record<string, number>>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)])) as T

/** Where the cards' words begin (index.css --page-x + --card-x), by the window's width; and how far --content-max stands in. */
const edgeOf = (win: number) => (win >= 1024 ? 40 : win >= 768 ? 34 : 20)
const CARD_X = 24, COLUMN = 1280
function phone(w: number): BoardSize {
  const small = w < 350, pw = small ? 72 : 88, ph = small ? 88 : 104, px = 20
  const fw = clamp(w - 2 * (px + pw) + 8, 120, 200), more = Math.max(0, (fw - 182) * 0.92)
  return {
    layout: 'stack', w, faceW: w, inset: 0, pr: px, wall: 0,
    ...round({ head: 40, headF: 14, headP: px, top: 236 + more, pw, ph, pf: small ? 60 : 88, px, py: 46 + (104 - ph) / 2 + more / 2, name: 20, ny: 11, lab: 14, mk: 28, my: 160 + more / 2, inn: 17, iy: 11,
      fy: 32 + Math.max(0, (182 - fw) * 0.46), fw, lampY: 208 + more, lampF: 12, lampD: 9, gap: 5, group: 13,
      ls: 110, lsP: px, lsT: 6, cw: 18, cg: 3, ch: 34, cf: 20, rw: small ? 34 : 42, rf: 28, hw: small ? 24 : 28, hf: 17, lh: 22, lhF: 12, mark: 24,
      line: 64, who: 20, what: 17, back: 14, lp: px, kw: 28, kh: 38, kf: 20, r: 4, win: 60, winF: 40 }),
  }
}
function tablet(w: number, px: number): BoardSize {
  const k = clamp(w / 820, 0.73, 1.2), pw = 232 * k, fw = clamp(w - 2 * (px + pw) - 40, 170, 260), more = (fw - 240) * 0.92
  return {
    layout: 'stack', w, faceW: w, inset: 0, pr: px, wall: 0,
    ...round({ head: 44, headF: 14, headP: px, top: 332 + more, pw, ph: 188 + more, pf: 136, px, py: 62, name: 28, ny: 12, lab: 14, mk: 36, my: 262 + more, inn: 28, iy: 10, fy: 50, fw, lampY: 290 + more, lampF: 14, lampD: 11, gap: 6, group: 16,
      ls: 162, lsP: px, lsT: 16, cw: 28, cg: 5, ch: 48, cf: 28, rw: 88, rf: 40, hw: 56, hf: 20, lh: 28, lhF: 14, mark: 36, line: 76, who: 28, what: 20, back: 17, lp: px, kw: 36, kh: 48, kf: 28, r: 5, win: 72, winF: 40 }),
  }
}
function computer(w: number, px: number): BoardSize {
  const k = clamp(w / 1192, 0.845, 1.2), faceW = Math.round(640 * k), inset = Math.round(Math.max(0, (w - COLUMN) / 2 - (px - CARD_X))), tight = k < 0.95
  return {
    layout: 'side', w, faceW, inset, pr: px + inset, wall: 0,
    ...round({ head: 44, headF: 14, headP: px + inset, top: 306 * k, pw: 184 * k, ph: 176 * k, pf: 136, px, py: 62 * k + (k < 1 ? 6 : 0), name: 28, ny: 12, lab: 14, mk: 32, my: 250 * k + (k < 1 ? 4 : 0), inn: 20, iy: 18, fy: 54 * k, fw: 196 * k, lampY: 264 * k, lampF: 14, lampD: 11, gap: 6, group: 16,
      ls: 194 * k, lsP: tight ? 20 : 32, lsT: 16 * k, cw: 19, cg: 4, ch: 58 * k, cf: 28, rw: tight ? 60 : 72, rf: 40, hw: tight ? 34 : 44, hf: 20, lh: 28, lhF: 14, mark: 32, line: 112 * k, who: 28, what: 20, back: 17, lp: tight ? 20 : 32, kw: 36, kh: 48, kf: 28, r: 5, win: 72, winF: 40 }),
  }
}
/** From this scale on 大螢幕 is one screen, the photo card over its lower half and all (a 720 px projector: 0.8, an iPad mini on its side:
 *  0.7); on a smaller one, a phone on its side, 本打席 follows under the board and the card has the phone's own words. */
export const WALL_FROM = 0.6
/** 大螢幕: 1600 × 900 made as large as the screen allows; a screen that is taller than that gives the rest to the plates. */
function wall(w: number, h: number): BoardSize {
  const k = Math.min(w / 1600, h / 900), spare = Math.max(0, h - 900 * k), type = (px: number) => Math.max(12, px * k), up = spare * 0.62
  return {
    layout: 'stack', w, faceW: w, inset: 0, pr: Math.round(72 * k), wall: k,
    // (a phone on its side: the way out is 36 px high and stood on the team's name)
    ...round({ head: k < WALL_FROM ? 40 : 60 * k, headF: type(20), headP: 72 * k, top: 500 * k + up, pw: 330 * k, ph: 330 * k + up, pf: Math.min(320 * k + up * 0.8, 380 * k), px: 72 * k, py: 92 * k, name: 60 * k, ny: 6 * k, lab: type(28), mk: 56 * k, my: 431 * k + up, inn: 40 * k, iy: 14 * k,
      fy: 54 * k + up * 0.3, fw: 420 * k + up * 0.4, lampY: 456 * k + up, lampF: type(28), lampD: 20 * k, gap: 9 * k, group: 30 * k,
      ls: 232 * k + spare * 0.22, lsP: 72 * k, lsT: 16 * k, cw: 40 * k, cg: 9 * k, ch: 78 * k + spare * 0.1, cf: 60 * k, rw: 118 * k, rf: 60 * k, hw: 84 * k, hf: 40 * k, lh: 36 * k, lhF: type(20), mark: 64 * k,
      line: 108 * k + spare * 0.16, who: 40 * k, what: type(28), back: type(28), lp: 72 * k, kw: 60 * k, kh: 78 * k, kf: 48 * k, r: 8 * k, win: 136 * k, winF: 88 * k }),
  }
}

/** A phone on its side: the phone's own board with the face-off in the middle, or the plates alone would fill the screen. */
function sideways(w: number, edge: number): BoardSize {
  return { ...phone(390), w, faceW: w, px: Math.round(clamp((w - 450) / 2, 20, 280)), headP: edge, lsP: edge, lp: edge, pr: edge }
}

/** The board's layout for its width; `big`: 大螢幕, for the whole screen (held upright it is the page's board, on a dark ground);
 *  `short`: hardly any height (a phone on its side); `win`: the window's width, which the page's own margins go by. */
export function boardSize(w: number, big?: { h: number }, short = false, win = w): BoardSize {
  if (big && w >= big.h) return wall(w, big.h)
  const edge = edgeOf(win || 390)
  if (short && w >= 600 && w < 1000) return sideways(w, edge)
  return w >= 1000 ? computer(w, edge) : w >= 600 ? tablet(w, edge) : phone(w || 390)
}
export const boardHeight = (s: BoardSize) => s.head + (s.layout === 'side' ? s.top : s.top + s.ls + s.line)

/**
 * 照片卡 (a home run, a walk-off) on a phone: the card lies over 本打席, which begins low on the screen, and the tab bar covers its end
 * (2026-12-24: 「陳奎佑 99」 and what he hit stood behind the tabs, so nothing on the screen said it was a home run). `room`: from the
 * board's foot to the tab bar. Where that is too little the card reaches up over the board's last line, then over the line score,
 * never over the two scores: by `lift`; `seen` is how much of it stands clear of the tabs.
 */
const CARD_MIN = 228
export function cardRoom(s: BoardSize, room: number): { lift: number; seen: number } {
  const lift = s.layout === 'side' || room >= CARD_MIN ? 0 : room + s.line >= CARD_MIN ? s.line : s.line + s.ls
  return { lift, seen: Math.max(128, Math.round(room + lift)) }
}

/** The largest of the sizes a team's name fits in (a Chinese character is as wide as its size, a Latin one a little over half). */
export function nameSize(name: string, room: number, sizes: number[]): number {
  const em = [...name].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 1 : c === ' ' ? 0.28 : /[A-Z0-9]/.test(c) ? 0.66 : 0.54), 0)
  return sizes.find((s) => em * s <= room) ?? sizes.at(-1)!
}
