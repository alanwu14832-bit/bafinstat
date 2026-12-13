import { describe, expect, it } from 'vitest'
import { CARD_FONTS, FONT_FILES, fontById, fontsFor, isFontId, offered } from './fontCatalog'
import { cardFace, cardFontIds, defaultStyle, readStyle } from './storyImage'
import { TEAM } from '../config/team'

describe('限動字型清單 (2026-12-13)', () => {
  beforeAll(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext })
  it('one id per face in each script; the ids devices already keep still mean the same faces', () => {
    for (const s of ['latin', 'cjk'] as const) {
      const ids = CARD_FONTS.filter((f) => f.script === s).map((f) => f.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
    expect(['figure', 'sans', 'serif', 'brush', 'condensed'].every((id) => fontById('latin', id))).toBe(true)
    expect(['sans', 'serif', 'brush'].every((id) => fontById('cjk', id))).toBe(true)
    expect(fontById('cjk', 'brush')!.family).toBe('"HanWang YanKai"')
  })
  it('a Google face asks for the weight the card sets its heavy text in', () => {
    for (const f of CARD_FONTS.filter((x) => x.google?.includes('wght@'))) {
      expect(f.google!.split('wght@')[1].split(';').map(Number)).toContain(f.bold)
    }
    for (const f of CARD_FONTS) expect(f.google ? !f.file : true).toBe(true)
  })
  it('offered: the poster faces only with the posters, a 王漢宗 file only once the font repo is set', () => {
    expect(offered(fontById('cjk', 'brush')!)).toBe(!!TEAM.storyPosters)
    expect(offered(fontById('latin', 'brush')!)).toBe(!!TEAM.storyPosters)
    expect(offered(fontById('cjk', 'kantan')!)).toBe(!!FONT_FILES)
    expect(fontsFor('cjk').map((f) => f.id)).toEqual(expect.arrayContaining(['sans', 'serif', 'huninn', 'wenkai', 'hei']))
    expect(isFontId('cjk', 'huninn')).toBe(true)
    expect(isFontId('cjk', 'nonsense')).toBe(false)
    expect(isFontId('latin', 'huninn')).toBe(false)   // a Chinese face is not an 英文數字 one
  })
  it('a stored pick is kept when this site offers it; the card takes its family and weights from the list', () => {
    expect(readStyle({ fonts: { latin: 'graduate', cjk: 'huninn' } }).fonts).toEqual({ latin: 'graduate', cjk: 'huninn' })
    expect(readStyle({ fonts: { latin: 'nope', cjk: 'nope' } }).fonts).toEqual({ latin: '', cjk: '' })
    const st = { ...defaultStyle(), fonts: { latin: 'oswald', cjk: 'hei' } }
    expect(cardFontIds(st)).toEqual({ latin: 'oswald', cjk: 'hei' })
    const card = { kind: 'game-bat', team: 'T', title: 'vs X', sub: '', name: '王小明', role: '', big: [], small: [], stats: [], statLine: '1-2', headline: '', footer: '', site: '' } as unknown as Parameters<typeof cardFace>[1]
    const f = cardFace(st, card)
    expect(f.stack.startsWith('"Oswald", "Chiron Hei HK"')).toBe(true)
    expect([f.bold, f.latinBold]).toEqual([900, 700])
    expect(cardFace({ ...st, fonts: { latin: '', cjk: 'huninn' } }, card).bold).toBe(400)   // one weight only: never a made-up bold
  })
})
