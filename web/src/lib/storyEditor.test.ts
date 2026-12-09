import { describe, expect, it } from 'vitest'
import { adjustPixels, FILTERS, filterOf, NO_ADJUST, readAdjust, turnedSize } from './storyAdjust'
import { checkpoint, lookCode, readLookCode, readLooks, redo, snapBox, startHistory, undo } from './storyKit'
import { newSticker, newText, readExtras, EXTRAS_MAX } from './storyExtras'
import { defaultStyle, extraTarget, hitTest, photoFrame, readOrder, readStyle, sizeFrame, STORY_H, STORY_W, SAFE_TOP, SAFE_BOTTOM } from './storyImage'

describe('調色 (2026-12-09)', () => {
  const px = () => new Uint8ClampedArray([200, 100, 50, 255, 10, 20, 30, 255])
  it('the photo as it is when every slider is 0', () => {
    const p = px(); adjustPixels(p, NO_ADJUST); expect([...p]).toEqual([...px()])
  })
  it('黑白 leaves no colour; 亮度 lifts every channel; 色溫 warms red against blue', () => {
    const bw = px(); adjustPixels(bw, FILTERS.find((f) => f.id === 'bw')!.adj)
    expect(bw[0]).toBe(bw[1]); expect(bw[1]).toBe(bw[2])
    const lit = px(); adjustPixels(lit, { ...NO_ADJUST, bright: 0.5 }); expect(lit[4]).toBeGreaterThan(10); expect(lit[6]).toBeGreaterThan(30)
    const warm = px(); adjustPixels(warm, { ...NO_ADJUST, warm: 1 }); expect(warm[0] - warm[2]).toBeGreaterThan(200 - 50)
    expect(warm[3]).toBe(255)   // alpha untouched
  })
  it('a stored look is read back in range; the one-tap filter is recognised', () => {
    expect(readAdjust({ bright: 9, sat: 'x', fade: -1 })).toEqual({ bright: 1, contrast: 0, sat: 0, warm: 0, fade: 0 })
    expect(filterOf(FILTERS[2].adj)).toBe(FILTERS[2].id)
    expect(filterOf({ ...FILTERS[2].adj, bright: 0.5 })).toBe('')
    expect(turnedSize(400, 300, 90)).toEqual({ w: 300, h: 400 }); expect(turnedSize(400, 300, 180)).toEqual({ w: 400, h: 300 })
  })
})

describe('復原／重做', () => {
  it('steps back past what was not remembered yet, and forward again', () => {
    let h = startHistory({ n: 0 })
    h = checkpoint(h, { n: 1 }); h = checkpoint(h, { n: 1 })
    expect(h.past).toHaveLength(1)
    h = undo(h, { n: 2 })                 // 2 was on the card, not yet remembered
    expect(h.cur).toEqual({ n: 1 }); expect(h.future).toEqual([{ n: 2 }])
    h = undo(h, { n: 1 }); expect(h.cur).toEqual({ n: 0 })
    h = redo(h); h = redo(h); expect(h.cur).toEqual({ n: 2 })
    expect(redo(h)).toBe(h)
    h = undo(h, { n: 2 }); h = checkpoint(h, { n: 9 }); expect(h.future).toEqual([])   // a new change drops what was ahead
  })
})

describe('對齊', () => {
  it('snaps a box near the middle or a margin, and leaves one far from both', () => {
    const s = snapBox({ x: 430, y: 500, w: 200, h: 100 }, [540, 72], [960], 16)
    expect(s.dx).toBe(10)   // its centre 530 goes to the middle line
    expect(s.lineX).toBe(540)
    expect(snapBox({ x: 80, y: 0, w: 10, h: 10 }, [72], [], 16)).toMatchObject({ dx: -8, lineX: 72, lineY: null })
    expect(snapBox({ x: 300, y: 300, w: 10, h: 10 }, [540, 72], [960], 16)).toEqual({ dx: 0, dy: 0, lineX: null, lineY: null })
  })
})

describe('範本', () => {
  it('a look survives the code and LINE\'s line breaks; anything else is not a code', () => {
    const st = { ...defaultStyle(), accent: '#123456', extras: [newText({ x: 1, y: 2 }, '第一支全壘打')] }
    const code = lookCode(st)
    expect(code.startsWith('STORY1.')).toBe(true)
    const back = readStyle(readLookCode(`收到：\n${code.slice(0, 30)}\n${code.slice(30)} `))
    expect(back.accent).toBe('#123456')
    expect(back.extras[0]).toMatchObject({ kind: 'text', text: '第一支全壘打' })
    expect(readLookCode('hello')).toBeNull(); expect(readLookCode('STORY1.@@@')).toBeNull()
  })
  it('saved looks are read back with a name each, unknown entries left out', () => {
    const looks = readLooks([{ id: 'a', name: '  ', style: {} }, { nope: 1 }, { id: 'b', name: '黑金', style: { accent: '#000000' } }], readStyle)
    expect(looks.map((l) => l.name)).toEqual(['未命名', '黑金'])
    expect(looks[1].style.accent).toBe('#000000')
  })
})

describe('加字與貼紙', () => {
  it('reads back only what it knows, in range, at most EXTRAS_MAX', () => {
    const got = readExtras([
      { kind: 'text', id: 'a1', text: 'x'.repeat(200), size: 9999, x: 'no', align: 'weird', color: 'red' },
      { kind: 'sticker', id: 'a1', name: 'badge', label: '超級無敵長的標章文字啦', look: 'stamp' },
      { kind: 'sticker', name: 'unicorn' }, { kind: 'graphic', name: 'spray' }, null,
    ])
    expect(got).toHaveLength(3)
    expect(got[0]).toMatchObject({ kind: 'text', size: 260, x: 540, align: 'center', color: '' })
    expect((got[0] as { text: string }).text).toHaveLength(80)
    expect(got[1].id).not.toBe('a1')   // two with one id: the second gets its own
    expect(got[1]).toMatchObject({ kind: 'sticker', look: 'stamp' })
    expect(readExtras(Array.from({ length: 30 }, () => ({ kind: 'text', text: 'a' })))).toHaveLength(EXTRAS_MAX)
  })
  it('added things join the 圖層 on top and can be picked on the card', () => {
    const e = newSticker('star', { x: 540, y: 960 })
    const order = readOrder(defaultStyle().order, [extraTarget(e)])
    expect(order.at(-1)).toBe(extraTarget(e))
    const boxes = { name: { x: 72, y: 870, w: 936, h: 166 }, [extraTarget(e)]: { x: 440, y: 860, w: 200, h: 200 } }
    expect(hitTest(boxes, 540, 950, defaultStyle().order)).toBe(extraTarget(e))
  })
})

describe('尺寸', () => {
  it('限動 is the whole card; 貼文 and 正方形 keep the readable band, 1080 wide', () => {
    expect(sizeFrame('story')).toMatchObject({ out: { w: 1080, h: 1920 }, k: 1, view: { x: 0, y: 0, w: STORY_W, h: STORY_H } })
    for (const z of ['post', 'square'] as const) {
      const f = sizeFrame(z)
      expect(f.out.w).toBe(1080)
      expect(f.out.w / f.out.h).toBeCloseTo(z === 'post' ? 0.8 : 1)
      expect(f.view.w / f.view.h).toBeCloseTo(f.out.w / f.out.h)
      expect(f.view.y).toBeLessThan(SAFE_TOP); expect(f.view.y + f.view.h).toBeGreaterThan(STORY_H - SAFE_BOTTOM)
      expect(f.view.x + f.view.w / 2).toBeCloseTo(STORY_W / 2)
      expect(photoFrame('full', z)).toEqual(f.view)
    }
  })
  it('a stored look keeps its size, ground and front-photo turn; nonsense falls back', () => {
    const st = readStyle({ size: 'square', ground: { kind: 'texture', texture: 'seams', c1: '#101010' }, fgs: [{ rot: 400, flip: true, opacity: 0, adj: { warm: 0.3 } }] })
    expect(st.size).toBe('square')
    expect(st.ground).toMatchObject({ kind: 'texture', texture: 'seams', c1: '#101010' })
    expect(st.fgs[0]).toMatchObject({ rot: 180, flip: true, opacity: 0.1 })
    expect(st.fgs[0].adj.warm).toBeCloseTo(0.3)
    expect(readStyle({ size: 'huge', ground: { kind: 'x' } })).toMatchObject({ size: 'story', ground: { kind: 'auto' } })
  })
})
