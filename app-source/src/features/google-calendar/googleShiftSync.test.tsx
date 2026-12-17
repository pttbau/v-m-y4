import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useShifts } from '@/features/shifts/useShifts'
import { readShifts, SHIFT_STORAGE_KEY } from '@/features/shifts/shiftStorage'
import { mapGoogleEvent, type GoogleEventDraft } from './googleEventMapping'

const calendar = { id: 'cal', summary: 'Calendar', primary: true, accessRole: 'owner' }
const draft = (title = 'Work', updated = '2026-11-02T00:00:00Z') => mapGoogleEvent(calendar, {
  id: 'event', summary: title, updated,
  start: { dateTime: '2026-11-26T08:00:00+07:00' }, end: { dateTime: '2026-11-26T12:00:00+07:00' },
}) as GoogleEventDraft
beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('atomic Google shift upsert', () => {
  it('deduplicates concurrent syncs and modal additions using the latest storage', async () => {
    const { result } = renderHook(() => useShifts())
    await act(async () => { await Promise.all([result.current.upsertGoogleShift(draft()), result.current.upsertGoogleShift(draft())]) })
    expect(readShifts().data).toHaveLength(1)
    expect(Object.keys(localStorage)).toEqual([SHIFT_STORAGE_KEY])
    const existing = readShifts().data[0]!
    await act(async () => { await result.current.addShift({ ...existing }) })
    expect(readShifts().data).toHaveLength(1)
  })
  it('preserves latest classification when stale manual import submits old kind', async () => {
    const { result } = renderHook(() => useShifts())
    await act(async () => { await result.current.upsertGoogleShift({ ...draft(), kind: 'work' }) })
    const stale = readShifts().data[0]!
    await act(async () => { await result.current.classifyCalendar('cal', 'study') })
    await act(async () => { await result.current.updateShift(stale.id, { ...stale, place: 'Updated Google title' }) })
    expect(readShifts().data[0]?.kind).toBe('study')
  })
  it('defaults new events to unclassified and retains explicit classifications on sync', async () => {
    const { result } = renderHook(() => useShifts())
    await act(async () => { await result.current.upsertGoogleShift(draft()) })
    expect(readShifts().data[0]?.kind).toBe('unclassified')
    await act(async () => { await result.current.classifyCalendar('cal', 'personal') })
    await act(async () => { await result.current.upsertGoogleShift({ ...draft('Changed'), kind: 'work' }) })
    expect(readShifts().data[0]).toMatchObject({ kind: 'personal', place: 'Changed' })
  })
  it('classifies a legacy record even when its Google fingerprint is unchanged', async () => {
    const { result } = renderHook(() => useShifts())
    await act(async () => { await result.current.upsertGoogleShift(draft()) })
    const { kind: _kind, ...legacy } = readShifts().data[0]!
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([legacy]))
    await act(async () => { await result.current.upsertGoogleShift({ ...draft(), kind: 'study' }) })
    expect(readShifts().data[0]?.kind).toBe('study')
  })
  it('uses an explicit calendar kind for new events', async () => {
    const { result } = renderHook(() => useShifts())
    await act(async () => { await result.current.upsertGoogleShift({ ...draft(), kind: 'study' }) })
    expect(readShifts().data[0]?.kind).toBe('study')
  })
  it('preserves latest local pay and break, rejects old snapshots and unsafe updates', async () => {
    const { result } = renderHook(() => useShifts())
    await act(async () => { await result.current.upsertGoogleShift(draft()) })
    const initial = readShifts().data[0]!
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{ ...initial, hourlyRate: 40000, breakMinutes: 15 }]))
    await act(async () => { await result.current.upsertGoogleShift(draft('Changed', '2026-11-03T00:00:00Z')) })
    expect(readShifts().data[0]).toMatchObject({ id: initial.id, hourlyRate: 40000, breakMinutes: 15, place: 'Changed' })
    let outcome
    await act(async () => { outcome = await result.current.upsertGoogleShift(draft('Old')) })
    expect(outcome).toMatchObject({ kind: 'manual-review' })
    expect(readShifts().data[0]!.place).toBe('Changed')
  })
  it('requires fresh approval when current proposal or overlaps change', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{ id: 'manual', date: '2026-11-26', start: '09:00', end: '10:00', hourlyRate: 30000, breakMinutes: 0, place: 'Manual' }]))
    const { result } = renderHook(() => useShifts())
    const first = await result.current.upsertGoogleShift(draft())
    expect(first.kind).toBe('needs-confirmation')
    if (first.kind !== 'needs-confirmation') throw new Error('Expected conflict')
    const manual = readShifts().data[0]!
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{ ...manual, end: '11:00' }]))
    const second = await result.current.upsertGoogleShift(draft(), first)
    expect(second.kind).toBe('needs-confirmation')
    expect(readShifts().data).toHaveLength(1)
    if (second.kind !== 'needs-confirmation') throw new Error('Expected renewed conflict')
    await act(async () => { await result.current.upsertGoogleShift(draft(), second) })
    expect(readShifts().data).toHaveLength(2)
  })
})
