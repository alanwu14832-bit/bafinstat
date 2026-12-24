/**
 * A Taiwan morning before 08:00 (2026-11-29 06:30, which is still 2026-11-28 in UTC): the site's "today" is the device's
 * own day. New 賽程 opens on 11/29, 11/29 reads 今天 and 11/30 明天, and 下一場 (即時比分, 總覽, the 比賽 page's tab) is
 * not yesterday's game that nobody recorded. Plus the Google 日曆 link of a game: next day for an all-day event, a real
 * end time for one that crosses midnight (month ends, year ends, leap days); only the link is checked, nothing is created.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ScheduleSection, daysToNextGame } from '../pages/Schedule'
import { calendarUrl } from '../data/schedule'
import { LivePage } from '../pages/Live'
import { OverviewPage } from '../pages/Overview'
import { writeDraft } from '../record/draft'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { EMPTY_DATASET, type Dataset, type Game } from '../data/types'
import { calendarRange, localDate } from '../lib/dates'

const oldTZ = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'Asia/Taipei'
  // 2026-11-29 06:30 in Taipei = 2026-11-28 22:30 UTC
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-28T22:30:00Z'))
})
afterAll(() => { vi.useRealTimers(); if (oldTZ === undefined) delete process.env.TZ; else process.env.TZ = oldTZ })
afterEach(() => { cleanup(); writeDraft(null); try { localStorage.clear() } catch { /* none */ } })

const sched = (date: string, opponent: string, extra: Partial<Game> = {}): Game => ({ id: `G${date.replace(/-/g, '')}-01`, date, tournament: '系際盃', opponent, homeAway: '主', innings: 7, status: 'scheduled', ...extra })
// yesterday's game was never recorded; today's and tomorrow's are still to come
const YESTERDAY = sched('2026-11-28', '昨日未記'), TODAY = sched('2026-11-29', '今天對手', { time: '14:00' }), TOMORROW = sched('2026-11-30', '明天對手')
const withGames = (games: Game[]): Dataset => ({ ...EMPTY_DATASET, games })

describe('the test itself runs on a Taiwan morning', () => {
  it('is 11/29 here and 11/28 in UTC (so toISOString().slice(0, 10) would be a day behind)', () => {
    expect(new Date().toISOString().slice(0, 10)).toBe('2026-11-28')
    expect(localDate()).toBe('2026-11-29')
  })
})

describe('賽程 on a Taiwan morning', () => {
  it('新增賽程 opens on today (11/29), not yesterday', () => {
    useDataStore.setState({ base: withGames([]) })
    render(<MemoryRouter><ScheduleSection /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '新增賽程' }))
    const date = screen.getByDisplayValue('2026-11-29')
    expect(date).toBeInTheDocument()
    expect(screen.queryByDisplayValue('2026-11-28')).toBeNull()
  })

  it('11/29 reads 今天 and 11/30 明天; yesterday\'s unrecorded game is in 日期已過 and not in 接下來', () => {
    useDataStore.setState({ base: withGames([YESTERDAY, TODAY, TOMORROW]) })
    render(<MemoryRouter><ScheduleSection /></MemoryRouter>)
    const upcoming = screen.getByText('接下來', { selector: 'h2' }).closest('section')!
    const rowOf = (name: string) => within(upcoming).getByText(`vs ${name}`).closest('li')!
    expect(within(rowOf('今天對手')).getByText('今天')).toBeInTheDocument()
    expect(within(rowOf('明天對手')).getByText('明天')).toBeInTheDocument()
    expect(within(upcoming).queryByText('vs 昨日未記')).toBeNull()
    const missed = screen.getByText('日期已過、還沒紀錄', { selector: 'h2' }).closest('section')!
    expect(within(missed).getByText('vs 昨日未記')).toBeInTheDocument()
  })

  it('the 比賽 page\'s tab sees the next game as today (0 days), not as 1 day away', () => {
    expect(daysToNextGame([TODAY, TOMORROW])).toBe(0)
    expect(daysToNextGame([YESTERDAY, TOMORROW])).toBe(1)
    expect(daysToNextGame([YESTERDAY])).toBeNull()
  })
})

describe('下一場 on a Taiwan morning', () => {
  it('即時比分 between games names the next game after today\'s start, not yesterday\'s unrecorded one', async () => {
    useDataStore.setState({ base: withGames([YESTERDAY, TOMORROW]) })
    writeDraft(null)
    render(<MemoryRouter><LivePage /></MemoryRouter>)
    const box = (await screen.findByText('vs 明天對手')).closest('section')!
    expect(within(box).getByText('11/30（一）')).toBeInTheDocument()
    expect(screen.queryByText('vs 昨日未記')).toBeNull()
  })

  it('總覽 names the same next game', () => {
    useDataStore.setState({ base: { ...SEED_DATASET, games: [...SEED_DATASET.games, YESTERDAY, TOMORROW] }, demo: false })
    useDataStore.getState().resetFilters()
    render(<MemoryRouter><OverviewPage /></MemoryRouter>)
    const hero = screen.getByRole('region', { name: '球季概況' })
    // (2026-12-24: an empty place at the end of the opening's 整季計分牌, it was a pill)
    expect(within(hero).getByRole('link', { name: /^下一場 11\/30（一）對明天對手/ })).toBeInTheDocument()
    expect(hero.textContent).not.toContain('昨日未記')
  })
})

describe('Google 日曆 link', () => {
  const dates = (g: Game) => new URL(calendarUrl(g)).searchParams.get('dates')
  const day = (date: string, time?: string) => sched(date, '對手', { time })

  it('an all-day game ends the next day (the end date is exclusive), over month ends, year ends and leap days', () => {
    expect(dates(day('2026-11-28'))).toBe('20261128/20261129')
    expect(dates(day('2026-11-30'))).toBe('20261130/20261201')      // was 20261131
    expect(dates(day('2026-12-31'))).toBe('20261231/20270101')      // was 20261232
    expect(dates(day('2028-02-28'))).toBe('20280228/20280229')      // leap year
    expect(dates(day('2028-02-29'))).toBe('20280229/20280301')
    expect(dates(day('2027-02-28'))).toBe('20270228/20270301')      // not a leap year
    expect(dates(day('2026-01-31'))).toBe('20260131/20260201')
  })

  it('a game with a start time lasts 3 hours, and into the next day when that passes midnight', () => {
    expect(dates(day('2026-11-28', '13:07'))).toBe('20261128T130700/20261128T160700')
    expect(dates(day('2026-11-28', '09:00'))).toBe('20261128T090000/20261128T120000')
    expect(dates(day('2026-11-28', '20:59'))).toBe('20261128T205900/20261128T235900')
    expect(dates(day('2026-11-28', '21:00'))).toBe('20261128T210000/20261129T000000')
    expect(dates(day('2026-11-28', '23:30'))).toBe('20261128T233000/20261129T023000')   // was 233000/233000: no length
    expect(dates(day('2026-11-30', '22:15'))).toBe('20261130T221500/20261201T011500')
    expect(dates(day('2026-12-31', '23:30'))).toBe('20261231T233000/20270101T023000')
    expect(dates(day('2028-02-28', '23:00'))).toBe('20280228T230000/20280229T020000')
    expect(dates(day('2028-02-29', '23:00'))).toBe('20280229T230000/20280301T020000')
    expect(dates(day('2027-02-28', '23:00'))).toBe('20270228T230000/20270301T020000')
  })

  it('the rest of the link is as before: title, place, note', () => {
    const u = new URL(calendarUrl(sched('2026-11-28', '對手', { venue: '台大棒球場', note: '帶水', time: '13:00' })))
    expect(u.origin + u.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(u.searchParams.get('action')).toBe('TEMPLATE')
    expect(u.searchParams.get('text')).toContain('vs 對手（系際盃）')
    expect(u.searchParams.get('location')).toBe('台大棒球場')
    expect(u.searchParams.get('details')).toBe('帶水')
  })

  it('calendarRange: a time that is not a time is an all-day event; the length can be set', () => {
    expect(calendarRange('2026-11-28', '')).toBe('20261128/20261129')
    expect(calendarRange('2026-11-28', undefined)).toBe('20261128/20261129')
    expect(calendarRange('2026-11-28', '25:00')).toBe('20261128/20261129')
    expect(calendarRange('2026-11-28', 'later')).toBe('20261128/20261129')
    expect(calendarRange('2026-11-28', '13:00', 2)).toBe('20261128T130000/20261128T150000')
    expect(calendarRange('2026-11-28', '13:07:30')).toBe('20261128T130700/20261128T160700')
  })
})
