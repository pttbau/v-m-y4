import type { SupabaseClient } from '@supabase/supabase-js'
import { inspectAppBackup } from './appBackup'
import { FinanceRevisionConflict, FinanceValidationError, FinanceNetworkError } from './financeSync'
import type { CloudSnapshot, FinanceCloudTransport } from './financeSync'

export type FinanceCloudClient = Pick<SupabaseClient, 'rpc'> & {
  auth: Pick<SupabaseClient['auth'], 'getUser'>
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Sort object keys recursively; retain array order and all backup fields. */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (isObject(value)) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]))
  }
  return value
}

function validatedPayload(value: unknown): string {
  if (!isObject(value) || value['version'] !== 2) {
    throw new Error('Phiên bản dữ liệu đám mây không hợp lệ.')
  }
  const serialized = JSON.stringify(canonicalize(value))
  inspectAppBackup(serialized)
  return serialized
}

function backendError(error: unknown): Error {
  const message = isObject(error) && typeof error['message'] === 'string' && error['message'].trim()
    ? error['message']
    : 'Không thể truy cập dữ liệu đám mây.'
  // Only the public message is surfaced, never backend details or hints.
  return isObject(error) && error['code'] === 'PT409'
    ? new FinanceRevisionConflict(message)
    : isObject(error) && error['code'] === 'PT422'
      ? new FinanceValidationError(message)
      : error instanceof TypeError ? new FinanceNetworkError(message) : new Error(message)
}

function parseSnapshot(data: unknown, allowEmpty: boolean): CloudSnapshot | null {
  if (!isObject(data) || !Object.hasOwn(data, 'snapshot')) {
    throw new Error('Phản hồi dữ liệu đám mây không hợp lệ.')
  }
  if (allowEmpty && data['snapshot'] === null && data['revision'] === 0) return null
  const snapshot = data['snapshot']
  if (!isObject(snapshot) || snapshot['schemaVersion'] !== 2 ||
    !Number.isSafeInteger(snapshot['revision']) || (snapshot['revision'] as number) < 1 ||
    typeof snapshot['updatedAt'] !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(snapshot['updatedAt']) ||
    !Number.isFinite(Date.parse(snapshot['updatedAt']))) {
    throw new Error('Phản hồi dữ liệu đám mây không hợp lệ.')
  }
  return { revision: snapshot['revision'] as number, payload: validatedPayload(snapshot['payload']) }
}

/** The SDK supplies authentication; userId is checked locally, never sent to RPC. */
export function createCloudTransport(client: FinanceCloudClient): FinanceCloudTransport {
  async function verifyUser(userId: string) {
    const { data, error } = await client.auth.getUser()
    if (error) throw backendError(error)
    if (!userId.trim() || !data?.user || data.user.id !== userId) {
      throw new Error('Tài khoản đã xác thực không khớp với dữ liệu yêu cầu.')
    }
  }

  return {
    async read(userId) {
      await verifyUser(userId)
      const { data, error } = await client.rpc('read_financial_snapshot')
      if (error) throw backendError(error)
      return parseSnapshot(data, true)
    },
    async write(userId, expectedRevision, payload) {
      await verifyUser(userId)
      const revision = expectedRevision ?? 0
      if (!Number.isSafeInteger(revision) || revision < 0) {
        throw new Error('Phiên bản dữ liệu đám mây không hợp lệ.')
      }
      const parsed: unknown = JSON.parse(payload)
      const canonicalPayload = validatedPayload(parsed)
      const { data, error } = await client.rpc('write_financial_snapshot', {
        p_schema_version: 2,
        p_expected_revision: revision,
        p_payload: parsed,
      })
      if (error) throw backendError(error)
      const confirmed = parseSnapshot(data, false)
      if (!confirmed || confirmed.revision <= revision || confirmed.payload !== canonicalPayload) {
        throw new Error('Máy chủ chưa xác nhận đúng dữ liệu đã gửi.')
      }
      return confirmed
    },
  }
}
