/**
 * Thu nhập = (1) tiền công dự kiến tính trực tiếp từ từng ca làm + (2) thu nhập khác do người dùng thêm.
 * - Thu nhập từ ca KHÔNG được lưu riêng: luôn tính lại từ dữ liệu Ca làm → sửa/xoá ca tự cập nhật, không thể trùng.
 * - "Đã nhận" = một biến động `income` trong Ví, gắn với ca (shiftId) hoặc khoản thu (incomeId).
 *   Chỉ khi người dùng đánh dấu đã nhận mới cộng tiền vào tài khoản.
 */
import { isPaidWork } from '@/features/shifts/shiftKind'
import type { WorkShift } from '@/features/shifts/useShifts'
import { shiftPay } from '@/features/shifts/shiftPay'
import type { CashflowMovement, ManualIncome, OpContext, OpResult, WalletData } from '@/features/wallet/types'
import { balanceOf, isActive } from '@/features/wallet/walletLogic'

export type IncomeOrigin = 'shift' | 'shift_deleted' | 'manual'

export interface Receipt {
  movementId: string
  accountId: string
  accountName: string
  amount: number
  date: string
  note: string
}

export interface IncomeItem {
  key: string
  origin: IncomeOrigin
  title: string
  date: string
  source: string
  note: string
  /** Số tiền dự kiến (ca làm: tính theo giờ × lương; thu nhập khác: số tiền đã nhập). */
  expected: number
  receipt: Receipt | null
  shift: WorkShift | null
  income: ManualIncome | null
}

export const SHIFT_SOURCE = 'Ca làm'

const isoToVn = (iso: string) => iso.split('-').reverse().join('/')
const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)

export const shiftIncomeTitle = (s: Pick<WorkShift, 'date' | 'place'>) =>
  `Ca làm ${isoToVn(s.date)}${s.place ? ` · ${s.place}` : ''}`

function incomeMovements(data: WalletData): CashflowMovement[] {
  return data.movements.filter((m): m is CashflowMovement => m.kind === 'income')
}

function toReceipt(m: CashflowMovement, data: WalletData): Receipt {
  const acc = data.accounts.find((a) => a.id === m.accountId)
  return {
    movementId: m.id, accountId: m.accountId, accountName: acc ? acc.name : 'Tài khoản đã xoá',
    amount: m.amount, date: m.date, note: m.note,
  }
}

export function receiptForShift(data: WalletData, shiftId: string): Receipt | null {
  const m = incomeMovements(data).find((x) => x.source.type === 'shift' && x.source.shiftId === shiftId)
  return m ? toReceipt(m, data) : null
}

export function receiptForIncome(data: WalletData, incomeId: string): Receipt | null {
  const m = incomeMovements(data).find((x) => x.source.type === 'income' && x.source.incomeId === incomeId)
  return m ? toReceipt(m, data) : null
}

export function buildIncomeItems(shifts: WorkShift[], data: WalletData): IncomeItem[] {
  const items: IncomeItem[] = []
  const shiftIds = new Set(shifts.map((s) => s.id))
  for (const s of shifts) {
    if (!isPaidWork(s)) {
      const receipt = receiptForShift(data, s.id)
      if (receipt) items.push({ key: 'legacy:' + s.id, origin: 'shift_deleted', title: shiftIncomeTitle(s), date: receipt.date, source: SHIFT_SOURCE,
        note: 'Lịch không tính lương; giữ nguyên khoản đã nhận trước khi phân loại.', expected: 0, receipt, shift: null, income: null })
      continue
    }
    items.push({
      key: `shift:${s.id}`, origin: 'shift', title: shiftIncomeTitle(s), date: s.date, source: SHIFT_SOURCE,
      note: '', expected: shiftPay(s), receipt: receiptForShift(data, s.id), shift: s, income: null,
    })
  }
  // Ca đã xoá nhưng tiền đã thực nhận: giữ lại vì đó là tiền thật trong ví.
  for (const m of incomeMovements(data)) {
    if (m.source.type === 'shift' && !shiftIds.has(m.source.shiftId)) {
      items.push({
        key: `movement:${m.id}`, origin: 'shift_deleted', title: m.category, date: m.date, source: SHIFT_SOURCE,
        note: 'Ca làm đã bị xoá, khoản tiền đã nhận được giữ lại.', expected: m.amount,
        receipt: toReceipt(m, data), shift: null, income: null,
      })
    }
  }
  for (const i of data.incomes) {
    items.push({
      key: `income:${i.id}`, origin: 'manual', title: i.title, date: i.date, source: i.source || 'Thu nhập khác',
      note: i.note, expected: i.amount, receipt: receiptForIncome(data, i.id), shift: null, income: i,
    })
  }
  return items.sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key))
}

export interface IncomeSummary {
  expected: number
  received: number
  pending: number
  count: number
}

export function summarizeIncome(items: IncomeItem[]): IncomeSummary {
  let expected = 0, received = 0, pending = 0
  for (const i of items) {
    expected += i.expected
    if (i.receipt) received += i.receipt.amount
    else pending += i.expected
  }
  return { expected, received, pending, count: items.length }
}

export const inMonth = (item: IncomeItem, month: string) => item.date.startsWith(month)

export interface ReceiveInput {
  accountId: string
  amount: number
  date: string
  note: string
}

function validateReceive(data: WalletData, input: ReceiveInput): string | null {
  const acc = data.accounts.find((a) => a.id === input.accountId)
  if (!input.accountId || !acc || !isActive(acc)) return 'Vui lòng chọn tài khoản nhận tiền.'
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return 'Số tiền thực nhận phải lớn hơn 0.'
  if (!isIsoDate(input.date)) return 'Vui lòng chọn ngày nhận.'
  return null
}

/** Đánh dấu đã nhận tiền công của một ca: cộng vào tài khoản đã chọn. Mỗi ca chỉ nhận một lần. */
export function receiveShiftIncome(data: WalletData, shift: WorkShift, input: ReceiveInput, ctx: OpContext): OpResult {
  if (!isPaidWork(shift)) return { ok: false, error: 'Chỉ lịch Công việc mới được nhận lương.' }
  if (receiptForShift(data, shift.id)) return { ok: false, error: 'Ca làm này đã được đánh dấu là đã nhận.' }
  const err = validateReceive(data, input)
  if (err) return { ok: false, error: err }
  return {
    ok: true,
    data: {
      ...data,
      movements: [
        ...data.movements,
        {
          id: ctx.newId(), kind: 'income', accountId: input.accountId, amount: input.amount,
          category: shiftIncomeTitle(shift), source: { type: 'shift', shiftId: shift.id },
          date: input.date, createdAt: ctx.now.toISOString(), note: input.note.trim(),
        },
      ],
    },
  }
}

export const unpaidShiftsFingerprint = (shifts: readonly WorkShift[]) => JSON.stringify(
  shifts.map(s => [s.id, s.date, s.start, s.end, s.breakMinutes, s.hourlyRate, s.place, s.segments ?? null])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
)

/** Nhận đồng loạt mọi ca chưa có biên nhận, giữ từng khoản thu gắn với đúng ca để chống trùng. */
export function receiveAllUnpaidShiftIncome(
  data: WalletData,
  shifts: WorkShift[],
  input: Pick<ReceiveInput, 'accountId' | 'date' | 'note'> & { expectedFingerprint?: string },
  ctx: OpContext,
): OpResult {
  const candidates = shifts.filter((shift) => isPaidWork(shift) && !receiptForShift(data, shift.id))
  if (input.expectedFingerprint !== undefined && input.expectedFingerprint !== unpaidShiftsFingerprint(candidates)) return { ok: false, error: 'Danh sách ca hoặc tiền lương đã thay đổi. Hãy đóng và mở lại xác nhận để kiểm tra tổng mới.' }
  if (candidates.length === 0) return { ok: false, error: 'Không có ca chưa nhận tiền.' }

  let next = data
  for (const shift of candidates) {
    const result = receiveShiftIncome(next, shift, { ...input, amount: shiftPay(shift) }, ctx)
    if (!result.ok) return result
    next = result.data
  }
  return { ok: true, data: next }
}

export function receiveManualIncome(data: WalletData, incomeId: string, input: ReceiveInput, ctx: OpContext): OpResult {
  const income = data.incomes.find((i) => i.id === incomeId)
  if (!income) return { ok: false, error: 'Không tìm thấy khoản thu nhập.' }
  if (receiptForIncome(data, incomeId)) return { ok: false, error: 'Khoản thu nhập này đã được đánh dấu là đã nhận.' }
  const err = validateReceive(data, input)
  if (err) return { ok: false, error: err }
  return {
    ok: true,
    data: {
      ...data,
      movements: [
        ...data.movements,
        {
          id: ctx.newId(), kind: 'income', accountId: input.accountId, amount: input.amount,
          category: income.title, source: { type: 'income', incomeId },
          date: input.date, createdAt: ctx.now.toISOString(), note: input.note.trim(),
        },
      ],
    },
  }
}

/** Chuyển về "Chưa nhận": gỡ khoản tiền khỏi tài khoản, nếu tài khoản còn đủ tiền. */
export function undoReceipt(data: WalletData, movementId: string): OpResult {
  const m = incomeMovements(data).find((x) => x.id === movementId)
  if (!m) return { ok: false, error: 'Không tìm thấy khoản đã nhận.' }
  const acc = data.accounts.find((a) => a.id === m.accountId)
  if (acc && !isActive(acc)) return { ok: false, error: 'Tài khoản nhận tiền đang bị ẩn. Hãy hiện lại tài khoản trước.' }
  if (balanceOf(m.accountId, data.movements) - m.amount < 0) {
    return { ok: false, error: 'Tài khoản không còn đủ tiền để hoàn tác (có thể tiền đã được chuyển đi).' }
  }
  return { ok: true, data: { ...data, movements: data.movements.filter((x) => x.id !== movementId) } }
}

export interface ManualIncomeInput {
  title: string
  amount: number
  date: string
  source: string
  note: string
}

function validateManual(input: ManualIncomeInput): string | null {
  if (!input.title.trim()) return 'Vui lòng nhập tên khoản thu.'
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return 'Số tiền phải lớn hơn 0.'
  if (!isIsoDate(input.date)) return 'Vui lòng chọn ngày.'
  return null
}

export function createManualIncome(data: WalletData, input: ManualIncomeInput, ctx: OpContext): OpResult {
  const err = validateManual(input)
  if (err) return { ok: false, error: err }
  const income: ManualIncome = {
    id: ctx.newId(), title: input.title.trim(), amount: input.amount, date: input.date,
    source: input.source.trim(), note: input.note.trim(), createdAt: ctx.now.toISOString(),
  }
  return { ok: true, data: { ...data, incomes: [...data.incomes, income] } }
}

export function updateManualIncome(data: WalletData, id: string, input: ManualIncomeInput): OpResult {
  const current = data.incomes.find((i) => i.id === id)
  if (!current) return { ok: false, error: 'Không tìm thấy khoản thu nhập.' }
  const err = validateManual(input)
  if (err) return { ok: false, error: err }
  if (receiptForIncome(data, id) && input.amount !== current.amount) {
    return { ok: false, error: 'Khoản này đã nhận. Hãy chuyển về "Chưa nhận" trước khi đổi số tiền.' }
  }
  const updated: ManualIncome = {
    ...current, title: input.title.trim(), amount: input.amount, date: input.date,
    source: input.source.trim(), note: input.note.trim(),
  }
  return { ok: true, data: { ...data, incomes: data.incomes.map((i) => (i.id === id ? updated : i)) } }
}

export function deleteManualIncome(data: WalletData, id: string): OpResult {
  if (!data.incomes.some((i) => i.id === id)) return { ok: false, error: 'Không tìm thấy khoản thu nhập.' }
  if (receiptForIncome(data, id)) {
    return { ok: false, error: 'Khoản này đã nhận tiền vào ví. Hãy chuyển về "Chưa nhận" trước khi xoá.' }
  }
  return { ok: true, data: { ...data, incomes: data.incomes.filter((i) => i.id !== id) } }
}
