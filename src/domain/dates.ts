/**
 * Plain calendar dates as `YYYY-MM-DD` strings. No time zones: the maths works on year, month and
 * day numbers, never on `new Date('YYYY-MM-DD')`, which parses as UTC midnight.
 */
export type IsoDate = string

const pad = (n: number, width: number): string => String(n).padStart(width, '0')
const format = (y: number, m: number, d: number): IsoDate => `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`
const parts = (date: IsoDate): [number, number, number] => {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
const daysInMonth = (y: number, m: number): number => (m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31)

/** True for a real calendar date written `YYYY-MM-DD`. */
export function isValidDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const [y, m, d] = parts(text)
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

/** Years accepted in dates the user types or imports, so a typo like year 0226 cannot spawn thousands of repeat copies. */
export const MIN_YEAR = 1900
export const MAX_YEAR = 2100

/** A real calendar date (`isValidDate`) with a year from MIN_YEAR to MAX_YEAR. */
export function isUsableDate(text: string): boolean {
  if (!isValidDate(text)) return false
  const year = Number(text.slice(0, 4))
  return year >= MIN_YEAR && year <= MAX_YEAR
}

/** Negative, zero or positive, like a sort comparator. `YYYY-MM-DD` strings sort as text. */
export const compareDates = (a: IsoDate, b: IsoDate): number => (a < b ? -1 : a > b ? 1 : 0)

export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = parts(date)
  const utc = new Date(0)
  // setUTCFullYear, not Date.UTC: Date.UTC maps years 0-99 to 1900-1999.
  utc.setUTCFullYear(y, m - 1, d + days)
  return format(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate())
}

/** Same day of month `months` later, or the last day of that month when it is shorter. */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = parts(date)
  const index = y * 12 + (m - 1) + months
  const year = Math.floor(index / 12)
  const month = index - year * 12 + 1
  return format(year, month, Math.min(d, daysInMonth(year, month)))
}

/** The device's local date. */
export function today(now: Date = new Date()): IsoDate {
  return format(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export interface Repeat {
  every: 'week' | 'month'
  /** The first date of the series; it is the first date listed. */
  start: IsoDate
  /** Last possible date, inclusive. Absent means forever. */
  until?: IsoDate
}

/**
 * Every date of the series due up to `today` (and up to `until`), inclusive, oldest first.
 * With `after`, only dates later than it, so callers can find the new ones.
 * Monthly dates are always counted from `start`, so 31 Jan, 28/29 Feb, 31 Mar.
 */
export function repeatDates(repeat: Repeat, today: IsoDate, after?: IsoDate): IsoDate[] {
  if (!isValidDate(repeat.start)) return []
  const end = repeat.until !== undefined && repeat.until < today ? repeat.until : today
  const dates: IsoDate[] = []
  for (let k = 0; ; k++) {
    const date = repeat.every === 'week' ? addDays(repeat.start, 7 * k) : addMonths(repeat.start, k)
    if (date > end) return dates
    if (after === undefined || date > after) dates.push(date)
  }
}
