import { accountStorageKey, dirtyKey } from './financeStorage'
import { inspectAppBackup } from './appBackup'
/** Caller holds the data write lock. Keep all original bytes on any install failure. */
export function installAccountSnapshot(storage: Storage, userId: string, payload: string, options: { dirty?: boolean; onboarded?: boolean } = {}) {
  inspectAppBackup(payload)
  const parsed = JSON.parse(payload)
  const entries: [string, string][] = [
    [accountStorageKey(userId, 'vi-may-shifts'), JSON.stringify(parsed.shifts)],
    [accountStorageKey(userId, 'vi-may-wallet'), JSON.stringify(parsed.wallet)],
  ]
  if (options.dirty) entries.push([dirtyKey(userId), crypto.randomUUID()])
  if (options.onboarded) entries.push([accountStorageKey(userId, 'onboarded'), 'yes'])
  const before = entries.map(([key]) => storage.getItem(key))
  try { for (const [key, value] of entries) storage.setItem(key, value) }
  catch (issue) {
    try { entries.forEach(([key], index) => { const old = before[index]; if (old == null) storage.removeItem(key); else storage.setItem(key, old) }) }
    catch { throw new Error('Không hoàn tác được dữ liệu tài khoản; dừng chỉnh sửa và giữ nguyên trình duyệt để phục hồi.') }
    throw issue
  }
}
