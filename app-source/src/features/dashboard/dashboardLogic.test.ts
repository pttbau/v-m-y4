import { describe, expect, it } from 'vitest'
import { receiveShiftIncome, createManualIncome } from '@/features/income/incomeLogic'
import type { WorkShift } from '@/features/shifts/useShifts'
import type { OpContext, OpResult, WalletData } from '@/features/wallet/types'
import { createAccount, createExpense, emptyWallet, summarize, transfer } from '@/features/wallet/walletLogic'
import { monthOverview, monthlyFlow, recentActivity, shiftTimeline } from './dashboardLogic'

let n = 0
const ctx = (): OpContext => ({ newId: () => `id${++n}`, now: new Date('2026-11-23T10:00:00.000Z') })
const must = (r: OpResult): WalletData => { if (!r.ok) throw new Error(r.error); return r.data }
const shift = (over: Partial<WorkShift>): WorkShift => ({
  id: 's', date: '2026-11-10', start: '08:00', end: '17:00', breakMinutes: 60, place: '', hourlyRate: 25_000, ...over,
})

function setup() {
  let d = must(createAccount(emptyWallet(), { name: 'MB Bank', type: 'bank', balance: 1_000_000, color: 'sky', note: '' }, ctx()))
  d = must(createAccount(d, { name: 'MoMo', type: 'ewallet', balance: 0, color: 'blush', note: '' }, ctx()))
  return { d, mb: d.accounts[0]!, momo: d.accounts[1]! }
}

describe('Tổng quan – số liệu tháng', () => {
  const shifts = [shift({ id: 'a' }), shift({ id: 'b', date: '2026-11-20' }), shift({ id: 'c', date: '2026-10-05' })]

  it('counts only the selected month: 2 ca, 16 giờ, 400.000đ dự kiến', () => {
    const o = monthOverview(shifts, setup().d, '2026-11')
    expect(o.shiftCount).toBe(2)
    expect(o.workedMinutes).toBe(960)
    expect(o.shiftPay).toBe(400_000)
    expect(o.income).toEqual({ expected: 400_000, received: 0, pending: 400_000, count: 2 })
  })

  it('marking a shift received moves it from pending to received without double counting', () => {
    const { d, mb } = setup()
    const after = must(receiveShiftIncome(d, shifts[0]!, { accountId: mb.id, amount: 200_000, date: '2026-11-11', note: '' }, ctx()))
    const o = monthOverview(shifts, after, '2026-11')
    expect(o.income).toEqual({ expected: 400_000, received: 200_000, pending: 200_000, count: 2 })
    expect(summarize(after).total).toBe(1_200_000)
  })

  it('adds other income to the month total and reports it separately', () => {
    const d = must(createManualIncome(setup().d, { title: 'Dạy kèm', amount: 300_000, date: '2026-11-15', source: '', note: '' }, ctx()))
    const o = monthOverview(shifts, d, '2026-11')
    expect(o.income.expected).toBe(700_000)
    expect(o.otherIncome).toBe(300_000)
  })

  it('sums expenses of the month only', () => {
    const { d, mb } = setup()
    let x = must(createExpense(d, { accountId: mb.id, amount: 50_000, date: '2026-11-02', title: 'Ăn sáng', category: 'food', method: '', note: '' }, ctx()))
    x = must(createExpense(x, { accountId: mb.id, amount: 70_000, date: '2026-10-30', title: 'Xăng', category: 'food', method: '', note: '' }, ctx()))
    expect(monthOverview([], x, '2026-11').expense).toBe(50_000)
  })
})

describe('Tổng quan – biểu đồ thu chi', () => {
  it('uses received money and expenses per month; transfers are neither', () => {
    const { d, mb, momo } = setup()
    let x = must(receiveShiftIncome(d, shift({ id: 'a' }), { accountId: mb.id, amount: 200_000, date: '2026-11-11', note: '' }, ctx()))
    x = must(createExpense(x, { accountId: mb.id, amount: 80_000, date: '2026-09-03', title: 'Sách', category: 'food', method: '', note: '' }, ctx()))
    x = must(transfer(x, { fromAccountId: mb.id, toAccountId: momo.id, amount: 100_000, date: '2026-11-12', note: '' }, ctx()))
    const flow = monthlyFlow(x, '2026-11')
    expect(flow.map((f) => f.label)).toEqual(['T6', 'T7', 'T8', 'T9', 'T10', 'T11'])
    expect(flow.at(-1)).toMatchObject({ income: 200_000, expense: 0 })
    expect(flow[3]).toMatchObject({ income: 0, expense: 80_000 })
  })

  it('crosses the year boundary', () => {
    expect(monthlyFlow(emptyWallet(), '2027-02').map((f) => f.month)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02'])
  })
})

describe('Tổng quan – ca làm và giao dịch', () => {
  it('splits shifts into the last past one and upcoming ones from today', () => {
    const t = shiftTimeline([shift({ id: 'old', date: '2026-11-01' }), shift({ id: 'prev', date: '2026-11-22' }), shift({ id: 'today', date: '2026-11-23' }), shift({ id: 'next', date: '2026-11-25' })], '2026-11-23')
    expect(t.last?.id).toBe('prev')
    expect(t.upcoming.map((s) => s.id)).toEqual(['today', 'next'])
  })

  it('lists transfers with direction and income/expense with sign, newest first', () => {
    const { d, mb, momo } = setup()
    let x = must(transfer(d, { fromAccountId: mb.id, toAccountId: momo.id, amount: 100_000, date: '2026-11-12', note: '' }, ctx()))
    x = must(createExpense(x, { accountId: momo.id, amount: 30_000, date: '2026-11-13', title: 'Trà sữa', category: 'food', method: '', note: '' }, ctx()))
    const a = recentActivity(x)
    expect(a.map((i) => [i.kind, i.signedAmount])).toEqual([['expense', -30_000], ['transfer', 0]])
    expect(a[1]!.detail).toBe('MB Bank → MoMo')
  })
})
