/**
 * 賽前近況 in the art direction (2026-12-24): what each part of the page says and does — the game as a poster with the meetings on
 * plates, 我隊近況, 投手可用度, the opponent's half —, with many games, one, and none. What the numbers are (and who may open the page)
 * is in pregame.test.tsx and frontAndCoaches.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { armOrder } from '../components/pregame/ArmsCard'
import { foldForm } from '../components/pregame/FormCard'
import { pitchTimeline, pregameReport, type FormRow, type TimelineRow } from '../data/pregame'
import { setLiveGameIds, setSuspendedGameIds } from '../data/liveGames'
import { PregamePage } from '../pages/Pregame'
import { readLineup } from '../record/lineup'
import { useDataStore } from '../store/data'
import type { Role } from '../data/supabase'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchCode, type PitchingPA } from '../data/types'

const g = (id: string, opponent: string, extra: Partial<Game> = {}): Game => ({ id, date: `${id.slice(1, 5)}-${id.slice(5, 7)}-${id.slice(7, 9)}`, tournament: '系際盃', opponent, homeAway: '主', innings: 7, ...extra })
const bat = (gameId: string, inning: number, batter: string, result: string, extra: Partial<BattingPA> = {}): BattingPA => ({ gameId, inning, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...extra })
const pit = (gameId: string, inning: number, pitcher: string, result: string, extra: Partial<PitchingPA> = {}): PitchingPA => ({ gameId, inning, pitcher, oppBatter: '', pitches: ['B', 'S', 'IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...extra })
/** `n` pitches to one batter */
const throws = (gameId: string, pitcher: string, n: number, extra: Partial<PitchingPA> = {}) => pit(gameId, 1, pitcher, '內滾', { pitches: [...Array.from({ length: n - 1 }, () => 'F' as PitchCode), 'IP'], ...extra })
const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

/** 10/1 at home: 2–1, their half of the third batted, ours not needed; 10/15 away: 1–3, theirs not needed. */
const HOME = g('G20261001-01', '資管', { venue: '新生球場' }), AWAY = g('G20261015-01', '資管', { homeAway: '客', tournament: '友誼賽' })
const OTHER = g('G20261101-01', '會計')
const NEXT = g('G20261210-01', '資管', { status: 'scheduled', time: '14:30', venue: '新生球場' })
const homeGame = {
  batting: [bat(HOME.id, 1, '甲', '一安', { run: 1, oppPitcher: '18', oppHand: 'R' }), bat(HOME.id, 1, '乙', '全壘打', { run: 1, oppPitcher: '18', oppHand: 'R' }), bat(HOME.id, 2, '甲', '三振', { oppPitcher: '18', oppHand: 'R', pitches: ['S', 'S', 'SS'] })],
  pitching: [pit(HOME.id, 1, '甲', '全壘打', { oppBatter: '35', oppOrder: 1, loc: 7, code: 'R' }), pit(HOME.id, 2, '甲', '外飛', { oppBatter: '74', oppOrder: 2, loc: 8 }), pit(HOME.id, 3, '甲', '內滾', { oppBatter: '35', oppOrder: 1, loc: 6 })],
}
const awayGame = {
  batting: [bat(AWAY.id, 1, '甲', '內滾', { oppPitcher: '18', oppHand: 'R' }), bat(AWAY.id, 2, '乙', '全壘打', { run: 1, oppPitcher: '18', oppHand: 'R' }), bat(AWAY.id, 3, '甲', '保送', { oppPitcher: '林', oppHand: 'L', pitches: ['B', 'B', 'B', 'B'] })],
  pitching: [pit(AWAY.id, 1, '甲', '一安', { oppBatter: '35', oppOrder: 1, loc: 7, code: 'R' }), pit(AWAY.id, 1, '甲', '一安', { oppBatter: '74', oppOrder: 2, loc: 7, code: 'R' }), pit(AWAY.id, 1, '甲', '一安', { oppBatter: '35', oppOrder: 1, loc: 9, code: 'R' }), pit(AWAY.id, 2, '甲', '三振', { oppBatter: '74', oppOrder: 2, pitches: ['S', 'S', 'SS'] })],
}
const data = (games: Game[], ...parts: Array<{ batting?: BattingPA[]; pitching?: PitchingPA[] }>): Dataset => ({
  ...EMPTY_DATASET, roster: [{ name: '甲', primaryPos: 'P' }, { name: '乙' }], games,
  batting: parts.flatMap((p) => p.batting ?? []), pitching: parts.flatMap((p) => p.pitching ?? []),
})
const MET = data([HOME, AWAY, OTHER, NEXT], homeGame, awayGame, { batting: times(12, (i) => bat(OTHER.id, 1, '乙', i % 2 ? '二安' : '一安')), pitching: [pit(OTHER.id, 1, '甲', '外飛')] })

const user = { id: 'u1', email: 'c@team.tw' } as User
const as = (role: Role | null, ds: Dataset) => {
  const cloud = useDataStore.getState().cloud
  useDataStore.setState({ base: ds, demo: false, registrations: [], cloud: { ...cloud, configured: true, authReady: true, user: role ? user : null, role, isEditor: role === 'recorder' || role === 'admin' } })
}
const Where = () => { const l = useLocation(); return <output>{l.pathname}{decodeURIComponent(l.search)}</output> }
const page = (ds: Dataset, { at = '/pregame', role = 'coach' as Role | null } = {}) => { as(role, ds); return render(<MemoryRouter initialEntries={[at]}><PregamePage /><Where /></MemoryRouter>) }
const where = () => screen.getByRole('status').textContent
/** the plates of a line score, a row a side: what stands on each */
const plates = (table: HTMLElement) => within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent))
const form = () => screen.getByRole('table', { name: '我隊近況' })
const heads = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((h) => h.textContent)
const rowOf = (table: HTMLElement, name: string) => within(table).getByRole('link', { name }).closest('tr')!

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 1, 10, 0)) })
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); setLiveGameIds([]); setSuspendedGameIds([]); useDataStore.setState({ registrations: [], cloud: { ...useDataStore.getState().cloud, configured: false } }) })

describe('the opening: the game', () => {
  const head = () => screen.getByRole('region', { name: '這場比賽' })
  it('its day, its time, where it stands on the schedule and what it is', () => {
    page(MET)
    expect(within(head()).getByText('下一場').parentElement).toHaveTextContent('下一場9 天後')
    expect(within(head()).getByText('12/10').closest('time')).toHaveAttribute('dateTime', '2026-12-10T14:30')
    expect(within(head()).getByText('14:30')).toBeInTheDocument()
    expect(within(head()).getByRole('heading', { name: 'vs 資管' })).toBeInTheDocument()
    for (const t of ['系際盃', '主場', '新生球場']) expect(within(head()).getByText(t)).toBeInTheDocument()
    expect(screen.queryByText('還沒交手過')).toBeNull()
  })
  it('排先發陣容: for whoever writes it, and only while the game is still to come; it opens the lineup on this game', () => {
    page(MET, { role: 'recorder' })
    fireEvent.click(screen.getByRole('button', { name: '排先發陣容' }))
    expect(readLineup()?.gameId).toBe(NEXT.id)
    expect(where()).toBe('/lineup')
    cleanup(); page(MET, { role: 'recorder', at: `/pregame?game=${OTHER.id}` })
    expect(screen.queryByRole('button', { name: '排先發陣容' })).toBeNull()
  })
  it('a game played already says how it ended and leads to it', () => {
    page(MET, { at: `/pregame?game=${AWAY.id}` })
    expect(within(head()).getByText('已打完')).toBeInTheDocument()
    expect(within(head()).getByRole('link', { name: '1:3 敗' })).toHaveAttribute('href', `/games?game=${AWAY.id}`)
  })
  it('its day is over without a record; being played; on hold', () => {
    const late = { ...NEXT, id: 'G20261128-01', date: '2026-11-28' }, ds = { ...MET, games: [HOME, AWAY, OTHER, late] }
    page(ds, { at: `/pregame?game=${late.id}`, role: 'recorder' })
    expect(within(head()).getByText('還沒紀錄').parentElement).toHaveTextContent('還沒紀錄3 天前')
    expect(screen.queryByRole('button', { name: '排先發陣容' })).toBeNull()
    cleanup(); setLiveGameIds([NEXT.id]); page(MET, { role: 'recorder' })
    expect(within(head()).getByRole('link', { name: /正在比賽/ })).toHaveAttribute('href', '/live')
    expect(screen.queryByRole('button', { name: '排先發陣容' })).toBeNull()
    cleanup(); setSuspendedGameIds([NEXT.id]); page(MET)
    expect(within(head()).getByText('保留比賽')).toBeInTheDocument()
    expect(within(head()).queryByText('正在比賽')).toBeNull()
  })
})

describe('the opening: the meetings', () => {
  it('two of them: each inning added up, the last half that was not needed is no run', () => {
    const { meetings: m } = pregameReport(MET, NEXT)
    expect(m.line).toEqual({ us: [2, 1, 0], opp: [4, 0, 0] })
    page(MET)
    expect(screen.getByRole('img', { name: '1 勝 1 敗' })).toBeInTheDocument()
    expect(plates(screen.getByRole('table', { name: '兩場交手合計的逐局比分' }))).toEqual([['2', '1', '0', '3'], ['4', '0', '0', '4']])
    const games = screen.getByRole('region', { name: '交手紀錄' })
    expect(within(games).getAllByRole('link').map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([
      ['10/15（四） 1:3 敗，友誼賽', `/games?game=${AWAY.id}`], ['10/1（四） 2:1 勝，系際盃', `/games?game=${HOME.id}`],
    ])
  })
  it('one of them: X for the half that was not needed, and its line does not repeat the score', () => {
    page(MET, { at: `/pregame?game=${AWAY.id}` })
    expect(plates(screen.getByRole('table', { name: '交手的逐局比分' }))).toEqual([['2', '0', 'X', '2'], ['1', '0', '0', '1']])
    expect(screen.queryByText(/場合計$/)).toBeNull()
    expect(within(screen.getByRole('region', { name: '交手紀錄' })).getByRole('link')).toHaveTextContent('10/1（四）系際盃 新生球場')
  })
  it('five: the last three by name, the earlier ones behind one line; one of another year is dated in full', () => {
    const past = ['G20251001-01', 'G20251002-01', 'G20251103-01'].map((id) => g(id, '資管'))
    const ds = data([...past, HOME, AWAY, OTHER, NEXT], homeGame, awayGame, { batting: [...past, OTHER].map((x) => bat(x.id, 1, '乙', '一安', { run: 1 })) })
    page(ds)
    const games = screen.getByRole('region', { name: '交手紀錄' })
    expect(within(games).getAllByRole('link').map((a) => a.getAttribute('aria-label')!.split(' ')[0])).toEqual(['10/15（四）', '10/1（四）', '2025/11/03（一）'])
    fireEvent.click(within(games).getByRole('button', { name: '更早 2 場' }))
    expect(where()).toMatch(/^\/games\?/)
    expect(where()).toContain('opp=資管')
    expect(where()).toContain('view=results')
  })
  it('更早 N 場 lists the meetings of every season, though the site starts on the latest one', () => {
    const past = ['G20251001-01', 'G20251002-01', 'G20251103-01'].map((id) => g(id, '資管'))
    useDataStore.setState({ seasonFrom: '2026-01-01' })
    try {
      page(data([...past, HOME, AWAY, NEXT], homeGame, awayGame, { batting: past.map((x) => bat(x.id, 1, '乙', '一安', { run: 1 })) }))
      fireEvent.click(screen.getByRole('button', { name: '更早 2 場' }))
      expect(where()).toContain('from=all')
    } finally { useDataStore.setState({ seasonFrom: '' }) }
  })
  it('the only one so far is on hold, or still being played: no record of nothing, and its line says so', () => {
    const later = { ...NEXT, id: 'G20261211-01', date: '2026-12-11' }, ds = data([HOME, later], homeGame)
    for (const [held, word] of [[[HOME.id], '保留中'], [[], '比賽進行中']] as const) {
      setSuspendedGameIds(held); setLiveGameIds([HOME.id]); page(ds)
      const games = screen.getByRole('region', { name: '交手紀錄' })
      expect(within(games).queryByRole('img', { name: /勝/ })).toBeNull()
      expect(within(games).getByRole('link')).toHaveTextContent(`10/1（四）${word}系際盃`)
      expect(within(screen.getByRole('combobox', { name: '哪一場' })).getByRole('option', { name: /10\/1/ })).toHaveTextContent(`10/1（四）vs 資管・系際盃・${word}`)
      cleanup()
    }
  })
  it('never met: said so, with our own last five games on the board and no half for the opponent', () => {
    const more = ['G20260901-01', 'G20260908-01', 'G20260915-01'].map((id, i) => g(id, `隊${i}`))
    page(data([...more, HOME, AWAY, OTHER, { ...NEXT, opponent: '政治' }], homeGame, awayGame, { batting: [...more, OTHER].map((x) => bat(x.id, 1, '乙', '一安')) }))
    expect(screen.getByText('還沒交手過')).toBeInTheDocument()
    const board = screen.getByRole('region', { name: '我隊最近 5 場' })
    // (the five of them; this one stands right above, so the board keeps no place for it)
    expect(within(board).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([...more.slice(1), HOME, AWAY, OTHER].map((x) => `/games?game=${x.id}`))
    expect(screen.queryByRole('region', { name: '交手紀錄' })).toBeNull()
    expect(screen.queryByRole('region', { name: /^對手/ })).toBeNull()
  })
})

describe('which game', () => {
  it('a day of another year says its year, in the list and over the page', () => {
    const old = g('G20251201-01', '會計'), ds = data([old, HOME, NEXT], homeGame, { batting: [bat(old.id, 1, '乙', '一安', { run: 1 })] })
    page(ds, { at: `/pregame?game=${old.id}` })
    expect(within(screen.getByRole('combobox', { name: '哪一場' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['12/10（四）vs 資管・系際盃', '10/1（四）vs 資管・系際盃・已打完', '2025/12/01（一）vs 會計・系際盃・已打完'])
    expect(document.querySelector('.lead time')).toHaveTextContent('12/12025星期一')
    cleanup(); page(ds)
    expect(document.querySelector('.lead time')).toHaveTextContent('12/10星期四14:30')
  })
  it('another one is picked from the list: the page and the address follow, and what was picked in the last one does not stay', () => {
    page(MET)
    fireEvent.click(within(screen.getByRole('table', { name: '對方打線' })).getByRole('button', { name: /^35 號/ }))
    expect(screen.getByRole('list', { name: '35 號的每個打席' })).toBeInTheDocument()
    const list = screen.getByRole('combobox', { name: '哪一場' })
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual(['12/10（四）vs 資管・系際盃', '11/1（日）vs 會計・系際盃・已打完', '10/15（四）vs 資管・友誼賽・已打完', '10/1（四）vs 資管・系際盃・已打完'])
    fireEvent.change(list, { target: { value: AWAY.id } })
    expect(where()).toBe(`/pregame?game=${AWAY.id}`)
    expect(screen.getByRole('region', { name: '這場比賽' })).toHaveTextContent('10/15')
    expect(screen.queryByRole('list', { name: '35 號的每個打席' })).toBeNull()
    // only the games before it: one, up to 10/1
    expect(screen.getByText('這場之前・本季 1 場・資料截至 10/1')).toBeInTheDocument()
  })
  it('列印 stands with the page\'s buttons', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    page(MET); fireEvent.click(screen.getByRole('button', { name: '列印' }))
    expect(print).toHaveBeenCalledTimes(1)
    print.mockRestore()
  })
})

describe('我隊近況', () => {
  const row = (name: string, pa: number) => ({ name, recent: { pa } }) as unknown as FormRow
  it('nine at least, everybody with five plate appearances, and no button for one or two more', () => {
    const cut = (...pas: number[]) => { const f = foldForm(pas.map((n, i) => row(`${i}`, n))); return [f.shown.length, f.folded.length] }
    expect(cut(...times(9, () => 1))).toEqual([9, 0])
    expect(cut(...times(12, () => 1))).toEqual([9, 3])
    expect(cut(...times(11, () => 1))).toEqual([11, 0])
    expect(cut(...times(12, () => 6), ...times(4, () => 2))).toEqual([12, 4])
    expect(cut()).toEqual([0, 0])
  })
  /** five games of ours: 甲 cold, 乙 hot, 丁 one time at bat, eleven more with one each */
  const FIVE = ['G20260901-01', 'G20260908-01', 'G20260915-01', 'G20260922-01', 'G20260929-01', 'G20261006-01'].map((id, i) => g(id, `隊${i}`))
  const MANY = data([...FIVE, NEXT], { batting: [
    ...times(10, () => bat(FIVE[0].id, 1, '甲', '全壘打', { oppHand: 'L' })), ...times(10, () => bat(FIVE[5].id, 1, '甲', '三振', { oppHand: 'R' })),
    ...times(10, () => bat(FIVE[0].id, 1, '乙', '三振', { oppHand: 'R' })), ...times(10, (i) => bat(FIVE[4].id, 1, '乙', i < 8 ? '二安' : '內滾', { oppHand: 'R' })),
    ...FIVE.map((x) => bat(x.id, 1, '丙', '一安')), ...times(9, (i) => bat(FIVE[3].id, 1, `替${i}`, '保送')),
  ] })
  it('a row: the season and these games on one scale, 手感 in words, the averages against each hand with their plate appearances', () => {
    page(MANY)
    expect(heads(form())).toEqual(expect.arrayContaining(['本季', '近 5 場', '對左投', '對右投']))
    const hot = rowOf(form(), '乙'), cold = rowOf(form(), '甲')
    expect(within(hot).getByRole('img')).toHaveAccessibleName('本季 1.200，近 5 場 2.400，手感熱')
    expect(within(cold).getByRole('img')).toHaveAccessibleName('本季 2.500，近 5 場 .000，手感冷')
    expect(hot).toHaveTextContent('▲ 手感熱'); expect(hot).toHaveTextContent('8-10'); expect(hot).toHaveTextContent('.400(20)')
    expect(cold).toHaveTextContent('▼ 手感冷'); expect(cold).toHaveTextContent('1.000(10)'); expect(cold).toHaveTextContent('.000(10)')
  })
  it('who batted fewer than five times stands behind one button, without a dot', () => {
    page(MANY)
    // 甲 乙 丙 and six of the others make nine; three are left
    expect(within(form()).getAllByRole('link')).toHaveLength(9)
    expect(rowOf(form(), '替0').querySelector('[role=img] i')).toBeNull()
    expect(rowOf(form(), '丙').querySelector('[role=img] i')).not.toBeNull()
    const more = screen.getByRole('button', { name: '其他 3 人（不到 5 個打席）' }), box = document.getElementById(more.getAttribute('aria-controls')!)!
    // (hidden on the screen, there on paper)
    expect(box).toHaveClass('hidden', 'print:block')
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(box).not.toHaveClass('hidden')
    expect(within(box).getAllByRole('link').map((a) => a.textContent)).toEqual(['替6', '替7', '替8'])
  })
  it('one game so far: these games are the season, said once; nobody with five plate appearances, no scale of nothing', () => {
    page(MET, { at: `/pregame?game=${AWAY.id}` })
    expect(heads(form())).toEqual(['打者', '近 1 場', '對左投', '對右投'])
    expect(within(form()).queryByRole('img')).toBeNull()
    expect(rowOf(form(), '乙')).toHaveTextContent('1-1')
    expect(rowOf(form(), '甲')).toHaveTextContent('1-2')
  })
  it('the first game of all: no count of nothing, and the cards say so', () => {
    page(data([NEXT]))
    expect(screen.getByLabelText('資料範圍')).not.toHaveTextContent(/場/)
    expect(screen.getByText('這場之前還沒有比賽紀錄')).toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: '近況看幾場' })).toBeNull()
    expect(screen.queryByRole('heading', { name: /賽前重點/ })).toBeInTheDocument() // (甲 on the roster may pitch)
    expect(screen.getByText('近 14 天沒有投手出賽')).toBeInTheDocument()
  })
  it('a new season before its first game: its words say 上季', () => {
    page({ ...MANY, games: [...FIVE, { ...NEXT, id: 'G20270103-01', date: '2027-01-03' }] })
    expect(heads(form())).toEqual(expect.arrayContaining(['上季']))
    expect(screen.getByText('這場之前・上季 6 場・資料截至 10/6')).toBeInTheDocument()
  })
})

describe('投手可用度', () => {
  const D1 = g('G20261208-01', '會計'), D2 = g('G20261209-01', '化工'), OLD = g('G20261130-01', '電機')
  const ds: Dataset = {
    ...data([OLD, D1, D2, NEXT], { batting: [OLD, D1, D2].map((x) => bat(x.id, 1, '乙', '一安')), pitching: [throws(OLD.id, '久', 90), throws(D2.id, '重', 70), throws(D1.id, '連', 10), throws(D2.id, '連', 12), throws(D1.id, '輕', 20), pit(D1.id, 1, '漏', '內滾', { pitches: [] }), throws(D1.id, '漏', 9)] }),
    roster: ['久', '重', '連', '輕', '漏', '閒'].map((name) => ({ name, primaryPos: 'P' as const })),
  }
  const cells = (li: HTMLElement) => [...li.querySelectorAll('[data-day]')].map((c) => (c.getAttribute('data-cell') === 'threw' ? c.textContent : c.getAttribute('data-cell') === 'rest' ? '休' : ''))
  it('a cell a day up to the game: the pitches, then the days to rest; who has to rest comes first, the soonest back at the top', () => {
    page(ds)
    const list = within(screen.getByRole('list', { name: '投手可用度' })).getAllByRole('listitem')
    const by = Object.fromEntries(list.map((li) => [within(li).getByRole('link').textContent, li]))
    expect(Object.keys(by)).toEqual(['連', '重', '輕', '漏', '久'])
    for (const li of list) expect(li.querySelectorAll('[data-day]')).toHaveLength(14)
    // two days in a row: not a third one, however few the pitches — his cell on the game's day says so too
    expect(cells(by.連).slice(-3)).toEqual(['10', '12', '休'])
    expect(by.連).toHaveTextContent('12/8 投 10 球，12/9 投 12 球，12/11（五）起可投')
    // 70 pitches: three days
    expect(cells(by.重).slice(-3)).toEqual(['', '70', '休'])
    expect(by.重).toHaveTextContent('12/9 投 70 球，12/13（日）起可投')
    expect(cells(by.輕).slice(-3)).toEqual(['20', '', ''])
    expect(by.輕).toHaveTextContent('12/8 投 20 球，可以上場')
    // 90 pitches on 11/30: four days, over long before the game
    expect(cells(by.久).slice(3, 9)).toEqual(['90', '休', '休', '休', '休', ''])
    // a plate appearance without its pitches: no count that is too low
    expect(cells(by.漏).slice(-3)).toEqual(['?', '', ''])
    expect(by.漏).toHaveTextContent('12/8 沒記完，可以上場')
    expect(screen.getByText((_, e) => e?.tagName === 'P' && /^也可以上場：/.test(e.textContent ?? ''))).toHaveTextContent('也可以上場：閒')
  })
  it('the order, and the rest after two days in a row', () => {
    const r = (name: string, available: boolean, earliest: string, last: number, pitches = 10): TimelineRow => ({ name, available, earliest, cells: times(14, (i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, ...(i === last ? { pitches } : {}), rest: false })) })
    expect(armOrder([r('a', true, '2026-12-14', 3), r('b', false, '2026-12-17', 13), r('c', true, '2026-12-14', 12), r('d', false, '2026-12-15', 12), r('e', true, '2026-12-14', 12, 30)]).map((x) => x.name)).toEqual(['d', 'b', 'e', 'c', 'a'])
    const rows = pitchTimeline(pregameReport(ds, NEXT).rest, NEXT.date)
    expect(rows.find((x) => x.name === '連')!.cells.at(-1)).toEqual({ date: '2026-12-10', rest: true })
    expect(rows.find((x) => x.name === '輕')!.cells.at(-1)).toEqual({ date: '2026-12-10', rest: false })
  })
})

describe('the opponent', () => {
  const half = () => screen.getByRole('region', { name: '對手：資管' })
  it('對方打線 in the order they last batted, their numbers against us; a row picks its batter for the field and lets him go', () => {
    page(MET)
    const table = within(half()).getByRole('table', { name: '對方打線' }), rows = within(table).getAllByRole('button')
    expect(rows.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      '35 號：第 1 棒，4 打數 3 安打，三振 0，保送 0；左 3、中 0、右 1', '74 號：第 2 棒，3 打數 1 安打，三振 1，保送 0；左 1、中 1、右 0',
    ])
    expect(within(half()).getByText('都不到 5 個打席')).toBeInTheDocument()
    // six balls: four to the left, one up the middle, one to the right
    const share = (word: string) => [...half().querySelectorAll('dt')].find((t) => t.textContent === word)!.parentElement!.querySelector('dd')!.textContent
    expect(['左半邊', '中間', '右半邊'].map(share)).toEqual(['67%', '17%', '17%'])
    expect(within(half()).getByRole('img', { name: '對方整條打線的擊球落點：左外野 3、中外野 1、右外野 1、游擊 1' })).toBeInTheDocument()
    fireEvent.click(rows[0])
    expect(rows[0]).toHaveAttribute('aria-pressed', 'true'); expect(rows[1]).toHaveAttribute('aria-pressed', 'false')
    expect(within(half()).getByRole('img', { name: '35 號的擊球落點：左外野 2、右外野 1、游擊 1' })).toBeInTheDocument()
    expect(['首球就揮', '每打席球數', '三振'].map(share)).toEqual(['0/4', '3.0', '0'])
    // his plate appearances, the newest game first, a hit in ink
    const pas = within(half()).getByRole('list', { name: '35 號的每個打席' })
    expect(within(pas).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['10/15左外野・一安右外野・一安', '10/1左外野・全壘打游擊方向・內滾'])
    expect(within(pas).getByText('左外野・全壘打')).toHaveClass('text-ink')
    expect(within(pas).getByText('游擊方向・內滾')).not.toHaveClass('text-ink')
    // (the same row again, or 看整條打線)
    fireEvent.click(rows[0])
    expect(rows[0]).toHaveAttribute('aria-pressed', 'false')
    expect(within(half()).queryByRole('list', { name: '35 號的每個打席' })).toBeNull()
  })
  it('對方投手, the most plate appearances first: our average off him and how each plate appearance ended', () => {
    page(MET)
    const eighteen = within(half()).getByRole('listitem', { name: '18 號' }), lin = within(half()).getByRole('listitem', { name: '林' })
    expect(eighteen.compareDocumentPosition(lin) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(eighteen).toHaveTextContent('右投2 場5 打席'); expect(eighteen).toHaveTextContent('.600')
    expect(within(eighteen).getByRole('img')).toHaveAccessibleName('我隊對18 號：安打 3、保送 0、三振 1、其他 1')
    // the bar is to scale, and an end nobody had is not on it
    expect([...eighteen.querySelectorAll<HTMLElement>('[data-part]')].map((e) => [e.dataset.part, e.style.flexGrow])).toEqual([['h', '3'], ['so', '1'], ['other', '1']])
    // seven pitches, none of them a ball
    expect(eighteen).toHaveTextContent('100%好球率100%首球好球1.4每打席球數'.replace(/(100%|1\.4)(好球率|首球好球|每打席球數)/g, '$2$1'))
    expect(lin).toHaveTextContent('左投1 場1 打席')
    expect(within(lin).getByRole('img')).toHaveAccessibleName('我隊對林：安打 0、保送 1、三振 0、其他 0')
  })
  it('a part of the bar too short for its figure has it beside its word', () => {
    const batting = [...times(24, () => bat(HOME.id, 1, '乙', '內滾', { oppPitcher: '18' })), bat(HOME.id, 1, '甲', '保送', { oppPitcher: '18' })]
    page(data([HOME, NEXT], { batting, pitching: homeGame.pitching }))
    const bar = within(within(half()).getByRole('listitem', { name: '18 號' })).getByRole('img')
    expect(bar.querySelector('[data-part=bb]')).toHaveTextContent('')
    expect(within(bar).getByText('保送')).toHaveTextContent('保送1')
    expect(bar.querySelector('[data-part=other]')).toHaveTextContent('24')
  })
  it('met, but nothing typed about them: each card says so in a line', () => {
    page(data([HOME, NEXT], { batting: [bat(HOME.id, 1, '甲', '一安')], pitching: [pit(HOME.id, 1, '甲', '外飛')] }))
    for (const t of ['還沒有對方打者的紀錄', '還沒有對方擊球落點的紀錄', '還沒有對方投手的紀錄']) expect(within(half()).getByText(t)).toBeInTheDocument()
  })
})

describe('no game', () => {
  it('nothing recorded and nothing scheduled: one line and the way to the schedule', () => {
    page(data([]))
    expect(screen.getByText('還沒有排定的比賽')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '看賽程' })).toHaveAttribute('href', '/games?view=schedule')
    expect(screen.queryByRole('combobox')).toBeNull()
  })
  it('nothing scheduled: today stands in, with who may pitch today and our last games', () => {
    page({ ...MET, games: [HOME, AWAY, OTHER] })
    const head = screen.getByRole('region', { name: '今天的狀況' })
    expect(within(head).getByText('12/1')).toBeInTheDocument()
    expect(within(head).getByRole('heading', { name: '下一場還沒排定' })).toBeInTheDocument()
    expect(within(head).getByRole('link', { name: '看賽程' })).toBeInTheDocument()
    expect(screen.getByText('本季 3 場・資料截至 11/1')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '我隊最近 3 場' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '哪一場' })).toHaveDisplayValue('今天的狀況')
  })
})
