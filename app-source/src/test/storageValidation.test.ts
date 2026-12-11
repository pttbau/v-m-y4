import { describe, expect, it } from 'vitest'
import { defaultCategories } from '@/features/expenses/categories'
import { normalizeCategories } from '@/features/expenses/categoryLogic'
import {
  SHIFT_STORAGE_KEY,
  parseShiftsSnapshot,
} from '@/features/shifts/shiftStorage'
import {
  WALLET_STORAGE_KEY,
  parseWalletSnapshot,
} from '@/features/wallet/walletStorage'
import { WALLET_DATA_VERSION, type WalletData } from '@/features/wallet/types'
import { APP_BACKUP_VERSION, inspectAppBackup, restoreAppBackup } from '@/lib/appBackup'

const account = {
  id: 'cash',
  name: 'Tiền mặt',
  type: 'cash' as const,
  color: 'butter' as const,
  note: '',
  createdAt: '2026-11-23T07:00:00.000Z',
  archivedAt: null,
}

const shift = {
  id: 'shift-1',
  date: '2026-11-23',
  start: '08:00',
  end: '12:00',
  breakMinutes: 0,
  place: 'Quán Mây',
  hourlyRate: 30_000,
}

const baseMovement = {
  id: 'movement-1',
  accountId: account.id,
  amount: 100_000,
  date: '2026-11-23',
  createdAt: '2026-11-23T12:00:00.000Z',
  note: '',
}

const wallet = (overrides: Partial<WalletData> = {}): WalletData => ({
  version: WALLET_DATA_VERSION,
  accounts: [account],
  movements: [],
  incomes: [],
  categories: defaultCategories(),
  ...overrides,
})

const backup = (
  walletData: WalletData = wallet(),
  overrides: Record<string, unknown> = {},
) => JSON.stringify({
  app: 'vi-may',
  version: APP_BACKUP_VERSION,
  createdAt: '2026-11-23T13:00:00.000Z',
  shifts: [shift],
  wallet: walletData,
  deletedShiftIds: [],
  ...overrides,
})

describe('strict wallet snapshot validation', () => {
  it('rejects movements that reference missing accounts', () => {
    expect(() => parseWalletSnapshot(wallet({
      movements: [{ ...baseMovement, kind: 'opening', accountId: 'missing' }],
    }))).toThrow('không tồn tại')
  })
  it('rejects expenses that reference missing categories', () => {
    expect(() => parseWalletSnapshot(wallet({
      movements: [{
        ...baseMovement,
        kind: 'expense',
        title: 'Khoản chi',
        category: 'missing',
        method: '',
        source: { type: 'manual' },
      }],
    }))).toThrow('Danh mục')
  })

  it('rejects receipts that reference missing manual incomes', () => {
    expect(() => parseWalletSnapshot(wallet({
      movements: [{
        ...baseMovement,
        kind: 'income',
        category: 'Freelance',
        source: { type: 'income', incomeId: 'missing' },
      }],
    }))).toThrow('Khoản thu nhập nguồn')
  })

  it('rejects duplicate receipt sources even when movement ids differ', () => {
    const receipt = {
      ...baseMovement,
      kind: 'income' as const,
      category: 'Lương ca',
      source: { type: 'shift' as const, shiftId: shift.id },
    }
    expect(() => parseWalletSnapshot(wallet({
      movements: [receipt, { ...receipt, id: 'movement-2' }],
    }))).toThrow('Nguồn nhận tiền bị trùng')
  })

  it.each([
    ['negative', -1],
    ['NaN', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
    ['unsafe', Number.MAX_SAFE_INTEGER + 1],
  ])('rejects %s movement amounts', (_label, amount) => {
    expect(() => parseWalletSnapshot(wallet({
      movements: [{ ...baseMovement, kind: 'opening', amount }],
    }))).toThrow('Số tiền')
  })

  it('rejects impossible dates and invalid shift times', () => {
    expect(() => parseWalletSnapshot(wallet({
      movements: [{ ...baseMovement, kind: 'opening', date: '2026-02-30' }],
    }))).toThrow('Ngày')
    expect(() => parseShiftsSnapshot([{ ...shift, start: '25:00' }])).toThrow('không hợp lệ')
    expect(() => parseShiftsSnapshot([{ ...shift, date: '2026-02-30' }])).toThrow('không hợp lệ')
  })

  it('rejects duplicate entity ids', () => {
    expect(() => parseWalletSnapshot(wallet({ accounts: [account, { ...account }] }))).toThrow('Tài khoản bị trùng')
    expect(() => parseWalletSnapshot(wallet({
      incomes: [{
        id: 'income-1',
        title: 'Freelance',
        amount: 100_000,
        date: '2026-11-23',
        source: '',
        note: '',
        createdAt: '2026-11-23T08:00:00.000Z',
      }, {
        id: 'income-1',
        title: 'Thưởng',
        amount: 50_000,
        date: '2026-11-24',
        source: '',
        note: '',
        createdAt: '2026-11-24T08:00:00.000Z',
      }],
    }))).toThrow('Khoản thu nhập bị trùng')
    expect(() => parseShiftsSnapshot([shift, { ...shift }])).toThrow('Ca làm bị trùng')
  })

  it('rejects invalid account enums', () => {
    expect(() => parseWalletSnapshot({
      ...wallet(), accounts: [{ ...account, type: 'crypto' }],
    })).toThrow('Loại tài khoản')
    expect(() => parseWalletSnapshot({
      ...wallet(), accounts: [{ ...account, color: 'neon' }],
    })).toThrow('Màu tài khoản')
  })

  it('rejects malformed or duplicate categories instead of dropping them', () => {
    const categories = defaultCategories()
    expect(() => normalizeCategories([...categories, { ...categories[0] }], { allowMissing: false }))
      .toThrow('Danh mục bị trùng')
    expect(() => normalizeCategories([{ id: 'broken', label: '', color: 'gray', icon: 'other' }], { allowMissing: false }))
      .toThrow('Tên danh mục')
  })

  it('keeps only known local-storage migrations', () => {
    const migrated = parseWalletSnapshot({
      version: 3,
      accounts: [{ ...account, archivedAt: undefined }],
      movements: [{
        ...baseMovement,
        kind: 'expense',
        category: 'Ăn uống',
      }],
    })
    expect(migrated.categories).toHaveLength(defaultCategories().length)
    expect(migrated.movements[0]).toMatchObject({
      kind: 'expense',
      category: 'food',
      title: 'Ăn uống',
      method: '',
      source: { type: 'manual' },
    })
  })
})

describe('strict backup validation and migration', () => {
  it('rejects missing wrapper fields and wrong structures', () => {
    expect(() => inspectAppBackup(JSON.stringify({
      app: 'vi-may',
      version: APP_BACKUP_VERSION,
      createdAt: '2026-11-23T13:00:00.000Z',
      shifts: [],
      wallet: wallet(),
    }))).toThrow('nguồn ca đã xoá')
    expect(() => inspectAppBackup(backup(wallet(), { shifts: {} }))).toThrow('danh sách ca làm')
    expect(() => inspectAppBackup(backup(wallet(), { createdAt: '2026-02-30T13:00:00.000Z' })))
      .toThrow('định dạng')
  })

  it('requires v2 backups to declare a referenced deleted shift', () => {
    const receiptWallet = wallet({
      movements: [{
        ...baseMovement,
        kind: 'income',
        category: 'Lương ca đã xoá',
        source: { type: 'shift', shiftId: 'deleted-shift' },
      }],
    })
    expect(() => inspectAppBackup(backup(receiptWallet, { shifts: [] }))).toThrow('chưa được khai báo')
    expect(inspectAppBackup(backup(receiptWallet, {
      shifts: [],
      deletedShiftIds: ['deleted-shift'],
    })).transactionCount).toBe(1)
  })

  it('rejects duplicate or unrelated deleted shift declarations', () => {
    expect(() => inspectAppBackup(backup(wallet(), {
      deletedShiftIds: ['gone', 'gone'],
    }))).toThrow('trùng mã')
    expect(() => inspectAppBackup(backup(wallet(), {
      deletedShiftIds: ['gone'],
    }))).toThrow('không khớp')
  })

  it('validates everything before writing either storage key', async () => {
    const storage = localStorage
    storage.setItem(SHIFT_STORAGE_KEY, '{"original":"shifts"}')
    storage.setItem(WALLET_STORAGE_KEY, '{"original":"wallet"}')
    const oldShifts = storage.getItem(SHIFT_STORAGE_KEY)
    const oldWallet = storage.getItem(WALLET_STORAGE_KEY)

    const issue = await restoreAppBackup(backup(wallet({
      movements: [{ ...baseMovement, kind: 'opening', amount: -1 }],
    })), storage)

    expect(issue).toContain('Không thể đọc tệp sao lưu')
    expect(storage.getItem(SHIFT_STORAGE_KEY)).toBe(oldShifts)
    expect(storage.getItem(WALLET_STORAGE_KEY)).toBe(oldWallet)
  })

  it('migrates a strict v1 backup and preserves receipts for deleted shifts', async () => {
    const receiptWallet = wallet({
      movements: [{
        ...baseMovement,
        kind: 'income',
        category: 'Lương ca cũ',
        source: { type: 'shift', shiftId: 'deleted-shift' },
      }],
    })
    const oldBackup = backup(receiptWallet, {
      version: 1,
      shifts: [],
      deletedShiftIds: undefined,
    })
    expect(await restoreAppBackup(oldBackup)).toBeNull()
    expect(JSON.parse(localStorage.getItem(WALLET_STORAGE_KEY) ?? '{}').movements[0].source)
      .toEqual({ type: 'shift', shiftId: 'deleted-shift' })
  })
})

  it('accepts old shifts without segments and validates optional split rates', () => {
    expect(parseShiftsSnapshot([shift])[0]?.segments).toBeUndefined()
    const split = {
      ...shift,
      start: '19:00',
      end: '00:00',
      breakMinutes: 0,
      segments: [
        { start: '19:00', end: '22:00', hourlyRate: 25_000, breakMinutes: 0 },
        { start: '22:00', end: '00:00', hourlyRate: 35_000, breakMinutes: 0 },
      ],
    }
    expect(parseShiftsSnapshot([split])[0]?.segments).toEqual(split.segments)
    expect(() => parseShiftsSnapshot([{
      ...split,
      segments: [
        split.segments[0],
        { ...split.segments[1], start: '22:30' },
      ],
    }])).toThrow('khoảng trống')
  })
