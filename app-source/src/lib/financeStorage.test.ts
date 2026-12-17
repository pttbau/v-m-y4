import { afterEach, beforeEach, expect, it } from 'vitest'
import { financeStorage, setFinanceAccount, dirtyKey, accountStorageKey } from './financeStorage'
beforeEach(() => { localStorage.clear(); setFinanceAccount(null, true) })
afterEach(() => setFinanceAccount(null, true))
it('isolates accounts and anonymous data and writes durable pending marker', () => {
  financeStorage.setItem('vi-may-shifts', '["anonymous"]')
  setFinanceAccount('A', true)
  expect(financeStorage.getItem('vi-may-shifts')).toBeNull()
  financeStorage.setItem('vi-may-shifts', '["A"]')
  expect(localStorage.getItem(dirtyKey('A'))).not.toBeNull()
  setFinanceAccount('B', true)
  expect(financeStorage.getItem('vi-may-shifts')).toBeNull()
  expect(localStorage.getItem(accountStorageKey('A', 'vi-may-shifts'))).toBe('["A"]')
  setFinanceAccount(null, true)
  expect(financeStorage.getItem('vi-may-shifts')).toBe('["anonymous"]')
})
it('blocks writes before hydration', () => {
  setFinanceAccount('A', false)
  expect(() => financeStorage.setItem('vi-may-wallet', '{}')).toThrow('chưa sẵn sàng')
  expect(localStorage.getItem(accountStorageKey('A', 'vi-may-wallet'))).toBeNull()
})
