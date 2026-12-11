let account: string | null = null
let writable = true
let scopeEpoch = 0
export const financeScopeEpoch = () => scopeEpoch
export const FINANCE_DIRTY_EVENT = 'vi-may-finance-dirty'
const DATA_KEYS = new Set(['vi-may-shifts', 'vi-may-wallet', 'vi-may-last-backup-at'])
export const accountStorageKey = (userId: string, key: string) => `vi-may-account:${encodeURIComponent(userId)}:${key}`
export const dirtyKey = (userId: string) => accountStorageKey(userId, 'dirty')
export function setFinanceAccount(userId: string | null, allowWrites: boolean) { scopeEpoch++; account = userId; writable = allowWrites }
export function setFinanceWritable(value: boolean) { writable = value }
export function currentFinanceAccount() { return account }
const mapped = (key: string) => account && DATA_KEYS.has(key) ? accountStorageKey(account, key) : key
/** Account-scoped synchronous writes plus durable pending marker; called inside existing action locks. */
export const financeStorage: Storage = {
  get length() { return localStorage.length },
  key: (index) => localStorage.key(index),
  getItem: (key) => localStorage.getItem(mapped(key)),
  setItem(key, value) {
    if (!writable) throw new Error('Dữ liệu tài khoản chưa sẵn sàng; vui lòng chờ hoặc giải quyết xung đột.')
    const target = mapped(key), before = localStorage.getItem(target)
    const financial = account && (key === 'vi-may-shifts' || key === 'vi-may-wallet')
    const pendingKey = account ? dirtyKey(account) : ''
    const oldPending = financial ? localStorage.getItem(pendingKey) : null
    try {
      localStorage.setItem(target, value)
      if (financial) localStorage.setItem(pendingKey, crypto.randomUUID())
    } catch (issue) {
      if (before === null) localStorage.removeItem(target); else localStorage.setItem(target, before)
      if (financial) { if (oldPending === null) localStorage.removeItem(pendingKey); else localStorage.setItem(pendingKey, oldPending) }
      throw issue
    }
    if (financial) window.dispatchEvent(new Event(FINANCE_DIRTY_EVENT))
  },
  removeItem(key) {
    if (!writable) throw new Error('Dữ liệu tài khoản chưa sẵn sàng.')
    if (account && (key === 'vi-may-shifts' || key === 'vi-may-wallet')) throw new Error('Không xóa trực tiếp dữ liệu tài khoản.')
    localStorage.removeItem(mapped(key))
  },
  clear() { throw new Error('Không cho phép xóa toàn bộ dữ liệu tài chính.') },
}
