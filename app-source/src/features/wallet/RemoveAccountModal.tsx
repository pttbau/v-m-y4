import { useState, type FormEvent } from 'react'
import { AlertTriangle, EyeOff, Trash2 } from 'lucide-react'
import Modal, { FormError } from './Modal'
import { dangerBtn, ghostBtn, primaryBtn, secondaryBtn } from './accountMeta'
import { formatMoney } from './walletLogic'
import type { RemovalPlan, WalletAccount } from './types'

interface Props {
  account: WalletAccount
  balance: number
  plan: RemovalPlan
  onClose: () => void
  onDelete: () => Promise<string | null>
  onArchive: () => Promise<string | null>
  onTransfer: () => void
  onAdjust: () => void
}

/**
 * Xoá an toàn: còn tiền → chặn; đã có lịch sử → chỉ ẩn (giữ dữ liệu); chưa dùng → xoá vĩnh viễn.
 */
export default function RemoveAccountModal({ account, balance, plan, onClose, onDelete, onArchive, onTransfer, onAdjust }: Props) {
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (plan === 'blocked') return
    const err = await (plan === 'archive' ? onArchive() : onDelete())
    if (err) return setError(err)
    onClose()
  }

  const title = plan === 'archive' ? 'Ẩn tài khoản?' : plan === 'delete' ? 'Xoá tài khoản?' : 'Chưa thể xoá tài khoản'

  return (
    <Modal
      title={title}
      icon={plan === 'archive' ? EyeOff : plan === 'delete' ? Trash2 : AlertTriangle}
      tint="blush"
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        plan === 'blocked' ? (
          <>
            <button type="button" onClick={onClose} className={ghostBtn}>Đóng</button>
            <button type="button" onClick={onAdjust} className={secondaryBtn}>Điều chỉnh số dư</button>
            <button type="button" onClick={onTransfer} className={primaryBtn}>Chuyển tiền đi</button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
            <button type="submit" className={dangerBtn}>{plan === 'archive' ? 'Ẩn tài khoản' : 'Xoá vĩnh viễn'}</button>
          </>
        )
      }
    >
      {plan === 'blocked' && (
        <>
          <p><b>{account.name}</b> vẫn còn <b>{formatMoney(balance)}</b>.</p>
          <p className="text-ink-soft">
            Để số liệu không bị sai, hãy chuyển số tiền này sang tài khoản khác, hoặc điều chỉnh số dư về 0đ nếu số tiền không còn thật, rồi thử lại.
          </p>
        </>
      )}
      {plan === 'archive' && (
        <>
          <p><b>{account.name}</b> đã có lịch sử giao dịch nên sẽ được <b>ẩn</b> thay vì xoá vĩnh viễn.</p>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            <li>Toàn bộ lịch sử của tài khoản này và các tài khoản liên quan được giữ nguyên.</li>
            <li>Tài khoản không còn hiện trong danh sách và không dùng để chuyển tiền được nữa.</li>
            <li>Bạn có thể hiện lại bất cứ lúc nào ở mục “Tài khoản đã ẩn”.</li>
          </ul>
        </>
      )}
      {plan === 'delete' && (
        <p>
          <b>{account.name}</b> chưa có giao dịch nào và số dư là 0đ. Tài khoản sẽ bị xoá vĩnh viễn, không thể hoàn tác.
        </p>
      )}
      <FormError message={error} />
    </Modal>
  )
}
