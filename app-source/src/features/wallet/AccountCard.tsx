import { Link } from '@tanstack/react-router'
import { ChevronRight, Pencil, SlidersHorizontal, Trash2 } from 'lucide-react'
import { TINTS } from '@/lib/tints'
import { formatDate, typeMeta } from './accountMeta'
import { formatMoney } from './walletLogic'
import type { WalletAccount } from './types'

interface Props {
  account: WalletAccount
  balance: number
  onEdit: () => void
  onAdjust: () => void
  onDelete: () => void
}

const iconBtn = 'rounded-xl p-2 text-ink-soft transition hover:bg-white/70 hover:text-ink'

export default function AccountCard({ account, balance, onEdit, onAdjust, onDelete }: Props) {
  const meta = typeMeta(account.type)
  const Icon = meta.icon
  const tint = TINTS[account.color]
  return (
    <article className="flex flex-col rounded-3xl border border-ink/5 bg-white/80 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className={`flex items-start justify-between gap-2 rounded-t-3xl p-5 ${tint.soft}`}>
        <div className="flex min-w-0 items-center gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tint.icon}`}>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-semibold">{account.name}</h3>
            <p className="text-xs text-ink-soft">{meta.label}</p>
          </div>
        </div>
        <div className="flex shrink-0">
          <button type="button" onClick={onEdit} aria-label={`Chỉnh sửa ${account.name}`} title="Chỉnh sửa" className={iconBtn}>
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" onClick={onAdjust} aria-label={`Điều chỉnh số dư ${account.name}`} title="Điều chỉnh số dư" className={iconBtn}>
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button type="button" onClick={onDelete} aria-label={`Xoá ${account.name}`} title="Xoá" className={`${iconBtn} hover:text-blush-dark`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <p className="text-xs text-ink-soft">Số dư hiện tại</p>
          <p className="mt-0.5 text-2xl font-semibold tracking-tight">{formatMoney(balance)}</p>
          {account.note && <p className="mt-1 truncate text-xs text-ink-soft">{account.note}</p>}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-ink/5 pt-3 text-xs text-ink-soft">
          <span>Tạo ngày {formatDate(account.createdAt)}</span>
          <Link
            to="/tai-khoan/$accountId" params={{ accountId: account.id }}
            className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 font-medium text-sage-dark transition hover:bg-sage/20"
          >
            Xem chi tiết <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}
