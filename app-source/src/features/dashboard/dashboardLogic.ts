/**
 * Tổng quan chỉ TỔNG HỢP dữ liệu có sẵn (Ca làm + Ví), không lưu gì riêng.
 * - Dự kiến: tiền công tính từ ca + thu nhập khác đã khai báo.
 * - Đã nhận: biến động `income` trong Ví (mỗi ca/khoản chỉ nhận một lần → không cộng trùng).
 * - Số dư: tính từ biến động của các tài khoản đang dùng.
 */
import { isPaidWork } from '@/features/shifts/shiftKind'
import { shiftMonth } from '@/components/common/MonthSwitcher'
import { buildIncomeItems, inMonth, summarizeIncome, type IncomeSummary } from '@/features/income/incomeLogic'
import { shiftPay, shiftWorkedMinutes } from '@/features/shifts/shiftPay'
import type { WorkShift } from '@/features/shifts/useShifts'
import { categoryOf } from '@/features/expenses/categories'
import type { Movement, WalletData } from '@/features/wallet/types'

export interface MonthOverview {
  shiftCount: number
  workedMinutes: number
  shiftPay: number
  income: IncomeSummary
  /** Thu nhập khác (không phải từ ca) dự kiến trong tháng. */
  otherIncome: number
  /** Tổng chi tiêu đã ghi trong tháng. */
  expense: number
}

export function monthOverview(shifts: WorkShift[], data: WalletData, month: string): MonthOverview {
  const monthShifts = shifts.filter((s) => isPaidWork(s) && s.date.startsWith(month))
  const items = buildIncomeItems(shifts, data).filter((i) => inMonth(i, month))
  return {
    shiftCount: monthShifts.length,
    workedMinutes: monthShifts.reduce((sum, s) => sum + shiftWorkedMinutes(s), 0),
    shiftPay: monthShifts.reduce((sum, s) => sum + shiftPay(s), 0),
    income: summarizeIncome(items),
    otherIncome: items.filter((i) => i.origin === 'manual').reduce((sum, i) => sum + i.expected, 0),
    expense: data.movements.reduce((sum, m) => (m.kind === 'expense' && m.date.startsWith(month) ? sum + m.amount : sum), 0),
  }
}

export interface FlowPoint {
  month: string
  label: string
  /** Tiền thực nhận vào ví trong tháng (không tính chuyển tiền giữa các tài khoản). */
  income: number
  expense: number
}

/** n tháng liền nhau, kết thúc ở `endMonth`. */
export function monthlyFlow(data: WalletData, endMonth: string, n = 6): FlowPoint[] {
  return Array.from({ length: n }, (_, i) => {
    const month = shiftMonth(endMonth, i - (n - 1))
    let income = 0
    let expense = 0
    for (const m of data.movements) {
      if (!m.date.startsWith(month)) continue
      if (m.kind === 'income') income += m.amount
      else if (m.kind === 'expense') expense += m.amount
    }
    return { month, label: `T${Number(month.slice(5))}`, income, expense }
  })
}

const startKey = (s: WorkShift) => `${s.date} ${s.start}`

/** Ca gần nhất đã qua (trước hôm nay) và các ca từ hôm nay trở đi. */
export function shiftTimeline(shifts: WorkShift[], today: string, upcomingLimit = 4) {
  const sorted = [...shifts].sort((a, b) => startKey(a).localeCompare(startKey(b)))
  const past = sorted.filter((s) => s.date < today)
  return {
    last: past.at(-1) ?? null,
    upcoming: sorted.filter((s) => s.date >= today).slice(0, upcomingLimit),
  }
}

export interface Activity {
  id: string
  kind: 'income' | 'expense' | 'transfer'
  title: string
  date: string
  /** + tiền vào, − tiền ra, 0 với chuyển tiền (tổng tài sản không đổi). */
  signedAmount: number
  amount: number
  detail: string
  accountId: string
  accountName: string
}

/** Các giao dịch thu / chi / chuyển tiền mới nhất (không gồm số dư ban đầu và điều chỉnh). */
export function recentActivity(data: WalletData, limit = 6): Activity[] {
  const nameOf = (id: string, fallback = 'Tài khoản đã xoá') => data.accounts.find((a) => a.id === id)?.name ?? fallback
  const chronological = (a: Movement, b: Movement) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  const out: Activity[] = []
  for (const m of [...data.movements].sort(chronological).reverse()) {
    if (out.length >= limit) break
    if (m.kind === 'transfer') {
      out.push({
        id: m.id, kind: 'transfer', title: m.note || 'Chuyển tiền', date: m.date, signedAmount: 0, amount: m.amount,
        detail: `${nameOf(m.fromAccountId, m.fromName)} → ${nameOf(m.toAccountId, m.toName)}`, accountId: m.fromAccountId,
        accountName: nameOf(m.fromAccountId, m.fromName),
      })
    } else if (m.kind === 'income') {
      out.push({
        id: m.id, kind: 'income', title: m.category || 'Thu nhập', date: m.date, signedAmount: m.amount, amount: m.amount,
        detail: nameOf(m.accountId), accountId: m.accountId, accountName: nameOf(m.accountId),
      })
    } else if (m.kind === 'expense') {
      out.push({
        id: m.id, kind: 'expense', title: m.title || 'Chi tiêu', date: m.date, signedAmount: -m.amount, amount: m.amount,
        detail: `${categoryOf(data.categories, m.category).label} · ${nameOf(m.accountId)}`, accountId: m.accountId, accountName: nameOf(m.accountId),
      })
    }
  }
  return out
}
