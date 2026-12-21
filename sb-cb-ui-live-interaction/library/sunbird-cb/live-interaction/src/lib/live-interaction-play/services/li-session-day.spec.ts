import { liDayKey, liIsSessionDay, liSessionDay } from './li-session-day'

describe('li-session-day', () => {
  it('reads YYYY-MM-DD as that local calendar day', () => {
    const day = liSessionDay('2026-12-22')!
    expect([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([2026, 11, 22, 0])
    expect(liDayKey(day)).toBe('2026-12-22')
  })

  it('is null for a missing or bad date', () => {
    expect(liSessionDay(null)).toBeNull()
    expect(liSessionDay('')).toBeNull()
    expect(liSessionDay('not a date')).toBeNull()
  })

  it('compares the date only, never the time', () => {
    const morning = new Date(2026, 11, 22, 0, 5).getTime()
    const night = new Date(2026, 11, 22, 23, 55).getTime()
    expect(liIsSessionDay('2026-12-22', morning)).toBe(true)
    expect(liIsSessionDay('2026-12-22', night)).toBe(true)
    expect(liIsSessionDay('2026-12-23', night)).toBe(false)
    expect(liIsSessionDay('2026-12-21', morning)).toBe(false)
  })

  it('does not hold Launch back when there is no session date', () => {
    expect(liIsSessionDay(undefined, Date.now())).toBe(true)
  })
})
