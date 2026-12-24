/** How the board is laid out for its width: the approved drawings' sizes, and nothing larger than the box it stands in. */
import { describe, expect, it } from 'vitest'
import { boardHeight, boardSize, nameSize } from './boardSize'

describe('boardSize', () => {
  it('a phone, an iPad, a computer: the drawings', () => {
    expect(boardSize(390)).toMatchObject({ layout: 'stack', pw: 88, ph: 104, pf: 88, px: 20, fw: 182 })
    expect(boardSize(820)).toMatchObject({ layout: 'stack', pw: 232, pf: 136, px: 34 })
    expect(boardSize(1192)).toMatchObject({ layout: 'side', faceW: 640, pw: 184, pf: 136 })
    // before it is on the page: a phone's
    expect(boardSize(0)).toEqual(boardSize(390))
  })
  it('the plates and the field fit beside each other, and the line score has room for seven innings, from 320 px up', () => {
    for (const w of [320, 360, 375, 390, 430, 540, 600, 744, 820, 999, 1000, 1024, 1192, 1440, 1700, 1920]) {
      const s = boardSize(w), line = s.layout === 'side' ? w - s.faceW : w
      expect(2 * (s.px + s.pw), `${w}`).toBeLessThanOrEqual(s.faceW - s.fw * 0.9)
      expect(2 * s.lsP + s.mark * 1.18 + 7 * (s.cw + s.cg) + s.rw + 2 * s.hw + 4 * s.cg, `${w}`).toBeLessThanOrEqual(line)
      expect(s.fy + s.fw * 0.92, `${w}`).toBeLessThanOrEqual(s.top)
      expect(s.my + s.mk, `${w}`).toBeLessThanOrEqual(s.top)
      expect(s.lampY + s.lampF, `${w}`).toBeLessThanOrEqual(s.top)
    }
  })
  it('a phone on its side: the phone\'s own board, the face-off in the middle and whole above the tabs', () => {
    const s = boardSize(844, undefined, true)
    expect(s).toMatchObject({ w: 844, pw: 88, pf: 88, px: 197 })
    // the screen is 390 high: the top bar takes 56, the tabs 60
    expect(s.head + s.lampY + s.lampF).toBeLessThanOrEqual(390 - 56 - 60)
    // (an iPad or a computer in a low window keeps its own)
    expect(boardSize(1192, undefined, true)).toEqual(boardSize(1192))
  })
  it('大螢幕 fills the screen it is on, whatever its shape; held upright it is the page\'s own board', () => {
    for (const [w, h] of [[1600, 900], [1920, 1080], [1280, 720], [1180, 820], [1366, 768], [2560, 1080]]) {
      const s = boardSize(w, { h })
      expect(s.layout).toBe('stack'); expect(boardHeight(s), `${w}×${h}`).toBeLessThanOrEqual(h + 3); expect(boardHeight(s)).toBeGreaterThan(h * 0.97)
    }
    expect(boardSize(820, { h: 1180 })).toEqual(boardSize(820))
  })
  it('a team\'s name takes the largest size that fits, else the smallest', () => {
    expect(nameSize('政治', 100, [28, 20, 17])).toBe(28)
    expect(nameSize('喝FIN就好BA', 150, [28, 20, 17])).toBe(20)
    expect(nameSize('一個非常非常長的隊伍名稱', 60, [28, 20, 17])).toBe(17)
  })
})
