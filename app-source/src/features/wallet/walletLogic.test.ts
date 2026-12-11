import { describe, expect, it } from 'vitest'
import {
  adjustBalance, archiveAccount, balanceOf, createAccount, deleteAccount, emptyWallet, formatMoney, formatMoneyInput,
  createExpense, deleteExpense, historyFor, parseMoney, removalPlan, restoreAccount, summarize, transfer, updateAccount,
} from './walletLogic'
import type { AccountInput, OpContext, OpResult, WalletData } from './types'

let n = 0
const ctx = (iso = '2026-11-23T10:00:00.000Z'): OpContext => ({ newId: () => `id${++n}`, now: new Date(iso) })
const input = (over: Partial<AccountInput> = {}): AccountInput => ({ name: 'Ví', type: 'cash', balance: 0, color: 'sage', note: '', ...over })
const tf = (from: string, to: string, amount: number) => ({ fromAccountId: from, toAccountId: to, amount, date: '2026-11-23', note: '' })

function must(r: OpResult): WalletData {
  if (!r.ok) throw new Error(r.error)
  return r.data
}

/** Ví dụ trong yêu cầu: MB Bank 5.000.000đ, Tiền mặt 500.000đ, MoMo 200.000đ. */
function setup() {
  let d = must(createAccount(emptyWallet(), input({ name: 'MB Bank', type: 'bank', balance: 5_000_000 }), ctx()))
  d = must(createAccount(d, input({ name: 'Tiền mặt', type: 'cash', balance: 500_000 }), ctx()))
  d = must(createAccount(d, input({ name: 'MoMo', type: 'ewallet', balance: 200_000 }), ctx()))
  const [mb, cash, momo] = d.accounts
  return { d, mb: mb!, cash: cash!, momo: momo! }
}

describe('Ví & tài khoản – tạo tài khoản', () => {
  it('requires a name and a type', () => {
    expect(createAccount(emptyWallet(), input({ name: '   ' }), ctx())).toEqual({ ok: false, error: 'Vui lòng nhập tên tài khoản.' })
    expect(createAccount(emptyWallet(), input({ type: '' }), ctx())).toEqual({ ok: false, error: 'Vui lòng chọn loại tài khoản.' })
  })

  it('accepts an initial balance of 0đ', () => {
    const d = must(createAccount(emptyWallet(), input({ balance: 0 }), ctx()))
    expect(balanceOf(d.accounts[0]!.id, d.movements)).toBe(0)
  })

  it('rejects a negative initial balance', () => {
    expect(createAccount(emptyWallet(), input({ balance: -1 }), ctx())).toEqual({ ok: false, error: 'Số dư ban đầu không được âm.' })
  })

  it('totals by type and allows several accounts of the same type', () => {
    let { d } = setup()
    d = must(createAccount(d, input({ name: 'Vietcombank', type: 'bank', balance: 1_000_000 }), ctx()))
    const s = summarize(d)
    expect(s.count).toBe(4)
    expect(s.total).toBe(6_700_000)
    expect(s.byType).toEqual({ cash: 500_000, bank: 6_000_000, ewallet: 200_000, other: 0 })
  })
})

describe('Ví & tài khoản – chỉnh sửa', () => {
  it('editing name, type, colour or note never changes balance or history', () => {
    const { d, mb } = setup()
    const after = must(updateAccount(d, mb.id, { name: 'MB Bank lương', type: 'other', color: 'blush', note: 'Nhận lương' }))
    expect(balanceOf(mb.id, after.movements)).toBe(5_000_000)
    expect(after.movements).toEqual(d.movements)
    expect(after.accounts[0]).toMatchObject({ name: 'MB Bank lương', type: 'other', color: 'blush', note: 'Nhận lương' })
  })

  it('records an explicit balance adjustment in history', () => {
    const { d, cash } = setup()
    const after = must(adjustBalance(d, cash.id, 350_000, 'Đếm lại tiền', ctx('2026-11-24T08:00:00.000Z')))
    expect(balanceOf(cash.id, after.movements)).toBe(350_000)
    const [latest, first] = historyFor(cash.id, after)
    expect(latest).toMatchObject({ kind: 'adjustment', amountOut: 150_000, amountIn: 0, balanceAfter: 350_000, note: 'Đếm lại tiền' })
    expect(first).toMatchObject({ kind: 'opening', amountIn: 500_000, balanceAfter: 500_000 })
  })

  it('rejects adjusting to a negative balance', () => {
    const { d, cash } = setup()
    expect(adjustBalance(d, cash.id, -1, '', ctx())).toEqual({ ok: false, error: 'Số dư mới không được âm.' })
  })
})

describe('Ví & tài khoản – chuyển tiền', () => {
  it('moves 1.000.000đ from MB Bank to MoMo and keeps the total unchanged', () => {
    const { d, mb, momo } = setup()
    const after = must(transfer(d, tf(mb.id, momo.id, 1_000_000), ctx()))
    expect(balanceOf(mb.id, after.movements)).toBe(4_000_000)
    expect(balanceOf(momo.id, after.movements)).toBe(1_200_000)
    expect(summarize(after).total).toBe(summarize(d).total)
  })

  it('stores a transfer as one record so both balances change together', () => {
    const { d, mb, momo } = setup()
    const after = must(transfer(d, tf(mb.id, momo.id, 1_000_000), ctx()))
    expect(after.movements.length - d.movements.length).toBe(1)
  })

  it('logs direction and counterpart on both sides', () => {
    const { d, mb, momo } = setup()
    const after = must(transfer(d, tf(mb.id, momo.id, 1_000_000), ctx()))
    expect(historyFor(mb.id, after)[0]).toMatchObject({ kind: 'transfer_out', title: 'Chuyển đến MoMo', amountOut: 1_000_000 })
    expect(historyFor(momo.id, after)[0]).toMatchObject({ kind: 'transfer_in', title: 'Nhận từ MB Bank', amountIn: 1_000_000 })
  })

  it('rejects the same source and target', () => {
    const { d, mb } = setup()
    expect(transfer(d, tf(mb.id, mb.id, 1), ctx())).toEqual({ ok: false, error: 'Tài khoản nguồn và tài khoản nhận phải khác nhau.' })
  })

  it('rejects an amount of 0', () => {
    const { d, mb, momo } = setup()
    expect(transfer(d, tf(mb.id, momo.id, 0), ctx())).toEqual({ ok: false, error: 'Số tiền chuyển phải lớn hơn 0.' })
  })

  it('rejects more than the source balance', () => {
    const { d, mb, momo } = setup()
    expect(transfer(d, tf(momo.id, mb.id, 200_001), ctx())).toEqual({ ok: false, error: 'Số dư tài khoản nguồn không đủ.' })
  })
})

describe('Ví & tài khoản – xoá', () => {
  it('blocks removing an account that still has money', () => {
    const { d, cash } = setup()
    expect(removalPlan(d, cash.id)).toBe('blocked')
    expect(deleteAccount(d, cash.id).ok).toBe(false)
    expect(archiveAccount(d, cash.id, ctx()).ok).toBe(false)
  })

  it('hides (not deletes) an emptied account that has history, keeping all records', () => {
    const { d, cash, mb } = setup()
    const emptied = must(transfer(d, tf(cash.id, mb.id, 500_000), ctx()))
    expect(removalPlan(emptied, cash.id)).toBe('archive')
    expect(deleteAccount(emptied, cash.id).ok).toBe(false)
    const hidden = must(archiveAccount(emptied, cash.id, ctx()))
    expect(hidden.movements).toEqual(emptied.movements)
    expect(summarize(hidden).count).toBe(2)
    expect(balanceOf(mb.id, hidden.movements)).toBe(5_500_000)
    expect(historyFor(cash.id, hidden)).toHaveLength(2)
    expect(must(restoreAccount(hidden, cash.id)).accounts.find((a) => a.id === cash.id)?.archivedAt).toBeNull()
  })

  it('rejects transfers to a hidden account', () => {
    const { d, cash, mb } = setup()
    const hidden = must(archiveAccount(must(transfer(d, tf(cash.id, mb.id, 500_000), ctx())), cash.id, ctx()))
    expect(transfer(hidden, tf(mb.id, cash.id, 1), ctx())).toEqual({ ok: false, error: 'Không tìm thấy tài khoản nhận.' })
  })

  it('permanently deletes only an unused 0đ account', () => {
    const d = must(createAccount(emptyWallet(), input({ balance: 0 }), ctx()))
    const id = d.accounts[0]!.id
    expect(removalPlan(d, id)).toBe('delete')
    expect(must(deleteAccount(d, id)).accounts).toHaveLength(0)
  })
})

describe('Ví & tài khoản – sẵn sàng cho Thu nhập / Chi tiêu', () => {
  it('adds income and subtracts expenses from the chosen account', () => {
    const { d, mb } = setup()
    const withFlows: WalletData = {
      ...d,
      movements: [
        ...d.movements,
        { id: 'i1', kind: 'income', accountId: mb.id, amount: 700_000, category: 'Lương ca', source: { type: 'shift', shiftId: 's1' }, date: '2026-11-24', createdAt: '2026-11-24T00:00:00.000Z', note: '' },
        { id: 'e1', kind: 'expense', accountId: mb.id, amount: 200_000, title: 'Ăn trưa', category: 'food', method: '', source: { type: 'manual' }, date: '2026-11-25', createdAt: '2026-11-25T00:00:00.000Z', note: '' },
      ],
    }
    expect(balanceOf(mb.id, withFlows.movements)).toBe(5_500_000)
  })
})

describe('Ví & tài khoản – định dạng tiền', () => {
  it('shows money as 1.500.000đ without rounding', () => {
    expect(formatMoney(1_500_000)).toBe('1.500.000đ')
    expect(formatMoney(1_234_567)).toBe('1.234.567đ')
    expect(formatMoney(0)).toBe('0đ')
  })

  it('parses dotted input', () => {
    expect(parseMoney('5.000.000')).toBe(5_000_000)
    expect(formatMoneyInput('5000000')).toBe('5.000.000')
  })
})

describe('Chi tiêu – ghi nhanh từ Tổng quan', () => {
  const exp = (accountId: string, amount: number) => ({ accountId, amount, date: '2026-11-23', title: 'Ăn trưa', category: 'food', method: '' as const, note: '' })

  it('deducts the expense from the paying account and lowers total assets', () => {
    const { d, mb } = setup()
    const after = must(createExpense(d, exp(mb.id, 150_000), ctx()))
    expect(balanceOf(mb.id, after.movements)).toBe(4_850_000)
    expect(summarize(after).total).toBe(5_550_000)
  })

  it('refuses an expense larger than the account balance', () => {
    const { d, momo } = setup()
    expect(createExpense(d, exp(momo.id, 200_001), ctx())).toEqual({ ok: false, error: 'Số dư MoMo không đủ (hiện có 200.000đ).' })
  })

  it('refuses a zero amount', () => {
    const { d, mb } = setup()
    expect(createExpense(d, exp(mb.id, 0), ctx())).toEqual({ ok: false, error: 'Số tiền phải lớn hơn 0.' })
  })

  it('deleting an expense puts the money back', () => {
    const { d, cash } = setup()
    const after = must(createExpense(d, exp(cash.id, 100_000), ctx()))
    const id = after.movements.at(-1)!.id
    expect(balanceOf(cash.id, must(deleteExpense(after, id)).movements)).toBe(500_000)
  })
})
