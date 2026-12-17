/**
 * Truy vấn Chi tiêu (hàm thuần). Khoản chi KHÔNG lưu riêng: chính là các biến động `expense` trong Ví,
 * nên Ví, Tổng quan và trang Chi tiêu luôn đọc cùng một dữ liệu và không thể lệch hay trùng.
 * Thao tác ghi (tạo/sửa/xoá) nằm ở walletLogic.ts.
 */
import type { ExpenseMovement, WalletData } from '@/features/wallet/types'
import { categoryOf, type ExpenseCategory } from './categories'
import { normalizeText } from './textSearch'

export { normalizeText }

export interface ExpenseRow {
  expense: ExpenseMovement
  accountName: string
  accountArchived: boolean
  /** Danh mục hiện tại (mã không còn tồn tại → "Khác"). */
  category: ExpenseCategory
}

export type ExpenseSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'

export interface ExpenseFilter {
  query: string
  category: string // '' = tất cả
  accountId: string // '' = tất cả
  from: string // yyyy-mm-dd hoặc ''
  to: string
  sort: ExpenseSort
}

export const emptyFilter = (): ExpenseFilter => ({ query: '', category: '', accountId: '', from: '', to: '', sort: 'date_desc' })

export const SORT_OPTIONS: { value: ExpenseSort; label: string }[] = [
  { value: 'date_desc', label: 'Ngày mới nhất' },
  { value: 'date_asc', label: 'Ngày cũ nhất' },
  { value: 'amount_desc', label: 'Số tiền cao nhất' },
  { value: 'amount_asc', label: 'Số tiền thấp nhất' },
]


const newestFirst = (a: ExpenseMovement, b: ExpenseMovement) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

export function expensesOf(data: WalletData): ExpenseMovement[] {
  return data.movements.filter((m): m is ExpenseMovement => m.kind === 'expense').sort(newestFirst)
}

export function expenseRows(data: WalletData): ExpenseRow[] {
  return expensesOf(data).map((expense) => {
    const acc = data.accounts.find((a) => a.id === expense.accountId)
    return {
      expense, accountName: acc?.name ?? 'Tài khoản đã xoá', accountArchived: acc ? acc.archivedAt !== null : true,
      category: categoryOf(data.categories, expense.category),
    }
  })
}

/** Có đang lọc/tìm gì không (sắp xếp không tính là lọc). */
export const isFiltering = (f: ExpenseFilter) => Boolean(f.query.trim() || f.category || f.accountId || f.from || f.to)

/** Tìm theo tên, danh mục, ghi chú, tài khoản (không phân biệt dấu); các bộ lọc áp dụng đồng thời. */
export function filterExpenses(rows: ExpenseRow[], f: ExpenseFilter): ExpenseRow[] {
  const q = normalizeText(f.query)
  const out = rows.filter(({ expense: e, accountName, category }) =>
    (!q || [e.title, category.label, e.note, accountName].some((t) => normalizeText(t).includes(q))) &&
    (!f.category || category.id === f.category) &&
    (!f.accountId || e.accountId === f.accountId) &&
    (!f.from || e.date >= f.from) &&
    (!f.to || e.date <= f.to),
  )
  const cmp: Record<ExpenseSort, (a: ExpenseRow, b: ExpenseRow) => number> = {
    date_desc: (a, b) => newestFirst(a.expense, b.expense),
    date_asc: (a, b) => -newestFirst(a.expense, b.expense),
    amount_desc: (a, b) => b.expense.amount - a.expense.amount || newestFirst(a.expense, b.expense),
    amount_asc: (a, b) => a.expense.amount - b.expense.amount || newestFirst(a.expense, b.expense),
  }
  return [...out].sort(cmp[f.sort])
}

export interface CategoryTotal { id: string; label: string; total: number; count: number; category: ExpenseCategory }

/** Tổng theo danh mục trong tháng (yyyy-mm), lớn nhất trước; bỏ danh mục không có khoản chi. */
export function categoryTotals(data: WalletData, month: string): CategoryTotal[] {
  const month_ = expensesOf(data).filter((e) => e.date.startsWith(month))
  return data.categories
    .map((c) => {
      const items = month_.filter((e) => categoryOf(data.categories, e.category).id === c.id)
      return { id: c.id, label: c.label, total: items.reduce((s, e) => s + e.amount, 0), count: items.length, category: c }
    })
    .filter((c) => c.count > 0)
    .sort((a, b) => b.total - a.total)
}

export interface ExpenseStats {
  today: number
  todayCount: number
  month: number
  monthCount: number
  topCategory: CategoryTotal | null
  /** Tổng số khoản chi (mọi thời gian). */
  totalCount: number
  recent: ExpenseMovement[]
}

/**
 * Số liệu tính từ khoản chi thật; `today` dạng yyyy-mm-dd.
 * `month` (yyyy-mm) mặc định là tháng của `today` — dùng cho tổng chi tháng và danh mục nhiều nhất.
 */
export function expenseStats(data: WalletData, today: string, recentLimit = 5, month = today.slice(0, 7)): ExpenseStats {
  const all = expensesOf(data)
  const todays = all.filter((e) => e.date === today)
  const monthly = all.filter((e) => e.date.startsWith(month))
  return {
    today: todays.reduce((s, e) => s + e.amount, 0),
    todayCount: todays.length,
    month: monthly.reduce((s, e) => s + e.amount, 0),
    monthCount: monthly.length,
    topCategory: categoryTotals(data, month)[0] ?? null,
    totalCount: all.length,
    recent: all.slice(0, recentLimit),
  }
}
