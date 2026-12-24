/**
 * 2026-12-24, the user: 「A 和 B 一起做」 — the art direction's shared rules: nine type sizes held by the build, the pages that wear
 * them, and the pieces the new pages are made of.
 */
import { readFileSync } from 'node:fs'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { NINE, nineOf, nineSizes } from '../../scripts/nine-sizes'
import { wearsNine } from '../components/layout/nine'
import { accentCss, resolveTeam } from '../config/teamDefaults'
import { AverageLead, oppSlg } from '../components/ui/AverageLead'
import { FigureTable, NameCell, RefBar } from '../components/ui/FigureTable'
import { PaPartsCard } from '../components/charts/PaPartsCard'
import { FlightCard } from '../components/charts/FlightCard'
import { DEPTHS, DEPTHS_THEIRS, FieldSlices, depthOf, inkAt } from '../components/charts/FieldSlices'
import { DayFigure, LeadButton } from '../components/ui/Lead'
import { RankGrid } from '../components/charts/RankGrid'
import { flightCounts, type BattingLine, type PitchingLine } from '../data/stats'
import { FIELD_ZONES, type FieldZone } from '../data/pregame'
import type { ReachSummary } from '../data/reach'

afterEach(() => cleanup())

describe('nine type sizes', () => {
  it('every size goes to the nearest of the nine, nothing under 12, and drawn-on figures are left alone', () => {
    expect([9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 22, 24, 30, 34, 46, 50, 64, 74, 88, 112, 136].map(nineOf)).toEqual([12, 12, 12, 14, 14, 14, 14, 17, 17, 20, 20, 28, 28, 40, 40, 60, 60, 88, 88, 136, 136])
    expect(nineOf(180)).toBeNull()
    for (const n of NINE.slice(1)) expect(nineOf(n)).toBe(n)
  })
  it('the build step rewrites px sizes and leaves the rest', () => {
    const step = nineSizes().Declaration['font-size']
    const run = (value: string) => { const d = { value }; step(d); return d.value }
    expect(run('13px')).toBe('var(--nine-14, 13px)')
    expect(run('10.5px')).toBe('var(--nine-12, 10.5px)')
    expect(run('var(--text-sm)')).toBe('var(--text-sm)')
    expect(run('1.25rem')).toBe('1.25rem')
    expect(run('200px')).toBe('200px')
  })
  it('the pages of the art direction, and the tools that keep their own sizes', () => {
    for (const p of ['/', '/live', '/batting', '/pitching', '/fielding', '/games', '/games/G1', '/players', '/pregame', '/recordbook', '/photos']) expect(wearsNine(p)).toBe(true)
    for (const p of ['/record', '/lineup', '/pitching/rest', '/accounts', '/import', '/guide']) expect(wearsNine(p)).toBe(false)
  })
})

describe('打擊\'s opening', () => {
  const us = { avg: 0.348, obp: 0.483, slg: 0.506, ops: 0.989 } as unknown as BattingLine
  const them = { ab: 100, h: 20, h2: 4, h3: 1, hr: 2, oppAvg: 0.2, oppObp: 0.3 } as unknown as PitchingLine
  it('their slugging comes from the bases our pitchers gave up', () => {
    expect(oppSlg(them)).toBeCloseTo((20 + 4 + 2 + 6) / 100, 6)
    expect(oppSlg({ ...them, ab: 0 } as PitchingLine)).toBeNull()
  })
  it('both sides, and our figures lead to the table in that order', () => {
    render(<MemoryRouter><AverageLead title="打擊" us={us} them={them} /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: '打擊' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '我隊打擊率 .348' })).toHaveAttribute('href', '/?view=basic&sort=avg#stats')
    expect(screen.getByText('.200')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '長打率：我隊 .506，對手 .320' })).toHaveAttribute('href', '/?view=basic&sort=slg#stats')
    expect(screen.getByRole('link', { name: 'OPS：我隊 .989，對手 .620' })).toBeInTheDocument()
  })
})

describe('the pieces', () => {
  const reach = { pa: 40, hits: 10, walks: 6, roe: 0, times: 16, byBatter: [] } as unknown as ReachSummary
  it('N 個打席: the parts add up to every plate appearance, and an empty part is left out', () => {
    const { container } = render(<PaPartsCard data={reach} />)
    expect(screen.getByRole('img', { name: '安打 10、保送、觸身 6、出局、野選 24' })).toBeInTheDocument()
    expect([...container.querySelectorAll('[data-part]')].map((x) => x.getAttribute('data-part'))).toEqual(['hits', 'walks', 'outs'])
  })
  it('擊球型態: hits over balls for each kind; nothing recorded says so', () => {
    const { rerender } = render(<FlightCard rows={[{ key: 'LD', label: '平飛', balls: 18, hits: 16 }]} extra={[{ label: '盜壘', n: 64 }]} />)
    expect(screen.getByRole('listitem', { name: '平飛：16 安打／18 球' })).toBeInTheDocument()
    expect(screen.getByText('盜壘').parentElement).toHaveTextContent('64')
    rerender(<FlightCard rows={[{ key: 'LD', label: '平飛', balls: 0, hits: 0 }]} />)
    expect(screen.getByText('還沒有記到擊球軌跡')).toBeInTheDocument()
  })
  it('flightCounts leaves out what has no path written down', () => {
    const f = flightCounts([])
    expect(Object.values(f).every((v) => typeof v !== 'object' || v === null || Object.values(v).every((n) => n === 0))).toBe(true)
  })
  it('a slice of the field: hits over balls, painted by its hits; the balls alone without them; a share as whole percent', () => {
    const none = Object.fromEntries(FIELD_ZONES.map((z) => [z, 0])) as Record<FieldZone, number>
    const zones = { ...none, LF: 20, CF: 15, P: 1 }, hits = { ...none, LF: 16, CF: 9 }
    const { container, rerender } = render(<FieldSlices label="落點" zones={zones} hits={hits} />)
    expect(screen.getByRole('img', { name: '落點：左外野 16/20、中外野 9/15、投捕 0/1' })).toBeInTheDocument()
    const fill = (z: string) => container.querySelector(`[data-zone="${z}"]`)!.getAttribute('fill')
    expect(fill('LF')).toContain('var(--ours) 100%')
    expect(fill('P')).toContain('var(--ours) 14%') // a ball there, no hit
    expect(fill('RF')).toBe('var(--surface-2)') // nothing there
    rerender(<FieldSlices label="落點" zones={zones} hits={hits} pct />)
    expect(screen.getByRole('img', { name: '落點：左外野 56%、中外野 42%、投捕 3%' })).toBeInTheDocument()
  })
  it('the figures on a slice read at every step of the paint, in this team\'s colour, light and dark (4.5:1)', () => {
    expect([0, 1, 2.5, 5, 7.5, 10].map((n) => depthOf(n, 10))).toEqual([0, ...DEPTHS])
    const css = readFileSync('src/styles/tokens.css', 'utf8'), team = accentCss(resolveTeam({}))
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
    const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    // the page's own colours stand in tokens.css, the team's (another one in the dark theme) in the style written into the page
    for (const [theme, page, ours] of [['light', ':root {', 'html:root{'], ['dark', ':root[data-theme="dark"] {', 'html:root[data-theme="dark"]{']]) {
      const from = [team.slice(team.indexOf(ours)), css.slice(css.indexOf(page))]
      const value = (name: string): string => { const v = from.map((t) => t.match(new RegExp(`${name}:\\s*([^;}]+)`))).find(Boolean)![1].trim(); return v.startsWith('var(') ? value(v.slice(4, -1)) : v }
      const paint = rgb(value('--ours')), surface = rgb(value('--surface'))
      for (const depth of DEPTHS) {
        const on = paint.map((v, i) => Math.round(v * depth + surface[i] * (1 - depth)))
        expect(ratio(on, rgb(value(inkAt(depth).slice(4, -1)))), `${theme} ${depth}`).toBeGreaterThanOrEqual(4.5)
      }
      // the opponents' field: greys toward the page's ink
      const ink = rgb(value('--ink'))
      for (const depth of DEPTHS_THEIRS) {
        const on = ink.map((v, i) => Math.round(v * depth + surface[i] * (1 - depth)))
        expect(ratio(on, rgb(value(inkAt(depth, 'theirs').slice(4, -1)))), `theirs ${theme} ${depth}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
  it('the opponents\' balls are grey, never our colour', () => {
    const none = Object.fromEntries(FIELD_ZONES.map((z) => [z, 0])) as Record<FieldZone, number>
    const { container } = render(<FieldSlices label="對方落點" tone="theirs" zones={{ ...none, LF: 4, CF: 1 }} />)
    const fill = (z: string) => container.querySelector(`[data-zone="${z}"]`)!.getAttribute('fill')
    expect(fill('LF')).toBe('color-mix(in srgb, var(--ink) 82%, var(--surface))')
    expect(fill('CF')).toBe('color-mix(in srgb, var(--ink) 26%, var(--surface))')
    expect(fill('RF')).toBe('var(--surface-2)')
  })
  it('a day as the page\'s figure: the short date, the weekday, the time', () => {
    const { container } = render(<DayFigure date="2026-12-25" time="14:30" />)
    const t = container.querySelector('time')!
    expect(t).toHaveAttribute('dateTime', '2026-12-25T14:30')
    expect(t).toHaveTextContent('12/25星期五14:30')
  })
  it('a button on the dark ground: a page of the site, a page outside it, or something to do', () => {
    render(<MemoryRouter><LeadButton to="/games">比賽</LeadButton><LeadButton href="https://example.com/a">相簿</LeadButton><LeadButton onClick={() => {}}>列印</LeadButton></MemoryRouter>)
    expect(screen.getByRole('link', { name: '比賽' })).toHaveAttribute('href', '/games')
    expect(screen.getByRole('link', { name: '相簿' })).toHaveAttribute('rel', 'noreferrer')
    expect(screen.getByRole('button', { name: '列印' })).toBeInTheDocument()
  })
  it('a bar is in our colour from the team\'s line up, pale below it; for a number where less is better, the other way', () => {
    const fill = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-bar]')?.style.background
    const { container, rerender } = render(<RefBar value={0.4} max={1} line={0.3} />)
    expect(fill(container)).toContain('--ours)')
    rerender(<RefBar value={0.2} max={1} line={0.3} />)
    expect(fill(container)).toContain('--ours-pale)')
    rerender(<RefBar value={0.2} max={1} line={0.3} low />)
    expect(fill(container)).toContain('--ours)')
  })
  it('FigureTable: heads, rows that open, a name in its cell', () => {
    const picked: string[] = []
    render(<FigureTable label="表" rows={[{ name: '甲', pa: 12 }]} rowKey={(r) => r.name} columns={[{ key: 'name', width: 3, head: '球員', cell: (r) => <NameCell name={r.name} /> }, { key: 'pa', width: 1, head: '打席', align: 'right', cell: (r) => r.pa }]} onRow={(r) => picked.push(r.name)} rowLabel={(r) => `${r.name}：${r.pa} 打席`} />)
    screen.getByRole('button', { name: '甲：12 打席' }).click()
    expect(picked).toEqual(['甲'])
  })
  it('六項排行 is one card; a number nobody has is left out', () => {
    render(<MemoryRouter><RankGrid title="六項排行" metrics={[{ key: 'a', title: '打擊率', avg: 0.3, max: 0.5, format: (v) => v.toFixed(3), rows: [{ name: '甲', value: 0.4 }] }, { key: 'b', title: '強擊率', avg: null, max: 1, format: String, rows: [] }]} /></MemoryRouter>)
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1)
    expect(within(screen.getByRole('region', { name: '打擊率' })).getByText('全隊')).toBeInTheDocument()
    expect(screen.queryByText('強擊率')).toBeNull()
  })
})
