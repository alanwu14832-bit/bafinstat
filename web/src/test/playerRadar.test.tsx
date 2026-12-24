/**
 * 隊內百分位 drawn two ways (長條｜雷達): one number has one PR, whichever is up (2026-12-24: the radar ranked against everyone
 * with a plate appearance, the bars against those with ten, so 長打率 read 89 on one and 93 on the other).
 */
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { DEFAULT_FILTERS, EMPTY_DATASET, type BattingPA, type Dataset, type Game } from '../data/types'
import { useDataStore } from '../store/data'

interface Drawn { axis: string; player: number; other: number; playerDetail: string; otherDetail: string }
let drawn: Drawn[] = []
// (jsdom gives a chart no size, so recharts draws nothing in it: what it is handed is read here instead)
vi.mock('../components/charts/lazy', async (orig) => ({
  ...(await orig<typeof import('../components/charts/lazy')>()),
  RadarCard: ({ title, subtitle, action, data }: { title: string; subtitle: string; action: ReactNode; data: Drawn[] }) => { drawn = data; return <section aria-label={title}><p>{subtitle}</p>{action}</section> },
}))
const { PlayersPage } = await import('../pages/Players')

const G: Game[] = [1, 2].map((n) => ({ id: `G2026100${n}-01`, date: `2026-10-0${n}`, tournament: '秋季聯賽', opponent: '對手', homeAway: '主', innings: 7 }))
const pa = (batter: string, i: number, result: string): BattingPA => ({ gameId: G[i % 2].id, inning: 1, batter, pitches: [result === '三振' ? 'SS' : result === '保送' ? 'B' : 'IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...(result === '三振' || result === '保送' ? {} : { loc: 7, traj: 'F', quality: i % 3 ? '中' : '強' }) })
/** six regulars of twelve plate appearances, each with one hit more than the last, and four men with one hit in one */
const regulars = ['甲', '乙', '丙', '丁', '戊', '己'], once = ['庚', '辛', '壬', '癸']
const ds: Dataset = {
  ...EMPTY_DATASET, games: G, roster: [...regulars, ...once].map((name) => ({ name, primaryPos: 'IF' })),
  batting: [...regulars.flatMap((n, k) => Array.from({ length: 12 }, (_, i) => pa(n, i, i <= k ? '一安' : i === 11 ? '三振' : i === 10 && k % 2 ? '保送' : '內滾'))), ...once.map((n) => pa(n, 0, '全壘打'))],
}

beforeEach(() => { localStorage.clear(); drawn = []; useDataStore.setState({ base: ds, demo: false, filters: DEFAULT_FILTERS }) })
afterEach(() => cleanup())
const open = (rest = '') => render(<MemoryRouter initialEntries={[`/players?player=${encodeURIComponent('丁')}&tab=batting${rest}`]}><Routes><Route path="/players" element={<PlayersPage />} /></Routes></MemoryRouter>).container

it('the radar says the PR and the place the bars say, for him and for the teammate beside him', () => {
  const page = open()
  const bars = new Map([...page.querySelectorAll('[data-testid="pct-row"]')].flatMap((r) => {
    const m = /^PR (\d+)，隊內(第 \d+／\d+)/.exec(r.querySelector('[aria-label^="PR"]')?.getAttribute('aria-label') ?? '')
    return m ? [[r.firstElementChild!.textContent, { pr: Number(m[1]), place: m[2] }] as const] : []
  }))
  fireEvent.click(screen.getByRole('tab', { name: '雷達' }))
  const same: Record<string, string> = { 打擊率: '打擊率AVG', 上壘率: '上壘率OBP', 長打率: '長打率SLG', 避免三振: '三振率K%', 選球: '保送率BB%', 強擊: '強勁擊球率Hard%' }
  expect(drawn.map((d) => d.axis)).toEqual(Object.keys(same))
  for (const d of drawn) {
    const bar = bars.get(same[d.axis])!
    expect([d.axis, d.player]).toEqual([d.axis, bar.pr])
    expect(d.playerDetail).toContain(`（${bar.place}）`)
  }
  // fourth of six regulars from the bottom; the four with one swing each are nobody to rank against
  expect(drawn[0]).toMatchObject({ player: 60, playerDetail: expect.stringContaining('第 3／6') })
  expect(screen.getByText(/和這段期間 PA ≥ 10 的 6 位打者比/)).toBeInTheDocument()
  cleanup()
  open(`&cmp=${encodeURIComponent('己')}`)
  // (the way it is drawn is remembered)
  expect(drawn[0]).toMatchObject({ player: 60, other: 100, otherDetail: expect.stringContaining('第 1／6') })
})
