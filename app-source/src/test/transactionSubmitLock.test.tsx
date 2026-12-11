import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultCategories } from '@/features/expenses/categories'
import IncomeFormModal from '@/features/income/IncomeFormModal'
import ReceiveIncomeModal from '@/features/income/ReceiveIncomeModal'
import type { IncomeItem } from '@/features/income/incomeLogic'
import ExpenseModal from '@/features/wallet/ExpenseModal'
import TransferModal from '@/features/wallet/TransferModal'
import type { WalletAccount } from '@/features/wallet/types'

const cash: WalletAccount = {
  id: 'cash',
  name: 'Tiền mặt',
  type: 'cash',
  color: 'butter',
  note: '',
  createdAt: '2026-11-23T07:00:00.000Z',
  archivedAt: null,
}

const bank: WalletAccount = {
  ...cash,
  id: 'bank',
  name: 'Ngân hàng',
  type: 'bank',
  color: 'sky',
}

const incomeItem: IncomeItem = {
  key: 'shift:shift-1',
  origin: 'shift',
  title: 'Ca làm 23/11/2026',
  source: 'Ca làm',
  expected: 200_000,
  date: '2026-11-23',
  note: '',
  shift: {
    id: 'shift-1',
    date: '2026-11-23',
    start: '08:00',
    end: '12:00',
    breakMinutes: 0,
    place: 'Quán Mây',
    hourlyRate: 50_000,
  },
  income: null,
  receipt: null,
}

const submitRepeatedly = (buttonName: string) => {
  const button = screen.getByRole('button', { name: buttonName })
  const form = button.closest('form')
  expect(form).not.toBeNull()
  for (let index = 0; index < 10; index += 1) {
    fireEvent.submit(form!)
  }
}

beforeEach(() => {
  localStorage.clear()
})

describe('transaction form submit locks', () => {
  it('creates one manual income for repeated submits', () => {
    const submit = vi.fn(async () => null)
    render(
      <IncomeFormModal
        income={null}
        received={false}
        onClose={vi.fn()}
        onSubmit={submit}
      />,
    )

    submitRepeatedly('Thêm thu nhập')
    expect(submit).toHaveBeenCalledOnce()
  })

  it('records one received-income movement for repeated confirmations', () => {
    const submit = vi.fn(async () => null)
    render(
      <ReceiveIncomeModal
        item={incomeItem}
        accounts={[cash]}
        balances={{ cash: 0 }}
        onClose={vi.fn()}
        onSubmit={submit}
      />,
    )

    submitRepeatedly('Xác nhận đã nhận')
    expect(submit).toHaveBeenCalledOnce()
  })

  it('creates one expense debit for repeated submits', () => {
    const submit = vi.fn(async () => null)
    render(
      <ExpenseModal
        accounts={[cash]}
        categories={defaultCategories()}
        balances={{ cash: 500_000 }}
        onClose={vi.fn()}
        onSubmit={submit}
      />,
    )

    submitRepeatedly('Ghi chi tiêu')
    expect(submit).toHaveBeenCalledOnce()
  })

  it('creates one transfer for repeated submits', () => {
    const submit = vi.fn(async () => null)
    render(
      <TransferModal
        accounts={[cash, bank]}
        balances={{ cash: 500_000, bank: 0 }}
        defaultFromId="cash"
        onClose={vi.fn()}
        onSubmit={submit}
      />,
    )

    submitRepeatedly('Chuyển tiền')
    expect(submit).toHaveBeenCalledOnce()
  })

  it('unlocks a transaction form after failure and allows retry', async () => {
    const submit = vi.fn()
      .mockResolvedValueOnce('Không lưu được.')
      .mockResolvedValueOnce(null)
    render(
      <TransferModal
        accounts={[cash, bank]}
        balances={{ cash: 500_000, bank: 0 }}
        defaultFromId="cash"
        onClose={vi.fn()}
        onSubmit={submit}
      />,
    )

    fireEvent.submit(screen.getByRole('button', { name: 'Chuyển tiền' }).closest('form')!)
    expect(await screen.findByRole('alert')).toHaveTextContent('Không lưu được.')
    fireEvent.submit(screen.getByRole('button', { name: 'Chuyển tiền' }).closest('form')!)
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
  })
})
