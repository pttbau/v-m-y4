import { describe, expect, it, vi } from 'vitest'
import { emptyWallet } from '@/features/wallet/walletLogic'
import { createCloudTransport } from './cloudTransport'
import type { FinanceCloudClient } from './cloudTransport'
import { FinanceRevisionConflict } from './financeSync'

const userId = 'verified-user'
const backup = () => ({
  app: 'vi-may', version: 2, createdAt: '2026-11-26T10:00:00.000Z',
  shifts: [], wallet: emptyWallet(), deletedShiftIds: [],
})
const snapshot = (payload: unknown = backup(), revision = 1) => ({
  snapshot: { schemaVersion: 2, revision, updatedAt: '2026-11-26T10:00:00.000Z', payload },
})
function setup() {
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null })
  const rpc = vi.fn().mockResolvedValue({ data: snapshot(), error: null })
  // Only the SDK surface exercised by the transport is mocked; no network clients.
  const client = { auth: { getUser }, rpc } as unknown as FinanceCloudClient
  return { getUser, rpc, transport: createCloudTransport(client) }
}

describe('createCloudTransport', () => {
  it('writes the first revision with expected revision zero and parsed JSON', async () => {
    const { transport, rpc, getUser } = setup()
    const payload = backup()
    const result = await transport.write(userId, null, JSON.stringify(payload, null, 2))
    expect(getUser).toHaveBeenCalledWith()
    expect(rpc).toHaveBeenCalledExactlyOnceWith('write_financial_snapshot', {
      p_schema_version: 2, p_expected_revision: 0, p_payload: payload,
    })
    expect(result.revision).toBe(1)
    expect(JSON.parse(result.payload)).toEqual(payload)
    expect(getUser.mock.invocationCallOrder[0]!).toBeLessThan(rpc.mock.invocationCallOrder[0]!)
  })

  it('reads an existing snapshot without passing client-supplied identity', async () => {
    const { transport, rpc } = setup()
    const result = await transport.read(userId)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('read_financial_snapshot')
    expect(result?.revision).toBe(1)
    expect(JSON.parse(result!.payload)).toEqual(backup())
  })

  it('returns null only for the documented empty snapshot', async () => {
    const { transport, rpc } = setup()
    rpc.mockResolvedValue({ data: { snapshot: null, revision: 0 }, error: null })
    await expect(transport.read(userId)).resolves.toBeNull()
    await expect(transport.write(userId, null, JSON.stringify(backup()))).rejects.toThrow()
  })

  it('canonicalizes nested keys consistently on read and confirmed write', async () => {
    const { transport, rpc } = setup()
    const payload = backup()
    const reordered = {
      ...payload,
      wallet: Object.fromEntries(Object.entries(payload.wallet).reverse()),
    }
    rpc.mockResolvedValue({ data: snapshot(reordered), error: null })
    const read = await transport.read(userId)
    const write = await transport.write(userId, null, JSON.stringify(payload, null, 2))
    expect(write.payload).toBe(read?.payload)
  })

  it('uses the supplied revision for subsequent writes', async () => {
    const { transport, rpc } = setup()
    rpc.mockResolvedValue({ data: snapshot(backup(), 4), error: null })
    await expect(transport.write(userId, 3, JSON.stringify(backup()))).resolves.toMatchObject({ revision: 4 })
    expect(rpc.mock.calls[0]![1].p_expected_revision).toBe(3)
  })

  it.each(['read', 'write'] as const)('maps PT409 from %s to FinanceRevisionConflict', async (method) => {
    const { transport, rpc } = setup()
    rpc.mockResolvedValue({ data: null, error: { code: 'PT409', message: 'Revision changed' } })
    const request = method === 'read' ? transport.read(userId) : transport.write(userId, null, JSON.stringify(backup()))
    await expect(request).rejects.toBeInstanceOf(FinanceRevisionConflict)
  })

  it.each(['PT422', 'XX000'])('preserves the safe message for %s without details', async (code) => {
    const { transport, rpc } = setup()
    rpc.mockResolvedValue({ data: snapshot(), error: { code, message: 'Snapshot rejected', details: 'private', hint: 'private' } })
    await expect(transport.write(userId, null, JSON.stringify(backup()))).rejects.toThrow('Snapshot rejected')
  })

  it.each(['read', 'write'] as const)('rejects mismatched identity before %s RPC', async (method) => {
    const { transport, getUser, rpc } = setup()
    getUser.mockResolvedValue({ data: { user: { id: 'another-user' } }, error: null })
    const request = method === 'read' ? transport.read(userId) : transport.write(userId, null, JSON.stringify(backup()))
    await expect(request).rejects.toThrow('không khớp')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('verifies the user afresh for every operation', async () => {
    const { transport, getUser, rpc } = setup()
    await transport.read(userId)
    getUser.mockResolvedValue({ data: { user: null }, error: null })
    await expect(transport.write(userId, 1, JSON.stringify(backup()))).rejects.toThrow()
    expect(getUser).toHaveBeenCalledTimes(2)
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('rejects verification errors even when a user is returned', async () => {
    const { transport, getUser, rpc } = setup()
    getUser.mockResolvedValue({ data: { user: { id: userId } }, error: { message: 'Session expired' } })
    await expect(transport.read(userId)).rejects.toThrow('Session expired')
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each(['not-json', 'null', '[]', '{}', JSON.stringify({ ...backup(), version: 1 }),
    JSON.stringify({ ...backup(), shifts: {} }), JSON.stringify({ ...backup(), wallet: {} })])(
    'rejects invalid write payload %s before RPC', async (payload) => {
      const { transport, rpc } = setup()
      await expect(transport.write(userId, null, payload)).rejects.toThrow()
      expect(rpc).not.toHaveBeenCalled()
    },
  )

  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects invalid expected revision %s', async (revision) => {
    const { transport, rpc } = setup()
    await expect(transport.write(userId, revision, JSON.stringify(backup()))).rejects.toThrow()
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    null, undefined, {}, [], [snapshot()], { snapshot: null }, { snapshot: null, revision: 1 },
    { snapshot: { ...snapshot().snapshot, schemaVersion: 1 } },
    { snapshot: { ...snapshot().snapshot, revision: 0 } },
    { snapshot: { ...snapshot().snapshot, revision: 1.5 } },
    { snapshot: { ...snapshot().snapshot, updatedAt: 'yesterday' } },
    { snapshot: { ...snapshot().snapshot, updatedAt: null } },
    snapshot(null), snapshot([]), snapshot('{}'), snapshot({ ...backup(), version: 1 }),
    snapshot({ ...backup(), wallet: {} }), snapshot({ ...backup(), shifts: {} }),
  ])('rejects malformed read and write response %#', async (data) => {
    const { transport, rpc } = setup()
    rpc.mockResolvedValue({ data, error: null })
    await expect(transport.read(userId)).rejects.toThrow()
    await expect(transport.write(userId, null, JSON.stringify(backup()))).rejects.toThrow()
  })

  it('rejects a valid but different write confirmation payload', async () => {
    const { transport, rpc } = setup()
    rpc.mockResolvedValue({ data: snapshot({ ...backup(), createdAt: '2026-11-25T10:00:00.000Z' }), error: null })
    await expect(transport.write(userId, null, JSON.stringify(backup()))).rejects.toThrow('chưa xác nhận')
  })

  it('rejects a write confirmation that does not advance revision', async () => {
    const { transport } = setup()
    await expect(transport.write(userId, 1, JSON.stringify(backup()))).rejects.toThrow('chưa xác nhận')
  })
})
