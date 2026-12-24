/**
 * 相簿 as it is laid out since 2026-12-24: the newest day over the page with its links and the man of that game, then a card a 杯賽
 * with a row a game. (Folding: albumGroups.test.tsx; not read, failed, no table: unreadAndUnplayed.test.tsx.)
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PhotosPage } from '../pages/Photos'
import { VIDEO_TITLE, type AlbumLink } from '../data/albums'
import { setLiveGameIds, setSuspendedGameIds } from '../data/liveGames'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'
import { useDataStore } from '../store/data'

const game = (id: string, date: string, opponent: string, over: Partial<Game> = {}): Game => ({ id, date, tournament: '新生盃', opponent, homeAway: '主', innings: 7, ...over })
const bat = (gameId: string, batter: string, result: string, run = 0, rbi = 0): BattingPA => ({ gameId, inning: 1, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi, ...(run ? { code: '●' } : {}) })
const pit = (gameId: string, result: string, code: string): PitchingPA => ({ gameId, inning: 1, pitcher: '丁', pitches: ['IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, code })
const WIN = 'G20261004-01', LOSS = 'G20261011-01', EMPTY = 'G20261018-01', NEW = 'G20261122-01'
const ds: Dataset = {
  ...EMPTY_DATASET,
  games: [game(WIN, '2026-10-04', '醫學'), game(LOSS, '2026-10-11', '經濟', { tournament: '攻城盃' }), game(EMPTY, '2026-10-18', '國企'), game(NEW, '2026-11-22', '工海物治')],
  roster: [{ name: '甲', number: '7' }, { name: '乙', number: '8' }],
  batting: [
    bat(WIN, '乙', '一安', 1), bat(WIN, '乙', '一安', 1, 1), bat(WIN, '甲', '三振'),   // 2:1
    bat(LOSS, '甲', '一安'),                                                            // 0:1
    bat(NEW, '甲', '一安', 1), bat(NEW, '甲', '一安', 1, 2), bat(NEW, '乙', '一安'),    // 2:2, 甲 2-2 with 2 RBIs and 2 runs
  ],
  pitching: [pit(WIN, '一安', 'R'), pit(LOSS, '一安', 'R'), pit(NEW, '一安', 'R'), pit(NEW, '一安', 'R')],
}
let n = 0
const link = (over: Partial<AlbumLink>): AlbumLink => { n += 1; const at = `2026-12-01T00:00:${String(n).padStart(2, '0')}Z`; return { id: `l${n}`, url: `https://drive.google.com/drive/folders/${n}`, createdAt: at, updatedAt: at, ...over } }
const cloud0 = useDataStore.getState().cloud, save0 = useDataStore.getState().saveAlbum, delete0 = useDataStore.getState().deleteAlbum
const visitor = () => useDataStore.setState({ cloud: { ...cloud0, configured: true, status: 'ready', authReady: true, user: null, role: null, isEditor: false } })
const at = (albums: AlbumLink[], over: Partial<Dataset> = {}) => {
  useDataStore.setState({ base: { ...ds, ...over }, demo: false, filters: DEFAULT_FILTERS, albums, albumsRead: true, albumsFailed: false, albumsSupported: true })
  return render(<MemoryRouter initialEntries={['/photos']}><PhotosPage /></MemoryRouter>)
}
/** the opening's words (the faint number behind them is a picture) */
const lead = () => document.querySelector<HTMLElement>('.lead .lead-in')!
/** a game's row: 「11/22工海物治2:2 和…」 */
const row = (name: string) => screen.getAllByRole('listitem').find((li) => li.textContent!.includes(name))!

// (the clock stands still: a day more than half a year ago says its year)
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 1, 10, 0)); localStorage.clear(); n = 0; Element.prototype.scrollIntoView = vi.fn(); useDataStore.setState({ cloud: cloud0, saveAlbum: save0, deleteAlbum: delete0 }) })
afterEach(() => { cleanup(); vi.useRealTimers(); act(() => { setLiveGameIds([]); setSuspendedGameIds([]) }); useDataStore.setState({ cloud: cloud0, saveAlbum: save0, deleteAlbum: delete0 }); vi.restoreAllMocks() })

describe('開場：最新的一天', () => {
  it('its day, the opponent, the score, the link, and the man of that game', () => {
    at([link({ gameId: WIN }), link({ gameId: NEW }), link({ gameId: LOSS })])
    expect(lead()).toHaveTextContent('最新的相簿11/22星期日vs 工海物治22開啟相簿看這場甲72 打數 2 安・2 打點・2 得分')
    expect(within(lead()).getByRole('img', { name: '比分 2 比 2' })).toBeInTheDocument()
    const open = within(lead()).getByRole('link', { name: '開啟相簿' })
    expect(open).toHaveAttribute('href', 'https://drive.google.com/drive/folders/2')
    expect([open.getAttribute('target'), open.getAttribute('rel')]).toEqual(['_blank', 'noreferrer'])
    expect(within(lead()).getByRole('link', { name: '看這場' })).toHaveAttribute('href', `/games/${NEW}`)
    expect(within(lead()).getByRole('link', { name: /^甲/ })).toHaveAttribute('href', '/players?player=%E7%94%B2')
  })
  it('a visitor who may not open 球員 reads his name, no link', () => {
    visitor()
    at([link({ gameId: NEW })])
    expect(lead()).toHaveTextContent('甲7')
    expect(within(lead()).queryByRole('link', { name: /^甲/ })).toBeNull()
  })
  it('only a video: 最新的影片, 開啟影片; two of a kind keep their own names', () => {
    at([link({ gameId: NEW, title: VIDEO_TITLE })])
    expect(lead()).toHaveTextContent('最新的影片11/22')
    expect(within(lead()).getByRole('link', { name: '開啟影片' })).toBeInTheDocument()
    cleanup()
    at([link({ gameId: NEW, title: VIDEO_TITLE, note: '近拍' }), link({ gameId: NEW, title: VIDEO_TITLE, note: '全景' }), link({ gameId: NEW })])
    expect(within(lead()).getAllByRole('link').slice(0, 3).map((a) => a.textContent)).toEqual(['開啟相簿', '影片 近拍', '影片 全景'])
  })
  it('more links than fit: 還有 2 個 opens its card and goes to its row', async () => {
    at([link({ gameId: NEW }), ...['近拍', '全景', '上半場', '下半場'].map((note) => link({ gameId: NEW, title: VIDEO_TITLE, note }))])
    fireEvent.click(screen.getByRole('button', { name: /^新生盃/ }))
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    fireEvent.click(within(lead()).getByRole('button', { name: '還有 2 個' }))
    expect(within(row('工海物治')).getAllByRole('link')).toHaveLength(7)   // five links, 看這場 (narrow and wide)
    await waitFor(() => expect(row('工海物治')).toContainElement(document.activeElement as HTMLElement))
  })
  it('the newest one is more than half a year old: its day says the year', () => {
    vi.setSystemTime(new Date(2027, 5, 1, 10, 0))
    at([link({ gameId: NEW })])
    expect(lead()).toHaveTextContent('11/222026星期日')
  })
  it('a 隊內賽: the man of the game is picked from both sides, as on 比賽', () => {
    const intra = game('G20261129-01', '2026-11-29', '白隊', { dayRoster: { starters: [], bench: [], reentry: false, intra: { team: '紅隊', opp: { starters: [], bench: [] } } } as unknown as Game['dayRoster'] })
    // (乙 bats for the other side: his plate appearances are the ones our 丁 pitched)
    const his = (code: string): PitchingPA => ({ ...pit(intra.id, '全壘打', code), oppBatter: '乙' })
    at([link({ gameId: intra.id })], { games: [...ds.games, intra], batting: [...ds.batting, bat(intra.id, '甲', '一安')], pitching: [...ds.pitching, his('R'), his('R')] })
    expect(within(lead()).getByRole('link', { name: /乙/ })).toHaveTextContent('乙8')
  })
  it('an outing: its own title, no opponent, no score, nobody', () => {
    at([link({ gameId: WIN }), link({ title: '迎新宿營', date: '2026-12-05' })])
    expect(lead()).toHaveTextContent('最新的相簿12/5星期六迎新宿營開啟相簿')
    expect(within(lead()).queryByRole('img')).toBeNull()
    expect(within(lead()).queryByRole('link', { name: '看這場' })).toBeNull()
    expect(row('迎新宿營')).not.toHaveTextContent('看這場')
  })
  it('no album at all: says so; only somebody who may add one gets the button', () => {
    at([])
    expect(lead()).toHaveTextContent('還沒有相簿新增相簿')
    fireEvent.click(within(lead()).getByRole('button', { name: '新增相簿' }))
    expect(screen.getByText('新增相簿連結')).toBeInTheDocument()
    cleanup(); visitor()
    at([])
    expect(lead().textContent).toBe('還沒有相簿')
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})

describe('一場一列', () => {
  it('everything of a game in one row: day, opponent, score, its links, where they go only when it is unusual', () => {
    at([link({ gameId: WIN, photographer: '阿哲' }), link({ gameId: WIN, title: VIDEO_TITLE, note: '全景', url: 'https://youtu.be/x' }), link({ gameId: LOSS, note: '只有上半場，原檔另外索取' }), link({ gameId: NEW })])
    const head = screen.getByRole('button', { name: /^新生盃/ })
    expect(head).toHaveTextContent('新生盃2 本相簿1 支影片')
    const win = row('醫學')
    expect(win).toHaveTextContent('10/4醫學2:1勝')
    expect(within(win).getByRole('link', { name: '相簿 阿哲 攝：10/4 醫學' })).toHaveAttribute('title', '在 Google Drive 開啟')
    expect(within(win).getByRole('link', { name: '影片 全景 YouTube：10/4 醫學' })).toHaveAttribute('href', 'https://youtu.be/x')
    expect(row('工海物治')).toHaveTextContent('11/22工海物治2:2和')
    fireEvent.click(screen.getByRole('button', { name: /^攻城盃/ }))
    // (the date is the row's: it is not written again in the link; a long note has a line of its own)
    expect(row('經濟')).toHaveTextContent('10/11經濟0:1敗')
    expect(within(row('經濟')).getByText('只有上半場，原檔另外索取')).toBeInTheDocument()
  })
  it('a game being recorded, one that is held, one with nothing on record and a cancelled one say so', () => {
    act(() => { setLiveGameIds([NEW, LOSS]); setSuspendedGameIds([LOSS]) })
    const games = ds.games.map((g) => (g.id === WIN ? { ...g, status: 'cancelled' as const } : g))
    at([link({ gameId: NEW }), link({ gameId: LOSS }), link({ gameId: EMPTY }), link({ gameId: WIN })], { games, batting: ds.batting.filter((r) => r.gameId !== WIN), pitching: ds.pitching.filter((r) => r.gameId !== WIN) })
    fireEvent.click(screen.getByRole('button', { name: '全部展開' }))
    expect(row('工海物治')).toHaveTextContent('2:2進行中')
    expect(row('經濟')).toHaveTextContent('0:1保留中')
    expect(row('國企')).toHaveTextContent('國企還沒紀錄')
    expect(row('國企')).not.toHaveTextContent('0:0')
    expect(row('醫學')).toHaveTextContent('醫學已取消')
  })
  it('a 隊內賽 is named by its two sides and nobody won it', () => {
    const intra = game('G20261201-01', '2026-12-01', '白隊', { dayRoster: { starters: [], bench: [], reentry: false, intra: { team: '紅隊', opp: { starters: [], bench: [] } } } as unknown as Game['dayRoster'] })
    at([link({ gameId: intra.id })], { games: [...ds.games, intra], batting: [...ds.batting, bat(intra.id, '甲', '一安', 1)], pitching: ds.pitching })
    expect(lead()).toHaveTextContent('紅隊－白隊')
    expect(row('紅隊－白隊')).toHaveTextContent('1:0隊內賽')
  })
})

describe('可以編輯的人', () => {
  it('a visitor sees no pencil and no game that waits for photos', () => {
    visitor()
    at([link({ gameId: NEW }), link({ gameId: WIN, title: VIDEO_TITLE })])
    expect(screen.queryByRole('button', { name: /編輯|補上|新增相簿/ })).toBeNull()
    expect(document.body).not.toHaveTextContent('還沒有')
  })
  it('a game without photos is a row with 補上, which opens the form for that game', () => {
    at([link({ gameId: NEW }), link({ gameId: WIN, title: VIDEO_TITLE })])
    expect(screen.getByRole('button', { name: /^新生盃/ })).toHaveTextContent('還沒有 1')
    // (it has a video: that is no photo album)
    fireEvent.click(within(row('醫學')).getByRole('button', { name: '補上：10/4 醫學' }))
    const form = within(row('醫學')).getByRole('group', { name: '新增相簿連結' })
    expect(within(form).getByLabelText('這是哪一場')).toHaveValue(WIN)
    expect(document.activeElement).toBe(form)
  })
  it('a pencil opens the form in that row, which stays open; saving hands the changed link over and closes it', async () => {
    const save = vi.fn(async () => {})
    useDataStore.setState({ saveAlbum: save })
    at([link({ gameId: NEW, photographer: '阿哲' }), link({ gameId: LOSS })])
    fireEvent.click(within(row('工海物治')).getByRole('button', { name: '編輯：11/22 工海物治 相簿' }))
    const form = within(row('工海物治')).getByRole('group', { name: '編輯相簿連結' })
    fireEvent.click(screen.getByRole('button', { name: /^新生盃/ }))
    expect(form).toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText('備註（選填）'), { target: { value: '上半場' } })
    fireEvent.click(within(form).getByRole('button', { name: '儲存' }))
    await waitFor(() => expect(screen.queryByRole('group', { name: '編輯相簿連結' })).toBeNull())
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1', gameId: NEW, photographer: '阿哲', note: '上半場', url: 'https://drive.google.com/drive/folders/1' }))
  })
  it('a wrong address or a refusal is said in the form, which stays', async () => {
    useDataStore.setState({ saveAlbum: async () => { throw new Error('請先登入才能修改雲端資料') } })
    at([link({ gameId: NEW })])
    fireEvent.click(within(row('工海物治')).getByRole('button', { name: /^編輯/ }))
    const url = screen.getByLabelText('相簿連結')
    fireEvent.change(url, { target: { value: 'drive.google' } })
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(screen.getByRole('alert')).toHaveTextContent('請貼完整的連結')
    fireEvent.change(url, { target: { value: 'https://photos.app.goo.gl/x' } })
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('請先登入才能修改雲端資料'))
  })
  it('移除 asks first', async () => {
    const remove = vi.fn(async () => {}), ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    useDataStore.setState({ deleteAlbum: remove })
    at([link({ gameId: NEW })])
    fireEvent.click(within(row('工海物治')).getByRole('button', { name: /^編輯/ }))
    fireEvent.click(screen.getByRole('button', { name: '移除' }))
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '移除' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith('l1'))
    expect(ask).toHaveBeenCalledTimes(2)
  })
  it('a link that was removed: the keyboard goes on from what is left of its row, else from its card', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    useDataStore.setState({ deleteAlbum: vi.fn(async (id: string) => useDataStore.setState((s) => ({ albums: s.albums.filter((a) => a.id !== id) }))) })
    const drop = () => { fireEvent.click(screen.getAllByRole('button', { name: /^編輯/ })[0]); fireEvent.click(screen.getByRole('button', { name: '移除' })) }
    at([link({ gameId: NEW }), link({ gameId: NEW, note: '全景' }), link({ title: '春訓', date: '2026-11-30' }), link({ title: '迎新', date: '2026-11-29' })])
    drop()   // (春訓: a row of its own, gone with its link)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^其他活動/ })))
    fireEvent.click(screen.getByRole('button', { name: '全部展開' }))
    fireEvent.click(within(row('工海物治')).getAllByRole('button', { name: /^編輯/ })[0]); fireEvent.click(screen.getByRole('button', { name: '移除' }))
    await waitFor(() => expect(document.activeElement).toBe(within(row('工海物治')).getAllByRole('link')[0]))
  })
})
