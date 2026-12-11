import DateInput from '@/components/common/DateInput'
import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2 } from 'lucide-react'
import Modal, { FormError } from '@/features/wallet/Modal'
import { ghostBtn, inputClass, primaryBtn } from '@/features/wallet/accountMeta'
import { formatMoney, formatMoneyInput, parseMoney, todayIso } from '@/features/wallet/walletLogic'
import type { WalletAccount } from '@/features/wallet/types'
import { useSubmitLock } from '@/hooks/useSubmitLock'
import type { IncomeItem, ReceiveInput } from './incomeLogic'

interface Props {
  item: IncomeItem
  accounts: WalletAccount[]
  balances: Record<string, number>
  onClose: () => void
  onSubmit: (input: ReceiveInput) => Promise<string | null>
}

/** Ghi nhận đã nhận tiền: số tiền thực nhận được cộng vào tài khoản đã chọn. */
export default function ReceiveIncomeModal({ item, accounts, balances, onClose, onSubmit }: Props) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [amount, setAmount] = useState(formatMoneyInput(String(item.expected)))
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()
  const actual = parseMoney(amount)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const result = await run(() => onSubmit({ accountId, amount: actual, date, note }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title="Đánh dấu đã nhận"
      icon={CheckCircle2}
      tint="sage"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={accounts.length === 0 || submitting} className={primaryBtn}>
            {submitting ? 'Đang ghi nhận…' : 'Xác nhận đã nhận'}
          </button>
        </>
      }
    >
      <div className="rounded-xl bg-white/80 px-3 py-2">
        <p className="font-medium">{item.title}</p>
        <p className="text-xs text-ink-soft">Dự kiến: {formatMoney(item.expected)}</p>
      </div>
      {accounts.length === 0 ? (
        <p className="rounded-xl bg-butter/50 px-3 py-2 text-butter-dark">
          Bạn chưa có tài khoản nào để nhận tiền.{' '}
          <Link to="/tai-khoan" className="font-medium underline">Tạo tài khoản ở Ví & tài khoản</Link>.
        </p>
      ) : (
        <>
          <label className="block">
            <span className="mb-1 block font-medium">Nhận vào tài khoản</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} · {formatMoney(balances[a.id] ?? 0)}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block font-medium">Số tiền thực nhận</span>
              <input type="text" inputMode="numeric" value={amount} onChange={(e) => setAmount(formatMoneyInput(e.target.value))} className={inputClass} />
            </label>
            <label className="block" htmlFor="date-income-ReceiveIncomeModal-1">
              <span className="mb-1 block font-medium">Ngày nhận</span>
              <DateInput id="date-income-ReceiveIncomeModal-1" value={date} onChange={(value) => setDate(value)} className={inputClass} />
            </label>
          </div>
          {amount && actual !== item.expected && (
            <p className="text-xs text-ink-soft">
              Khác dự kiến {actual > item.expected ? '+' : '-'}{formatMoney(Math.abs(actual - item.expected))} (VD: có tip, phụ cấp hoặc bị trừ).
            </p>
          )}
          <label className="block">
            <span className="mb-1 block font-medium">Ghi chú (không bắt buộc)</span>
            <input type="text" maxLength={120} value={note} placeholder="VD: Gồm 20.000đ tiền tip" onChange={(e) => setNote(e.target.value)} className={inputClass} />
          </label>
        </>
      )}
      <FormError message={error} />
    </Modal>
  )
}
