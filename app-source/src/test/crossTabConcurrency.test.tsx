import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultCategories } from '@/features/expenses/categories'
import { createManualIncome, receiveShiftIncome } from '@/features/income/incomeLogic'
import {
  SHIFT_STORAGE_KEY,
  readShifts,
  type WorkShift,
} from '@/features/shifts/shiftStorage'
import { useShifts, type ShiftInput } from '@/features/shifts/useShifts'
import {
  WALLET_STORAGE_KEY,
  readWallet,
} from '@/features/wallet/walletStorage'
import { balanceOf, createExpense } from '@/features/wallet/walletLogic'
import type { WalletData } from '@/features/wallet/types'
import { useWallet } from '@/features/wallet/useWallet'
import {
  APP_BACKUP_VERSION,
  restoreAppBackup,
} from '@/lib/appBackup'
import {
  DATA_WRITE_LOCK,
  STORAGE_CONFLICT_ERROR,
  withDataWriteLock,
} from '@/lib/storageConcurrency'

class QueuedLockManager {
  private tails = new Map<string, Promise<unknown>>()

  request<T>(
    name: string,
    _options: LockOptions,
    callback: (lock: Lock | null) => T | PromiseLike<T>,
  ): Promise<T> {
    const previous = this.tails.get(name) ?? Promise.resolve()
    const result = previous.then(() =>
      callback({ name, mode: 'exclusive' } as Lock))
    this.tails.set(name, result.then(() => undefined, () => undefined))
    return result
  }
}

const installLocks = () => {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: new QueuedLockManager(),
  })
}

const removeLocks = () => {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: undefined,
  })
}

const cash = {
  id: 'cash',
  name: 'Tiền mặt',
  type: 'cash' as const,
  color: 'butter' as const,
  note: '',
  createdAt: '2026-11-23T07:00:00.000Z',
  archivedAt: null,
}

const bank = {
  ...cash,
  id: 'bank',
  name: 'Ngân hàng',
  type: 'bank' as const,
  color: 'sky' as const,
}

const walletWithBalance = (): WalletData => ({
  version: 4,
  accounts: [cash, bank],
  movements: [{
    id: 'opening',
    kind: 'opening',
    accountId: cash.id,
    amount: 500_000,
    date: '2026-11-23',
    createdAt: '2026-11-23T07:00:00.000Z',
    note: '',
  }],
  incomes: [],
  categories: defaultCategories(),
})

const shift = (overrides: Partial<WorkShift> = {}): WorkShift => ({
  id: 'shift-1',
  date: '2026-11-23',
  start: '08:00',
  end: '12:00',
  breakMinutes: 0,
  place: 'Quán Mây',
  hourlyRate: 50_000,
  ...overrides,
})

const shiftInput = (overrides: Partial<ShiftInput> = {}): ShiftInput => ({
  date: '2026-11-23',
  start: '08:00',
  end: '12:00',
  breakMinutes: 0,
  place: 'Quán Mây',
  hourlyRate: 50_000,
  ...overrides,
})

const backup = (wallet: WalletData, shifts: WorkShift[] = []) => JSON.stringify({
  app: 'vi-may',
  version: APP_BACKUP_VERSION,
  createdAt: '2026-11-23T13:00:00.000Z',
  shifts,
  wallet,
  deletedShiftIds: [],
})

const inAct = async <T,>(operation: () => Promise<T>): Promise<T> => {
  let value!: T
  await act(async () => {
    value = await operation()
  })
  return value
}

beforeEach(() => {
  localStorage.clear()
  installLocks()
})

afterEach(() => {
  vi.restoreAllMocks()
  removeLocks()
})

describe('global Web Lock', () => {
  it('serializes requests and releases after completion', async () => {
    const order: string[] = []
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })

    const first = withDataWriteLock(async () => {
      order.push('first:start')
      await gate
      order.push('first:end')
    })
    const second = withDataWriteLock(() => {
      order.push('second')
    })

    await Promise.resolve()
    expect(order).toEqual(['first:start'])
    release()
    await Promise.all([first, second])
    expect(order).toEqual(['first:start', 'first:end', 'second'])
  })

  it('releases the lock after an exception', async () => {
    await expect(withDataWriteLock(() => {
      throw new Error('failed')
    })).rejects.toThrow('failed')
    await expect(withDataWriteLock(() => 'next')).resolves.toBe('next')
  })
})

describe('concurrent Wallet mutations', () => {
  it('preserves an expense and manual income started together', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    const first = renderHook(() => useWallet())
    const second = renderHook(() => useWallet())
    await waitFor(() => expect(first.result.current.ready && second.result.current.ready).toBe(true))

    await act(async () => {
      await Promise.all([
        first.result.current.addExpense({
          title: 'Ăn trưa',
          amount: 50_000,
          category: 'food',
          date: '2026-11-23',
          accountId: cash.id,
          method: 'cash',
          note: '',
        }),
        second.result.current.apply(
          (data, ctx) => createManualIncome(data, {
            title: 'Freelance',
            amount: 200_000,
            date: '2026-11-23',
            source: '',
            note: '',
          }, ctx),
          { retryOnConflict: true },
        ),
      ])
    })

    const final = readWallet().data
    expect(final.movements.some((movement) => movement.kind === 'expense')).toBe(true)
    expect(final.incomes.some((income) => income.title === 'Freelance')).toBe(true)
    expect(balanceOf(cash.id, final.movements)).toBe(450_000)
  })

  it('preserves a transfer and expense with correct derived balances', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    const first = renderHook(() => useWallet())
    const second = renderHook(() => useWallet())

    await act(async () => {
      await Promise.all([
        first.result.current.transfer({
          fromAccountId: cash.id,
          toAccountId: bank.id,
          amount: 100_000,
          date: '2026-11-23',
          note: '',
        }),
        second.result.current.addExpense({
          title: 'Ăn trưa',
          amount: 50_000,
          category: 'food',
          date: '2026-11-23',
          accountId: cash.id,
          method: '',
          note: '',
        }),
      ])
    })

    const final = readWallet().data
    expect(final.movements.filter((movement) => movement.kind === 'transfer')).toHaveLength(1)
    expect(final.movements.filter((movement) => movement.kind === 'expense')).toHaveLength(1)
    expect(balanceOf(cash.id, final.movements)).toBe(350_000)
    expect(balanceOf(bank.id, final.movements)).toBe(100_000)
  })

  it('creates one shift receipt and preserves a concurrent expense', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([shift()]))
    const first = renderHook(() => useWallet())
    const second = renderHook(() => useWallet())
    const third = renderHook(() => useWallet())
    const receive = (wallet: ReturnType<typeof useWallet>) =>
      wallet.applyWithShifts((data, shifts, ctx) =>
        receiveShiftIncome(data, shifts[0]!, {
          accountId: cash.id,
          amount: 200_000,
          date: '2026-11-23',
          note: '',
        }, ctx), { retryOnConflict: true })

    const results = await act(async () => Promise.all([
      receive(first.result.current),
      receive(second.result.current),
      third.result.current.addExpense({
        title: 'Cà phê',
        amount: 30_000,
        category: 'food',
        date: '2026-11-23',
        accountId: cash.id,
        method: '',
        note: '',
      }),
    ]))

    expect(results.filter((result) => result === null)).toHaveLength(2)
    const final = readWallet().data
    expect(final.movements.filter((movement) => movement.kind === 'income')).toHaveLength(1)
    expect(final.movements.filter((movement) => movement.kind === 'expense')).toHaveLength(1)
  })
})

describe('concurrent Shift mutations and A3', () => {
  it('preserves two different shifts added concurrently', async () => {
    const first = renderHook(() => useShifts())
    const second = renderHook(() => useShifts())

    const results = await act(async () => Promise.all([
      first.result.current.addShift(shiftInput({ date: '2026-11-23' })),
      second.result.current.addShift(shiftInput({
        date: '2026-11-24',
        place: 'Tiệm Mây',
      })),
    ]))

    expect(results.every((result) => result.saved)).toBe(true)
    expect(readShifts().data).toHaveLength(2)
  })

  it('preserves an edit and unrelated add', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([shift()]))
    const first = renderHook(() => useShifts())
    const second = renderHook(() => useShifts())

    await act(async () => {
      await Promise.all([
        first.result.current.updateShift(shift().id, shiftInput({ place: 'Đã sửa' })),
        second.result.current.addShift(shiftInput({
          date: '2026-11-24',
          place: 'Ca mới',
        })),
      ])
    })

    expect(readShifts().data).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: shift().id, place: 'Đã sửa' }),
      expect.objectContaining({ place: 'Ca mới' }),
    ]))
  })

  it('rechecks and refreshes overlaps before confirmed save', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([shift()]))
    const tab = renderHook(() => useShifts())
    const input = shiftInput({
      start: '10:00',
      end: '14:00',
      place: 'Ca đang thêm',
    })

    const first = await inAct(() => tab.result.current.addShift(input))
    expect(first.saved).toBe(false)
    expect(first.overlaps).toHaveLength(1)

    const other = await inAct(() => tab.result.current.addShift(
      shiftInput({
        start: '09:00',
        end: '11:00',
        place: 'Ca từ tab khác',
      }),
      [shift()],
    ))
    expect(other.saved).toBe(true)

    const changed = await inAct(() => tab.result.current.addShift(input, first.overlaps))
    expect(changed.saved).toBe(false)
    expect(changed.overlaps).toHaveLength(2)

    const confirmed = await inAct(() => tab.result.current.addShift(input, changed.overlaps))
    expect(confirmed.saved).toBe(true)
    expect(readShifts().data).toHaveLength(3)
  })
})

describe('restore concurrency', () => {
  it('holds the global lock across restore so a following mutation reads restored data', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    localStorage.setItem(SHIFT_STORAGE_KEY, '[]')
    const tab = renderHook(() => useWallet())

    const [restoreIssue, expenseIssue] = await act(async () => Promise.all([
      restoreAppBackup(backup(walletWithBalance())),
      tab.result.current.addExpense({
        title: 'Sau restore',
        amount: 50_000,
        category: 'food',
        date: '2026-11-23',
        accountId: cash.id,
        method: '',
        note: '',
      }),
    ]))

    expect(restoreIssue).toBeNull()
    expect(expenseIssue).toBeNull()
    expect(readWallet().data.movements.some((movement) =>
      movement.kind === 'expense' && movement.title === 'Sau restore')).toBe(true)
  })

  it('rolls back before releasing the lock, then allows the next mutation', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    localStorage.setItem(SHIFT_STORAGE_KEY, '[]')
    const originalSetItem = Storage.prototype.setItem
    let failWalletOnce = true
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === WALLET_STORAGE_KEY && failWalletOnce) {
        failWalletOnce = false
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
      return originalSetItem.call(this, key, value)
    })
    const tab = renderHook(() => useWallet())

    const [restoreIssue, incomeIssue] = await act(async () => Promise.all([
      restoreAppBackup(backup(walletWithBalance(), [shift()])),
      tab.result.current.apply(
        (data, ctx) => createManualIncome(data, {
          title: 'Sau rollback',
          amount: 100_000,
          date: '2026-11-23',
          source: '',
          note: '',
        }, ctx),
        { retryOnConflict: true },
      ),
    ]))

    expect(restoreIssue).toContain('Không thể khôi phục')
    expect(incomeIssue).toBeNull()
    expect(readWallet().data.incomes.some((income) => income.title === 'Sau rollback')).toBe(true)
    expect(readShifts().data).toEqual([])
  })
})

describe('optimistic fallback', () => {
  beforeEach(removeLocks)

  it('aborts a non-retryable mutation when the raw snapshot changes', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    const tab = renderHook(() => useWallet())
    const external = {
      ...walletWithBalance(),
      incomes: [{
        id: 'external',
        title: 'Từ tab khác',
        amount: 10_000,
        date: '2026-11-23',
        source: '',
        note: '',
        createdAt: '2026-11-23T08:00:00.000Z',
      }],
    }

    const issue = await inAct(() => tab.result.current.apply((data, ctx) => {
      localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(external))
      return createManualIncome(data, {
        title: 'Không được ghi đè',
        amount: 20_000,
        date: '2026-11-23',
        source: '',
        note: '',
      }, ctx)
    }))

    expect(issue).toBe(STORAGE_CONFLICT_ERROR)
    expect(readWallet().data.incomes.map((income) => income.title)).toEqual(['Từ tab khác'])
  })

  it('retries an additive operation on the newest snapshot with a fixed limit', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance()))
    const tab = renderHook(() => useWallet())
    let interleaved = false

    const issue = await inAct(() => tab.result.current.apply((data, ctx) => {
      if (!interleaved) {
        interleaved = true
        const external = createManualIncome(data, {
          title: 'Từ tab khác',
          amount: 10_000,
          date: '2026-11-23',
          source: '',
          note: '',
        }, { newId: () => 'external', now: new Date('2026-11-23T08:00:00.000Z') })
        if (external.ok) {
          localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(external.data))
        }
      }
      return createManualIncome(data, {
        title: 'Thao tác hiện tại',
        amount: 20_000,
        date: '2026-11-23',
        source: '',
        note: '',
      }, ctx)
    }, { retryOnConflict: true }))

    expect(issue).toBeNull()
    expect(readWallet().data.incomes.map((income) => income.title)).toEqual([
      'Từ tab khác',
      'Thao tác hiện tại',
    ])
  })

  it('does not silently restore when its optimistic snapshot changes', async () => {
    const values = new Map<string, string>([
      [SHIFT_STORAGE_KEY, '[]'],
      [WALLET_STORAGE_KEY, JSON.stringify(walletWithBalance())],
    ])
    let reads = 0
    let writes = 0
    const storage: Storage = {
      get length() { return values.size },
      clear: () => values.clear(),
      key: (index) => [...values.keys()][index] ?? null,
      removeItem: (key) => { values.delete(key) },
      setItem: (key, value) => { writes += 1; values.set(key, value) },
      getItem: (key) => {
        reads += 1
        if (reads === 3) {
          values.set(WALLET_STORAGE_KEY, JSON.stringify({
            ...walletWithBalance(),
            incomes: [{
              id: 'external',
              title: 'Từ tab khác',
              amount: 10_000,
              date: '2026-11-23',
              source: '',
              note: '',
              createdAt: '2026-11-23T08:00:00.000Z',
            }],
          }))
        }
        return values.get(key) ?? null
      },
    }

    const issue = await restoreAppBackup(backup(walletWithBalance()), storage)
    expect(issue).toBe(STORAGE_CONFLICT_ERROR)
    expect(writes).toBe(0)
  })
})
