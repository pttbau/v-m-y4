import { describe, expect, it } from 'vitest'
import {
  formatVietnamDate,
  formatVietnamDateTime,
  vietnamIsoDate,
} from './vietnamTime'

describe('Vietnam time helpers', () => {
  it('uses UTC+7 when an instant crosses midnight in Vietnam', () => {
    expect(vietnamIsoDate(new Date('2026-11-23T16:59:59.999Z'))).toBe('2026-11-23')
    expect(vietnamIsoDate(new Date('2026-11-23T17:00:00.000Z'))).toBe('2026-11-24')
  })

  it('formats date-only values without shifting their calendar day', () => {
    expect(formatVietnamDate('2026-11-24')).toBe('24/11/2026')
  })

  it('formats timestamps in Vietnam time regardless of device timezone', () => {
    const formatted = formatVietnamDateTime('2026-11-23T17:30:00.000Z')
    expect(formatted).toBe('24/11/2026, 00:30')
    expect(formatted).toContain('24')
    expect(formatted).toContain('00:30')
    expect(formatted).not.toMatch(/\b(?:AM|PM|SA|CH)\b/i)
  })
})
