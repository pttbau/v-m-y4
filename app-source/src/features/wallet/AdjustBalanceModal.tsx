import { useState, type FormEvent } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import Modal, { FormError } from './Modal'
import { ghostBtn, inputClass, primaryBtn } from './accountMeta'
import { formatMoney, formatMoneyInput, parseMoney } from './walletLogic'
import type { WalletAccount } from './types'
import { useSubmitLock } from '@/hooks/useSubmitLock'

interface Props {
  account: WalletAccount
  currentBalance: number
  onClose: () => void
  onSubmit: (newBalance: number, reason: string) => Promise<string | null>
}

/** Điều chỉnh số dư rõ ràng: hiện chênh lệch và ghi vào lịch sử, không ghi đè âm thầm. */
export default function AdjustBalanceModal({ account, currentBalance, onClose, onSubmit }: Props) {
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()
  const newBalance = parseMoney(value)
  const delta = value ? newBalance - currentBalance : 0

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!value) return setError('Vui lòng nhập số dư mới.')
    const result = await run(() => onSubmit(newBalance, reason))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title="Điều chỉnh số dư"
      icon={SlidersHorizontal}
      tint="butter"
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={submitting} className={primaryBtn}>
            {submitting ? 'Đang lưu…' : 'Lưu điều chỉnh'}
          </button>
        </>
      }
    >
      <p className="text-ink-soft">
        Dùng khi số dư trong <b className="text-ink">{account.name}</b> lệch với thực tế. Phần chênh lệch sẽ được ghi vào lịch sử.
      </p>
      <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2">
        <span className="text-ink-soft">Số dư hiện tại</span>
        <b>{formatMoney(currentBalance)}</b>
      </div>
      <label className="block">
        <span className="mb-1 block font-medium">Số dư thực tế mới (VND)</span>
        <input
          type="text" inputMode="numeric" placeholder="0" autoFocus value={value}
          onChange={(e) => setValue(formatMoneyInput(e.target.value))} className={inputClass}
        />
      </label>
      {value && (
        <p className={`text-xs font-medium ${delta > 0 ? 'text-sage-dark' : delta < 0 ? 'text-blush-dark' : 'text-ink-soft'}`}>
          {delta === 0 ? 'Không có chênh lệch.' : `Chênh lệch: ${delta > 0 ? '+' : ''}${formatMoney(delta)}`}
        </p>
      )}
      <label className="block">
        <span className="mb-1 block font-medium">Lý do (không bắt buộc)</span>
        <input type="text" maxLength={120} value={reason} placeholder="VD: Đối chiếu lại với sao kê" onChange={(e) => setReason(e.target.value)} className={inputClass} />
      </label>
      <FormError message={error} />
    </Modal>
  )
}
