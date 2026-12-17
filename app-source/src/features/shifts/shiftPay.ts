/** Tiền công dự kiến của một ca, hỗ trợ một hoặc nhiều mức lương. */
import { isPaidWork, type KindAware } from './shiftKind'
import { shiftDurationMinutes, timeOffsetFromShiftStart } from './shiftTime'

export interface PayRateSegment {
  start: string
  end: string
  hourlyRate: number
  breakMinutes: number
}

interface PayShift extends KindAware {
  start: string
  end: string
  breakMinutes: number
  hourlyRate: number
  segments?: PayRateSegment[] | undefined
}

export function shiftWorkedMinutes(s: Pick<PayShift, 'start' | 'end' | 'breakMinutes'> & KindAware): number {
  if (!isPaidWork(s)) return 0
  return Math.max(0, shiftDurationMinutes(s.start, s.end) - Math.max(0, s.breakMinutes || 0))
}

export function segmentWorkedMinutes(segment: PayRateSegment): number {
  return Math.max(0, shiftDurationMinutes(segment.start, segment.end) - Math.max(0, segment.breakMinutes))
}

export function segmentPay(segment: PayRateSegment): number {
  return Math.round((segmentWorkedMinutes(segment) * segment.hourlyRate) / 60)
}

/** Làm tròn tới đồng gần nhất (VD 7,5 giờ × 25.000đ = 187.500đ). */
export function shiftPay(s: PayShift): number {
  if (!isPaidWork(s)) return 0
  if (s.segments?.length) {
    return s.segments.reduce((total, segment) => total + segmentPay(segment), 0)
  }
  return Math.round((shiftWorkedMinutes(s) * s.hourlyRate) / 60)
}

/** Kiểm tra các đoạn phủ liên tục toàn bộ ca và không trừ thời gian nghỉ hai lần. */
export function validatePaySegments(
  shift: Pick<PayShift, 'start' | 'end' | 'breakMinutes'>,
  segments: readonly PayRateSegment[],
): string | null {
  if (segments.length === 0) return 'Hãy thêm ít nhất một khoảng lương.'
  const totalDuration = shiftDurationMinutes(shift.start, shift.end)
  if (totalDuration <= 0) return 'Ca làm phải có thời lượng lớn hơn 0 phút.'

  let coveredUntil = 0
  let totalBreak = 0
  for (const [index, segment] of segments.entries()) {
    const label = `Khoảng lương ${index + 1}`
    if (!Number.isSafeInteger(segment.hourlyRate) || segment.hourlyRate <= 0) {
      return `${label} cần có mức lương lớn hơn 0.`
    }
    const duration = shiftDurationMinutes(segment.start, segment.end)
    if (duration <= 0) return `${label} phải có thời lượng lớn hơn 0 phút.`
    if (!Number.isSafeInteger(segment.breakMinutes) || segment.breakMinutes < 0 || segment.breakMinutes >= duration) {
      return `Thời gian nghỉ của ${label.toLowerCase()} phải ngắn hơn khoảng đó.`
    }

    const startsAt = timeOffsetFromShiftStart(shift.start, segment.start)
    const endsAt = startsAt + duration
    if (startsAt < coveredUntil) return `${label} đang chồng lên khoảng lương trước.`
    if (startsAt > coveredUntil) return `Có khoảng trống trước ${label.toLowerCase()}.`
    if (endsAt > totalDuration) return `${label} nằm ngoài thời gian ca làm.`

    coveredUntil = endsAt
    totalBreak += segment.breakMinutes
  }

  if (coveredUntil < totalDuration) return 'Các khoảng lương chưa bao phủ đến giờ kết thúc ca.'
  if (coveredUntil > totalDuration) return 'Các khoảng lương vượt quá giờ kết thúc ca.'
  if (totalBreak !== shift.breakMinutes) return 'Tổng thời gian nghỉ của các khoảng không khớp với ca làm.'
  return null
}

/** 450 -> "7 giờ 30 phút" */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} phút`
  return m ? `${h} giờ ${m} phút` : `${h} giờ`
}
