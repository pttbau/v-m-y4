import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useShifts } from '@/features/shifts/useShifts'
import { SHIFT_STORAGE_KEY } from '@/features/shifts/shiftStorage'
import { useWallet } from '@/features/wallet/useWallet'
import { WALLET_STORAGE_KEY, parseWalletSnapshot } from '@/features/wallet/walletStorage'
import { emptyWallet } from '@/features/wallet/walletLogic'
import { createAppBackup, inspectAppBackup, restoreAppBackup } from '@/lib/appBackup'

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('persistent application storage', () => {
  it('keeps shifts after the hook unmounts and mounts again', async () => {
    const first = renderHook(() => useShifts())
    let result
    await act(async () => {
      result = await first.result.current.addShift({
        date: '2026-11-23',
        start: '08:00',
        end: '12:00',
        breakMinutes: 15,
        place: 'Quán Mây',
        hourlyRate: 30_000,
      })
    })
    expect(result).toMatchObject({ saved: true, error: null })
    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')).toHaveLength(1)
    first.unmount()

    const second = renderHook(() => useShifts())
    await waitFor(() => expect(second.result.current.shifts).toHaveLength(1))
    expect(second.result.current.shifts[0]).toMatchObject({ place: 'Quán Mây', hourlyRate: 30_000 })
  })
  it('keeps the complete wallet after remounting', async () => {
    const first = renderHook(() => useWallet())
    await waitFor(() => expect(first.result.current.ready).toBe(true))
    let error: string | null = null
    await act(async () => {
      error = await first.result.current.addAccount({
        name: 'Tiền mặt',
        type: 'cash',
        balance: 500_000,
        color: 'butter',
        note: 'Ví hằng ngày',
      })
    })
    expect(error).toBeNull()
    expect(JSON.parse(localStorage.getItem(WALLET_STORAGE_KEY) ?? '{}').accounts).toHaveLength(1)
    first.unmount()

    const second = renderHook(() => useWallet())
    await waitFor(() => expect(second.result.current.accounts).toHaveLength(1))
    expect(second.result.current.summary.total).toBe(500_000)
    expect(second.result.current.data.categories.length).toBeGreaterThan(0)
  })

  it('reports write failures and does not update in-memory data as if saving succeeded', async () => {
    const hook = renderHook(() => useWallet())
    await waitFor(() => expect(hook.result.current.ready).toBe(true))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })

    let error: string | null = null
    await act(async () => {
      error = await hook.result.current.addAccount({
        name: 'Không được lưu',
        type: 'cash',
        balance: 100_000,
        color: 'sage',
        note: '',
      })
    })
    expect(error).toContain('Không lưu được')
    expect(hook.result.current.accounts).toHaveLength(0)
  })

  it('blocks writes when existing JSON is corrupt instead of overwriting it', async () => {
    localStorage.setItem(WALLET_STORAGE_KEY, '{not-json')
    const original = localStorage.getItem(WALLET_STORAGE_KEY)
    const hook = renderHook(() => useWallet())
    await waitFor(() => expect(hook.result.current.error).not.toBeNull())

    let error: string | null = null
    await act(async () => {
      error = await hook.result.current.addAccount({
        name: 'Tiền mặt',
        type: 'cash',
        balance: 0,
        color: 'sage',
        note: '',
      })
    })
    expect(error).toContain('Không đọc được dữ liệu đã lưu')
    expect(localStorage.getItem(WALLET_STORAGE_KEY)).toBe(original)
  })

  it('rejects duplicate transaction ids so reload cannot double-count them', () => {
    const account = {
      id: 'cash',
      name: 'Tiền mặt',
      type: 'cash' as const,
      color: 'butter' as const,
      note: '',
      createdAt: '2026-11-23T07:00:00.000Z',
      archivedAt: null,
    }
    const movement = {
      id: 'same-id',
      kind: 'opening' as const,
      accountId: 'cash',
      amount: 100_000,
      date: '2026-11-23',
      createdAt: '2026-11-23T08:00:00.000Z',
      note: '',
    }
    expect(() => parseWalletSnapshot({
      ...emptyWallet(),
      accounts: [account],
      movements: [movement, { ...movement }],
    })).toThrow('Giao dịch bị trùng mã')
  })

  it('exports and restores shifts and wallet together', async () => {
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{
      id: 'shift-1',
      date: '2026-11-23',
      start: '08:00',
      end: '12:00',
      breakMinutes: 0,
      place: 'Quán Mây',
      hourlyRate: 30_000,
    }]))
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(emptyWallet()))
    const backup = await createAppBackup()
    const beforeInspect = localStorage.getItem(SHIFT_STORAGE_KEY)
    expect(inspectAppBackup(backup)).toMatchObject({
      shiftCount: 1,
      accountCount: 0,
      transactionCount: 0,
    })
    expect(localStorage.getItem(SHIFT_STORAGE_KEY)).toBe(beforeInspect)

    localStorage.clear()
    expect(await restoreAppBackup(backup)).toBeNull()
    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')[0].id).toBe('shift-1')
    expect(JSON.parse(localStorage.getItem(WALLET_STORAGE_KEY) ?? '{}').categories.length).toBeGreaterThan(0)
  })
})

  it('round-trips split pay segments without changing the backup version', async () => {
    const segments = [
      { start: '19:00', end: '22:00', hourlyRate: 25_000, breakMinutes: 0 },
      { start: '22:00', end: '00:00', hourlyRate: 35_000, breakMinutes: 0 },
    ]
    localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify([{
      id: 'split-shift',
      date: '2026-11-23',
      start: '19:00',
      end: '00:00',
      breakMinutes: 0,
      place: 'Quán Mây',
      hourlyRate: 25_000,
      segments,
    }]))
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(emptyWallet()))

    const backup = await createAppBackup()
    expect(JSON.parse(backup).version).toBe(2)
    localStorage.clear()
    expect(await restoreAppBackup(backup)).toBeNull()
    expect(JSON.parse(localStorage.getItem(SHIFT_STORAGE_KEY) ?? '[]')[0].segments).toEqual(segments)
  })
