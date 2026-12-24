import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { albumGroups, OTHER_ALBUMS, type AlbumLink } from '../data/albums'
import type { Game } from '../data/types'

const game = (id: string, date: string, tournament: string): Game => ({ id, date, tournament, opponent: `對手${id}`, homeAway: '主' } as unknown as Game)
const games = [game('a', '2026-10-01', '大專盃'), game('b', '2026-10-20', '大專盃'), game('c', '2026-11-03', '新生盃'), game('d', '2025-05-01', '大專盃')]
const link = (id: string, over: Partial<AlbumLink>): AlbumLink => ({ id, url: `https://drive.google.com/${id}`, updatedAt: '2026-12-01T00:00:00Z', ...over })
const albums = [
  link('1', { gameId: 'a' }), link('2', { gameId: 'b' }), link('3', { gameId: 'b', title: '比賽影片', url: 'https://youtu.be/x' }),
  link('4', { gameId: 'c' }), link('5', { title: '春訓', date: '2026-02-10' }), link('6', { gameId: 'd' }),
]

describe('相簿 by 盃賽 (2026-12-05)', () => {
  it('groups by 盃賽 within each year, newest first; other albums are 其他活動', () => {
    const g = albumGroups(albums, games, [game('e', '2026-10-25', '大專盃')])
    expect(g.map((x) => `${x.year} ${x.name}`)).toEqual(['2026 新生盃', '2026 大專盃', '2026 其他活動', '2025 大專盃'])
    const cup = g[1]
    expect(cup.albums.map((a) => a.id)).toEqual(['2', '3', '1'])
    expect(cup.missing.map((x) => x.id)).toEqual(['e'])
    expect([cup.first, cup.latest]).toEqual(['2026-10-01', '2026-10-25'])
    expect(g[2].name).toBe(OTHER_ALBUMS)
  })
})

const { useDataStore } = await import('../store/data')
const { PhotosPage } = await import('../pages/Photos')

describe('相簿 page: collapsible 盃賽 groups', () => {
  beforeEach(() => {
    localStorage.clear()
    useDataStore.setState({ albums, base: { ...useDataStore.getState().base, games } })
  })

  it('opens the newest group, folds the rest, and remembers what this device opened', () => {
    render(<MemoryRouter><PhotosPage /></MemoryRouter>)
    const head = (name: RegExp) => screen.getByRole('button', { name })
    expect(head(/^新生盃/)).toHaveAttribute('aria-expanded', 'true')
    expect(head(/^大專盃.*2 本相簿/)).toHaveAttribute('aria-expanded', 'false')
    // (支, as people say it here, since the page was laid out again on 2026-12-24)
    expect(within(head(/^大專盃.*2 本相簿/)).getByText('1 支影片')).toBeInTheDocument()
    expect(screen.queryByText('對手b')).toBeNull()
    fireEvent.click(head(/^大專盃.*2 本相簿/))
    expect(head(/^大專盃.*2 本相簿/)).toHaveAttribute('aria-expanded', 'true')
    expect(JSON.parse(localStorage.getItem('bafin.photos.open.v1')!)).toEqual({ '2026|g|大專盃': true })
    fireEvent.click(screen.getByRole('button', { name: '全部展開' }))
    expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: '全部收合' }))
    expect(head(/^新生盃/)).toHaveAttribute('aria-expanded', 'false')
  })
})
