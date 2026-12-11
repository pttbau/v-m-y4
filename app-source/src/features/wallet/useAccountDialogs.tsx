import { useState } from 'react'
import AccountFormModal from './AccountFormModal'
import AdjustBalanceModal from './AdjustBalanceModal'
import RemoveAccountModal from './RemoveAccountModal'
import TransferModal from './TransferModal'
import type { WalletAccount } from './types'
import type { Wallet } from './useWallet'

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; account: WalletAccount }
  | { kind: 'adjust'; account: WalletAccount }
  | { kind: 'remove'; account: WalletAccount }
  | { kind: 'transfer'; fromId: string | null }
  | null

/** Gom các hộp thoại Thêm/Sửa/Điều chỉnh/Xoá/Chuyển tiền cho trang danh sách và trang chi tiết. */
export function useAccountDialogs(wallet: Wallet, opts: { onDeleted?: () => void } = {}) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)
  const balance = (a: WalletAccount) => wallet.balances[a.id] ?? 0

  const element = (() => {
    if (!dialog) return null
    switch (dialog.kind) {
      case 'create':
        return (
          <AccountFormModal
            account={null} currentBalance={0} onClose={close}
            onSubmit={(input) => wallet.addAccount(input)}
          />
        )
      case 'edit':
        return (
          <AccountFormModal
            key={dialog.account.id} account={dialog.account} currentBalance={balance(dialog.account)} onClose={close}
            onSubmit={(input) => wallet.updateAccount(dialog.account.id, input)}
          />
        )
      case 'adjust':
        return (
          <AdjustBalanceModal
            account={dialog.account} currentBalance={balance(dialog.account)} onClose={close}
            onSubmit={(value, reason) => wallet.adjustBalance(dialog.account.id, value, reason)}
          />
        )
      case 'remove': {
        const a = dialog.account
        return (
          <RemoveAccountModal
            account={a} balance={balance(a)} plan={wallet.removalPlan(a.id)} onClose={close}
            onArchive={() => wallet.archiveAccount(a.id)}
            onDelete={async () => {
              const err = await wallet.deleteAccount(a.id)
              if (!err) opts.onDeleted?.()
              return err
            }}
            onTransfer={() => setDialog({ kind: 'transfer', fromId: a.id })}
            onAdjust={() => setDialog({ kind: 'adjust', account: a })}
          />
        )
      }
      case 'transfer':
        return (
          <TransferModal
            accounts={wallet.activeAccounts} balances={wallet.balances} defaultFromId={dialog.fromId}
            onClose={close} onSubmit={wallet.transfer}
          />
        )
    }
  })()

  return {
    element,
    openCreate: () => setDialog({ kind: 'create' }),
    openEdit: (account: WalletAccount) => setDialog({ kind: 'edit', account }),
    openAdjust: (account: WalletAccount) => setDialog({ kind: 'adjust', account }),
    openRemove: (account: WalletAccount) => setDialog({ kind: 'remove', account }),
    openTransfer: (fromId: string | null = null) => setDialog({ kind: 'transfer', fromId }),
  }
}
