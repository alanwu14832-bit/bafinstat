/**
 * The 球員 page as laid out on 2026-12-24 (每頁只有一個最大的數字): the opening's figure for the tab being read, 全隊第一 and the runs
 * he is on, 數據 as one card, 落點 beside 隊內百分位 — or, under the sample a ranking asks for, beside his games so far —, and at the
 * end the other half of a player who bats and pitches. A small team of its own, so every number here can be counted by hand.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useDataStore } from '../store/data'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type FieldingLine, type Game, type PitchingPA, type Player } from '../data/types'
import { DEFAULT_LOOK, photoFor, type PhotoWho, type PlayerPhoto } from '../data/playerPhotos'
import { battingLead, pitchingLead } from '../data/playerLead'
import { PlayersPage } from '../pages/Players'
import { BattingPage } from '../pages/Batting'
import { PitchingPage } from '../pages/Pitching'
import { FieldingPage } from '../pages/Fielding'
import { OtherHalf } from '../components/ui/OtherHalf'
import { PlayerNumbersCard } from '../components/ui/PlayerNumbersCard'
import { PlayerPlacesCard } from '../components/ui/PlayerPlacesCard'
import { battingPlaces, pitchingPlaces, type Place } from '../data/playerPlaces'
import type { BattingLine, FieldingStat, PitchingLine } from '../data/stats'

const game = (n: number): Game => ({ id: `G2026100${n}-01`, date: `2026-10-0${n}`, tournament: '秋季聯賽', opponent: `對手${n}`, homeAway: '主', innings: 7 })
const G = [1, 2, 3, 4].map(game), id = (n: number) => G[n - 1].id
const bat = (n: number, batter: string, result: string, over: Partial<BattingPA> = {}): BattingPA => ({ gameId: id(n), inning: 1, batter, pitches: [result === '三振' ? 'SS' : 'IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...(result === '三振' || result === '保送' ? {} : { loc: 7, traj: 'F' }), ...over })
const pit = (n: number, pitcher: string, result: string, code?: string, last = 'SS'): PitchingPA => ({ gameId: id(n), inning: 1, pitcher, pitches: [result === '三振' ? last : result === '保送' ? 'B' : 'IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...(code ? { code } : {}), ...(result === '三振' || result === '保送' ? {} : { loc: 6, traj: 'G' }) })
const glove = (n: number, name: string, pos: string, over: Partial<FieldingLine> = {}): FieldingLine => ({ gameId: id(n), player: name, pos, po: 0, a: 0, e: 0, dp: 0, pb: 0, sb: 0, cs: 0, ...over })
const at = (n: number, name: string, results: string[]) => results.map((r) => bat(n, name, r))
const inning = (n: number, name: string, rest: PitchingPA[] = []) => [...rest, pit(n, name, '內滾', 'I'), pit(n, name, '內滾', 'II'), pit(n, name, '內滾', 'III')]

const roster: Player[] = [
  { name: '陳雙刀', number: '18', primaryPos: 'SS', secondaryPos: 'P', throws: 'R', bats: 'R' },
  { name: '林大棒', number: '24', primaryPos: 'LF' }, { name: '王小砲', number: '7', primaryPos: '1B' }, { name: '李先發', number: '1', primaryPos: 'P' },
  { name: '趙替補', number: '55' }, { name: '黃代打', number: '56' }, { name: '吳沒上' },
]
/** 陳雙刀: 12 plate appearances, 5 for 11 (a double, a home run) with a walk, a hit in all four games; two innings on the mound, 9 batters, 4 strikeouts. */
const team: Dataset = {
  ...EMPTY_DATASET, games: G, roster,
  batting: [
    ...at(1, '陳雙刀', ['一安', '二安', '三振']), bat(2, '陳雙刀', '全壘打', { run: 1, rbi: 2 }), ...at(2, '陳雙刀', ['內滾', '保送']), ...at(3, '陳雙刀', ['一安', '外飛', '外飛']), ...at(4, '陳雙刀', ['一安', '內滾', '三振']),
    ...at(1, '林大棒', ['一安', '三振', '內滾']), ...at(2, '林大棒', ['內滾', '內滾', '內滾']), ...at(3, '林大棒', ['一安', '外飛', '內滾']), ...at(4, '林大棒', ['外飛', '內滾', '三振']),
    ...at(1, '王小砲', ['保送', '三振', '內滾']), ...at(2, '王小砲', ['內滾', '內滾', '保送']), ...at(3, '王小砲', ['一安', '外飛', '內滾']), ...at(4, '王小砲', ['外飛', '內滾', '三振']),
    ...at(2, '趙替補', ['內滾']), ...at(3, '趙替補', ['一安']), ...at(4, '黃代打', ['一安']),
  ],
  pitching: [
    ...[1, 2, 3, 4].flatMap((n) => [...inning(n, '李先發', [pit(n, '李先發', '一安', 'ER')]), ...inning(n, '李先發'), ...inning(n, '李先發')]),
    pit(2, '陳雙刀', '三振', 'I'), pit(2, '陳雙刀', '三振', 'II', 'CS'), pit(2, '陳雙刀', '一安'), pit(2, '陳雙刀', '內滾', 'III'),
    pit(4, '陳雙刀', '三振', 'I'), pit(4, '陳雙刀', '保送'), pit(4, '陳雙刀', '內滾', 'II'), pit(4, '陳雙刀', '保送'), pit(4, '陳雙刀', '三振', 'III'),
  ],
  fielding: [glove(1, '陳雙刀', 'SS', { po: 1, a: 5, e: 1 }), glove(2, '陳雙刀', 'P'), glove(1, '林大棒', 'LF')],
}

function Shell() { const { pathname, search } = useLocation(); return <><output data-testid="url">{pathname}{search}</output><Outlet /></> }
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><Routes><Route element={<Shell />}>
  <Route path="/players" element={<PlayersPage />} /><Route path="/batting" element={<BattingPage />} /><Route path="/pitching" element={<PitchingPage />} /><Route path="/fielding" element={<FieldingPage />} />
</Route></Routes></MemoryRouter>)
const player = (name: string, rest = '') => open(`/players?player=${encodeURIComponent(name)}${rest}`).container
const url = () => decodeURIComponent(screen.getByTestId('url').textContent ?? '')
const words = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\u200b/g, '')
/** the opening's or a dark block's figure as a screen reader has it, and the five under it */
const says = (box: Element) => ({ figure: words(box.querySelector('.figure .sr-only')), facts: [...box.querySelectorAll('dl > div')].map((d) => `${words(d.querySelector('dt'))} ${words(d.querySelector('dd'))}`) })

beforeEach(() => { localStorage.clear(); useDataStore.setState({ base: team, demo: false, filters: DEFAULT_FILTERS }); vi.stubGlobal('scrollTo', vi.fn()); Element.prototype.scrollIntoView = vi.fn() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('球員頁的開場', () => {
  it('his name, his number and who he is; the figure and the five under it are those of the tab being read', () => {
    const page = player('陳雙刀'), card = page.querySelector('#p-card')!
    expect(within(card as HTMLElement).getByRole('heading', { level: 2, name: '陳雙刀' })).toBeInTheDocument()
    expect(within(card as HTMLElement).getByText('游擊手、投手・右投右打')).toBeInTheDocument()
    // 5 for 11, a walk: .455 / .500 / (5 + 1 + 3) / 11 = .818
    expect(within(card as HTMLElement).getByText('4 場・12 打席')).toBeInTheDocument()
    expect(says(card)).toEqual({ figure: '1.318', facts: ['打擊率 .455', '上壘率 .500', '長打率 .818', '全壘打 1', '得分 1'] })
    fireEvent.click(screen.getByRole('tab', { name: '投球・2.0 局' }))
    // no earned run in two innings, a hit and two walks: WHIP 1.50
    expect(says(card)).toEqual({ figure: '0.00', facts: ['局 2.0', '三振 4', '保送 2', 'WHIP 1.50', '勝敗 0–0'] })
    fireEvent.click(screen.getByRole('tab', { name: '生涯・1 年' }))
    expect(says(card)).toEqual({ figure: '1.318', facts: ['出賽 4', '安打 5', '全壘打 1', '打點 2', '打擊率 .455'] })
  })
  it('a player with nothing in the games shown: his name, no figure, and a way to more games', () => {
    useDataStore.setState({ filters: { ...DEFAULT_FILTERS, from: '2026-10-01', to: '2026-10-01' } })
    const page = player('黃代打', '&tab=batting'), card = page.querySelector('#p-card')!
    expect(within(card as HTMLElement).getByRole('heading', { level: 2, name: '黃代打' })).toBeInTheDocument()
    expect(says(card)).toEqual({ figure: '', facts: [] })
    for (const part of ['#p-first', '#p-numbers', '#p-pct', '[data-other-half]']) expect(page.querySelector(part)).toBeNull()
    expect(screen.getByText('目前篩選條件下沒有打席')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '看全部期間' }))
    expect(screen.getByRole('tab', { name: '打擊・1 打席' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('全隊第一', () => {
  it('each place is the way to that ranking with him marked, and the runs he is on stand beside them', async () => {
    const page = player('陳雙刀', '&tab=batting'), card = page.querySelector<HTMLElement>('#p-first')!
    expect(within(card).getByRole('heading', { level: 2, name: '全隊第一' })).toBeInTheDocument()
    const links = within(within(card).getByRole('list', { name: '全隊第一' })).getAllByRole('link')
    // (王小砲 walked twice, 陳雙刀 once: no place in 保送; 規定打席 is 9, and all three regulars have it)
    expect(links.map((l) => l.getAttribute('aria-label'))).toEqual(['得分 1，全隊第一', '安打 5，全隊第一', '壘打數 9，全隊第一', '全壘打 1，全隊第一', '打點 2，全隊第一', '打擊率 .455，全隊第一', '上壘率 .500，全隊第一', '長打率 .818，全隊第一'])
    expect(decodeURIComponent(links[1].getAttribute('href')!)).toBe('/batting?sort=h&hl=陳雙刀')
    expect(within(card).getByRole('list', { name: '連續紀錄' }).textContent).toBe('連續安打4場')
    fireEvent.click(links[1])
    expect(url()).toContain('/batting?sort=h&hl=陳雙刀')
    await waitFor(() => expect(document.querySelector('th[aria-sort="descending"]')?.textContent).toBe('H'))
  })
  it('no first place and no run: no card', () => {
    expect(player('趙替補', '&tab=batting').querySelector('#p-first')).toBeNull()
  })
  it('a second place is said as such, a shared one as shared, and a run alone gets a card of its own name', () => {
    const item = (over: Partial<Place>): Place => ({ key: 'k', label: '三振率最低', value: '8%', place: 2, shared: false, to: '/batting?sort=k', ...over })
    const card = (c: Parameters<typeof PlayerPlacesCard>[0]['card'], runs: Parameters<typeof PlayerPlacesCard>[0]['runs'] = []) => { cleanup(); return render(<MemoryRouter><PlayerPlacesCard card={c} runs={runs} href={(to) => `${to}&hl=A`} /></MemoryRouter>).container }
    let box = card({ title: '全隊前三', items: [item({}), item({ key: 'hr', label: '全壘打', value: '2', place: 3, shared: true })] })
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual(['三振率最低 8%，全隊第 2', '全壘打 2，全隊並列第 3'])
    expect(screen.getAllByRole('listitem').map(words)).toEqual(['8%三振率最低第 2', '2全壘打並列第 3'])
    card({ title: '全隊第一', items: [item({ place: 1, shared: true })] })
    expect(screen.getByRole('link')).toHaveAccessibleName('三振率最低 8%，並列全隊第一')
    // (最快球速 has no ranking to open)
    card({ title: '全隊第一', items: [item({ place: 1, to: undefined })] })
    expect(screen.queryByRole('link')).toBeNull()
    box = card(null, [{ key: 'onBase', label: '連續上壘', n: '3', unit: '場' }])
    expect(within(box).getByRole('heading', { level: 2, name: '連續紀錄' })).toBeInTheDocument()
    expect(card(null)).toBeEmptyDOMElement()
  })
  it('every place opens a ranking that is sorted by it, the better end first', () => {
    const best = { name: '陳雙刀', pa: 99, r: 9, h: 9, tb: 9, hr: 9, rbi: 9, sb: 9, bb: 9, h2: 9, h3: 9, avg: 1, obp: 1, slg: 4, ops: 5, rispAB: 9, rispAvg: 1, kPct: 0, whiffPct: 0 }, worst = { pa: 99, r: 0, h: 0, tb: 0, hr: 0, rbi: 0, sb: 0, bb: 0, h2: 0, h3: 0, avg: 0, obp: 0, slg: 0, ops: 0, rispAB: 9, rispAvg: 0, kPct: 1, whiffPct: 1 }
    const arm = { name: '陳雙刀', outs: 99, era: 0, k: 9, w: 9, sv: 9, hld: 9, whip: 0, oppAvg: 0, kPct: 1, bbPct: 0, strikePct: 1, cswPct: 1 }, poor = { outs: 98, era: 9, k: 0, w: 0, sv: 0, hld: 0, whip: 9, oppAvg: 1, kPct: 0, bbPct: 1, strikePct: 0, cswPct: 0 }
    const glove = { name: '陳雙刀', a: 9, dp: 9, tc: 99, fpct: 1 }, butter = { a: 0, dp: 0, tc: 99, fpct: 0 }
    const all = [
      ...battingPlaces({ name: '陳雙刀', batters: [best, { ...worst, name: '乙' }, { ...worst, name: '丙' }] as unknown as BattingLine[], team: worst as unknown as BattingLine, games: 4, fielders: [glove, { ...butter, name: '乙' }, { ...butter, name: '丙' }] as unknown as FieldingStat[], teamFpct: 0.5 }),
      ...pitchingPlaces({ name: '陳雙刀', pitchers: [arm, { ...poor, name: '乙' }, { ...poor, name: '丙' }] as unknown as PitchingLine[], team: poor as unknown as PitchingLine, games: 4 }),
    ]
    expect(all.map((p) => p.key)).toHaveLength(16 + 3 + 12)
    const wrong: string[] = []
    for (const p of all) {
      cleanup()
      const { container } = open(`${p.to}&hl=${encodeURIComponent('陳雙刀')}`), low = p.to!.includes('dir=asc')
      if (container.querySelectorAll(`#stats th[aria-sort="${low ? 'ascending' : 'descending'}"]`).length !== 1) wrong.push(p.to!)
    }
    expect(wrong).toEqual([])
  }, 60_000)
})

describe('數據', () => {
  const cells = (page: Element) => [...page.querySelectorAll('#p-numbers li')].map((li) => ({ name: li.querySelector('a')?.getAttribute('aria-label'), to: decodeURIComponent(li.querySelector('a')?.getAttribute('href') ?? ''), note: words(li.lastElementChild) }))
  it('each figure says what it is made of and leads to the team’s ranking of it', () => {
    const page = player('陳雙刀', '&tab=batting'), all = cells(page)
    expect(all.slice(0, 4)).toEqual([
      { name: '打擊率 AVG .455，全隊排行', to: '/batting?sort=avg&hl=陳雙刀', note: '5 H / 11 AB' },
      { name: '上壘率 OBP .500，全隊排行', to: '/batting?sort=obp&hl=陳雙刀', note: '1 BB・0 HBP' },
      { name: '長打率 SLG .818，全隊排行', to: '/batting?sort=slg&hl=陳雙刀', note: '1 2B・0 3B・1 HR' },
      expect.objectContaining({ name: 'OPS 1.318，全隊排行', to: '/batting?sort=ops&hl=陳雙刀' }),
    ])
    // where he stood is said with his 守備率, the tenth
    expect(all).toHaveLength(10)
    expect(all[9]).toEqual({ name: '守備率 .857，全隊排行', to: '/fielding?sort=fpct&hl=陳雙刀', note: 'SS、P・7 次機會' })
    expect(screen.getByText('規定打席 9・已達')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: '投球・2.0 局' }))
    expect(cells(page)).toHaveLength(12)
    expect(screen.getByText('規定局數 4・還差 2.0 局')).toBeInTheDocument()
  })
  it('in the field without a chance: his position is there, the rate a dash; never in the field: no such figure', () => {
    expect(cells(player('林大棒')).at(-1)).toEqual({ name: '守備率 —，全隊排行', to: '/fielding?sort=fpct&hl=林大棒', note: 'LF・0 次機會' })
    cleanup()
    expect(cells(player('王小砲'))).toHaveLength(9)
  })
  it('a FIP below zero has a real minus sign, here and among the percentiles', () => {
    // 李先發 strikes out nobody; give 陳雙刀 nothing but strikeouts, enough of them to be ranked
    const ks = [2, 4].flatMap((n) => Array.from({ length: 6 }, (_, k) => pit(n, '陳雙刀', '三振', ['I', 'II', 'III'][k % 3])))
    useDataStore.setState({ base: { ...team, pitching: [...team.pitching.filter((p) => p.pitcher !== '陳雙刀'), ...ks] } })
    const page = player('陳雙刀', '&tab=pitching')
    const fip = cells(page)[1].name!
    expect(fip).toMatch(/^FIP −\d+\.\d\d，全隊排行$/)
    const row = within(page.querySelector<HTMLElement>('#p-pct')!).getAllByTestId('pct-row').find((r) => /FIP/.test(words(r)))!
    expect(words(row)).toContain(fip.slice(4, -5))
    expect(words(row)).not.toMatch(/-\d/)
  })
  it('a note breaks between its facts and says every one of them', () => {
    render(<MemoryRouter><PlayerNumbersCard cells={[{ label: 'K / BB', value: '6 / 1', note: 'K/7 10.50・K/9 13.50・BB/9 2.25' }, { label: '單場最多安打', value: '3', unit: '支', note: '2026/10/04 對 對手4', to: '/games/x', opens: '看這場' }]} rule="規定局數 7・已達" columns="grid-cols-2" /></MemoryRouter>)
    const [k, best] = screen.getAllByRole('listitem')
    expect(words(k)).toContain('K/7 10.50・K/9 13.50・BB/9 2.25')
    expect([...k.lastElementChild!.querySelectorAll('.relative')].map(words)).toEqual(['K/7 10.50', '・K/9 13.50', '・BB/9 2.25'])
    expect(within(k).queryByRole('link')).toBeNull()
    expect(within(best).getByRole('link')).toHaveAccessibleName('單場最多安打 3 支，看這場')
  })
})

describe('落點和隊內百分位', () => {
  it('enough plate appearances: his bars, the colours said once', () => {
    const page = player('陳雙刀', '&tab=batting'), pct = page.querySelector<HTMLElement>('#p-pct')!
    expect(within(pct).getByRole('heading', { name: '隊內百分位' })).toBeInTheDocument()
    expect(within(pct).getAllByTestId('pct-row').length).toBeGreaterThan(8)
    expect(within(pct).getAllByText('較差')).toHaveLength(1)
    fireEvent.click(within(pct).getByRole('tab', { name: '雷達' }))
    expect(within(page.querySelector<HTMLElement>('#p-pct')!).queryAllByTestId('pct-row')).toHaveLength(0)
    fireEvent.click(within(page.querySelector<HTMLElement>('#p-pct')!).getByRole('tab', { name: '長條' }))
    expect(within(page.querySelector<HTMLElement>('#p-pct')!).getAllByTestId('pct-row').length).toBeGreaterThan(8)
  })
  it('too few: one line says so, and his games so far stand beside the field instead, once', async () => {
    const page = player('趙替補', '&tab=batting')
    expect(page.querySelectorAll('[data-testid="pct-row"]')).toHaveLength(0)
    expect(within(page.querySelector<HTMLElement>('#p-pct')!).getByText('2 打席，滿 9 打席才排')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('heading', { name: /AVG \/ OPS 累積走勢/ })).toHaveLength(1))
    // the splits wait for the same sample
    expect(page.querySelector('#p-splits')).toBeNull()
    expect(page.querySelector('#p-log')).not.toBeNull()
  })
  it('one game: the line alone, no chart of a single point', () => {
    const page = player('黃代打', '&tab=batting')
    expect(within(page.querySelector<HTMLElement>('#p-pct')!).getByText('1 打席，滿 9 打席才排')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /累積走勢/ })).toBeNull()
  })
  it('no ball in play yet: one line instead of a field of zeros, on 打擊 and on 投球', () => {
    // (林大棒 against whom nobody has hit a ball: a strikeout and a walk; 黃代打 with a strikeout only)
    useDataStore.setState({ base: { ...team, batting: [...team.batting.filter((p) => p.batter !== '黃代打'), bat(4, '黃代打', '三振')], pitching: [...team.pitching, pit(3, '林大棒', '三振', 'I'), pit(3, '林大棒', '保送')] } })
    for (const [who, tab, title] of [['黃代打', 'batting', '落點'], ['林大棒', 'pitching', '被擊球落點']]) {
      const spray = player(who, `&tab=${tab}`).querySelector<HTMLElement>('#p-spray')!
      expect(within(spray).getByRole('heading', { name: title })).toBeInTheDocument()
      expect(within(spray).getByText('還沒有記到落點')).toBeInTheDocument()
      expect(within(spray).queryByText('LF')).toBeNull()
      cleanup()
    }
    // one ball in play is enough for the field
    expect(within(player('趙替補', '&tab=batting').querySelector<HTMLElement>('#p-spray')!).getAllByText('LF')).toHaveLength(1)
  })
  it('投球 the same: nine batters are too few, and no two parts of the page share a name', async () => {
    // (with a measured pitch 球速 is on the page too, where the chart of a larger sample would stand)
    useDataStore.setState({ base: { ...team, pitching: team.pitching.map((p) => (p.pitcher === '陳雙刀' ? { ...p, speeds: [121] } : p)) } })
    const page = player('陳雙刀', '&tab=pitching')
    expect(within(page.querySelector<HTMLElement>('#p-pct')!).getByText('面對 9 位打者，滿 10 位才排')).toBeInTheDocument()
    expect(page.querySelector('#p-speed')).not.toBeNull()
    await waitFor(() => expect(screen.getAllByRole('heading', { name: /ERA \/ WHIP 累積走勢/ })).toHaveLength(1))
    const ids = [...page.querySelectorAll('[id]')].map((e) => e.id)
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([])
    cleanup()
    // one outing: the card says what it waits for
    useDataStore.setState({ filters: { ...DEFAULT_FILTERS, from: '2026-10-02', to: '2026-10-02' } })
    player('陳雙刀', '&tab=pitching')
    expect(screen.getByText('投第二場之後會出現')).toBeInTheDocument()
  })
})

describe('另一半：會打也會投的球員', () => {
  it('打擊 ends on his pitching, and the whole block opens it at the top', () => {
    const page = player('陳雙刀', '&tab=batting'), block = page.querySelector<HTMLElement>('[data-other-half]')!
    expect(block).toHaveAccessibleName('投球：防禦率 0.00（2 場），2.0 局，4 三振，2 保送，WHIP 1.50，勝敗 0–0')
    // a card a strikeout, the one he took turned round
    expect(block.querySelectorAll('[data-k-row] > *')).toHaveLength(4)
    // nine batters faced are too few: his rates are grey, his counts are not
    const grey = [...block.querySelectorAll('dl > div')].filter((d) => /board-dim/.test(d.querySelector('dd')!.className)).map((d) => words(d.querySelector('dt')))
    expect(grey).toEqual(['WHIP'])
    fireEvent.click(block)
    expect(screen.getByRole('tab', { name: '投球・2.0 局' })).toHaveAttribute('aria-selected', 'true')
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
    // and 投球 on his batting: twelve plate appearances are enough, nothing grey
    const back = page.querySelector<HTMLElement>('[data-other-half]')!
    expect(back.getAttribute('aria-label')).toMatch(/^打擊：OPS 1\.318（4 場・12 打席），\.455 打擊率/)
    expect(back.querySelectorAll('[class*="board-dim"]')).toHaveLength(0)
    expect(back.querySelector('[data-k-row]')).toBeNull()
  })
  it('a player with one half has no such block, nor has 生涯', () => {
    expect(player('林大棒').querySelector('[data-other-half]')).toBeNull()
    cleanup()
    expect(player('李先發').querySelector('[data-other-half]')).toBeNull()
    cleanup()
    expect(player('陳雙刀', '&tab=career').querySelector('[data-other-half]')).toBeNull()
  })
  it('the cards past the end of the row are counted: nine on a phone, eighteen wider', () => {
    const cards = Array.from({ length: 21 }, (_, i) => ({ called: i === 0 }))
    const { container } = render(<MemoryRouter><OtherHalf title="投球" to="?tab=pitching" onOpen={() => {}} data={pitchingLead({ g: 5, ipDisplay: '15.0', k: 21, bb: 1, era: 1, whip: 1, w: 2, l: 0, sv: 0 } as PitchingLine)} cards={cards} /></MemoryRouter>)
    const row = container.querySelector('[data-k-row]')!
    expect(row.children).toHaveLength(18 + 2)
    expect([...row.children].slice(-2).map(words)).toEqual(['＋12', '＋3'])
  })
  it('no figure in that half: nothing is drawn', () => {
    const { container } = render(<MemoryRouter><OtherHalf title="打擊" to="?" onOpen={() => {}} data={battingLead(undefined)} /></MemoryRouter>)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('他的照片跟著分頁走', () => {
  const who: PhotoWho = { r: 1.5, x: 40, y: 20, w: 20, h: 70, c: 50, m: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }
  const both: PlayerPhoto = { bg: 'https://photos.test/bg.webp', fg: 'https://photos.test/fg.webp', look: { ...DEFAULT_LOOK, who }, bat: who }
  it('a front photo known to show him at bat steps back on 投球, where he is lit in the background; any other stays', () => {
    expect(photoFor(both, 'pitching')).toEqual({ bg: both.bg, look: both.look })
    for (const tab of ['batting', 'career', 'fielding'] as const) expect(photoFor(both, tab)).toBe(both)
    const { bat: _, ...unknown } = both
    expect(photoFor(unknown, 'pitching')).toBe(unknown)
    // nobody found in the background, or none: the front photo is all there is of him
    const lost = { ...both, look: DEFAULT_LOOK }, alone = { ...both, bg: undefined }
    expect(photoFor(lost, 'pitching')).toBe(lost)
    expect(photoFor(alone, 'pitching')).toBe(alone)
    expect(photoFor(undefined, 'pitching')).toBeUndefined()
  })
  it('the 打擊 block draws him at bat, alone; the 投球 block the background he pitches in', () => {
    const block = (title: '打擊' | '投球', photo: PlayerPhoto) => { cleanup(); return render(<MemoryRouter><OtherHalf title={title} to="?" onOpen={() => {}} data={battingLead({ g: 1, pa: 1, h: 1, hr: 0, r: 0, avg: 1, obp: 1, slg: 1, ops: 2 } as BattingLine)} photo={photo} number="82" /></MemoryRouter>).container }
    const srcs = (e: Element) => [...new Set([...e.querySelectorAll('img')].map((i) => i.getAttribute('src')))]
    expect(srcs(block('打擊', both))).toEqual([both.fg])
    expect(srcs(block('投球', both))).toEqual([both.bg])
    // without the knowledge of what the front photo shows: the one the opening did not lead with
    const { bat: _, ...unknown } = both
    expect(srcs(block('打擊', unknown))).toEqual([both.bg])
    expect(block('打擊', { look: DEFAULT_LOOK }).querySelector('img')).toBeNull()
  })
})
