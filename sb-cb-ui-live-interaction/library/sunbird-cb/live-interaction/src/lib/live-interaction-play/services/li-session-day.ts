import { liToMillis } from './li-clock'

const DATE_ONLY = /^(\d{4})-(\d{1,2})-(\d{1,2})$/

function pad(value: number): string {
  return value < 10 ? `0${value}` : `${value}`
}

/** a local date as 'YYYY-MM-DD' */
export function liDayKey(time: number | Date): string {
  const date = time instanceof Date ? time : new Date(time)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * The session's day as a local Date at midnight: 'YYYY-MM-DD' is read as that calendar day where the coordinator is
 * (not as UTC midnight, which shows the day before west of Greenwich); any other date-time is taken as is. null when
 * missing or not a date.
 */
export function liSessionDay(value: string | number | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null
  }
  const match = typeof value === 'string' ? DATE_ONLY.exec(value.trim()) : null
  if (match) {
    const day = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return isNaN(day.getTime()) ? null : day
  }
  const millis = liToMillis(value)
  if (millis === null) {
    return null
  }
  const date = new Date(millis)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** true when now falls on the session's day (the date only, never the time); true when there is no session date */
export function liIsSessionDay(sessionDate: string | number | null | undefined, now: number): boolean {
  const day = liSessionDay(sessionDate)
  return day === null || liDayKey(day) === liDayKey(now)
}
