import { describe, expect, it } from 'vitest'
import type { WorkShift } from '@/features/shifts/useShifts'
import type { OpContext, OpResult, WalletData } from '@/features/wallet/types'
import { createAccount, createExpense, deleteExpense, emptyWallet, transfer, updateExpense } from '@/features/wallet/walletLogic'
import { createManualIncome, receiveManualIncome, receiveShiftIncome } from '@/features/income/incomeLogic'
import { bucketsFor, buildReport, compactMoney, percentChange, periodFor, shiftPeriod, spendingTrend } from './reportLogic'

let n = 0
const ctx = (): OpContext => ({ newId: () => `id${++n}`, now: new Date('2026-11-23T10:00:00.000Z') })
const must = (r: OpResult): WalletData => { if (!r.ok) throw new Error(r.error); return r.data }
const shift = (over: Partial<WorkShift> = {}): WorkShift => ({
  id: 's1', date: '2026-11-10', start: '08:00', end: '17:00', breakMinutes: 60, place: 'Quán', hourlyRate: 25_000, ...over,
}) // 200.000đ / ca

/**
 * Tháng 11/2026: MB 1.000.000đ, Tiền mặt 0đ.
 * - Ca s1 (10/11, 200.000đ) đã nhận 200.000đ vào MB ngày 12/11.
 * - Ca s2 (20/11, 200.000đ) chưa nhận.
 * - Thu nhập khác "Freelance" 500.000đ ngày 15/11, nhận ngày 16/11.
 * - Chi: Ăn trưa 100.000đ (5/11), Tiền điện 300.000đ (18/11), Grab 50.000đ (18/11).
 * - Chuyển 200.000đ MB → Tiền mặt (không phải thu/chi).
 * - Một khoản chi ngày 30/10 (thuộc tháng trước).
 */
function sample() {
  let d = must(createAccount(emptyWallet(), { name: 'MB', type: 'bank', balance: 1_000_000, color: 'sky', note: '' }, ctx()))
  d = must(createAccount(d, { name: 'Tiền mặt', type: 'cash', balance: 0, color: 'butter', note: '' }, ctx()))
  const [mb, cash] = d.accounts as [WalletData['accounts'][0], WalletData['accounts'][0]]
  const shifts = [shift(), shift({ id: 's2', date: '2026-11-20' })]
  d = must(receiveShiftIncome(d, shifts[0]!, { accountId: mb.id, amount: 200_000, date: '2026-11-12', note: '' }, ctx()))
  d = must(createManualIncome(d, { title: 'Freelance', amount: 500_000, date: '2026-11-15', source: 'Khách', note: '' }, ctx()))
  d = must(receiveManualIncome(d, d.incomes[0]!.id, { accountId: mb.id, amount: 500_000, date: '2026-11-16', note: '' }, ctx()))
  const exp = (title: string, amount: number, category: string, date: string) =>
    ({ title, amount, category, date, accountId: mb.id, method: '' as const, note: '' })
  d = must(createExpense(d, exp('Ăn trưa', 100_000, 'food', '2026-11-05'), ctx()))
  d = must(createExpense(d, exp('Tiền điện', 300_000, 'bills', '2026-11-18'), ctx()))
  d = must(createExpense(d, exp('Grab', 50_000, 'transport', '2026-11-18'), ctx()))
  d = must(createExpense(d, exp('Bún bò', 80_000, 'food', '2026-10-30'), ctx()))
  d = must(transfer(d, { fromAccountId: mb.id, toAccountId: cash.id, amount: 200_000, date: '2026-11-19', note: '' }, ctx()))
  return { d, shifts, mb, exp }
}
const NOV = periodFor('month', '2026-11-23')

describe('Báo cáo – kỳ thời gian', () => {
  it('builds week (Mon–Sun), month and year periods', () => {
    expect(periodFor('week', '2026-11-23')).toEqual({ kind: 'week', from: '2026-11-23', to: '2026-11-29' }) // 23/11/2026 là Thứ 2
    expect(periodFor('week', '2026-11-29')).toEqual({ kind: 'week', from: '2026-11-23', to: '2026-11-29' })
    expect(NOV).toEqual({ kind: 'month', from: '2026-11-01', to: '2026-11-30' })
    expect(periodFor('month', '2028-02-10').to).toBe('2028-02-29')
    expect(periodFor('year', '2026-05-05')).toEqual({ kind: 'year', from: '2026-01-01', to: '2026-12-31' })
  })
  it('steps to previous/next periods', () => {
    expect(shiftPeriod(NOV, -1)).toEqual({ kind: 'month', from: '2026-10-01', to: '2026-10-31' })
    expect(shiftPeriod(periodFor('month', '2026-12-01'), 1).from).toBe('2027-01-01')
    expect(shiftPeriod(periodFor('week', '2026-11-23'), -1).from).toBe('2026-11-16')
    expect(shiftPeriod({ kind: 'custom', from: '2026-11-01', to: '2026-11-10' }, -1)).toEqual({ kind: 'custom', from: '2026-10-22', to: '2026-10-31' })
  })

  it('splits charts into days, weeks or months', () => {
    expect(bucketsFor(periodFor('week', '2026-11-23')).map((b) => b.label)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'])
    expect(bucketsFor(NOV)).toHaveLength(30)
    expect(bucketsFor(periodFor('year', '2026-01-01'))).toHaveLength(12)
    expect(bucketsFor({ kind: 'custom', from: '2026-11-01', to: '2026-12-15' })).toHaveLength(7) // theo tuần
    const long = bucketsFor({ kind: 'custom', from: '2026-01-15', to: '2026-12-10' })
    expect(long).toHaveLength(12)
    expect(long[0]).toMatchObject({ from: '2026-01-15', to: '2026-01-31' })
    expect(long.at(-1)).toMatchObject({ from: '2026-12-01', to: '2026-12-10' })
  })
})

describe('Báo cáo – số liệu tháng', () => {
  it('counts only money actually received as income, and transfers as neither', () => {
    const { d, shifts } = sample()
    const r = buildReport(shifts, d, NOV)
    expect(r.received).toBe(700_000)
    expect(r.receivedFromShift).toBe(200_000)
    expect(r.receivedOther).toBe(500_000)
    expect(r.expense).toBe(450_000)
    expect(r.net).toBe(250_000)
    // 1.000.000 + 700.000 − 450.000 − 80.000 (chi tháng 10); chuyển tiền không đổi tổng
    expect(r.balance).toBe(1_170_000)
  })

  it('keeps expected and pending pay separate from received money', () => {
    const { d, shifts } = sample()
    const { income } = buildReport(shifts, d, NOV)
    expect(income.expectedFromShift).toBe(400_000)
    expect(income.expectedOther).toBe(500_000)
    expect(income.received).toBe(700_000)
    expect(income.pending).toBe(200_000)
    expect(income.shiftCount).toBe(2)
  })

  it('breaks expenses down by category with shares, largest, count and average', () => {
    const { d, shifts } = sample()
    const r = buildReport(shifts, d, NOV)
    expect(r.categories.map((c) => [c.id, c.total])).toEqual([['bills', 300_000], ['food', 100_000], ['transport', 50_000]])
    expect(r.categories[0]!.share).toBeCloseTo(300_000 / 450_000)
    expect(r.largestExpense?.title).toBe('Tiền điện')
    expect(r.expenseCount).toBe(3)
    expect(r.avgExpense).toBe(150_000)
  })

  it('places money in the right chart day', () => {
    const { d, shifts } = sample()
    const flow = buildReport(shifts, d, NOV).flow
    expect(flow.find((b) => b.key === '2026-11-18')?.expense).toBe(350_000)
    expect(flow.find((b) => b.key === '2026-11-16')?.income).toBe(500_000)
    expect(flow.reduce((s, b) => s + b.income, 0)).toBe(700_000)
  })

  it('updates after editing and deleting an expense', () => {
    const { d, shifts, exp } = sample()
    const id = d.movements.find((m) => m.kind === 'expense' && m.title === 'Tiền điện')!.id
    const edited = must(updateExpense(d, id, exp('Tiền điện', 250_000, 'bills', '2026-11-18')))
    expect(buildReport(shifts, edited, NOV).expense).toBe(400_000)
    const removed = must(deleteExpense(edited, id))
    const r = buildReport(shifts, removed, NOV)
    expect(r.expense).toBe(150_000)
    expect(r.categories[0]!.id).toBe('food')
  })

  it('shows zeros for an empty period', () => {
    const { d, shifts } = sample()
    const r = buildReport(shifts, d, periodFor('year', '2025-01-01'))
    expect([r.received, r.expense, r.expenseCount, r.avgExpense, r.categories.length]).toEqual([0, 0, 0, 0, 0])
    expect(r.largestExpense).toBeNull()
  })
})

describe('Báo cáo – so sánh và xu hướng', () => {
  it('compares with the previous period', () => {
    const { d, shifts } = sample()
    const prev = buildReport(shifts, d, shiftPeriod(NOV, -1))
    expect(prev.expense).toBe(80_000)
    expect(percentChange(450_000, prev.expense)).toBe(463)
    expect(percentChange(100, 0)).toBeNull()
  })

  it('accumulates spending for the trend line', () => {
    const { d, shifts } = sample()
    const cur = buildReport(shifts, d, NOV).flow
    const prev = buildReport(shifts, d, shiftPeriod(NOV, -1)).flow
    const t = spendingTrend(cur, prev)
    expect(t).toHaveLength(31)
    expect(t[29]).toMatchObject({ current: 450_000, previous: 80_000 })
    expect(t[30]).toMatchObject({ current: null, previous: 80_000 })
    const cut = spendingTrend(cur, prev, '2026-11-23')
    expect(cut[22]!.current).toBe(450_000)
    expect(cut[23]!.current).toBeNull()
  })

  it('shortens money for chart axes', () => {
    expect(compactMoney(1_500_000)).toBe('1,5tr')
    expect(compactMoney(250_000)).toBe('250k')
    expect(compactMoney(0)).toBe('0')
  })
})

  it('uses the complete split-rate total for overnight expected pay', () => {
    const split = shift({
      id: 'split-overnight',
      start: '19:00',
      end: '00:00',
      breakMinutes: 0,
      hourlyRate: 25_000,
      segments: [
        { start: '19:00', end: '22:00', hourlyRate: 25_000, breakMinutes: 0 },
        { start: '22:00', end: '00:00', hourlyRate: 35_000, breakMinutes: 0 },
      ],
    })
    const report = buildReport([split], emptyWallet(), NOV)
    expect(report.income.expectedFromShift).toBe(145_000)
    expect(report.income.pending).toBe(145_000)
    expect(report.income.shiftCount).toBe(1)
  })
