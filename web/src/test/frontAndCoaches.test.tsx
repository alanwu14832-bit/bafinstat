/**
 * 2026-12-22: the front page (the last game's date, the next game's place, no story links to a closed page), 比賽 in the week
 * before a game (the newest results under 接下來, 賽前近況 on the next game's row for 教練以上), and 賽前近況 (no opponent half
 * before a first meeting, 今天的狀況 when nothing is scheduled, 手感 against the team's OPS, who is offered as a pitcher).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { PeopleTiles } from '../components/ui/PeopleTiles'
import { SeasonHero } from '../components/ui/SeasonHero'
import { Reveal } from '../components/motion/Reveal'
import { GamesPage } from '../pages/Games'
import { PregamePage } from '../pages/Pregame'
import { defaultPregameGame, pregameReport, todayGame } from '../data/pregame'
import { restBoard } from '../data/pitchRest'
import { summarizeGame, teamSummary } from '../data/stats'
import { useDataStore } from '../store/data'
import type { Role } from '../data/supabase'
import type { PersonFact } from '../data/people'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'

const TODAY = '2026-12-22'
const g = (id: string, date: string, opponent: string, extra: Partial<Game> = {}): Game => ({ id, date, tournament: '系際盃', opponent, homeAway: '主', innings: 7, ...extra })
const bat = (gameId: string, batter: string, result: string, extra: Partial<BattingPA> = {}): BattingPA => ({ gameId, inning: 1, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...extra })
const pit = (gameId: string, pitcher: string, n: number, extra: Partial<PitchingPA> = {}): PitchingPA => ({ gameId, inning: 1, pitcher, oppBatter: '', pitches: [...Array.from({ length: n - 1 }, () => 'F' as const), 'IP'], result: '內滾', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...extra })
const PLAYED = [g('G20261101-01', '2026-11-01', '資管'), g('G20261110-01', '2026-11-10', '會計'), g('G20261115-01', '2026-11-15', '化工'), g('G20261221-01', '2026-12-21', '電機')]
const NEXT = g('G20261225-01', '2026-12-25', '政治', { status: 'scheduled', time: '14:30' })
const base: Dataset = {
  ...EMPTY_DATASET,
  // 乙 has no position typed; 丙 is a pitcher who has not thrown; 戊 left the team
  roster: [{ name: '丙', primaryPos: 'P' }, { name: '乙' }, { name: '甲', primaryPos: 'P' }, { name: '丁' }, { name: '戊', primaryPos: 'P', status: '畢業' }],
  games: [...PLAYED, NEXT],
  batting: PLAYED.map((x) => bat(x.id, '甲', '一安', { run: 1 })),
  pitching: [pit(PLAYED[0].id, '乙', 40, { oppOrder: 3 }), pit(PLAYED[0].id, '丁', 12, { oppOrder: 4, oppBatter: '陳' }), pit(PLAYED[0].id, '戊', 90), pit(PLAYED[3].id, '甲', 89)],
}
const user = { id: 'u1', email: 'c@team.tw' } as User
const as = (role: Role | null, ds: Dataset = base) => {
  const cloud = useDataStore.getState().cloud
  useDataStore.setState({ base: ds, demo: false, registrations: [], cloud: { ...cloud, configured: true, authReady: true, user: role ? user : null, role, isEditor: role === 'recorder' || role === 'admin' } })
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 22, 10, 0)) })
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); useDataStore.setState({ registrations: [], cloud: { ...useDataStore.getState().cloud, configured: false } }) })

// 2026-12-24: the pills of the opening (最近一場, 下一場) are columns of 整季計分牌, and its story cards are the four people under it.
// What these tests guard is as before: the last game's date, the next one's place, no way in to a page the reader cannot open.
describe('the opening of 總覽', () => {
  const hero = (next?: Game) => { const ss = PLAYED.map((x) => summarizeGame(base, x)); render(<MemoryRouter><SeasonHero summary={teamSummary(ss)} summaries={ss} next={next} title="系隊" /></MemoryRouter>) }
  it('the last game says its date, the next one its place when there is one', () => {
    as(null)
    hero({ ...NEXT, venue: '新生球場' })
    expect(screen.getByRole('link', { name: /^12\/21（一）對電機，1 比 / })).toHaveAttribute('href', '/games?game=G20261221-01')
    expect(screen.getByRole('link', { name: '下一場 12/25（五）14:30 對政治，主場，新生球場' })).toBeInTheDocument()
    cleanup()
    hero(NEXT)
    expect(screen.getByRole('link', { name: '下一場 12/25（五）14:30 對政治，主場' })).toBeInTheDocument()
  })
  // (it used to read 還沒排定, a link for the staff: an empty place says nothing the other columns need; games are added on 比賽 › 賽程)
  it('nothing scheduled: no place for a next game, whoever looks', () => {
    for (const role of [null, 'recorder'] as const) {
      as(role); hero()
      expect(screen.queryByText(/下一場|還沒排定/)).toBeNull()
      expect(within(screen.getByRole('list', { name: '各場比分' })).getAllByRole('link')).toHaveLength(PLAYED.length)
      cleanup()
    }
  })
  it('the four people lead to the player only where his page is open', () => {
    const people: PersonFact[] = [{ id: 'hit', player: '甲', side: 'bat', figure: '4', unit: '場', what: '連續安打', note: '' }]
    const tiles = (links: boolean) => render(<MemoryRouter><PeopleTiles people={people} numberOf={() => undefined} links={links} /></MemoryRouter>)
    as(null); tiles(false)
    expect(screen.getByRole('img', { name: '甲：連續安打 4 場' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /連續安打/ })).toBeNull()
    cleanup(); tiles(true)
    expect(screen.getByRole('link', { name: /連續安打/ })).toHaveAttribute('href', `/players?player=${encodeURIComponent('甲')}&tab=batting`)
  })
})

describe('比賽 in the week before a game', () => {
  const page = () => render(<MemoryRouter initialEntries={['/games']}><GamesPage /></MemoryRouter>)
  it('opens on 賽程 with the newest three results under it; 看全部成績 goes to all of them', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    as(null); page()
    const recent = screen.getByRole('region', { name: '近期比賽' })
    expect(within(recent).getAllByRole('button', { name: /看這場$/ }).map((b) => b.getAttribute('aria-label')!.slice(0, 10))).toEqual(['2026-12-21', '2026-11-15', '2026-11-10'])
    expect(screen.getByText('場地未定')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /看全部成績/ }))
    expect(screen.getAllByRole('button', { name: /看這場$/ })).toHaveLength(4)
    expect(screen.queryByRole('region', { name: '近期比賽' })).toBeNull()
    scroll.mockRestore()
  })
  it('賽前近況 stands on the next game only, for 教練以上', () => {
    const later = g('G20261228-01', '2026-12-28', '地質', { status: 'scheduled' })
    const ds = { ...base, games: [...base.games, later] }
    as('coach', ds); page()
    expect(screen.getAllByRole('link', { name: '賽前近況' }).map((a) => a.getAttribute('href'))).toEqual([`/pregame?game=${NEXT.id}`])
    cleanup(); as('player', ds); page()
    expect(screen.queryByRole('link', { name: '賽前近況' })).toBeNull()
  })
})

// 2026-12-24: the page in the new art direction. The meetings are plates (a line score) instead of bars, 對手 is a region of the page, a
// batter's days are dots on one scale, drawn from five plate appearances on. What each of these tests guards has stayed.
describe('賽前近況', () => {
  const page = (path = '/pregame') => render(<MemoryRouter initialEntries={[path]}><PregamePage /></MemoryRouter>)
  it('a first meeting: no opponent half and no counts of meetings; with one they are there', () => {
    as('coach'); page()
    expect(screen.getByText('vs 政治')).toBeInTheDocument()
    expect(screen.getByText(/還沒交手過/)).toBeInTheDocument()
    const theirs = () => ({ parts: ['對方打線', '守備參考', '對方投手'].map((t) => screen.queryByText(t)), record: screen.queryByRole('region', { name: '交手紀錄' }), innings: screen.queryByRole('table', { name: '交手的逐局比分' }), half: screen.queryByRole('region', { name: /^對手/ }) })
    expect(theirs()).toEqual({ parts: [null, null, null], record: null, innings: null, half: null })
    expect(screen.getByText('投手可用度')).toBeInTheDocument()
    cleanup(); as('coach', { ...base, games: [...PLAYED, { ...NEXT, opponent: '資管' }] }); page()
    const met = theirs()
    for (const e of [...met.parts, met.record, met.innings, met.half]) expect(e).toBeInTheDocument()
    // their batters nobody named, by their spot
    const lineup = screen.getByRole('table', { name: '對方打線' })
    fireEvent.click(within(lineup).getByRole('button', { name: /^第 3 棒/ }))
    expect(within(lineup).getByRole('button', { name: /^陳/ })).toBeInTheDocument()
  })
  it('nothing scheduled: 今天的狀況, so yesterday\'s 89 pitches rest him; a game by link still opens', () => {
    const ds = { ...base, games: PLAYED }
    expect(defaultPregameGame(ds, TODAY)).toBeUndefined()
    expect(pregameReport(ds, todayGame(TODAY)).rest.resting.map((s) => s.name)).toEqual(['甲'])
    // a game played today counts too
    const now = { ...ds, games: [...PLAYED, g('G20261222-01', TODAY, '物理')], pitching: [...ds.pitching, pit('G20261222-01', '乙', 60)] }
    expect(pregameReport(now, todayGame(TODAY)).rest.resting.map((s) => s.name).sort()).toEqual(['乙', '甲'].sort())
    as('coach', ds); page()
    const head = screen.getByRole('region', { name: '今天的狀況' })
    expect(within(head).getByText('12/22').closest('time')).toHaveAttribute('dateTime', TODAY)
    expect(screen.queryByText(/24:00/)).toBeNull()
    expect(screen.queryByRole('region', { name: /^對手/ })).toBeNull()
    cleanup(); page(`/pregame?game=${PLAYED[3].id}`)
    expect(screen.getByText('vs 電機')).toBeInTheDocument()
  })
  it('手感冷 only below the team\'s OPS, 手感熱 only above it', () => {
    // each hits 12 times early and 12 times in the last game; 強 falls from 全壘打 to 一安 and stays above the team
    const rows = (name: string, early: string, late: (i: number) => string) => Array.from({ length: 12 }, (_, i) => [bat(PLAYED[0].id, name, early), bat(PLAYED[3].id, name, late(i))]).flat()
    const batting = [
      ...rows('強', '全壘打', () => '一安'), ...rows('弱', '三振', (i) => (i < 3 ? '一安' : '三振')),
      ...rows('冷', '一安', () => '三振'), ...rows('熱', '一安', () => '全壘打'), ...Array.from({ length: 60 }, () => bat(PLAYED[0].id, '眾', '內滾')),
    ]
    const r = pregameReport({ ...base, batting }, NEXT, 1)
    const at = (n: string) => r.form.find((f) => f.name === n)!
    expect(at('強').recent.ops! - at('強').season.ops!).toBeLessThan(-0.15)
    expect(at('弱').recent.ops! - at('弱').season.ops!).toBeGreaterThan(0.15)
    expect(at('強').recent.ops!).toBeGreaterThan(r.teamOps!)
    expect(at('弱').recent.ops!).toBeLessThan(r.teamOps!)
    expect(['強', '弱', '冷', '熱'].map((n) => at(n).trend)).toEqual([null, null, 'cold', 'hot'])
  })
  it('no line where one of the two numbers is missing', () => {
    // a sacrifice bunt is a plate appearance with no OPS (five in these games: a dot stands from the fifth on)
    const five = (id: string, name: string, result: string) => Array.from({ length: 5 }, () => bat(id, name, result))
    const batting = [...five(PLAYED[0].id, '丁', '一安'), ...five(PLAYED[3].id, '丁', '犧觸'), ...five(PLAYED[0].id, '甲', '內滾'), ...five(PLAYED[3].id, '甲', '一安'), ...PLAYED.map((x) => bat(x.id, '乙', '一安'))]
    as('coach', { ...base, batting })
    localStorage.setItem('bafin.pregame.recent.v1', '3')
    page()
    const cell = (name: string) => within(screen.getByRole('table', { name: '我隊近況' })).getByRole('link', { name }).closest('tr')!.querySelector('[aria-label^="本季"]')!
    expect(cell('甲').querySelector('[data-joins]')).not.toBeNull()
    expect(cell('丁').getAttribute('aria-label')).toMatch(/近 3 場 —/)
    expect(cell('丁').querySelector('[data-joins]')).toBeNull()
  })
  it('who is offered as a pitcher: the roster\'s and whoever threw this season, most pitches first; on a 報名名單 only its players', () => {
    expect(restBoard(base, TODAY).idle).toEqual(['乙', '丁', '丙'])
    // early in a new season last season's pitchers are still there
    expect(restBoard(base, '2027-02-01').idle).toEqual(['甲', '乙', '丁', '丙'])
    const regs = [{ season: 2026, tournament: '系際盃', players: ['甲', '乙'] }]
    expect(pregameReport(base, NEXT, 5, regs).rest.idle).toEqual(['乙'])
    expect(pregameReport(base, NEXT, 5, regs).rest.resting.concat(pregameReport(base, NEXT, 5, regs).rest.available).map((s) => s.name)).toEqual(['甲'])
    expect(pregameReport(base, { ...NEXT, tournament: '別的杯' }, 5, regs).rest.idle).toEqual(['乙', '丁', '丙'])
  })
})

it('what waits to be scrolled to carries `reveal`, which index.css shows on paper', () => {
  render(<Reveal className="p-1">字</Reveal>)
  expect(screen.getByText('字')).toHaveClass('reveal', 'p-1')
})
