/**
 * The arithmetic of 自動去背 (lib/cutout.ts), kept apart so it can be tested without a browser: the model's raw output
 * turned into an alpha mask, and the box round what is left of the photo.
 */

/** The model's output (any range) as alpha 0–255, stretched so the clearest background is 0 and the clearest subject 255. */
export function toAlpha(raw: ArrayLike<number>): Uint8ClampedArray | null {
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < raw.length; i++) { const v = raw[i]; if (v < lo) lo = v; if (v > hi) hi = v }
  if (!(hi - lo > 1e-6)) return null
  const out = new Uint8ClampedArray(raw.length), k = 255 / (hi - lo)
  for (let i = 0; i < raw.length; i++) out[i] = (raw[i] - lo) * k
  return out
}

/** The box round the pixels at least `min` opaque in RGBA data (null when nothing is left), with `pad` pixels round it. */
export function alphaBounds(rgba: ArrayLike<number>, w: number, h: number, min = 24, pad = 0): { x: number; y: number; w: number; h: number } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rgba[(y * w + x) * 4 + 3] >= min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return null
  const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad)
  return { x, y, w: Math.min(w, x1 + 1 + pad) - x, h: Math.min(h, y1 + 1 + pad) - y }
}

/** A photo's size brought within `max` on its longer side (the cut-out is made at this size). */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h, 1))
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}

/**
 * The model's mask cleaned up for a person with a bat or glove (the subject, whole, and nothing else):
 * 1. contrast: a faint haze (alpha below ~25 %) goes, the clearly-subject (above ~75 %) becomes solid, the edge between stays soft;
 * 2. leftovers: the solid parts are grouped by touch (4-neighbour); the biggest is the subject, and only parts at least 8 % of
 *    its size stay (a bat held in a hand touches the hand, so it stays with him) — a far-off scrap of background goes, with the
 *    soft edge round it;
 * 3. holes: small enclosed gaps inside the subject (a dark logo read as background) are filled; a real gap that reaches the
 *    edge of the picture, or a large one (between an arm and the body), stays.
 */
export function refineAlpha(alpha: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const n = w * h, out = new Uint8ClampedArray(n)
  for (let i = 0; i < n; i++) { const a = alpha[i]; out[i] = a <= 64 ? 0 : a >= 191 ? 255 : (a - 64) * 2 }
  // 2. the solid parts, grouped
  const label = new Int32Array(n).fill(-1), sizes: number[] = [], stack = new Int32Array(n)
  for (let s = 0; s < n; s++) {
    if (out[s] < 128 || label[s] >= 0) continue
    const id = sizes.length; let top = 0, size = 0
    stack[top++] = s; label[s] = id
    while (top) {
      const p = stack[--top]; size++
      const x = p % w, y = (p - x) / w
      if (x > 0 && label[p - 1] < 0 && out[p - 1] >= 128) { label[p - 1] = id; stack[top++] = p - 1 }
      if (x < w - 1 && label[p + 1] < 0 && out[p + 1] >= 128) { label[p + 1] = id; stack[top++] = p + 1 }
      if (y > 0 && label[p - w] < 0 && out[p - w] >= 128) { label[p - w] = id; stack[top++] = p - w }
      if (y < h - 1 && label[p + w] < 0 && out[p + w] >= 128) { label[p + w] = id; stack[top++] = p + w }
    }
    sizes.push(size)
  }
  if (!sizes.length) return out
  const biggest = Math.max(...sizes), keep = sizes.map((s) => s >= biggest * 0.08)
  // the kept parts, grown by a few pixels: the soft edge next to them stays, the rest of the soft pixels go
  const kept = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (label[i] >= 0 && keep[label[i]]) kept[i] = 1
  const R = Math.max(2, Math.round(Math.max(w, h) / 170))
  const near = dilate(kept, w, h, R)
  for (let i = 0; i < n; i++) if (label[i] >= 0 ? !keep[label[i]] : !near[i]) out[i] = 0
  // 3. small enclosed holes
  const seen = new Uint8Array(n), hole: number[] = []
  for (let s = 0; s < n; s++) {
    if (out[s] >= 128 || seen[s]) continue
    let top = 0, edge = false; hole.length = 0
    stack[top++] = s; seen[s] = 1
    while (top) {
      const p = stack[--top]; hole.push(p)
      const x = p % w, y = (p - x) / w
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true
      if (x > 0 && !seen[p - 1] && out[p - 1] < 128) { seen[p - 1] = 1; stack[top++] = p - 1 }
      if (x < w - 1 && !seen[p + 1] && out[p + 1] < 128) { seen[p + 1] = 1; stack[top++] = p + 1 }
      if (y > 0 && !seen[p - w] && out[p - w] < 128) { seen[p - w] = 1; stack[top++] = p - w }
      if (y < h - 1 && !seen[p + w] && out[p + w] < 128) { seen[p + w] = 1; stack[top++] = p + w }
    }
    if (!edge && hole.length < biggest * 0.004) for (const p of hole) out[p] = 255
  }
  return out
}

/** A 0/1 mask grown by `r` pixels (a square, done as two passes of running maxima). */
function dilate(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(m.length), out = new Uint8Array(m.length)
  for (let y = 0; y < h; y++) {
    let last = -Infinity
    for (let x = 0; x < w; x++) { if (m[y * w + x]) last = x; if (x - last <= r) tmp[y * w + x] = 1 }
    last = Infinity
    for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) last = x; if (last - x <= r) tmp[y * w + x] = 1 }
  }
  for (let x = 0; x < w; x++) {
    let last = -Infinity
    for (let y = 0; y < h; y++) { if (tmp[y * w + x]) last = y; if (y - last <= r) out[y * w + x] = 1 }
    last = Infinity
    for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) last = y; if (last - y <= r) out[y * w + x] = 1 }
  }
  return out
}

/** One pass of a box blur, along the rows (`step` 1) or the columns (`step` w), radius r, in place via `tmp`. */
function boxPass(a: Float32Array, tmp: Float32Array, w: number, h: number, r: number, rows: boolean) {
  const n = rows ? w : h, lines = rows ? h : w, d = 2 * r + 1
  for (let l = 0; l < lines; l++) {
    const at = (i: number) => (rows ? l * w + i : i * w + l)
    let sum = 0
    for (let i = -r; i <= r; i++) sum += a[at(Math.min(n - 1, Math.max(0, i)))]
    for (let i = 0; i < n; i++) {
      tmp[at(i)] = sum / d
      sum += a[at(Math.min(n - 1, i + r + 1))] - a[at(Math.max(0, i - r))]
    }
  }
  a.set(tmp)
}
/** A blur close to a Gaussian (three box passes each way). */
export function blurAlpha(a: Float32Array, w: number, h: number, r: number) {
  const k = Math.max(1, Math.round(r / 1.7))
  const tmp = new Float32Array(a.length)
  for (let p = 0; p < 3; p++) { boxPass(a, tmp, w, h, k, true); boxPass(a, tmp, w, h, k, false) }
}

/**
 * 球員卡照片's front photo (2026-12-05, the user's ask: the whole person kept "with a little of what is around him,
 * softly fading out", not a hard cut-out): the subject's mask (0–255) grown and softened into a halo. `amount` 0 keeps
 * the mask as it is, 1 is the widest halo (about 9% of the picture's longer side). The subject itself stays solid
 * (the result is never below the mask), and everything fades to nothing near the picture's own edges, so where the
 * photo cuts him off no hard line shows.
 */
export function featherAlpha(mask: ArrayLike<number>, w: number, h: number, amount: number): Float32Array {
  const out = new Float32Array(w * h)
  for (let i = 0; i < out.length; i++) out[i] = mask[i] / 255
  const a = Math.min(1, Math.max(0, amount))
  if (a > 0) {
    const side = Math.max(w, h)
    const grow = new Float32Array(out)
    // grow: blur, then lift what the blur reached (a soft dilation)
    blurAlpha(grow, w, h, side * 0.05 * a)
    for (let i = 0; i < grow.length; i++) grow[i] = Math.min(1, grow[i] * 2.6)
    // soften the grown edge
    blurAlpha(grow, w, h, side * 0.04 * a)
    for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], grow[i])
    // fade out near the picture's own edges
    const band = Math.max(1, Math.min(w, h) * 0.06 * a)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(1, Math.min(x, w - 1 - x, y, h - 1 - y) / band)
      out[y * w + x] *= e * e * (3 - 2 * e)
    }
  }
  return out
}

/**
 * The one who stands in a photo, from its mask: the largest solid part (with its soft edge), its box, and `c`, the middle of its upper
 * half — head, shoulders and arms, where a narrow frame has to look. Null when nothing solid is there.
 */
export function standing(alpha: Uint8ClampedArray, w: number, h: number): { alpha: Uint8ClampedArray; x: number; y: number; w: number; h: number; c: number } | null {
  const n = w * h, label = new Int32Array(n).fill(-1), stack = new Int32Array(n)
  let best = -1, most = 0, id = 0
  for (let s = 0; s < n; s++) {
    if (alpha[s] < 128 || label[s] >= 0) continue
    let top = 0, size = 0
    stack[top++] = s; label[s] = id
    while (top) {
      const p = stack[--top], x = p % w; size++
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && label[q] < 0 && alpha[q] >= 128) { label[q] = id; stack[top++] = q }
    }
    if (size > most) { most = size; best = id }
    id++
  }
  if (best < 0) return null
  const solid = new Uint8Array(n)
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let i = 0; i < n; i++) if (label[i] === best) { solid[i] = 1; const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  const near = dilate(solid, w, h, 2), out = new Uint8ClampedArray(n)
  for (let i = 0; i < n; i++) if (near[i] && (solid[i] || label[i] < 0)) out[i] = alpha[i]
  const half = y0 + Math.max(1, Math.floor((y1 - y0 + 1) / 2))
  let sum = 0, all = 0
  for (let y = y0; y < half; y++) for (let x = x0; x <= x1; x++) { const a = out[y * w + x]; sum += a * (x + 0.5); all += a }
  return { alpha: out, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, c: all ? sum / all : (x0 + x1 + 1) / 2 }
}
