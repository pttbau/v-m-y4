import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeftRight, CalendarPlus, Landmark, MinusCircle, PlusCircle, type LucideIcon } from 'lucide-react'
import { TINTS, type Tint } from '@/lib/tints'
import AddShiftModal from '@/features/shifts/AddShiftModal'
import ConfirmModal from '@/features/income/ConfirmModal'
import IncomeFormModal from '@/features/income/IncomeFormModal'
import { createManualIncome } from '@/features/income/incomeLogic'
import ExpenseModal from '@/features/wallet/ExpenseModal'
import TransferModal from '@/features/wallet/TransferModal'
import { useWallet } from '@/features/wallet/useWallet'
import { createExpense } from '@/features/wallet/walletLogic'

type Dialog = 'income' | 'expense' | 'transfer' | 'need-account' | 'need-two' | null

interface Action { key: 'shift' | 'income' | 'expense' | 'transfer'; label: string; icon: LucideIcon; tint: Tint }

const ACTIONS: Action[] = [
  { key: 'shift', label: 'Thêm ca', icon: CalendarPlus, tint: 'sky' },
  { key: 'income', label: 'Thêm thu nhập', icon: PlusCircle, tint: 'sage' },
  { key: 'expense', label: 'Thêm chi tiêu', icon: MinusCircle, tint: 'blush' },
  { key: 'transfer', label: 'Chuyển tiền', icon: ArrowLeftRight, tint: 'lavender' },
]

export default function QuickActions() {
  // Tự đọc Ví (đồng bộ với Tổng quan qua sự kiện thay đổi) — không phụ thuộc vào prop từ trang cha.
  const wallet = useWallet()
  const navigate = useNavigate()
  const [showAddShift, setShowAddShift] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)
  const accounts = wallet.activeAccounts

  const handleAction = (key: Action['key']) => {
    if (key === 'shift') return setShowAddShift(true)
    if (key === 'income') return setDialog('income')
    if (key === 'expense') return setDialog(accounts.length > 0 ? 'expense' : 'need-account')
    setDialog(accounts.length >= 2 ? 'transfer' : 'need-two')
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ACTIONS.map(({ key, label, icon: Icon, tint }) => (
          <button
            key={key}
            type="button"
            onClick={() => handleAction(key)}
            className="flex items-center gap-3 rounded-2xl border border-ink/5 bg-white/80 p-3 text-left text-sm font-medium shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TINTS[tint].icon}`}><Icon className="h-4 w-4" /></span>
            {label}
          </button>
        ))}
      </div>

      {showAddShift && (
        <AddShiftModal
          open
          onClose={() => setShowAddShift(false)}
          onSaved={() => setShowAddShift(false)}
        />
      )}
      {dialog === 'income' && (
        <IncomeFormModal income={null} received={false} onClose={close}
          onSubmit={(input) => wallet.apply(
            (d, ctx) => createManualIncome(d, input, ctx),
            { retryOnConflict: true },
          )} />
      )}
      {dialog === 'expense' && (
        <ExpenseModal accounts={accounts} categories={wallet.data.categories} balances={wallet.balances} onClose={close}
          onSubmit={(input) => wallet.apply(
            (d, ctx) => createExpense(d, input, ctx),
            { retryOnConflict: true },
          )} />
      )}
      {dialog === 'transfer' && (
        <TransferModal accounts={accounts} balances={wallet.balances} defaultFromId={null} onClose={close} onSubmit={wallet.transfer} />
      )}
      {(dialog === 'need-account' || dialog === 'need-two') && (
        <ConfirmModal
          title={dialog === 'need-account' ? 'Chưa có tài khoản' : 'Cần ít nhất 2 tài khoản'}
          icon={Landmark} tint="lavender" confirmLabel="Mở Ví & tài khoản" onClose={close}
          onConfirm={() => { void navigate({ to: '/tai-khoan' }); return null }}
        >
          <p>
            {dialog === 'need-account'
              ? 'Hãy tạo ít nhất một tài khoản (tiền mặt, ngân hàng hoặc ví điện tử) để ghi khoản chi từ tài khoản đó.'
              : `Bạn đang có ${accounts.length} tài khoản. Hãy tạo thêm tài khoản để chuyển tiền giữa chúng.`}
          </p>
        </ConfirmModal>
      )}
    </>
  )
}
