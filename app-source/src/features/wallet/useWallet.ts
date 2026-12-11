import { financeStorage } from '@/lib/financeStorage'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  type AccountDetailsInput, type AccountInput, type OpContext, type OpResult, type TransferInput,
  type WalletData,
} from './types'
import * as logic from './walletLogic'
import * as categoryLogic from '@/features/expenses/categoryLogic'
import {
  WALLET_CHANGED_EVENT,
  WALLET_STORAGE_KEY,
  parseWalletSnapshot,
  readWallet,
  writeWallet,
} from './walletStorage'
import {
  SHIFT_STORAGE_KEY,
  readShifts,
  type WorkShift,
} from '@/features/shifts/shiftStorage'
import {
  STORAGE_CONFLICT_ERROR,
  hasWebLocks,
  rawSnapshot,
  rawSnapshotMatches,
  withDataWriteLock,
} from '@/lib/storageConcurrency'

/**
 * Lưu trong financeStorage dưới một khoá riêng (không đụng tới dữ liệu Ca làm "vi-may-shifts").
 * Cấu trúc: { version, accounts, movements, incomes, categories } — mỗi thay đổi ghi lại toàn bộ trong một lần,
 * nên không thể xảy ra cảnh chỉ một tài khoản được cập nhật.
 */
const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

/** Ví & tài khoản lưu bằng financeStorage (cùng cách với Lịch làm). Đọc sau khi trang hiển thị. */
export function useWallet() {
  const [data, setData] = useState<WalletData>(logic.emptyWallet)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const sync = () => {
      const stored = readWallet()
      setData(stored.data)
      setError(stored.error)
    }
    sync()
    setReady(true)
    window.addEventListener(WALLET_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(WALLET_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const run = useCallback(async (
    op: (current: WalletData, ctx: OpContext, shifts: WorkShift[] | null) => OpResult,
    options: { retryOnConflict?: boolean; readShifts?: boolean } = {},
  ): Promise<string | null> => {
    const keys = options.readShifts
      ? [WALLET_STORAGE_KEY, SHIFT_STORAGE_KEY]
      : [WALLET_STORAGE_KEY]
    const protectedByLock = hasWebLocks()

    try {
      return await withDataWriteLock(() => {
        const maxAttempts = !protectedByLock && options.retryOnConflict ? 3 : 1
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          const before = rawSnapshot(financeStorage, keys)
          const stored = readWallet()
          if (stored.error) {
            setError(stored.error)
            return stored.error
          }
          const storedShifts = options.readShifts ? readShifts() : null
          if (storedShifts?.error) {
            setError(storedShifts.error)
            return storedShifts.error
          }
          const result = op(
            stored.data,
            { newId, now: new Date() },
            storedShifts?.data ?? null,
          )
          if (!result.ok) return result.error

          let validated: WalletData
          try {
            validated = parseWalletSnapshot(result.data, { mode: 'backup' })
          } catch (issue) {
            return issue instanceof Error ? issue.message : 'Dữ liệu Ví sau thay đổi không hợp lệ.'
          }

          if (!protectedByLock && !rawSnapshotMatches(financeStorage, keys, before)) {
            if (attempt + 1 < maxAttempts) continue
            setError(STORAGE_CONFLICT_ERROR)
            return STORAGE_CONFLICT_ERROR
          }
          const writeError = writeWallet(validated)
          if (writeError) {
            const message = 'Không lưu được, dữ liệu chưa thay đổi: ' + writeError
            setError(message)
            return message
          }
          setError(null)
          setData(validated)
          window.dispatchEvent(new Event(WALLET_CHANGED_EVENT))
          return null
        }
        setError(STORAGE_CONFLICT_ERROR)
        return STORAGE_CONFLICT_ERROR
      })
    } catch (issue) {
      const message = `Không thể khóa dữ liệu để lưu an toàn: ${
        issue instanceof Error ? issue.message : 'Lỗi không xác định.'
      }`
      setError(message)
      return message
    }
  }, [])

  const balances = useMemo(() => logic.balancesById(data), [data])
  const summary = useMemo(() => logic.summarize(data), [data])
  const activeAccounts = useMemo(() => data.accounts.filter(logic.isActive), [data])
  const archivedAccounts = useMemo(() => data.accounts.filter((a) => !logic.isActive(a)), [data])
  const categoryUsage = useMemo(() => categoryLogic.categoryUsage(data), [data])

  return {
    ready,
    error,
    data,
    accounts: data.accounts,
    activeAccounts,
    archivedAccounts,
    balances,
    summary,
    categoryUsage,
    removalPlan: (id: string) => logic.removalPlan(data, id),
    addAccount: (input: AccountInput) => run((d, ctx) => logic.createAccount(d, input, ctx), { retryOnConflict: true }),
    updateAccount: (id: string, input: AccountDetailsInput) => run((d) => logic.updateAccount(d, id, input)),
    adjustBalance: (id: string, newBalance: number, reason: string) =>
      run((d, ctx) => logic.adjustBalance(d, id, newBalance, reason, ctx), { retryOnConflict: true }),
    deleteAccount: (id: string) => run((d) => logic.deleteAccount(d, id)),
    archiveAccount: (id: string) => run((d, ctx) => logic.archiveAccount(d, id, ctx)),
    restoreAccount: (id: string) => run((d) => logic.restoreAccount(d, id)),
    transfer: (input: TransferInput) => run((d, ctx) => logic.transfer(d, input, ctx), { retryOnConflict: true }),
    addExpense: (input: logic.ExpenseInput) => run((d, ctx) => logic.createExpense(d, input, ctx), { retryOnConflict: true }),
    updateExpense: (id: string, input: logic.ExpenseInput) => run((d) => logic.updateExpense(d, id, input)),
    deleteExpense: (id: string) => run((d) => logic.deleteExpense(d, id)),
    addCategory: (input: categoryLogic.CategoryInput) =>
      run((d, ctx) => categoryLogic.createCategory(d, input, ctx), { retryOnConflict: true }),
    updateCategory: (id: string, input: categoryLogic.CategoryInput) => run((d) => categoryLogic.updateCategory(d, id, input)),
    deleteCategory: (id: string, moveTo: string | null) => run((d) => categoryLogic.deleteCategory(d, id, moveTo)),
    /** Chạy một thao tác thuần trên dữ liệu ví (dùng cho Thu nhập) và lưu trong một lần ghi. */
    apply: (
      op: (current: WalletData, ctx: OpContext) => OpResult,
      options?: { retryOnConflict?: boolean },
    ) => run((data, ctx) => op(data, ctx), options),
    applyWithShifts: (
      op: (current: WalletData, shifts: WorkShift[], ctx: OpContext) => OpResult,
      options?: { retryOnConflict?: boolean },
    ) => run(
      (data, ctx, shifts) => op(data, shifts ?? [], ctx),
      { ...options, readShifts: true },
    ),
  }
}

export type Wallet = ReturnType<typeof useWallet>
