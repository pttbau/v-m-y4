import { describe, expect, it } from 'vitest'
import type { WorkShift } from './shiftStorage'
import { findOverlappingShifts } from './shiftOverlap'

const existing: WorkShift = {
  id: 'shift-1',
  date: '2026-11-23',
  start: '08:00',
  end: '12:00',
  breakMinutes: 0,
  place: 'Quán Mây',
  hourlyRate: 30_000,
}

describe('shift overlap warnings', () => {
  it.each([
    ['starts inside', '09:00', '13:00'],
    ['ends inside', '07:00', '09:00'],
    ['contains existing shift', '07:00', '13:00'],
    ['is contained by existing shift', '09:00', '11:00'],
    ['matches exactly', '08:00', '12:00'],
  ])('detects a shift that %s', (_label, start, end) => {
    expect(findOverlappingShifts([existing], {
      date: existing.date,
      start,
      end,
    })).toEqual([existing])
  })

  it('does not warn when shifts only touch at their boundaries', () => {
    expect(findOverlappingShifts([existing], {
      date: existing.date,
      start: '06:00',
      end: '08:00',
    })).toEqual([])
    expect(findOverlappingShifts([existing], {
      date: existing.date,
      start: '12:00',
      end: '14:00',
    })).toEqual([])
  })

  it('does not warn for a separate shift on the next day', () => {
    expect(findOverlappingShifts([existing], {
      date: '2026-11-24',
      start: '09:00',
      end: '10:00',
    })).toEqual([])
  })

  it('detects overlap across midnight and a month boundary', () => {
    const overnight: WorkShift = {
      ...existing,
      date: '2026-11-30',
      start: '22:00',
      end: '02:00',
    }
    expect(findOverlappingShifts([overnight], {
      date: '2026-12-01',
      start: '01:00',
      end: '03:00',
    })).toEqual([overnight])
    expect(findOverlappingShifts([overnight], {
      date: '2026-12-01',
      start: '02:00',
      end: '04:00',
    })).toEqual([])
  })

  it('excludes the shift being edited from comparison', () => {
    expect(findOverlappingShifts([existing], existing, existing.id)).toEqual([])
  })
})
