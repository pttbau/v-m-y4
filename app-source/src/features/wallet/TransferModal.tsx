import DateInput from '@/components/common/DateInput'
import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowLeftRight } from 'lucide-react'
import Modal, { FormError } from './Modal'
import { ghostBtn, inputClass, primaryBtn } from './accountMeta'
import { formatMoney, formatMoneyInput, parseMoney, todayIso } from './walletLogic'
import type { TransferInput, WalletAccount } from './types'
import { useSubmitLock } from '@/hooks/useSubmitLock'

interface Props {
  accounts: WalletAccount[]
  balances: Record<string, number>
  defaultFromId: string | null
  onClose: () => void
  onSubmit: (input: TransferInput) => Promise<string | null>
}

export default function TransferModal({ accounts, balances, defaultFromId, onClose, onSubmit }: Props) {
  const [fromId, setFromId] = useState(defaultFromId ?? accounts[0]?.id ?? '')
  const [toId, setToId] = useState(() => accounts.find((a) => a.id !== (defaultFromId ?? accounts[0]?.id))?.id ?? '')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const result = await run(() => onSubmit({
      fromAccountId: fromId,
      toAccountId: toId,
      amount: parseMoney(amount),
      date,
      note,
    }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  const option = (a: WalletAccount) => (
    <option key={a.id} value={a.id}>{a.name} · {formatMoney(balances[a.id] ?? 0)}</option>
  )

  return (
    <Modal
      title="Chuyển tiền"
      icon={ArrowLeftRight}
      tint="lavender"
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={submitting} className={primaryBtn}>
            {submitting ? 'Đang chuyển…' : 'Chuyển tiền'}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block font-medium">Tài khoản nguồn</span>
        <select value={fromId} onChange={(e) => setFromId(e.target.value)} className={inputClass}>
          <option value="">Chọn tài khoản</option>
          {accounts.map(option)}
        </select>
      </label>
      <div className="flex justify-center text-ink-soft"><ArrowDown className="h-4 w-4" /></div>
      <label className="block">
        <span className="mb-1 block font-medium">Tài khoản nhận</span>
        <select value={toId} onChange={(e) => setToId(e.target.value)} className={inputClass}>
          <option value="">Chọn tài khoản</option>
          {accounts.filter((a) => a.id !== fromId).map(option)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block font-medium">Số tiền chuyển (VND)</span>
          <input type="text" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(formatMoneyInput(e.target.value))} className={inputClass} />
        </label>
        <label className="block" htmlFor="date-wallet-TransferModal-1">
          <span className="mb-1 block font-medium">Ngày chuyển</span>
          <DateInput id="date-wallet-TransferModal-1" value={date} onChange={(value) => setDate(value)} className={inputClass} />
        </label>
      </div>
      {fromId && balances[fromId] !== undefined && (
        <p className="text-xs text-ink-soft">Số dư có thể chuyển: <b className="text-ink">{formatMoney(balances[fromId] ?? 0)}</b></p>
      )}
      <label className="block">
        <span className="mb-1 block font-medium">Nội dung chuyển tiền (không bắt buộc)</span>
        <input type="text" value={note} maxLength={120} placeholder="VD: Rút tiền tiêu tuần" onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </label>
      <p className="text-xs text-ink-soft">Chuyển tiền giữa các tài khoản của bạn không tính là thu nhập hay chi tiêu.</p>
      <FormError message={error} />
    </Modal>
  )
}
