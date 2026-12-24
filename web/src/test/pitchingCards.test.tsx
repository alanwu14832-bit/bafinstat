/**
 * 投球's own cards (2026-12-24) one by one: what each does with few rows and with many, long names, ties, a day over the limit, an
 * outing not recorded to the end — and the switches they gave the shared pieces (off everywhere else).
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KWall, wallCards } from '../components/ui/KWall'
import { byInnings, mostInnings, PitchingLead } from '../components/ui/PitchingLead'
import { FigureTable, nameEms, nameWidth } from '../components/ui/FigureTable'
import { Card } from '../components/ui/Card'
import { LeaderStrip } from '../components/ui/Leaders'
import { PlatoonCard } from '../components/ui/PlatoonCard'
import { ScrollX } from '../components/ui/ScrollFade'
import { AvailabilityCard, type LastDay } from '../components/charts/AvailabilityCard'
import { DumbbellCard } from '../components/charts/DumbbellCard'
import { PitchCountCard } from '../components/charts/PitchCountCard'
import { PitcherTable, type PitcherRow } from '../components/charts/PitcherTable'
import { RecentPitchesCard, type RecentRow } from '../components/charts/RecentPitchesCard'
import { StrikeRatioCard } from '../components/charts/StrikeRatioCard'
import type { Strikeout } from '../data/strikeouts'
import type { PitchingLine } from '../data/stats'
import type { RestStatus } from '../data/pitchRest'
import { downloadCsv } from '../lib/csv'
import { DEFAULT_FILTERS, EMPTY_DATASET, type PitchingPA } from '../data/types'
import { useDataStore } from '../store/data'

vi.mock('../lib/csv', async (original) => ({ ...(await original<typeof import('../lib/csv')>()), downloadCsv: vi.fn() }))

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const show = (el: ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>)
const bars = (root: Element) => root.querySelectorAll('[data-bar]').length

describe('三振牌', () => {
  const ks = (n: number, called = 0): Strikeout[] => Array.from({ length: n }, (_, i) => ({ gameId: 'G1', called: i < called }))
  it('thirty places a pitcher: past them the older ones are summed on a first plate, none is lost', () => {
    expect(wallCards(ks(30))).toEqual({ older: 0, shown: ks(30) })
    const { older, shown } = wallCards([...ks(5, 5), ...ks(28)])
    expect([older, shown.length, shown.some((k) => k.called)]).toEqual([5, 28, false])
  })
  it('ten pitchers as they are; more, and the six with the most until the reader asks', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ name: `投手${i + 1}`, cards: ks(12 - i, i === 0 ? 2 : 0) }))
    const pick = vi.fn()
    show(<KWall rows={rows} onPick={pick} />)
    const wall = screen.getByRole('region', { name: '78 次三振' }), names = () => within(wall).getAllByRole('listitem').length
    expect(names()).toBe(6)
    fireEvent.click(screen.getByRole('button', { name: '投手1 12 次三振，2 次沒揮棒' }))
    expect(pick).toHaveBeenCalledWith('投手1')
    fireEvent.click(screen.getByRole('button', { name: '再看 6 位' }))
    expect(names()).toBe(12)
    fireEvent.click(screen.getByRole('button', { name: '收起' }))
    expect(names()).toBe(6)
    cleanup()
    show(<KWall rows={rows.slice(0, 10)} onPick={pick} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    expect(screen.queryByRole('button', { name: /^再看/ })).toBeNull()
  })
  it('nobody struck out: no wall', () => {
    const { container } = show(<KWall rows={[{ name: '甲', cards: [] }]} onPick={() => {}} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('the opening', () => {
  const line = (name: string, outs: number, era: number | null, bf: number) => ({ name, outs, era, bf, ipDisplay: `${Math.floor(outs / 3)}.${outs % 3}`, whip: 1, oppAvg: 0.2, cswPct: 0.3 }) as unknown as PitchingLine
  it('the most innings; level on them the lower 防禦率, then the most batters; nobody without a batter', () => {
    const rows = [line('甲', 3, 0, 4), line('乙', 3, 0, 5), line('丙', 3, 2, 9), line('丁', 0, null, 2), line('戊', 0, null, 0)]
    expect([...rows].sort(byInnings).map((r) => r.name)).toEqual(['乙', '甲', '丙', '丁', '戊'])
    expect(mostInnings(rows)?.name).toBe('乙')
    expect(mostInnings([rows[4]])).toBeUndefined()
  })
  it('his number stands in for a photo only once the photos have been read', () => {
    const lead = (ready: boolean) => <MemoryRouter><PitchingLead title="投球" team={line('全隊', 21, 1, 30)} games={3} pitcher={line('甲', 21, 1, 30)} number="18" ready={ready} onPick={() => {}} /></MemoryRouter>
    const { rerender } = render(lead(false))
    expect(screen.getAllByText('18')).toHaveLength(1)
    rerender(lead(true))
    expect(screen.getAllByText('18')).toHaveLength(2)
  })
  it('no pitching on record: said over the seams, no figure of zeros', () => {
    show(<PitchingLead title="投球" team={line('全隊', 0, null, 0)} games={2} onPick={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: '投球' })).toBeInTheDocument()
    expect(screen.getByText(/沒有投球紀錄$/)).toHaveTextContent('這 2 場沒有投球紀錄')
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('投手', () => {
  const row = (i: number, outs: number, more: Partial<PitcherRow> = {}): PitcherRow => ({ name: `投手${i}`, outs, ip: `${Math.floor(outs / 3)}.${outs % 3}`, era: outs ? 2 : null, whip: outs ? 1 : null, r: i, ...more })
  const team = row(0, 100, { name: '全隊' })
  const base = { team, minOuts: 6, minIP: '2', inningsPerGame: 7, onPick: () => {} }
  const names = () => [...screen.getByRole('table', { name: '投手' }).querySelectorAll('tbody tr')].length
  it('eleven as they are; more, and the ten with the most innings until the reader asks', () => {
    show(<PitcherTable {...base} rows={Array.from({ length: 13 }, (_, i) => row(i + 1, 40 - i))} />)
    expect(names()).toBe(10)
    fireEvent.click(screen.getByRole('button', { name: '再看 3 位' }))
    expect(names()).toBe(13)
    fireEvent.click(screen.getByRole('button', { name: '收起' }))
    expect(names()).toBe(10)
    cleanup()
    show(<PitcherTable {...base} rows={Array.from({ length: 11 }, (_, i) => row(i + 1, 40 - i))} />)
    expect(names()).toBe(11)
  })
  it('nobody out: no bar, and dashes for the rates; no grey row, no word about grey', () => {
    const { container } = show(<PitcherTable {...base} rows={[row(1, 21), row(2, 0)]} />)
    expect(bars(container)).toBe(1)
    expect(screen.getByRole('button', { name: '投手2：0.0 局，防禦率 —，WHIP —，失 2 分' })).toBeInTheDocument()
    expect(screen.getByText('防禦率每 7 局。灰字：未滿 2 局')).toBeInTheDocument()
    cleanup()
    show(<PitcherTable {...base} rows={[row(1, 21)]} />)
    expect(screen.getByText('防禦率每 7 局')).toBeInTheDocument()
  })
  it('two seasons: a button each, gone when the page shows one', () => {
    const picked: string[][] = [], seasons = [{ label: '2025 年', from: '2025-01-01', to: '2025-12-31' }, { label: '2026 年', from: '2026-01-01', to: '2026-12-31' }]
    show(<PitcherTable {...base} rows={[row(1, 21)]} seasons={seasons} onSeason={(f, t) => picked.push([f, t])} />)
    fireEvent.click(screen.getByRole('button', { name: '2025 年' }))
    expect(picked).toEqual([['2025-01-01', '2025-12-31']])
    cleanup()
    show(<PitcherTable {...base} rows={[row(1, 21)]} seasons={[seasons[1]]} onSeason={() => {}} />)
    expect(screen.queryByRole('group', { name: '只看一季' })).toBeNull()
  })
})

describe('最近四場的用球數', () => {
  const games = [{ id: 'a', date: '2026-10-04', opponent: '資管' }, { id: 'b', date: '2026-10-10', opponent: '會計' }]
  const by = (...list: Array<[string, number, number?]>): RecentRow['by'] => new Map(list.map(([id, pitches, unknownPAs = 0]) => [id, { pitches, unknownPAs }]))
  const card = (rows: RecentRow[], more: Partial<Parameters<typeof RecentPitchesCard>[0]> = {}) => show(<RecentPitchesCard games={games} rows={rows} dailyMax={120} onGame={() => {}} onPick={() => {}} {...more} />)
  it('over a day\'s limit in red, and what red means; within it no word about red', () => {
    card([{ name: '甲', by: by(['a', 121], ['b', 30]) }])
    expect(screen.getByText('121').className).toContain('text-critical-text')
    expect(screen.getByText('30').className).not.toContain('text-critical-text')
    expect(screen.getByText('紅字：超過一天 120 球')).toBeInTheDocument()
    cleanup()
    card([{ name: '甲', by: by(['a', 120]) }])
    expect(screen.queryByText(/^紅字/)).toBeNull()
  })
  it('no pitch thrown has no bar; pitches missing read 沒記完, not a number too low', () => {
    const { container } = card([{ name: '甲', by: by(['a', 0]) }, { name: '乙', by: by(['b', 12, 2]) }])
    expect(bars(container)).toBe(0)
    expect(screen.getByRole('button', { name: '甲：10/04 對 資管 0 球' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '乙：10/10 對 會計 沒記完' })).toBeInTheDocument()
    expect(screen.queryByText('12')).toBeNull()
  })
  it('the title counts its games; nobody threw: no card', () => {
    card([{ name: '甲', by: by(['a', 20]) }], { games: games.slice(0, 1) })
    expect(screen.getByRole('heading', { name: '這場的用球數' })).toBeInTheDocument()
    cleanup()
    card([{ name: '甲', by: by(['a', 20]) }])
    expect(screen.getByRole('heading', { name: '最近兩場的用球數' })).toBeInTheDocument()
    cleanup()
    expect(card([]).container.innerHTML).toBe('')
  })
  it('a head opens its game, a row its pitcher', () => {
    const onGame = vi.fn(), onPick = vi.fn()
    card([{ name: '甲', by: by(['a', 20]) }], { onGame, onPick })
    fireEvent.click(screen.getByRole('button', { name: '會計 10/10' }))
    expect(onGame).toHaveBeenCalledWith('b')
    expect(onPick).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^甲：/ }))
    expect(onPick).toHaveBeenCalledWith('甲')
  })
})

describe('誰可以投', () => {
  const st = (name: string, date: string, pitches: number, more: Partial<RestStatus> = {}) => ({ name, days: [{ date, pitches, unknownPAs: 0 }], ...more }) as unknown as RestStatus
  const rows = () => [...screen.getByRole('table', { name: '誰可以投' }).querySelectorAll('tbody tr')].map((tr) => tr.children[0].textContent)
  const last = new Map<string, LastDay>([['己', { date: '2026-10-01', pitches: 20, unknownPAs: 0 }]])
  it('the last to have thrown at the top — by the day, then by the pitches —, the season\'s earlier arms after them, the rest by name', () => {
    show(<AvailabilityCard available={[st('甲', '2026-11-20', 10), st('乙', '2026-11-29', 5), st('丙', '2026-11-29', 30)]} resting={[]} idle={['戊', '己']} last={last} today="2026-12-01" />)
    expect(rows()).toEqual(['丙', '乙', '甲', '己'])
    expect(screen.getByText('也可以上場：戊')).toBeInTheDocument()
  })
  it('as many rows as the card beside it, five at the least; whoever must rest is always there', () => {
    const many = Array.from({ length: 9 }, (_, i) => st(`可${i}`, `2026-11-${String(20 - i).padStart(2, '0')}`, 20))
    show(<AvailabilityCard available={many} resting={[]} idle={[]} today="2026-12-01" room={3} />)
    expect(rows()).toHaveLength(5)
    expect(screen.getByText('也可以上場：可5、可6、可7、可8')).toBeInTheDocument()
    cleanup()
    const tired = Array.from({ length: 6 }, (_, i) => st(`休${i}`, '2026-11-30', 100, { earliest: '2026-12-05' }))
    show(<AvailabilityCard available={many} resting={tired} idle={[]} today="2026-12-01" room={3} />)
    expect(rows()).toEqual(['休0', '休1', '休2', '休3', '休4', '休5'])
    expect(screen.getAllByText('12/05（六）起可投')).toHaveLength(6)
  })
})

describe('每一場, 防禦率和 FIP', () => {
  const games = [{ id: 'a', date: '2025-10-04', opponent: '資管' }, { id: 'b', date: '2026-10-18', opponent: '會計' }]
  it('an outing not recorded to the end reads 沒記完; no pitch, no bar; two seasons say which year', () => {
    const outings = new Map([['甲', new Map([['a', { pitches: 12, partial: true, ip: '1.0', r: 0, k: 1, bb: 0 }], ['b', { pitches: 0, ip: '0.0', r: 0, k: 0, bb: 1 }]])]])
    const { container } = show(<PitchCountCard pitchers={['甲']} games={games} outings={outings} dailyMax={120} />)
    expect(screen.getByText('沒記完')).toBeInTheDocument()
    expect(screen.getByLabelText('2025-10-04 對 資管，12 球（沒記完）、1.0 局、失 0 分')).toBeInTheDocument()
    expect([...container.querySelectorAll<HTMLElement>('[data-bar]')].map((b) => parseFloat(b.style.height) > 0)).toEqual([true, false])
    for (const y of ['2025 年', '2026 年']) expect(screen.getByText(y)).toBeInTheDocument()
    expect(container.textContent).toContain('上限120 球')
    // one pitcher is no choice
    expect(screen.queryByRole('combobox')).toBeNull()
    cleanup()
    show(<PitchCountCard pitchers={['甲']} games={games.slice(1)} outings={outings} dailyMax={120} />)
    expect(screen.queryByText('2026 年')).toBeNull()
  })
  it('each pitcher\'s two numbers, and the staff\'s over the line', () => {
    const pick = vi.fn()
    show(<DumbbellCard title="防禦率和 FIP" rows={[{ name: '甲', a: 0.5, b: -0.11, n: '7.0 局' }]} team={1.4} aLabel="防禦率" bLabel="FIP" format={(v) => v.toFixed(2)} onPick={pick} />)
    fireEvent.click(screen.getByRole('button', { name: '甲：防禦率 0.50，FIP -0.11，7.0 局' }))
    expect(pick).toHaveBeenCalledWith('甲')
    expect(screen.getAllByRole('columnheader')[1]).toHaveTextContent('全隊 1.40')
  })
})

describe('what the shared pieces learned, off unless asked for', () => {
  it('the names\' column: three characters at the least, six at the most, a Latin letter about half of one', () => {
    expect([nameEms(['王大']), nameEms(['王小明']), nameEms(['五個字名字', '王小明']), nameEms(['七個字的長名字']), nameEms(['Lee']), nameEms([])]).toEqual([3.6, 3.6, 5.6, 6.6, 3.6, 3.6])
    expect(nameWidth(['五個字名字'], 26)).toBe('max(26cqw, 5.6em)')
    const { container } = render(<FigureTable label="表" rows={[1]} rowKey={String} columns={[{ key: 'a', width: 30, cell: () => 'x' }, { key: 'b', width: '5em', cell: () => 'y' }, { key: 'c', cell: () => 'z' }]} />)
    expect([...container.querySelectorAll('col')].map((c) => c.style.width)).toEqual(['30%', '5em', ''])
  })
  it('好壞球分佈: a long name has its room, and stays out of the bar', () => {
    const { container } = render(<StrikeRatioCard rows={[{ name: '五個字名字', strikes: 60, balls: 40 }]} />)
    expect((container.querySelector('li > div') as HTMLElement).style.getPropertyValue('--names')).toBe('5.6em')
    expect(screen.getByText('五個字名字').closest('.truncate')).not.toBeNull()
  })
  it('a card\'s corner button stays beside the title; without one the head is as it was', () => {
    const { container } = render(<Card title="題" corner={<button>角</button>} action={<button>動作</button>}>x</Card>)
    const head = container.querySelector('header')!
    expect(head.className).toContain('grid-cols-[minmax(0,1fr)_auto]')
    expect(within(head).getByRole('button', { name: '角' }).parentElement!.className).toContain('row-start-1')
    cleanup()
    const plain = render(<Card title="題" action={<button>動作</button>}>x</Card>).container.querySelector('header')!
    expect(plain.className).toMatch(/^flex flex-col sm:flex-row/)
  })
  it('領先者 with `whole`: a long name in a tie, and the tie\'s note, go on to a second line; elsewhere they end in 「…」 as before', () => {
    const leaders = [{ label: '勝投', value: '2', names: ['五個字名字', '甲'], to: '/players', note: '2 勝 0 敗・同率 2 人，比投球局數' }]
    const parts = () => { const link = screen.getByRole('link', { name: /五個字名字/ }); return [link.children[2].className, link.children[3].className] }
    show(<LeaderStrip leaders={leaders} whole />)
    expect(parts()[0]).toContain('flex-wrap')
    expect(parts()[1]).not.toContain('truncate')
    cleanup()
    show(<LeaderStrip leaders={leaders} />)
    expect(parts()[0]).not.toContain('flex-wrap')
    expect(parts()[1]).toContain('truncate')
  })
  it('對左打・對右打 in two lines keeps whole names in its CSV', () => {
    const pa = (oppBats: 'L' | 'R'): PitchingPA => ({ gameId: 'G1', inning: 1, outsBefore: 0, basesBefore: '無', oppOrder: 1, pitcher: '甲', pitches: ['IP'], result: '一安', code: 'L', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, oppBats })
    const rows = [pa('L'), pa('R')]
    useDataStore.setState({ base: { ...EMPTY_DATASET, roster: [{ name: '甲' }], games: [{ id: 'G1', date: '2026-10-04', opponent: '資管', tournament: '友誼賽', homeAway: '主' }], pitching: rows }, demo: false, filters: DEFAULT_FILTERS })
    show(<PlatoonCard side="pit" rows={rows} tight />)
    const heads = screen.getAllByRole('columnheader')
    expect(heads[1].querySelector('br')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'CSV' }))
    const columns = vi.mocked(downloadCsv).mock.calls[0][1] as unknown as Array<{ header: unknown }>
    expect(columns.map((c) => c.header)).toEqual(['投手', '對左打 BF', '對左打 被打擊率', '對左打 被上壘率', '對左打 被OPS', '對左打 K%', '對右打 BF', '對右打 被打擊率', '對右打 被上壘率', '對右打 被OPS', '對右打 K%', '被OPS 左−右'])
    cleanup()
    show(<PlatoonCard side="pit" rows={rows} />)
    expect(screen.getAllByRole('columnheader')[1].querySelector('br')).toBeNull()
  })
  describe('a row of games', () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1000)
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return { left: 0, right: Number(this.dataset.right ?? 300) } as DOMRect })
    })
    const box = (el: ReactElement) => render(el).container.querySelector<HTMLElement>('.overflow-x-auto')!
    it('opens on its right end, or on the last of the ones named', () => {
      expect(box(<ScrollX fromEnd><i data-outing data-right="500" /></ScrollX>).scrollLeft).toBe(1000)
      cleanup()
      // (the last outing ends at 500: 500 − 300 + 48 clear of the fade)
      expect(box(<ScrollX fromEnd newest="[data-outing]"><p><i data-outing data-right="200" /><i data-outing data-right="500" /><i data-right="900" /></p></ScrollX>).scrollLeft).toBe(248)
    })
  })
})
