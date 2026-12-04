import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { byMonth, bySeason, pointDate, seasonBreaks, seasonStarts, seasonsOf, spansSeasons, trendWindow } from '../data/timeScale'
import { periodName, seasonLabel, seasonOfDate, seasonRange } from '../data/seasons'
import { DEFAULT_FILTERS, EMPTY_DATASET, type Dataset } from '../data/types'
import { useDataStore } from '../store/data'
import { activeFilterCount } from '../components/layout/FilterBar'
import { useFilterUrlSync } from '../components/layout/FilterChips'
import { useSeasonDefault } from '../hooks/useSeasonDefault'
import { GameDiffCard } from '../components/charts/GameDiffCard'
import { ErrorsByGameCard } from '../components/charts/ErrorsByGameCard'
import { WorkloadCard } from '../components/charts/WorkloadCard'

// two dates two seasons apart whatever month a season starts in
const OLD = '2024-10-05', NEW = '2026-03-14'

describe('長時間軸：helpers', () => {
  it('tells one season from several, and dates carry their year across seasons', () => {
    expect(spansSeasons([OLD, '2024-10-20'])).toBe(false)
    expect(spansSeasons([OLD, NEW])).toBe(true)
    expect(seasonsOf([NEW, OLD, ''])).toEqual([seasonOfDate(OLD), seasonOfDate(NEW)])
    expect(pointDate(NEW, false)).toBe('03/14')
    expect(pointDate(NEW, true)).toBe('2026/03/14')
    expect(trendWindow(false)).toBe(5)
    expect(trendWindow(true)).toBe(10)
  })
  it('marks where each season starts, and a cumulative line starts again there', () => {
    const pts = [OLD, '2024-10-20', NEW, '2026-03-21'].map((d) => ({ date: d, name: pointDate(d, true) }))
    expect(seasonBreaks(pts)).toEqual([{ x: '2026/03/14', label: seasonLabel(seasonOfDate(NEW)) }])
    expect(seasonStarts(pts.map((p) => p.date))).toEqual([0, 0, 2, 2])
  })
  it('groups by month and by season', () => {
    const ms = byMonth([OLD, '2024-10-20', '2024-11-02', NEW], (d) => d)
    expect(ms.map((m) => [m.key, m.items.length, m.from, m.to])).toEqual([['2024-10', 2, '2024-10-01', '2024-10-31'], ['2024-11', 1, '2024-11-01', '2024-11-30'], ['2026-03', 1, '2026-03-01', '2026-03-31']])
    expect(ms[0].seasonStart).toBe(seasonLabel(seasonOfDate(OLD)))
    expect(ms[2].seasonStart).toBe(seasonLabel(seasonOfDate(NEW)))
    const ss = bySeason([NEW, OLD], (d) => d)
    expect(ss.map((s) => s.season)).toEqual([seasonOfDate(OLD), seasonOfDate(NEW)])
    expect(ss[1].from).toBe(seasonRange(seasonOfDate(NEW)).from)
  })
  it('a range that is exactly one season reads as its name', () => {
    const r = seasonRange(seasonOfDate(NEW))
    expect(periodName(r.from, '')).toBe(seasonLabel(seasonOfDate(NEW)))
    expect(periodName(r.from, r.to)).toBe(seasonLabel(seasonOfDate(NEW)))
    expect(periodName('2026-03-01', '2026-03-31')).toBe('')
  })
})

describe('長時間軸：charts across seasons', () => {
  afterEach(() => cleanup())
  it('GameDiffCard turns into a column a month, and a month narrows the filter', () => {
    const months: string[][] = []
    render(<MemoryRouter><GameDiffCard title="逐場得失分" onMonth={(f, t) => months.push([f, t])} games={[
      { id: 'a', date: OLD, opponent: '資管', us: 5, opp: 3, result: 'W' }, { id: 'b', date: '2024-10-20', opponent: '會計', us: 1, opp: 6, result: 'L' },
      { id: 'c', date: NEW, opponent: '經濟', us: 7, opp: 2, result: 'W' }]} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: '逐月得失分' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '2024 年 10 月：2 場 1 勝 1 敗，得 6 失 9，淨輸 3 分' }))
    expect(months).toEqual([['2024-10-01', '2024-10-31']])
    expect(screen.getByText('+5')).toBeInTheDocument()
  })
  it('ErrorsByGameCard: a month a column (errors a game), its card narrows the filter', () => {
    const months: string[][] = []
    render(<MemoryRouter><ErrorsByGameCard usName="我隊" onMonth={(f, t) => months.push([f, t])} games={[
      { id: 'a', date: OLD, opponent: '資管', result: 'W', us: 3, unearned: 2 }, { id: 'b', date: '2024-10-20', opponent: '會計', result: 'L', us: 1, unearned: 0 },
      { id: 'c', date: NEW, opponent: '經濟', result: 'W', us: 0, unearned: 0 }] as never} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '2024 年 10 月：2 場，失誤 4（每場 2.0），非自責分 2' }))
    fireEvent.click(screen.getByRole('button', { name: '只看這個月 ›' }))
    expect(months).toEqual([['2024-10-01', '2024-10-31']])
  })
  it('WorkloadCard: a segment a season, and a season narrows the filter', () => {
    const seasons: string[][] = []
    render(<MemoryRouter><WorkloadCard onSeason={(f, t) => seasons.push([f, t])} rows={[{ name: '甲', total: 150, ipText: '9.0', segs: [
      { gameId: 'a', date: OLD, opponent: '資管', pitches: 90 }, { gameId: 'b', date: NEW, opponent: '會計', pitches: 60 }] }]} /></MemoryRouter>)
    const label = `${seasonLabel(seasonOfDate(NEW))}：1 場、60 球`
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(seasons).toEqual([[seasonRange(seasonOfDate(NEW)).from, seasonRange(seasonOfDate(NEW)).to]])
  })
})

describe('預設看本季', () => {
  const g = (id: string, date: string) => ({ id, date, tournament: '友誼賽', opponent: '經濟', homeAway: '主' as const })
  const two: Dataset = { ...EMPTY_DATASET, games: [g('G1', OLD), g('G2', NEW)] }
  const one: Dataset = { ...EMPTY_DATASET, games: [g('G1', '2026-03-01'), g('G2', NEW)] }
  let search = ''
  function Probe() { useFilterUrlSync(); useSeasonDefault(); search = useLocation().search; return null }
  const page = (url: string) => render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/games" element={<Probe />} /></Routes></MemoryRouter>)
  beforeEach(() => { useDataStore.setState({ demo: false, filters: DEFAULT_FILTERS, seasonFrom: '' }) })
  afterEach(() => cleanup())
  const from = seasonRange(seasonOfDate(NEW)).from

  it('starts on the latest season once the games cover two, and 重設 goes back to it', () => {
    useDataStore.setState({ base: two })
    page('/games')
    expect(useDataStore.getState().filters.from).toBe(from)
    expect(useDataStore.getState().seasonFrom).toBe(from)
    expect(new URLSearchParams(search).get('from')).toBe(from)
    expect(activeFilterCount(useDataStore.getState().filters, from)).toBe(0)
    act(() => useDataStore.getState().setFilters({ from: '' }))
    expect(activeFilterCount(useDataStore.getState().filters, from)).toBe(1)
    expect(new URLSearchParams(search).get('from')).toBe('all')
    act(() => useDataStore.getState().resetFilters())
    expect(useDataStore.getState().filters.from).toBe(from)
  })
  it('keeps 全部 from a link (?from=all) and leaves one season alone', () => {
    useDataStore.setState({ base: two })
    page('/games?from=all')
    expect(useDataStore.getState().filters.from).toBe('')
    cleanup()
    useDataStore.setState({ base: one, filters: DEFAULT_FILTERS, seasonFrom: '' })
    page('/games')
    expect(useDataStore.getState().filters.from).toBe('')
    expect(useDataStore.getState().seasonFrom).toBe('')
  })
})
