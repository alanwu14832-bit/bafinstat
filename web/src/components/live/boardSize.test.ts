/** How the board is laid out for its width: the approved drawings' sizes, and nothing larger than the box it stands in. */
import { describe, expect, it } from 'vitest'
import { boardHeight, boardSize, cardRoom, nameSize, WALL_FROM } from './boardSize'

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
      expect(s.lsP + s.pr + s.mark * 1.18 + 7 * (s.cw + s.cg) + s.rw + 2 * s.hw + 4 * s.cg, `${w}`).toBeLessThanOrEqual(line)
      expect(s.fy + s.fw * 0.92, `${w}`).toBeLessThanOrEqual(s.top)
      expect(s.my + s.mk, `${w}`).toBeLessThanOrEqual(s.top)
      expect(s.lampY + s.lampF, `${w}`).toBeLessThanOrEqual(s.top)
    }
  })
  // (2026-12-24: from 1024 px on the tenth inning was scrolled out of the box, beside a line score with room to spare)
  it('beside the face-off the line score has room for ten innings', () => {
    for (const w of [1024, 1032, 1080, 1133, 1180, 1192, 1280, 1366, 1440, 1700, 1920]) {
      const s = boardSize(w)
      expect(s.lsP + s.pr + s.mark * 1.18 + 10 * (s.cw + s.cg) + s.rw + 2 * s.hw + 4 * s.cg, `${w}`).toBeLessThanOrEqual(w - s.faceW)
    }
  })
  it('what stands on the board begins and ends where the cards\' own words do; past --content-max only the ground goes on', () => {
    // --page-x + --card-x by the window: 8 + 12, 10 + 24, 16 + 24
    for (const [w, edge] of [[360, 20], [390, 20], [820, 34], [1180, 40], [1280, 40]]) { const s = boardSize(w); expect([s.headP, s.px, s.pr], `${w}`).toEqual([edge, edge, edge]) }
    for (const w of [1432, 1672, 1920]) { const s = boardSize(w); expect(s.headP, `${w}`).toBe((w - 1280) / 2 + 24); expect(s.pr, `${w}`).toBe(s.headP); expect(s.inset + s.px, `${w}`).toBe(s.headP) }
    // (a mouse window beside the menu: the page's margins go by the window)
    expect(boardSize(960, undefined, false, 1200).headP).toBe(40)
  })
  it('a phone on its side: the phone\'s own board, the face-off in the middle and whole above the tabs', () => {
    const s = boardSize(844, undefined, true)
    expect(s).toMatchObject({ w: 844, pw: 88, pf: 88, px: 197, headP: 34, lsP: 34, lp: 34, pr: 34 })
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
  it('…one screen with everything on it from a 720 px projector and an iPad mini up; on a phone on its side 本打席 follows under it', () => {
    for (const [w, h] of [[1280, 720], [1280, 680], [1133, 670], [1024, 768], [1920, 1080]]) expect(boardSize(w, { h }).wall, `${w}×${h}`).toBeGreaterThanOrEqual(WALL_FROM)
    for (const [w, h] of [[844, 390], [915, 412], [932, 430]]) { const k = boardSize(w, { h }).wall; expect(k, `${w}×${h}`).toBeGreaterThan(0); expect(k, `${w}×${h}`).toBeLessThan(WALL_FROM) }
    for (const s of [boardSize(390), boardSize(820), boardSize(1192), boardSize(844, undefined, true)]) expect(s.wall).toBe(0)
  })
  // the board's foot to the tab bar on each phone (screen, less the top bar, the board and the tabs)
  it('the photo card stands clear of the tab bar: it reaches up over the board\'s last line, then the line score, never over the scores', () => {
    const at = (w: number, screen: number) => { const s = boardSize(w), room = screen - 56 - boardHeight(s) - 60; return { ...cardRoom(s, room), foot: room, scores: s.ls + s.line } }
    for (const [w, h] of [[390, 844], [430, 932], [360, 740], [390, 664], [375, 667], [375, 553], [320, 568]]) {
      const c = at(w, h)
      expect(c.lift, `${w}×${h}`).toBeLessThanOrEqual(c.scores)
      expect(c.seen, `${w}×${h}`).toBeGreaterThanOrEqual(128)
      // (what is meant to be seen is what is clear of the tabs)
      expect(c.seen, `${w}×${h}`).toBe(Math.max(128, c.foot + c.lift))
    }
    expect(at(390, 844).lift).toBe(0); expect(at(360, 740).lift).toBe(boardSize(360).line); expect(at(390, 664).lift).toBe(boardSize(390).ls + boardSize(390).line)
    // beside the face-off the card lies where 本打席 is, on the first screen
    expect(cardRoom(boardSize(1192), 100).lift).toBe(0)
  })
  it('a team\'s name takes the largest size that fits, else the smallest', () => {
    expect(nameSize('政治', 100, [28, 20, 17])).toBe(28)
    expect(nameSize('喝FIN就好BA', 150, [28, 20, 17])).toBe(20)
    expect(nameSize('一個非常非常長的隊伍名稱', 60, [28, 20, 17])).toBe(17)
  })
})
