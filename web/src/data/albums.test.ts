import { describe, expect, it } from 'vitest'
import { albumEntries, albumGroups, albumProvider, gameMedia, isVideoLink, isVideoUrl, linkNames, linkText, longNotes, newestEntry, usualPlace, VIDEO_TITLE, type AlbumLink } from './albums'
import type { Game } from './types'

const a = (p: Partial<AlbumLink>): AlbumLink => ({ id: Math.random().toString(36), url: 'https://drive.google.com/drive/folders/abc', updatedAt: '2026-10-01T00:00:00Z', ...p })

describe('game videos in the albums table', () => {
  it('isVideoUrl: video sites only', () => {
    for (const u of ['https://youtu.be/x', 'https://www.youtube.com/watch?v=x', 'https://m.youtube.com/watch?v=x', 'https://vimeo.com/1', 'https://fb.watch/abc']) expect(isVideoUrl(u)).toBe(true)
    expect(isVideoUrl('https://drive.google.com/drive/folders/abc')).toBe(false)
    expect(isVideoUrl('not a url')).toBe(false)
    expect(isVideoUrl('https://notyoutube.com/x')).toBe(false)
  })
  it('isVideoLink: the 比賽影片 title or a video site', () => {
    expect(isVideoLink(a({ gameId: 'G1', title: VIDEO_TITLE }))).toBe(true)
    expect(isVideoLink(a({ gameId: 'G1' }))).toBe(false)
    expect(isVideoLink(a({ title: '春訓', url: 'https://youtu.be/x' }))).toBe(true)
  })
  it('albumProvider names the video sites', () => {
    expect(albumProvider('https://youtu.be/x')).toBe('YouTube')
    expect(albumProvider('https://vimeo.com/1')).toBe('Vimeo')
    expect(albumProvider('https://fb.watch/x')).toBe('Facebook')
  })
  it('gameMedia splits one game\'s photos and videos', () => {
    const list = [a({ gameId: 'G1' }), a({ gameId: 'G1', title: VIDEO_TITLE }), a({ gameId: 'G1', url: 'https://youtu.be/y' }), a({ gameId: 'G2', title: VIDEO_TITLE }), a({ title: '春訓' })]
    const m = gameMedia(list, 'G1')
    expect(m.photos).toHaveLength(1)
    expect(m.videos).toHaveLength(2)
  })
})

describe('the rows of the 相簿 page (2026-12-24)', () => {
  const game = (id: string, date: string): Game => ({ id, date, tournament: '新生盃', opponent: `隊${id}`, homeAway: '主' })
  const games = [game('G20261101-01', '2026-11-01'), game('G20261103-01', '2026-11-03'), game('G20261103-02', '2026-11-03'), game('G20261109-01', '2026-11-09')]
  const rows = (links: AlbumLink[], missing: Game[] = []) => albumEntries({ albums: links, missing }, games)

  it('a game is one row with everything linked to it, the newest day first and the later game of a day before the earlier', () => {
    const list = rows([a({ id: '1', gameId: games[0].id }), a({ id: '2', gameId: games[1].id }), a({ id: '3', gameId: games[2].id }), a({ id: '4', gameId: games[1].id, title: VIDEO_TITLE }), a({ id: '5', title: '迎新', date: '2026-11-02' })])
    expect(list.map((r) => r.key)).toEqual(['g|G20261103-02', 'g|G20261103-01', 'a|5', 'g|G20261101-01'])
    expect([list[1].photos.map((x) => x.id), list[1].videos.map((x) => x.id)]).toEqual([['2'], ['4']])
    expect([list[2].title, list[2].date, list[2].game]).toEqual(['迎新', '2026-11-02', undefined])
  })
  it('links stand in the order they were put there: editing the first does not make it the second', () => {
    const first = a({ id: 'z', gameId: games[0].id, title: VIDEO_TITLE, createdAt: '2026-11-02T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' })
    const second = a({ id: 'b', gameId: games[0].id, title: VIDEO_TITLE, createdAt: '2026-11-03T00:00:00Z', updatedAt: '2026-11-03T00:00:00Z' })
    expect(rows([second, first])[0].videos.map((x) => x.id)).toEqual(['z', 'b'])
  })
  it('a game nobody has linked photos for is a row too (its video beside it), and never what the page opens with', () => {
    const list = rows([a({ id: '1', gameId: games[0].id }), a({ id: '2', gameId: games[1].id, title: VIDEO_TITLE })], [games[1], games[3]])
    expect(list.map((r) => [r.key, r.missing, r.photos.length, r.videos.length])).toEqual([['g|G20261109-01', true, 0, 0], ['g|G20261103-01', true, 0, 1], ['g|G20261101-01', false, 1, 0]])
    expect(newestEntry(list)?.key).toBe('g|G20261103-01')
    expect(newestEntry(rows([], [games[3]]))).toBeUndefined()
  })
  it('what the page opens with is the same whatever card the rows come from', () => {
    const list = [a({ id: '1', gameId: games[1].id }), a({ id: '2', gameId: games[2].id }), a({ id: '3', title: '聚餐', date: '2026-11-03' })]
    const all = albumGroups(list, games).flatMap((g) => albumEntries(g, games))
    expect(newestEntry(all)?.key).toBe('g|G20261103-02')
    expect(newestEntry([...all].reverse())?.key).toBe('g|G20261103-02')
  })
  it('an album whose game is not there any more keeps its link, under its own date', () => {
    expect(rows([a({ id: '1', gameId: 'gone', updatedAt: '2026-10-05T00:00:00Z' })])[0]).toMatchObject({ key: 'a|1', title: '未命名相簿', date: '2026-10-05' })
  })
})

describe('what a link says', () => {
  const said = (links: AlbumLink[]) => linkNames(links).map((n) => [linkText(n), n.by].filter(Boolean).join('／'))
  it('a short note stands in its name, whose photos they are beside it', () => {
    expect(said([a({}), a({ note: '上半場', photographer: '阿哲' }), a({ title: VIDEO_TITLE, note: ' 本壘後方 ' })])).toEqual(['相簿', '相簿 上半場／阿哲', '影片 本壘後方'])
  })
  it('two that would read the same are numbered, the others are not', () => {
    expect(said([a({}), a({ note: '全景' }), a({}), a({ title: VIDEO_TITLE }), a({ url: 'https://youtu.be/x' })])).toEqual(['相簿 1', '相簿 全景', '相簿 2', '影片 1', '影片 2'])
    // (told apart by who took them)
    expect(said([a({ photographer: '甲' }), a({ photographer: '乙' })])).toEqual(['相簿／甲', '相簿／乙'])
  })
  it('a long note goes on a line of its own: once when it goes for every link, else with its link', () => {
    const long = '只有上半場，原檔另外索取'
    expect(said([a({ note: long })])).toEqual(['相簿'])
    expect(longNotes([a({ note: long })])).toEqual([{ text: long }])
    expect(longNotes([a({ note: long }), a({ title: VIDEO_TITLE, note: long })])).toEqual([{ text: long }])
    expect(longNotes([a({}), a({ title: VIDEO_TITLE, note: long })])).toEqual([{ of: '影片', text: long }])
    expect(longNotes([a({ photographer: '王大明的朋友的朋友', note: '全景' })])).toEqual([{ text: '王大明的朋友的朋友 攝' }])
    expect(longNotes([a({ note: '全景', photographer: '阿哲' })])).toEqual([])
  })
  it('the place more than half of the links go to is the usual one; at a half there is none', () => {
    const tube = a({ url: 'https://youtu.be/x' })
    expect(usualPlace([a({}), a({}), tube])).toBe('Google Drive')
    expect(usualPlace([a({}), tube])).toBeUndefined()
    expect(usualPlace([])).toBeUndefined()
  })
})
