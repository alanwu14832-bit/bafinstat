/**
 * 2026-12-23, the speed check: 比賽, the most-read page, brought 修改資料, the 限動 desk and the chart library before it
 * showed a game; one chart's file that did not come took the whole page away; and every coming back to the site worked
 * every number out again from the same rows.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onDemand } from '../lib/onDemand'
import { EMPTY_DATASET, type Dataset } from '../data/types'

afterEach(() => { cleanup(); vi.useRealTimers(); vi.resetModules(); vi.doUnmock('../data/supabase'); localStorage.clear() })

describe('a part of a page with its own file', () => {
  const Real = ({ n }: { n: number }) => <p>圖 {n}</p>
  const page = (Part: ReturnType<typeof onDemand<{ n: number }>>, n = 1) => (
    <main><h1>比賽</h1><Part props={{ n }} wait={({ failed, again }) => (failed ? <button onClick={again}>再試一次</button> : <p>等一下</p>)} /></main>
  )

  it('waits in its place, then is drawn; the next one is drawn at once', async () => {
    const load = vi.fn(async () => Real)
    const Part = onDemand(load)
    expect(load).not.toHaveBeenCalled()
    render(page(Part))
    expect(screen.getByText('等一下')).toBeInTheDocument()
    await screen.findByText('圖 1')
    cleanup()
    render(page(Part, 2))
    expect(screen.getByText('圖 2')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('a download that fails leaves the page standing and can be tried again', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module')).mockResolvedValue(Real)
    render(page(onDemand(load)))
    fireEvent.click(await screen.findByRole('button', { name: '再試一次' }))
    expect(screen.getByRole('heading', { name: '比賽' })).toBeInTheDocument()
    await screen.findByText('圖 1')
  })

  it('one 再試一次 serves every place the part is waited for', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(Real)
    const Part = onDemand<{ n: number }>(load)
    render(<>{page(Part, 1)}{page(Part, 2)}</>)
    fireEvent.click((await screen.findAllByRole('button', { name: '再試一次' }))[0])
    await screen.findByText('圖 1'); await screen.findByText('圖 2')
    expect(screen.queryByRole('button', { name: '再試一次' })).toBeNull()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('fetched ahead between its first drawing and its effect, it does not stay waiting', async () => {
    let bring: (c: typeof Real) => void = () => {}
    const Part = onDemand<{ n: number }>(() => new Promise((ok) => { bring = ok as never }))
    const got = Part.ahead()
    render(page(Part))
    await act(async () => { bring(Real); await got })
    expect(screen.getByText('圖 1')).toBeInTheDocument()
  })
})

describe('what a page brings with it', () => {
  it('no page takes the chart library or the big tools from their own files (the recording page keeps the editor)', () => {
    const dir = resolve(__dirname, '../pages')
    const heavy = /^import (?!type)[^\n]*from '\.\.\/components\/(?:charts\/(?:BarChartCard|LineChartCard|AreaChartCard|RadarCard|DonutCard|WinProbChart)|ui\/(?:GameEditor|StoryDialog|PlayerPhotoDialog))'/gm
    const found = readdirSync(dir).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).flatMap((f) => (readFileSync(resolve(dir, f), 'utf8').match(heavy) ?? []).map((l) => `${f}: ${l}`))
    expect(found).toEqual(["Record.tsx: import { GameEditor } from '../components/ui/GameEditor'"])
  })
})

describe('the same rows read again', () => {
  const GAME = 'G20261213-01'
  const data = (runs: number): Dataset => ({
    ...EMPTY_DATASET, games: [{ id: GAME, date: '2026-12-13', tournament: '新生盃', opponent: '資機霸A', homeAway: '客', innings: 6 }],
    batting: [{ gameId: GAME, inning: 1, order: 1, batter: '王小明', pitches: ['IP'], result: '一安', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: runs, rbi: runs }],
  })
  let next = data(0)
  beforeEach(() => {
    localStorage.clear(); vi.resetModules()
    vi.doMock('../data/supabase', async (orig) => ({
      ...(await orig<typeof import('../data/supabase')>()), cloudConfigured: true,
      fetchCloudDataset: async () => ({ dataset: JSON.parse(JSON.stringify(next)), missing: [] }),
      listCloudDrafts: async () => [], listCloudDraftHeads: async () => [], currentUser: async () => null, onAuthChange: () => () => undefined, subscribeCloudChanges: () => () => undefined,
    }))
    vi.doMock('../data/albums', async (orig) => ({ ...(await orig<typeof import('../data/albums')>()), loadCloudAlbums: async () => [] }))
    vi.doMock('../data/registrations', async (orig) => ({ ...(await orig<typeof import('../data/registrations')>()), loadCloudRegistrations: async () => null }))
  })

  it('keep the data the pages were worked out from; a changed row, or a new day, does not', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T10:00:00+08:00') })
    next = data(0)
    const { useDataStore } = await import('../store/data')
    await waitFor(() => expect(useDataStore.getState().cloud.status).toBe('ready'))
    const first = useDataStore.getState().base, sync = useDataStore.getState().cloud.lastSync
    vi.setSystemTime(new Date('2026-12-13T10:05:00+08:00'))
    await useDataStore.getState().loadCloud()
    expect(useDataStore.getState().base).toBe(first)
    expect(useDataStore.getState().cloud.lastSync).not.toBe(sync)
    next = data(1)
    await useDataStore.getState().loadCloud()
    const second = useDataStore.getState().base
    expect(second.batting[0].run).toBe(1)
    // the same rows, read the next morning: 今天 has moved on
    vi.setSystemTime(new Date('2026-12-14T08:00:00+08:00'))
    await useDataStore.getState().loadCloud()
    expect(useDataStore.getState().base).not.toBe(second)
    expect(useDataStore.getState().base).toEqual(second)
  })

  it('a second visit draws once from the copy on the device', async () => {
    next = data(1)
    localStorage.setItem('bafin.dataset.v1', JSON.stringify({ base: data(1), importedAt: '2026-12-12T00:00:00.000Z' }))
    const { useDataStore } = await import('../store/data')
    const copy = useDataStore.getState().base
    await waitFor(() => expect(useDataStore.getState().cloud.status).toBe('ready'))
    expect(useDataStore.getState().base).toBe(copy)
  })
})

describe('限動 before its file is here', () => {
  it('is not asked for until it is opened; then a sheet waits, and the desk takes its place', async () => {
    vi.resetModules()
    const { StoryDialog } = await import('../components/ui/lazy')
    const { MemoryRouter } = await import('react-router-dom')
    const { useDataStore } = await import('../store/data')
    const { SEED_DATASET } = await import('../data/seed')
    useDataStore.setState({ base: SEED_DATASET, demo: false })
    const player = SEED_DATASET.batting[0].batter
    const desk = (open: boolean) => <MemoryRouter><StoryDialog open={open} onClose={() => {}} player={player} /></MemoryRouter>
    const { rerender } = render(desk(false))
    expect(document.body.textContent).toBe('')
    rerender(desk(true))
    expect(await screen.findByRole('dialog', { name: '分享限時動態' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('button').some((b) => /下載|分享/.test(b.textContent ?? ''))).toBe(true), { timeout: 8000 })
    expect(document.querySelector('[aria-label="載入中"]')).toBeNull()
  })

  it('closed again, the keyboard is back on the button that opened it, the first time too', async () => {
    vi.resetModules()
    let bring = () => {}
    const gate = new Promise<void>((ok) => { bring = ok })
    vi.doMock('../components/ui/StoryDialog', async (orig) => { await gate; return orig() })
    const { StoryDialog } = await import('../components/ui/lazy')
    const { MemoryRouter } = await import('react-router-dom')
    const { useDataStore } = await import('../store/data')
    const { SEED_DATASET } = await import('../data/seed')
    useDataStore.setState({ base: SEED_DATASET, demo: false })
    const player = SEED_DATASET.batting[0].batter
    function Page() {
      const [open, setOpen] = useState(false)
      return <MemoryRouter><button onClick={() => setOpen(true)}>限動</button><StoryDialog open={open} onClose={() => setOpen(false)} player={player} /></MemoryRouter>
    }
    render(<Page />)
    const button = screen.getByText('限動')
    button.focus(); fireEvent.click(button)
    expect(document.querySelector('[aria-label="載入中"]')).not.toBeNull()   // (its file is not here yet)
    await waitFor(() => expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true))
    await act(async () => { bring(); await gate })
    await waitFor(() => expect(screen.getAllByRole('button').some((b) => /下載圖片/.test(b.textContent ?? ''))).toBe(true), { timeout: 8000 })
    await waitFor(() => expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true))
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 4000 })
    expect(document.activeElement).toBe(button)
    vi.doUnmock('../components/ui/StoryDialog')
  })
})
