import DateInput from '@/components/common/DateInput'
import { useState, type FormEvent } from 'react'
import { Pencil, PlusCircle } from 'lucide-react'
import Modal, { FormError } from '@/features/wallet/Modal'
import { ghostBtn, inputClass, primaryBtn } from '@/features/wallet/accountMeta'
import { formatMoneyInput, parseMoney, todayIso } from '@/features/wallet/walletLogic'
import type { ManualIncome } from '@/features/wallet/types'
import { useSubmitLock } from '@/hooks/useSubmitLock'
import type { ManualIncomeInput } from './incomeLogic'

interface Props {
  income: ManualIncome | null
  received: boolean
  onClose: () => void
  onSubmit: (input: ManualIncomeInput) => Promise<string | null>
}

export default function IncomeFormModal({ income, received, onClose, onSubmit }: Props) {
  const [title, setTitle] = useState(income?.title ?? '')
  const [amount, setAmount] = useState(income ? formatMoneyInput(String(income.amount)) : '')
  const [date, setDate] = useState(income?.date ?? todayIso())
  const [source, setSource] = useState(income?.source ?? '')
  const [note, setNote] = useState(income?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const result = await run(() => onSubmit({ title, amount: parseMoney(amount), date, source, note }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title={income ? 'Sửa khoản thu nhập' : 'Thêm thu nhập khác'}
      icon={income ? Pencil : PlusCircle}
      tint="sage"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={submitting} className={primaryBtn}>
            {submitting ? 'Đang lưu…' : income ? 'Lưu thay đổi' : 'Thêm thu nhập'}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block font-medium">Tên khoản thu <span className="text-blush-dark">*</span></span>
        <input type="text" autoFocus maxLength={80} value={title} placeholder="VD: Tiền tiêu vặt, Dạy kèm" onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block font-medium">Số tiền (VND) <span className="text-blush-dark">*</span></span>
          <input
            type="text" inputMode="numeric" placeholder="0" value={amount} disabled={received}
            onChange={(e) => setAmount(formatMoneyInput(e.target.value))} className={`${inputClass} disabled:opacity-60`}
          />
        </label>
        <label className="block" htmlFor="date-income-IncomeFormModal-1">
          <span className="mb-1 block font-medium">Ngày</span>
          <DateInput id="date-income-IncomeFormModal-1" value={date} onChange={(value) => setDate(value)} className={inputClass} />
        </label>
      </div>
      {received && <p className="text-xs text-ink-soft">Khoản này đã nhận nên không đổi được số tiền. Chuyển về “Chưa nhận” nếu cần sửa.</p>}
      <label className="block">
        <span className="mb-1 block font-medium">Nguồn thu</span>
        <input type="text" maxLength={60} value={source} placeholder="VD: Gia đình, Freelance, Học bổng" onChange={(e) => setSource(e.target.value)} className={inputClass} />
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Ghi chú (không bắt buộc)</span>
        <input type="text" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </label>
      <p className="text-xs text-ink-soft">Khoản mới ở trạng thái “Chưa nhận”. Khi đã có tiền, bấm “Đã nhận” để cộng vào tài khoản.</p>
      <FormError message={error} />
    </Modal>
  )
}
