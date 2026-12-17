import { describe, expect, it } from 'vitest'
import type { WorkShift } from '@/features/shifts/shiftStorage'
import { parseShiftsSnapshot } from '@/features/shifts/shiftStorage'
import {
  buildGoogleEventPreview,
  googleDraftChanged,
  importedShiftFor,
  mapGoogleEvent,
} from './googleEventMapping'
import type { CalendarEventBatch, GoogleCalendar, GoogleCalendarEvent } from './googleCalendarApi'

const calendar: GoogleCalendar = {
  id: 'calendar-1',
  summary: 'Lịch làm',
  primary: true,
  accessRole: 'owner',
}

const event = (overrides: Partial<GoogleCalendarEvent> = {}): GoogleCalendarEvent => ({
  id: 'event-1',
  summary: 'Ca quán cà phê',
  location: 'Quận 1',
  updated: '2026-11-20T01:00:00Z',
  start: { dateTime: '2026-11-23T08:00:00+07:00' },
  end: { dateTime: '2026-11-23T17:00:00+07:00' },
  ...overrides,
})

const importedShift = (fingerprint: string): WorkShift => ({
  id: 'shift-1',
  date: '2026-11-23',
  start: '08:00',
  end: '17:00',
  breakMinutes: 0,
  place: 'Ca quán cà phê · Quận 1',
  hourlyRate: 25_000,
  source: {
    type: 'google-calendar',
    calendarId: calendar.id,
    eventId: 'event-1',
    eventFingerprint: fingerprint,
    eventUpdatedAt: '2026-11-20T01:00:00Z',
  },
})

describe('Google Calendar event mapping', () => {
  it('maps a timed event into the existing shift shape without inventing pay data', () => {
    const mapped = mapGoogleEvent(calendar, event())
    expect(mapped).toMatchObject({
      date: '2026-11-23',
      start: '08:00',
      end: '17:00',
      place: 'Ca quán cà phê · Quận 1',
    })
    expect(mapped).not.toHaveProperty('hourlyRate')
  })

  it('carries only explicit calendar classifications, never inferring from its name', () => {
    expect(mapGoogleEvent(calendar, event())).not.toHaveProperty('kind')
    expect(mapGoogleEvent({ ...calendar, kind: 'study' }, event())).toMatchObject({ kind: 'study' })
    const preview = buildGoogleEventPreview([{ calendar: { ...calendar, kind: 'personal' }, events: [event()] }], [], '2026-11-01', '2026-11-30')
    expect(preview.drafts[0]?.kind).toBe('personal')
  })

  it('rejects all-day events because a work shift requires exact times', () => {
    const mapped = mapGoogleEvent(
      calendar,
      event({ start: { date: '2026-11-23' }, end: { date: '2026-11-24' } }),
    )
    expect(mapped).toMatchObject({ reason: expect.stringContaining('cả ngày') })
  })

  it('detects an unchanged duplicate and a changed Google event by calendar and event id', () => {
    const first = mapGoogleEvent(calendar, event())
    if (!first || 'reason' in first) throw new Error('Expected mapped event')
    const shift = importedShift(first.fingerprint)
    expect(importedShiftFor(first, [shift])?.id).toBe(shift.id)
    expect(googleDraftChanged(first, shift)).toBe(false)

    const changed = mapGoogleEvent(calendar, event({
      updated: '2026-11-21T01:00:00Z',
      end: { dateTime: '2026-11-23T18:00:00+07:00' },
    }))
    if (!changed || 'reason' in changed) throw new Error('Expected changed event')
    expect(googleDraftChanged(changed, shift)).toBe(true)
  })

  it('reports a deleted Google event but never removes its existing shift', () => {
    const batch: CalendarEventBatch = {
      calendar,
      events: [event({ status: 'cancelled', start: undefined, end: undefined })],
    }
    const preview = buildGoogleEventPreview([batch], [importedShift('old')], '2026-11-01', '2026-11-30')
    expect(preview.deleted).toHaveLength(1)
    expect(preview.deleted[0]?.shift.id).toBe('shift-1')
    expect(preview.drafts).toHaveLength(0)
  })

  it('keeps validated Google source metadata in the existing shift storage schema', () => {
    const parsed = parseShiftsSnapshot([importedShift('fingerprint')], { mode: 'backup' })
    expect(parsed[0]?.source).toEqual({
      type: 'google-calendar',
      calendarId: 'calendar-1',
      eventId: 'event-1',
      eventFingerprint: 'fingerprint',
      eventUpdatedAt: '2026-11-20T01:00:00Z',
    })
  })
})
