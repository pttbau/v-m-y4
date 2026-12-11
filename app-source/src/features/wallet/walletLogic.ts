/**
 * Quy tắc nghiệp vụ của Ví & tài khoản (hàm thuần, không đụng tới localStorage).
 * Số dư KHÔNG lưu trực tiếp: luôn tính từ các biến động (ban đầu, điều chỉnh, chuyển tiền, thu, chi).
 */
import {
  WALLET_DATA_VERSION,
  type AccountDetailsInput, type AccountInput, type Movement, type OpContext, type OpResult, type RemovalPlan,
  type TransferInput, type TransferMovement, type WalletAccount, type WalletAccountType, type WalletData,
  type ExpenseMovement, type MovementSource, type PaymentMethod,
} from './types'
import { categoryOf, defaultCategories, hasCategory, isPaymentMethod } from '@/features/expenses/categories'
import { vietnamIsoDate } from '@/lib/vietnamTime'

export const ACCOUNT_TYPE_VALUES: WalletAccountType[] = ['cash', 'bank', 'ewallet', 'other']
export const MAX_NAME_LENGTH = 50

export const emptyWallet = (): WalletData => ({ version: WALLET_DATA_VERSION, accounts: [], movements: [], incomes: [], categories: defaultCategories() })

const toIsoDate = (date: Date) => vietnamIsoDate(date)
export const todayIso = () => vietnamIsoDate()

/** "1.250.000" / "1250000đ" -> 1250000. Chỉ lấy chữ số. */
export const parseMoney = (s: string) => {
  const digits = s.replace(/[^\d]/g, '')
  return digits ? Number(digits) : 0
}
/** "1250000" -> "1.250.000" (dùng cho ô nhập tiền). */
export const formatMoneyInput = (s: string) => {
  const digits = s.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
/** 1500000 -> "1.500.000đ" (không làm tròn). */
export const formatMoney = (n: number) =>
  `${n < 0 ? '-' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`

export function touches(accountId: string, m: Movement): boolean {
  return m.kind === 'transfer' ? m.fromAccountId === accountId || m.toAccountId === accountId : m.accountId === accountId
}

export function deltaFor(accountId: string, m: Movement): number {
  switch (m.kind) {
    case 'transfer': {
      let d = 0
      if (m.fromAccountId === accountId) d -= m.amount
      if (m.toAccountId === accountId) d += m.amount
      return d
    }
    case 'income':
      return m.accountId === accountId ? m.amount : 0
    case 'expense':
      return m.accountId === accountId ? -m.amount : 0
    default:
      return m.accountId === accountId ? m.amount : 0
  }
}

export const balanceOf = (accountId: string, movements: Movement[]) =>
  movements.reduce((sum, m) => sum + deltaFor(accountId, m), 0)

export function balancesById(data: WalletData): Record<string, number> {
  const out: Record<string, number> = {}
  for (const a of data.accounts) out[a.id] = balanceOf(a.id, data.movements)
  return out
}

export const isActive = (a: WalletAccount) => a.archivedAt === null

export interface WalletSummary {
  total: number
  count: number
  byType: Record<WalletAccountType, number>
}

/** Tổng hợp trên các tài khoản đang dùng (tài khoản đã ẩn luôn có số dư 0). */
export function summarize(data: WalletData): WalletSummary {
  const byType: Record<WalletAccountType, number> = { cash: 0, bank: 0, ewallet: 0, other: 0 }
  let total = 0
  const active = data.accounts.filter(isActive)
  for (const a of active) {
    const b = balanceOf(a.id, data.movements)
    byType[a.type] += b
    total += b
  }
  return { total, count: active.length, byType }
}

export function validateDetails(input: AccountDetailsInput): string | null {
  const name = input.name.trim()
  if (!name) return 'Vui lòng nhập tên tài khoản.'
  if (name.length > MAX_NAME_LENGTH) return `Tên tài khoản tối đa ${MAX_NAME_LENGTH} ký tự.`
  if (!input.type || !ACCOUNT_TYPE_VALUES.includes(input.type)) return 'Vui lòng chọn loại tài khoản.'
  return null
}

const validBalance = (n: number) => Number.isSafeInteger(n) && n >= 0

export function validateAccountInput(input: AccountInput): string | null {
  const err = validateDetails(input)
  if (err) return err
  if (!validBalance(input.balance)) return 'Số dư ban đầu không được âm.'
  return null
}

export function validateTransfer(input: TransferInput, data: WalletData): string | null {
  if (!input.fromAccountId) return 'Vui lòng chọn tài khoản nguồn.'
  if (!input.toAccountId) return 'Vui lòng chọn tài khoản nhận.'
  if (input.fromAccountId === input.toAccountId) return 'Tài khoản nguồn và tài khoản nhận phải khác nhau.'
  const from = data.accounts.find((a) => a.id === input.fromAccountId)
  const to = data.accounts.find((a) => a.id === input.toAccountId)
  if (!from || !isActive(from)) return 'Không tìm thấy tài khoản nguồn.'
  if (!to || !isActive(to)) return 'Không tìm thấy tài khoản nhận.'
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return 'Số tiền chuyển phải lớn hơn 0.'
  if (input.amount > balanceOf(from.id, data.movements)) return 'Số dư tài khoản nguồn không đủ.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'Vui lòng chọn ngày chuyển.'
  return null
}

export function createAccount(data: WalletData, input: AccountInput, ctx: OpContext): OpResult {
  const error = validateAccountInput(input)
  if (error) return { ok: false, error }
  const createdAt = ctx.now.toISOString()
  const account: WalletAccount = {
    id: ctx.newId(),
    name: input.name.trim(),
    type: input.type as WalletAccountType,
    color: input.color,
    note: input.note.trim(),
    createdAt,
    archivedAt: null,
  }
  const movements = [...data.movements]
  if (input.balance > 0) {
    movements.push({
      id: ctx.newId(), kind: 'opening', accountId: account.id, amount: input.balance,
      date: toIsoDate(ctx.now), createdAt, note: '',
    })
  }
  return { ok: true, data: { ...data, accounts: [...data.accounts, account], movements } }
}

/** Sửa tên/loại/màu/ghi chú. Không bao giờ đụng tới số dư hay lịch sử. */
export function updateAccount(data: WalletData, id: string, input: AccountDetailsInput): OpResult {
  const current = data.accounts.find((a) => a.id === id)
  if (!current) return { ok: false, error: 'Không tìm thấy tài khoản.' }
  const error = validateDetails(input)
  if (error) return { ok: false, error }
  const updated: WalletAccount = {
    ...current,
    name: input.name.trim(),
    type: input.type as WalletAccountType,
    color: input.color,
    note: input.note.trim(),
  }
  return { ok: true, data: { ...data, accounts: data.accounts.map((a) => (a.id === id ? updated : a)) } }
}

/** Điều chỉnh số dư rõ ràng: ghi phần chênh lệch thành một dòng "Điều chỉnh số dư" trong lịch sử. */
export function adjustBalance(data: WalletData, id: string, newBalance: number, reason: string, ctx: OpContext): OpResult {
  const account = data.accounts.find((a) => a.id === id)
  if (!account || !isActive(account)) return { ok: false, error: 'Không tìm thấy tài khoản.' }
  if (!validBalance(newBalance)) return { ok: false, error: 'Số dư mới không được âm.' }
  const delta = newBalance - balanceOf(id, data.movements)
  if (delta === 0) return { ok: false, error: 'Số dư mới đang bằng số dư hiện tại.' }
  return {
    ok: true,
    data: {
      ...data,
      movements: [
        ...data.movements,
        {
          id: ctx.newId(), kind: 'adjustment', accountId: id, amount: delta,
          date: toIsoDate(ctx.now), createdAt: ctx.now.toISOString(), note: reason.trim(),
        },
      ],
    },
  }
}

export function removalPlan(data: WalletData, id: string): RemovalPlan {
  if (balanceOf(id, data.movements) !== 0) return 'blocked'
  return data.movements.some((m) => touches(id, m)) ? 'archive' : 'delete'
}

/** Chỉ xoá hẳn tài khoản chưa từng có biến động nào. */
export function deleteAccount(data: WalletData, id: string): OpResult {
  if (!data.accounts.some((a) => a.id === id)) return { ok: false, error: 'Không tìm thấy tài khoản.' }
  const plan = removalPlan(data, id)
  if (plan === 'blocked') return { ok: false, error: 'Tài khoản còn tiền. Hãy chuyển tiền hoặc điều chỉnh số dư về 0 trước.' }
  if (plan === 'archive') return { ok: false, error: 'Tài khoản đã có lịch sử nên chỉ có thể ẩn, không xoá vĩnh viễn.' }
  return { ok: true, data: { ...data, accounts: data.accounts.filter((a) => a.id !== id) } }
}

/** Ẩn tài khoản số dư 0: giữ nguyên toàn bộ lịch sử. */
export function archiveAccount(data: WalletData, id: string, ctx: OpContext): OpResult {
  const account = data.accounts.find((a) => a.id === id)
  if (!account) return { ok: false, error: 'Không tìm thấy tài khoản.' }
  if (balanceOf(id, data.movements) !== 0) {
    return { ok: false, error: 'Tài khoản còn tiền. Hãy chuyển tiền hoặc điều chỉnh số dư về 0 trước.' }
  }
  const archivedAt = ctx.now.toISOString()
  return { ok: true, data: { ...data, accounts: data.accounts.map((a) => (a.id === id ? { ...a, archivedAt } : a)) } }
}

export function restoreAccount(data: WalletData, id: string): OpResult {
  if (!data.accounts.some((a) => a.id === id)) return { ok: false, error: 'Không tìm thấy tài khoản.' }
  return { ok: true, data: { ...data, accounts: data.accounts.map((a) => (a.id === id ? { ...a, archivedAt: null } : a)) } }
}

/** Một bản ghi chuyển tiền duy nhất: hai số dư cùng thay đổi, không thể lệch một bên. */
export function transfer(data: WalletData, input: TransferInput, ctx: OpContext): OpResult {
  const error = validateTransfer(input, data)
  if (error) return { ok: false, error }
  const from = data.accounts.find((a) => a.id === input.fromAccountId)!
  const to = data.accounts.find((a) => a.id === input.toAccountId)!
  return {
    ok: true,
    data: {
      ...data,
      movements: [
        ...data.movements,
        {
          id: ctx.newId(), kind: 'transfer', fromAccountId: from.id, toAccountId: to.id,
          fromName: from.name, toName: to.name, amount: input.amount,
          date: input.date, createdAt: ctx.now.toISOString(), note: input.note.trim(),
        },
      ],
    },
  }
}

export type HistoryKind = 'opening' | 'adjustment' | 'transfer_in' | 'transfer_out' | 'income' | 'expense'

export const HISTORY_KIND_LABEL: Record<HistoryKind, string> = {
  opening: 'Số dư ban đầu',
  adjustment: 'Điều chỉnh',
  transfer_in: 'Nhận chuyển tiền',
  transfer_out: 'Chuyển tiền đi',
  income: 'Thu nhập',
  expense: 'Chi tiêu',
}

export interface HistoryEntry {
  id: string
  date: string
  createdAt: string
  kind: HistoryKind
  title: string
  note: string
  amountIn: number
  amountOut: number
  balanceAfter: number
}

const chronological = (a: Movement, b: Movement) =>
  a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)

/** Lịch sử biến động của một tài khoản, mới nhất trước, kèm số dư sau mỗi lần. */
export function historyFor(accountId: string, data: WalletData): HistoryEntry[] {
  const nameOf = (id: string, snapshot: string) => {
    const a = data.accounts.find((x) => x.id === id)
    return a ? a.name : `${snapshot} (đã xoá)`
  }
  let running = 0
  const entries: HistoryEntry[] = []
  for (const m of [...data.movements].sort(chronological)) {
    if (!touches(accountId, m)) continue
    const delta = deltaFor(accountId, m)
    running += delta
    let kind: HistoryKind
    let title: string
    if (m.kind === 'transfer') {
      const out = m.fromAccountId === accountId
      kind = out ? 'transfer_out' : 'transfer_in'
      title = out ? `Chuyển đến ${nameOf(m.toAccountId, m.toName)}` : `Nhận từ ${nameOf(m.fromAccountId, m.fromName)}`
    } else if (m.kind === 'expense') {
      kind = 'expense'
      title = `${m.title || HISTORY_KIND_LABEL.expense} · ${categoryOf(data.categories, m.category).label}`
    } else if (m.kind === 'income') {
      kind = 'income'
      title = m.category || HISTORY_KIND_LABEL.income
    } else {
      kind = m.kind
      title = m.kind === 'opening' ? 'Số dư ban đầu' : 'Điều chỉnh số dư'
    }
    entries.push({
      id: m.id, date: m.date, createdAt: m.createdAt, kind, title, note: m.note,
      amountIn: delta > 0 ? delta : 0, amountOut: delta < 0 ? -delta : 0, balanceAfter: running,
    })
  }
  return entries.reverse()
}

export function recentTransfers(data: WalletData, limit = 5): TransferMovement[] {
  return data.movements
    .filter((m): m is TransferMovement => m.kind === 'transfer')
    .sort(chronological)
    .reverse()
    .slice(0, limit)
}

export interface ExpenseInput {
  title: string
  amount: number
  category: string
  date: string
  accountId: string
  method: PaymentMethod | ''
  note: string
}

export const MAX_EXPENSE_TITLE = 80

/** Kiểm tra mọi trường của khoản chi, trừ số dư (số dư kiểm tra riêng vì phụ thuộc thao tác tạo/sửa). */
export function validateExpenseFields(input: ExpenseInput, data: WalletData): string | null {
  const title = input.title.trim()
  if (!title) return 'Vui lòng nhập tên khoản chi.'
  if (title.length > MAX_EXPENSE_TITLE) return `Tên khoản chi tối đa ${MAX_EXPENSE_TITLE} ký tự.`
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return 'Số tiền phải lớn hơn 0.'
  if (!hasCategory(data.categories, input.category)) return 'Vui lòng chọn danh mục chi tiêu.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(new Date(`${input.date}T00:00:00`).getTime())) {
    return 'Vui lòng chọn ngày chi.'
  }
  const acc = data.accounts.find((a) => a.id === input.accountId)
  if (!input.accountId || !acc || !isActive(acc)) return 'Vui lòng chọn tài khoản thanh toán.'
  if (input.method !== '' && !isPaymentMethod(input.method)) return 'Phương thức thanh toán không hợp lệ.'
  return null
}

const buildExpense = (input: ExpenseInput, id: string, createdAt: string, source: MovementSource): ExpenseMovement => ({
  id, kind: 'expense', accountId: input.accountId, amount: input.amount,
  title: input.title.trim(), category: input.category, method: input.method, source,
  date: input.date, createdAt, note: input.note.trim(),
})

const notEnough = (name: string, available: number) => `Số dư ${name} không đủ (hiện có ${formatMoney(available)}).`

/** Ghi một khoản chi: trừ tiền khỏi tài khoản thanh toán. Không cho chi quá số dư (số dư không được âm). */
export function createExpense(data: WalletData, input: ExpenseInput, ctx: OpContext): OpResult {
  const error = validateExpenseFields(input, data)
  if (error) return { ok: false, error }
  const acc = data.accounts.find((a) => a.id === input.accountId)!
  const balance = balanceOf(acc.id, data.movements)
  if (input.amount > balance) return { ok: false, error: notEnough(acc.name, balance) }
  const expense = buildExpense(input, ctx.newId(), ctx.now.toISOString(), { type: 'manual' })
  return { ok: true, data: { ...data, movements: [...data.movements, expense] } }
}

/**
 * Sửa khoản chi: thay đúng biến động cũ (giữ nguyên id) trong một lần ghi —
 * số tiền cũ tự trả lại tài khoản cũ, số tiền mới trừ ở tài khoản mới; không thể trừ hai lần.
 */
export function updateExpense(data: WalletData, movementId: string, input: ExpenseInput): OpResult {
  const old = data.movements.find((x) => x.id === movementId)
  if (!old || old.kind !== 'expense') return { ok: false, error: 'Không tìm thấy khoản chi tiêu.' }
  const oldAcc = data.accounts.find((a) => a.id === old.accountId)
  if (oldAcc && !isActive(oldAcc)) return { ok: false, error: 'Tài khoản thanh toán cũ đang bị ẩn. Hãy hiện lại tài khoản trước.' }
  const error = validateExpenseFields(input, data)
  if (error) return { ok: false, error }
  const others = data.movements.filter((x) => x.id !== movementId)
  const acc = data.accounts.find((a) => a.id === input.accountId)!
  const available = balanceOf(acc.id, others)
  if (input.amount > available) return { ok: false, error: notEnough(acc.name, available) }
  const updated = buildExpense(input, old.id, old.createdAt, old.source)
  return { ok: true, data: { ...data, movements: data.movements.map((x) => (x.id === movementId ? updated : x)) } }
}

/** Xoá khoản chi: tiền trở lại đúng tài khoản đã thanh toán. Tài khoản đang ẩn thì phải hiện lại trước. */
export function deleteExpense(data: WalletData, movementId: string): OpResult {
  const m = data.movements.find((x) => x.id === movementId)
  if (!m || m.kind !== 'expense') return { ok: false, error: 'Không tìm thấy khoản chi tiêu.' }
  const acc = data.accounts.find((a) => a.id === m.accountId)
  if (acc && !isActive(acc)) return { ok: false, error: 'Tài khoản thanh toán đang bị ẩn. Hãy hiện lại tài khoản trước.' }
  return { ok: true, data: { ...data, movements: data.movements.filter((x) => x.id !== movementId) } }
}
