import { Injectable } from '@angular/core'
import { LiPlayLabels } from '../tokens/li-play.tokens'

/** epoch ms from a number or an ISO date-time; null when there is none */
export function liToMillis(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
    return null
  }
  if (typeof value === 'number') {
    return isFinite(value) ? value : null
  }
  const numeric = Number(value)
  if (isFinite(numeric)) {
    return numeric
  }
  const parsed = Date.parse(value)
  return isNaN(parsed) ? null : parsed
}

const MINUTE = 60000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * The server clock (runtime spec §6.4): offset = ts − Date.now() on every frame, so countdowns and "1 min ago"
 * follow the server's time and not the device's.
 */
@Injectable()
export class LiClock {
  offsetMs = 0

  /** from a frame's ts */
  update(ts: number | string | null | undefined): void {
    const serverTime = liToMillis(ts)
    if (serverTime !== null) {
      this.offsetMs = serverTime - Date.now()
    }
  }

  /** the server's time now */
  now(): number {
    return Date.now() + this.offsetMs
  }

  /** ms left until endsAt, never below 0; null when there is no limit */
  remaining(endsAt: number | string | null | undefined, now = this.now()): number | null {
    const end = liToMillis(endsAt)
    return end === null ? null : Math.max(0, end - now)
  }

  /** "just now", "3 min ago", "2 hr ago", "1 d ago"; '' without a time */
  relative(time: number | string | null | undefined,
           labels: Pick<LiPlayLabels, 'justNow' | 'minutesAgo' | 'hoursAgo' | 'daysAgo'>,
           now = this.now()): string {
    const at = liToMillis(time)
    if (at === null) {
      return ''
    }
    const elapsed = now - at
    if (elapsed < MINUTE) {
      return labels.justNow
    }
    if (elapsed < HOUR) {
      return labels.minutesAgo.replace('{n}', String(Math.floor(elapsed / MINUTE)))
    }
    if (elapsed < DAY) {
      return labels.hoursAgo.replace('{n}', String(Math.floor(elapsed / HOUR)))
    }
    return labels.daysAgo.replace('{n}', String(Math.floor(elapsed / DAY)))
  }
}
