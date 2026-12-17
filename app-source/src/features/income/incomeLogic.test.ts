import { describe, expect, it } from 'vitest'
import { formatMinutes, shiftPay, shiftWorkedMinutes } from '@/features/shifts/shiftPay'
import type { WorkShift } from '@/features/shifts/useShifts'
import type { OpContext, OpResult, WalletData } from '@/features/wallet/types'
import { balanceOf, createAccount, emptyWallet, transfer } from '@/features/wallet/walletLogic'
import {
  buildIncomeItems, createManualIncome, deleteManualIncome, receiveAllUnpaidShiftIncome, receiveManualIncome, receiveShiftIncome, summarizeIncome,
  undoReceipt, updateManualIncome, unpaidShiftsFingerprint,
} from './incomeLogic'

let n = 0
const ctx = (): OpContext => ({ newId: () => `id${++n}`, now: new Date('2026-11-23T10:00:00.000Z') })
const must = (r: OpResult): WalletData => { if (!r.ok) throw new Error(r.error); return r.data }
const shift = (over: Partial<WorkShift> = {}): WorkShift => ({
  id: 's1', date: '2026-11-24', start: '08:00', end: '17:00', breakMinutes: 60, place: 'Study space', hourlyRate: 25_000, ...over,
})
function wallet() {
  const d = must(createAccount(emptyWallet(), { name: 'MB Bank', type: 'bank', balance: 0, color: 'sky', note: '' }, ctx()))
  return { d, acc: d.accounts[0]! }
}

it('blocks bulk receipt if reviewed shifts or salary changed', () => {
  const { d, acc } = wallet()
  const input = { accountId: acc.id, date: '2026-11-25', note: '', expectedFingerprint: unpaidShiftsFingerprint([shift()]) }
  expect(receiveAllUnpaidShiftIncome(d, [shift({ hourlyRate: 30000 })], input, ctx()).ok).toBe(false)
  expect(receiveAllUnpaidShiftIncome(d, [shift(), shift({ id: 'new' })], input, ctx()).ok).toBe(false)
  const next = must(receiveAllUnpaidShiftIncome(d, [shift()], input, ctx()))
  expect(balanceOf(acc.id, next.movements)).toBe(200000)
  expect(receiveAllUnpaidShiftIncome(next, [shift()], input, ctx()).ok).toBe(false)
})

describe('Tiền công dự kiến từ ca làm', () => {
  it('subtracts the unpaid break: 08:00–17:00 with 60 min break at 25.000đ/h = 200.000đ', () => {
    expect(shiftWorkedMinutes(shift())).toBe(480)
    expect(shiftPay(shift())).toBe(200_000)
  })
  it('pays partial hours exactly: 7h30 at 25.000đ/h = 187.500đ', () => {
    expect(shiftPay(shift({ start: '08:00', end: '16:00', breakMinutes: 30 }))).toBe(187_500)
    expect(formatMinutes(450)).toBe('7 giờ 30 phút')
  })

  it('creates exactly one expected income per shift and follows edits and deletes', () => {
    const { d } = wallet()
    const items = buildIncomeItems([shift(), shift({ id: 's2', date: '2026-11-25' })], d)
    expect(items.filter((i) => i.origin === 'shift')).toHaveLength(2)
    const edited = buildIncomeItems([shift({ end: '18:00' })], d)
    expect(edited[0]?.expected).toBe(225_000)
    expect(buildIncomeItems([], d)).toHaveLength(0)
  })
})

describe('Nhận tiền công', () => {
  it('does not add money to the wallet until marked as received', () => {
    const { d, acc } = wallet()
    buildIncomeItems([shift()], d)
    expect(balanceOf(acc.id, d.movements)).toBe(0)
  })

  it('adds the actual amount to the chosen account when marked received', () => {
    const { d, acc } = wallet()
    const after = must(receiveShiftIncome(d, shift(), { accountId: acc.id, amount: 210_000, date: '2026-11-30', note: '' }, ctx()))
    expect(balanceOf(acc.id, after.movements)).toBe(210_000)
    const [item] = buildIncomeItems([shift()], after)
    expect(item?.expected).toBe(200_000)
    expect(item?.receipt?.amount).toBe(210_000)
  })

  it('never records the same shift as received twice', () => {
    const { d, acc } = wallet()
    const once = must(receiveShiftIncome(d, shift(), { accountId: acc.id, amount: 200_000, date: '2026-11-30', note: '' }, ctx()))
    expect(receiveShiftIncome(once, shift(), { accountId: acc.id, amount: 200_000, date: '2026-11-30', note: '' }, ctx()))
      .toEqual({ ok: false, error: 'Ca làm này đã được đánh dấu là đã nhận.' })
  })

  it('receives every unpaid shift, including future-dated shifts, once and skips shifts already received', () => {
    const { d, acc } = wallet()
    const first = shift()
    const second = shift({ id: 's2', date: '2026-11-25' })
    const future = shift({ id: 'future', date: '2026-12-01' })
    const alreadyReceived = must(receiveShiftIncome(d, first, {
      accountId: acc.id, amount: 200_000, date: '2026-11-30', note: '',
    }, ctx()))

    const result = must(receiveAllUnpaidShiftIncome(
      alreadyReceived,
      [first, second, future],
      { accountId: acc.id, date: '2026-11-30', note: 'Nhận tiền nhiều ca làm' },
      ctx(),
    ))

    expect(balanceOf(acc.id, result.movements)).toBe(600_000)
    expect(result.movements.filter((movement) => movement.kind === 'income')).toHaveLength(3)
    expect(receiveAllUnpaidShiftIncome(
      result, [first, second, future], { accountId: acc.id, date: '2026-11-30', note: '' }, ctx(),
    )).toEqual({ ok: false, error: 'Không có ca chưa nhận tiền.' })
  })

  it('keeps received money when the shift is deleted, and drops unreceived ones', () => {
    const { d, acc } = wallet()
    const after = must(receiveShiftIncome(d, shift(), { accountId: acc.id, amount: 200_000, date: '2026-11-30', note: '' }, ctx()))
    const items = buildIncomeItems([], after)
    expect(items).toHaveLength(1)
    expect(items[0]?.origin).toBe('shift_deleted')
    expect(balanceOf(acc.id, after.movements)).toBe(200_000)
  })

  it('undoing a receipt removes the money, but not if it was already moved out', () => {
    let { d, acc } = wallet()
    d = must(createAccount(d, { name: 'MoMo', type: 'ewallet', balance: 0, color: 'lavender', note: '' }, ctx()))
    const momo = d.accounts[1]!
    const after = must(receiveShiftIncome(d, shift(), { accountId: acc.id, amount: 200_000, date: '2026-11-30', note: '' }, ctx()))
    const movementId = buildIncomeItems([shift()], after)[0]!.receipt!.movementId
    expect(balanceOf(acc.id, must(undoReceipt(after, movementId)).movements)).toBe(0)
    const moved = must(transfer(after, { fromAccountId: acc.id, toAccountId: momo.id, amount: 150_000, date: '2026-11-30', note: '' }, ctx()))
    expect(undoReceipt(moved, movementId).ok).toBe(false)
  })
})

describe('Thu nhập khác', () => {
  it('adds a manual income as pending and totals expected / received / pending', () => {
    const { d, acc } = wallet()
    const withIncome = must(createManualIncome(d, { title: 'Tiền tiêu vặt', amount: 2_000_000, date: '2026-11-15', source: 'Gia đình', note: '' }, ctx()))
    const incomeId = withIncome.incomes[0]!.id
    const received = must(receiveShiftIncome(withIncome, shift(), { accountId: acc.id, amount: 200_000, date: '2026-11-30', note: '' }, ctx()))
    const s = summarizeIncome(buildIncomeItems([shift()], received))
    expect(s).toEqual({ expected: 2_200_000, received: 200_000, pending: 2_000_000, count: 2 })
    const both = must(receiveManualIncome(received, incomeId, { accountId: acc.id, amount: 2_000_000, date: '2026-11-15', note: '' }, ctx()))
    expect(balanceOf(acc.id, both.movements)).toBe(2_200_000)
  })

  it('requires a title and a positive amount', () => {
    const { d } = wallet()
    expect(createManualIncome(d, { title: ' ', amount: 1, date: '2026-11-15', source: '', note: '' }, ctx()).ok).toBe(false)
    expect(createManualIncome(d, { title: 'A', amount: 0, date: '2026-11-15', source: '', note: '' }, ctx()).ok).toBe(false)
  })

  it('blocks deleting or re-pricing a manual income that was already received', () => {
    const { d, acc } = wallet()
    const withIncome = must(createManualIncome(d, { title: 'Freelance', amount: 500_000, date: '2026-11-15', source: '', note: '' }, ctx()))
    const id = withIncome.incomes[0]!.id
    const got = must(receiveManualIncome(withIncome, id, { accountId: acc.id, amount: 500_000, date: '2026-11-15', note: '' }, ctx()))
    expect(deleteManualIncome(got, id).ok).toBe(false)
    expect(updateManualIncome(got, id, { title: 'Freelance', amount: 600_000, date: '2026-11-15', source: '', note: '' }).ok).toBe(false)
  })
})

  it('creates one income item for a split-rate shift and updates its expected total after edits', () => {
    const { d, acc } = wallet()
    const split = shift({
      start: '19:00',
      end: '00:00',
      breakMinutes: 0,
      hourlyRate: 25_000,
      segments: [
        { start: '19:00', end: '22:00', hourlyRate: 25_000, breakMinutes: 0 },
        { start: '22:00', end: '00:00', hourlyRate: 35_000, breakMinutes: 0 },
      ],
    })
    const received = must(receiveShiftIncome(
      d,
      split,
      { accountId: acc.id, amount: 145_000, date: '2026-11-30', note: '' },
      ctx(),
    ))
    const edited = {
      ...split,
      segments: split.segments!.map((segment, index) =>
        index === 1 ? { ...segment, hourlyRate: 40_000 } : segment),
    }
    const items = buildIncomeItems([edited], received)
    expect(items).toHaveLength(1)
    expect(items[0]?.expected).toBe(155_000)
    expect(items[0]?.receipt?.amount).toBe(145_000)
    expect(received.movements.filter((movement) => movement.kind === 'income')).toHaveLength(1)
  })
