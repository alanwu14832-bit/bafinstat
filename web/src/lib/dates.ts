/**
 * Calendar dates as the site stores them ('yyyy-mm-dd'), in the device's own time zone.
 * Never build today's date with toISOString(): that is UTC, so a Taiwan morning before 08:00 becomes yesterday.
 * Day arithmetic goes through Date.UTC, so daylight-saving changes never shift a day.
 */
const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date 'yyyy-mm-dd' of `d` (default: now). */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
/** A calendar date as every page shows it to a reader: '2026/12/13（日）' (2026-12-22: 2026-12-13, 2026/12/13 and 2026/9/28
 *  stood on different pages). The stored date stays 'yyyy-mm-dd'; anything that is not a date comes back as it is. */
export function readerDate(iso: string): string {
  const day = new Date(utcOf(iso)).getUTCDay()
  return Number.isNaN(day) ? iso : `${slashDate(iso)}（${WEEK[day]}）`
}
/** The same without the weekday: '2026/12/13'. */
export const slashDate = (iso: string) => iso.slice(0, 10).replace(/-/g, '/')
/** 「9/28」: a day over a column or under a point, where there is no room for more and the year is plain; the one short date of the
 *  pages in the 2026-12-24 art direction. */
export const monthDay = (iso: string) => { const [, m, d] = iso.slice(0, 10).split('-').map(Number); return `${m}/${d}` }
/** 「09/28」: 紀錄比賽, 賽前近況, 投手休息表. */
export const md = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}`

/** Local clock time 'HH:MM' of a Date or an ISO timestamp. */
export function hhmm(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`
}

const utcOf = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) }
const isoOfUtc = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` }

/** 'yyyy-mm-dd' plus n days (n may be negative). */
export function addDays(iso: string, n: number): string {
  return isoOfUtc(utcOf(iso) + n * 86400000)
}

/** Whole days from a to b ('2026-10-07' → '2026-10-12' = 5). */
export function daysBetween(a: string, b: string): number {
  return Math.round((utcOf(b) - utcOf(a)) / 86400000)
}

/** 「12/1」 is read as the nearest one: a day more than half a year away needs its year said. */
export const needsYear = (iso: string, today: string = localDate()): boolean => Math.abs(daysBetween(today, iso)) > 182

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
/** 星期: '一' … '日'. */
export function weekday(iso: string): string {
  return WEEKDAYS[new Date(utcOf(iso)).getUTCDay()]
}

/** '10/12（一）' */
export function mdw(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${m}/${d}（${weekday(iso)}）`
}

/**
 * The `dates=` value of a Google Calendar "add event" link. No time: the whole day (Google's end date is the day after).
 * With a start time ('HH:MM'): from then for `hours` (3 by default), into the next day when that runs past midnight.
 * Day arithmetic is real calendar arithmetic (month ends, year ends, leap days).
 */
export function calendarRange(date: string, time?: string, hours = 3): string {
  const day = date.slice(0, 10)
  const compact = (iso: string) => iso.replace(/-/g, '')
  const m = /^(\d{1,2}):?(\d{2})/.exec((time ?? '').trim())
  const h = m ? Number(m[1]) : NaN, min = m ? Number(m[2]) : NaN
  if (!m || h > 23 || min > 59) return `${compact(day)}/${compact(addDays(day, 1))}`
  const end = h * 60 + min + hours * 60
  const endDay = addDays(day, Math.floor(end / 1440)), endClock = end % 1440
  return `${compact(day)}T${pad(h)}${pad(min)}00/${compact(endDay)}T${pad(Math.floor(endClock / 60))}${pad(endClock % 60)}00`
}
