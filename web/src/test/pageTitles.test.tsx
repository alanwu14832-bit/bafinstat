/**
 * Each page's own title, the open game in the address, and what a game reading is counted as (2026-12-22).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { NAV_ITEMS, pageName } from '../components/layout/nav'
import { SEED_DATASET, TEAM_NAME } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'
import { summarizeGame } from '../data/stats'
import { HOME_TITLE, SITE_NAME, titleOf } from '../lib/pageTitle'
import { openGameId } from '../lib/pageViews'
import { useDataStore } from '../store/data'

const last = [...SEED_DATASET.games].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!
const sum = summarizeGame(SEED_DATASET, last)
const LAST_TITLE = `${TEAM_NAME} ${sum.runsUs}:${sum.runsOpp} ${last.opponent}｜${SITE_NAME}`

let where = '', go: ReturnType<typeof useNavigate>
function Spy() { const l = useLocation(); go = useNavigate(); where = l.pathname + l.search; return null }
const open = (path: string | string[]) => render(<MemoryRouter initialEntries={Array.isArray(path) ? path : [path]}><Spy /><AppRoutes /></MemoryRouter>)
const sheet = () => screen.queryByRole('dialog', { name: '逐場成績' })

beforeEach(() => { useDataStore.setState({ base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS }) })
afterEach(() => { cleanup(); localStorage.clear() })

describe('the page title', () => {
  it('every menu page has its own name, the front page the site\'s', () => {
    const names = NAV_ITEMS.map((n) => pageName(n.to))
    expect(names[0]).toBe('')
    expect(new Set(names).size).toBe(names.length)
    expect(names.slice(1).every(Boolean)).toBe(true)
    expect(pageName('/pitching/rest')).toBe('投手休息表')
    expect(pageName('/guide/cheatsheet')).toBe('紀錄員小抄')
    expect(pageName('/recordbook')).toBe('紀錄簿')
    expect(pageName('/record')).toBe('紀錄比賽')
    expect(pageName('/nowhere')).toBe('找不到這一頁')
    expect(titleOf('')).toBe(HOME_TITLE)
  })

  it('follows the page, and names the game or the player it is about', async () => {
    open('/')
    await waitFor(() => expect(document.title).toBe(HOME_TITLE))
    act(() => { void go('/recordbook') })
    await waitFor(() => expect(document.title).toBe(titleOf('紀錄簿')))
    act(() => { void go(`/games/${last.id}`) })
    await waitFor(() => expect(document.title).toBe(LAST_TITLE), { timeout: 8000 })
    const who = SEED_DATASET.roster[0].name
    act(() => { void go(`/players?player=${encodeURIComponent(who)}`) })
    await waitFor(() => expect(document.title).toBe(titleOf(who)), { timeout: 8000 })
    act(() => { void go('/games?view=results') })
    await waitFor(() => expect(document.title).toBe(titleOf('比賽')), { timeout: 8000 })
  }, 30_000)
})

describe('a game opened over the 比賽 list', () => {
  it('is in the address, and back closes it and stays on the list', async () => {
    open(['/recordbook', '/games?view=results'])
    const card = await screen.findAllByRole('button', { name: new RegExp(last.opponent) }, { timeout: 8000 })
    fireEvent.click(card[0])
    await waitFor(() => expect(sheet()).toBeTruthy(), { timeout: 8000 })
    expect(new URLSearchParams(where.split('?')[1]).get('game')).toBeTruthy()
    await waitFor(() => expect(document.title).toContain(SITE_NAME))
    act(() => { void go(-1) })
    await waitFor(() => expect(sheet()).toBeNull(), { timeout: 8000 })
    expect(where.startsWith('/games')).toBe(true)
    expect(where).not.toContain('game=')
    expect(document.title).toBe(titleOf('比賽'))
  }, 30_000)

  it('its ✕ leaves no extra step behind: one more back leaves the page', async () => {
    open(['/recordbook', '/games?view=results'])
    act(() => undefined)
    fireEvent.click((await screen.findAllByRole('button', { name: new RegExp(last.opponent) }, { timeout: 8000 }))[0])
    await waitFor(() => expect(sheet()).toBeTruthy(), { timeout: 8000 })
    fireEvent.click(screen.getAllByRole('button', { name: '關閉' })[0])
    await waitFor(() => expect(where).not.toContain('game='))
    act(() => { void go(-1) })
    await waitFor(() => expect(where).toBe('/recordbook'))
  }, 30_000)

  it('a link to it closes onto the list', async () => {
    open(['/recordbook', `/games?game=${last.id}`])
    await waitFor(() => expect(sheet()).toBeTruthy(), { timeout: 8000 })
    fireEvent.click(screen.getAllByRole('button', { name: '關閉' })[0])
    await waitFor(() => expect(where.startsWith('/games')).toBe(true))
    expect(where).not.toContain('game=')
  }, 30_000)

  it('counts as a reading of the game\'s page', () => {
    expect(openGameId('/games', '?game=G1&view=results')).toBe('G1')
    expect(openGameId('/games/', '?game=G1')).toBe('G1')
    expect(openGameId('/games', '?view=results')).toBeNull()
    expect(openGameId('/players', '?game=G1')).toBeNull()
  })
})
