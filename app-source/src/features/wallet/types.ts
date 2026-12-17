import type { ExpenseCategory } from '@/features/expenses/categories'
import type { Tint } from '@/lib/tints'

export type WalletAccountType = 'cash' | 'bank' | 'ewallet' | 'other'

export interface WalletAccount {
  id: string
  name: string
  type: WalletAccountType
  color: Tint
  note: string
  createdAt: string // ISO datetime
  /** Đã ẩn (vô hiệu hoá) — giữ nguyên lịch sử, không tính vào danh sách đang dùng. */
  archivedAt: string | null
}

interface MovementBase {
  id: string
  date: string // yyyy-mm-dd
  createdAt: string // ISO datetime, dùng để sắp xếp trong cùng ngày
  note: string
}

/** Số dư ban đầu hoặc điều chỉnh số dư: amount có dấu (+ tăng, − giảm). */
export interface BalanceMovement extends MovementBase {
  kind: 'opening' | 'adjustment'
  accountId: string
  amount: number
}

/** Chuyển tiền giữa hai tài khoản của chính mình: amount luôn dương, không phải thu/chi. */
export interface TransferMovement extends MovementBase {
  kind: 'transfer'
  fromAccountId: string
  toAccountId: string
  fromName: string
  toName: string
  amount: number
}

/** Nguồn gốc của một khoản thu/chi (để sau này nối với Ca làm, Thu nhập, Chi tiêu). */
export type MovementSource =
  | { type: 'manual' }
  | { type: 'shift'; shiftId: string }
  | { type: 'income'; incomeId: string }

/** Tiền vào một tài khoản (từ ca làm hoặc thu nhập khác): amount luôn dương. */
export interface IncomeMovement extends MovementBase {
  kind: 'income'
  accountId: string
  amount: number
  /** Tên hiển thị của khoản thu (VD "Lương ca 23/11"). */
  category: string
  source: MovementSource
}

/** Phương thức thanh toán của khoản chi ('' = không ghi). */
export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'qr' | 'other'

/** Khoản chi trả từ một tài khoản: amount luôn dương, số dư tài khoản bị trừ đúng bằng amount. */
export interface ExpenseMovement extends MovementBase {
  kind: 'expense'
  accountId: string
  amount: number
  /** Tên khoản chi, VD "Ăn trưa". */
  title: string
  /** Mã danh mục trong `WalletData.categories` (quản lý ở Cài đặt). */
  category: string
  method: PaymentMethod | ''
  source: MovementSource
}

export type CashflowMovement = IncomeMovement | ExpenseMovement

export type Movement = BalanceMovement | TransferMovement | CashflowMovement

/**
 * Khoản thu nhập khác do người dùng tự thêm (không phải từ ca làm).
 * Trạng thái "Đã nhận" không lưu ở đây: nó chính là biến động `income` có source { type: 'income', incomeId }.
 */
export interface ManualIncome {
  id: string
  title: string
  amount: number
  date: string // yyyy-mm-dd
  source: string // nguồn thu, VD "Gia đình", "Freelance"
  note: string
  createdAt: string
}

export const WALLET_DATA_VERSION = 4

export interface WalletData {
  version: typeof WALLET_DATA_VERSION
  accounts: WalletAccount[]
  movements: Movement[]
  incomes: ManualIncome[]
  /** Danh mục chi tiêu do người dùng quản lý ở Cài đặt (nguồn duy nhất). */
  categories: ExpenseCategory[]
}

export interface AccountDetailsInput {
  name: string
  type: WalletAccountType | ''
  color: Tint
  note: string
}

export interface AccountInput extends AccountDetailsInput {
  balance: number
}

export interface TransferInput {
  fromAccountId: string
  toAccountId: string
  amount: number
  date: string
  note: string
}

export interface OpContext {
  newId: () => string
  now: Date
}

export type OpResult = { ok: true; data: WalletData } | { ok: false; error: string }

/** Cách xử lý khi người dùng muốn xoá: chặn (còn tiền), ẩn (đã có lịch sử) hoặc xoá hẳn. */
export type RemovalPlan = 'blocked' | 'archive' | 'delete'
