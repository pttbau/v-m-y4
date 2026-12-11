import { clockMinutes, shiftDurationMinutes, timeOffsetFromShiftStart } from './shiftTime'
import type { PayRateSegment } from './shiftPay'

/** Creation defaults only; never recalculate stored historical pay through this helper. */
export function newShiftDefaults(start: string, end: string): { hourlyRate: number; breakMinutes: number; segments?: PayRateSegment[] } {
  if (![start,end].every(time => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))) throw new Error('Giờ làm không hợp lệ.')
  const duration = shiftDurationMinutes(start,end)
  if (duration <= 0) throw new Error('Ca làm phải dài hơn 0 phút và ngắn hơn 24 giờ.')
  if (clockMinutes(start) >= 22 * 60) return { hourlyRate: 35000, breakMinutes: 0 }
  const threshold = timeOffsetFromShiftStart(start,'22:00')
  if (threshold >= duration) return { hourlyRate: 25000, breakMinutes: 0 }
  return { hourlyRate: 25000, breakMinutes: 0, segments: [
    { start, end: '22:00', hourlyRate: 25000, breakMinutes: 0 },
    { start: '22:00', end, hourlyRate: 35000, breakMinutes: 0 },
  ] }
}
