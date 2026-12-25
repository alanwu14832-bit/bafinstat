/**
 * 守備 (2026-12-24, the art direction's page): the opening with the nine on the field, 每個守位, the table with its totals, 每場失誤,
 * 捕手 — on hand-made games whose every figure can be worked out on paper (7 innings a game, 21 putouts).
 *
 *   G1 10/04 資管  刺殺 21 助殺 13 失誤 5 (三壘 2), one 雙殺 three men had a part in, 2 unearned runs
 *   G2 10/10 會計  刺殺 21 助殺 9 失誤 2, no run
 *   G3 10/18 資工  only the batting was typed in
 *   G4 11/01 機械  刺殺 21 助殺 7 失誤 1 on a fielder and one nobody was given, 1 unearned run
 *   the team: 63 + 29 putouts and assists, 9 errors → 101 chances, 92/101 = .911; 雙殺 1; 3 of 11 runners thrown out
 */
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type FieldingLine, type Filters, type Game, type PitchingPA } from '../data/types'
import { catcherLines, gameErrors, mostAt, positionStats } from '../data/fieldingView'
import { summarizeGame } from '../data/stats'
import { useDataStore } from '../store/data'
import { FieldingPage } from '../pages/Fielding'

type Line = [player: string, pos: string, innings: number, po: number, a: number, e: number, more?: Partial<FieldingLine>]
const lines = (gameId: string, list: Line[]): FieldingLine[] => list.map(([player, pos, innings, po, a, e, more]) => ({ gameId, player, pos, innings, po, a, e, dp: 0, pb: 0, sb: 0, cs: 0, ...more }))
const F1 = lines('G1', [
  ['甲', 'P', 7, 1, 2, 0], ['乙', 'C', 7, 7, 1, 1, { pb: 1, sb: 3, cs: 1 }], ['丁', '1B', 7, 8, 0, 0, { dp: 1 }], ['戊', '2B', 4, 1, 3, 0, { dp: 1 }], ['子', '2B', 3, 0, 1, 1],
  ['己', '3B', 7, 1, 2, 2], ['庚', 'SS', 7, 1, 4, 1, { dp: 1 }], ['辛', 'LF', 7, 1, 0, 0], ['壬', 'CF', 7, 1, 0, 0],
])
const F2 = lines('G2', [
  ['甲', 'P', 3, 0, 1, 0], ['丑', 'P', 4, 0, 0, 0], ['丙', 'C', 7, 6, 0, 0, { sb: 4 }], ['丁', '1B', 7, 9, 1, 1], ['子', '2B', 4, 1, 0, 0], ['戊', '2B', 3, 1, 2, 0],
  ['己', '3B', 7, 0, 3, 1], ['庚', 'SS', 7, 2, 2, 0], ['辛', 'LF', 7, 0, 0, 0], ['壬', 'CF', 7, 2, 0, 0],
])
const F4 = lines('G4', [
  ['丑', 'P', 7, 1, 1, 0], ['乙', 'C', 7, 8, 0, 0, { sb: 1, cs: 2 }], ['丁', '1B', 7, 8, 0, 0], ['甲', '2B', 7, 1, 1, 1], ['己', '3B', 7, 1, 2, 0], ['庚', 'SS', 7, 1, 3, 0],
  ['辛', 'LF', 7, 1, 0, 0], ['壬', 'CF', 7, 0, 0, 0],
])

const pa = (gameId: string, inning: number, pitcher: string, result: string, code: string, more: Partial<PitchingPA> = {}): PitchingPA => ({ gameId, inning, basesBefore: '無', pitcher, pitches: ['IP'], result, code, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...more })
const clean = (gameId: string, pitcher: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ['I', 'II', 'III'].map((c) => pa(gameId, from + i, pitcher, '三振', c))).flat()
const P1 = [pa('G1', 1, '甲', '失誤', 'R', { loc: 5 }), pa('G1', 1, '甲', '一安', 'R'), ...clean('G1', '甲', 1, 6), pa('G1', 7, '甲', '一安', 'I'), pa('G1', 7, '甲', '雙殺', 'II', { loc: 6 }), pa('G1', 7, '甲', '三振', 'III')]
const P2 = [...clean('G2', '甲', 1, 3), ...clean('G2', '丑', 4, 7)]
// (a 失誤 with no 落點: the team's error, no fielder's)
const P4 = [pa('G4', 1, '丑', '失誤', 'L', { loc: 4 }), pa('G4', 1, '丑', '失誤', 'R'), ...clean('G4', '丑', 1, 7)]

const atBat = (gameId: string): BattingPA => ({ gameId, inning: 1, outsBefore: 0, basesBefore: '無', order: 1, pos: 'CF', batter: '壬', pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, code: 'L' })
const game = (id: string, date: string, opponent: string): Game => ({ id, date, opponent, tournament: '友誼賽', homeAway: '主' })
const NUMBERS: Record<string, string> = { 甲: '18', 乙: '2', 丙: '44', 丁: '99', 戊: '17', 己: '27', 庚: '82', 辛: '66', 子: '5', 丑: '100' }
const DATA: Dataset = {
  ...EMPTY_DATASET, roster: [...'甲乙丙丁戊己庚辛壬子丑'].map((name) => ({ name, number: NUMBERS[name] })),
  games: [game('G1', '2026-10-04', '資管'), game('G2', '2026-10-10', '會計'), game('G3', '2026-10-18', '資工'), game('G4', '2026-11-01', '機械')],
  batting: ['G1', 'G2', 'G3', 'G4'].map(atBat), pitching: [...P1, ...P2, ...P4], fielding: [...F1, ...F2, ...F4],
}
const only = (...ids: string[]): Dataset => ({ ...DATA, games: DATA.games.filter((g) => ids.includes(g.id)), batting: DATA.batting.filter((r) => ids.includes(r.gameId)), pitching: DATA.pitching.filter((r) => ids.includes(r.gameId)), fielding: DATA.fielding.filter((r) => ids.includes(r.gameId)) })

let where = ''
function Where() { const l = useLocation(); where = decodeURIComponent(l.pathname + l.search + l.hash); return null }
const open = (data: Dataset = DATA, filters: Partial<Filters> = {}, url = '/fielding') => {
  useDataStore.setState({ base: data, demo: false, filters: { ...DEFAULT_FILTERS, ...filters }, seasonFrom: '' })
  return render(<MemoryRouter initialEntries={[url]}><Where /><Routes><Route path="/fielding" element={<FieldingPage />} /><Route path="*" element={<p>elsewhere</p>} /></Routes></MemoryRouter>)
}
const lead = () => screen.getByRole('heading', { level: 1, name: '守備' }).closest('header')!
const section = (id: string) => document.getElementById(id)!
const cells = (label: string) => [...screen.getByRole('table', { name: label }).querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent))
const beside = () => section('catchers').parentElement!.className.includes('7fr_5fr')
const heads = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
/** what stands at each place of the opening's field: the plate and the name under it */
const field = (): Record<string, string> => Object.fromEntries([...lead().querySelectorAll('li[data-pos]')].map((li) => { const b = li.querySelector('button'); return [li.getAttribute('data-pos')!, b ? `${b.querySelector('.plate')!.textContent} ${b.lastElementChild!.textContent}` : li.querySelector('.sr-only')!.textContent!] }))
const slice = (name: RegExp) => within(section('errors')).getByRole('button', { name })
/** the position picked: its name and three figures */
const told = () => { const h = section('errors').querySelector('[data-position]')!; return [h.querySelector('h3')!.textContent, ...[...h.querySelectorAll('dl > div')].map((d) => `${d.querySelector('dt')!.textContent} ${d.querySelector('dd')!.textContent}`)] }

beforeEach(() => { Element.prototype.scrollIntoView = () => {}; try { localStorage.clear() } catch { /* none */ } })
afterEach(() => { cleanup(); vi.restoreAllMocks(); useDataStore.setState({ filters: DEFAULT_FILTERS }) })

describe('守備: the opening', () => {
  it('我隊守備率 large, four figures under it, each a way to where it is told', async () => {
    open()
    expect(within(lead()).getByRole('link', { name: '我隊守備率 .911' })).toHaveAttribute('href', '/fielding?sort=fpct#stats')
    const links = within(within(lead()).getAllByRole('list')[0]).getAllByRole('link')
    // (an error nobody was given is the team's all the same; three men had a part in the one double play)
    expect(links.map((a) => a.textContent)).toEqual(['101守備機會', '9失誤', '1雙殺', '27.3%阻殺率'])
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/fielding?sort=tc#stats', '/fielding#errors', '/fielding?sort=dp#stats', '/fielding#catchers'])
    // (what 阻殺率 counts stands in the site's own hint)
    fireEvent.focus(within(links[3]).getByText('阻殺率'))
    expect((await screen.findByRole('tooltip')).textContent).toBe('阻殺率阻殺 ÷（被盜＋阻殺）：3／11')
    for (const id of ['stats', 'errors', 'catchers', 'leaders', 'by-game']) expect(section(id)).toBeInTheDocument()
  })
  it('the nine: at each position the man with the most innings there, his number on the plate; nobody yet is an empty place', () => {
    open()
    // 二壘: 戊, 子 and 甲 stood there 7.0 innings each; 甲 in one game, and of the other two 戊 had more chances
    expect(field()).toEqual({ P: '100 丑', C: '2 乙', '1B': '99 丁', '2B': '17 戊', '3B': '27 己', SS: '82 庚', LF: '66 辛', CF: '壬 壬', RF: '右外野：還沒有人守過' })
    expect(within(lead()).getByRole('region', { name: '守最多局的人' })).toBeInTheDocument()
    expect(within(lead()).getByRole('button', { name: '捕手 乙，守 14.0 局' })).toBeInTheDocument()
  })
  it('a 守位 filter: that position\'s man and figures, the others empty places', () => {
    open(DATA, { position: ['SS'] })
    expect(within(lead()).getByRole('link', { name: '我隊守備率 .929' })).toBeInTheDocument()
    expect(within(within(lead()).getAllByRole('list')[0]).getAllByRole('link').map((a) => a.textContent)).toEqual(['14守備機會', '1失誤', '1雙殺'])
    const f = field()
    expect(f.SS).toBe('82 庚')
    expect(f.C).toBe('捕手：不在篩選裡')
    expect(Object.values(f).filter((x) => x.endsWith('不在篩選裡'))).toHaveLength(8)
    // the rest of the field below is no button, nobody caught, and no unearned run is one position's
    expect(within(section('errors')).getAllByRole('button', { name: /守備機會 \d/ })).toHaveLength(1)
    expect(section('catchers')).toBeNull()
    expect(within(section('by-game')).queryByText('非自責分')).toBeNull()
    expect(within(section('by-game')).getAllByRole('button', { name: /失誤 \d/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['2026-10-04 對 資管：失誤 1，敗', '2026-10-10 對 會計：失誤 0，和', '2026-11-01 對 機械：失誤 0，敗'])
  })
  it('games typed in with the batting only: said once, no page of zeros', () => {
    open(only('G3'))
    expect(within(lead()).getByText('這場沒有守備紀錄')).toBeInTheDocument()
    for (const id of ['stats', 'errors', 'catchers', 'leaders', 'by-game']) expect(section(id)).toBeNull()
    cleanup()
    open({ ...only('G3'), games: [...only('G3').games, game('G9', '2026-11-08', '經濟')], batting: [atBat('G3'), atBat('G9')] })
    expect(lead().textContent).toContain('這 2 場沒有守備紀錄')
    cleanup()
    open(DATA, { position: ['RF'] })
    expect(within(lead()).getByText('這個守位沒有守備紀錄')).toBeInTheDocument()
  })
})

describe('守備: 每個守位', () => {
  it('opens on the position with the most errors: its figures, who stood there, the games with an error', () => {
    open()
    expect(told()).toEqual(['三壘', '守備率・樣本小 .750', '機會 12', '失誤 3'])
    expect(slice(/^三壘：失誤 3，守備機會 12$/)).toHaveAttribute('aria-pressed', 'true')
    expect(cells('三壘：守過的人')).toEqual([['己', '21.0', '12', '3', '.750']])
    expect(within(section('errors')).getAllByRole('button', { name: /次$/ }).map((b) => b.textContent)).toEqual(['10/10會計己', '10/4資管己 ×2'])
    // the ninth error is on no position
    expect(section('errors').textContent).toContain('有 1 次失誤沒記是誰的，不在這張圖裡')
  })
  it('another position by a click or the keyboard; 20 chances are no small sample', () => {
    open()
    fireEvent.click(slice(/^捕手：失誤 1，守備機會 23$/))
    expect(told()).toEqual(['捕手', '守備率 .957', '機會 23', '失誤 1'])
    fireEvent.keyDown(slice(/^二壘：/), { key: 'Enter' })
    expect(told()).toEqual(['二壘', '守備率・樣本小 .846', '機會 13', '失誤 2'])
    expect(cells('二壘：守過的人')).toEqual([['戊', '7.0', '7', '0', '1.000'], ['子', '7.0', '3', '1', '.667'], ['甲', '7.0', '3', '1', '.667']])
    fireEvent.click(slice(/^中外野：/))
    expect(told()).toEqual(['中外野', '守備率・樣本小 1.000', '機會 3', '失誤 0'])
    expect(within(section('errors')).getByText('沒有失誤')).toBeInTheDocument()
    // (nobody has stood in right in these games: its code alone, nothing to press, no row of zeros)
    expect(within(section('errors')).queryByRole('button', { name: /^右外野/ })).toBeNull()
    expect(section('errors').querySelector('[data-pos=RF]')).toHaveAttribute('data-say', '右外野：還沒有人守過')
  })
  it('守備機會: opens on the position with the most of them, and one picked stays picked', () => {
    open()
    fireEvent.click(within(section('errors')).getByRole('tab', { name: '守備機會' }))
    expect(told()[0]).toBe('一壘')
    fireEvent.click(slice(/^投手：/))
    fireEvent.click(within(section('errors')).getByRole('tab', { name: '失誤' }))
    expect(told()[0]).toBe('投手')
  })
  it('a long list shows five and says how many more; one press shows them all', () => {
    const men = [...'甲乙丙丁戊己庚辛'].map((name, i): Line => [name, 'SS', 1, 0, 8 - i, 0])
    open({ ...DATA, fielding: lines('G1', [...men, ['壬', 'CF', 7, 0, 0, 0]]) })
    fireEvent.click(slice(/^游擊：/))
    expect(cells('游擊：守過的人')).toHaveLength(5)
    fireEvent.click(within(section('errors')).getByRole('button', { name: '還有 3 人' }))
    expect(cells('游擊：守過的人')).toHaveLength(8)
    expect(within(section('errors')).queryByRole('button', { name: /^還有/ })).toBeNull()
  })
  it('… and the keyboard goes on from the first of the rows that came', async () => {
    const men = [...'甲乙丙丁戊己庚辛'].map((name, i): Line => [name, 'SS', 1, 0, 8 - i, 0])
    open({ ...DATA, fielding: lines('G1', [...men, ['壬', 'CF', 7, 0, 0, 0]]) })
    fireEvent.click(slice(/^游擊：/))
    fireEvent.click(within(section('errors')).getByRole('button', { name: '還有 3 人' }))
    const sixth = screen.getByRole('table', { name: '游擊：守過的人' }).querySelectorAll('tbody tr')[5]
    await waitFor(() => expect(document.activeElement).toBe(sixth.querySelector('button')))
  })
  it('games of several seasons: a game with an error says its year', () => {
    const listed = () => within(section('errors')).getAllByRole('button', { name: / 對 / }).map((b) => b.firstElementChild!.textContent)
    open()
    expect(listed()).toEqual(['10/10', '10/4'])
    cleanup()
    open({ ...DATA, games: DATA.games.map((x) => (x.id === 'G1' ? { ...x, date: '2025-10-04' } : x)) })
    expect(listed()).toEqual(['2026/10/10', '2025/10/4'])
  })
})

describe('守備: the table, the games and the catchers', () => {
  it('球隊合計 under the table: the team\'s errors, one double play once', () => {
    open()
    const foot = [...section('stats').querySelectorAll('tfoot td')].map((c) => c.textContent)
    expect(foot).toEqual(['球隊合計', '', '', '3', '21.0', '63', '29', '9', '1', '101', '.911', '30.67', '1', '8', '3', '27.3%'])
    // 雙殺 of the players: each who had a part in it
    expect(section('stats').querySelectorAll('tbody tr')).toHaveLength(11)
  })
  it('推定 on every row is said once, beside the title; on some rows it stays on them', () => {
    const guessed = (ids: string[]): Dataset => ({ ...DATA, fielding: DATA.fielding.map((f) => (ids.includes(f.gameId) ? { ...f, note: '推定' } : f)) })
    open(guessed(['G1', 'G2', 'G4']))
    expect(within(section('stats')).getAllByText('推定')).toHaveLength(1)
    expect(within(section('stats')).getByRole('heading', { level: 2 })).toHaveTextContent('守備成績推定')
    cleanup()
    // (G2 alone: the ten who played in it)
    open(guessed(['G2']))
    expect(within(section('stats')).getByRole('heading', { level: 2 }).textContent).toBe('守備成績')
    expect(within(section('stats')).getAllByText('推定')).toHaveLength(10)
    cleanup()
    open()
    expect(within(section('stats')).queryByText('推定')).toBeNull()
  })
  it('每場失誤: a column a game with a fielder on record, the average, the unearned runs; 看這場 opens the one picked', async () => {
    open()
    const card = section('by-game'), columns = within(card).getAllByRole('button', { name: /非自責分/ })
    expect(columns.map((b) => b.getAttribute('aria-label'))).toEqual(['2026-10-04 對 資管：失誤 5，非自責分 2，敗', '2026-10-10 對 會計：失誤 2，非自責分 0，和', '2026-11-01 對 機械：失誤 2，非自責分 1，敗'])
    expect(card.textContent).toContain('3.0每場平均')
    expect(card.textContent).toContain('3非自責分每場 1.0')
    // the latest until one is picked
    expect(card.querySelector('[data-picked]')!.textContent).toBe('11/1對 機械敗看這場')
    fireEvent.click(columns[0])
    expect(card.querySelector('[data-picked]')!.textContent).toBe('10/4對 資管敗看這場')
    await act(async () => { fireEvent.click(within(card).getByRole('button', { name: '看這場' })) })
    expect(where).toMatch(/^\/games\?game=G1/)
  })
  it('捕手: the most innings behind the plate first, the rate with its counts, soft under five tries', () => {
    open()
    expect(cells('捕手')).toEqual([['乙', '14.0', '42.9%3/7', '4', '1'], ['丙', '7.0', '0.0%0/4', '4', '0']])
    const rate = (text: string) => within(section('catchers')).getByText(text)
    expect(rate('42.9%').className).not.toContain('text-ink-2')
    expect(rate('0.0%').className).toContain('text-ink-2')
  })
  it('many catchers: beside 每場失誤, the first five and how many more', () => {
    const many = lines('G1', [...'甲乙丙丁戊己庚'].map((name, i): Line => [name, 'C', 7 - i, 1, 0, 0]))
    open({ ...DATA, fielding: [...DATA.fielding.filter((f) => f.gameId === 'G2' && f.pos !== 'C'), ...many] })
    expect(beside()).toBe(true)
    expect(cells('捕手').map((r) => r[0])).toEqual(['甲', '乙', '丙', '丁', '戊'])
    fireEvent.click(within(section('catchers')).getByRole('button', { name: '還有 2 人' }))
    expect(cells('捕手').map((r) => r[0])).toEqual([...'甲乙丙丁戊己庚'])
  })
  it('two or three catchers: under 每場失誤, each over the whole width (beside it their card stood half empty)', () => {
    open()
    expect([!!section('by-game'), cells('捕手').length, beside()]).toEqual([true, 2, false])
  })
  it('one game: no chart of one column, the rest as ever', () => {
    open(only('G1'))
    expect(within(lead()).getByRole('link', { name: '我隊守備率 .872' })).toBeInTheDocument()
    expect(heads()).toEqual(['每個守位', '守備成績', '捕手', '領先者'])
    expect(screen.queryByRole('link', { name: '每場' })).toBeNull()
  })
  it('領先者 says the minimum of the 守備率', () => {
    open()
    // (four games played: at least four chances; 丙 with 6 and 戊 with 7 made no error)
    expect(within(section('leaders')).getByText('守備率：守備機會 ≥ 4 次')).toBeInTheDocument()
    expect(section('leaders').textContent).toMatch(/守備率1\.000.*等\s*2\s*人/)
  })
})

describe('守備: what a click does', () => {
  it('a man anywhere opens 球員快看, his name in the address; a game with an error opens the game', async () => {
    const men = [
      () => within(lead()).getByRole('button', { name: /^三壘 己/ }),
      () => within(section('errors')).getByRole('button', { name: '己：21.0 局，12 次機會，3 次失誤' }),
      () => section('stats').querySelector<HTMLElement>('tr[data-row-key="己"] td')!,
    ]
    for (const man of men) {
      open()
      await act(async () => { fireEvent.click(man()) })
      expect(where).toBe('/fielding?peek=己')
      cleanup()
    }
    open()
    await act(async () => { fireEvent.click(within(section('catchers')).getByRole('button', { name: /^丙：/ })) })
    expect(where).toBe('/fielding?peek=丙')
    cleanup(); open()
    await act(async () => { fireEvent.click(within(section('errors')).getByRole('button', { name: '10/4 對 資管：己 2 次' })) })
    expect(where).toMatch(/^\/games\?game=G1/)
  })
  it('a link from a player\'s page marks his row', () => {
    open(DATA, {}, '/fielding?sort=fpct&hl=庚#stats')
    const row = section('stats').querySelector('tr[data-row-key="庚"]')!, other = section('stats').querySelector('tr[data-row-key="辛"]')!
    expect(row.className).not.toBe(other.className)
  })
})

describe('守備: what the page is worked out from', () => {
  it('a man who left a position and came back in one game played one game there', () => {
    const s = positionStats(lines('G1', [['甲', 'LF', 2.33, 1, 0, 0], ['甲', 'LF', 1.67, 0, 0, 1], ['乙', 'LF', 3, 0, 0, 0]]))
    expect(s.LF.players[0]).toMatchObject({ name: '甲', outs: 12, games: 1, tc: 2, e: 1 })
    expect(s.LF.errorGames).toEqual([{ gameId: 'G1', e: 1, by: [{ name: '甲', n: 1 }] }])
  })
  it('the nine: innings first, then games, then chances', () => {
    const at = (list: FieldingLine[]) => mostAt(positionStats(list)).CF?.name ?? null
    expect(at([...lines('G1', [['甲', 'CF', 7, 0, 0, 0]]), ...lines('G2', [['乙', 'CF', 6, 9, 0, 0]])])).toBe('甲')
    expect(at([...lines('G1', [['甲', 'CF', 4, 9, 0, 0], ['乙', 'CF', 2, 0, 0, 0]]), ...lines('G2', [['乙', 'CF', 2, 0, 0, 0]])])).toBe('乙')
    expect(at(lines('G1', [['甲', 'CF', 3, 0, 0, 0], ['乙', 'CF', 3, 2, 0, 0]]))).toBe('乙')
    expect(at([])).toBeNull()
  })
  it('捕手: only what he did behind the plate', () => {
    expect(catcherLines(lines('G1', [['甲', 'C', 4, 0, 0, 0, { sb: 1, cs: 1 }], ['甲', '3B', 3, 0, 0, 0], ['乙', 'C', 3, 0, 0, 0]]))).toEqual([
      { name: '甲', outs: 12, sb: 1, cs: 1, pb: 0, tries: 2, csPct: 0.5 }, { name: '乙', outs: 9, sb: 0, cs: 0, pb: 0, tries: 0, csPct: null },
    ])
  })
  it('gameErrors: with a 守位 filter only the errors on its lines, and no unearned run', () => {
    const sums = DATA.games.filter((g) => g.id !== 'G3').map((g) => summarizeGame(DATA, g))
    expect(gameErrors(sums, null, DATA.fielding.filter((f) => f.pos === '3B')).map((g) => [g.id, g.us, g.unearned])).toEqual([['G1', 2, null], ['G2', 1, null], ['G4', 0, null]])
  })
})
