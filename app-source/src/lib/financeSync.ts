import { inspectAppBackup } from './appBackup'

/** Backend must enforce authenticated ownership and atomic expected-revision writes. */
export interface FinanceCloudTransport {
  read(userId: string): Promise<CloudSnapshot | null>
  write(userId: string, expectedRevision: number | null, payload: string): Promise<CloudSnapshot>
}
export interface CloudSnapshot { revision: number; payload: string }
export class FinanceRevisionConflict extends Error {}
export class FinanceValidationError extends Error { readonly code = 'PT422' }
export class FinanceNetworkError extends Error {}
export const cloudCacheKey = (userId: string) => `vi-may-cloud-cache:${encodeURIComponent(userId)}`
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`
  return JSON.stringify(value)
}
export const sameBackupPayload = (a: string, b: string) => canonical(JSON.parse(a)) === canonical(JSON.parse(b))
interface LocalSnapshot {
  version: 1
  userId: string
  baseRevision: number | null
  generation: number
  payload: string
  pending: boolean
}
export type FinanceSyncStatus = 'signed-out' | 'loading' | 'ready' | 'pending' | 'saving' | 'conflict' | 'validation-error' | 'error'
const keyFor = (userId: string) => `vi-may-cloud-cache:${encodeURIComponent(userId)}`

function validateRemote(value: CloudSnapshot) {
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) throw new Error('Phiên bản dữ liệu đám mây không hợp lệ.')
  inspectAppBackup(value.payload)
}

/** Isolated core: not attached to production finance stores until real auth/backend is configured. */
export class FinanceSync {
  status: FinanceSyncStatus = 'signed-out'
  error: string | null = null
  conflict: CloudSnapshot | null = null
  private userId: string | null = null
  private epoch = 0
  private generation = 0
  private flushing = false
  private hydrated = false
  constructor(private storage: Storage, private transport: FinanceCloudTransport) {}

  private readLocal(userId: string): LocalSnapshot | null {
    const raw = this.storage.getItem(keyFor(userId))
    if (raw === null) return null
    const value = JSON.parse(raw) as Partial<LocalSnapshot>
    if (value.version !== 1 || value.userId !== userId || typeof value.payload !== 'string' ||
      typeof value.pending !== 'boolean' || !Number.isSafeInteger(value.generation) || value.generation! < 0 ||
      !(value.baseRevision === null || (Number.isSafeInteger(value.baseRevision) && value.baseRevision! >= 1))) {
      throw new Error('Bộ nhớ tài khoản bị lỗi; không tự ghi đè dữ liệu.')
    }
    inspectAppBackup(value.payload)
    return value as LocalSnapshot
  }

  signOut() {
    this.epoch++; this.userId = null; this.hydrated = false
    this.status = 'signed-out'; this.error = null; this.conflict = null
  }

  async open(userId: string): Promise<string | null> {
    this.signOut()
    if (!userId.trim()) throw new Error('Thiếu mã tài khoản đã xác thực.')
    this.userId = userId
    const epoch = this.epoch
    this.status = 'loading'
    let local: LocalSnapshot | null = null
    try {
      local = this.readLocal(userId)
      this.generation = local?.generation ?? 0
      const remote = await this.transport.read(userId)
      if (epoch !== this.epoch) return null
      if (remote) validateRemote(remote)
      if (local?.pending) {
        if ((remote?.revision ?? null) !== local.baseRevision) {
          this.conflict = remote
          this.status = 'conflict'
        } else this.status = 'pending'
        this.hydrated = true
        return local.payload
      }
      if (remote) {
        const cache: LocalSnapshot = { version: 1, userId, baseRevision: remote.revision, generation: this.generation, payload: remote.payload, pending: false }
        this.storage.setItem(keyFor(userId), JSON.stringify(cache))
      }
      this.hydrated = true
      this.status = 'ready'
      return remote?.payload ?? null
    } catch (issue) {
      if (epoch !== this.epoch) return null
      this.error = issue instanceof Error ? issue.message : 'Không tải được dữ liệu tài khoản.'
      // A valid existing cache remains usable offline; corrupt cache never becomes empty data.
      if (local) { this.hydrated = true; this.status = local.pending ? 'pending' : 'error'; return local.payload }
      this.status = 'error'
      throw issue
    }
  }

  /** Caller must explicitly confirm migration before staging anonymous browser data. */
  stage(payload: string) {
    if (!this.userId || !this.hydrated || this.status === 'conflict') throw new Error('Tài khoản chưa sẵn sàng hoặc có xung đột cần giải quyết.')
    inspectAppBackup(payload)
    const local = this.readLocal(this.userId)
    const next: LocalSnapshot = { version: 1, userId: this.userId, baseRevision: local?.baseRevision ?? null,
      generation: ++this.generation, payload, pending: true }
    this.storage.setItem(keyFor(this.userId), JSON.stringify(next))
    this.status = 'pending'
  }

  async flush(): Promise<void> {
    if (this.flushing || !this.userId || !this.hydrated || this.status === 'conflict' || this.status === 'validation-error') return
    const userId = this.userId, epoch = this.epoch
    this.flushing = true
    try {
      const sent = this.readLocal(userId)
      if (!sent?.pending) return
      this.status = 'saving'
      const remote = await this.transport.write(userId, sent.baseRevision, sent.payload)
      if (epoch !== this.epoch) return
      validateRemote(remote)
      if (remote.revision <= (sent.baseRevision ?? 0) || !sameBackupPayload(remote.payload, sent.payload)) throw new Error('Máy chủ chưa xác nhận đúng dữ liệu đã gửi.')
      const current = this.readLocal(userId)
      if (!current) throw new Error('Bộ nhớ tài khoản đã thay đổi khi đang lưu.')
      const unchanged = current.generation === sent.generation && current.payload === sent.payload
      this.storage.setItem(keyFor(userId), JSON.stringify({ ...current, baseRevision: remote.revision, pending: !unchanged }))
      this.status = unchanged ? 'ready' : 'pending'
      this.error = null
    } catch (issue) {
      if (epoch !== this.epoch) return
      this.error = issue instanceof Error ? issue.message : 'Chưa lưu được lên đám mây.'
      this.status = issue instanceof FinanceRevisionConflict ? 'conflict' : issue instanceof FinanceValidationError ? 'validation-error' : 'error'
    } finally { this.flushing = false }
  }
}
