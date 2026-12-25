/**
 * 2026-12-24, 總覽 in the new art direction: the season as one line score (整季計分牌), the four people, us and them, runs by inning,
 * who has batted and pitched the most, the running difference. What each says, what a click does, and what is there with little data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { InningTotalsCard } from '../components/charts/InningTotalsCard'
import { RunningDiffCard } from '../components/charts/RunningDiffCard'
import { TopBattersCard, TopPitchersCard } from '../components/ui/MostUsed'
import { PeopleTiles } from '../components/ui/PeopleTiles'
import { gamesThatFit, SeasonBoard } from '../components/ui/SeasonBoard'
import { TEAM } from '../config/team'
import { setLiveGameIds, setSuspendedGameIds } from '../data/liveGames'
import type { PersonFact } from '../data/people'
import { lastMeeting } from '../data/seasonBoard'
import { battingLines, pitchingLines, summarizeGame, teamBatting } from '../data/stats'
import type { Role } from '../data/supabase'
import { DEFAULT_FILTERS, DEFAULT_PARAMS, EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'
import { OverviewPage } from '../pages/Overview'
import { useDataStore } from '../store/data'

const gid = (n: number) => `G202610${String(n).padStart(2, '0')}-01`
const game = (n: number, extra: Partial<Game> = {}): Game => ({ id: gid(n), date: `2026-10-${String(n).padStart(2, '0')}`, tournament: '系際盃', opponent: `對手${n}`, homeAway: '主', innings: 7, ...extra })
const bat = (gameId: string, batter: string, result: string, extra: Partial<BattingPA> = {}): BattingPA => ({ gameId, inning: 1, batter, order: 1, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...extra })
const pit = (gameId: string, pitcher: string, result: string, code: string, inning = 1): PitchingPA => ({ gameId, inning, pitcher, oppBatter: '', pitches: ['IP'], result, code, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0 })
/** Game `n`, `us`:`opp`, all in the first inning. 打者1…打者12 bat (all twelve by the tenth game), the first ones more often; 投手1…投手6 take turns, one inning each time. */
const rows = (n: number, us: number, opp: number) => ({
  batting: Array.from({ length: 12 }, (_, i) => i).filter((i) => (n + 2) % (i + 1) === 0 || i < 3).map((i, k) => bat(gid(n), `打者${i + 1}`, k < us ? '全壘打' : '內滾', { run: k < us ? 1 : 0 })),
  pitching: [...Array.from({ length: opp }, () => pit(gid(n), `投手${((n - 1) % 6) + 1}`, '全壘打', 'ER')), ...['I', 'II', 'III'].map((c) => pit(gid(n), `投手${((n - 1) % 6) + 1}`, '三振', c))],
})
/** [ours, theirs] of game 1, 2, 3… */
const season = (...scores: Array<[number, number]>): Dataset => {
  const all = scores.map(([us, opp], i) => rows(i + 1, us, opp))
  return { ...EMPTY_DATASET, games: scores.map((_, i) => game(i + 1)), batting: all.flatMap((r) => r.batting), pitching: all.flatMap((r) => r.pitching) }
}
const of = (ds: Dataset) => ds.games.filter((g) => !g.status).map((g) => summarizeGame(ds, g))
const NEXT = game(30, { status: 'scheduled', opponent: '政治', time: '14:30', venue: '新生球場' })
const TEN: Array<[number, number]> = [[3, 1], [1, 2], [2, 2], [3, 0], [1, 0], [2, 1], [3, 2], [1, 3], [2, 0], [3, 1]]
const board = () => screen.getByRole('list', { name: '各場比分' })
const plates = (link: HTMLElement) => [...link.querySelectorAll('.plate')].map((p) => `${p.textContent}${p.classList.contains('is-dim') ? ' dim' : ''}`)

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 9, 20, 10, 0)); setLiveGameIds([]); setSuspendedGameIds([]) })
afterEach(() => { cleanup(); vi.useRealTimers(); setLiveGameIds([]); setSuspendedGameIds([]); localStorage.clear() })

describe('整季計分牌', () => {
  const show = (ds: Dataset, next?: Game) => render(<MemoryRouter><SeasonBoard summaries={of(ds)} next={next} /></MemoryRouter>)
  it('a column a game leads to it and says it in words; the side that lost is dim, a tie keeps both bright', () => {
    show(season([3, 1], [1, 2], [2, 2]))
    const [won, lost, tied] = within(board()).getAllByRole('link')
    expect(won).toHaveAccessibleName('10/1（四）對對手1，3 比 1，勝')
    expect(won).toHaveAttribute('href', `/games?game=${gid(1)}`)
    expect(plates(won)).toEqual(['3', '1 dim'])
    expect(lost).toHaveAccessibleName('10/2（五）對對手2，1 比 2，敗')
    expect(plates(lost)).toEqual(['1 dim', '2'])
    expect(tied).toHaveAccessibleName('10/3（六）對對手3，2 比 2，和')
    expect(plates(tied)).toEqual(['2', '2'])
    expect(screen.getByText('總分 6 比 5，每場 2.0 比 1.7')).toBeInTheDocument()
  })
  it('ten games: the first three in one column with their sums and record, then the newest seven; the total is of all ten', () => {
    show(season(...TEN))
    const links = within(board()).getAllByRole('link')
    expect(links).toHaveLength(8)
    // 3:1, 1:2, 2:2
    expect(links[0]).toHaveAccessibleName('更早 3 場，6 比 5，1 勝 1 敗 1 和：全部比賽')
    expect(links[0]).toHaveAttribute('href', '/games?view=results')
    expect(links[0].textContent).toContain('1–1–1')
    expect(links[1]).toHaveAccessibleName(/^10\/4（日）對對手4，3 比 0/)
    expect(screen.getByText('總分 21 比 12，每場 2.1 比 1.2')).toBeInTheDocument()
  })
  it('the next game is an empty place at the end, with its hour and its side of the field; no hour, no line for it', () => {
    show(season([3, 1]), NEXT)
    const links = within(board()).getAllByRole('link'), last = links.at(-1)!
    expect(last).toHaveAccessibleName('下一場 10/30（五）14:30 對政治，主場，新生球場')
    expect(last).toHaveAttribute('href', '/games?view=schedule')
    expect(last.querySelector('.plate.is-slot')!.textContent).toBe('14:30主場')
    cleanup(); show(season([3, 1]), { ...NEXT, time: undefined, venue: undefined, homeAway: '客' })
    expect(within(board()).getAllByRole('link').at(-1)).toHaveAccessibleName('下一場 10/30（五）對政治，客場')
    expect(board().querySelector('.plate.is-slot')!.textContent).toBe('客場')
  })
  it('one game is one column: its total would be that game again', () => {
    show(season([3, 1]))
    expect(within(board()).getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByText('總分')).toBeNull()
    expect(screen.queryByText(/^總分 /)).toBeNull()
  })
  it('a game being recorded keeps both sides bright, says so and is in no sum; one put aside says 保留中', () => {
    const ds = season([3, 1], [1, 2], [3, 0])
    setLiveGameIds([gid(3)]); show(ds)
    const live = within(board()).getAllByRole('link').at(-1)!
    expect(live).toHaveAccessibleName('10/3（六）對對手3，比賽進行中，目前 3 比 0')
    expect(plates(live)).toEqual(['3', '0'])
    expect(screen.getByText('總分 4 比 3，每場 2.0 比 1.5')).toBeInTheDocument()
    cleanup(); setSuspendedGameIds([gid(3)]); show(ds)
    expect(within(board()).getAllByRole('link').at(-1)).toHaveAccessibleName('10/3（六）對對手3，保留中，目前 3 比 0')
  })
  it('the game under the mouse opens to its innings and who decided it, the last one gives its room back; no white label of the browser', () => {
    // (jsdom lays nothing out: a desktop's opening, three columns of 84 px)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'OL' ? 268 : 1192 })
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }); vi.setSystemTime(new Date(2026, 9, 20, 10, 0))
    try {
      const ds = season([3, 1], [1, 2])
      render(<MemoryRouter><section className="lead"><SeasonBoard summaries={of(ds)} next={NEXT} starsOf={() => [{ label: '勝投', name: '投手1' }]} metOf={(g) => lastMeeting(ds, g)} /></section></MemoryRouter>)
      const over = (i: number, pointerType = 'mouse') => { const e = new MouseEvent('pointerover', { bubbles: true }); Object.defineProperty(e, 'pointerType', { value: pointerType }); fireEvent(within(board()).getAllByRole('listitem')[i], e); act(() => { vi.advanceTimersByTime(200) }) }
      const opened = () => within(board()).getAllByRole('listitem').map((li) => li.hasAttribute('data-open'))
      expect(opened()).toEqual([false, false, false])
      over(0, 'touch'); expect(opened()).toEqual([false, false, false])
      over(0); expect(opened()).toEqual([true, false, false])
      const drawer = within(board()).getAllByRole('listitem')[0].textContent!
      expect(drawer).toContain('週四・系際盃'); expect(drawer).toContain('勝投 投手1')
      over(2); expect(opened()).toEqual([false, false, true])
      expect(within(board()).getAllByRole('listitem')[2].textContent).toContain('10 天後還沒交手過・新生球場')
      fireEvent.pointerLeave(board()); act(() => { vi.advanceTimersByTime(400) })
      // (jsdom's pointerleave has no pointerType: the keyboard's way out)
      act(() => within(board()).getAllByRole('link')[1].focus()); act(() => { vi.advanceTimersByTime(50) }); expect(opened()).toEqual([false, true, false])
      act(() => (document.activeElement as HTMLElement).blur()); act(() => { vi.advanceTimersByTime(200) }); expect(opened()).toEqual([false, false, false])
      expect(board().querySelector('[title]')).toBeNull()
    } finally { vi.restoreAllMocks() }
  })
  it('the first time the plates are hung one after the other and the total adds up; what is read out is the whole season', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 9, 20, 10, 0))
    const ds = season([3, 1], [1, 2], [2, 2]), ui = <MemoryRouter><SeasonBoard summaries={of(ds)} hang /></MemoryRouter>
    const total = () => screen.getByText('總分').parentElement!.querySelector('.plate')!.textContent
    const { unmount } = render(ui)
    expect(board().querySelectorAll('.hung')).toHaveLength(3)
    expect(total()).toBe('0'); expect(screen.getByText('總分 6 比 5，每場 2.0 比 1.7')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(150) }); expect(total()).toBe('3')
    act(() => { vi.advanceTimersByTime(1000) }); expect(total()).toBe('6'); expect(board().querySelectorAll('.hung')).toHaveLength(0)
    // back on the page they hang there already
    unmount(); render(ui); expect(total()).toBe('6'); expect(board().querySelectorAll('.hung')).toHaveLength(0)
  })
  it('the last meeting with the next opponent: the newest finished game against them, and 還沒交手過 without one', () => {
    const ds = season([3, 1], [1, 2]), again = { ...NEXT, opponent: '對手2' }
    expect(lastMeeting(ds, again)).toBe('上次 1:2 敗')
    expect(lastMeeting(ds, NEXT)).toBe('還沒交手過')
  })
  it('seven games have a column of their own; fewer where a column would be narrower than its date', () => {
    // [the opening's width, what the words have of it, a next game?]
    expect(gamesThatFit(0, 0, true)).toBe(7)
    expect(gamesThatFit(1192, 1112, true)).toBe(7)
    expect(gamesThatFit(820, 752, true)).toBe(7)
    expect(gamesThatFit(390, 350, true)).toBe(7)
    expect(gamesThatFit(360, 320, false)).toBe(7)
    expect(gamesThatFit(360, 320, true)).toBe(6)
    expect(gamesThatFit(320, 280, true)).toBe(5)
    expect(gamesThatFit(120, 80, true)).toBe(1)
  })
})

describe('四個人', () => {
  const facts: PersonFact[] = [
    { id: 'a', player: '甲', side: 'bat', figure: '4', unit: '場', what: '連續安打', note: '' },
    { id: 'b', player: '乙', side: 'pitch', figure: '16', unit: '次', what: '三振', note: '全隊最多' },
  ]
  const show = (links?: boolean) => render(<MemoryRouter><PeopleTiles people={facts} numberOf={(n) => (n === '甲' ? '99' : undefined)} links={links} /></MemoryRouter>)
  it('each leads to his page, on the side he is there for', () => {
    show()
    expect(screen.getByRole('link', { name: '甲：連續安打 4 場' })).toHaveAttribute('href', `/players?player=${encodeURIComponent('甲')}&tab=batting`)
    expect(screen.getByRole('link', { name: '乙：三振 16 次，全隊最多' })).toHaveAttribute('href', `/players?player=${encodeURIComponent('乙')}&tab=pitching`)
  })
  it('the same words and no way in for a reader the player pages are closed to', () => {
    show(false)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByRole('img', { name: '甲：連續安打 4 場' })).toBeInTheDocument()
  })
  it('without a photo his number stands there; without either, the ball’s seams; nobody, nothing', () => {
    useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, configured: false } })
    const { container } = show()
    const [a, b] = [...container.querySelectorAll('[data-portrait]')]
    expect([a.getAttribute('data-portrait'), a.querySelector('.figure')!.textContent]).toEqual(['number', '99'])
    expect([b.getAttribute('data-portrait'), !!b.querySelector('svg')]).toEqual(['none', true])
    cleanup(); expect(render(<MemoryRouter><PeopleTiles people={[]} numberOf={() => undefined} /></MemoryRouter>).container.textContent).toBe('')
  })
})

describe('各局得分合計', () => {
  it('says every inning in words: both sides and how many games got there; an inning nobody reached says that', () => {
    render(<InningTotalsCard innings={[{ inning: 1, us: 30, opp: 12, games: 7 }, { inning: 2, us: 0, opp: 3, games: 6 }, { inning: 3, us: 0, opp: 0, games: 0 }]} />)
    const items = within(screen.getByRole('list', { name: '各局得分合計' })).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('.sr-only')!.textContent)).toEqual(['第 1 局：我隊 30 分，對手 12 分，7 場', '第 2 局：我隊 0 分，對手 3 分，6 場', '第 3 局：沒打到'])
    // what is drawn is not read a second time
    expect(items[0].querySelectorAll(':scope > span:not([aria-hidden]):not(.sr-only)')).toHaveLength(0)
    const height = (li: HTMLElement, side: string) => (li.querySelector(`[data-bar="${side}"]`) as HTMLElement).style.height
    expect([height(items[0], 'us'), height(items[0], 'opp'), height(items[1], 'opp')]).toEqual(['100%', '100%', '25%'])
    expect(screen.getByText('場數：打到那局的比賽')).toBeInTheDocument()
  })
  it('one game needs no count of games', () => {
    render(<InningTotalsCard innings={[{ inning: 1, us: 4, opp: 3, games: 1 }]} />)
    expect(screen.queryByText(/場數/)).toBeNull()
    expect(screen.getByText('第 1 局：我隊 4 分，對手 3 分')).toBeInTheDocument()
  })
})

describe('累計得失分差', () => {
  const games = [['2026-10-01', 5, 1], ['2026-10-02', 0, 6], ['2026-10-03', 9, 2]].map(([date, us, opp], i) => ({ id: `g${i}`, date: String(date), opponent: `對手${i}`, us: Number(us), opp: Number(opp) }))
  const show = (gs = games) => { const picked: string[] = []; render(<RunningDiffCard games={gs} onPick={(g) => picked.push(g.id)} />); return picked }
  it('a game a point: a click opens it, and its label says the game and the sum after it', () => {
    const picked = show(), points = screen.getAllByRole('button')
    expect(points.map((b) => b.getAttribute('aria-label'))).toEqual(['10/1（四）對對手0 5 比 1，累計 +4', '10/2（五）對對手1 0 比 6，累計 −2', '10/3（六）對對手2 9 比 2，累計 +5'])
    fireEvent.click(points[1])
    expect(picked).toEqual(['g1'])
  })
  it('one stop of the keyboard, on the newest game; ← → Home End walk the games', () => {
    show()
    const points = screen.getAllByRole('button'), stops = () => points.map((b) => b.tabIndex)
    expect(stops()).toEqual([-1, -1, 0])
    points[2].focus()
    fireEvent.keyDown(points[2], { key: 'ArrowLeft' }); expect(points[1]).toHaveFocus(); expect(stops()).toEqual([-1, 0, -1])
    fireEvent.keyDown(points[1], { key: 'Home' }); expect(points[0]).toHaveFocus()
    fireEvent.keyDown(points[0], { key: 'ArrowLeft' }); expect(points[0]).toHaveFocus()
    fireEvent.keyDown(points[0], { key: 'End' }); expect(points[2]).toHaveFocus()
  })
  it('one game is a point, not a line; across seasons each starts at 0 under its name, and a label says the year', () => {
    show(games.slice(0, 1)); expect(screen.queryByText('累計得失分差')).toBeNull()
    cleanup(); show([{ ...games[0], id: 'old', date: '2025-10-01' }, ...games])
    expect(screen.getByText('2025 年')).toBeInTheDocument()
    expect(screen.getByText('2026 年')).toBeInTheDocument()
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))[1]).toBe('2026/10/1（四）對對手0 5 比 1，累計 +4')
  })
})

describe('打席最多的十個人・投最多局的五個人', () => {
  const ds = season(...TEN), batters = battingLines(ds, ds.batting, DEFAULT_PARAMS), team = teamBatting(ds, ds.batting, DEFAULT_PARAMS)
  const pitchers = pitchingLines(ds.pitching, ds.games, DEFAULT_PARAMS)
  it('ten of the twelve, by plate appearances and then OPS; a row opens the player', () => {
    const opened: string[] = []
    render(<TopBattersCard batters={batters} team={team} onOpen={(n) => opened.push(n)} />)
    const table = screen.getByRole('table', { name: '打席最多的十個人' }), names = within(table).getAllByRole('rowheader').map((th) => th.textContent)
    const expected = [...batters].sort((a, b) => b.pa - a.pa || b.ops! - a.ops!).map((l) => l.name).slice(0, 10)
    expect(batters.length).toBeGreaterThan(10)
    expect(names).toEqual(expected)
    fireEvent.click(within(table).getAllByRole('row')[2]); expect(opened).toEqual([expected[1]])
    fireEvent.click(within(table).getByRole('button', { name: new RegExp(`^${expected[0]}：\\d+ 打席，打擊率 \\S+，OPS \\S+$`) })); expect(opened[1]).toBe(expected[0])
    // the team's own OPS is one line down the whole table, said once at its head
    expect(document.querySelectorAll('[data-line="team"]')).toHaveLength(1)
    expect(within(table).getByText(/^全隊 /)).toBeInTheDocument()
  })
  it('a bar is in our colour from the team’s OPS up, pale under it', () => {
    render(<TopBattersCard batters={batters} team={team} onOpen={() => {}} />)
    for (const tr of screen.getAllByRole('row').slice(1)) {
      const ops = Number(within(tr).getAllByRole('cell')[2].textContent)
      expect(tr.querySelector('[data-bar]')!.getAttribute('data-bar')).toBe(ops >= Number(team.ops!.toFixed(3)) ? 'ours' : 'pale')
    }
  })
  it('five of the six pitchers by innings; an 防禦率 over less than one game is grey, and the card says so', () => {
    const opened: string[] = [], lines = pitchers.map((p) => (p.name === '投手1' ? { ...p, outs: 21, ipDisplay: '7.0' } : p))
    render(<TopPitchersCard pitchers={lines} inningsPerGame={7} onOpen={(n) => opened.push(n)} />)
    const table = screen.getByRole('table', { name: '投最多局的五個人' }), trs = within(table).getAllByRole('row').slice(1)
    expect(trs).toHaveLength(5)
    expect(trs[0].textContent).toContain('投手17.0')
    const era = (tr: HTMLElement) => within(tr).getAllByRole('cell')[1].querySelector('.figure')!
    expect(era(trs[0]).className).not.toContain('text-ink-2')
    expect(era(trs[1]).className).toContain('text-ink-2')
    expect(screen.getByText('灰字未滿 7 局')).toBeInTheDocument()
    fireEvent.click(trs[0]); expect(opened).toEqual(['投手1'])
    cleanup(); render(<TopPitchersCard pitchers={lines.filter((p) => p.name === '投手1')} inningsPerGame={7} onOpen={() => {}} />)
    expect(screen.queryByText(/灰字/)).toBeNull()
  })
  it('with everyone on the list nobody has 「最多」; with nobody there is no card', () => {
    render(<><TopBattersCard batters={batters.slice(0, 3)} team={team} onOpen={() => {}} /><TopPitchersCard pitchers={pitchers.slice(0, 2)} inningsPerGame={7} onOpen={() => {}} /></>)
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['打者', '投手'])
    cleanup(); render(<><TopBattersCard batters={[]} team={team} onOpen={() => {}} /><TopPitchersCard pitchers={[]} inningsPerGame={7} onOpen={() => {}} /></>)
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('總覽', () => {
  const Where = () => { const l = useLocation(); return <output>{decodeURIComponent(l.pathname + l.search)}</output> }
  const open = (ds: Dataset, role: Role | null = 'player', filters: Partial<typeof DEFAULT_FILTERS> = {}) => {
    const user = { id: 'u1', email: 'c@team.tw' } as User
    // (this site's player pages are open to all; the tests keep the gate, as the 校隊's and 霸龍's sites do)
    useDataStore.setState({ base: ds, demo: false, registrations: [], filters: { ...DEFAULT_FILTERS, ...filters }, seasonFrom: '', cloud: { ...useDataStore.getState().cloud, configured: true, authReady: true, status: 'ready', loadedAt: new Date().toISOString(), user: role ? user : null, role } as never })
    return render(<MemoryRouter><OverviewPage /><Where /></MemoryRouter>)
  }
  const heads = () => screen.getAllByRole('heading').map((h) => h.textContent)
  afterEach(() => { cleanup(); useDataStore.setState({ filters: DEFAULT_FILTERS, cloud: { ...useDataStore.getState().cloud, configured: false, status: 'off', user: null, role: null } as never }) })
  const ds = { ...season(...TEN), games: [...season(...TEN).games, NEXT] }

  it('the opening, the people, then the numbers, each once', async () => {
    open(ds)
    expect(await screen.findByRole('heading', { name: 'OPS / OBP 走勢' })).toBeInTheDocument()
    expect(heads()).toEqual([TEAM.org, '本季看點', '我隊和對手', '各局得分合計', '打席最多的十個人', '投最多局的五個人', '累計得失分差', 'OPS / OBP 走勢'])
    const hero = screen.getByRole('region', { name: '球季概況' })
    expect(within(hero).getByLabelText('戰績 7 勝 2 敗 1 和')).toBeInTheDocument()
    expect(within(hero).getByText('+9')).toBeInTheDocument()
    expect(within(hero).getByText('.778')).toBeInTheDocument()
    // the last point of the running line is the opening's 得失分差
    expect(screen.getAllByRole('button', { name: /累計 / }).at(-1)).toHaveAccessibleName(/累計 \+9$/)
    fireEvent.click(screen.getByRole('table', { name: '投最多局的五個人' }).querySelectorAll('tbody tr')[0])
    expect(screen.getByRole('status').textContent).toMatch(/^\/players\?player=投手\d&tab=pitching$/)
  })
  it('the next game keeps to the page’s filters', () => {
    open(ds); expect(within(board()).getByRole('link', { name: /^下一場/ })).toBeInTheDocument()
    cleanup(); open(ds, 'player', { opponent: ['對手1', '對手2'] })
    expect(within(board()).queryByRole('link', { name: /^下一場/ })).toBeNull()
    expect(within(board()).getAllByRole('link')).toHaveLength(2)
  })
  it('one game: no total, no running line, no trend; a filter that leaves none says so', () => {
    open(ds, 'player', { opponent: ['對手1'] })
    expect(heads()).toEqual([TEAM.org, '本季看點', '我隊和對手', '各局得分合計', '打者', '投手'])
    expect(screen.queryByText(/^總分 /)).toBeNull()
    cleanup(); open(ds, 'player', { opponent: ['政治'] })
    expect(screen.getByText('這個篩選沒有比賽')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '球季概況' })).toBeNull()
  })
  it('a reader below 球員: the season, the four people without a way in, the recent games, and how to sign in', () => {
    open(ds, null)
    expect(heads()).toEqual([TEAM.org, '本季看點', '近期比賽'])
    expect(document.querySelector('a[href^="/players"]')).toBeNull()
    expect(within(screen.getByRole('region', { name: '近期比賽' })).getAllByRole('button', { name: /看這場$/ })).toHaveLength(4)
    expect(screen.getByRole('link', { name: '近期比賽：全部比賽' })).toHaveAttribute('href', '/games?view=results')
    expect(screen.getByRole('region', { name: '登入看完整數據' })).toBeInTheDocument()
    expect(within(board()).getAllByRole('link')).toHaveLength(9)
  })
})
