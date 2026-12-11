import type { WorkShift } from './shiftStorage'
import type { ShiftInput } from './useShifts'
import { absoluteShiftInterval } from './shiftTime'

/**
 * Trả các ca thực sự giao nhau, kể cả khi một ca đi qua nửa đêm.
 * Hai ca chỉ chạm nhau ở thời điểm kết thúc/bắt đầu không được xem là trùng.
 */
export function findOverlappingShifts(
  shifts: readonly WorkShift[],
  input: Pick<ShiftInput, 'date' | 'start' | 'end'>,
  excludeId?: string,
): WorkShift[] {
  const inputInterval = absoluteShiftInterval(input.date, input.start, input.end)
  return shifts.filter((shift) => {
    if (shift.id === excludeId) return false
    const existing = absoluteShiftInterval(shift.date, shift.start, shift.end)
    return inputInterval.from < existing.to && inputInterval.to > existing.from
  })
}
