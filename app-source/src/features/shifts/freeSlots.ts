import { absoluteShiftInterval } from './shiftTime'
import { isValidIsoDate, isValidTime } from './shiftStorage'
export interface ScheduledTime { id: string; date: string; start: string; end: string }
export interface FreeSlot { start: number; end: number }
export function freeSlots(date: string, shifts: readonly ScheduledTime[], draft?: ScheduledTime, excludeId?: string): FreeSlot[] {
  if (!isValidIsoDate(date)) throw new Error('Ngày xem lịch rảnh không hợp lệ.')
  const from = Date.parse(`${date}T00:00:00Z`) / 60000, to = from + 1440
  const schedule = [...shifts.filter(s => s.id !== excludeId), ...(draft ? [draft] : [])]
  const busy = schedule.map(s => {
    if (!isValidIsoDate(s.date) || !isValidTime(s.start) || !isValidTime(s.end) || s.start === s.end) throw new Error('Giờ ca chưa hợp lệ; chưa thể tính lịch rảnh.')
    const interval = absoluteShiftInterval(s.date, s.start, s.end)
    return { start: Math.max(from, interval.from), end: Math.min(to, interval.to) }
  }).filter(s => s.end > s.start).sort((a, b) => a.start - b.start)
  const result: FreeSlot[] = []
  let cursor = from
  for (const b of busy) { if (b.start > cursor) result.push({ start: cursor - from, end: b.start - from }); cursor = Math.max(cursor, b.end) }
  if (cursor < to) result.push({ start: cursor - from, end: 1440 })
  return result
}
export function weekDates(date: string): string[] {
  if (!isValidIsoDate(date)) throw new Error('Ngày không hợp lệ.')
  const day = new Date(`${date}T00:00:00Z`), offset = (day.getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => new Date(day.getTime() + (i - offset) * 86400000).toISOString().slice(0, 10))
}
export const slotTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
