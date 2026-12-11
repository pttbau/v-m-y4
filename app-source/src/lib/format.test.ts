import { describe, expect, it } from 'vitest'
import { formatClockTime, shiftHours } from './format'

describe('formatClockTime', () => {
  it('uses zero-padded 24-hour time', () => {
    expect(formatClockTime('00:00')).toBe('00:00')
    expect(formatClockTime('6:30')).toBe('06:30')
    expect(formatClockTime('12:00')).toBe('12:00')
    expect(formatClockTime('13:30')).toBe('13:30')
    expect(formatClockTime('23:59')).toBe('23:59')
  })
})

describe('overnight hour recovery',()=>{it('handles daytime overnight midnight and zero duration',()=>{expect(shiftHours('08:00','17:00')).toBe(9);expect(shiftHours('22:00','02:00')).toBe(4);expect(shiftHours('19:00','00:00')).toBe(5);expect(shiftHours('08:00','08:00')).toBe(0)})})
