import { isPaidWork } from '@/features/shifts/shiftKind'
import type { WorkShift } from '@/features/shifts/shiftStorage'
import { parseShiftsSnapshot } from '@/features/shifts/shiftStorage'
import { shiftPay, shiftWorkedMinutes } from '@/features/shifts/shiftPay'
import { shiftDurationMinutes } from '@/features/shifts/shiftTime'
import { receiptForShift } from '@/features/income/incomeLogic'
import type { WalletData } from '@/features/wallet/types'

export interface Correction {
  id: string; shiftId: string; fingerprint: string; original: number; previous: number
  amount: number; reason: string; at: string
}
export type AdjustmentType = 'deduction' | 'missing' | 'bonus' | 'allowance' | 'other'
export interface Adjustment { id: string; type: AdjustmentType; amount: number; note: string }
export const adjustmentLabels: Record<AdjustmentType, string> = {
  deduction: 'Khấu trừ', missing: 'Bổ sung thiếu lương', bonus: 'Thưởng', allowance: 'Phụ cấp', other: 'Khác',
}
export function money(value: number, nonnegative = false): number {
  if (!Number.isSafeInteger(value) || (nonnegative && value < 0)) throw new Error('Số tiền phải là số nguyên VND trong giới hạn an toàn.')
  return value
}
const add = (a: number, b: number) => money(a + b)
export const shiftFingerprint = (s: WorkShift) => JSON.stringify([
  s.id, s.date, s.start, s.end, s.breakMinutes, s.hourlyRate, s.place, s.segments ?? null,
])
export function effectivePay(shift: WorkShift, events: readonly Correction[]): number {
  let effective = money(shiftPay(shift), true)
  const ids = new Set<string>()
  for (const event of events.filter(e => e.shiftId === shift.id)) {
    if (!event.id || ids.has(event.id) || !event.reason.trim() || !Number.isFinite(Date.parse(event.at))) throw new Error('Lịch sử sửa lương không hợp lệ.')
    ids.add(event.id)
    if (event.fingerprint !== shiftFingerprint(shift) || event.original !== shiftPay(shift) || event.previous !== effective) {
      throw new Error('Ca làm đã thay đổi sau khi sửa lương. Hãy tạo lại bản nháp để kiểm tra.')
    }
    effective = money(event.amount, true)
  }
  return effective
}
export function correctShift(shift: WorkShift, events: readonly Correction[], amount: number, reason: string, id: string, now: Date): Correction[] {
  if (!reason.trim()) throw new Error('Vui lòng nhập lý do sửa lương.')
  if (!id || events.some(e => e.id === id)) throw new Error('Mã sửa lương bị trùng.')
  return [...events, { id, shiftId: shift.id, fingerprint: shiftFingerprint(shift), original: money(shiftPay(shift), true),
    previous: effectivePay(shift, events), amount: money(amount, true), reason: reason.trim(), at: now.toISOString() }]
}
export interface PayrollInput {
  month: string; shifts: WorkShift[]; wallet: WalletData; now: Date
  claimedShiftIds: readonly string[]; corrections: readonly Correction[]; adjustments: readonly Adjustment[]; actual: number
}
export function previewPayroll(input: PayrollInput) {
  const { month, wallet, now, corrections, adjustments } = input
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0, 4)) < 1000 || !Number.isFinite(now.getTime())) throw new Error('Kỳ lương hoặc thời gian không hợp lệ.')
  const shifts = parseShiftsSnapshot(input.shifts, { mode: 'backup' })
  const claimed = new Set(input.claimedShiftIds)
  const excluded: { shift: WorkShift; reason: string }[] = []
  const items: { shift: WorkShift; minutes: number; original: number; corrected: number }[] = []
  for (const shift of shifts.filter(s => s.date.startsWith(month))) {
    const end = Date.parse(`${shift.date}T${shift.start}:00+07:00`) + shiftDurationMinutes(shift.start, shift.end) * 60000
    const reason = !isPaidWork(shift) ? 'Không phải lịch Công việc' : receiptForShift(wallet, shift.id) ? 'Đã nhận lương trước đây' : claimed.has(shift.id) ? 'Đã thuộc kỳ chốt' : end > now.getTime() ? 'Ca chưa kết thúc' : null
    if (reason) { excluded.push({ shift, reason }); continue }
    items.push({ shift, minutes: shiftWorkedMinutes(shift), original: money(shiftPay(shift), true), corrected: effectivePay(shift, corrections) })
  }
  const eligible = new Set(items.map(i => i.shift.id))
  if (corrections.some(e => !eligible.has(e.shiftId))) throw new Error('Ca đã sửa không còn thuộc danh sách đủ điều kiện. Hãy tạo lại bản nháp.')
  const adjustmentIds = new Set<string>()
  let adjustmentTotal = 0
  for (const a of adjustments) {
    money(a.amount)
    if (!a.id || adjustmentIds.has(a.id) || !Object.hasOwn(adjustmentLabels, a.type) || a.amount === 0 || (a.type === 'deduction' ? a.amount > 0 : a.type !== 'other' && a.amount < 0)) throw new Error('Khoản điều chỉnh không hợp lệ hoặc sai dấu.')
    adjustmentIds.add(a.id); adjustmentTotal = add(adjustmentTotal, a.amount)
  }
  const original = items.reduce((n, i) => add(n, i.original), 0)
  const corrected = items.reduce((n, i) => add(n, i.corrected), 0)
  const expected = money(add(corrected, adjustmentTotal), true)
  const actual = money(input.actual, true)
  const difference = add(actual, -expected)
  return { items, excluded, minutes: items.reduce((n, i) => add(n, i.minutes), 0), original, corrected, adjustmentTotal, expected, actual, difference,
    status: difference === 0 ? 'Đủ' : difference < 0 ? 'Thiếu' : 'Dư' }
}
