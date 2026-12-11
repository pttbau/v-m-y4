import { beforeEach, expect, it, vi } from 'vitest'
import { createAppBackup } from './appBackup'
import { FinanceSync, FinanceRevisionConflict, FinanceValidationError, type CloudSnapshot } from './financeSync'
beforeEach(() => localStorage.clear())
const transport = () => ({ read: vi.fn().mockResolvedValue(null), write: vi.fn() })
it('does not upload anonymous data automatically and persists pending data through reload', async () => {
  const api = transport(), payload = await createAppBackup()
  const sync = new FinanceSync(localStorage, api)
  await sync.open('A')
  expect(api.write).not.toHaveBeenCalled()
  sync.stage(payload)
  const reopened = new FinanceSync(localStorage, api)
  expect(await reopened.open('A')).toBe(payload)
  expect(reopened.status).toBe('pending')
  api.write.mockResolvedValue({ revision: 1, payload })
  await reopened.flush()
  expect(reopened.status).toBe('ready')
})
it('preserves a new local generation made while uploading', async () => {
  const api = transport(), payload = await createAppBackup()
  const sync = new FinanceSync(localStorage, api)
  await sync.open('A'); sync.stage(payload)
  let finish!: (value: CloudSnapshot) => void
  api.write.mockReturnValue(new Promise(resolve => { finish = resolve }))
  const pending = sync.flush()
  sync.stage(payload)
  finish({ revision: 1, payload }); await pending
  expect(sync.status).toBe('pending')
})
it('does not apply account A replies to account B', async () => {
  const api = transport(), payload = await createAppBackup()
  const sync = new FinanceSync(localStorage, api)
  await sync.open('A'); sync.stage(payload)
  let finish!: (value: CloudSnapshot) => void
  api.write.mockReturnValue(new Promise(resolve => { finish = resolve }))
  const pending = sync.flush()
  await sync.open('B')
  finish({ revision: 1, payload }); await pending
  expect(sync.status).toBe('ready')
  expect(await new FinanceSync(localStorage, api).open('B')).toBeNull()
  expect(await new FinanceSync(localStorage, api).open('A')).toBe(payload)
})
it('rejects corruption without replacing it with empty data', async () => {
  localStorage.setItem('vi-may-cloud-cache:A', '{broken')
  const api = transport(), sync = new FinanceSync(localStorage, api)
  await expect(sync.open('A')).rejects.toThrow()
  expect(api.write).not.toHaveBeenCalled()
  expect(localStorage.getItem('vi-may-cloud-cache:A')).toBe('{broken')
})
it('preserves pending data and pauses on revision conflicts', async () => {
  const api = transport(), payload = await createAppBackup()
  const sync = new FinanceSync(localStorage, api)
  await sync.open('A'); sync.stage(payload)
  api.write.mockRejectedValue(new FinanceRevisionConflict('Thiết bị khác đã cập nhật.'))
  await sync.flush()
  expect(sync.status).toBe('conflict')
  expect(() => sync.stage(payload)).toThrow()
  expect(localStorage.getItem('vi-may-cloud-cache:A')).toContain('"pending":true')
})

it('preserves PT422 pending and stops unchanged automatic retries', async () => {
 const api=transport(),payload=await createAppBackup(),sync=new FinanceSync(localStorage,api)
 await sync.open('A');sync.stage(payload);api.write.mockRejectedValue(new FinanceValidationError('INVALID_SNAPSHOT'))
 await sync.flush();expect(sync.status).toBe('validation-error');await sync.flush();expect(api.write).toHaveBeenCalledTimes(1)
 expect(localStorage.getItem('vi-may-cloud-cache:A')).toContain('"pending":true')
})
it('preserves pending after network failure then resumes on retry', async () => {
 const api=transport(),payload=await createAppBackup(),sync=new FinanceSync(localStorage,api)
 await sync.open('A');sync.stage(payload);api.write.mockRejectedValueOnce(new TypeError('Failed to fetch'))
 await sync.flush();expect(sync.status).toBe('error');expect(localStorage.getItem('vi-may-cloud-cache:A')).toContain('"pending":true')
 api.write.mockResolvedValueOnce({revision:1,payload});await sync.flush();expect(sync.status).toBe('ready')
})
it('retains offline cache and detects a newer device revision on reopen', async () => {
 const api=transport(),payload=await createAppBackup(),sync=new FinanceSync(localStorage,api)
 await sync.open('A');sync.stage(payload)
 api.read.mockRejectedValueOnce(new TypeError('offline'))
 expect(await new FinanceSync(localStorage,api).open('A')).toBe(payload)
 api.read.mockResolvedValueOnce({revision:1,payload})
 const reopened=new FinanceSync(localStorage,api);expect(await reopened.open('A')).toBe(payload);expect(reopened.status).toBe('conflict')
})
