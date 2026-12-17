export const MINUTES_PER_DAY = 24 * 60

export const clockMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Khoảng thời gian dưới 24 giờ; end < start nghĩa là kết thúc vào hôm sau. */
export function shiftDurationMinutes(start: string, end: string): number {
  const startMinutes = clockMinutes(start)
  const endMinutes = clockMinutes(end)
  if (endMinutes === startMinutes) return 0
  return endMinutes > startMinutes
    ? endMinutes - startMinutes
    : MINUTES_PER_DAY - startMinutes + endMinutes
}

/** Vị trí của một giờ đồng hồ trên timeline ca, tính từ giờ bắt đầu ca. */
export function timeOffsetFromShiftStart(shiftStart: string, time: string): number {
  const offset = clockMinutes(time) - clockMinutes(shiftStart)
  return offset >= 0 ? offset : offset + MINUTES_PER_DAY
}

/** Khoảng tuyệt đối theo phút UTC-calendar, chỉ dùng để so sánh ngày + giờ địa phương. */
export function absoluteShiftInterval(date: string, start: string, end: string) {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const dayStart = Date.UTC(year, month - 1, day) / 60_000
  const from = dayStart + clockMinutes(start)
  return { from, to: from + shiftDurationMinutes(start, end) }
}
