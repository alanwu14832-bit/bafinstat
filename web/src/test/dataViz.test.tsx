/**
 * 數據呈現改版 (2026-12-02): the sentences each page opens with (a line only when the numbers carry it), the small
 * summaries behind the new charts (positions, a batter's plate appearances), the charts themselves, and the pages that hold them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { fieldingFindings, playerBatFindings, playerPitFindings } from '../data/findings'
import { gameErrors, positionStats } from '../data/fieldingView'
import { paCell, paSummary, playerGamePAs } from '../data/playerView'
import { FindingTiles } from '../components/ui/FindingTiles'
import { RankGrid } from '../components/charts/RankGrid'
import { GameDiffCard } from '../components/charts/GameDiffCard'
import { VersusCard } from '../components/charts/VersusCard'
import { PitchCountCard } from '../components/charts/PitchCountCard'
import { AvailabilityCard } from '../components/charts/AvailabilityCard'
import { PositionFieldCard } from '../components/charts/PositionFieldCard'
import { ErrorsByGameCard } from '../components/charts/ErrorsByGameCard'
import { PaGridCard } from '../components/charts/PaGridCard'
import { SprayFilterCard } from '../components/charts/SprayFilterCard'
import { SprayChart, zonesOf } from '../components/charts/SprayChart'
import { BattingPage } from '../pages/Batting'
import { PitchingPage } from '../pages/Pitching'
import { FieldingPage } from '../pages/Fielding'
import { PlayersPage } from '../pages/Players'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS, type BattingPA, type FieldingLine } from '../data/types'

const L = (o: Record<string, unknown>) => o as never
const game = (id: string, us: number, opp: number, result: 'W' | 'L' | 'T', errorsUs = 1, errorsOpp = 1) => L({ game: { id, date: `2026-10-0${id}`, opponent: '資管' }, runsUs: us, runsOpp: opp, result, errorsUs, errorsOpp, lineUs: [], lineOpp: [] })

const facts = (f: { facts: Array<{ t: string }> }) => f.facts.map((x) => x.t).join('')
const byTag = (list: Array<{ tag: string }>) => Object.fromEntries(list.map((f) => [f.tag, f])) as Record<string, ReturnType<typeof fieldingFindings>[number] | undefined>

describe('the number cards each page opens with: good news only', () => {
  it('守備: the steadiest position, an error-free fielder, double plays and a good throwing arm; never the errors', () => {
    const posStats = positionStats([
      { gameId: 'G1', player: '甲', pos: 'SS', po: 8, a: 12, e: 4, dp: 2, pb: 0, sb: 0, cs: 0 },
      { gameId: 'G1', player: '乙', pos: '1B', po: 40, a: 2, e: 1, dp: 3, pb: 0, sb: 0, cs: 0 },
      { gameId: 'G1', player: '丙', pos: 'CF', po: 18, a: 1, e: 0, dp: 0, pb: 0, sb: 0, cs: 0 },
    ])
    const fielders = [{ name: '甲', tc: 24, e: 4, dp: 2, positions: ['SS'] }, { name: '乙', tc: 43, e: 1, dp: 3, positions: ['1B'] }, { name: '丙', tc: 19, e: 0, dp: 0, positions: ['CF'] }]
    const by = byTag(fieldingFindings({ posStats, fielders, sb: 7, cs: 3, dp: 5 }))
    expect(by['最穩']).toMatchObject({ name: '一壘', figure: '.977' })
    expect(by['零失誤']).toMatchObject({ name: '丙', figure: '19' })
    expect(by['雙殺']).toMatchObject({ figure: '5' })
    expect(facts(by['雙殺']!)).toBe('乙 3 次')
    expect(by['阻殺']).toMatchObject({ figure: '30%' })
    for (const bad of ['範圍', '代價', '外野']) expect(by[bad]).toBeUndefined()
    // a weak throwing arm is no card
    expect(byTag(fieldingFindings({ posStats, fielders, sb: 9, cs: 1, dp: 0 }))['阻殺']).toBeUndefined()
  })
  it('球員: strengths only — a hard-hit leader, the hand he hits better; no high strikeout rate, weak glove or poor RISP', () => {
    const bat = L({ name: '甲', pa: 30, bb: 4, so: 9, kPct: 0.3, bbPct: 0.14, hard: 6, bipQuality: 10, hardPct: 0.6, hr: 1, rbi: 6, rispAB: 8, rispH: 1, rispAvg: 0.125, ops: 0.8 })
    const pool = [bat, L({ pa: 20, bipQuality: 10, hardPct: 0.3, kPct: 0.2 }), L({ pa: 22, bipQuality: 9, hardPct: 0.2, kPct: 0.25 })]
    const by = byTag(playerBatFindings({ bat, team: L({ hardPct: 0.35, kPct: 0.19, rispAvg: 0.29 }), pool, platoon: { L: { pa: 12, ops: 0.5 }, R: { pa: 18, ops: 0.9 } }, field: { positions: ['3B', '1B'], tc: 30, e: 3, fpct: 0.9 }, teamFpct: 0.96 }))
    expect(by['長打']).toMatchObject({ tag: '長打', name: '強擊率', figure: '60%' })
    expect(by['左右投']).toMatchObject({ name: '對右投 OPS', figure: '.900' })
    for (const bad of ['選球', '得點圈', '守備']) expect(by[bad]).toBeUndefined()
    const pit = playerPitFindings({ pit: L({ outs: 54, g: 5, ipDisplay: '18.0', era: 5.5, whip: 1.9, bf: 70, k: 10, kPct: 0.14, bbPct: 0.07, pc: 250, strikePct: 0.65, fStrikePct: 0.6 }), teamPitch: L({ outs: 108, era: 3.5, kPct: 0.2, bbPct: 0.1, strikePct: 0.6, fStrikePct: 0.55 }), pool: [] })
    const pby = byTag(pit)
    expect(pby['局數']).toMatchObject({ figure: '50%' })
    expect(pby['控球']).toMatchObject({ figure: '7%' })
    expect(pby['好球']).toMatchObject({ figure: '65%' })
    for (const bad of ['三振', '防禦率', '運氣']) expect(pby[bad]).toBeUndefined()
    expect(facts(pby['局數']!)).not.toContain('防禦率')
  })
  it('a ruler is only drawn where it has something to compare with: a team number', () => {
    const bat = L({ name: '甲', pa: 30, kPct: 0.1, bbPct: 0.14, hard: 6, bipQuality: 10, hardPct: 0.6, hr: 1, rbi: 6, rispAB: 8, rispH: 4, rispAvg: 0.5, ops: 0.8 })
    const all = [
      ...playerBatFindings({ bat, team: L({ hardPct: 0.35, kPct: 0.19, rispAvg: 0.29 }), pool: [bat, L({ pa: 20, bipQuality: 10, hardPct: 0.3, kPct: 0.2 })], platoon: { L: { pa: 12, ops: 0.5 }, R: { pa: 18, ops: 0.9 } } }),
      ...playerPitFindings({ pit: L({ outs: 54, g: 5, ipDisplay: '18.0', era: 1.5, whip: 1.1, bf: 70, k: 30, kPct: 0.4, bbPct: 0.07, pc: 250, strikePct: 0.65, fStrikePct: 0.6 }), teamPitch: L({ outs: 108, era: 3.5, kPct: 0.2, bbPct: 0.1, strikePct: 0.6, fStrikePct: 0.55 }), pool: [] }),
    ]
    expect(all.filter((f) => f.rail).length).toBeGreaterThan(3)
    for (const f of all) if (f.rail) expect(f.rail.avg !== undefined || f.rail.value2 !== undefined).toBe(true)
  })
  it('FindingTiles: figure first, a card with a target jumps there, nothing to show draws nothing', () => {
    const el = document.createElement('div'); el.id = 'workload'; el.scrollIntoView = vi.fn(); document.body.appendChild(el)
    render(<FindingTiles title="投手群重點" items={[{ tag: '王牌', name: '甲', figure: '50%', unit: '的局數', facts: [{ t: '18.0', b: true }, { t: ' 局' }], to: 'workload' }, { tag: '控球', figure: '5%', facts: [{ t: '全隊 10%' }] }]} />)
    fireEvent.click(screen.getByRole('button', { name: /王牌：甲 50%的局數/ }))
    expect(el.scrollIntoView).toHaveBeenCalled()
    expect(screen.getByRole('group', { name: /控球：5%/ })).toBeInTheDocument()
    el.remove(); cleanup()
    const { container } = render(<FindingTiles items={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('what sits behind the charts', () => {
  const lines: FieldingLine[] = [
    { gameId: 'G1', player: '甲', pos: 'SS', po: 3, a: 4, e: 2, dp: 0, pb: 0, sb: 0, cs: 0 },
    { gameId: 'G2', player: '甲', pos: 'SS', po: 2, a: 3, e: 0, dp: 0, pb: 0, sb: 0, cs: 0 },
    { gameId: 'G2', player: '乙', pos: 'SS', po: 1, a: 1, e: 1, dp: 0, pb: 0, sb: 0, cs: 0 },
    { gameId: 'G1', player: '丙', pos: 'CF', po: 4, a: 0, e: 0, dp: 0, pb: 0, sb: 0, cs: 0 },
  ]
  it('positionStats: chances, errors, who played there and the games with an error', () => {
    const s = positionStats(lines)
    expect(s.SS.tc).toBe(17)
    expect(s.SS.e).toBe(3)
    expect(s.SS.fpct).toBeCloseTo(14 / 17, 5)
    expect(s.SS.players.map((p) => p.name)).toEqual(['甲', '乙'])
    expect(s.SS.errorGames.map((g) => [g.gameId, g.e])).toEqual([['G1', 2], ['G2', 1]])
    expect(positionStats(lines, ['G1', 'G2']).SS.errorGames.map((g) => g.gameId)).toEqual(['G2', 'G1'])
    expect(s.CF.fpct).toBe(1)
    expect(s['3B'].tc).toBe(0)
    expect(s['3B'].fpct).toBeNull()
  })
  it('gameErrors: both sides and the unearned runs of a game', () => {
    const sm = [game('1', 5, 3, 'W', 2, 1)]
    expect(gameErrors(sm, new Map([['1', 3]]))[0]).toMatchObject({ us: 2, opp: 1, unearned: 3 })
  })
  it('paCell and playerGamePAs: hits filled, walks and errors outlined, outs grey', () => {
    const pa = (result: string, extra: Partial<BattingPA> = {}): BattingPA => ({ gameId: 'G1', inning: 1, batter: '甲', pitches: ['B', 'IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...extra })
    expect(paCell(pa('全壘打', { rbi: 3 }))).toMatchObject({ kind: 'hit', label: '全', rbi: 3, pitches: 2 })
    expect(paCell(pa('場地二安'))).toMatchObject({ kind: 'hit', label: '二' })
    expect(paCell(pa('保送'))).toMatchObject({ kind: 'reach', label: '保' })
    expect(paCell(pa('三振'))).toMatchObject({ kind: 'out', label: '振' })
    const rows = [pa('一安'), pa('保送'), pa('三振'), pa('外飛'), pa('一安', { batter: '乙' }), pa('一安', { gameId: 'G2' })]
    const by = playerGamePAs(rows, '甲')
    expect(by.get('G1')).toHaveLength(4)
    expect(by.get('G2')).toHaveLength(1)
    expect(paSummary(by.get('G1')!)).toBe('3 打數 1 安・1 保送')
  })
})

describe('the charts', () => {
  afterEach(() => cleanup())
  it('RankGrid leaves out a number nobody has', () => {
    render(<MemoryRouter><RankGrid metrics={[{ key: 'a', title: '打擊率', avg: 0.3, max: 0.5, format: (v) => v.toFixed(3), rows: [{ name: '甲', value: 0.4 }] }, { key: 'b', title: '強擊率', avg: null, max: 1, format: String, rows: [] }]} /></MemoryRouter>)
    expect(screen.getByText('打擊率')).toBeInTheDocument()
    expect(screen.queryByText('強擊率')).toBeNull()
  })
  it('GameDiffCard: a win up, a loss down, a click opens the game', () => {
    const opened: string[] = []
    render(<MemoryRouter><GameDiffCard games={[{ id: 'a', date: '2026-10-04', opponent: '資管', us: 5, opp: 3, result: 'W' }, { id: 'b', date: '2026-10-18', opponent: '會計', us: 1, opp: 6, result: 'L' }]} onPick={(g) => opened.push(g.id)} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '2026-10-18 對 會計，1 比 6，輸 5 分' }))
    expect(opened).toEqual(['b'])
    expect(screen.getByRole('button', { name: '2026-10-04 對 資管，5 比 3，贏 2 分' })).toBeInTheDocument()
  })
  it('VersusCard shows only the rows both sides have', () => {
    render(<MemoryRouter><VersusCard usName="我隊" rows={[{ label: '打擊率', us: 0.3, opp: 0.25, format: (v) => v.toFixed(3) }, { label: '上壘率', us: null, opp: 0.3, format: String }]} /></MemoryRouter>)
    expect(screen.getByText('打擊率')).toBeInTheDocument()
    expect(screen.queryByText('上壘率')).toBeNull()
  })
  it('PitchCountCard: pick a pitcher and his games change; a game he skipped stays empty', () => {
    const games = [{ id: 'a', date: '2026-10-04', opponent: '資管' }, { id: 'b', date: '2026-10-18', opponent: '會計' }]
    const outings = new Map([['甲', new Map([['a', { pitches: 88, ip: '5.0', r: 2, k: 4, bb: 1 }]])], ['乙', new Map([['b', { pitches: 40, ip: '2.0', r: 0, k: 3, bb: 0 }]])]])
    render(<MemoryRouter><PitchCountCard pitchers={['甲', '乙']} games={games} outings={outings} dailyMax={105} /></MemoryRouter>)
    expect(screen.getByText('甲 的每一場')).toBeInTheDocument()
    expect(screen.getByLabelText('2026-10-04 對 資管，88 球、5.0 局、失 2 分')).toBeInTheDocument()
    expect(screen.getByLabelText('2026-10-18 沒投')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: '選投手' }), { target: { value: '乙' } })
    expect(screen.getByText('乙 的每一場')).toBeInTheDocument()
    expect(screen.getByLabelText('2026-10-18 對 會計，40 球、2.0 局、失 0 分')).toBeInTheDocument()
  })
  it('AvailabilityCard: nobody pitched lately → all may pitch', () => {
    render(<MemoryRouter><AvailabilityCard available={[]} resting={[]} idle={['甲', '乙']} today="2026-12-01" /></MemoryRouter>)
    expect(screen.getByText('可以上場：甲、乙')).toBeInTheDocument()
  })
  it('PositionFieldCard: opens on the position with the most errors; a click moves to another; 守備機會 recolours', () => {
    const stats = positionStats([
      { gameId: 'G1', player: '甲', pos: 'SS', po: 3, a: 4, e: 2, dp: 0, pb: 0, sb: 0, cs: 0 },
      { gameId: 'G1', player: '乙', pos: '1B', po: 20, a: 1, e: 1, dp: 0, pb: 0, sb: 0, cs: 0 },
    ])
    const { container } = render(<PositionFieldCard stats={stats} gameLabel={(id) => `比賽 ${id}`} />)
    const zone = (text: string) => [...container.querySelectorAll('title')].find((t) => t.textContent === text)!.parentElement!
    expect(screen.getByRole('heading', { name: '游擊' })).toBeInTheDocument()
    expect(screen.getByText('2 次失誤出在')).toBeInTheDocument()
    fireEvent.click(zone('一壘：1 次失誤'))
    expect(screen.getByRole('heading', { name: '一壘' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '守備機會' }))
    expect(zone('一壘：22 次守備機會')).toBeInTheDocument()
  })
  it('ErrorsByGameCard: our errors a game (no opponent), the unearned runs, a click picks a game and its card opens it', () => {
    const onPick = vi.fn()
    render(<MemoryRouter><ErrorsByGameCard usName="我隊" onPick={onPick} games={[{ id: 'a', date: '2026-10-04', opponent: '資管', us: 3, opp: 1, unearned: 2, result: 'L' }, { id: 'b', date: '2026-10-18', opponent: '會計', us: 1, opp: 0, unearned: 0, result: 'W' }]} /></MemoryRouter>)
    const a = screen.getByRole('button', { name: /2026-10-04 對 資管：失誤 3，非自責分 2/ })
    expect(screen.queryByText('對手')).toBeNull()
    expect(screen.getByText('非自責分', { selector: 'span.block' })).toBeInTheDocument()
    fireEvent.click(a)
    fireEvent.click(screen.getByRole('button', { name: '看這場 ›' }))
    expect(onPick).toHaveBeenCalledWith('a')
  })
  it('PaGridCard: opens on the latest game; a click shows that day\'s plate appearances', () => {
    const cells = new Map([
      ['a', [{ kind: 'hit' as const, label: '安', inning: 1, result: '一安', rbi: 0, pitches: 3 }, { kind: 'out' as const, label: '振', inning: 3, result: '三振', rbi: 0, pitches: 5 }]],
      ['b', [{ kind: 'hit' as const, label: '全', inning: 2, result: '全壘打', rbi: 2, pitches: 2 }]],
    ])
    render(<MemoryRouter><PaGridCard games={[{ id: 'a', date: '2026-10-04', opponent: '資管', text: '5 比 3 勝' }, { id: 'b', date: '2026-10-18', opponent: '會計', text: '1 比 6 敗' }]} cells={cells} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: /10\/18 對 會計/ })).toBeInTheDocument()
    expect(screen.getByText('2 打點')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /2026-10-04 對 資管/ }))
    expect(screen.getByRole('heading', { name: /10\/04 對 資管/ })).toBeInTheDocument()
    expect(within(screen.getByRole('complementary')).getByText('三振')).toBeInTheDocument()
  })
  it('落點 charts draw the same slices as 賽前近況: gaps go to their side, the catcher with the pitcher', () => {
    const counts: number[] = []; counts[7] = 2; counts[78] = 1; counts[56] = 1; counts[6] = 2; counts[2] = 1; counts[1] = 1
    const z = zonesOf(counts)
    expect(z).toMatchObject({ LF: 2, LCF: 1, SS: 3, P: 2, CF: 0 })
    const hits: number[] = []; hits[7] = 1; hits[6] = 1
    render(<SprayChart title="落點分佈" counts={counts} secondary={hits} />)
    // with the hits given a slice reads 安打／球數, the most hits first (2026-12-24: no 全部／安打／出局 switch)
    expect(screen.getByRole('img', { name: /^落點分佈：游擊 1\/3、左外野 1\/2、投捕 0\/2、左中 0\/1$/ })).toBeInTheDocument()
    expect(screen.getByText('8 球')).toBeInTheDocument()
    // drawn as 英文簡寫 (the hover and the screen reader keep the Chinese names)
    for (const code of ['LF', 'LC', 'CF', 'RC', 'RF', '3B', 'SS', '2B', '1B']) expect(screen.getByText(code)).toBeInTheDocument()
    expect(screen.queryByText('游擊')).toBeNull()
    expect(screen.queryByRole('button', { name: '安打' })).toBeNull()
    expect(screen.getByText('安打／球數，越深安打越多')).toBeInTheDocument()
  })
  it('SprayFilterCard: the filters are there', () => {
    render(<SprayFilterCard rows={[]} />)
    fireEvent.click(screen.getByRole('button', { name: '左投' }))
    expect(screen.getByRole('button', { name: '左投' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('the pages that hold them', () => {
  beforeEach(() => {
    useDataStore.setState({ base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS })
    try { localStorage.clear() } catch { /* none */ }
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })
  const at = (url: string) => render(<MemoryRouter initialEntries={[url]}><Routes>
    <Route path="/batting" element={<BattingPage />} /><Route path="/pitching" element={<PitchingPage />} /><Route path="/fielding" element={<FieldingPage />} /><Route path="/players" element={<PlayersPage />} />
  </Routes></MemoryRouter>)
  it('打擊 opens with both batting averages, then what every plate appearance came to, the table, 落點 and the rankings', () => {
    at('/batting')
    expect(screen.getByRole('heading', { name: '每個人的 OPS' })).toBeInTheDocument()
    for (const t of ['打擊率', '上壘率', '長打率']) expect(screen.getAllByRole('heading', { name: t }).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { level: 1, name: '打擊' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^我隊打擊率\s*[\d.]+$/ })).toHaveAttribute('href', expect.stringContaining('sort=avg#stats'))
    expect(screen.getByRole('link', { name: /^OPS：我隊 [\d.]+，對手 [\d.]+$/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^\d+\s*個打席$/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^安打 \d+、保送、觸身 \d+/ })).toBeInTheDocument()
    for (const t of ['打擊成績', '落點', '擊球型態', '六項排行', '領先者', '對手失誤', '強擊率 Hard Hit%', '選球紀律']) expect(screen.getByRole('heading', { name: t })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^落點：/ })).toBeInTheDocument()
  })
  it('投球 shows who threw how much, ERA against FIP, each game\'s pitches and who may pitch', () => {
    at('/pitching')
    // (2026-12-24, the new layout: 誰投了多少 became 投手, a bar of innings with what came of them, and the last games' pitches side by side)
    expect(screen.getByRole('heading', { name: '投手' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^最近.場的用球數$/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '防禦率和 FIP' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '誰可以投' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '選投手' })).toBeInTheDocument()
  })
  it('守備 shows the field with its errors and the errors of each game', () => {
    at('/fielding')
    expect(screen.getByRole('heading', { name: '球場上的失誤' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '每場失誤' })).toBeInTheDocument()
  })
  it('球員 shows his plate appearances game by game', () => {
    const name = SEED_DATASET.batting[0].batter
    at(`/players?player=${encodeURIComponent(name)}&tab=batting`)
    expect(screen.getByRole('heading', { name: '每一場的每一個打席' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '對哪種投手' })).toBeInTheDocument()
  })
})
