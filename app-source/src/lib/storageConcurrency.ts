import { financeScopeEpoch } from './financeStorage'

export const DATA_WRITE_LOCK = 'vi-may-data-write'
export const STORAGE_CONFLICT_ERROR =
  'Dữ liệu đã được thay đổi ở một tab khác. Vui lòng kiểm tra và thử lại.'

export const hasWebLocks = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.locks?.request === 'function'

/** Chỉ helper này acquire global lock; callback không được request lại cùng lock. */
export async function withDataWriteLock<T>(operation: () => T | Promise<T>): Promise<T> {
  const epoch = financeScopeEpoch()
  const guarded = () => {
    if (epoch !== financeScopeEpoch()) throw new Error('Tài khoản đã thay đổi; thao tác cũ đã bị hủy.')
    return operation()
  }
  if (!hasWebLocks()) return guarded()
  return navigator.locks.request(
    DATA_WRITE_LOCK,
    { mode: 'exclusive' },
    guarded,
  )
}

export const rawSnapshot = (storage: Storage, keys: readonly string[]) =>
  keys.map((key) => storage.getItem(key))

export const rawSnapshotMatches = (
  storage: Storage,
  keys: readonly string[],
  expected: readonly (string | null)[],
) => keys.every((key, index) => storage.getItem(key) === expected[index])
