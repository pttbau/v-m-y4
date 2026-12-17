export const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const isoDateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: VIETNAM_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const vietnamDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VIETNAM_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const vietnamMediumDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VIETNAM_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const vietnamClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: VIETNAM_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Ngày lịch tại Việt Nam của một instant; timestamp lưu trữ vẫn dùng UTC ISO. */
export function vietnamIsoDate(date: Date = new Date()): string {
  const parts = isoDateParts.formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

/** Date-only không được dịch múi giờ; datetime được hiển thị cố định theo UTC+7. */
export function formatVietnamDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-')
    return `${day}/${month}/${year}`
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : vietnamDate.format(date)
}

export function formatVietnamDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return `${vietnamMediumDate.format(date)}, ${vietnamClock.format(date)}`
}
