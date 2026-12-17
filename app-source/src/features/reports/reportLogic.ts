import { isPaidWork } from '@/features/shifts/shiftKind'
/**
 * Báo cáo (hàm thuần) — chỉ TỔNG HỢP dữ liệu có sẵn, không lưu gì riêng:
 * - Thu nhập thực nhận = biến động `income` trong Ví, tính theo NGÀY NHẬN (mỗi ca/khoản chỉ có tối đa 1 → không trùng).
 * - Thu nhập dự kiến / chưa nhận = từ Ca làm + thu nhập khác (buildIncomeItems), tính theo ngày làm / ngày của khoản thu.
 * - Chi tiêu = biến động `expense`. Chuyển tiền giữa tài khoản KHÔNG phải thu hay chi.
 */
import { categoryOf, type ExpenseCategory } from '@/features/expenses/categories'
import { buildIncomeItems, summarizeIncome, type IncomeSummary } from '@/features/income/incomeLogic'
import type { WorkShift } from '@/features/shifts/useShifts'
import type { ExpenseMovement, IncomeMovement, WalletData } from '@/features/wallet/types'
import { summarize } from '@/features/wallet/walletLogic'

export type PeriodKind = 'week' | 'month' | 'year' | 'custom'

/** Khoảng thời gian, gồm cả hai đầu (yyyy-mm-dd). */
export interface Period { kind: PeriodKind; from: string; to: string }

// ---- Ngày (tính theo UTC để không lệch múi giờ) ----
const toUtc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1))
}
const fromUtc = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (iso: string, n: number) => {
  const d = toUtc(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return fromUtc(d)
}
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000)
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate() // m: 1..12
const pad = (n: number) => String(n).padStart(2, '0')
const vnDate = (iso: string) => iso.split('-').reverse().join('/')
const vnDayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
export const inRange = (date: string, p: Pick<Period, 'from' | 'to'>) => date >= p.from && date <= p.to

/** Kỳ chứa ngày `anchor`: tuần (Thứ 2 → Chủ nhật), tháng hoặc năm. */
export function periodFor(kind: Exclude<PeriodKind, 'custom'>, anchor: string): Period {
  const [y, m] = anchor.split('-').map(Number) as [number, number]
  if (kind === 'year') return { kind, from: `${y}-01-01`, to: `${y}-12-31` }
  if (kind === 'month') return { kind, from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDayOfMonth(y, m))}` }
  const dow = (toUtc(anchor).getUTCDay() + 6) % 7 // 0 = Thứ 2
  const from = addDays(anchor, -dow)
  return { kind, from, to: addDays(from, 6) }
}

/** Kỳ trước (-1) / sau (+1) cùng độ dài. Khoảng tự chọn lùi/tiến đúng số ngày của nó. */
export function shiftPeriod(p: Period, dir: 1 | -1): Period {
  if (p.kind === 'week') return periodFor('week', addDays(p.from, 7 * dir))
  if (p.kind === 'month') {
    const [y, m] = p.from.split('-').map(Number) as [number, number]
    const d = new Date(Date.UTC(y, m - 1 + dir, 1))
    return periodFor('month', fromUtc(d))
  }
  if (p.kind === 'year') return periodFor('year', `${Number(p.from.slice(0, 4)) + dir}-01-01`)
  const len = daysBetween(p.from, p.to) + 1
  return { kind: 'custom', from: addDays(p.from, len * dir), to: addDays(p.to, len * dir) }
}

export function periodLabel(p: Period): string {
  if (p.kind === 'year') return `Năm ${p.from.slice(0, 4)}`
  if (p.kind === 'month') return `Tháng ${Number(p.from.slice(5, 7))}/${p.from.slice(0, 4)}`
  if (p.kind === 'week') return `Tuần ${vnDayMonth(p.from)} – ${vnDate(p.to)}`
  return `${vnDate(p.from)} – ${vnDate(p.to)}`
}

/** Tên ngắn của kỳ trước để so sánh ("tuần trước", "tháng trước"...). */
export const previousLabel = (k: PeriodKind) =>
  k === 'week' ? 'tuần trước' : k === 'month' ? 'tháng trước' : k === 'year' ? 'năm trước' : 'kỳ trước'

// ---- Chia kỳ thành các cột cho biểu đồ ----
export interface Bucket { key: string; label: string; from: string; to: string }

const WEEKDAY = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export function bucketsFor(p: Period): Bucket[] {
  const days = daysBetween(p.from, p.to) + 1
  const byDay = (label: (iso: string, i: number) => string) =>
    Array.from({ length: days }, (_, i) => {
      const d = addDays(p.from, i)
      return { key: d, label: label(d, i), from: d, to: d }
    })
  if (p.kind === 'week') return byDay((_, i) => WEEKDAY[i % 7]!)
  if (p.kind === 'month') return byDay((d) => String(Number(d.slice(8, 10))))
  if (p.kind === 'custom' && days <= 31) return byDay(vnDayMonth)
  if (p.kind === 'custom' && days <= 120) {
    const out: Bucket[] = []
    for (let start = p.from; start <= p.to; start = addDays(start, 7)) {
      const end = addDays(start, 6) > p.to ? p.to : addDays(start, 6)
      out.push({ key: start, label: vnDayMonth(start), from: start, to: end })
    }
    return out
  }
  // Theo tháng (năm, hoặc khoảng tự chọn dài): cắt theo hai đầu khoảng.
  const out: Bucket[] = []
  let [y, m] = p.from.split('-').map(Number) as [number, number]
  for (;;) {
    const mFrom = `${y}-${pad(m)}-01`
    if (mFrom > p.to) break
    const mTo = `${y}-${pad(m)}-${pad(lastDayOfMonth(y, m))}`
    out.push({
      key: `${y}-${pad(m)}`, label: p.kind === 'year' ? `T${m}` : `${m}/${String(y).slice(2)}`,
      from: mFrom < p.from ? p.from : mFrom, to: mTo > p.to ? p.to : mTo,
    })
    m += 1
    if (m > 12) { m = 1; y += 1 }
  }
  return out
}

// ---- Số liệu ----
export interface CategorySlice {
  id: string; label: string; total: number; count: number; share: number
  category: ExpenseCategory
  /** Khoản chi của danh mục trong kỳ, mới nhất trước. */
  items: ExpenseMovement[]
}
export interface FlowBucket extends Bucket { income: number; expense: number }

export interface Report {
  period: Period
  /** Tiền thực nhận vào ví trong kỳ (theo ngày nhận). */
  received: number
  receivedFromShift: number
  receivedOther: number
  expense: number
  /** received − expense */
  net: number
  /** Tổng số dư các tài khoản đang dùng (hiện tại, không phụ thuộc kỳ). */
  balance: number
  expenseCount: number
  avgExpense: number
  largestExpense: ExpenseMovement | null
  categories: CategorySlice[]
  /** Các khoản thu nhập có ngày (ngày làm / ngày khoản thu) trong kỳ — dự kiến, đã nhận, chưa nhận. */
  income: IncomeSummary & { expectedFromShift: number; expectedOther: number; shiftCount: number }
  flow: FlowBucket[]
  expenses: ExpenseMovement[]
}

const byNewest = (a: ExpenseMovement, b: ExpenseMovement) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

export function buildReport(shifts: WorkShift[], data: WalletData, period: Period): Report {
  const incomes = data.movements.filter((m): m is IncomeMovement => m.kind === 'income' && inRange(m.date, period))
  const expenses = data.movements.filter((m): m is ExpenseMovement => m.kind === 'expense' && inRange(m.date, period)).sort(byNewest)
  const received = incomes.reduce((s, m) => s + m.amount, 0)
  const receivedFromShift = incomes.filter((m) => m.source.type === 'shift').reduce((s, m) => s + m.amount, 0)
  const expense = expenses.reduce((s, m) => s + m.amount, 0)

  const categories = data.categories.map((c) => {
    const items = expenses.filter((e) => categoryOf(data.categories, e.category).id === c.id)
    const total = items.reduce((s, e) => s + e.amount, 0)
    return { id: c.id, label: c.label, total, count: items.length, share: expense > 0 ? total / expense : 0, category: c, items }
  })
    .filter((c) => c.count > 0)
    .sort((a, b) => b.total - a.total)

  const largestExpense = expenses.reduce<ExpenseMovement | null>((best, e) => (!best || e.amount > best.amount ? e : best), null)

  const items = buildIncomeItems(shifts, data).filter((i) => inRange(i.date, period))
  const sumExpected = (pred: (o: string) => boolean) => items.filter((i) => pred(i.origin)).reduce((s, i) => s + i.expected, 0)

  const flow = bucketsFor(period).map((b) => ({
    ...b,
    income: incomes.filter((m) => inRange(m.date, b)).reduce((s, m) => s + m.amount, 0),
    expense: expenses.filter((m) => inRange(m.date, b)).reduce((s, m) => s + m.amount, 0),
  }))

  return {
    period,
    received,
    receivedFromShift,
    receivedOther: received - receivedFromShift,
    expense,
    net: received - expense,
    balance: summarize(data).total,
    expenseCount: expenses.length,
    avgExpense: expenses.length ? Math.round(expense / expenses.length) : 0,
    largestExpense,
    categories,
    income: {
      ...summarizeIncome(items),
      expectedFromShift: sumExpected((o) => o !== 'manual'),
      expectedOther: sumExpected((o) => o === 'manual'),
      shiftCount: shifts.filter((s) => isPaidWork(s) && inRange(s.date, period)).length,
    },
    flow,
    expenses,
  }
}

/** % thay đổi so với kỳ trước; null khi kỳ trước bằng 0 (không so được). */
export const percentChange = (current: number, previous: number): number | null =>
  previous === 0 ? null : Math.round(((current - previous) / previous) * 100)

export interface TrendPoint { label: string; current: number | null; previous: number | null }

/**
 * Chi tiêu cộng dồn của kỳ này so với kỳ trước, ghép theo thứ tự cột (ngày 1 với ngày 1...).
 * Có `today`: đường kỳ này dừng ở hôm nay thay vì kéo phẳng sang các ngày chưa tới.
 */
export function spendingTrend(current: FlowBucket[], previous: FlowBucket[], today?: string): TrendPoint[] {
  const cumulative = (xs: FlowBucket[]) => {
    let run = 0
    return xs.map((x) => (run += x.expense))
  }
  const c = cumulative(current)
  const p = cumulative(previous)
  return Array.from({ length: Math.max(c.length, p.length) }, (_, i) => ({
    label: current[i]?.label ?? previous[i]?.label ?? '',
    current: current[i] && (!today || current[i]!.from <= today) ? c[i]! : null,
    previous: p[i] ?? null,
  }))
}

/** Rút gọn tiền cho trục biểu đồ: 1500000 -> "1,5tr", 250000 -> "250k". */
export function compactMoney(n: number): string {
  const a = Math.abs(n)
  const fmt = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',')
  if (a >= 1_000_000_000) return `${fmt(n / 1_000_000_000)}tỷ`
  if (a >= 1_000_000) return `${fmt(n / 1_000_000)}tr`
  if (a >= 1_000) return `${fmt(n / 1_000)}k`
  return String(n)
}
