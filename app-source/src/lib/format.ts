import { shiftDurationMinutes } from '@/features/shifts/shiftTime'

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })

export const formatVND = (n: number) => vnd.format(n)

/** "2026-11-24" -> "24/11" */
export const formatDayMonth = (iso: string) => {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

/** Chuẩn hoá giờ hiển thị thành HH:mm theo đồng hồ 24 giờ. */
export const formatClockTime = (value: string) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(value)
  const hours = match?.[1]
  const minutes = match?.[2]
  if (!hours || !minutes) return value
  return `${hours.padStart(2, '0')}:${minutes}`
}

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
export const weekdayLabel = (iso: string) => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]

export const shiftHours = (start: string, end: string) => shiftDurationMinutes(start, end) / 60
