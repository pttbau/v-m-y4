import { financeStorage } from '@/lib/financeStorage'
import {
  SHIFT_CHANGED_EVENT,
  SHIFT_STORAGE_KEY,
  parseShiftsSnapshot,
} from '@/features/shifts/shiftStorage'
import {
  WALLET_CHANGED_EVENT,
  WALLET_STORAGE_KEY,
  parseWalletSnapshot,
} from '@/features/wallet/walletStorage'
import type { IncomeMovement } from '@/features/wallet/types'
import { emptyWallet } from '@/features/wallet/walletLogic'
import {
  STORAGE_CONFLICT_ERROR,
  hasWebLocks,
  rawSnapshot,
  rawSnapshotMatches,
  withDataWriteLock,
} from '@/lib/storageConcurrency'

export const APP_BACKUP_VERSION = 2

interface AppBackup {
  app: 'vi-may'
  version: typeof APP_BACKUP_VERSION
  createdAt: string
  shifts: ReturnType<typeof parseShiftsSnapshot>
  wallet: ReturnType<typeof parseWalletSnapshot>
  /** Nguồn ca đã bị xoá vẫn được giữ để không làm mất lịch sử nhận tiền hợp lệ. */
  deletedShiftIds: string[]
}

export interface AppBackupSummary {
  createdAt: string
  shiftCount: number
  accountCount: number
  incomeCount: number
  expenseCount: number
  categoryCount: number
  transactionCount: number
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const rawJson = (storage: Storage, key: string, fallback: unknown) => {
  const raw = storage.getItem(key)
  return raw === null ? fallback : JSON.parse(raw)
}

const isIsoDateTime = (value: unknown): value is string => {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  ) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

const shiftSourceIds = (wallet: ReturnType<typeof parseWalletSnapshot>) =>
  wallet.movements
    .filter((movement): movement is IncomeMovement & { source: { type: 'shift'; shiftId: string } } =>
      movement.kind === 'income' && movement.source.type === 'shift')
    .map((movement) => movement.source.shiftId)

const missingShiftSourceIds = (
  shifts: ReturnType<typeof parseShiftsSnapshot>,
  wallet: ReturnType<typeof parseWalletSnapshot>,
) => {
  const liveIds = new Set(shifts.map((shift) => shift.id))
  return [...new Set(shiftSourceIds(wallet).filter((id) => !liveIds.has(id)))]
}

function parseDeletedShiftIds(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error('Danh sách nguồn ca đã xoá không hợp lệ.')
  const ids = new Set<string>()
  for (const [index, id] of value.entries()) {
    if (typeof id !== 'string' || !id) {
      throw new Error(`Mã nguồn ca đã xoá thứ ${index + 1} không hợp lệ.`)
    }
    if (ids.has(id)) throw new Error(`Nguồn ca đã xoá bị trùng mã: ${id}.`)
    ids.add(id)
  }
  return [...ids]
}

function parseBackup(serialized: string) {
  const backup: unknown = JSON.parse(serialized)
  if (
    !isObject(backup) ||
    backup['app'] !== 'vi-may' ||
    (backup['version'] !== 1 && backup['version'] !== APP_BACKUP_VERSION) ||
    !isIsoDateTime(backup['createdAt']) ||
    !Object.hasOwn(backup, 'shifts') ||
    !Object.hasOwn(backup, 'wallet')
  ) {
    throw new Error('Tệp sao lưu không đúng định dạng hoặc phiên bản chưa được hỗ trợ.')
  }
  const shifts = parseShiftsSnapshot(backup['shifts'], { mode: 'backup' })
  const wallet = parseWalletSnapshot(backup['wallet'], { mode: 'backup' })
  const missingIds = missingShiftSourceIds(shifts, wallet)
  const deletedShiftIds = backup['version'] === 1
    ? missingIds
    : parseDeletedShiftIds(backup['deletedShiftIds'])

  if (backup['version'] === APP_BACKUP_VERSION) {
    const liveIds = new Set(shifts.map((shift) => shift.id))
    const referencedIds = new Set(shiftSourceIds(wallet))
    const declaredIds = new Set(deletedShiftIds)
    if (missingIds.some((id) => !declaredIds.has(id))) {
      throw new Error('Backup có khoản nhận tiền tham chiếu ca không tồn tại và chưa được khai báo đã xoá.')
    }
    if (deletedShiftIds.some((id) => liveIds.has(id) || !referencedIds.has(id))) {
      throw new Error('Danh sách nguồn ca đã xoá không khớp với lịch sử nhận tiền.')
    }
  }

  return { createdAt: backup['createdAt'], shifts, wallet, deletedShiftIds }
}

/** Kiểm tra file và trả metadata để hiển thị; không ghi bất kỳ dữ liệu nào. */
export function inspectAppBackup(serialized: string): AppBackupSummary {
  const { createdAt, shifts, wallet } = parseBackup(serialized)
  return {
    createdAt,
    shiftCount: shifts.length,
    accountCount: wallet.accounts.length,
    incomeCount: wallet.incomes.length + wallet.movements.filter((movement) => movement.kind === 'income').length,
    expenseCount: wallet.movements.filter((movement) => movement.kind === 'expense').length,
    categoryCount: wallet.categories.length,
    transactionCount: wallet.movements.length,
  }
}

/** Tạo snapshot đầy đủ, có phiên bản; dữ liệu lỗi sẽ bị từ chối thay vì tạo bản sao hỏng. */
export function createAppBackupUnlocked(storage: Storage = financeStorage): string {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const keys = [SHIFT_STORAGE_KEY, WALLET_STORAGE_KEY]
      const before = rawSnapshot(storage, keys)
      const shifts = parseShiftsSnapshot(rawJson(storage, SHIFT_STORAGE_KEY, []))
      const wallet = parseWalletSnapshot(rawJson(storage, WALLET_STORAGE_KEY, emptyWallet()))
      if (!hasWebLocks() && !rawSnapshotMatches(storage, keys, before)) continue
      const backup: AppBackup = {
        app: 'vi-may',
        version: APP_BACKUP_VERSION,
        createdAt: new Date().toISOString(),
        shifts,
        wallet,
        deletedShiftIds: missingShiftSourceIds(shifts, wallet),
      }
      return JSON.stringify(backup, null, 2)
    }
    throw new Error(STORAGE_CONFLICT_ERROR)
}

/** Public wrapper; lock-held coordinators use the synchronous helper without nesting locks. */
export async function createAppBackup(storage: Storage = financeStorage): Promise<string> {
  return withDataWriteLock(() => createAppBackupUnlocked(storage))
}

const restoreRaw = (storage: Storage, key: string, value: string | null) => {
  if (value === null) storage.removeItem(key)
  else storage.setItem(key, value)
}

/**
 * Khôi phục hai nguồn dữ liệu theo một giao dịch best-effort:
 * kiểm tra toàn bộ trước, và rollback cả hai khóa nếu bất kỳ lần ghi nào thất bại.
 */
export async function restoreAppBackup(
  serialized: string,
  storage: Storage = financeStorage,
): Promise<string | null> {
  let parsed: ReturnType<typeof parseBackup>
  try {
    parsed = parseBackup(serialized)
  } catch (error) {
    return `Không thể đọc tệp sao lưu: ${error instanceof Error ? error.message : 'Lỗi không xác định.'}`
  }

  try {
    return await withDataWriteLock(() => {
      const { shifts, wallet } = parsed
      const keys = [SHIFT_STORAGE_KEY, WALLET_STORAGE_KEY]
      const before = rawSnapshot(storage, keys)
      const [oldShifts, oldWallet] = before
      if (!hasWebLocks() && !rawSnapshotMatches(storage, keys, before)) {
        return STORAGE_CONFLICT_ERROR
      }
      try {
        storage.setItem(SHIFT_STORAGE_KEY, JSON.stringify(shifts))
        if (!hasWebLocks() && storage.getItem(WALLET_STORAGE_KEY) !== oldWallet) {
          restoreRaw(storage, SHIFT_STORAGE_KEY, oldShifts ?? null)
          return STORAGE_CONFLICT_ERROR
        }
        storage.setItem(WALLET_STORAGE_KEY, JSON.stringify(wallet))
      } catch (error) {
        try {
          restoreRaw(storage, SHIFT_STORAGE_KEY, oldShifts ?? null)
          restoreRaw(storage, WALLET_STORAGE_KEY, oldWallet ?? null)
        } catch {
          return 'Khôi phục thất bại và trình duyệt cũng không thể hoàn tác đầy đủ. Không tiếp tục chỉnh sửa dữ liệu.'
        }
        return `Không thể khôi phục dữ liệu: ${error instanceof Error ? error.message : 'Lỗi không xác định.'}`
      }

      if (typeof window !== 'undefined' && storage === financeStorage) {
        window.dispatchEvent(new Event(SHIFT_CHANGED_EVENT))
        window.dispatchEvent(new Event(WALLET_CHANGED_EVENT))
      }
      return null
    })
  } catch (issue) {
    return `Không thể khóa dữ liệu để khôi phục an toàn: ${
      issue instanceof Error ? issue.message : 'Lỗi không xác định.'
    }`
  }
}
