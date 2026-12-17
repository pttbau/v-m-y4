import { kindLabels, type ScheduleKind } from './shiftKind'
import { financeStorage } from '@/lib/financeStorage'
import type { Shift } from '@/types'
import { readStoredJson, writeStoredJson, type StorageReadResult } from '@/lib/persistentStorage'
import { validatePaySegments, type PayRateSegment } from './shiftPay'
import { shiftDurationMinutes } from './shiftTime'

export interface GoogleCalendarShiftSource {
  type: 'google-calendar'
  eventId: string
  calendarId: string
  eventUpdatedAt?: string | undefined
  eventFingerprint?: string | undefined
}

export type WorkShift = Shift & {
  kind?: ScheduleKind | undefined
  breakMinutes: number
  /** Không có = ca một mức lương, tương thích toàn bộ dữ liệu cũ. */
  segments?: PayRateSegment[] | undefined
  /** Chỉ có trên ca được nhập từ Google Calendar; ca không có trường này là ca tạo thủ công. */
  source?: GoogleCalendarShiftSource | undefined
}

export const SHIFT_STORAGE_KEY = 'vi-may-shifts'
export const SHIFT_CHANGED_EVENT = 'vi-may-shifts-changed'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export interface ShiftParseOptions {
  /** Backup bắt buộc có breakMinutes; financeStorage cũ được migrate từ ca chưa có trường này. */
  mode?: 'storage' | 'backup'
}

export const isValidIsoDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export const isValidTime = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)

const isSafeInteger = (value: unknown): value is number => Number.isSafeInteger(value)

function parseSegments(value: unknown, shift: Pick<WorkShift, 'start' | 'end' | 'breakMinutes'>): PayRateSegment[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) throw new Error('Danh sách khoảng lương không hợp lệ.')
  const segments = value.map((segment, index): PayRateSegment => {
    if (
      !isObject(segment) ||
      !isValidTime(segment['start']) ||
      !isValidTime(segment['end']) ||
      !isSafeInteger(segment['hourlyRate']) ||
      segment['hourlyRate'] <= 0 ||
      !isSafeInteger(segment['breakMinutes']) ||
      segment['breakMinutes'] < 0
    ) {
      throw new Error(`Khoảng lương thứ ${index + 1} không hợp lệ.`)
    }
    return {
      start: segment['start'],
      end: segment['end'],
      hourlyRate: segment['hourlyRate'],
      breakMinutes: segment['breakMinutes'],
    }
  })
  const issue = validatePaySegments(shift, segments)
  if (issue) throw new Error(issue)
  return segments
}

/** Đọc cả dữ liệu cũ đã biết; dữ liệu sai không bị tự động bỏ hoặc ghi đè. */
export function parseShiftsSnapshot(value: unknown, options: ShiftParseOptions = {}): WorkShift[] {
  if (!Array.isArray(value)) throw new Error('Định dạng danh sách ca làm không hợp lệ.')
  const strict = options.mode === 'backup'
  const ids = new Set<string>()
  return value.map((item, index) => {
    if (
      !isObject(item) ||
      typeof item['id'] !== 'string' ||
      !item['id'] ||
      !isValidIsoDate(item['date']) ||
      !isValidTime(item['start']) ||
      !isValidTime(item['end'])
    ) {
      throw new Error(`Ca làm thứ ${index + 1} không hợp lệ.`)
    }
    if (ids.has(item['id'])) throw new Error(`Ca làm bị trùng mã: ${item['id']}.`)
    ids.add(item['id'])
    if (item['kind'] !== undefined && (typeof item['kind'] !== 'string' || !Object.hasOwn(kindLabels, item['kind']))) throw new Error('Loại lịch không hợp lệ.')
    const duration = shiftDurationMinutes(item['start'], item['end'])
    if (duration <= 0) throw new Error(`Ca làm thứ ${index + 1} phải có thời lượng lớn hơn 0 phút.`)
    const breakMinutes = item['breakMinutes'] === undefined && !strict ? 0 : item['breakMinutes']
    if (!isSafeInteger(breakMinutes) || breakMinutes < 0 || breakMinutes >= duration) {
      throw new Error(`Thời gian nghỉ của ca thứ ${index + 1} không hợp lệ.`)
    }
    if (typeof item['place'] !== 'string') throw new Error(`Nơi làm của ca thứ ${index + 1} không hợp lệ.`)
    if (!isSafeInteger(item['hourlyRate']) || item['hourlyRate'] <= 0) {
      throw new Error(`Lương theo giờ của ca thứ ${index + 1} không hợp lệ.`)
    }
    const parsed: WorkShift = {
      ...item,
      id: item['id'],
      date: item['date'],
      start: item['start'],
      end: item['end'],
      breakMinutes,
      place: item['place'],
      hourlyRate: item['hourlyRate'],
    }
    if (item['source'] !== undefined) {
      const source = item['source']
      if (
        !isObject(source) ||
        source['type'] !== 'google-calendar' ||
        typeof source['eventId'] !== 'string' ||
        !source['eventId'] ||
        typeof source['calendarId'] !== 'string' ||
        !source['calendarId']
      ) {
        throw new Error(`Nguồn của ca làm thứ ${index + 1} không hợp lệ.`)
      }
      parsed.source = {
        type: 'google-calendar',
        eventId: source['eventId'],
        calendarId: source['calendarId'],
      }
      if (source['eventUpdatedAt'] !== undefined) {
        if (typeof source['eventUpdatedAt'] !== 'string') {
          throw new Error(`Thời điểm cập nhật nguồn của ca làm thứ ${index + 1} không hợp lệ.`)
        }
        parsed.source.eventUpdatedAt = source['eventUpdatedAt']
      }
      if (source['eventFingerprint'] !== undefined) {
        if (typeof source['eventFingerprint'] !== 'string') {
          throw new Error(`Dấu phiên bản nguồn của ca làm thứ ${index + 1} không hợp lệ.`)
        }
        parsed.source.eventFingerprint = source['eventFingerprint']
      }
    }
    parsed.segments = parseSegments(item['segments'], parsed)
    return parsed
  })
}

export const readShifts = (storage: Storage = financeStorage): StorageReadResult<WorkShift[]> =>
  readStoredJson(storage, SHIFT_STORAGE_KEY, () => [], parseShiftsSnapshot)

export const writeShifts = (shifts: WorkShift[], storage: Storage = financeStorage): string | null =>
  writeStoredJson(storage, SHIFT_STORAGE_KEY, shifts)
