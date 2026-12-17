import { describe, it, expect } from 'vitest'
import { emptyWallet } from '@/features/wallet/walletLogic'
import type { WorkShift } from '@/features/shifts/shiftStorage'
import { previewPayroll, correctShift, type PayrollInput } from './payrollLogic'
const shift: WorkShift = { id: 'a', date: '2026-11-30', start: '22:00', end: '06:00', breakMinutes: 30, hourlyRate: 25000, place: 'Quán' }
const input = (overrides: Partial<PayrollInput> = {}): PayrollInput => ({ month: '2026-11', shifts: [shift], wallet: emptyWallet(), now: new Date('2026-12-02T00:00:00Z'), claimedShiftIds: [], corrections: [], adjustments: [], actual: 187500, ...overrides })
describe('payroll preview only', () => {
  it('includes overnight by starting month without mutating source', () => {
    const before = JSON.stringify(shift)
    expect(previewPayroll(input())).toMatchObject({ minutes: 450, original: 187500, expected: 187500, difference: 0, status: 'Đủ' })
    expect(previewPayroll(input({ month: '2026-12' })).items).toHaveLength(0)
    expect(JSON.stringify(shift)).toBe(before)
  })
  it('sums multiple unpaid shifts once and excludes future/claimed shifts', () => {
    const shifts = [shift, { ...shift, id: 'b', date: '2026-11-29' }]
    expect(previewPayroll(input({ shifts })).original).toBe(375000)
    expect(previewPayroll(input({ shifts, claimedShiftIds: ['a'] })).items.map(i => i.shift.id)).toEqual(['b'])
    expect(previewPayroll(input({ now: new Date('2026-11-30T23:00:00+07:00') })).excluded[0]?.reason).toBe('Ca chưa kết thúc')
  })
  it('excludes legacy paid receipt', () => {
    const wallet = { ...emptyWallet(), movements: [{ id: 'm', kind: 'income' as const, accountId: 'x', amount: 1, date: '2026-12-01', createdAt: '2026-12-01T00:00:00Z', note: '', category: 'Lương', source: { type: 'shift' as const, shiftId: 'a' } }] }
    expect(previewPayroll(input({ wallet })).excluded[0]?.reason).toBe('Đã nhận lương trước đây')
  })
  it('preserves all correction events and requires reason', () => {
    const first = correctShift(shift, [], 180000, 'Sửa thỏa thuận', 'c1', new Date())
    const next = correctShift(shift, first, 190000, 'Bổ sung', 'c2', new Date())
    expect(first).toHaveLength(1); expect(next).toHaveLength(2)
    expect(next[1]).toMatchObject({ original: 187500, previous: 180000, amount: 190000 })
    expect(previewPayroll(input({ corrections: next })).expected).toBe(190000)
    expect(() => correctShift(shift, [], 0, ' ', 'c', new Date())).toThrow('lý do')
    expect(() => previewPayroll(input({ shifts: [{ ...shift, hourlyRate: 30000 }], corrections: next }))).toThrow('thay đổi')
    expect(() => previewPayroll(input({ claimedShiftIds: ['a'], corrections: first }))).toThrow('đủ điều kiện')
  })
  it.each([[180000, -7500, 'Thiếu'], [190000, 2500, 'Dư'], [0, -187500, 'Thiếu']])('compares actual %s', (actual, difference, status) => {
    expect(previewPayroll(input({ actual: actual as number }))).toMatchObject({ difference, status })
  })
  it('keeps signed adjustments separate', () => {
    const result = previewPayroll(input({ adjustments: [{ id: 'x', type: 'deduction', amount: -7500, note: '' }] }))
    expect(result).toMatchObject({ original: 187500, corrected: 187500, adjustmentTotal: -7500, expected: 180000 })
    expect(() => previewPayroll(input({ adjustments: [{ id: 'x', type: 'bonus', amount: -1, note: '' }] }))).toThrow('điều chỉnh')
  })
  it('retains segmented rounding', () => {
    const s = { ...shift, start: '08:00', end: '08:02', breakMinutes: 0, segments: [{ start: '08:00', end: '08:01', hourlyRate: 100, breakMinutes: 0 }, { start: '08:01', end: '08:02', hourlyRate: 100, breakMinutes: 0 }] }
    expect(previewPayroll(input({ shifts: [s] })).original).toBe(4)
  })
  it('rejects duplicate shifts, fractions, overflow and negative expected', () => {
    expect(() => previewPayroll(input({ shifts: [shift, shift] }))).toThrow('trùng')
    expect(() => previewPayroll(input({ actual: 1.1 }))).toThrow('số nguyên')
    expect(() => previewPayroll(input({ adjustments: [{ id: 'x', type: 'bonus', amount: Number.MAX_SAFE_INTEGER, note: '' }] }))).toThrow('an toàn')
    expect(() => previewPayroll(input({ adjustments: [{ id: 'x', type: 'deduction', amount: -200000, note: '' }] }))).toThrow('số nguyên')
  })
})
