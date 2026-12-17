import { LI_PLAY_DEFAULT_LABELS } from '../tokens/li-play.tokens'
import { LiClock, liToMillis } from './li-clock'

describe('liToMillis', () => {
  it('reads numbers, numeric strings and ISO date-times', () => {
    expect(liToMillis(1234)).toBe(1234)
    expect(liToMillis('1234')).toBe(1234)
    expect(liToMillis('2026-12-01T00:00:00Z')).toBe(Date.UTC(2026, 11, 1))
  })

  it('is null without a usable time', () => {
    expect(liToMillis(null)).toBeNull()
    expect(liToMillis(undefined)).toBeNull()
    expect(liToMillis('')).toBeNull()
    expect(liToMillis('  ')).toBeNull()
    expect(liToMillis('soon')).toBeNull()
    expect(liToMillis(NaN)).toBeNull()
  })
})

describe('LiClock', () => {
  let clock: LiClock

  beforeEach(() => {
    clock = new LiClock()
  })

  it('keeps the offset from the server ts', () => {
    const serverAhead = Date.now() + 5000
    clock.update(serverAhead)
    expect(clock.offsetMs).toBeGreaterThan(4900)
    expect(clock.offsetMs).toBeLessThanOrEqual(5000)
    expect(Math.abs(clock.now() - serverAhead)).toBeLessThan(100)
  })

  it('ignores a frame without ts', () => {
    clock.update(5000 + Date.now())
    const offset = clock.offsetMs
    clock.update(undefined)
    expect(clock.offsetMs).toBe(offset)
  })

  it('gives the time left, never below 0, and null for no limit', () => {
    expect(clock.remaining(1500, 1000)).toBe(500)
    expect(clock.remaining(500, 1000)).toBe(0)
    expect(clock.remaining(null, 1000)).toBeNull()
  })

  it('says how long ago', () => {
    const now = 10 * 24 * 3600000
    const labels = LI_PLAY_DEFAULT_LABELS
    expect(clock.relative(now - 5000, labels, now)).toBe('just now')
    expect(clock.relative(now + 5000, labels, now)).toBe('just now')
    expect(clock.relative(now - 60000, labels, now)).toBe('1 min ago')
    expect(clock.relative(now - 59 * 60000, labels, now)).toBe('59 min ago')
    expect(clock.relative(now - 2 * 3600000, labels, now)).toBe('2 hr ago')
    expect(clock.relative(now - 3 * 24 * 3600000, labels, now)).toBe('3 d ago')
    expect(clock.relative(undefined, labels, now)).toBe('')
  })
})
