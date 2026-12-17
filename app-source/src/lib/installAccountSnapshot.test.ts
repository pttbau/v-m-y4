import { beforeEach, expect, it, vi } from 'vitest'
import { installAccountSnapshot } from './installAccountSnapshot'
import { createAppBackup } from './appBackup'
import { accountStorageKey } from './financeStorage'
beforeEach(() => localStorage.clear())
it('restores original bytes if installing the wallet fails', async () => {
  const payload = await createAppBackup()
  const a = accountStorageKey('A', 'vi-may-shifts'), b = accountStorageKey('A', 'vi-may-wallet')
  localStorage.setItem(a, 'old-shifts'); localStorage.setItem(b, 'old-wallet')
  const original = Storage.prototype.setItem
  let failed = false
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function(this: Storage, key, value) {
    if (key === b && !failed) { failed = true; throw new Error('Quota') }
    original.call(this, key, value)
  })
  try {
    expect(() => installAccountSnapshot(localStorage, 'A', payload, { dirty: true, onboarded: true })).toThrow('Quota')
    expect(localStorage.getItem(a)).toBe('old-shifts'); expect(localStorage.getItem(b)).toBe('old-wallet')
    expect(localStorage.getItem(accountStorageKey('A', 'dirty'))).toBeNull()
    expect(localStorage.getItem(accountStorageKey('A', 'onboarded'))).toBeNull()
  } finally { spy.mockRestore() }
})
