import { describe, expect, it } from 'vitest'
import { shiftPay, shiftWorkedMinutes, validatePaySegments, type PayRateSegment } from './shiftPay'

const shift = (start: string, end: string, breakMinutes = 0) => ({
  start,
  end,
  breakMinutes,
  hourlyRate: 25_000,
})

describe('overnight shift duration', () => {
  it.each([
    ['09:00', '17:00', 480],
    ['19:00', '00:00', 300],
    ['22:00', '02:00', 240],
    ['23:00', '00:00', 60],
    ['00:00', '08:00', 480],
    ['19:00', '22:00', 180],
  ])('%s–%s is %i minutes', (start, end, expected) => {
    expect(shiftWorkedMinutes(shift(start, end))).toBe(expected)
  })

  it('does not subtract a break when it is zero', () => {
    expect(shiftWorkedMinutes(shift('09:00', '17:00', 0))).toBe(480)
  })
})

describe('split pay rates', () => {
  const segments: PayRateSegment[] = [
    { start: '19:00', end: '22:00', hourlyRate: 25_000, breakMinutes: 0 },
    { start: '22:00', end: '00:00', hourlyRate: 35_000, breakMinutes: 0 },
  ]

  it('adds adjacent segments without double-counting their boundary', () => {
    const work = { ...shift('19:00', '00:00'), segments }
    expect(validatePaySegments(work, segments)).toBeNull()
    expect(shiftPay(work)).toBe(145_000)
  })

  it('rejects overlapping segments', () => {
    const invalid = [
      segments[0]!,
      { ...segments[1]!, start: '21:30' },
    ]
    expect(validatePaySegments(shift('19:00', '00:00'), invalid)).toContain('chồng')
  })

  it('rejects a gap between segments', () => {
    const invalid = [
      { ...segments[0]!, end: '21:30' },
      segments[1]!,
    ]
    expect(validatePaySegments(shift('19:00', '00:00'), invalid)).toContain('khoảng trống')
  })

  it('supports segments that continue after midnight', () => {
    const overnight = [
      { start: '22:00', end: '00:00', hourlyRate: 25_000, breakMinutes: 0 },
      { start: '00:00', end: '02:00', hourlyRate: 35_000, breakMinutes: 0 },
    ]
    const work = { ...shift('22:00', '02:00'), segments: overnight }
    expect(validatePaySegments(work, overnight)).toBeNull()
    expect(shiftPay(work)).toBe(120_000)
  })

  it('subtracts each segment break exactly once', () => {
    const withBreaks = [
      { ...segments[0]!, breakMinutes: 30 },
      { ...segments[1]!, breakMinutes: 15 },
    ]
    const work = { ...shift('19:00', '00:00', 45), segments: withBreaks }
    expect(validatePaySegments(work, withBreaks)).toBeNull()
    expect(shiftWorkedMinutes(work)).toBe(255)
    expect(shiftPay(work)).toBe(123_750)
  })
})
