import { describe, expect, it } from 'vitest'
import {
  balanceOf, createAccount, createExpense, deleteExpense, emptyWallet, historyFor, summarize, updateExpense, archiveAccount,
  type ExpenseInput,
} from '@/features/wallet/walletLogic'
import type { AccountInput, OpContext, OpResult, WalletData } from '@/features/wallet/types'
import { emptyFilter, expenseRows, expenseStats, filterExpenses, isFiltering } from './expenseLogic'

let n = 0
const ctx = (iso = '2026-11-23T10:00:00.000Z'): OpContext => ({ newId: () => `id${++n}`, now: new Date(iso) })
const acc = (name: string, balance: number): AccountInput => ({ name, type: 'bank', balance, color: 'sage', note: '' })
const must = (r: OpResult): WalletData => {
  if (!r.ok) throw new Error(r.error)
  return r.data
}
const exp = (accountId: string, amount: number, over: Partial<ExpenseInput> = {}): ExpenseInput => ({
  title: 'Ăn trưa', amount, category: 'food', date: '2026-11-23', accountId, method: '', note: '', ...over,
})

/** MB Bank 1.000.000đ, Tiền mặt 300.000đ */
function setup() {
  let d = must(createAccount(emptyWallet(), acc('MB Bank', 1_000_000), ctx()))
  d = must(createAccount(d, acc('Tiền mặt', 300_000), ctx()))
  const [mb, cash] = d.accounts
  return { d, mb: mb!, cash: cash! }
}
const lastExpenseId = (d: WalletData) => d.movements.filter((m) => m.kind === 'expense').at(-1)!.id

describe('Chi tiêu – thêm', () => {
  it('a valid expense lowers the paying account and total assets', () => {
    const { d, mb } = setup()
    const after = must(createExpense(d, exp(mb.id, 150_000), ctx()))
    expect(balanceOf(mb.id, after.movements)).toBe(850_000)
    expect(summarize(after).total).toBe(1_150_000)
  })

  it('refuses an expense above the balance', () => {
    const { d, cash } = setup()
    expect(createExpense(d, exp(cash.id, 300_001), ctx())).toEqual({ ok: false, error: 'Số dư Tiền mặt không đủ (hiện có 300.000đ).' })
  })

  it('refuses an expense with no account chosen', () => {
    const { d } = setup()
    expect(createExpense(d, exp('', 10_000), ctx())).toEqual({ ok: false, error: 'Vui lòng chọn tài khoản thanh toán.' })
  })
})

describe('Chi tiêu – sửa', () => {
  it('editing on the same account only applies the difference', () => {
    const { d, mb } = setup()
    const a = must(createExpense(d, exp(mb.id, 200_000), ctx()))
    const b = must(updateExpense(a, lastExpenseId(a), exp(mb.id, 250_000, { title: 'Ăn tối', note: 'với bạn' })))
    expect(balanceOf(mb.id, b.movements)).toBe(750_000)
    expect(b.movements.filter((m) => m.kind === 'expense')).toHaveLength(1)
  })

  it('switching account refunds the old account and charges the new one', () => {
    const { d, mb, cash } = setup()
    const a = must(createExpense(d, exp(mb.id, 200_000), ctx()))
    const b = must(updateExpense(a, lastExpenseId(a), exp(cash.id, 100_000)))
    expect(balanceOf(mb.id, b.movements)).toBe(1_000_000)
    expect(balanceOf(cash.id, b.movements)).toBe(200_000)
  })

  it('may raise the amount up to balance + old amount, not beyond', () => {
    const { d, cash } = setup()
    const a = must(createExpense(d, exp(cash.id, 100_000), ctx()))
    expect(updateExpense(a, lastExpenseId(a), exp(cash.id, 300_000)).ok).toBe(true)
    expect(updateExpense(a, lastExpenseId(a), exp(cash.id, 300_001))).toEqual({ ok: false, error: 'Số dư Tiền mặt không đủ (hiện có 300.000đ).' })
  })

  it('saving the same edit twice charges only once', () => {
    const { d, mb } = setup()
    const a = must(createExpense(d, exp(mb.id, 100_000), ctx()))
    const id = lastExpenseId(a)
    const once = must(updateExpense(a, id, exp(mb.id, 400_000)))
    const twice = must(updateExpense(once, id, exp(mb.id, 400_000)))
    expect(balanceOf(mb.id, twice.movements)).toBe(600_000)
  })
})

describe('Chi tiêu – xoá', () => {
  it('deleting refunds the paying account exactly once', () => {
    const { d, mb } = setup()
    const a = must(createExpense(d, exp(mb.id, 120_000), ctx()))
    const id = lastExpenseId(a)
    const b = must(deleteExpense(a, id))
    expect(balanceOf(mb.id, b.movements)).toBe(1_000_000)
    expect(deleteExpense(b, id)).toEqual({ ok: false, error: 'Không tìm thấy khoản chi tiêu.' })
  })

  it('history balance-after stays consistent after edit and delete', () => {
    const { d, mb } = setup()
    let w = must(createExpense(d, exp(mb.id, 100_000), ctx()))
    w = must(createExpense(w, exp(mb.id, 50_000, { title: 'Cà phê' }), ctx('2026-11-23T11:00:00.000Z')))
    w = must(updateExpense(w, lastExpenseId(w), exp(mb.id, 70_000, { title: 'Cà phê' })))
    expect(historyFor(mb.id, w)[0]!.balanceAfter).toBe(830_000)
    expect(balanceOf(mb.id, w.movements)).toBe(830_000)
  })
})

describe('Chi tiêu – thống kê, tìm kiếm, lọc, sắp xếp', () => {
  function sample() {
    const { d, mb, cash } = setup()
    let w = must(createExpense(d, exp(mb.id, 100_000, { title: 'Ăn trưa', date: '2026-11-23' }), ctx()))
    w = must(createExpense(w, exp(cash.id, 40_000, { title: 'Grab', category: 'transport', date: '2026-11-23', note: 'đi làm' }), ctx()))
    w = must(createExpense(w, exp(mb.id, 300_000, { title: 'Tiền điện', category: 'bills', date: '2026-11-05' }), ctx()))
    w = must(createExpense(w, exp(mb.id, 90_000, { title: 'Bún bò', date: '2026-10-30' }), ctx()))
    return { w, mb, cash }
  }

  it('totals today, this month, all-time count and the top category of the month', () => {
    const s = expenseStats(sample().w, '2026-11-23')
    expect(s.today).toBe(140_000)
    expect(s.todayCount).toBe(2)
    expect(s.month).toBe(440_000)
    expect(s.monthCount).toBe(3)
    expect(s.totalCount).toBe(4)
    expect(s.topCategory?.id).toBe('bills')
  })

  it('month stats follow the chosen month', () => {
    const s = expenseStats(sample().w, '2026-11-23', 5, '2026-10')
    expect(s.month).toBe(90_000)
    expect(s.topCategory?.id).toBe('food')
  })

  it('searches without accents across title, category, note and account', () => {
    const rows = expenseRows(sample().w)
    const titles = (q: string) => filterExpenses(rows, { ...emptyFilter(), query: q }).map((r) => r.expense.title)
    expect(titles('an trua')).toEqual(['Ăn trưa'])
    expect(titles('di chuyen')).toEqual(['Grab'])
    expect(titles('di lam')).toEqual(['Grab'])
    expect(titles('tien mat')).toEqual(['Grab'])
  })

  it('combines category, account and date filters', () => {
    const { w, mb } = sample()
    const rows = expenseRows(w)
    const f = { ...emptyFilter(), category: 'food', accountId: mb.id, from: '2026-11-01', to: '2026-11-30' }
    expect(filterExpenses(rows, f).map((r) => r.expense.title)).toEqual(['Ăn trưa'])
    expect(isFiltering(f)).toBe(true)
    expect(isFiltering(emptyFilter())).toBe(false)
    expect(filterExpenses(rows, emptyFilter())).toHaveLength(4)
  })

  it('sorts by date and by amount', () => {
    const rows = expenseRows(sample().w)
    const amounts = (sort: 'amount_asc' | 'amount_desc' | 'date_asc') => filterExpenses(rows, { ...emptyFilter(), sort }).map((r) => r.expense.amount)
    expect(amounts('amount_desc')).toEqual([300_000, 100_000, 90_000, 40_000])
    expect(amounts('amount_asc')).toEqual([40_000, 90_000, 100_000, 300_000])
    expect(amounts('date_asc')[0]).toBe(90_000)
  })

  it('keeps expenses of a hidden account in the list', () => {
    const { d, cash } = setup()
    let w = must(createExpense(d, exp(cash.id, 300_000), ctx()))
    w = must(archiveAccount(w, cash.id, ctx()))
    expect(expenseRows(w)[0]).toMatchObject({ accountName: 'Tiền mặt', accountArchived: true })
  })
})
