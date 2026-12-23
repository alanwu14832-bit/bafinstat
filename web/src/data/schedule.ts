/** Helpers shared by every page that lets someone pick a scheduled game (先發陣容, 紀錄比賽, 賽程). */
import type { Game } from './types'
import { TEAM_NAME } from './seed'
import { calendarRange, daysBetween, localDate } from '../lib/dates'

/** Games still on the schedule (not recorded, not cancelled), soonest first. */
export function scheduledGames(games: Game[]): Game[] {
  return games.filter((g) => g.status === 'scheduled').sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
}

/** One line naming a game in a picker: 2026-10-03 13:00 vs 台大（大專盃）. */
export const gameLabel = (g: Pick<Game, 'date' | 'time' | 'opponent' | 'tournament'>) => `${g.date}${g.time ? ` ${g.time}` : ''} vs ${g.opponent}（${g.tournament}）`

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']
export const dayOf = (iso: string) => { const d = new Date(`${iso}T00:00:00`); return Number.isNaN(d.getTime()) ? '' : WEEKDAY[d.getDay()] }
/** (from the device's own day) */
export const daysUntil = (iso: string) => daysBetween(localDate(), iso)
export const whenLabel = (iso: string) => { const n = daysUntil(iso); return n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : n > 0 ? `${n} 天後` : `${-n} 天前` }

/** Google Calendar "add event" link: no file download, works on every phone. */
export function calendarUrl(g: Game): string {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `${TEAM_NAME} vs ${g.opponent}${g.tournament ? `（${g.tournament}）` : ''}`, dates: calendarRange(g.date, g.time), location: g.venue ?? '', details: g.note ?? '' })
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}
