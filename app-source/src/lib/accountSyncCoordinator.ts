import { createAppBackupUnlocked, inspectAppBackup } from './appBackup'
import { accountStorageKey, dirtyKey } from './financeStorage'
import { cloudCacheKey, FinanceRevisionConflict, FinanceValidationError, sameBackupPayload, type FinanceCloudTransport } from './financeSync'
import { installAccountSnapshot } from './installAccountSnapshot'
import { withDataWriteLock } from './storageConcurrency'

type Status = 'ready' | 'pending' | 'conflict' | 'validation-error' | 'error'
interface Cache { version: 1; userId: string; baseRevision: number | null; generation: number; payload: string; pending: boolean; dirtyToken?: string | null }
export interface AccountSyncResult { status: Status; payload: string | null; error: string | null }
export class AccountSyncCoordinator {
  private cancelled = false
  constructor(private storage: Storage, private api: FinanceCloudTransport, readonly userId: string) {}
  cancel() { this.cancelled = true }
  private guard() { if (this.cancelled) throw new Error('Phiên tài khoản đã thay đổi; thao tác cũ đã dừng.') }
  private markerKey = () => accountStorageKey(this.userId, 'sync-error')
  private cache(): Cache | null {
    const raw = this.storage.getItem(cloudCacheKey(this.userId))
    if (!raw) return null
    const c = JSON.parse(raw) as Cache
    if (c.version !== 1 || c.userId !== this.userId || typeof c.pending !== 'boolean' || !Number.isSafeInteger(c.generation) || c.generation < 0 || !(c.baseRevision === null || Number.isSafeInteger(c.baseRevision) && c.baseRevision >= 1)) throw new Error('Bộ nhớ tài khoản không hợp lệ; giữ nguyên để phục hồi.')
    inspectAppBackup(c.payload)
    return c
  }
  private localPayload() {
    const a = this.storage.getItem(accountStorageKey(this.userId, 'vi-may-shifts'))
    const b = this.storage.getItem(accountStorageKey(this.userId, 'vi-may-wallet'))
    if (a === null || b === null) throw new Error('Dữ liệu tài khoản chờ lưu không đầy đủ.')
    return createAppBackupUnlocked({ getItem: key => key === 'vi-may-shifts' ? a : key === 'vi-may-wallet' ? b : null } as Storage)
  }
  private stage(): Cache | null {
    let c = this.cache()
    const dirty = this.storage.getItem(dirtyKey(this.userId))
    if (dirty) {
      if (c?.pending && c.dirtyToken === dirty) return c
      c = { version: 1, userId: this.userId, baseRevision: c?.baseRevision ?? null, generation: (c?.generation ?? 0) + 1, payload: this.localPayload(), pending: true, dirtyToken: dirty }
      this.storage.setItem(cloudCacheKey(this.userId), JSON.stringify(c))
    }
    return c
  }
  private async locked<T>(fn: () => Promise<T>): Promise<T> {
    if (!navigator.locks?.request) throw new Error('Đồng bộ nhiều tab cần Chrome/Edge hỗ trợ Web Locks.')
    return navigator.locks.request(`vi-may-cloud-sync:${this.userId}`, async () => { this.guard(); return fn() })
  }
  private data<T>(fn: () => T) { return withDataWriteLock(() => { this.guard(); return fn() }) }
  async open(): Promise<AccountSyncResult> {
    return this.locked(async () => {
      await this.data(() => this.stage())
      let remote
      try { remote = await this.api.read(this.userId) }
      catch (issue) { return this.data(() => ({ status: 'error' as const, payload: this.cache()?.payload ?? null, error: issue instanceof Error ? issue.message : 'Chưa tải được cloud.' })) }
      return this.data(() => {
        if (remote) { if (!Number.isSafeInteger(remote.revision) || remote.revision < 1) throw new Error('Revision cloud không hợp lệ.'); inspectAppBackup(remote.payload) }
        const c = this.stage()
        const marker = this.storage.getItem(this.markerKey())
        if (marker && c?.pending) {
          const m = JSON.parse(marker)
          if (m.status === 'validation-error' && m.dirty === this.storage.getItem(dirtyKey(this.userId))) return { status: 'validation-error', payload: c.payload, error: 'Dữ liệu chờ lưu bị server từ chối; cần kiểm tra trước khi gửi lại.' }
        }
        if (c?.pending) {
          if ((remote?.revision ?? null) !== c.baseRevision) {
            // A lost ACK is safe to acknowledge only if the complete payload matches.
            if (remote && sameBackupPayload(remote.payload, c.payload)) {
              this.storage.setItem(cloudCacheKey(this.userId), JSON.stringify({ ...c, baseRevision: remote.revision, pending: false }))
              this.storage.removeItem(dirtyKey(this.userId)); this.storage.removeItem(this.markerKey())
              return { status: 'ready', payload: c.payload, error: null }
            }
            this.storage.setItem(this.markerKey(), JSON.stringify({ status: 'conflict', dirty: this.storage.getItem(dirtyKey(this.userId)) }))
            return { status: 'conflict', payload: c.payload, error: 'Thiết bị khác có dữ liệu mới; bản chờ lưu vẫn được giữ.' }
          }
          return { status: 'pending', payload: c.payload, error: null }
        }
        if (remote) {
          // No local dirty data at commit time: installing remote cannot erase an in-flight edit.
          installAccountSnapshot(this.storage, this.userId, remote.payload)
          this.storage.setItem(cloudCacheKey(this.userId), JSON.stringify({ version: 1, userId: this.userId, baseRevision: remote.revision, generation: (c?.generation ?? 0) + 1, payload: remote.payload, pending: false }))
        }
        return { status: 'ready', payload: remote?.payload ?? null, error: null }
      })
    })
  }
  async choose(payload: string | null): Promise<void> {
    return this.locked(async () => this.data(() => {
      const c = this.cache()
      if (this.storage.getItem(this.markerKey())) throw new Error('Có lỗi đồng bộ cần kiểm tra trước khi chọn nguồn dữ liệu.')
      if (c?.pending || this.storage.getItem(dirtyKey(this.userId))) {
        // Another tab already selected/edited data; never replace it with an old onboarding choice.
        if (payload) throw new Error('Tab khác có dữ liệu chờ lưu; không thể thay thế. Vui lòng tải lại để kiểm tra.')
      } else if (payload || this.storage.getItem(accountStorageKey(this.userId, 'vi-may-shifts')) === null) {
        if (!payload) throw new Error('Cần snapshot trống hợp lệ cho tài khoản mới.')
        installAccountSnapshot(this.storage, this.userId, payload, { dirty: true })
        this.stage()
      }
      this.storage.setItem(accountStorageKey(this.userId, 'onboarded'), 'yes')
    }))
  }
  async flush(): Promise<AccountSyncResult> {
    return this.locked(async () => {
      const captured = await this.data(() => {
        const dirty = this.storage.getItem(dirtyKey(this.userId))
        const marker = this.storage.getItem(this.markerKey())
        if (marker) {
          const m = JSON.parse(marker)
          if (m.status === 'conflict' || m.status === 'validation-error' && m.dirty === dirty) return { blocked: m.status as Status, c: this.cache(), dirty }
          this.storage.removeItem(this.markerKey())
        }
        return { blocked: null, c: this.stage(), dirty }
      })
      const sent = captured.c
      if (captured.blocked) return { status: captured.blocked, payload: sent?.payload ?? null, error: 'Đồng bộ đang dừng để bảo vệ dữ liệu chờ lưu.' }
      if (!sent?.pending) return { status: 'ready', payload: sent?.payload ?? null, error: null }
      try {
        const remote = await this.api.write(this.userId, sent.baseRevision, sent.payload)
        return await this.data(() => {
          inspectAppBackup(remote.payload)
          if (!Number.isSafeInteger(remote.revision) || remote.revision <= (sent.baseRevision ?? 0) || !sameBackupPayload(remote.payload, sent.payload)) throw new Error('Cloud chưa xác nhận đúng snapshot.')
          const current = this.cache()
          if (!current) throw new Error('Bộ nhớ tài khoản đã thay đổi.')
          const dirtyNow = this.storage.getItem(dirtyKey(this.userId))
          const edited = dirtyNow !== captured.dirty
          const latest = edited ? this.localPayload() : current.payload
          const pending = edited || current.generation !== sent.generation || !sameBackupPayload(current.payload, sent.payload)
          this.storage.setItem(cloudCacheKey(this.userId), JSON.stringify({ ...current, baseRevision: remote.revision, generation: current.generation + (edited ? 1 : 0), payload: latest, pending, dirtyToken: dirtyNow }))
          if (!pending && dirtyNow === captured.dirty) this.storage.removeItem(dirtyKey(this.userId))
          this.storage.removeItem(this.markerKey())
          return { status: pending ? 'pending' : 'ready', payload: latest, error: null }
        })
      } catch (issue) {
        if (!(issue instanceof FinanceValidationError)) {
          // The server may have committed before the response was lost. Reconcile exact sent bytes.
          try {
            const remote = await this.api.read(this.userId)
            if (remote && remote.revision > (sent.baseRevision ?? 0) && sameBackupPayload(remote.payload, sent.payload)) {
              return await this.data(() => {
                const current = this.cache()
                if (!current) throw new Error('Thiếu cache tài khoản.')
                const dirtyNow = this.storage.getItem(dirtyKey(this.userId))
                const edited = dirtyNow !== captured.dirty
                const latest = edited ? this.localPayload() : current.payload
                this.storage.setItem(cloudCacheKey(this.userId), JSON.stringify({ ...current, baseRevision: remote.revision, payload: latest, pending: edited, dirtyToken: dirtyNow, generation: current.generation + (edited ? 1 : 0) }))
                if (!edited) this.storage.removeItem(dirtyKey(this.userId))
                this.storage.removeItem(this.markerKey())
                return { status: edited ? 'pending' : 'ready', payload: latest, error: null }
              })
            }
          } catch { /* Keep the original error and pending data; never assume remote commit. */ }
        }
        return this.data(() => {
          const status = issue instanceof FinanceRevisionConflict ? 'conflict' : issue instanceof FinanceValidationError ? 'validation-error' : 'error'
          if (status !== 'error') this.storage.setItem(this.markerKey(), JSON.stringify({ status, dirty: captured.dirty }))
          return { status, payload: this.cache()?.payload ?? null, error: issue instanceof Error ? issue.message : 'Chưa lưu được cloud.' }
        })
      }
    })
  }
}
