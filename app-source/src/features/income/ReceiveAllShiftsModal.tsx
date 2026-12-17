import DateInput from '@/components/common/DateInput'
import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2 } from 'lucide-react'
import Modal, { FormError } from '@/features/wallet/Modal'
import { ghostBtn, inputClass, primaryBtn } from '@/features/wallet/accountMeta'
import { formatMoney, todayIso } from '@/features/wallet/walletLogic'
import type { WalletAccount } from '@/features/wallet/types'
import type { WorkShift } from '@/features/shifts/useShifts'
import { shiftPay } from '@/features/shifts/shiftPay'
import { unpaidShiftsFingerprint } from './incomeLogic'
import { useSubmitLock } from '@/hooks/useSubmitLock'

interface Props {
  shifts: WorkShift[]
  accounts: WalletAccount[]
  balances: Record<string, number>
  onClose: () => void
  onSubmit: (input: { accountId: string; date: string; note: string; expectedFingerprint: string }) => Promise<string | null>
}

export default function ReceiveAllShiftsModal({ shifts, accounts, balances, onClose, onSubmit }: Props) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [date, setDate] = useState(todayIso())
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()
  const total = shifts.reduce((sum, shift) => sum + shiftPay(shift), 0)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const result = await run(() => onSubmit({ accountId, date, note: 'Nhận tiền nhiều ca làm', expectedFingerprint: unpaidShiftsFingerprint(shifts) }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title="Nhận tất cả các ca"
      icon={CheckCircle2}
      tint="sage"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={accounts.length === 0 || submitting} className={primaryBtn}>
            {submitting ? 'Đang ghi nhận…' : 'Xác nhận nhận tiền'}
          </button>
        </>
      }
    >
      <div className="rounded-xl bg-white/80 px-3 py-2">
        <p className="font-medium">{shifts.length} ca chưa nhận</p>
        <p className="text-xs text-ink-soft">Tổng tiền theo lương ca: {formatMoney(total)}</p>
      </div>
      {accounts.length === 0 ? (
        <p className="rounded-xl bg-butter/50 px-3 py-2 text-butter-dark">
          Bạn chưa có tài khoản nhận tiền. <Link to="/tai-khoan" className="font-medium underline">Tạo tài khoản trong Ví</Link>.
        </p>
      ) : (
        <>
          <label className="block">
            <span className="mb-1 block font-medium">Cộng tiền vào tài khoản</span>
            <select value={accountId} onChange={(event) => setAccountId(event.target.value)} className={inputClass}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>{account.name} · {formatMoney(balances[account.id] ?? 0)}</option>
              ))}
            </select>
          </label>
          <label className="block" htmlFor="date-income-receive-all-shifts">
            <span className="mb-1 block font-medium">Ngày nhận</span>
            <DateInput id="date-income-receive-all-shifts" value={date} onChange={setDate} className={inputClass} />
          </label>
          <p className="text-xs text-ink-soft">Mỗi ca được ghi nhận theo số lương dự kiến riêng, giúp tránh cộng trùng.</p>
        </>
      )}
      <FormError message={error} />
    </Modal>
  )
}
