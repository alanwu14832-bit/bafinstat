/**
 * 賽前近況 (2026-12-01): what the page works out for a game (data/pregame.ts) and who may open it — 教練、紀錄員、管理者
 * on the sites that keep it closed (the tests run with VITE_TEAM_OPEN_PREGAME=0); 系隊 opens it to everyone.
 * 2026-12-24: the page has the new art direction (the game as a poster, the meetings on plates, the days a pitcher threw as cells).
 * What is guarded here is as before; where a test names a part of the page, it names the part as it is now. The page itself is in
 * pregamePage.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { pregameReport, defaultPregameGame, pregamePoints, pitchTimeline } from '../data/pregame'
import { canCoach, accessOf } from '../hooks/useAccess'
import { RequireCoach } from '../components/layout/Gate'
import { Sidebar } from '../components/layout/Sidebar'
import { PregamePage } from '../pages/Pregame'
import { useDataStore } from '../store/data'
import type { Role } from '../data/supabase'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from '../data/types'

const g = (id: string, date: string, opponent: string, extra: Partial<Game> = {}): Game => ({ id, date, tournament: '系際盃', opponent, homeAway: '主', innings: 7, ...extra })
const G1 = g('G20261001-01', '2026-10-01', '資管'), G2 = g('G20261015-01', '2026-10-15', '資管'), G3 = g('G20261101-01', '2026-11-01', '會計')
const NEXT = g('G20261210-01', '2026-12-10', '資管', { status: 'scheduled' })
const bat = (gameId: string, batter: string, result: string, extra: Partial<BattingPA> = {}): BattingPA => ({ gameId, inning: 1, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...extra })
const pit = (gameId: string, pitcher: string, oppBatter: string, result: string, extra: Partial<PitchingPA> = {}): PitchingPA => ({ gameId, inning: 1, pitcher, oppBatter, pitches: ['B', 'S', 'IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...extra })

// G1: we win 2-1 against 資管 (their 王 is a lefty); G2: we lose 0-1 (their 林, a righty); G3 against someone else
const ds: Dataset = {
  ...EMPTY_DATASET,
  roster: [{ name: '甲', primaryPos: 'P' }, { name: '乙' }],
  games: [G1, G2, G3, NEXT],
  batting: [
    bat(G1.id, '甲', '一安', { oppPitcher: '王', oppHand: 'L', run: 1 }), bat(G1.id, '乙', '全壘打', { oppPitcher: '王', oppHand: 'L', run: 1, rbi: 1 }), bat(G1.id, '甲', '三振', { oppPitcher: '王', oppHand: 'L', pitches: ['S', 'S', 'SS'] }),
    bat(G2.id, '甲', '內滾', { oppPitcher: '林', oppHand: 'R' }), bat(G2.id, '乙', '三振', { oppPitcher: '林', oppHand: 'R', pitches: ['S', 'S', 'SS'] }),
    ...Array.from({ length: 12 }, (_, i) => bat(G3.id, '乙', i % 2 ? '二安' : '一安')),
  ],
  pitching: [
    pit(G1.id, '甲', '陳', '外飛', { oppOrder: 1, loc: 7 }), pit(G1.id, '甲', '黃', '一安', { oppOrder: 2, loc: 7, code: 'R' }),
    pit(G2.id, '甲', '陳', '二安', { oppOrder: 3, loc: 7 }), pit(G2.id, '甲', '陳', '全壘打', { oppOrder: 3, loc: 8, code: 'R' }), pit(G2.id, '甲', '黃', '三振', { oppOrder: 4, pitches: ['S', 'S', 'SS'] }),
    pit(G3.id, '甲', '', '外飛'),
  ],
}

describe('賽前近況: what the page works out', () => {
  const r = pregameReport(ds, NEXT)
  it('the record against the opponent, newest first', () => {
    expect(r.meetings.games.map((s) => s.game.id)).toEqual([G2.id, G1.id])
    expect([r.meetings.w, r.meetings.l]).toEqual([1, 1])
  })
  it('their pitchers with their hand, and how we hit them', () => {
    const wang = r.oppPitchers.find((p) => p.name === '王')!
    expect(wang.hand).toBe('L')
    expect([wang.line.h, wang.line.ab, wang.line.so]).toEqual([2, 3, 1])
    expect(wang.small).toBe(true)
    expect(r.oppPitchers.map((p) => p.name).sort()).toEqual(['林', '王'])
  })
  it('their batters: results against us, where they hit the ball, their slot in the last game', () => {
    const chen = r.oppBatters.find((b) => b.name === '陳')!
    expect([chen.line.pa, chen.line.h, chen.line.hr]).toEqual([3, 2, 1])
    expect(chen.spray[0]).toEqual({ where: '左外野', n: 2 })
    expect(chen.lastOrder).toBe(3)
    // (the last game had 陳 third and 黃 fourth: ordered by that)
    expect(r.oppBatters.map((b) => b.name)).toEqual(['陳', '黃'])
    expect(r.lastLineup?.date).toBe('2026-10-15')
  })
  it('our batters lately against the season; a batter hitting well above his season reads 手感熱', () => {
    const yi = r.form.find((f) => f.name === '乙')!
    expect(yi.recent.pa).toBe(14)
    expect(yi.vsL.pa).toBe(1)
    expect(yi.vsR.pa).toBe(1)
    // (乙's last games are his whole season here, so no trend)
    expect(yi.trend).toBeNull()
  })
  it('近況 over the last 3, 5 or 10 games: 近 1 場 here is only the last game before this one', () => {
    const one = pregameReport(ds, NEXT, 1)
    expect(one.recentGames.map((x) => x.id)).toEqual([G3.id])
    expect(one.form.map((f) => f.name)).toEqual(['乙'])
    expect(pregameReport(ds, NEXT, 10).recentGames).toHaveLength(3)
  })
  it('a game already played looks back from before it: its own rows do not count', () => {
    const back = pregameReport(ds, G2)
    expect(back.meetings.games.map((s) => s.game.id)).toEqual([G1.id])
    expect(back.oppBatters.find((b) => b.name === '陳')!.line.pa).toBe(1)
  })
  it('runs by inning, who started for them, and their batted balls on the field', () => {
    expect(r.byInning[0]).toEqual({ inning: 1, us: 2, opp: 2 })
    expect(r.starters.map((x) => `${x.name}${x.hand}`)).toEqual(['林R', '王L'])
    expect(r.oppField.bip).toBe(4)
    expect([r.oppField.zones.LF, r.oppField.zones.CF]).toEqual([3, 1])
    expect(r.oppField.sides).toEqual({ L: 3, C: 1, R: 0 })
    const wang = r.oppPitchers.find((p) => p.name === '王')!
    expect(wang.mix).toEqual({ h: 2, bb: 0, so: 1, other: 0 })
    // 5 pitches to 王's three batters: IP, IP, S S SS → no balls
    expect(wang.strikePct).toBe(1)
  })
  it('賽前重點: ours first (打線, 投手), then theirs (開局); a line only when the numbers carry it', () => {
    const tags = pregamePoints(r).map((p) => p.tag)
    expect(tags).toEqual(['打線', '投手', '開局'])
    const text = (tag: string) => pregamePoints(r).find((p) => p.tag === tag)!.lines.map((l) => l.map((x) => x.t).join('')).join('\n')
    expect(text('打線')).toBe('上次交手由右投林先發。')
    expect(text('開局')).toBe('對方對我隊的 2 分裡，有 2 分在第 1 局。')
  })
  it('賽前重點: different kinds of things are separate lines, never one run-on sentence (手感熱 / 手感冷; who rests / who may pitch)', () => {
    const yi = r.form.find((f) => f.name === '乙')!, jia = r.form.find((f) => f.name === '甲')!
    const resting = { ...r.rest, available: [], resting: [{ name: '甲', asOf: '2026-12-10', days: [{ date: '2026-12-08', pitches: 80, games: [], rest: 4, until: '2026-12-13', overMax: false, unknownPAs: 0 }], earliest: '2026-12-13', available: false, warnings: [], last7: 80 }], idle: ['丙', '丁'] }
    const pts = pregamePoints({ ...r, form: [{ ...yi, trend: 'hot' }, { ...jia, trend: 'cold' }], rest: resting })
    const lines = (tag: string) => pts.find((p) => p.tag === tag)!.lines.map((l) => l.map((x) => x.t).join(''))
    expect(lines('手感')).toEqual(['手感熱：乙', '手感冷：甲'])
    // (「12/8」: a day reads the same as everywhere on the site, not the file's 12-08)
    expect(lines('投手')).toEqual(['休息中：甲（12/8 投 80 球，12/13（日）起可投）', '可以投：丙、丁'])
    for (const p of pts) for (const l of p.lines) expect(l.map((x) => x.t).join('')).not.toMatch(/；/)
  })
  it('投手可用度: the last 14 days up to the game, the pitches each day and the days to rest', () => {
    const tl = pitchTimeline(pregameReport(ds, NEXT).rest, '2026-11-02')
    expect(tl).toEqual([])
    // a game on 10/20: 甲 threw 9 pitches on 10/15 (three batters × 3), no rest needed; 10/01 is outside the 14 days
    const oct20 = g('G20261020-01', '2026-10-20', '資管', { status: 'scheduled' })
    const rows = pitchTimeline(pregameReport(ds, oct20).rest, oct20.date)
    expect(rows.map((x) => x.name)).toEqual(['甲'])
    expect(rows[0].cells.find((c) => c.date === '2026-10-15')?.pitches).toBe(9)
    expect(rows[0].cells.some((c) => c.date === '2026-10-01')).toBe(false)
    expect(rows[0].available).toBe(true)
  })
  it('投手可用度: a pitcher whose last outing is 15 to 30 days ago is on the card too', () => {
    // (甲 last threw on 11/01; the timeline draws 14 days, the rest table looks back 30)
    useDataStore.setState({ base: { ...ds, games: [G1, G2, G3, { ...NEXT, id: 'G20261121-01', date: '2026-11-21' }] } })
    render(<MemoryRouter><PregamePage /></MemoryRouter>)
    expect(screen.getByText('近 14 天沒有投手出賽')).toBeInTheDocument()
    expect(screen.getByText((_, e) => e?.tagName === 'P' && /^可以上場：/.test(e.textContent ?? ''))).toHaveTextContent('可以上場：甲')
  })
  it('a new season before its first game: 本季 is still the last one', () => {
    const jan = g('G20270103-01', '2027-01-03', '資管', { status: 'scheduled' })
    const r = pregameReport({ ...ds, games: [G1, G2, G3, jan] }, jan)
    expect(r.form.find((f) => f.name === '乙')!.season.pa).toBe(14)
    expect(r.teamOps).not.toBeNull()
    // (once it has one, its own)
    const played = g('G20270102-01', '2027-01-02', '會計')
    const own = pregameReport({ ...ds, games: [G1, G2, G3, played, jan], batting: [...ds.batting, bat(played.id, '乙', '一安')] }, jan)
    expect(own.form.find((f) => f.name === '乙')!.season.pa).toBe(1)
  })
  it('the page opens on the next scheduled game', () => {
    expect(defaultPregameGame(ds, '2026-12-01')?.id).toBe(NEXT.id)
  })
})

const user = { id: 'u1', email: 'c@team.tw' } as User
const as = (role: Role | null, signedIn = true) => {
  const cloud = useDataStore.getState().cloud
  useDataStore.setState({ base: ds, cloud: { ...cloud, configured: true, authReady: true, user: signedIn ? user : null, role: signedIn ? role : null, isEditor: role === 'recorder' || role === 'admin' } })
}

describe('賽前近況: who may open it', () => {
  // (a day before NEXT: once its day has passed the page opens on 今天的狀況 instead, 2026-12-22)
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 1, 10, 0)) })
  afterEach(() => { vi.useRealTimers(); cleanup(); useDataStore.setState({ cloud: { ...useDataStore.getState().cloud, configured: false } }) })
  it('教練以上: a coach, a recorder and an admin; not a player or a visitor; open lets everyone in', () => {
    const a = (role: Role | null) => accessOf({ configured: true, user: role ? {} : null, role, authReady: true }, false)
    expect(canCoach(a('coach'), false)).toBe(true)
    expect(canCoach(a('recorder'), false)).toBe(true)
    expect(canCoach(a('admin'), false)).toBe(true)
    expect(canCoach(a('player'), false)).toBe(false)
    expect(canCoach(a(null), false)).toBe(false)
    expect(canCoach(a(null), true)).toBe(true)
  })
  it('a player sees why and no page; the menu does not offer it', () => {
    as('player')
    render(<MemoryRouter><RequireCoach title="賽前近況"><p>報告</p></RequireCoach></MemoryRouter>)
    expect(screen.getByText('這一頁給教練、紀錄員和管理者')).toBeInTheDocument()
    expect(screen.queryByText('報告')).toBeNull()
    cleanup()
    render(<MemoryRouter><Sidebar /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: '賽前近況' })).toBeNull()
  })
  it('a coach gets the page for the next game and the menu item; our side comes first, then the opponent', () => {
    as('coach')
    render(<MemoryRouter><Sidebar /></MemoryRouter>)
    expect(screen.getByRole('link', { name: '賽前近況' })).toBeInTheDocument()
    cleanup()
    render(<MemoryRouter><RequireCoach title="賽前近況"><PregamePage /></RequireCoach></MemoryRouter>)
    expect(within(screen.getByRole('region', { name: '這場比賽' })).getByRole('heading', { name: 'vs 資管' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '交手紀錄' })).getByRole('img', { name: '1 勝 1 敗' })).toBeInTheDocument()
    // 我隊 above 對手 (the user's call: the page is about our team first)
    const theirs = screen.getByRole('region', { name: '對手：資管' })
    for (const ours of [screen.getByRole('table', { name: '我隊近況' }), screen.getByRole('heading', { level: 2, name: /^投手可用度/ })]) expect(ours.compareDocumentPosition(theirs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // their lineup: where each batter hits it, left · centre · right
    const lineup = screen.getByRole('table', { name: '對方打線' })
    expect(within(lineup).getByRole('button', { name: /^陳.*左 2、中 1、右 0$/ })).toBeInTheDocument()
    // the field follows the batter picked, and goes back to the whole lineup
    expect(screen.getByRole('img', { name: /^對方整條打線的擊球落點：左外野 3、中外野 1/ })).toBeInTheDocument()
    fireEvent.click(within(lineup).getByRole('button', { name: /^陳/ }))
    expect(screen.getByRole('img', { name: '陳的擊球落點：左外野 2、中外野 1' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: '陳的每個打席' })).getByText('中外野・全壘打')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '看整條打線' }))
    expect(screen.queryByRole('list', { name: '陳的每個打席' })).toBeNull()
    // their pitchers: how our plate appearances against each ended
    expect(screen.getByRole('img', { name: '我隊對王：安打 2、保送 0、三振 1、其他 0' })).toBeInTheDocument()
    // 近 3／5／10 場: the pick stands, and this device keeps it (its three games here are all there were: the table says 近 3 場 either way)
    const counts = screen.getByRole('tablist', { name: '近況看幾場' })
    fireEvent.click(within(counts).getByRole('tab', { name: '近 3 場' }))
    expect(within(counts).getByRole('tab', { name: '近 3 場' })).toHaveAttribute('aria-selected', 'true')
    expect(within(screen.getByRole('table', { name: '我隊近況' })).getByRole('columnheader', { name: '近 3 場' })).toBeInTheDocument()
    expect(localStorage.getItem('bafin.pregame.recent.v1')).toBe('3')
    // a coach does not write: no 排先發陣容 (that page is the recorders')
    expect(screen.queryByRole('button', { name: '排先發陣容' })).toBeNull()
  })
})
