import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { WorkShift } from '@/features/shifts/shiftStorage'
import { setFinanceAccount } from '@/lib/financeStorage'
import { GoogleCalendarProvider, useGoogleCalendar } from './GoogleCalendarProvider'

const state = vi.hoisted(() => ({ shifts: [] as WorkShift[] }))
vi.mock('@/features/shifts/useShifts', () => ({ useShifts: () => ({ shifts: state.shifts }) }))
vi.mock('./googleCalendarApi', () => ({
  GoogleAccessExpiredError: class extends Error {},
  requestGoogleAccessToken: vi.fn(async () => ({ token: 'test', expiresIn: 3600 })),
  revokeGoogleAccessToken: vi.fn(async () => {}),
  listGoogleCalendars: vi.fn(async () => [{ id: 'cal', summary: 'Work study personal', primary: true, accessRole: 'owner' }]),
  listGoogleEvents: vi.fn(async () => [{ calendar: { id: 'cal', summary: 'Work study personal', primary: true, accessRole: 'owner' }, events: [] }]),
}))
const record = (id: string, kind?: WorkShift['kind']): WorkShift => ({
  id, date: '2026-11-26', start: '08:00', end: '12:00', breakMinutes: 0, hourlyRate: 25000, place: 'Event',
  ...(kind ? { kind } : {}),
  source: { type: 'google-calendar', calendarId: 'cal', eventId: id, eventUpdatedAt: '', eventFingerprint: '' },
})
const wrapper = ({ children }: { children: ReactNode }) => <GoogleCalendarProvider>{children}</GoogleCalendarProvider>
afterEach(() => { cleanup(); state.shifts = []; setFinanceAccount(null, true) })

describe('calendar classifications', () => {
  it('infers only unanimous explicit classifications and retains session choices', () => {
    state.shifts = [record('one', 'study'), record('two', 'study')]
    const { result, rerender } = renderHook(useGoogleCalendar, { wrapper })
    expect(result.current.calendarKinds['cal']).toBe('study')
    state.shifts = [record('one', 'study'), record('two')]
    rerender()
    expect(result.current.calendarKinds['cal']).toBeUndefined()
    state.shifts = [record('one', 'study'), record('two', 'personal')]
    rerender()
    expect(result.current.calendarKinds['cal']).toBeUndefined()
    act(() => result.current.setCalendarKind('cal', 'work'))
    expect(result.current.calendarKinds['cal']).toBe('work')
    state.shifts = [record('one', 'study')]
    rerender()
    expect(result.current.calendarKinds['cal']).toBe('work')
    setFinanceAccount('another-account', true)
    rerender()
    expect(result.current.calendarKinds['cal']).toBeUndefined()
    state.shifts = [record('other', 'personal')]
    rerender()
    expect(result.current.calendarKinds['cal']).toBe('personal')
  })
  it('enriches event batches with explicit defaults without guessing from calendar names', async () => {
    const { result } = renderHook(useGoogleCalendar, { wrapper })
    await act(async () => { await result.current.connect() })
    expect((await result.current.fetchEvents('2026-11-01', '2026-11-30'))[0]?.calendar.kind).toBe('unclassified')
    act(() => result.current.setCalendarKind('cal', 'study'))
    expect((await result.current.fetchEvents('2026-11-01', '2026-11-30'))[0]?.calendar.kind).toBe('study')
  })
})
