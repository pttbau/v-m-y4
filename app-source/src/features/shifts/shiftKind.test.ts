import { expect, it } from 'vitest'
import { scheduleKind, isPaidWork } from './shiftKind'
import { shiftPay, shiftWorkedMinutes } from './shiftPay'
import { parseShiftsSnapshot } from './shiftStorage'
import { buildIncomeItems, receiveShiftIncome, receiveAllUnpaidShiftIncome } from '@/features/income/incomeLogic'
import { emptyWallet } from '@/features/wallet/walletLogic'
import { freeSlots } from './freeSlots'
import { previewPayroll } from '@/features/payroll/payrollLogic'
const base = { id: 's', date: '2026-11-01', start: '08:00', end: '10:00', breakMinutes: 0, hourlyRate: 25000, place: 'Test' }
it('legacy manual is work; imported unknown is not paid work', () => {
  expect(scheduleKind({ ...base, kind: undefined })).toBe('work')
  expect(isPaidWork({ source: {} })).toBe(false)
  expect(shiftPay(base)).toBe(50000)
})
it.each(['study', 'personal', 'unclassified'] as const)('excludes %s from all salary paths but keeps busy time', kind => {
  const shift = { ...base, kind }, wallet = emptyWallet()
  expect(shiftPay(shift)).toBe(0); expect(shiftWorkedMinutes(shift)).toBe(0)
  expect(buildIncomeItems([shift], wallet)).toEqual([])
  const ctx = { newId: () => 'm', now: new Date() }
  const input = { accountId: 'a', date: '2026-11-01', amount: 1, note: '' }
  expect(receiveShiftIncome(wallet, shift, input, ctx).ok).toBe(false)
  expect(receiveAllUnpaidShiftIncome(wallet, [shift], input, ctx).ok).toBe(false)
  expect(previewPayroll({ month: '2026-11', shifts: [shift], wallet, now: new Date(), claimedShiftIds: [], corrections: [], adjustments: [], actual: 0 }).items).toEqual([])
  expect(freeSlots(base.date, [shift])).toEqual([{ start: 0, end: 480 }, { start: 600, end: 1440 }])
  expect(parseShiftsSnapshot(JSON.parse(JSON.stringify([shift])), { mode: 'backup' })[0]?.kind).toBe(kind)
})
it('preserves old receipts after non-work classification', () => {
  const wallet = emptyWallet()
  wallet.movements.push({ id: 'm', kind: 'income', accountId: 'a', amount: 50000, category: 'Old', source: { type: 'shift', shiftId: 's' }, date: '2026-11-02', createdAt: new Date().toISOString(), note: '' })
  const items = buildIncomeItems([{ ...base, kind: 'study' }], wallet)
  expect(items).toHaveLength(1); expect(items[0]?.receipt?.amount).toBe(50000); expect(items[0]?.expected).toBe(0)
  expect(wallet.movements).toHaveLength(1)
})
