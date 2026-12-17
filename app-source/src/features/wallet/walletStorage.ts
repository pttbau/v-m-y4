import { financeStorage } from '@/lib/financeStorage'
import {
  OTHER_CATEGORY,
  isPaymentMethod,
  type ExpenseCategory,
} from '@/features/expenses/categories'
import { normalizeCategories } from '@/features/expenses/categoryLogic'
import { isValidIsoDate } from '@/features/shifts/shiftStorage'
import { TINTS, type Tint } from '@/lib/tints'
import { readStoredJson, writeStoredJson, type StorageReadResult } from '@/lib/persistentStorage'
import {
  WALLET_DATA_VERSION,
  type ExpenseMovement,
  type IncomeMovement,
  type ManualIncome,
  type Movement,
  type MovementSource,
  type TransferMovement,
  type WalletAccount,
  type WalletAccountType,
  type WalletData,
} from './types'
import { emptyWallet } from './walletLogic'

export const WALLET_STORAGE_KEY = 'vi-may-wallet'
export const WALLET_CHANGED_EVENT = 'vi-may-wallet-changed'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const LEGACY_NOTES = new Set(['Số dư ban đầu', 'Điều chỉnh số dư'])
const ACCOUNT_TYPES: readonly WalletAccountType[] = ['cash', 'bank', 'ewallet', 'other']
const MOVEMENT_KINDS = new Set(['opening', 'adjustment', 'transfer', 'income', 'expense'])

export interface WalletParseOptions {
  /** storage cho phép đúng các migration cũ đã biết; backup yêu cầu schema hiện tại đầy đủ. */
  mode?: 'storage' | 'backup'
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isString = (value: unknown): value is string => typeof value === 'string'
const isSafeInteger = (value: unknown): value is number => Number.isSafeInteger(value)
const isIsoDateTime = (value: unknown): value is string => {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  ) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}
const isAccountType = (value: unknown): value is WalletAccountType =>
  ACCOUNT_TYPES.includes(value as WalletAccountType)
const isTint = (value: unknown): value is Tint => typeof value === 'string' && value in TINTS

const uniqueIds = <T extends { id: string }>(items: T[], label: string) => {
  const ids = new Set<string>()
  for (const item of items) {
    if (ids.has(item.id)) throw new Error(`${label} bị trùng mã: ${item.id}.`)
    ids.add(item.id)
  }
}

const requiredArray = (
  value: Record<string, unknown>,
  key: string,
  allowMissing: boolean,
): unknown[] => {
  const field = value[key]
  if (field === undefined && allowMissing) return []
  if (!Array.isArray(field)) throw new Error(`Trường ${key} của Ví không hợp lệ.`)
  return field
}

function parseAccount(raw: unknown, index: number, legacy: boolean): WalletAccount {
  if (!isObject(raw)) throw new Error(`Tài khoản thứ ${index + 1} không hợp lệ.`)
  if (!isNonEmptyString(raw['id'])) throw new Error(`Tài khoản thứ ${index + 1} thiếu ID hợp lệ.`)
  if (!isNonEmptyString(raw['name'])) throw new Error(`Tên tài khoản thứ ${index + 1} không hợp lệ.`)
  if (!isAccountType(raw['type'])) throw new Error(`Loại tài khoản “${raw['name']}” không hợp lệ.`)
  if (!isTint(raw['color'])) throw new Error(`Màu tài khoản “${raw['name']}” không hợp lệ.`)
  if (!isString(raw['note'])) throw new Error(`Ghi chú tài khoản “${raw['name']}” không hợp lệ.`)
  if (!isIsoDateTime(raw['createdAt'])) throw new Error(`Ngày tạo tài khoản “${raw['name']}” không hợp lệ.`)
  const archivedAt = raw['archivedAt'] === undefined && legacy ? null : raw['archivedAt']
  if (archivedAt !== null && !isIsoDateTime(archivedAt)) {
    throw new Error(`Ngày ẩn tài khoản “${raw['name']}” không hợp lệ.`)
  }
  return {
    ...raw,
    id: raw['id'],
    name: raw['name'],
    type: raw['type'],
    color: raw['color'],
    note: raw['note'],
    createdAt: raw['createdAt'],
    archivedAt,
  }
}

function parseIncome(raw: unknown, index: number): ManualIncome {
  if (!isObject(raw)) throw new Error(`Khoản thu nhập thứ ${index + 1} không hợp lệ.`)
  if (!isNonEmptyString(raw['id'])) throw new Error(`Khoản thu nhập thứ ${index + 1} thiếu ID hợp lệ.`)
  if (!isNonEmptyString(raw['title'])) throw new Error(`Tên khoản thu nhập thứ ${index + 1} không hợp lệ.`)
  if (!isSafeInteger(raw['amount']) || raw['amount'] <= 0) {
    throw new Error(`Số tiền của khoản thu nhập “${raw['title']}” không hợp lệ.`)
  }
  if (!isValidIsoDate(raw['date'])) throw new Error(`Ngày của khoản thu nhập “${raw['title']}” không hợp lệ.`)
  if (!isString(raw['source']) || !isString(raw['note'])) {
    throw new Error(`Nội dung khoản thu nhập “${raw['title']}” không hợp lệ.`)
  }
  if (!isIsoDateTime(raw['createdAt'])) throw new Error(`Ngày tạo khoản thu nhập “${raw['title']}” không hợp lệ.`)
  return {
    ...raw,
    id: raw['id'],
    title: raw['title'],
    amount: raw['amount'],
    date: raw['date'],
    source: raw['source'],
    note: raw['note'],
    createdAt: raw['createdAt'],
  }
}

function parseSource(raw: unknown, label: string): MovementSource {
  if (!isObject(raw) || !isNonEmptyString(raw['type'])) throw new Error(`Nguồn của ${label} không hợp lệ.`)
  if (raw['type'] === 'manual') return { type: 'manual' }
  if (raw['type'] === 'shift' && isNonEmptyString(raw['shiftId'])) return { type: 'shift', shiftId: raw['shiftId'] }
  if (raw['type'] === 'income' && isNonEmptyString(raw['incomeId'])) return { type: 'income', incomeId: raw['incomeId'] }
  throw new Error(`Nguồn của ${label} không hợp lệ.`)
}

interface MovementContext {
  legacy: boolean
  accountIds: Set<string>
  incomeIds: Set<string>
  categories: ExpenseCategory[]
  receiptSources: Set<string>
}

function parseMovement(raw: unknown, index: number, context: MovementContext): Movement {
  if (!isObject(raw)) throw new Error(`Giao dịch thứ ${index + 1} không hợp lệ.`)
  const label = `giao dịch thứ ${index + 1}`
  if (!isNonEmptyString(raw['id'])) throw new Error(`${label} thiếu ID hợp lệ.`)
  if (!isNonEmptyString(raw['kind']) || !MOVEMENT_KINDS.has(raw['kind'])) {
    throw new Error(`Loại của ${label} không hợp lệ.`)
  }
  if (!isSafeInteger(raw['amount'])) throw new Error(`Số tiền của ${label} không hợp lệ.`)
  if (!isValidIsoDate(raw['date'])) throw new Error(`Ngày của ${label} không hợp lệ.`)
  if (!isIsoDateTime(raw['createdAt'])) throw new Error(`Thời điểm tạo của ${label} không hợp lệ.`)
  const note = raw['note'] === undefined && context.legacy ? '' : raw['note']
  if (!isString(note)) throw new Error(`Ghi chú của ${label} không hợp lệ.`)

  if (raw['kind'] === 'opening' || raw['kind'] === 'adjustment') {
    if (!isNonEmptyString(raw['accountId']) || !context.accountIds.has(raw['accountId'])) {
      throw new Error(`Tài khoản của ${label} không tồn tại.`)
    }
    if (raw['kind'] === 'opening' ? raw['amount'] <= 0 : raw['amount'] === 0) {
      throw new Error(`Số tiền của ${label} không phù hợp loại giao dịch.`)
    }
    return {
      ...raw,
      kind: raw['kind'],
      id: raw['id'],
      accountId: raw['accountId'],
      amount: raw['amount'],
      date: raw['date'],
      createdAt: raw['createdAt'],
      note: LEGACY_NOTES.has(note) ? '' : note,
    }
  }

  if (raw['amount'] <= 0) throw new Error(`Số tiền của ${label} phải lớn hơn 0.`)

  if (raw['kind'] === 'transfer') {
    if (
      !isNonEmptyString(raw['fromAccountId']) ||
      !isNonEmptyString(raw['toAccountId']) ||
      !context.accountIds.has(raw['fromAccountId']) ||
      !context.accountIds.has(raw['toAccountId'])
    ) {
      throw new Error(`Tài khoản của ${label} không tồn tại.`)
    }
    if (raw['fromAccountId'] === raw['toAccountId']) throw new Error(`Tài khoản nguồn và nhận của ${label} bị trùng.`)
    if (!isString(raw['fromName']) || !isString(raw['toName'])) throw new Error(`Tên tài khoản của ${label} không hợp lệ.`)
    return {
      ...raw,
      kind: 'transfer',
      id: raw['id'],
      fromAccountId: raw['fromAccountId'],
      toAccountId: raw['toAccountId'],
      fromName: raw['fromName'],
      toName: raw['toName'],
      amount: raw['amount'],
      date: raw['date'],
      createdAt: raw['createdAt'],
      note,
    } as TransferMovement
  }

  if (!isNonEmptyString(raw['accountId']) || !context.accountIds.has(raw['accountId'])) {
    throw new Error(`Tài khoản của ${label} không tồn tại.`)
  }
  const source = raw['source'] === undefined && context.legacy && raw['kind'] === 'expense'
    ? { type: 'manual' as const }
    : parseSource(raw['source'], label)

  if (raw['kind'] === 'income') {
    if (source.type === 'manual') throw new Error(`Nguồn của ${label} không phù hợp với thu nhập.`)
    if (source.type === 'income' && !context.incomeIds.has(source.incomeId)) {
      throw new Error(`Khoản thu nhập nguồn của ${label} không tồn tại.`)
    }
    const sourceKey = source.type === 'shift' ? `shift:${source.shiftId}` : `income:${source.incomeId}`
    if (context.receiptSources.has(sourceKey)) throw new Error(`Nguồn nhận tiền bị trùng: ${sourceKey}.`)
    context.receiptSources.add(sourceKey)
    if (!isNonEmptyString(raw['category'])) throw new Error(`Tên hiển thị của ${label} không hợp lệ.`)
    return {
      ...raw,
      kind: 'income',
      id: raw['id'],
      accountId: raw['accountId'],
      amount: raw['amount'],
      category: raw['category'],
      source,
      date: raw['date'],
      createdAt: raw['createdAt'],
      note,
    } as IncomeMovement
  }

  if (source.type !== 'manual') throw new Error(`Nguồn của ${label} không phù hợp với chi tiêu.`)
  const legacyCategory = isString(raw['category']) ? raw['category'] : ''
  const byLabel = context.categories.find((category) =>
    category.label.toLowerCase() === legacyCategory.trim().toLowerCase())
  const category = context.legacy && !context.categories.some((item) => item.id === legacyCategory)
    ? byLabel?.id ?? OTHER_CATEGORY
    : legacyCategory
  if (!context.categories.some((item) => item.id === category)) {
    throw new Error(`Danh mục của ${label} không tồn tại.`)
  }
  const title = isNonEmptyString(raw['title'])
    ? raw['title']
    : context.legacy
      ? legacyCategory || 'Chi tiêu'
      : null
  if (!title) throw new Error(`Tên khoản chi của ${label} không hợp lệ.`)
  const method = context.legacy && !isPaymentMethod(String(raw['method'] ?? ''))
    ? ''
    : raw['method']
  if (method !== '' && (!isString(method) || !isPaymentMethod(method))) {
    throw new Error(`Phương thức thanh toán của ${label} không hợp lệ.`)
  }
  return {
    ...raw,
    kind: 'expense',
    id: raw['id'],
    accountId: raw['accountId'],
    amount: raw['amount'],
    title,
    category,
    method,
    source,
    date: raw['date'],
    createdAt: raw['createdAt'],
    note,
  } as ExpenseMovement
}

/** Migration chỉ áp dụng cho version local cũ đã biết; backup luôn dùng schema hiện tại. */
export function parseWalletSnapshot(value: unknown, options: WalletParseOptions = {}): WalletData {
  if (!isObject(value)) throw new Error('Định dạng dữ liệu Ví không hợp lệ.')
  const strict = options.mode === 'backup'
  const version = value['version']
  const legacy = !strict && (version === undefined || version === 2 || version === 3)
  if (strict && version !== WALLET_DATA_VERSION) throw new Error('Phiên bản dữ liệu Ví trong backup không được hỗ trợ.')
  if (!strict && !legacy && version !== WALLET_DATA_VERSION) throw new Error('Phiên bản dữ liệu Ví không được hỗ trợ.')

  const rawAccounts = requiredArray(value, 'accounts', false)
  const rawMovements = requiredArray(value, 'movements', false)
  const rawIncomes = requiredArray(value, 'incomes', legacy)
  const accounts = rawAccounts.map((account, index) => parseAccount(account, index, legacy))
  uniqueIds(accounts, 'Tài khoản')
  const incomes = rawIncomes.map(parseIncome)
  uniqueIds(incomes, 'Khoản thu nhập')
  const categories = normalizeCategories(value['categories'], { allowMissing: legacy })
  const context: MovementContext = {
    legacy,
    accountIds: new Set(accounts.map((account) => account.id)),
    incomeIds: new Set(incomes.map((income) => income.id)),
    categories,
    receiptSources: new Set(),
  }
  const movements = rawMovements.map((movement, index) => parseMovement(movement, index, context))
  uniqueIds(movements, 'Giao dịch')

  return { version: WALLET_DATA_VERSION, accounts, movements, incomes, categories }
}

export const readWallet = (storage: Storage = financeStorage): StorageReadResult<WalletData> =>
  readStoredJson(storage, WALLET_STORAGE_KEY, emptyWallet, parseWalletSnapshot)

export const writeWallet = (data: WalletData, storage: Storage = financeStorage): string | null =>
  writeStoredJson(storage, WALLET_STORAGE_KEY, data)
