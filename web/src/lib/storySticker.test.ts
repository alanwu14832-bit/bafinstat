import { describe, expect, it } from 'vitest'
import { readSticker, stickerFor, stickerKinds, stickerScore } from './storySticker'
import type { StoryCard } from '../data/storyCard'

const card = (over: Partial<StoryCard> = {}): StoryCard => ({
  kind: 'game-bat', team: 'NTU BaFiN', title: 'vs 長安國中', result: { text: '勝 8:5', win: true }, sub: '2026.11.18・大專盃', name: '林昱丞', role: '第 3 棒・游擊手',
  big: [{ label: '安打', value: '2' }, { label: '打點', value: '3' }], small: [], pool: [], picks: [], stats: [], statLine: '2-4 1HR 3RBI', headline: '', footer: '', site: '',
  ...over,
} as StoryCard)

describe('IG 貼紙', () => {
  it('reads the score of a game card, ours first', () => {
    expect(stickerScore(card())).toEqual({ us: 'NTU BaFiN', them: '長安國中', our: 8, their: 5, tag: '勝', win: true })
    expect(stickerScore(card({ result: { text: '敗 2：10', win: false } }))).toMatchObject({ our: 2, their: 10, tag: '敗', win: false })
    expect(stickerScore(card({ result: undefined, title: '114 學年' }))).toBeNull()
  })
  it('offers only the shapes the card can make', () => {
    expect(stickerKinds(card())).toEqual(['numbers', 'score', 'line'])
    expect(stickerKinds(card({ result: undefined, title: '114 學年' }))).toEqual(['numbers', 'line'])
    expect(stickerKinds(card({ statLine: ' ', big: [] }))).toEqual(['score'])
  })
  it('a kept look that this card cannot show falls to one it can', () => {
    const season = card({ result: undefined, title: '114 學年' })
    expect(stickerFor(season, { kind: 'score', tone: 'light' })).toEqual({ kind: 'numbers', tone: 'light' })
    expect(stickerFor(card(), { kind: 'score', tone: 'dark' })).toEqual({ kind: 'score', tone: 'dark' })
  })
  it('cleans what was stored', () => {
    expect(readSticker(null)).toEqual({ kind: 'numbers', tone: 'plate' })
    expect(readSticker({ kind: 'x', tone: 'light' })).toEqual({ kind: 'numbers', tone: 'light' })
  })
})
