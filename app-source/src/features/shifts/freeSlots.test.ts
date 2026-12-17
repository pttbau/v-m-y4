import { expect, it } from 'vitest'
import { freeSlots, weekDates, slotTime } from './freeSlots'
const s = (start: string, end: string, id = 'a', date = '2026-12-31') => ({ id, date, start, end })
it('whole day when empty; merges touching, nested and overlapping intervals', () => {
  expect(freeSlots('2026-12-31', [])).toEqual([{ start: 0, end: 1440 }])
  expect(freeSlots('2026-12-31', [s('08:00', '12:00'), s('09:00', '10:00', 'b'), s('12:00', '17:00', 'c')])).toEqual([{ start: 0, end: 480 }, { start: 1020, end: 1440 }])
})
it('handles overnight from previous year and full occupancy', () => {
  expect(freeSlots('2027-01-01', [s('22:00', '06:00')])).toEqual([{ start: 360, end: 1440 }])
  expect(freeSlots('2026-12-31', [s('00:00', '12:00'), s('12:00', '00:00', 'b')])).toEqual([])
})
it('replaces edited shift with draft instead of counting both', () => {
  expect(freeSlots('2026-12-31', [s('08:00', '12:00')], s('10:00', '14:00', 'draft'), 'a')).toEqual([{ start: 0, end: 600 }, { start: 840, end: 1440 }])
})
it('uses Monday through Sunday across year boundary and formats end of day', () => {
  expect(weekDates('2027-01-01')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  expect(slotTime(1440)).toBe('24:00')
})
it('rejects invalid draft instead of pretending day is free', () => {
  expect(() => freeSlots('2026-12-31', [], s('08:00', '08:00'))).toThrow('chưa hợp lệ')
  expect(() => freeSlots('2026-02-30', [])).toThrow('không hợp lệ')
})
