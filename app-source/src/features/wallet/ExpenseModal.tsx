import DateInput from '@/components/common/DateInput'
import { useState, type FormEvent } from 'react'
import { MinusCircle } from 'lucide-react'
import Modal, { FormError } from './Modal'
import { ghostBtn, inputClass, primaryBtn } from './accountMeta'
import { formatMoney, formatMoneyInput, parseMoney, todayIso, type ExpenseInput } from './walletLogic'
import type { ExpenseMovement, PaymentMethod, WalletAccount } from './types'
import { PAYMENT_METHODS, type ExpenseCategory } from '@/features/expenses/categories'
import { useSubmitLock } from '@/hooks/useSubmitLock'

interface Props {
  accounts: WalletAccount[]
  /** Danh mục từ Cài đặt (wallet.data.categories). */
  categories: ExpenseCategory[]
  balances: Record<string, number>
  /** Khoản chi đang sửa; bỏ trống khi thêm mới. */
  expense?: ExpenseMovement | null
  onClose: () => void
  onSubmit: (input: ExpenseInput) => Promise<string | null>
}

/** Thêm / sửa khoản chi: tiền bị trừ ngay khỏi tài khoản đã chọn. */
export default function ExpenseModal({ accounts, categories, balances, expense = null, onClose, onSubmit }: Props) {
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(expense ? formatMoneyInput(String(expense.amount)) : '')
  const [category, setCategory] = useState(expense?.category ?? '')
  const [date, setDate] = useState(expense?.date ?? todayIso())
  const [accountId, setAccountId] = useState(expense?.accountId ?? accounts[0]?.id ?? '')
  const [method, setMethod] = useState<PaymentMethod | ''>(expense?.method ?? '')
  const [note, setNote] = useState(expense?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const result = await run(() => onSubmit({
      title,
      amount: parseMoney(amount),
      category,
      date,
      accountId,
      method,
      note,
    }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title={expense ? 'Sửa khoản chi' : 'Thêm khoản chi'} icon={MinusCircle} tint="blush" onClose={onClose} onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={submitting} className={primaryBtn}>
            {submitting ? 'Đang lưu…' : expense ? 'Lưu thay đổi' : 'Ghi chi tiêu'}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block font-medium">Tên khoản chi <span className="text-blush-dark">*</span></span>
        <input type="text" autoFocus maxLength={80} value={title} placeholder="VD: Ăn trưa, Tiền điện" onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block font-medium">Số tiền (VND) <span className="text-blush-dark">*</span></span>
          <input type="text" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(formatMoneyInput(e.target.value))} className={inputClass} />
        </label>
        <label className="block" htmlFor="date-wallet-ExpenseModal-1">
          <span className="mb-1 block font-medium">Ngày chi <span className="text-blush-dark">*</span></span>
          <DateInput id="date-wallet-ExpenseModal-1" value={date} onChange={(value) => setDate(value)} className={inputClass} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block font-medium">Danh mục <span className="text-blush-dark">*</span></span>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
          <option value="">Chọn danh mục</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Trả từ tài khoản <span className="text-blush-dark">*</span></span>
        <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
          <option value="">Chọn tài khoản</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {/* Khi sửa, khoản chi cũ được hoàn lại trước nên số dùng được = số dư + số tiền cũ */}
              {a.name} · {formatMoney((balances[a.id] ?? 0) + (expense && expense.accountId === a.id ? expense.amount : 0))}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Phương thức thanh toán (không bắt buộc)</span>
        <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | '')} className={inputClass}>
          <option value="">Không ghi</option>
          {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Ghi chú (không bắt buộc)</span>
        <input type="text" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </label>
      <p className="text-xs text-ink-soft">
        {expense
          ? 'Khi lưu, số tiền cũ được hoàn về tài khoản cũ và số tiền mới được trừ ở tài khoản đã chọn.'
          : 'Số tiền sẽ được trừ ngay khỏi tài khoản đã chọn. Ghi nhầm có thể sửa hoặc xoá ở trang Chi tiêu.'}
      </p>
      <FormError message={error} />
    </Modal>
  )
}
