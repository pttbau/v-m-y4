import type { WorkShift } from '@/features/shifts/shiftStorage'
import { shiftDurationMinutes } from '@/features/shifts/shiftTime'
import type { CalendarEventBatch, GoogleCalendar, GoogleCalendarEvent } from './googleCalendarApi'

import type { ScheduleKind } from '@/features/shifts/shiftKind'

export type ClassifiedGoogleCalendar = GoogleCalendar & { kind?: ScheduleKind }
export type ClassifiedCalendarEventBatch = Omit<CalendarEventBatch, 'calendar'> & { calendar: ClassifiedGoogleCalendar }

export interface GoogleEventDraft {
  key: string
  kind?: ScheduleKind
  calendar: ClassifiedGoogleCalendar
  event: GoogleCalendarEvent
  date: string
  start: string
  end: string
  place: string
  fingerprint: string
}

export interface UnsupportedGoogleEvent {
  key: string
  calendarName: string
  title: string
  reason: string
}

export interface DeletedGoogleShift {
  shift: WorkShift
  calendarName: string
}

const vietnamParts = (value: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value))
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  }
}

export function googleEventKey(calendarId: string, eventId: string) {
  return `${calendarId}:${eventId}`
}

export function mapGoogleEvent(
  calendar: ClassifiedGoogleCalendar,
  event: GoogleCalendarEvent,
): GoogleEventDraft | UnsupportedGoogleEvent | null {
  const key = googleEventKey(calendar.id, event.id)
  if (event.status === 'cancelled') return null
  const title = event.summary?.trim() || 'Sự kiện không tên'
  if (event.start?.date || event.end?.date) {
    return { key, calendarName: calendar.summary, title, reason: 'Sự kiện cả ngày không có giờ làm cụ thể.' }
  }
  if (!event.start?.dateTime || !event.end?.dateTime) {
    return { key, calendarName: calendar.summary, title, reason: 'Sự kiện thiếu giờ bắt đầu hoặc kết thúc.' }
  }
  const startDate = new Date(event.start.dateTime)
  const endDate = new Date(event.end.dateTime)
  const duration = endDate.getTime() - startDate.getTime()
  if (!Number.isFinite(duration) || duration <= 0 || duration > 24 * 60 * 60 * 1000) {
    return { key, calendarName: calendar.summary, title, reason: 'Ca nhập phải dài hơn 0 và không quá 24 giờ.' }
  }
  const start = vietnamParts(event.start.dateTime)
  const end = vietnamParts(event.end.dateTime)
  const place = [title, event.location?.trim()].filter(Boolean).join(' · ')
  const snapshot = {
    date: start.date,
    start: start.time,
    end: end.time,
    place,
  }
  return {
    key,
    calendar,
    ...(calendar.kind ? { kind: calendar.kind } : {}),
    event,
    date: start.date,
    start: start.time,
    end: end.time,
    place,
    fingerprint: JSON.stringify(snapshot),
  }
}

export function buildGoogleEventPreview(
  batches: ClassifiedCalendarEventBatch[],
  shifts: WorkShift[],
  from: string,
  to: string,
) {
  const drafts: GoogleEventDraft[] = []
  const unsupported: UnsupportedGoogleEvent[] = []
  const seen = new Set<string>()
  const cancelled = new Set<string>()

  for (const batch of batches) {
    for (const event of batch.events) {
      const key = googleEventKey(batch.calendar.id, event.id)
      seen.add(key)
      if (event.status === 'cancelled') {
        cancelled.add(key)
        continue
      }
      const mapped = mapGoogleEvent(batch.calendar, event)
      if (!mapped) continue
      if ('reason' in mapped) unsupported.push(mapped)
      else drafts.push(mapped)
    }
  }

  const calendarNames = new Map(batches.map((batch) => [batch.calendar.id, batch.calendar.summary]))
  const deleted: DeletedGoogleShift[] = shifts
    .filter((shift) => {
      if (!shift.source || shift.date < from || shift.date > to) return false
      if (!calendarNames.has(shift.source.calendarId)) return false
      const key = googleEventKey(shift.source.calendarId, shift.source.eventId)
      return cancelled.has(key) || !seen.has(key)
    })
    .map((shift) => ({
      shift,
      calendarName: calendarNames.get(shift.source!.calendarId) ?? 'Google Calendar',
    }))

  return {
    drafts: drafts.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)),
    unsupported,
    deleted,
  }
}

export function importedShiftFor(draft: GoogleEventDraft, shifts: WorkShift[]) {
  return shifts.find(
    (shift) =>
      shift.source?.calendarId === draft.calendar.id &&
      shift.source.eventId === draft.event.id,
  )
}

export function googleDraftChanged(draft: GoogleEventDraft, shift: WorkShift) {
  return shift.source?.eventFingerprint !== draft.fingerprint
}

export function canUpdateImportedShift(draft: GoogleEventDraft, shift: WorkShift) {
  return !shift.segments?.length && shift.breakMinutes < shiftDurationMinutes(draft.start, draft.end)
}
